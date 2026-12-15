#!/usr/bin/env bash
# Prepares a developer's machine: clones what is missing and writes .env files with generated secrets.
# Safe to run again: existing values are never changed.
#   ./scripts/bootstrap.sh               platform-db only (enough to start the stack)
#   ./scripts/bootstrap.sh --with-core   also platform-core, with a .env that matches the stack
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
db_dir="$root/../../DB/platform-db"
core_dir="$root/../../BE/platform-core"
org="${PLATFORM_GIT_BASE:-https://github.com/brewflocktechnologies-ui}"

for tool in git docker; do
    command -v "$tool" >/dev/null || { echo "$tool is not installed" >&2; exit 1; }
done

repository() {
    if [ -d "$2" ]; then echo "found    $1"; else git clone "$org/$1.git" "$2"; fi
}

new_secret() { od -An -tx1 -N24 /dev/urandom | tr -d ' \n'; }

env_value() {
    [ -f "$1" ] || return 0
    grep "^$2=." "$1" | tail -1 | cut -d= -f2- | tr -d '\r'
}

# Creates the file from its example and adds settings the example gained since
env_file() {
    [ -f "$1" ] || { cp "$2" "$1"; echo "created  $1"; }
    grep -E '^[A-Z0-9_]+=' "$2" | tr -d '\r' | while IFS= read -r line; do
        grep -q "^${line%%=*}=" "$1" || printf '\n%s\n' "$line" >>"$1"
    done
}

# Sets a key only if it is empty. The secrets are hex, so they are safe in a sed replacement.
fill() {
    grep -q "^$2=$(printf '\r')\{0,1\}\$" "$1" || return 0
    sed "s|^$2=\(\r\{0,1\}\)\$|$2=$3\1|" "$1" >"$1.tmp" && mv "$1.tmp" "$1"
}

repository platform-db "$db_dir"
if [ "${1:-}" = "--with-core" ]; then repository platform-core "$core_dir"; fi

infra_env="$root/.env"
core_env="$core_dir/.env"

# A value platform-core already uses wins, so the two stay equal
shared() {
    local value
    value="$(env_value "$infra_env" "$1")"
    [ -n "$value" ] || value="$(env_value "$core_env" "$2")"
    [ -n "$value" ] || value="$(new_secret)"
    printf '%s' "$value"
}

app_password="$(shared PLATFORM_APP_PASSWORD DB_PASSWORD)"
api_key="$(shared CENTRIFUGO_API_KEY CENTRIFUGO_API_KEY)"
token_secret="$(shared CENTRIFUGO_TOKEN_SECRET CENTRIFUGO_TOKEN_SECRET)"
nats_password="$(shared NATS_PASSWORD NATS_PASSWORD)"

env_file "$infra_env" "$root/env/local.env.example"
fill "$infra_env" PLATFORM_APP_PASSWORD "$app_password"
fill "$infra_env" PLATFORM_MIGRATOR_PASSWORD "$(new_secret)"
fill "$infra_env" PLATFORM_MONITOR_PASSWORD "$(new_secret)"
fill "$infra_env" GRAFANA_ADMIN_PASSWORD "$(new_secret)"
fill "$infra_env" VALKEY_PASSWORD "$(new_secret)"
fill "$infra_env" KEYCLOAK_DB_PASSWORD "$(new_secret)"
fill "$infra_env" UNLEASH_DB_PASSWORD "$(new_secret)"
fill "$infra_env" UNLEASH_BACKEND_SECRET "$(new_secret)"
fill "$infra_env" UNLEASH_ADMIN_SECRET "$(new_secret)"
fill "$infra_env" UNLEASH_ADMIN_PASSWORD "$(new_secret)"
fill "$infra_env" KEYCLOAK_ADMIN_PASSWORD "$(new_secret)"
fill "$infra_env" PLATFORM_CORE_CLIENT_SECRET "$(new_secret)"
fill "$infra_env" PLATFORM_BFF_CLIENT_SECRET "$(new_secret)"
fill "$infra_env" KEYCLOAK_TEST_USER_PASSWORD "$(new_secret)"
fill "$infra_env" S3_ACCESS_KEY "$(new_secret)"
fill "$infra_env" S3_SECRET_KEY "$(new_secret)"
fill "$infra_env" CENTRIFUGO_API_KEY "$api_key"
fill "$infra_env" CENTRIFUGO_TOKEN_SECRET "$token_secret"
fill "$infra_env" NATS_PASSWORD "$nats_password"

if [ -f "$core_dir/.env.example" ]; then
    env_file "$core_env" "$core_dir/.env.example"
    fill "$core_env" DB_PASSWORD "$app_password"
    fill "$core_env" ADMIN_PASSWORD "$(new_secret)"
    # The token platform-core reads flags with
    fill "$core_env" UNLEASH_API_TOKEN "default:development.$(grep '^UNLEASH_BACKEND_SECRET=' "$infra_env" | tail -1 | cut -d= -f2- | tr -d '\r')"
    fill "$core_env" CENTRIFUGO_API_KEY "$api_key"
    fill "$core_env" CENTRIFUGO_TOKEN_SECRET "$token_secret"
    fill "$core_env" NATS_USER "$(env_value "$infra_env" NATS_USER)"
    fill "$core_env" NATS_PASSWORD "$nats_password"
    # Where an app on this machine finds the stack; platform-core's compose files set the in-Docker addresses
    fill "$core_env" NATS_URL nats://localhost:4222
    fill "$core_env" CENTRIFUGO_API_URL http://localhost:8000
    fill "$core_env" CENTRIFUGO_PUBLIC_URL ws://api.platform.localhost/connection/websocket
    fill "$core_env" CHAT_STAFF_ORIGINS http://chat-sim.platform.localhost
fi

printf '\nReady. Start the platform with:  docker compose up -d\n'

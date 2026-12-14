#!/usr/bin/env bash
# The merged local and stage configurations are valid and expose only what they should. Starts nothing.
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
failed=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1 (expected $3, got $2)"; failed=1; fi; }

# Example files with placeholder values, so nothing depends on a developer's .env
tmp="$(mktemp -d ./.compose-test.XXXXXX)"
trap 'rm -rf "$tmp"' EXIT
fill() { sed -E 's/^([A-Z0-9_]+)=\r?$/\1=placeholder/' "$1" >"$tmp/$2"; }
fill env/local.env.example local.env
fill env/stage.env.example stage.env
sed -i "s|^PLATFORM_DB_BOOTSTRAP_DIR=.*|PLATFORM_DB_BOOTSTRAP_DIR=./placeholder|" "$tmp/stage.env"

ports() { node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const s=JSON.parse(d).services;console.log(Object.entries(s).flatMap(([n,v])=>(v.ports||[]).map(p=>process.argv[1]==="public"&&p.host_ip==="127.0.0.1"?null:n+":"+p.published)).filter(Boolean).sort().join(" "))})' "$1"; }

local_json="$(docker compose --env-file "$tmp/local.env" --profile "*" config --format json)"
stage_json="$(docker compose --env-file "$tmp/stage.env" --profile "*" config --format json)"
echo "PASS  local and stage configurations are valid"
default_services="$(docker compose --env-file "$tmp/local.env" config --services | sort | tr '\n' ' ')"
check "a plain local start runs only the core" "${default_services% }" "centrifugo db-migrate db-roles nats postgres traefik"
check "local publishes nothing beyond this machine" "$(echo "$local_json" | ports public)" ""
check "stage publishes only the gateway's web ports publicly" "$(echo "$stage_json" | ports public)" "traefik:443 traefik:80"
check "stage traefik has no Docker socket" "$(echo "$stage_json" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log((JSON.parse(d).services.traefik.volumes||[]).some(v=>String(v.source).includes("docker.sock"))))')" false
check "stage hides Keycloak administration" "$(echo "$stage_json" | grep -c '!PathPrefix(`/realms/master`)' || true)" 1
check "stage imports no development realm" "$(echo "$stage_json" | grep -c 'realm-platform-dev' || true)" 0
check "stage has no chat simulator" "$(echo "$stage_json" | grep -c 'chat-sim' || true)" 0
check "the chat simulator publishes no port and needs its profile" "$(echo "$local_json" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const s=JSON.parse(d).services["chat-sim"];console.log((s.ports||[]).length+" "+s.profiles)})')" "0 chat-sim"
nats_command="$(echo "$local_json" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).services.nats.command.join(" ")))')"
check "NATS starts only with a user and password" "$(echo "$nats_command" | grep -c -- '--pass') $(echo "$nats_command" | grep -c 'NATS_PASSWORD is empty')" "1 1"
check "Centrifugo accepts any widget origin, on every environment" "$(node -p 'require("./centrifugo/config.json").client.allowed_origins.join()') $(echo "$stage_json" | grep -c 'ALLOWED_ORIGINS' || true)" "* 0"
check "the host-run API route has a body limit" "$(tr -d '\r' <traefik/routes/platform-core.yml | grep -cE '^        - api-body-limit$')" 1
check "host-run widget routes are rate and size limited" "$(tr -d '\r' <traefik/routes/platform-core.yml | grep -cE '^        - chat-(widget-rate|bootstrap-rate|body-limit)$')" 4
for script in tests/chat-setup.mjs tests/chat-load/chat-load.mjs tests/chat-simulator/js/*.js; do
    check "$script parses" "$(node --check "$script" >/dev/null 2>&1 && echo ok || echo broken)" ok
done
check "the simulator never writes markup" "$({ grep -rlE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write' tests/chat-simulator || true; } | wc -l | tr -d ' ')" 0

# bootstrap on a throwaway copy of the folder layout: new keys reach existing .env files, once
fake="$tmp/platform"
mkdir -p "$fake/INFRA/platform-infra" "$fake/DB/platform-db" "$fake/BE/platform-core"
cp -r scripts env "$fake/INFRA/platform-infra/"
printf 'CENTRIFUGO_API_KEY=kept\n' >"$fake/INFRA/platform-infra/.env"
printf '%s=\n' DB_PASSWORD NATS_URL NATS_USER NATS_PASSWORD CENTRIFUGO_API_KEY CHAT_STAFF_ORIGINS >"$fake/BE/platform-core/.env.example"
bash "$fake/INFRA/platform-infra/scripts/bootstrap.sh" >/dev/null
value() { grep "^$2=" "$fake/$1/.env" | tail -1 | cut -d= -f2- | tr -d '\r'; }
password="$(value INFRA/platform-infra NATS_PASSWORD)"
check "bootstrap generates the NATS password" "${#password}" 48
check "platform-core gets the same one" "$(value BE/platform-core NATS_PASSWORD)" "$password"
check "platform-core gets the local addresses" "$(value BE/platform-core NATS_USER) $(value BE/platform-core NATS_URL)" "platform nats://localhost:4222"
check "bootstrap keeps what is set" "$(value BE/platform-core CENTRIFUGO_API_KEY)" kept
before="$(cat "$fake/INFRA/platform-infra/.env" "$fake/BE/platform-core/.env" | sha256sum)"
bash "$fake/INFRA/platform-infra/scripts/bootstrap.sh" >/dev/null
check "a second bootstrap changes nothing" "$(cat "$fake/INFRA/platform-infra/.env" "$fake/BE/platform-core/.env" | sha256sum)" "$before"
floating="$(echo "$local_json" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(Object.entries(JSON.parse(d).services).filter(([,s])=>s.image&&!/:v?\d+\.\d+[\w.-]*$|@sha256:|:local$/.test(s.image)).map(([n])=>n).sort().join(" ")))')"
check "no floating image tags in these services" "$floating" ""
exit $failed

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
floating="$(echo "$local_json" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(Object.entries(JSON.parse(d).services).filter(([,s])=>s.image&&!/:v?\d+\.\d+[\w.-]*$|@sha256:|:local$/.test(s.image)).map(([n])=>n).sort().join(" ")))')"
check "no floating image tags in these services" "$floating" ""
exit $failed

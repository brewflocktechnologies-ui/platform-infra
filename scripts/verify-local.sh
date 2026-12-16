#!/usr/bin/env bash
# Checks whatever is running; optional parts that are off are skipped. Exit code 0 = every check passed.
# Writes only test keys and objects.
#   scripts/verify-local.sh                checks
#   scripts/verify-local.sh --persistence  also recreates database, messaging, realtime, cache, identity and storage and checks data
source "$(dirname "$0")/lib.sh"
failed=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1 (expected $3, got $2)"; failed=1; fi; }

echo "== containers"
for service in postgres traefik nats centrifugo valkey keycloak unleash seaweedfs; do
    id="$(phase1 ps -q "$service")"
    case "$service" in
        valkey|keycloak|unleash|seaweedfs) [ -n "$id" ] || { echo "SKIP  $service is off"; continue; } ;;
    esac
    check "$service is healthy" "$([ -n "$id" ] && docker inspect -f '{{.State.Health.Status}}' "$id" || echo absent)" healthy
done
identity=no; running keycloak && identity=yes
cache=no; running valkey && cache=yes
storage=no; running seaweedfs && storage=yes
flags=no; running unleash && flags=yes

echo "== exposure"
published="$(docker ps --filter label=com.docker.compose.project=platform-local --format '{{.Ports}}')"
open="$(printf '%s' "$published" | tr ',' '\n' | grep -- '->' | grep -vE '^ *(127\.0\.0\.1|\[::1\]):' || true)"
check "every published port is bound to this machine only" "${open:-none}" none

echo "== postgres"
pg() { docker exec -e PGPASSWORD="$2" platform-db-local psql -h 127.0.0.1 -U "$1" -d "$3" -Atc "$4" 2>&1; }
check "application role connects to its database" "$(pg platform_app "$(val PLATFORM_APP_PASSWORD)" platform 'select 1')" 1
if [ $identity = yes ]; then
    check "keycloak role connects to its database" "$(pg keycloak "$(val KEYCLOAK_DB_PASSWORD)" keycloak 'select 1')" 1
    check "application role cannot open the keycloak database" "$(pg platform_app "$(val PLATFORM_APP_PASSWORD)" keycloak 'select 1' | grep -c 'permission denied' || true)" 1
    check "keycloak role cannot open the application database" "$(pg keycloak "$(val KEYCLOAK_DB_PASSWORD)" platform 'select 1' | grep -c 'permission denied' || true)" 1
fi

echo "== nats"
# The protocol by hand, on stdin so that no password is on a command line
nats_reply() { { printf 'CONNECT %s\r\nPING\r\n' "$1"; sleep 1; } | docker exec -i platform-nats nc 127.0.0.1 4222 2>/dev/null || true; }
check "a client without the password is refused" "$(nats_reply '{"verbose":false}' | grep -c 'Authorization Violation' || true)" 1
check "the application's user signs in" "$(nats_reply "{\"verbose\":false,\"user\":\"$(val NATS_USER)\",\"pass\":\"$(val NATS_PASSWORD)\"}" | grep -c PONG || true)" 1

if [ $flags = yes ]; then
echo "== flags"
check "unleash role connects to its database" "$(pg unleash "$(val UNLEASH_DB_PASSWORD)" unleash 'select 1')" 1
check "unleash role cannot open the application database" "$(pg unleash "$(val UNLEASH_DB_PASSWORD)" platform 'select 1' | grep -c 'permission denied' || true)" 1
port="$(val UNLEASH_PORT)"; api="http://127.0.0.1:${port:-4242}/api/client/features"
check "the flag console refuses the factory password" "$(printf '{"username":"admin","password":"unleash4all"}' | curl -s -H 'Content-Type: application/json' --data @- -w '\n%{http_code}' "http://127.0.0.1:${port:-4242}/auth/simple/login" | tail -n 1)" 401
check "flags need a token" "$(curl -s -o /dev/null -w '%{http_code}' "$api")" 401
check "the application token reads them" "$(printf 'header = "Authorization: default:development.%s"' "$(val UNLEASH_BACKEND_SECRET)" | curl -s -K - "$api" | grep -c capability.ai-chat)" 1
fi

if [ $cache = yes ]; then
echo "== valkey"
vk() { docker exec platform-valkey valkey-cli "$@" 2>&1; }
check "a client without the password is refused" "$(docker exec -e VALKEYCLI_AUTH= platform-valkey valkey-cli ping 2>&1 | grep -c NOAUTH || true)" 1
check "set" "$(vk set verify:key hello)" OK
check "get" "$(vk get verify:key)" hello
check "delete" "$(vk del verify:key)" 1
vk set verify:ttl x EX 2 >/dev/null
check "a key with a time limit expires" "$(sleep 3; vk exists verify:ttl)" 0

fi

if [ $identity = yes ]; then
echo "== identity"
node tests/identity.mjs verify || failed=1
fi

if [ $storage = yes ]; then
echo "== storage"
check "the S3 port is reachable from other containers (control)" "$(docker run --rm --network platform-local --entrypoint sh curlimages/curl:8.24.0 -c "nc -z -w 2 seaweedfs 8333" >/dev/null 2>&1 && echo open || echo closed)" open
for port in 8888 9333 8080; do
    check "internal storage port $port is closed to other containers" "$(docker run --rm --network platform-local --entrypoint sh curlimages/curl:8.24.0 -c "nc -z -w 2 seaweedfs $port" >/dev/null 2>&1 && echo open || echo closed)" closed
done
bash scripts/verify-storage.sh || failed=1
fi

if [ "${1:-}" = "--persistence" ]; then
    echo "== persistence across restarts"
    s3port="$(val S3_PORT)"; s3url="http://127.0.0.1:${s3port:-8333}/$(val S3_BUCKET)/verify/persist.txt"
    s3() { curl -s --aws-sigv4 aws:amz:us-east-1:s3 --user "$(val S3_ACCESS_KEY):$(val S3_SECRET_KEY)" -H 'x-amz-content-sha256: UNSIGNED-PAYLOAD' "$@"; }
    recreate=(postgres nats centrifugo)
    # NATS keeps its streams in a volume; Centrifugo keeps nothing and only has to come back
    jsz() { docker exec platform-nats wget -qO- http://127.0.0.1:8222/jsz | tr -d ' \n' | sed -n 's/.*[,{]"'"$1"'":\([0-9]*\).*/\1/p'; }
    streams="$(jsz streams)"; messages="$(jsz messages)"
    [ $cache = yes ] && { recreate+=(valkey); vk set verify:persist kept >/dev/null; }
    [ $storage = yes ] && { recreate+=(seaweedfs); s3 -X PUT --data-binary kept "$s3url" >/dev/null; }
    [ $identity = yes ] && recreate+=(keycloak)
    [ $flags = yes ] && recreate+=(unleash)
    # New containers, so only what is in a named volume or the database can survive
    phase1 up -d --wait --force-recreate --no-deps "${recreate[@]}" >/dev/null
    check "NATS had a stream to keep" "$([ "${streams:-0}" -ge 1 ] && echo yes || echo no)" yes
    check "NATS kept its streams" "$(jsz streams)" "$streams"
    check "NATS kept its messages" "$([ "$(jsz messages)" -ge "$messages" ] && echo yes || echo no)" yes
    check "Centrifugo is back" "$(docker inspect -f '{{.State.Health.Status}}' platform-centrifugo)" healthy
    check "application database is back" "$(pg platform_app "$(val PLATFORM_APP_PASSWORD)" platform 'select 1')" 1
    if [ $identity = yes ]; then
        if out="$(node tests/identity.mjs verify 2>&1)"; then echo "PASS  sign-in works after the restart"; else echo "FAIL  identity after restart"; echo "$out"; failed=1; fi
    fi
    if [ $flags = yes ]; then check "unleash kept its flags" "$(printf 'header = "Authorization: default:development.%s"' "$(val UNLEASH_BACKEND_SECRET)" | curl -s --retry 10 --retry-all-errors -K - "$api" | grep -c capability.ai-chat)" 1; fi
    if [ $cache = yes ]; then check "valkey kept its key" "$(vk get verify:persist)" kept; vk del verify:persist >/dev/null; fi
    if [ $storage = yes ]; then check "storage kept its object" "$(s3 "$s3url")" kept; s3 -X DELETE "$s3url" >/dev/null; fi
fi

[ $failed = 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"
exit $failed

#!/usr/bin/env bash
# Starts the local platform and waits until it is healthy. Optional parts are off unless asked for.
#   scripts/up-local.sh                        database, gateway, messaging, realtime
#   scripts/up-local.sh cache storage          the same plus those parts (cache, identity, flags, storage)
#   scripts/up-local.sh --all                  cache, identity, flags and storage
source "$(dirname "$0")/lib.sh"

wanted="$*"
[ "$wanted" = "--all" ] && wanted="cache identity flags storage"
profiles=()
services=(postgres traefik nats centrifugo)
for part in $wanted; do
    case "$part" in
        cache) services+=(valkey) ;;
        identity) services+=(keycloak) ;;
        flags) services+=(unleash) ;;
        storage) services+=(seaweedfs) ;;
        *) echo "Unknown part '$part': use cache, identity, flags, storage or --all" >&2; exit 1 ;;
    esac
    profiles+=(--profile "$part")
done

# The one-off jobs exit, which "up --wait" would report as a failure: start, then wait for the services
docker compose "${profiles[@]}" up -d
docker compose "${profiles[@]}" up -d --wait "${services[@]}"
case " $wanted " in *" storage "*) bash scripts/init-storage.sh ;; esac
case " $wanted " in *" identity "*) bash scripts/keycloak-dev-users.sh ;; esac
case " $wanted " in *" flags "*) bash scripts/unleash-flags.sh ;; esac
echo "Up. Check with: scripts/status-local.sh and scripts/verify-local.sh"

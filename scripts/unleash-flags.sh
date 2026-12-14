#!/usr/bin/env bash
# Creates the platform's flags in the local Unleash if they are missing. Safe to repeat; never changes an
# existing flag. Human chat starts switched on, everything else off.
source "$(dirname "$0")/lib.sh"

port="$(val UNLEASH_PORT)"
base="http://127.0.0.1:${port:-4242}/api/admin/projects/default/features"
# The token goes through standard input, not the command line
admin() { printf 'header = "Authorization: *:*.%s"\nheader = "Content-Type: application/json"\n' "$(val UNLEASH_ADMIN_SECRET)" | curl -s -K - "$@"; }

# The status is the last line: curl cannot write to /dev/null under the Git Bash setting lib.sh uses
status() { admin -w '\n%{http_code}' "$@" | tail -n 1; }

for flag in capability.human-chat capability.ai-chat capability.ai-handoff capability.audit-export capability.saml; do
    [ "$(status "$base/$flag")" = 200 ] && continue
    code="$(status -X POST --data "{\"name\":\"$flag\",\"type\":\"release\"}" "$base")"
    [ "$code" = 201 ] || { echo "Could not create $flag (HTTP $code)" >&2; exit 1; }
    if [ "$flag" = capability.human-chat ]; then
        [ "$(status -X POST "$base/$flag/environments/development/on")" = 200 ] || { echo "Could not switch $flag on: switch it on in the Unleash console, a rerun leaves it as it is" >&2; exit 1; }
    fi
    echo "Created flag $flag"
done

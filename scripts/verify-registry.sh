#!/usr/bin/env bash
# Signs in to the local stand-in for GitHub Packages (http://localhost:4873, profile release-sim) and checks
# that it behaves like GitHub Packages where it matters. Safe to repeat.
#
# It writes release-sim/npmrc.local (git-ignored): the scope's registry and a token. Use it for one shell, the way
# CI uses the file actions/setup-node writes, and leave your own npm configuration alone:
#
#   export NPM_CONFIG_USERCONFIG="$(pwd -W 2>/dev/null || pwd)/release-sim/npmrc.local"
#
# Needs curl, node and npm.
source "$(dirname "$0")/lib.sh"
registry="http://localhost:$(val VERDACCIO_PORT || true)"
[ "$registry" != "http://localhost:" ] || registry="http://localhost:4873"
scope="@brewflocktechnologies-ui"
# npm on Windows needs a drive path, not Git Bash's /e/...
root="$(pwd -W 2>/dev/null || pwd)"
rc="$root/release-sim/npmrc.local"
failed=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1 (expected $3, got $2)"; failed=1; fi; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

check "the registry answers" "$(code "$registry/-/ping")" 200

# A throwaway user: nothing to remember, and the password is stored nowhere
user="sim$(date +%s)"
token=$(curl -s -X PUT -H 'Content-Type: application/json' \
  -d "{\"name\":\"$user\",\"password\":\"$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')\"}" \
  "$registry/-/user/org.couchdb.user:$user" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{process.stdout.write(JSON.parse(s).token||"")}catch{}})')
[ -n "$token" ] || { echo "FAIL  could not sign in to $registry" >&2; exit 1; }
printf '%s:registry=%s/\n//%s/:_authToken=%s\n' "$scope" "$registry" "${registry#http://}" "$token" > "$rc"
export NPM_CONFIG_USERCONFIG="$rc"

# A probe package, a new version each run
probe="$(mktemp -d)"
version="0.0.$(date +%s)"
printf '{"name":"%s/release-sim-probe","version":"%s","description":"release-sim self-check"}\n' "$scope" "$version" > "$probe/package.json"
# The registry is named outright, so a misread configuration can never send the probe anywhere else
publish() { (cd "$probe" && npm publish --registry "$registry/" --loglevel=error </dev/null >/dev/null 2>&1; echo $?); }

check "publishing with a token works" "$(publish)" 0
check "the same version cannot be published again" "$([ "$(publish)" -ne 0 ] && echo refused)" refused
check "reading the scope with a token works" "$(code -H "Authorization: Bearer $token" "$registry/$scope%2frelease-sim-probe")" 200
check "reading the scope without a token is refused" "$(code "$registry/$scope%2frelease-sim-probe")" 401
check "other packages come from npmjs without a token" "$(code "$registry/lit")" 200

echo "Token written to release-sim/npmrc.local"
exit $failed

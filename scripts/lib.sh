# Shared by the local scripts. Source it; it moves to the repository root.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export MSYS_NO_PATHCONV=1   # Git Bash must not rewrite /paths handed to docker

[ -f .env ] || { echo "No .env here: run scripts/bootstrap first" >&2; exit 1; }

# A value from .env, never printed
val() { grep "^$1=." .env | tail -1 | cut -d= -f2- | tr -d '\r' || true; }

# Every optional part of Phase 1. The files come from COMPOSE_FILE.
phase1() { docker compose --profile cache --profile identity --profile authorization --profile storage "$@"; }

running() { [ -n "$(phase1 ps -q --status running "$1")" ]; }

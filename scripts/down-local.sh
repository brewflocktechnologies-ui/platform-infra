#!/usr/bin/env bash
# Stops everything of this stack, optional parts included. Data stays in the volumes.
source "$(dirname "$0")/lib.sh"
docker compose --profile "*" down

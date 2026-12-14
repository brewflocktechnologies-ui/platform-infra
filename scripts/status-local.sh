#!/usr/bin/env bash
source "$(dirname "$0")/lib.sh"
docker compose --profile "*" ps -a --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'

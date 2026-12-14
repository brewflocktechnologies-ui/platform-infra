#!/usr/bin/env bash
# Creates the private bucket. Safe to repeat.
source "$(dirname "$0")/lib.sh"
phase1 run --rm --no-deps storage-init

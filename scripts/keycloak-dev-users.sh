#!/usr/bin/env bash
# The local realm is imported only when it does not exist yet. This adds what was added to the realm file later
# to an existing one: the platform-admin role, the local administrator
# and the chat test users. Safe to repeat. Local only.
source "$(dirname "$0")/lib.sh"

# Passwords are read from the container's own environment: none is typed or printed here
docker exec platform-keycloak bash -c '
  set -e
  kc=/opt/keycloak/bin/kcadm.sh
  cfg=/tmp/kcadm.config
  $kc config credentials --config $cfg --server http://localhost:8080 --realm master \
      --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null 2>&1
  $kc get roles/platform-admin -r platform-dev --config $cfg >/dev/null 2>&1 \
      || $kc create roles -r platform-dev -s name=platform-admin --config $cfg >/dev/null
  if ! $kc get users -r platform-dev -q username=admin@example.test -q exact=true --config $cfg | grep -q admin@example.test; then
      $kc create users -r platform-dev -s username=admin@example.test -s email=admin@example.test \
          -s firstName=Platform -s lastName=Admin -s enabled=true -s emailVerified=true --config $cfg >/dev/null
      $kc set-password -r platform-dev --username admin@example.test --new-password "$KEYCLOAK_TEST_USER_PASSWORD" --config $cfg
  fi
  $kc add-roles -r platform-dev --uusername admin@example.test --rolename platform-admin --config $cfg
  # Chat test users: ten agents and one signed-in customer. Realm accounts only; tests/chat-setup.mjs adds
  # the agents to a tenant and enrols them
  for name in agent01 agent02 agent03 agent04 agent05 agent06 agent07 agent08 agent09 agent10 customer01; do
      user="$name@example.test"
      $kc get users -r platform-dev -q username="$user" -q exact=true --config $cfg | grep -q "$user" && continue
      $kc create users -r platform-dev -s username="$user" -s email="$user" \
          -s firstName="$name" -s lastName=Test -s enabled=true -s emailVerified=true --config $cfg >/dev/null
      $kc set-password -r platform-dev --username "$user" --new-password "$KEYCLOAK_TEST_USER_PASSWORD" --config $cfg
  done
  rm -f $cfg
'
echo "Ready: admin@example.test, agent01..agent10@example.test, customer01@example.test (same password as the test user)"

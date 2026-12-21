#!/usr/bin/env bash
# The local realm is imported only when it does not exist yet. This adds what was added to the realm file later
# to an existing one: the platform-admin role, the local administrator
# the chat test users, the platform-bff client and brute-force detection. Safe to repeat. Local only.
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
  # Sign-in with the web apps own form goes through platform-bff, a confidential client that holds the
  # tokens. The browser-side public client used earlier is gone: nothing signs in from a browser to Keycloak.
  old=$($kc get clients -r platform-dev -q clientId=platform-agentweb --config $cfg --fields id --format csv --noquotes | head -1)
  [ -z "$old" ] || $kc delete clients/$old -r platform-dev --config $cfg
  id=$($kc get clients -r platform-dev -q clientId=platform-bff --config $cfg --fields id --format csv --noquotes | head -1)
  if [ -z "$id" ]; then
      id=$($kc create clients -r platform-dev -i --config $cfg -s clientId=platform-bff -s enabled=true \
          -s publicClient=false -s standardFlowEnabled=false -s directAccessGrantsEnabled=true \
          -s serviceAccountsEnabled=false -s "secret=$PLATFORM_BFF_CLIENT_SECRET")
  else
      # Keep the secret equal to the one in the stack settings
      $kc update clients/$id -r platform-dev --config $cfg -s "secret=$PLATFORM_BFF_CLIENT_SECRET"
  fi
  # Audiences the tokens must carry: platform-core and the AI agent service (PRODUCTOPS-52). Both clients mint
  # tokens that reach both services, so both get both mappers. Added here as well as in the realm file, because
  # the realm file is read only when the realm is created.
  for client in platform-core platform-bff; do
      cid=$($kc get clients -r platform-dev -q clientId=$client --config $cfg --fields id --format csv --noquotes | head -1)
      [ -z "$cid" ] && continue
      # platform-core is a client of the realm, so its audience is added by client id; the agent service has no
      # client of its own, and an audience mapper naming a client that does not exist adds nothing (measured),
      # so its audience is a plain string
      for aud in "platform-core:included.client.audience" "platform-aiagent:included.custom.audience"; do
          name=${aud%%:*}; key=${aud##*:}
          $kc get clients/$cid/protocol-mappers/models -r platform-dev --config $cfg --fields name --format csv --noquotes \
              | grep -qx "audience-$name" && continue
          $kc create clients/$cid/protocol-mappers/models -r platform-dev --config $cfg -s name=audience-$name \
              -s protocol=openid-connect -s protocolMapper=oidc-audience-mapper \
              -s "config.\"$key\"=$name" -s "config.\"access.token.claim\"=true"
      done
  done
  # Five wrong passwords lock an account for a growing wait (Keycloak brute-force detection)
  $kc update realms/platform-dev --config $cfg -s bruteForceProtected=true -s failureFactor=5 \
      -s maxFailureWaitSeconds=900 -s waitIncrementSeconds=60
  rm -f $cfg
'
echo "Ready: admin@example.test, agent01..agent10@example.test, customer01@example.test (same password as the test user); client platform-bff"

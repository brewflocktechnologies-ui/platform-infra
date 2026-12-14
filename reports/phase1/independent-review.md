# Independent review (PRODUCTOPS-8), 2026-12-14

A separate agent reviewed the uncommitted changes without editing anything. No Critical findings.

| Severity | Finding | Outcome |
|---|---|---|
| High | SeaweedFS's master, volume and filer ports had no authentication and were reachable from any container: stored files could be read without a key | **Fixed**: only the S3 port listens on the network; checked from another container |
| High | `reset-local.sh` (and `db-reset`) would have wiped a stage server | **Fixed**: they refuse unless `.env` selects `compose.local.yaml` |
| High | Stage would have published the Keycloak admin console | **Fixed** in configuration (realm paths only, admin through a tunnel). **Not run on a server** |
| Medium | `db-reset` left OpenFGA without its tables | **Fixed**: it stops everything first. Not run, as it deletes data |
| Medium | The floating-tag test accepted floating tags; SonarQube and Microcks were unpinned | **Fixed**: stricter test over all profiles; both pinned |
| Medium | The persistence test only restarted containers | **Fixed**: containers are recreated and the stored permission is read before anything rewrites it |
| Medium | Passwords are readable with `docker inspect`, including by the stage socket proxy | **Open**, documented; file-based secrets are a later step |
| Medium | Existing checkouts need `VALKEY_PASSWORD`; port 6379 can collide | **Fixed** in documentation |
| Low | Exposure check missed LAN-address bindings | **Fixed** |
| Low | `verify` ignored `S3_PORT` | **Fixed** |
| Low | Keycloak and OpenFGA roles could connect to the application database | **Fixed** in `vendor-databases.sql`; checked |
| Low | Non-hex secrets would break commands on stage | **Fixed**: the stage example says hex only |
| Low | curl image "old" | **Not changed**: 8.24.0 was the latest release on the day |

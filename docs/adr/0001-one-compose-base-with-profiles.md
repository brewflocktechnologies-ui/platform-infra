# 0001 One Compose base, optional parts as profiles

**Status:** accepted (PRODUCTOPS-8).

**Context.** Local and stage must share a base, and a laptop should run only what is used.

**Decision.** Services live in `compose.yaml`; `compose.local.yaml` and `compose.stage.yaml` change them per
environment. The flat layout stays instead of `compose/` and `config/`. Valkey is the `cache` profile, Keycloak the
`identity` profile, OpenFGA the `authorization` profile, SeaweedFS the `storage` profile: all off by default on a developer machine.

**Consequences.** Existing `.env` files keep working after bootstrap. An application that starts needing an
optional service must enable its profile.

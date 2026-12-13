# Repository inventory (2026-12-13)

The workspace root is not a git repository.

| Folder | Remote (`brewflocktechnologies-ui/`) | Visibility | Branch | HEAD | Working tree |
|---|---|---|---|---|---|
| `BE\platform-core` | `platform-core` | public | `story/PRODUCTOPS-3` | `16500cf` | clean |
| `DB\platform-db` | `platform-db` | private | `story/PRODUCTOPS-3` | `15095a0` | clean |
| `INFRA\platform-infra` | `platform-infra` | public | `story/PRODUCTOPS-3` | `514d408` | **`README.md` modified, uncommitted** (kept as is); these reports are new and untracked |
| `FE\DASHBOARD\platform-agentweb` | exists on GitHub, README only | public | not cloned | | empty folder |
| `FE\CHATWIDGET\platform-widget` | none | | | | empty folder |
| `FE\COMPONENTLIBRARY` | none here | | | | empty folder |

No stashes. No extra worktrees.

- Open pull requests: core #3, infra #1, db #3 and db #2 (PRODUCTOPS-5). The base of each was not checked.
- Local `main` is behind `origin/main`: core by 4, db by 2.
- GitHub also has `platform-vuenuxt-atomic-library` (not cloned, not inspected).

## Stale documentation

- Root `CLAUDE.md`: says `platform-infra` has no remote and `FE` repositories have none. Both are out of date.
- `platform-infra` README and `platform-db` `SETUP_ENV.ps1` name Docker Desktop.
- `platform-db` `README.md` is an upstream Flyway demo; use its `CLAUDE.md`.

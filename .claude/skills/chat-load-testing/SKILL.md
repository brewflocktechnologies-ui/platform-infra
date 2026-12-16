---
name: chat-load-testing
description: Use when running, changing or reading the chat load tests (k6 or chat-load), or when judging chat latency, capacity or reconnect behaviour under load.
---

# Chat load tests

Local only: they create data in their own tenant (`chat-k6`, `chat-load`) and close what they open. They need the
stack with `identity`, the dev users and a running platform-core (`node tests/chat-setup.mjs` works).

| Command | What |
|---|---|
| `node tests/k6/run.mjs` | k6, arrivals spread over 5 s, reconnect and history check, thresholds fail the run |
| `node tests/chat-load/chat-load.mjs` | one burst of 50, stricter distribution checks, latency only reported |

- The two queue-to-offer figures are not comparable: a burst queues offers behind each other (one pending offer per
  agent), spread arrivals do not.
- In k6, number agents with `exec.scenario.iterationInTest`: VU ids are shared between scenarios.
- Tokens are passed in the `FIXTURE` environment variable. Do not print or save it.
- A failed threshold is a result: report the number, do not raise the threshold.

Outages are a different test: platform-core's `dev-tools/verification/chat-recovery.mjs`
([runbook](../../../docs/runbooks/realtime.md)).

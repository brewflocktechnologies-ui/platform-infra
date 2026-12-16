# Realtime: NATS JetStream and Centrifugo

`platform-core outbox -> NATS stream CHAT_EVENTS_V1 -> platform-core consumer -> Centrifugo -> browser`

PostgreSQL holds every message and assignment. While NATS or Centrifugo is down, chat keeps working over REST and
browsers poll; only live pushes are late or missing. The application side (metrics, SQL, what each symptom means)
is in platform-core's `docs/chat/RUNBOOK.md`.

## Look

```powershell
docker compose ps nats centrifugo
docker compose logs --tail 50 nats centrifugo
docker exec platform-nats wget -qO- "http://127.0.0.1:8222/jsz?consumers=true"   # stream size, consumer backlog
docker exec platform-centrifugo wget -qO- http://127.0.0.1:8000/health
```

`num_pending` growing on consumer `chat-realtime`: Centrifugo is not taking events, or platform-core is down.

## Restart

```powershell
docker compose up -d nats centrifugo
```

NATS keeps its stream in the volume `nats_data`. Centrifugo keeps nothing: browsers reconnect by themselves and
refetch. `scripts/verify-local.sh --persistence` recreates both and checks it.

## Replay

| What was missed | What to do |
|---|---|
| NATS was down | nothing: the outbox publishes when it is back |
| Outbox rows marked `DEAD` (30 failed publishes, `chat.outbox.dead`) | the SQL in platform-core's `CLAUDE.md`, "Chat", as a database administrator |
| Centrifugo down for less than about 20 minutes | nothing: the consumer retries |
| Longer (`chat.realtime.dropped{reason="exhausted"}`) | nothing to replay: browsers refetch when they reconnect. The events stay in the stream for 7 days |
| `chat.realtime.dropped{reason="invalid"}` | a message that is no chat event was published to `chat.v1.>`: find the publisher in the platform-core log |

## Outage test

With the local platform running, from platform-core: `node dev-tools/verification/chat-recovery.mjs`. It stops and
starts NATS, Centrifugo, the application and the database around chat and checks the database invariants.

## Load test

`node tests/k6/run.mjs` (needs k6): 50 customers, 10 agents with capacity 3, 60 sockets, each customer
reconnecting once. It fails on a capacity violation, a lost message or a missed latency target.

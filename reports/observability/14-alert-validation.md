# 14 Alert validation

23 rules (with `JvmHeapHigh` and `DbPoolSaturated`) load and evaluate without errors. `promtool test rules` passes (TargetDown fire and clear, NATS
backlog, NATS available).

| Live test | Fired | Cleared |
|---|---|---|
| platform-core not running (`ApiUnavailable`) | yes, at start and again after stopping it | yes, when started |
| Centrifugo stopped (`TargetDown`) | yes | yes |
| 150 unread messages in a temporary stream (`NatsConsumerBacklog`) | yes | yes, stream deleted |

The other 18 rules were **not triggered**. No notification is delivered: the receiver is a placeholder.

No rules for: JVM and pool (Gate 3), backup staleness (no backup metric), Valkey (absent), Centrifugo
publication errors (no such metric appeared).

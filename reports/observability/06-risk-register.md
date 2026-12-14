# 06 Risk register

| # | Risk | Level | Response |
|---|---|---|---|
| 1 | Docker log collection needs the Docker API | High | Socket proxy, container read endpoints only, on a private network. It still allows reading every container's configuration, including its environment variables, so Alloy is a sensitive component |
| 2 | platform-infra is a public repository and these reports describe security gaps | High | Review before committing; nothing is committed without approval |
| 3 | A metrics endpoint exposed through the gateway | High | Separate management port; test that the gateway returns no metrics |
| 4 | cAdvisor may not work on Rancher Desktop (Docker 29 with the containerd image store) | Medium | Test; if it fails, record it and enable it on Linux only. No extra privileges to force it |
| 5 | Node Exporter and cAdvisor locally measure the WSL VM, not Windows | Low | Label as such in the dashboard |
| 6 | Tempo 3.x configuration differs from 2.x | Medium | Validate with the exact image before use |
| 7 | Newest releases are days old (Prometheus 3.17.0, Tempo 3.1.2, Alloy 1.22.1) | Low | Pin exactly; fall back one minor if validation fails |
| 8 | Adding networks recreates Traefik, NATS and Centrifugo | Low | Volumes are kept; check data counts before and after |
| 9 | Observability on the VPS cannot report the VPS being down | Medium | External uptime check, to be chosen |
| 10 | Log or span attributes carrying personal data | High | No bodies or headers captured; Alloy drops known sensitive attributes; test with marker values |
| 11 | Open PRs on `story/PRODUCTOPS-3` in three repositories | Medium | New work goes on its own story branch |
| 12 | VPS facts unknown (size, existing data, firewall) | Medium | Inspect at Gate 5/6; no limits are assigned before then |

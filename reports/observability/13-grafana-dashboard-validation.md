# 13 Grafana validation

- Anonymous and `admin`/`admin` requests answer 401.
- Data sources Prometheus, Loki and Tempo report OK.
- 7 dashboards provisioned: platform-overview, infrastructure, postgresql, nats, centrifugo, traefik,
  observability.
- 76 panel queries run through Grafana's API: all succeed, 74 return data. The two without data had nothing to
  show (no Centrifugo warnings, no gateway 5xx).
- **The dashboards were not viewed in a browser**, so layout and units are unchecked.
- After Gate 3: an 8th dashboard, platform-core; 95 of 96 queries return data. No browser dashboard.

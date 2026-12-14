# 18 Rancher Desktop validation

| Finding | Detail |
|---|---|
| cAdvisor | Its Docker factory needs the containerd socket (containerd image store); without it only the root cgroup is reported. Not mounted, because that socket controls the host. A current Docker install on a VPS may behave the same: check at Gate 5 |
| `/` bind mount | Docker on Windows resolves it to `C:\`. Do not use host-root mounts in the local overlay |
| NATS port | After the container was recreated with a second network, `127.0.0.1:4222` accepted and reset connections while NATS worked inside Docker. A restart fixed it; recreate and a full down/up did not reproduce it |
| Windows to Alloy | `localhost:4318` works |
| Container to Windows | gateway reaches platform-core on `host.docker.internal:8081`; scraping a management port is Gate 3 |

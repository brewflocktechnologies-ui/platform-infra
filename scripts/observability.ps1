# Operates the monitoring services. None of these actions deletes a volume.
#   .\scripts\observability.ps1 up|down|status|logs [service]|health|validate|backup
param(
    [ValidateSet('up', 'down', 'status', 'logs', 'health', 'validate', 'backup')]
    [string]$Action = 'status',
    [string]$Service
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$services = 'prometheus', 'alertmanager', 'grafana', 'loki', 'tempo', 'alloy', 'docker-socket-proxy',
    'postgres-exporter', 'nats-exporter', 'node-exporter'
# Services with a volume. Stopped for a backup so their files are consistent.
$stateful = 'prometheus', 'alertmanager', 'grafana', 'loki', 'tempo', 'alloy'

function Invoke-Compose { docker compose --profile observability @args; if ($LASTEXITCODE -ne 0) { throw "docker compose $args failed" } }

switch ($Action) {
    'up' { Invoke-Compose up -d }
    'down' { Invoke-Compose stop @services }
    'status' { Invoke-Compose ps @services }
    'logs' { if ($Service) { Invoke-Compose logs --tail 100 -f $Service } else { Invoke-Compose logs --tail 50 @services } }
    'health' {
        $bad = 0
        $targets = (Invoke-RestMethod http://localhost:9090/api/v1/targets).data.activeTargets
        foreach ($t in $targets) {
            '{0,-18} {1}' -f $t.labels.job, $t.health
            if ($t.health -ne 'up') { $bad++ }
        }
        $alerts = (Invoke-RestMethod http://localhost:9090/api/v1/alerts).data.alerts
        if ($alerts) { $alerts | ForEach-Object { 'alert {0}: {1}' -f $_.labels.alertname, $_.state } } else { 'no alerts' }
        if ($bad) { throw "$bad target(s) not up" }
    }
    'validate' {
        Invoke-Compose config -q
        $dir = Join-Path $root 'observability'
        Invoke-Compose run --rm --no-deps --entrypoint promtool prometheus check config /etc/prometheus/prometheus.yml
        docker run --rm -v "$dir\prometheus:/etc/prometheus:ro" -w /etc/prometheus/tests --entrypoint promtool prom/prometheus:v3.17.0 test rules platform.test.yml
        if ($LASTEXITCODE -ne 0) { throw 'alert rule tests failed' }
        Invoke-Compose run --rm --no-deps --entrypoint amtool alertmanager check-config /etc/alertmanager/alertmanager.yml
        Invoke-Compose run --rm --no-deps alloy validate /etc/alloy/config.alloy
        Invoke-Compose run --rm --no-deps loki '-config.file=/etc/loki/loki.yml' '-config.expand-env=true' '-verify-config'
        Invoke-Compose run --rm --no-deps tempo '-config.file=/etc/tempo/tempo.yml' '-config.expand-env=true' '-config.verify=true'
        'all configuration is valid'
    }
    'backup' {
        $target = Join-Path $root ('backups\observability-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
        New-Item -ItemType Directory -Force $target | Out-Null
        Invoke-Compose stop @stateful
        try {
            foreach ($name in $stateful) {
                docker run --rm -v "platform-observability_${name}:/data:ro" -v "${target}:/backup" postgres:18-alpine tar -czf "/backup/$name.tar.gz" -C /data .
                if ($LASTEXITCODE -ne 0) { throw "backup of $name failed" }
            }
        }
        finally { Invoke-Compose up -d @stateful }
        "backup written to $target"
    }
}

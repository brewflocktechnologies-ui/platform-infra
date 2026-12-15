# Prepares a developer's machine: clones what is missing and writes .env files with generated secrets.
# Safe to run again: existing values are never changed.
#   .\scripts\bootstrap.ps1              platform-db only (enough to start the stack)
#   .\scripts\bootstrap.ps1 -WithCore    also platform-core, with a .env that matches the stack
param([switch]$WithCore)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$dbDir = Join-Path $root '..\..\DB\platform-db'
$coreDir = Join-Path $root '..\..\BE\platform-core'
$org = if ($env:PLATFORM_GIT_BASE) { $env:PLATFORM_GIT_BASE } else { 'https://github.com/brewflocktechnologies-ui' }

foreach ($tool in 'git', 'docker') {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed" }
}

function Get-Repository($name, $dir) {
    if (Test-Path $dir) { Write-Host "found    $name"; return }
    git clone "$org/$name.git" $dir
    if ($LASTEXITCODE -ne 0) { throw "could not clone $name" }
}

function New-Secret {
    $bytes = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

function Read-EnvValue($file, $key) {
    if (-not (Test-Path $file)) { return $null }
    $line = Get-Content $file | Where-Object { $_ -match "^$key=." } | Select-Object -Last 1
    if ($line) { ($line -split '=', 2)[1] }
}

# Creates the file from its example, adds settings the example gained since, and fills empty ones
function Update-EnvFile($file, $example, [hashtable]$values) {
    if (-not (Test-Path $file)) { Copy-Item $example $file; Write-Host "created  $file" }
    $lines = [Collections.Generic.List[string]](Get-Content $file)
    $have = $lines | ForEach-Object { if ($_ -match '^([A-Z0-9_]+)=') { $Matches[1] } }
    Get-Content $example | ForEach-Object {
        if ($_ -match '^([A-Z0-9_]+)=' -and $have -notcontains $Matches[1]) { $lines.Add($_) }
    }
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match '^([A-Z0-9_]+)=$' -and $values.ContainsKey($Matches[1])) {
            $lines[$i] = "$($Matches[1])=$($values[$Matches[1]])"
        }
    }
    # Untouched if nothing changed. No byte order mark: compose would read it as part of the first key
    if (((Get-Content $file) -join "`n") -ceq ($lines -join "`n")) { return }
    [IO.File]::WriteAllLines($file, $lines, (New-Object Text.UTF8Encoding($false)))
}

Get-Repository 'platform-db' $dbDir
if ($WithCore) { Get-Repository 'platform-core' $coreDir }

$infraEnv = Join-Path $root '.env'
$coreEnv = Join-Path $coreDir '.env'

# A value platform-core already uses wins, so the two stay equal
function Get-Shared($infraKey, $coreKey) {
    $value = Read-EnvValue $infraEnv $infraKey
    if (-not $value) { $value = Read-EnvValue $coreEnv $coreKey }
    if (-not $value) { $value = New-Secret }
    $value
}

$appPassword = Get-Shared 'PLATFORM_APP_PASSWORD' 'DB_PASSWORD'
$apiKey = Get-Shared 'CENTRIFUGO_API_KEY' 'CENTRIFUGO_API_KEY'
$tokenSecret = Get-Shared 'CENTRIFUGO_TOKEN_SECRET' 'CENTRIFUGO_TOKEN_SECRET'
$natsPassword = Get-Shared 'NATS_PASSWORD' 'NATS_PASSWORD'

Update-EnvFile $infraEnv (Join-Path $root 'env\local.env.example') @{
    PLATFORM_APP_PASSWORD = $appPassword
    PLATFORM_MIGRATOR_PASSWORD = New-Secret
    PLATFORM_MONITOR_PASSWORD = New-Secret
    GRAFANA_ADMIN_PASSWORD = New-Secret
    VALKEY_PASSWORD = New-Secret
    KEYCLOAK_DB_PASSWORD = New-Secret
    UNLEASH_DB_PASSWORD = New-Secret
    UNLEASH_BACKEND_SECRET = New-Secret
    UNLEASH_ADMIN_SECRET = New-Secret
    UNLEASH_ADMIN_PASSWORD = New-Secret
    KEYCLOAK_ADMIN_PASSWORD = New-Secret
    PLATFORM_CORE_CLIENT_SECRET = New-Secret
    PLATFORM_BFF_CLIENT_SECRET = New-Secret
    KEYCLOAK_TEST_USER_PASSWORD = New-Secret
    S3_ACCESS_KEY = New-Secret
    S3_SECRET_KEY = New-Secret
    CENTRIFUGO_API_KEY = $apiKey
    CENTRIFUGO_TOKEN_SECRET = $tokenSecret
    NATS_PASSWORD = $natsPassword
}

if (Test-Path (Join-Path $coreDir '.env.example')) {
    Update-EnvFile $coreEnv (Join-Path $coreDir '.env.example') @{
        DB_PASSWORD = $appPassword
        ADMIN_PASSWORD = New-Secret
        UNLEASH_API_TOKEN = "default:development.$(Read-EnvValue $infraEnv 'UNLEASH_BACKEND_SECRET')"
        CENTRIFUGO_API_KEY = $apiKey
        CENTRIFUGO_TOKEN_SECRET = $tokenSecret
        NATS_USER = Read-EnvValue $infraEnv 'NATS_USER'
        NATS_PASSWORD = $natsPassword
        # Where an app on this machine finds the stack; platform-core's compose files set the in-Docker addresses
        NATS_URL = 'nats://localhost:4222'
        CENTRIFUGO_API_URL = 'http://localhost:8000'
        CENTRIFUGO_PUBLIC_URL = 'ws://api.platform.localhost/connection/websocket'
        CHAT_STAFF_ORIGINS = 'http://chat-sim.platform.localhost'
    }
}

Write-Host "`nReady. Start the platform with:  docker compose up -d"

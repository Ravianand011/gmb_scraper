# Stops the GMB API (node processes running src/api/server.ts and listeners on API_PORT).
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path $root)) { $root = (Get-Location).Path }

$port = 3000
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
  foreach ($line in Get-Content $envFile) {
    if ($line -match '^\s*API_PORT\s*=\s*(\d+)\s*$') {
      $port = [int]$Matches[1]
      break
    }
  }
}

Write-Host "[stop-api] API_PORT=$port"

$pids = New-Object System.Collections.Generic.HashSet[int]

# Listener on API_PORT (Windows netstat)
$netstat = netstat -ano 2>$null | Select-String ":$port\s"
foreach ($row in $netstat) {
  if ($row -notmatch 'LISTENING\s+(\d+)\s*$') { continue }
  $null = $pids.Add([int]$Matches[1])
}

# node/tsx running server.ts
Get-CimInstance Win32_Process -Filter "name='node.exe'" -ErrorAction SilentlyContinue | ForEach-Object {
  if ($_.CommandLine -match 'server\.ts') {
    $null = $pids.Add([int]$_.ProcessId)
  }
}

if ($pids.Count -eq 0) {
  Write-Host "[stop-api] No API process found on port $port."
  exit 0
}

foreach ($procId in $pids) {
  try {
    Stop-Process -Id $procId -Force -ErrorAction Stop
    Write-Host "[stop-api] Stopped PID $procId"
  } catch {
    Write-Host "[stop-api] Could not stop PID $procId : $_"
  }
}

Start-Sleep -Milliseconds 500
$still = netstat -ano 2>$null | Select-String ":$port\s" | Select-String "LISTENING"
if ($still) {
  Write-Host "[stop-api] WARN: port $port may still be in use. Check: netstat -ano | findstr :$port"
  exit 1
}

Write-Host "[stop-api] Port $port is free."
exit 0

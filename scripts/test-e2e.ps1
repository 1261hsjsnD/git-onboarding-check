$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

Push-Location $projectRoot
pnpm build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$server = Start-Process -FilePath 'node' `
  -ArgumentList @('node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1') `
  -WorkingDirectory $projectRoot `
  -WindowStyle Hidden `
  -PassThru

try {
  $ready = $false
  for ($attempt = 0; $attempt -lt 120; $attempt += 1) {
    try {
      $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 1
      if ($response.StatusCode -eq 200) { $ready = $true; break }
    } catch {
      Start-Sleep -Milliseconds 250
    }
  }
  if (-not $ready) { throw 'Next.js test server did not become ready.' }
  $env:PLAYWRIGHT_EXTERNAL_SERVER = '1'
  pnpm exec playwright test
  exit $LASTEXITCODE
} finally {
  if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
  Pop-Location
}

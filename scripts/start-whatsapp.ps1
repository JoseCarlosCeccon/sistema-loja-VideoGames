$ErrorActionPreference='Stop'
$projeto=Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location (Join-Path $projeto 'whatsapp-service')
if(-not(Test-Path '.env')){throw 'Copie .env.example para .env e configure a chave antes de iniciar.'}

$port = 3001
$dryRun = 'true'
foreach ($line in Get-Content -LiteralPath '.env') {
    $t = $line.Trim()
    if ($t -match '^PORT=(\d+)$') { $port = [int]$Matches[1] }
    if ($t -match '^DRY_RUN=(.*)$') { $dryRun = $Matches[1].Trim().ToLowerInvariant() }
}

$listeners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($listeners) {
    $listeners | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {
        if ($_ -and $_ -ne $PID) {
            Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Milliseconds 500
}

if ($dryRun -eq 'false') {
    Write-Host "Iniciando servico WhatsApp (envio real habilitado na porta $port)..." -ForegroundColor Green
} else {
    Write-Host "Iniciando servico WhatsApp em modo simulacao (DRY_RUN=true na porta $port)..." -ForegroundColor Cyan
}
node --no-warnings --env-file-if-exists=.env src/server.mjs

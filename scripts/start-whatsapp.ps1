$ErrorActionPreference = 'Stop'

$env:PATH = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

$projeto = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location (Join-Path $projeto 'whatsapp-service')
if (-not (Test-Path '.env')) {
    Write-Host 'ERRO: Arquivo whatsapp-service\.env nao encontrado. Copie .env.example para .env antes de iniciar.' -ForegroundColor Red
    exit 1
}

$port = 3001
$dryRun = 'true'
foreach ($line in Get-Content -LiteralPath '.env') {
    $t = $line.Trim()
    if ($t -match '^PORT=(\d+)$') { $port = [int]$Matches[1] }
    if ($t -match '^DRY_RUN=(.*)$') { $dryRun = $Matches[1].Trim().ToLowerInvariant() }
}

try {
    $Host.UI.RawUI.WindowTitle = "WhatsApp Acao Games (Porta $port)"
} catch {}

$NodeCmd = "node"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    if (Test-Path "C:\Program Files\nodejs\node.exe") {
        $NodeCmd = "C:\Program Files\nodejs\node.exe"
    } elseif (Test-Path "C:\Program Files (x86)\nodejs\node.exe") {
        $NodeCmd = "C:\Program Files (x86)\nodejs\node.exe"
    } else {
        Write-Host "ERRO: Node.js nao encontrado. Instale o Node.js para rodar o servico de WhatsApp." -ForegroundColor Red
        exit 1
    }
}

function Stop-WhatsAppPortListener {
    param([int]$TargetPort)

    $listeners = Get-NetTCPConnection -LocalPort $TargetPort -State Listen -ErrorAction SilentlyContinue
    if ($listeners) {
        $listeners | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {
            if ($_ -and $_ -ne $PID) {
                Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
            }
        }
        Start-Sleep -Milliseconds 500
    }
}

# Encerra instancias anteriores deste watchdog para evitar dois processos disputando a mesma porta.
try {
    $otherWatchdogs = Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
        Where-Object {
            $_.ProcessId -ne $PID -and
            $_.CommandLine -like '*-File*start-whatsapp.ps1*' -and
            $_.CommandLine -notlike '*-Command*'
        }
    foreach ($proc in $otherWatchdogs) {
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
    }
} catch {}

$ErrorActionPreference = 'Continue'
$restartDelaySeconds = 5

while ($true) {
    Stop-WhatsAppPortListener -TargetPort $port

    $hora = Get-Date -Format 'HH:mm:ss'
    if ($dryRun -eq 'false') {
        Write-Host "[$hora] Iniciando servico WhatsApp (envio real habilitado na porta $port)..." -ForegroundColor Green
    } else {
        Write-Host "[$hora] Iniciando servico WhatsApp em modo simulacao (DRY_RUN=true na porta $port)..." -ForegroundColor Cyan
    }

    & $NodeCmd --no-warnings --env-file-if-exists=.env src/server.mjs
    $exitCode = $LASTEXITCODE

    $horaFim = Get-Date -Format 'HH:mm:ss'
    Write-Host "[$horaFim] AVISO: Servico WhatsApp parou (codigo $exitCode). Reiniciando em $restartDelaySeconds segundos..." -ForegroundColor Red
    Start-Sleep -Seconds $restartDelaySeconds
}

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendScript = Join-Path $Root "scripts\start-backend.ps1"
$FrontendScript = Join-Path $Root "scripts\start-frontend.ps1"
$AppUrl = "http://localhost:5173"
$LogsDir = Join-Path $Root "logs"

New-Item -ItemType Directory -Force $LogsDir | Out-Null

function Test-Port {
    param([int]$Port)

    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $connection = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        if (-not $connection.AsyncWaitHandle.WaitOne(500)) {
            return $false
        }

        $client.EndConnect($connection)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

Write-Host "Iniciando Acao Games..." -ForegroundColor Cyan

$WhatsAppEnv = Join-Path $Root "whatsapp-service\.env"
$WhatsAppScript = Join-Path $Root "scripts\start-whatsapp.ps1"
$WhatsAppEnabled = $false
$WhatsAppProvider = "local_web"
if (Test-Path -LiteralPath $WhatsAppEnv) {
    foreach ($line in Get-Content -LiteralPath $WhatsAppEnv) {
        $t = $line.Trim()
        if ($t -match '^WHATSAPP_ENABLED=(.*)$' -and $Matches[1].Trim().ToLowerInvariant() -eq 'true') {
            $WhatsAppEnabled = $true
        }
        if ($t -match '^WHATSAPP_PROVIDER=(.*)$') {
            $WhatsAppProvider = $Matches[1].Trim().ToLowerInvariant()
        }
    }
}
if ($WhatsAppEnabled -and $WhatsAppProvider -ne 'cloud_api' -and (Test-Path -LiteralPath $WhatsAppScript)) {
    Write-Host "Iniciando servico local de WhatsApp..." -ForegroundColor Cyan
    Start-Process -FilePath powershell.exe `
        -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$WhatsAppScript`"" `
        -WorkingDirectory $Root `
        -WindowStyle Normal
}

# Reiniciar pelo atalho deve carregar o JAR e a configuracao atuais.
# Os scripts individuais encerram os processos anteriores das respectivas portas.
Start-Process -FilePath powershell.exe `
    -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$BackendScript`"" `
    -WorkingDirectory $Root `
    -WindowStyle Normal

Start-Process -FilePath powershell.exe `
    -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$FrontendScript`"" `
    -WorkingDirectory $Root `
    -WindowStyle Normal

Write-Host "Abrindo navegador em $AppUrl..." -ForegroundColor Cyan
Start-Sleep -Seconds 8
Start-Process $AppUrl

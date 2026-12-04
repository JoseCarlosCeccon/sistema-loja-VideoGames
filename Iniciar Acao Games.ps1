$ErrorActionPreference = "Stop"

$env:PATH = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
if (-not $env:JAVA_HOME) {
    $env:JAVA_HOME = [System.Environment]::GetEnvironmentVariable("JAVA_HOME","Machine")
}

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
$WhatsAppPort = 3001
if (Test-Path -LiteralPath $WhatsAppEnv) {
    foreach ($line in Get-Content -LiteralPath $WhatsAppEnv) {
        $t = $line.Trim()
        if ($t -match '^PORT=(\d+)$') {
            $WhatsAppPort = [int]$Matches[1]
        }
        if ($t -match '^WHATSAPP_ENABLED=(.*)$' -and $Matches[1].Trim().ToLowerInvariant() -eq 'true') {
            $WhatsAppEnabled = $true
        }
        if ($t -match '^WHATSAPP_PROVIDER=(.*)$') {
            $WhatsAppProvider = $Matches[1].Trim().ToLowerInvariant()
        }
    }
}
$ShouldStartLocalWhatsApp = $WhatsAppEnabled -and ($WhatsAppProvider -notin @('cloud_api', 'meta_cloud', 'oficial'))
if ($ShouldStartLocalWhatsApp -and (Test-Path -LiteralPath $WhatsAppScript)) {
    Write-Host "Iniciando servico local de WhatsApp..." -ForegroundColor Cyan
    Start-Process -FilePath powershell.exe `
        -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$WhatsAppScript`"" `
        -WorkingDirectory $Root `
        -WindowStyle Normal
    Start-Sleep -Seconds 1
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

Write-Host "Aguardando servicos iniciarem..." -ForegroundColor Cyan
Start-Sleep -Seconds 8

if ($ShouldStartLocalWhatsApp) {
    if (Test-Port -Port $WhatsAppPort) {
        Write-Host "Servico local de WhatsApp respondendo na porta $WhatsAppPort." -ForegroundColor Green
    } else {
        Write-Host "AVISO: Servico local de WhatsApp NAO esta respondendo na porta $WhatsAppPort!" -ForegroundColor Red
        Write-Host "Verifique a janela 'WhatsApp Acao Games' para conferir o erro ou ler o QR Code." -ForegroundColor Yellow
    }
}

Write-Host "Abrindo navegador em $AppUrl..." -ForegroundColor Cyan
Start-Process $AppUrl

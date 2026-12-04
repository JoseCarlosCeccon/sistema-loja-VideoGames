$ErrorActionPreference = "Stop"

$env:PATH = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
if (-not $env:JAVA_HOME) {
    $env:JAVA_HOME = [System.Environment]::GetEnvironmentVariable("JAVA_HOME","Machine")
}

$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$BackendDir = Join-Path $Root "backend"
$MavenWrapper = Join-Path $BackendDir "mvnw.cmd"
$BackendJar = Join-Path $BackendDir "target\acaogames-backend-1.0.0.jar"
$DataDir = Join-Path $Root "data"
$LogDir = Join-Path $Root "logs"

New-Item -ItemType Directory -Force $DataDir | Out-Null
New-Item -ItemType Directory -Force $LogDir | Out-Null

$Port8080Proc = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
if ($Port8080Proc) {
    Write-Host "Encerrando processo anterior rodando na porta 8080 (PID: $Port8080Proc)..." -ForegroundColor Yellow
    Stop-Process -Id $Port8080Proc -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
}

Set-Location $BackendDir
$WhatsAppEnv = Join-Path $Root 'whatsapp-service/.env'
$WhatsAppPort = 3001
if (Test-Path -LiteralPath $WhatsAppEnv) {
    foreach ($line in Get-Content -LiteralPath $WhatsAppEnv) {
        $trimmed = $line.Trim()
        if ($trimmed -eq '' -or $trimmed.StartsWith('#')) {
            continue
        }
        if ($trimmed -match '^PORT=(\d+)$') {
            $WhatsAppPort = [int]$Matches[1]
        }
        if ($trimmed -match '^(WHATSAPP_[A-Z0-9_]+)=(.*)$') {
            $value = $Matches[2].Trim()
            if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            [Environment]::SetEnvironmentVariable($Matches[1], $value, 'Process')
        }
    }
}

$WhatsAppScript = Join-Path $Root 'scripts\start-whatsapp.ps1'
$WhatsAppEnabled = ($env:WHATSAPP_ENABLED -and $env:WHATSAPP_ENABLED.Trim().ToLowerInvariant() -eq 'true')
$WhatsAppProvider = if ($env:WHATSAPP_PROVIDER) { $env:WHATSAPP_PROVIDER.Trim().ToLowerInvariant() } else { 'local_web' }
if ($WhatsAppEnabled -and $WhatsAppProvider -notin @('cloud_api', 'meta_cloud', 'oficial') -and (Test-Path -LiteralPath $WhatsAppScript)) {
    $waListening = Get-NetTCPConnection -LocalPort $WhatsAppPort -State Listen -ErrorAction SilentlyContinue
    $waScriptRunning = $null
    try {
        $waScriptRunning = Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
            Where-Object {
                $_.CommandLine -like '*-File*start-whatsapp.ps1*' -and
                $_.CommandLine -notlike '*-Command*'
            }
    } catch {}
    if (-not $waListening -and -not $waScriptRunning) {
        Write-Host "Servico local de WhatsApp nao esta ativo. Iniciando scripts\start-whatsapp.ps1..." -ForegroundColor Cyan
        Start-Process -FilePath powershell.exe `
            -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$WhatsAppScript`"" `
            -WorkingDirectory $Root `
            -WindowStyle Normal
    }
}

Write-Host "Backend Acao Games" -ForegroundColor Cyan

$JavaCmd = "java"
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME "bin\java.exe"))) {
        $JavaCmd = Join-Path $env:JAVA_HOME "bin\java.exe"
    } elseif (Test-Path "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot\bin\java.exe") {
        $JavaCmd = "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot\bin\java.exe"
    }
}

if (Test-Path $BackendJar) {
    Write-Host "Iniciando pelo JAR..." -ForegroundColor Green
    & $JavaCmd -jar $BackendJar
    exit $LASTEXITCODE
}

if (Test-Path $MavenWrapper) {
    Write-Host "Iniciando com Maven Wrapper..." -ForegroundColor Green
    & $MavenWrapper spring-boot:run
    exit $LASTEXITCODE
}

$Maven = Get-Command mvn -ErrorAction SilentlyContinue
if ($Maven) {
    Write-Host "Iniciando com Maven..." -ForegroundColor Green
    mvn spring-boot:run
    exit $LASTEXITCODE
}

Write-Host "Nao foi possivel iniciar o backend." -ForegroundColor Red
Write-Host "Instale o Maven ou gere o arquivo backend\target\acaogames-backend-1.0.0.jar." -ForegroundColor Red
Read-Host "Pressione Enter para fechar"


# ==============================================================================
# SCRIPT DE BACKUP AUTOMÁTICO - AÇÃO GAMES -> GOOGLE DRIVE
# ==============================================================================
# Para alterar a pasta de destino em outro computador, basta modificar a variável $DestinationDir abaixo.

param (
    [string]$DestinationDir = "G:\My Drive\BackUP dados loja",
    [int]$DaysToKeep = 30
)

$ErrorActionPreference = "Stop"

# Localização automática da pasta do projeto e do banco de dados
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$DataDir = Join-Path $ProjectRoot "data"
$DbFile = Join-Path $DataDir "acaogames.db"
$LogFile = Join-Path $ScriptDir "backup.log"

function Write-Log {
    param ([string]$Message, [string]$Type = "INFO")
    $Timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $Line = "[$Timestamp] [$Type] $Message"
    Write-Host $Line
    try {
        Add-Content -Path $LogFile -Value $Line -ErrorAction SilentlyContinue
        if (Test-Path $DestinationDir) {
            $DriveLog = Join-Path $DestinationDir "backup.log"
            Add-Content -Path $DriveLog -Value $Line -ErrorAction SilentlyContinue
        }
    } catch {}
}

Write-Log "Iniciando rotina de backup do sistema Ação Games..."

# 1. Verificar se o banco de dados existe
if (-not (Test-Path $DbFile)) {
    Write-Log "ERRO CRÍTICO: Banco de dados não encontrado em '$DbFile'." "ERROR"
    exit 1
}

# 2. Verificar/Criar pasta de destino no Google Drive
if (-not (Test-Path $DestinationDir)) {
    try {
        Write-Log "Pasta de destino não encontrada. Tentando criar '$DestinationDir'..."
        New-Item -ItemType Directory -Path $DestinationDir -Force | Out-Null
        Write-Log "Pasta de destino criada com sucesso."
    } catch {
        Write-Log "ERRO: Não foi possível acessar ou criar a pasta no Google Drive ('$DestinationDir'). Verifique se o Google Drive está conectado." "ERROR"
        exit 1
    }
}

# 3. Gerar nome do arquivo de backup com data e hora
$TimestampStr = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$BackupZipName = "backup_acaogames_$TimestampStr.zip"
$BackupZipPath = Join-Path $DestinationDir $BackupZipName
$TempDir = Join-Path $env:TEMP "acaogames_backup_staging_$TimestampStr"

try {
    # Cria pasta temporária para empacotar os arquivos do SQLite
    New-Item -ItemType Directory -Path $TempDir -Force | Out-Null

    # Copia o banco principal e arquivos de transações WAL/SHM se existirem
    Copy-Item -Path $DbFile -Destination (Join-Path $TempDir "acaogames.db") -Force
    
    $WalFile = Join-Path $DataDir "acaogames.db-wal"
    if (Test-Path $WalFile) {
        Copy-Item -Path $WalFile -Destination (Join-Path $TempDir "acaogames.db-wal") -Force
    }
    
    $ShmFile = Join-Path $DataDir "acaogames.db-shm"
    if (Test-Path $ShmFile) {
        Copy-Item -Path $ShmFile -Destination (Join-Path $TempDir "acaogames.db-shm") -Force
    }

    # Compacta em formato .zip direto no Google Drive
    Compress-Archive -Path "$TempDir\*" -DestinationPath $BackupZipPath -CompressionLevel Optimal -Force
    
    $Size = (Get-Item $BackupZipPath).Length
    $SizeKB = [math]::Round($Size / 1KB, 2)
    Write-Log "SUCESSO: Backup gerado com sucesso em '$BackupZipPath' ($SizeKB KB)." "SUCCESS"

} catch {
    Write-Log "FALHA ao gerar backup: $_" "ERROR"
    exit 1
} finally {
    # Limpa pasta temporária
    if (Test-Path $TempDir) {
        Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

# 4. Limpeza de backups antigos (Retenção)
try {
    $CutoffDate = (Get-Date).AddDays(-$DaysToKeep)
    $OldBackups = Get-ChildItem -Path $DestinationDir -Filter "backup_acaogames_*.zip" | Where-Object { $_.LastWriteTime -lt $CutoffDate }
    
    foreach ($File in $OldBackups) {
        Write-Log "Removendo backup antigo expirado: $($File.Name) (criado em $($File.LastWriteTime))" "INFO"
        Remove-Item -Path $File.FullName -Force
    }
} catch {
    Write-Log "Aviso ao tentar limpar backups antigos: $_" "WARN"
}

Write-Log "Rotina de backup finalizada."

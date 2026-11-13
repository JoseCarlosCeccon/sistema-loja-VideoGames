@echo off
chcp 65001 >nul
title Backup Acao Games -> Google Drive

echo ========================================================
echo     INICIANDO BACKUP DO SISTEMA ACAO GAMES
echo ========================================================
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0backup-google-drive.ps1"

if %ERRORLEVEL% equ 0 (
    echo.
    echo ========================================================
    echo  [OK] Backup concluido e salvo no Google Drive!
    echo ========================================================
) else (
    echo.
    echo ========================================================
    echo  [ERRO] Ocorreu uma falha durante o backup.
    echo  Verifique o arquivo de log em scripts\backup.log
    echo ========================================================
)

timeout /t 5 >nul
exit /b %ERRORLEVEL%

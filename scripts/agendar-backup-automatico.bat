@echo off
chcp 65001 >nul
title Agendamento de Backup Automatico - Acao Games

echo ========================================================
echo    CONFIGURAR BACKUP AUTOMATICO NO WINDOWS
echo ========================================================
echo.

:: Verifica privilegios de administrador
net session >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [AVISO] Este script precisa ser executado como Administrador.
    echo.
    echo Por favor, clique com o BOTAO DIREITO neste arquivo
    echo e escolha: "Executar como Administrador".
    echo.
    pause
    exit /b 1
)

set "BAT_PATH=%~dp0executar-backup.bat"

echo Registrando tarefa automatica no Agendador do Windows...
echo - Horario principal: Todos os dias as 22:00 (Fechamento da loja)
echo - Horario intermediario: Todos os dias as 13:00 (Almoco)
echo.

:: Cria tarefa das 22h
schtasks /create /tn "AcaoGames_Backup_Noite" /tr "\"%BAT_PATH%\"" /sc daily /st 22:00 /f /rl highest >nul
if %ERRORLEVEL% neq 0 (
    echo [ERRO] Falha ao criar a tarefa das 22:00.
    pause
    exit /b 1
)

:: Cria tarefa das 13h
schtasks /create /tn "AcaoGames_Backup_Tarde" /tr "\"%BAT_PATH%\"" /sc daily /st 13:00 /f /rl highest >nul
if %ERRORLEVEL% neq 0 (
    echo [ERRO] Falha ao criar a tarefa das 13:00.
    pause
    exit /b 1
)

echo ========================================================
echo  [SUCESSO] Tarefas agendadas com sucesso no Windows!
echo ========================================================
echo.
echo As tarefas criadas foram:
echo  1. AcaoGames_Backup_Tarde (executa diariamente as 13:00)
echo  2. AcaoGames_Backup_Noite (executa diariamente as 22:00)
echo.
echo Elas salvarao automaticamente os backups na pasta:
echo   G:\My Drive\BackUP dados loja
echo.
echo Para testar agora mesmo, voce pode abrir a pasta "scripts"
echo e dar dois cliques em "executar-backup.bat".
echo ========================================================
echo.
pause

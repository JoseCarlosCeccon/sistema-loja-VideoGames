$ErrorActionPreference='Stop'
$projeto=Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location (Join-Path $projeto 'whatsapp-service')
if(-not(Test-Path '.env')){throw 'Copie .env.example para .env e configure a chave antes de iniciar.'}
Write-Host 'Iniciando integracao local. Por padrao, somente simulacao; nao envia mensagens.' -ForegroundColor Cyan
node --no-warnings --env-file-if-exists=.env src/server.mjs

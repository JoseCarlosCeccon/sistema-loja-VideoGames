$ErrorActionPreference = 'Stop'
Write-Host 'Acesso do tecnico pelo Wi-Fi da loja' -ForegroundColor Cyan
Write-Host 'Inicie o sistema no PC e conecte o celular na mesma rede.'
$enderecos = Get-NetIPConfiguration | Where-Object { $_.NetAdapter.Status -eq 'Up' -and $_.IPv4Address } | ForEach-Object { $_.IPv4Address.IPAddress } | Where-Object { $_ -ne '127.0.0.1' -and $_ -notlike '169.254.*' }
foreach ($endereco in $enderecos) { Write-Host "Abra no navegador do celular: http://${endereco}:5173" -ForegroundColor Green }
if (-not $enderecos) { Write-Host 'Nenhum endereco IPv4 ativo foi encontrado. Confira a conexao da rede.' -ForegroundColor Yellow }
Write-Host 'Entre com uma conta de perfil TECNICO. O acesso depende do PC ligado e da rede permitir comunicacao entre dispositivos.'
Write-Host 'Este script apenas mostra os enderecos; nao altera firewall ou roteador.'

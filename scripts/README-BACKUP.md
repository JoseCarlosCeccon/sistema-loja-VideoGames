# 📦 Sistema de Backup Automático para o Google Drive - Ação Games

Este conjunto de scripts realiza o backup automático e seguro do banco de dados do sistema (`acaogames.db`) diretamente para a sua pasta sincronizada do Google Drive.

---

## 📁 Arquivos Criados na Pasta `scripts/`

1. **`backup-google-drive.ps1`**
   * Script principal do PowerShell.
   * Cria backups com carimbo de data e hora (ex.: `backup_acaogames_2026-11-12_22-00-00.zip`).
   * Compacta o banco de dados de forma segura (preservando integridade mesmo com o sistema aberto).
   * Mantém o histórico dos últimos 30 dias (remove backups mais antigos automaticamente para não lotar o Google Drive).
   * Registra histórico de execuções no arquivo `backup.log`.

2. **`executar-backup.bat`**
   * Atalho simples em arquivo de lote (`.bat`).
   * Permite rodar o backup manualmente a qualquer momento com apenas **dois cliques**.

3. **`agendar-backup-automatico.bat`**
   * Instalador automático para o **Agendador de Tarefas do Windows**.
   * Ao ser executado como Administrador, cria duas rotinas diárias:
     * **13:00** (Horário de almoço)
     * **22:00** (Fechamento da loja)

---

## 🚀 Como Configurar no Outro Computador (Passo a Passo)

### 1. Pré-requisito
Certifique-se de que o aplicativo oficial **Google Drive para Computador** está instalado e logado na conta Google da loja.

### 2. Verificar a Pasta de Destino
O script já está pré-configurado para o endereço que você informou:
```
G:\My Drive\BackUP dados loja
```
> **Nota**: Se no outro computador o Google Drive estiver em outra letra (por exemplo, `D:\` ou `H:\`), basta abrir o arquivo `backup-google-drive.ps1` no Bloco de Notas e alterar a linha 7:
> ```powershell
> [string]$DestinationDir = "G:\My Drive\BackUP dados loja",
> ```

### 3. Testar a Execução Manual
1. Abra a pasta `scripts` do projeto.
2. Dê **dois cliques** no arquivo **`executar-backup.bat`**.
3. Uma janela preta abrirá por alguns segundos e exibirá a mensagem de sucesso: `[OK] Backup concluido e salvo no Google Drive!`.
4. Abra o seu Google Drive e confira o arquivo `.zip` gerado dentro da pasta `BackUP dados loja`.

### 4. Ativar o Backup Automático no Windows
1. Clique com o **botão direito** no arquivo **`agendar-backup-automatico.bat`**.
2. Selecione **"Executar como Administrador"**.
3. O Windows criará as tarefas agendadas silenciosas para as **13:00** e **22:00**.
4. Pronto! A partir desse momento, o backup será executado todos os dias de forma 100% automática, mesmo que o sistema web esteja fechado ou aberto.

# Acao Games

Sistema web para loja de videogames, com backend em Spring Boot e frontend em React/Vite.

## Estrutura

```text
backend/     API Java + Spring Boot
frontend/    Aplicacao React + Vite
scripts/     Atalhos PowerShell para iniciar backend e frontend
```

## Banco de dados

- SGBD: SQLite, embarcado no backend
- Arquivo local: `data/acaogames.db`
- Schema: `backend/src/main/resources/schema.sql`
- A estrutura e os dados iniciais sao criados automaticamente na primeira execucao.
- Nao e necessario instalar PostgreSQL, pgAdmin ou qualquer servidor de banco.

Para fazer backup, feche o sistema e copie o arquivo `data/acaogames.db`. Os arquivos auxiliares
`acaogames.db-wal` e `acaogames.db-shm`, quando existirem, tambem devem ser copiados se o sistema
nao puder ser encerrado antes do backup.

O schema inclui:

- clientes
- usuarios do sistema
- equipamentos
- produtos, incluindo foto do produto
- ordens de servico
- vendas e itens de venda
- caixa
- movimentacoes de estoque
- tabelas historicas de orcamento, garantia e itens de servico

## Backend

- Stack: Java 8 + Spring Boot 2.7 + SQLite
- Porta padrao: `8080`
- Maven Wrapper incluido: use `backend/mvnw.cmd` no Windows ou `backend/mvnw` em Unix/macOS.

### Requisitos

Use um JDK, nao apenas JRE. No Windows, o wrapper tenta usar `C:\Program Files\Java\jdk1.8.0_111` quando existir. Em outros ambientes, configure `JAVA_HOME` para um JDK compativel.

### Variaveis

```text
SPRING_DATASOURCE_URL=jdbc:sqlite:../data/acaogames.db?busy_timeout=5000&foreign_keys=on&journal_mode=WAL
APP_CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
APP_DEFAULT_USER_ID=1
```

`SPRING_DATASOURCE_URL` e opcional. Sem essa variavel, o sistema usa automaticamente
`data/acaogames.db` na raiz do projeto.

### Como rodar

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

Ou use:

```powershell
.\scripts\start-backend.ps1
```

O atalho usa primeiro o JAR pronto, que consome menos recursos na inicializacao. Para gerar ou
atualizar esse arquivo depois de alterar o backend, execute `backend\mvnw.cmd package`.

### Autenticacao

O endpoint publico de login e:

```text
POST /api/usuarios/login
```

As demais rotas `/api/**` exigem token Bearer:

```text
Authorization: Bearer <token>
```

O frontend salva o token da sessao e envia automaticamente nas chamadas HTTP. URLs de PDF e imagem tambem recebem o token via query string gerada pelo helper da API.

### Endpoints ativos principais

```text
GET /api/dashboard
GET|POST|PUT|DELETE /api/clientes
GET|POST|PUT|DELETE /api/produtos
GET|POST|PUT|DELETE /api/equipamentos
GET|POST|PUT|DELETE /api/ordens-servico
POST /api/ordens-servico/{id}/saida
GET /api/ordens-servico/{id}/pdf
GET|POST|PUT|DELETE /api/vendas
GET /api/vendas/{id}/pdf
GET|POST|PUT|DELETE /api/movimentos-caixa
GET /api/movimentos-caixa/saldo
GET /api/movimentos-caixa/saldo-hoje
GET /api/relatorios/caixa
GET /api/relatorios/vendas
GET /api/relatorios/ordens
GET /api/relatorios/estoque
GET /api/relatorios/clientes
GET /api/relatorios/produtos
GET /api/relatorios/produtos/{idProduto}/vendas
```

Os relatorios aceitam:

```text
inicio=YYYY-MM-DD
fim=YYYY-MM-DD
busca=texto
page=0
size=20
```

O relatorio de produtos tambem aceita filtros de produto, categoria, movimentacao e ordenacao.
As regras de agregacao, comparacao e a limitacao de custo historico estao documentadas em
`docs/relatorio-produtos.md`.

O padrao de ordenacao por cabecalho aplicado a Produtos, Ordens de Servico, Clientes e Estoque esta
documentado em `docs/ordenacao-tabelas.md`.

O refinamento visual e as fontes de dados reutilizadas pela Home estao documentados em
`docs/home-dashboard.md`.

O menu compacto de usuario e o padrao visual dos status de OS estao documentados em
`docs/header-status-ui.md`.

O sistema visual compartilhado das tabelas de Clientes, Estoque, Ordens de Servico, Equipamentos
e Caixa esta documentado em `docs/padrao-visual-tabelas.md`.

## Frontend

- Stack: React 18 + Vite
- Porta padrao: `5173`
- Proxy local: `/api` para `http://localhost:8080`

### Como rodar

```powershell
cd frontend
npm install
npm run build
npm run preview
```

Ou use:

```powershell
.\scripts\start-frontend.ps1
```

O script inicia o build compilado, reduzindo o trabalho do navegador e do Node no PC da loja. Se a pasta `dist` ainda nao existir, o build e criado automaticamente uma unica vez.

## Área técnica no celular

O perfil **Técnico** possui uma área própria, disponível no navegador do celular quando ele estiver na mesma rede Wi-Fi do computador que executa o sistema. Ela permite:

- consultar ordens em um quadro por etapa: Para orçar, Aguardando aprovação, Em reparo e Pronto;
- registrar diagnóstico, serviço proposto e valor do orçamento;
- alterar os status técnicos do aparelho e marcar a OS como pronta;
- consultar estoque sem alterar quantidades;
- consultar os aparelhos entregues, incluindo a data de entrega;
- pesquisar por OS, cliente, aparelho ou número de série.

Para acessar pelo celular ou por outro computador na mesma rede local da loja, abra `http://IP-DO-PC:5173`. Substitua `IP-DO-PC` pelo IPv4 do computador servidor da loja, por exemplo `http://192.168.1.10:5173`. O frontend e o backend devem estar em execução no computador servidor.

As mensagens de WhatsApp não exigem WhatsApp Web nem o aplicativo WhatsApp instalados no PC ou celular do técnico: todo o enfileiramento e o disparo acontecem centralizados no computador servidor da loja. A entrega ao cliente e a movimentação do caixa continuam restritas ao atendimento.

## Notificações de WhatsApp (Orçamento e Aparelho Pronto)

O sistema gera e registra automaticamente duas notificações em português a partir dos modelos editáveis em `whatsapp-service/templates.json`:

1. **Orçamento (`ORCAMENTO`)**: ao registrar o orçamento (tanto na **Área do Técnico** quanto em **Equipamentos e OS**), há dois botões: **Salvar orçamento** (salva em `AGUARDANDO_APROVACAO` sem enviar WhatsApp) e **Salvar e avisar cliente** (salva o orçamento e dispara a notificação automática via `notificarCliente: true`), incluindo nome do cliente, número da OS, aparelho, serviço proposto e valor.
2. **Aparelho pronto (`PRONTO`)**: disparado quando a OS é marcada como `PRONTO` — inclui nome do cliente, número da OS e aparelho, avisando que está disponível para retirada.

### Segurança, deduplicação e falhas

- **Telefone validado e normalizado**: converte telefones brasileiros para `55 + DDD + número` (com fallback automático para o 9º dígito no WhatsApp Web). Telefones inválidos não bloqueiam o técnico nem o atendimento e ficam registrados como `FALHA` para correção e reenvio.
- **Deduplicação**: cada evento gera uma chave única por OS, tipo e conteúdo relevante (`PRONTO` não duplica se observações ou diagnóstico forem editados após conclusão; `ORCAMENTO` gera nova mensagem apenas se o orçamento mudar).
- **Não bloqueante e persistente**: se o serviço de WhatsApp estiver offline, a OS é salva normalmente e a fila (`whatsapp_outbox` no SQLite) registra `PENDENTE`, `ENVIADO`, `FALHA`, `INCERTO` ou `SIMULADO`.
- **Reenvio manual controlado**: na tela **Equipamentos e OS**, o botão **WhatsApp** (e os **Detalhes da OS**) permite filtrar falhas, conferir o erro e clicar em **Tentar novamente**. Mensagens com status `ENVIADO` são bloqueadas para impedir duplicidade. O técnico visualiza apenas o status resumido da notificação na OS, sem acesso ao painel administrativo nem à entrega/pagamento.

### Arquitetura na rede local (PC principal x PC do técnico)

- O técnico acessando pelo navegador em outro PC ou celular da rede **não precisa abrir WhatsApp Web nem instalar o app do WhatsApp** na máquina dele.
- **No servidor local**:
  - Ter o WhatsApp Web aberto manualmente no navegador serve apenas para os atendentes conversarem com os clientes.
  - O módulo local `whatsapp-service` usa uma sessão própria automatizada (Chrome/Edge local via `whatsapp-web.js`, salva em `whatsapp-service/data/session`) ou a **API Oficial (Meta Cloud API)**.

### Riscos e limitações da integração não oficial (WhatsApp Web local)

- `whatsapp-web.js` depende de automação do navegador sobre o WhatsApp Web e **não é uma API oficial da Meta**: atualizações do WhatsApp Web podem quebrar o seletor/login temporariamente, sessões podem desconectar exigindo novo QR Code e envios em massa ou fora de padrão podem sofrer bloqueio/suspensão da conta pelo WhatsApp.
- Por padrão de segurança (`WHATSAPP_ENABLED=false` e `DRY_RUN=true`), nenhuma mensagem real é enviada até a ativação e validação explícitas no servidor.

### Como configurar e iniciar no modo local (`local_web`)

1. Instale as dependências em `whatsapp-service`:
   ```powershell
   cd whatsapp-service
   npm install
   ```
2. Copie `.env.example` para `.env` (caso ainda não exista) e preencha no arquivo `whatsapp-service/.env` (nunca versione este arquivo):
   - `WHATSAPP_SECRET`: chave compartilhada com pelo menos 32 caracteres.
   - `WHATSAPP_PROVIDER=local_web`
   - `EXPECTED_SENDER`: número do WhatsApp Business da loja (`55` + DDD + número).
   - `TEST_RECIPIENT`: número de teste autorizado (`55` + DDD + número).
   - Teste controlado: `WHATSAPP_ENABLED=true`, `DRY_RUN=false`, `SEND_TO_CUSTOMERS=false` (envia apenas para `TEST_RECIPIENT`).
   - Produção na loja: após comprovar os testes reais com `TEST_RECIPIENT`, altere `SEND_TO_CUSTOMERS=true`.
3. Inicie o serviço local e leia o QR Code no WhatsApp Business do celular (*Aparelhos conectados*):
   ```powershell
   .\scripts\start-whatsapp.ps1
   ```
4. Reinicie o backend (`.\scripts\start-backend.ps1` ou `Iniciar Acao Games.ps1`, que lê automaticamente `whatsapp-service/.env` e inicia o serviço quando `WHATSAPP_ENABLED=true`).

### Como ativar a integração oficial (WhatsApp Cloud API — Meta)

A estrutura oficial já está pronta em `MetaCloudWhatsAppSender`. Quando optar pelo canal oficial estável e sem dependência de sessão Web/QR Code:

1. No portal **Meta for Developers / WhatsApp Business Platform**, configure a conta comercial e obtenha:
   - **Token de acesso permanente** (`WHATSAPP_CLOUD_ACCESS_TOKEN`)
   - **ID do número de telefone** (`WHATSAPP_CLOUD_PHONE_NUMBER_ID`)
2. Cadastre e aguarde aprovação de dois templates utilitários em `pt_BR`:
   - `acao_games_orcamento` com 5 variáveis no corpo (`{{1}}` cliente, `{{2}}` número da OS, `{{3}}` aparelho, `{{4}}` serviço proposto, `{{5}}` valor)
   - `acao_games_aparelho_pronto` com 3 variáveis no corpo (`{{1}}` cliente, `{{2}}` número da OS, `{{3}}` aparelho)
3. Em `whatsapp-service/.env`, configure e reinicie o backend (`start-whatsapp.ps1` não precisa ficar aberto nesse modo):
   ```env
   WHATSAPP_ENABLED=true
   WHATSAPP_PROVIDER=cloud_api
   WHATSAPP_CLOUD_ACCESS_TOKEN=seu_token_meta
   WHATSAPP_CLOUD_PHONE_NUMBER_ID=seu_phone_number_id
   WHATSAPP_CLOUD_TEMPLATE_ORCAMENTO=acao_games_orcamento
   WHATSAPP_CLOUD_TEMPLATE_PRONTO=acao_games_aparelho_pronto
   WHATSAPP_CLOUD_TEMPLATE_LANG=pt_BR
   ```

Consulte também `whatsapp-service/README.md` para detalhes operacionais das filas e endpoints internos.

## Regras de cadastro de clientes

O telefone é único por cliente. Ao cadastrar ou editar, o sistema identifica um número já usado durante a digitação e impede o salvamento até que seja informado outro número. A validação também é aplicada pela API para evitar duplicidade em qualquer acesso ao sistema.

## Validacao

Backend:

```powershell
cd backend
.\mvnw.cmd test
```

Frontend (execute `npm test` e `npm run build` em `frontend`):

```powershell
cd frontend
npm run build
```

Serviço local de WhatsApp:

```powershell
cd whatsapp-service
npm test
```

## Modulos removidos da API publica

Foram removidos endpoints sem tela/consumo atual:

- garantias
- orcamentos
- itens de servico
- itens de venda direto
- movimentacoes de estoque direto
- CRUD publico de usuarios

As tabelas historicas continuam no schema para preservar compatibilidade com o banco informado.

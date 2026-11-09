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

Para acessar pelo celular, abra `http://IP-DO-PC:5173`. Substitua `IP-DO-PC` pelo IPv4 do computador da loja, por exemplo `http://192.168.1.10:5173`. O frontend e o backend devem estar em execução no PC.

As mensagens de WhatsApp permanecem preparadas no servidor para integração posterior. A entrega ao cliente e a movimentação do caixa continuam sendo registradas pelo atendimento.

## Regras de cadastro de clientes

O telefone é único por cliente. Ao cadastrar ou editar, o sistema identifica um número já usado durante a digitação e impede o salvamento até que seja informado outro número. A validação também é aplicada pela API para evitar duplicidade em qualquer acesso ao sistema.

## Validacao

Backend:

```powershell
cd backend
.\mvnw.cmd test
```

Frontend:

```powershell
cd frontend
npm run build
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

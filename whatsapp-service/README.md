# Serviço local de WhatsApp (`whatsapp-service`)

Serviço Node.js que executa no computador servidor da Ação Games para integrar o sistema Java/Spring Boot com o WhatsApp Web local via `whatsapp-web.js`.

> **Importante:** Quando o backend estiver configurado com `WHATSAPP_PROVIDER=cloud_api` (API oficial da Meta), este processo local não é necessário — o próprio backend envia diretamente para `graph.facebook.com`.

## O que esta camada faz

- Escuta apenas localmente em `127.0.0.1` (`PORT=3001`), protegida por `X-Integration-Key` (`WHATSAPP_SECRET`).
- Formata e renderiza os modelos de `templates.json` (`ORCAMENTO` e `PRONTO`) em português, respeitando horário de Brasília (`Bom dia` / `Boa tarde` / `Boa noite`).
- Possui fila idempotente própria em `data/queue.db` e suporte síncrono em `POST /send` (usado pelo `WhatsAppOutbox` do Java) além de `GET /status`, `POST /events`, `GET /messages/:key`, `POST /messages/:key/confirm` e `POST /messages/:key/cancel`.
- Trata números brasileiros com e sem o 9º dígito (`getNumberId`) antes de enviar.
- Detecta automaticamente Chrome ou Edge instalados no Windows (ou utiliza `PUPPETEER_EXECUTABLE_PATH`), evitando falha por navegador não baixado pelo Puppeteer.

## Modelos editáveis (`templates.json`)

Edite `whatsapp-service/templates.json` para ajustar os textos mantendo os marcadores entre chaves:

- `ORCAMENTO`: `{saudacao}`, `{cliente}`, `{os}`, `{equipamento}`, `{diagnostico}`, `{servico}`, `{valor}`
- `PRONTO`: `{saudacao}`, `{cliente}`, `{os}`, `{equipamento}`

Após editar `templates.json`, reinicie o backend Java e o `whatsapp-service` para que o preview e o envio reflitam o novo texto.

## Variáveis em `.env`

Nunca versione `.env` ou `data/` (ambos estão no `.gitignore`).

| Variável | Descrição |
|---|---|
| `PORT` | Porta local do serviço Node (padrão `3001`). |
| `WHATSAPP_SECRET` | Chave compartilhada entre backend Java e Node (mínimo 32 caracteres). |
| `WHATSAPP_ENABLED` | `true` para habilitar o enfileiramento e envio no backend Java. |
| `WHATSAPP_PROVIDER` | `local_web` (WhatsApp Web local) ou `cloud_api` (API oficial Meta). |
| `WHATSAPP_URL` | Endereço local do serviço Node (padrão `http://127.0.0.1:3001`). |
| `WHATSAPP_MAX_ATTEMPTS` | Máximo de tentativas automáticas antes de marcar como `FALHA` (padrão `3`). |
| `DRY_RUN` | `true` mantém simulação sem abrir navegador; `false` habilita conexão via QR Code. |
| `SEND_TO_CUSTOMERS` | `false` limita o envio ao número `TEST_RECIPIENT`; `true` libera clientes reais. |
| `EXPECTED_SENDER` | Número WhatsApp Business conectado (`55` + DDD + número). |
| `TEST_RECIPIENT` | Número autorizado para testes reais antes de liberar `SEND_TO_CUSTOMERS=true`. |
| `PUPPETEER_EXECUTABLE_PATH` | Opcional: caminho explícito para `chrome.exe` ou `msedge.exe`. |

## Limitações e riscos (`local_web`)

- A integração não oficial (`whatsapp-web.js`) simula um navegador WhatsApp Web com sessão persistida em `data/session`. Ela não controla a aba manual aberta no Chrome/Edge do atendente e não precisa estar aberta no PC ou celular do técnico.
- Pode desconectar com atualizações do WhatsApp Web ou sofrer restrições/bloqueios caso seja usada para envios em volume fora das políticas do WhatsApp.
- Em quedas durante o envio, o registro fica como `INCERTO` e não é reenviado automaticamente até conferência e clique em **Tentar novamente** na tela do sistema.

## Inicialização e testes

```powershell
# Na pasta whatsapp-service
npm install
npm test

# Iniciar serviço local (pela raiz do projeto)
.\scripts\start-whatsapp.ps1
```

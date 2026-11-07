# WhatsApp local — base da integração

O PC da loja hospeda o Java e este serviço Node.js. Integração não oficial via whatsapp-web.js. A conexão pode cair ou ser restringida pelo WhatsApp. Nenhuma mensagem foi enviada na implantação desta base.

## Estado entregue

- `.env` local criado com chave aleatória; não publicar nem copiar para o GitHub.
- `DRY_RUN=true`, `WHATSAPP_ENABLED=false`, `SEND_TO_CUSTOMERS=false`.
- Simulação inicia sem instalar dependências. Requer Node 22.14 ou superior.
- Java só cria novos avisos quando WHATSAPP_ENABLED=true estiver carregado na inicialização.
- Eventos antigos do histórico técnico não são importados.

## Iniciar em simulação

Execute `scripts/start-whatsapp.ps1` a partir do projeto. O serviço escuta somente em 127.0.0.1:3001. O Java utiliza a mesma chave, carregada por `start-backend.ps1`. A simulação armazena eventos, mas nunca os considera enviados e não conecta ao WhatsApp.

O serviço é iniciado separadamente de propósito: não é registrado como serviço Windows nem abre portas no firewall. Para uso contínuo, o processo precisa permanecer funcionando junto ao sistema.

## Campos para configurar depois

| Campo | Uso |
|---|---|
| EXPECTED_SENDER | Número do WhatsApp Business da loja, com 55 e DDD |
| TEST_RECIPIENT | Número autorizado para teste, com 55 e DDD |
| WHATSAPP_ENABLED | Habilita geração e encaminhamento de novos avisos no Java |
| DRY_RUN | true impede conexão e envio; false permite conexão por QR |
| SEND_TO_CUSTOMERS | false permite apenas eventos destinados ao número TEST_RECIPIENT |
| WHATSAPP_SECRET | Chave compartilhada entre Java e Node; já gerada localmente |

Para conectar realmente: instalar dependências com `npm install` nesta pasta; preencher EXPECTED_SENDER e TEST_RECIPIENT; manter SEND_TO_CUSTOMERS=false; mudar DRY_RUN=false e reiniciar o serviço. Escanear o QR Code no WhatsApp Business da loja em Aparelhos conectados. Ele usa uma sessão própria; não controla a aba que já estava aberta.

Para testar o fluxo completo: WHATSAPP_ENABLED=true, reiniciar backend, cadastrar uma OS de teste cujo cliente tenha telefone TEST_RECIPIENT. Registrar orçamento e marcar pronto somente após autorização. Os avisos para outros números são bloqueados neste modo, não redirecionados ao telefone de teste. Não habilitar clientes reais sem revisar os testes e a fila.

## Mensagens

Editar `templates.json` e reiniciar o Node. Marcadores: {cliente}, {os}, {equipamento}, {diagnostico}, {servico}, {valor}. Não adicionar instruções de código: os modelos são apenas texto. As origens são o cliente e aparelho da OS e os campos do orçamento. Orçamentos sem diagnóstico, serviço ou valor não geram aviso.

## Filas e recuperação

Java mantém `whatsapp_outbox` no SQLite da loja e encaminha ao Node a cada 10 segundos. Uma falha de conexão não cancela o registro da OS. Após cinco falhas, o registro continua pendente e exige inspeção; não existe reenvio infinito. ENC​​AMINHADO significa aceito pelo Node, não enviado ao cliente.

Node mantém `data/queue.db`: PENDENTE, PROCESSANDO, ENVIADO, BLOQUEADO, INCERTO, EXPIRADO. ENVIADO significa retorno com identificador pelo cliente Web, não confirmação de entrega ou leitura. Eventos PROCESSANDO no momento de uma queda passam a INCERTO na próxima inicialização. Resultados incertos não são reenviados automaticamente. Conferir a conversa antes de qualquer intervenção manual. Avisos pendentes com mais de 24 horas expiram. Não há tela de gestão ou reenvio nesta base.

A chave de deduplicação depende de OS, tipo e conteúdo. Uma mudança de orçamento produz novo aviso; salvar o mesmo conteúdo não. A mesma mensagem PRONTO com conteúdo idêntico não será reenviada se o status voltar e avançar novamente.

`GET http://127.0.0.1:3001/status` exige cabeçalho X-Integration-Key com a chave local e retorna modo, conexão e contagem por status. `POST /events` é interno e autenticado. Não expor esse serviço à internet.

Os arquivos em data/ contêm sessão autenticada e mensagens: não versionar ou compartilhar. Backups locais devem protegê-los como credenciais e dados de clientes.

## Fora desta etapa

Instalação das dependências opcionais, conexão por QR e envio real; confirmação de entrega/leitura; gestão gráfica da fila; consentimento do cliente; mudanças no roteador/firewall; início automático com Windows. O canal de envio pode ser substituído pela API oficial posteriormente.

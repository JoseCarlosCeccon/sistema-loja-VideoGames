# Área do técnico pelo celular

## Como usar

1. Reinicie o sistema no PC pelo atalho habitual após esta atualização.
2. Conecte o celular à mesma rede Wi-Fi do PC. Redes de visitantes podem impedir a comunicação.
3. No navegador do celular, abra `http://IP-DO-PC:5173`. O script `scripts/acesso-celular.ps1` apenas mostra os endereços locais possíveis.
4. Entre com uma conta existente de perfil `TECNICO`. Esse perfil abre automaticamente a área com Orçamentos e Estoque. Os outros perfis mantêm o painel habitual.

O telefone não deve usar `localhost` nem acessar o banco diretamente. O frontend encaminha `/api` ao Java do PC. O destino padrão é `http://127.0.0.1:8080`; para uma porta diferente, configure `API_PROXY_TARGET` no ambiente de execução do frontend. A normalização da configuração antiga `VITE_API_URL=http://localhost:8080/api` mantém compatibilidade e usa `/api`.

Caso o celular não conecte, conferir o IP do PC, a rede Wi-Fi, isolamento de clientes no roteador e a permissão do Windows para o processo frontend na rede privada. Esta alteração não modifica firewall, roteador, senhas ou contas. É acesso HTTP restrito à rede local; HTTPS pode ser configurado posteriormente com certificado confiável nos dispositivos. Não expor essas portas à internet.

## Fluxo de orçamento

Pesquisar OS, cliente, aparelho ou série; abrir a OS; preencher diagnóstico, serviço proposto, valor e observações; salvar orçamento. A OS passa a Aguardando aprovação sem movimentar caixa. Cadastro do cliente, entrada e identificação do aparelho permanecem no atendimento.

O atendimento registra a autorização pelo PC. O técnico pode marcar como pronto somente aparelhos em Aprovado ou Em manutenção. Essa ação não registra entrega nem pagamento. A retirada continua no atendimento.

Conflitos de edição não sobrescrevem os dados mais recentes. Ao receber aviso de conflito, confira os dados digitados e recarregue a OS. Alterações não salvas permanecem somente na tela. A área permite consulta a todas as OS, sem controle de atribuição por bancada nesta etapa.

## Estoque

Consulta de produtos ativos, categoria, descrição, quantidade disponível e estoque mínimo. Busca e atualização manual; enquanto a aba está aberta, atualiza a cada 30 segundos. Não permite criar, editar, excluir ou movimentar itens. Não retorna custo de compra ou dados do caixa.

## WhatsApp: etapa 2

Nenhuma mensagem é enviada nesta etapa. A tabela adicional `evento_tecnico` registra as ações realizadas pela nova área (`ORCAMENTO_REGISTRADO` e `APARELHO_PRONTO`), usuário, data e conteúdo do registro. Não é uma fila de envio. Na segunda etapa será necessário integrar também as ações equivalentes feitas pelo PC, definir modelos de mensagem e controle de envio.

O banco SQLite existente é mantido. A primeira inicialização do backend atualizado cria apenas a tabela de histórico técnico e seu índice; não apaga dados existentes.

## Validação

Testes Java usam bancos separados em `backend/target`; nenhum teste utiliza `data/acaogames.db`. Foram exercitados isolamento do perfil, validação, conflito de edição, registro de orçamento, prontidão e preservação de caixa/cadastro. Interface conferida com banco de exemplo em 390 px, incluindo salvamento e consulta de peças. A conexão de um celular físico na rede da loja ainda precisa ser conferida nesse ambiente.

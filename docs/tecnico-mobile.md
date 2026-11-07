# Área do técnico — etapa 1

Escopo acordado na conversa: acesso pelo Wi-Fi da loja, orçamento e consulta de estoque, marcação de aparelho pronto. WhatsApp é etapa 2.

## Decisões

Reaproveitar o login, React, Java e SQLite atuais. O perfil TECNICO abre uma área própria, responsiva, com duas abas: Orçamentos e Estoque. Outros perfis continuam no painel atual. O técnico consulta OS e dados técnicos, registra diagnóstico, serviço proposto, valor e observações. Somente OS aprovadas ou em manutenção podem ser marcadas como prontas. A entrega e a autorização do cliente continuam no PC, sem criar pagamentos ao registrar orçamento ou prontidão.

O servidor disponibiliza rotas específicas /api/tecnico. O técnico não pode usar as APIs gerais para alterar cadastro, estoque ou caixa. As respostas são restritas aos campos necessários. O usuário responsável vem da sessão autenticada. Dados desatualizados exigem recarregar antes de salvar. Eventos de orçamento e prontidão ficam registrados com usuário e conteúdo, sem efetuar envio de mensagens nesta etapa.

O frontend usa /api na mesma origem, com proxy no PC para o Java, evitando localhost no navegador do telefone. Não alterar firewall, roteador nem publicar serviços. O PC deve permanecer ligado; sem conexão com o PC, não confirmar salvamento.

## Alternativas consideradas

Aplicativo Android separado: duplica interface e manutenção. Site hospedado externamente: exige acesso remoto ao banco local. Área web no sistema atual: escolhida nas mensagens anteriores por aproveitar o sistema do PC e a rede local.

## Execução e validação

1. Testes de API para isolamento do perfil, estoque somente leitura, orçamento e pronto sem caixa, concorrência e histórico.
2. API técnica com validação e eventos persistidos.
3. Interface móvel e acesso por perfil; proxy da rede local.
4. Testes existentes, build React, testes Java e conferência móvel. Copiar somente arquivos alterados ao projeto indicado, conferindo antes se os originais mudaram. Não copiar o banco ou arquivos de teste.

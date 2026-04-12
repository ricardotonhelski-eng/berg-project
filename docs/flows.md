# Fluxos principais

## 1. Fluxo do cliente no WhatsApp

1. Cliente inicia conversa no WhatsApp.
2. Bot identifica cliente novo ou recorrente pelo numero.
3. Bot pergunta o servico desejado dentro do catalogo de manicure.
4. Bot pergunta preferencia de dia e faixa de horario.
5. Backend retorna profissionais compativeis e horarios livres.
6. Bot apresenta opcoes simples:
   - escolher uma profissional especifica
   - pedir a primeira profissional disponivel
7. Cliente confirma servico, horario e profissional ou prefere qualquer disponivel.
8. Bot cria o pedido.
9. Se a profissional aceitar, o bot confirma reserva e abre canal de chat.
10. Se houver recusa ou timeout, o bot oferece nova opcao curta para remarcacao.

## 2. Fluxo da profissional no app

1. Profissional entra no app.
2. Configura servicos habilitados e agenda semanal.
3. Visualiza agenda do dia e proximos atendimentos.
4. Recebe novo chamado elegivel em tela de chamados.
5. Aceita ou recusa.
6. Ao aceitar, o horario entra na agenda imediatamente.
7. Conversa com a cliente pelo chat quando necessario.
8. Marca atendimento como confirmado e depois concluido.
9. Consulta historico e avaliacoes recebidas.

## 3. Fluxo de oferta e aceite do chamado

### Quando a cliente escolhe uma profissional

1. O sistema cria pedido direcionado para a profissional escolhida.
2. O pedido fica em estado `pending_acceptance`.
3. A profissional recebe oferta com prazo curto para resposta.
4. Se aceitar, o sistema reserva o horario e fecha o pedido como atribuido.
5. Se recusar ou expirar, o pedido volta para o bot apresentar alternativas.

### Quando a cliente aceita qualquer profissional disponivel

1. O sistema filtra profissionais ativas, habilitadas no servico e livres no horario.
2. O backend cria ofertas ativas para as profissionais elegiveis.
3. A primeira a aceitar vence.
4. A transacao de aceite reserva o horario e encerra as demais ofertas.
5. Se nenhuma aceitar no tempo esperado, o bot pede novo horario ou nova busca.

## 4. Fluxo de confirmacao, chat, conclusao e avaliacao

1. Pedido aceito gera reserva confirmada.
2. Chat entre cliente e profissional fica habilitado.
3. Cliente fala pelo WhatsApp.
4. Profissional responde pelo app.
5. No dia do atendimento, a profissional pode marcar como confirmado.
6. Ao terminar, marca como concluido.
7. Bot envia pedido curto de avaliacao para a cliente.
8. Cliente responde nota e comentario opcional.
9. Avaliacao fica registrada no historico da profissional.

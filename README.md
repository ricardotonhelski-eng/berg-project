# Berg Manicure MVP

Novo produto focado exclusivamente em manicure.

O cliente nao usa app. Toda a jornada do cliente acontece por chatbot de IA no WhatsApp. A profissional usa um app proprio para agenda, novos chamados, confirmacao, chat e historico. O sistema precisa oferecer o pedido para profissionais compativeis e disponiveis, garantir que o primeiro aceite vence e evitar qualquer conflito de horario.

## Visao do produto

O produto e um sistema operacional simples para manicure com quatro pecas:

1. `apps/api`
   Nucleo de negocio, agenda, regras de oferta, reservas, chat, historico e avaliacao.
2. `apps/whatsapp-bot`
   Entrada e saida da jornada do cliente via WhatsApp com IA.
3. `apps/professional-app`
   App mobile-first da profissional para agenda, chamados, aceite e atendimento.
4. `apps/admin`
   Painel minimo para operacao, catalogo, profissionais e suporte.

## Escopo do MVP

- Vertical unica: manicure
- Servicos com preco fixo
- Atendimento em local fixo da profissional
- Agenda configurada pela profissional
- Cliente conversa com IA no WhatsApp
- Cliente pode escolher uma profissional entre opcoes apresentadas
- Pedido pode ser oferecido para varias profissionais quando fizer sentido
- Primeira profissional que aceitar fica com o atendimento
- Chat entre cliente e profissional apos criacao do pedido
- Conclusao e avaliacao simples

## Fora do escopo agora

- Outras categorias de beleza
- Pagamentos complexos
- Fidelidade
- Feed, social ou comunidade
- Marketplace horizontal
- Logistica de atendimento em domicilio

## Documentos desta fase

- [Especificacao do produto](./docs/product-spec.md)
- [Fluxos principais](./docs/flows.md)
- [Entidades e regras](./docs/domain-and-rules.md)
- [Arquitetura tecnica inicial](./docs/architecture.md)

## Estrutura inicial

```text
apps/
  api/
  whatsapp-bot/
  professional-app/
  admin/
packages/
  domain/
  config/
docs/
```

## Proximas fases

1. Fase 2: scaffold tecnico real do monorepo
2. Fase 3: modelagem inicial do backend e API da agenda/ofertas
3. Fase 4: bot de WhatsApp com fluxo curto de reserva
4. Fase 5: app da profissional com agenda, chamados e aceite
5. Fase 6: chat, conclusao e avaliacao

## Observacao importante

Esta fase cria apenas definicao e estrutura inicial. Ainda nao existe implementacao funcional dos servicos.

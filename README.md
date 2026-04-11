# Berg API

API REST production-ready para marketplace de servicos com:

- auth JWT com access + refresh token
- RBAC para cliente, prestador e admin
- servicos, agenda recorrente e pedidos
- chat por pedido
- avaliacoes
- disputas
- payouts com comissao fixa de 10%
- Prisma + PostgreSQL + Fastify + Zod
- Swagger em `/docs`

## Setup rapido

1. Copie `.env.example` para `.env`.
2. Suba o Postgres com `docker compose up -d db`.
3. Gere o client Prisma com `npm.cmd run prisma:generate`.
4. Rode as migrations com `npm.cmd run prisma:migrate`.
5. Popule dados de exemplo com `npm.cmd run prisma:seed`.
6. Inicie a API com `npm.cmd run dev`.

## Scripts

- `npm.cmd run dev`
- `npm.cmd run build`
- `npm.cmd run lint`
- `npm.cmd run test`
- `npm.cmd run prisma:generate`
- `npm.cmd run prisma:migrate`
- `npm.cmd run prisma:seed`
- `npm.cmd run check`

## Credenciais seed

- admin: `admin@berg.local` / `Admin123!`
- cliente: `cliente@berg.local` / `Cliente123!`
- prestador: `prestador@berg.local` / `Prestador123!`

## Fluxo principal

1. Cliente cria conta ou faz login.
2. Prestador configura disponibilidade em `/agenda/availability`.
3. Prestador publica servicos em `/services`.
4. Cliente cria pedido em `/orders`.
5. Prestador aceita, inicia e conclui o pedido.
6. A conclusao gera payout pendente automaticamente.
7. Admin aprova/paga payout em `/payouts/:id/status`.
8. Cliente e prestador trocam mensagens em `/chat/orders/:orderId/messages`.
9. Cliente ou prestador pode abrir disputa em `/disputes`.
10. Apos pedido concluido, cada lado pode avaliar o outro em `/reviews`.

## Observacoes

- Valores monetarios sao persistidos em centavos.
- A comissao da plataforma usa `PLATFORM_COMMISSION_PERCENT` e por padrao eh 10.
- Os docs OpenAPI ficam disponiveis em `http://localhost:3333/docs`.

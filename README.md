# Berg Manicure MVP

MVP operacional focado exclusivamente em manicure.

O cliente conversa com um bot guiado no WhatsApp. A profissional usa um app proprio para receber chamados, aceitar ou recusar, acompanhar a agenda, conversar com a cliente e concluir o atendimento. O backend centraliza agenda, ofertas, aceite atomico, reserva de horario, chat, notificacoes e historico.

## Servicos

- `apps/api`: nucleo do sistema, contratos HTTP e regras de negocio
- `apps/whatsapp-bot`: webhook e fluxo guiado do WhatsApp
- `apps/professional-app`: app da profissional
- `apps/admin`: reservado para operacao minima futura

## Escopo atual

- vertical unica: manicure
- preco fixo por servico
- atendimento em local fixo da profissional
- cliente escolhe uma profissional da lista apresentada pelo bot
- primeira profissional disponivel que aceitar fica com o atendimento
- aceite e reserva do horario acontecem de forma atomica
- chat entre cliente e profissional apos a criacao do atendimento
- cancelamento e remarcacao simples
- fila de notificacoes com retry e backoff

## Stack atual

- API: Fastify + Prisma + PostgreSQL
- Bot: Fastify + adaptador WhatsApp (`console` e `meta`)
- App da profissional: React + Vite
- Validacao E2E local: Playwright

## Fluxo critico implementado

1. o bot coleta nome, servico e horario desejado
2. a API encontra profissionais elegiveis e disponiveis
3. a cliente escolhe uma profissional ou pede a primeira disponivel
4. a API cria o `booking request` e gera `dispatch offers`
5. a primeira profissional que aceita vence
6. a API cria o `appointment` e bloqueia conflito de horario
7. o sistema notifica a cliente
8. atendimento segue com chat, conclusao e avaliacao

## Operacao local

Instalacao:

```bash
npm install
```

Banco PostgreSQL local:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

Subir os servicos:

```bash
npm run api:dev
npm run bot:dev
npm run professional-app:dev
```

## Configuracao

Use o arquivo raiz [`.env.example`](./.env.example) como referencia.

Variaveis principais:

- `DATABASE_URL`
- `JWT_SECRET`
- `BOT_SHARED_SECRET`
- `OFFER_EXPIRATION_MINUTES`
- `NOTIFICATION_MAX_ATTEMPTS`
- `NOTIFICATION_BASE_BACKOFF_MS`
- `WHATSAPP_PROVIDER`
- `WHATSAPP_VERIFY_TOKEN`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_GRAPH_VERSION`

## Documentacao operacional

- Meta Cloud API: [docs/meta-cloud-setup.md](./docs/meta-cloud-setup.md)
- deploy de piloto: [docs/pilot-deploy-render.md](./docs/pilot-deploy-render.md)
- prontidao de piloto: [docs/pilot-readiness.md](./docs/pilot-readiness.md)
- runtime PostgreSQL: [docs/postgresql-migration.md](./docs/postgresql-migration.md)
- compose opcional para Postgres: [docker-compose.postgres.yml](./docker-compose.postgres.yml)

## Documentacao base

- [docs/product-spec.md](./docs/product-spec.md)
- [docs/flows.md](./docs/flows.md)
- [docs/domain-and-rules.md](./docs/domain-and-rules.md)
- [docs/architecture.md](./docs/architecture.md)

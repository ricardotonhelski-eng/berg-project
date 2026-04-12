# Runtime PostgreSQL

O runtime principal do MVP foi migrado de SQLite para PostgreSQL.

## O que mudou

1. o datasource Prisma agora usa `postgresql`
2. o client Prisma usa `@prisma/adapter-pg` com `pg`
3. as rotas internas do bot deixaram de depender de `better-sqlite3`
4. `db:push` passou a usar `prisma db push --accept-data-loss`
5. seed, notificacoes e sessoes do bot passaram a funcionar no Postgres

## Banco local usado na validacao

- host: `127.0.0.1`
- porta: `5434`
- database: `berg_manicure`
- usuario: `postgres`

URL de exemplo:

```text
postgresql://postgres:postgres@127.0.0.1:5434/berg_manicure?schema=public
```

## Arquivos principais da migracao

- `apps/api/prisma/schema.prisma`
- `apps/api/src/lib/prisma.ts`
- `apps/api/prisma/seed.ts`
- `apps/api/src/modules/internal/routes.ts`
- `apps/api/package.json`

## Validacao executada

- `npm run db:generate`
- `npm run db:push`
- `npm run db:seed`
- `npm run build`
- smoke do fluxo critico em PostgreSQL com:
  - booking request
  - dispatch offer
  - accept
  - appointment
  - chat
  - complete
  - review
  - fila de notificacoes com retry/backoff

## Observacao operacional

O arquivo `docker-compose.postgres.yml` continua no repo como opcao para ambientes que tenham Docker. Nesta maquina, a validacao foi feita com um cluster PostgreSQL local dedicado dentro do workspace.

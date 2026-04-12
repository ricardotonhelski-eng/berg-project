# Preparacao para PostgreSQL

O MVP roda hoje com SQLite porque isso simplifica desenvolvimento local e validacao rapida. Para piloto real com aceite concorrente e operacao recorrente, PostgreSQL passa a ser a direcao recomendada.

## Motivos para a migracao

- melhorar concorrencia no fluxo de aceite
- aumentar confiabilidade em filas e rotinas operacionais
- reduzir fragilidade de arquivo unico local
- facilitar operacao em ambiente hospedado

## O que ja foi preparado

- compose local para PostgreSQL em [docker-compose.postgres.yml](../docker-compose.postgres.yml)
- URL sugerida de piloto no arquivo [apps/api/.env.postgres.example](../apps/api/.env.postgres.example)
- logica operacional concentrada em modulos claros, o que reduz a superficie de migracao

## Passos recomendados para a migracao

1. trocar o datasource Prisma de `sqlite` para `postgresql`
2. substituir o uso direto de `better-sqlite3` nas rotas internas por uma implementacao compativel com PostgreSQL
3. instalar o adapter PostgreSQL do Prisma e o driver `pg`
4. regenerar o client Prisma
5. aplicar schema e seed em um banco PostgreSQL de piloto
6. revalidar o fluxo atomico de aceite concorrente

## Areas que exigem atencao

- `apps/api/src/lib/sqlite.ts`
- `apps/api/src/modules/internal/routes.ts`
- `apps/api/src/lib/prisma.ts`
- `apps/api/prisma/schema.prisma`

## Recomendacao objetiva

Antes de um piloto com mais de uma profissional ativa ao mesmo tempo, a migracao para PostgreSQL deve ser tratada como a proxima entrega operacional.

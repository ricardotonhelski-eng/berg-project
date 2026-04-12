# Pilot deploy on Render

Este projeto ficou preparado para um piloto simples com Render:

- `berg-manicure-api`: web service publico
- `berg-manicure-bot`: web service publico para o webhook da Meta
- `berg-manicure-professional-app`: static site
- `berg-manicure-db`: PostgreSQL gerenciado

O arquivo [render.yaml](../render.yaml) descreve esse ambiente.

## Variaveis necessarias

API:

- `DATABASE_URL`
- `JWT_SECRET`
- `BOT_SHARED_SECRET`
- `PORT`
- `API_PORT`
- `OFFER_EXPIRATION_MINUTES`
- `NOTIFICATION_MAX_ATTEMPTS`
- `NOTIFICATION_BASE_BACKOFF_MS`
- `CORS_ORIGIN`

Bot:

- `PORT`
- `BOT_PORT`
- `API_HOSTPORT` ou `API_BASE_URL`
- `BOT_SHARED_SECRET`
- `NOTIFICATION_POLL_INTERVAL_MS`
- `WHATSAPP_PROVIDER`
- `WHATSAPP_VERIFY_TOKEN`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_GRAPH_VERSION`

Professional app:

- `VITE_API_BASE_URL`

## Passos exatos

1. Publique o repositorio com o `render.yaml`.
2. No Render, clique em `New +` -> `Blueprint`.
3. Selecione o repositorio e confirme o blueprint.
4. Na tela inicial do blueprint, preencha os campos `sync: false`:
   - `WHATSAPP_VERIFY_TOKEN`
   - `WHATSAPP_APP_SECRET`
   - `WHATSAPP_ACCESS_TOKEN`
   - `WHATSAPP_PHONE_NUMBER_ID`
5. Crie o ambiente.
6. Aguarde o PostgreSQL `berg-manicure-db` ficar pronto.
7. Aguarde a API `berg-manicure-api` concluir o deploy.
8. Abra a API e confirme `GET /health`.
9. Abra o Shell da API no Render e rode:

```bash
npm run prisma:seed
```

10. Aguarde o bot `berg-manicure-bot` concluir o deploy.
11. Copie a URL publica do bot:

```text
https://berg-manicure-bot.onrender.com/webhooks/meta/whatsapp
```

12. Siga [docs/meta-cloud-setup.md](./meta-cloud-setup.md) para configurar essa URL na Meta.
13. Abra o static site `berg-manicure-professional-app`.
14. Se o nome final do servico da API nao for `berg-manicure-api`, ajuste `VITE_API_BASE_URL` no static site para a URL publica correta da API e redeploy.
15. Rode um fluxo real curto:
   - cliente manda mensagem
   - pedido chega no app
   - profissional aceita
   - cliente recebe confirmacao

## Segredos

Recomendacao minima no Render:

- manter `JWT_SECRET`, `BOT_SHARED_SECRET`, `WHATSAPP_APP_SECRET` e `WHATSAPP_ACCESS_TOKEN` apenas no Dashboard
- nunca commitar `.env` real
- usar o `BOT_SHARED_SECRET` gerado na API e referenciado pelo bot

## Observacao importante

O `prisma:seed` agora e idempotente e nao apaga dados existentes. Mesmo assim, use seed em piloto apenas para bootstrap inicial.

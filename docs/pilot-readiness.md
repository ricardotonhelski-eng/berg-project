# Pilot readiness

Este MVP continua estritamente focado em manicure e em pequena escala operacional.

## O que esta pronto

- runtime principal em PostgreSQL
- webhook do WhatsApp pronto para Meta Cloud API
- verificacao de `X-Hub-Signature-256` com `WHATSAPP_APP_SECRET`
- fila de notificacoes com retry e backoff
- estados de notificacao `PENDING`, `SENT` e `FAILED`
- resumo operacional das notificacoes por endpoint interno
- `errorId` e `requestId` em falhas nao tratadas
- logs estruturados para criacao de pedido, aceite, recusa, cancelamento, remarcacao, conclusao e mensagens
- app da profissional validado em fluxo real de login, chamados, aceite, chat e conclusao

## Configuracao minima para piloto

API:

- `DATABASE_URL`
- `JWT_SECRET`
- `BOT_SHARED_SECRET`
- `NOTIFICATION_MAX_ATTEMPTS`
- `NOTIFICATION_BASE_BACKOFF_MS`

Bot:

- `WHATSAPP_PROVIDER=meta`
- `WHATSAPP_VERIFY_TOKEN`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`

Deploy:

- seguir [docs/pilot-deploy-render.md](./pilot-deploy-render.md)

## Endpoints operacionais uteis

- `GET /health`
- `GET /webhooks/meta/whatsapp`
- `POST /webhooks/meta/whatsapp`
- `GET /internal/notifications/pending`
- `GET /internal/notifications/summary`
- `POST /internal/notifications/process`
- `POST /internal/dispatch/process-expired`

Os endpoints internos exigem `x-bot-secret`.

## Checklist curto antes de pilotar

1. conectar uma conta real da Meta seguindo [docs/meta-cloud-setup.md](./meta-cloud-setup.md)
2. usar HTTPS publico para o webhook do bot
3. preencher segredos reais no bot e na API
4. validar `hub.challenge` e assinatura do webhook
5. acompanhar `GET /internal/notifications/summary`
6. revisar falhas com `errorId` e logs do processo
7. validar pelo menos um fluxo real completo com cliente e profissional reais

## Limites conhecidos desta fase

- o bot continua guiado; nao ha IA sofisticada
- ainda nao existe painel admin completo
- nao ha alertas externos, dead-letter queue ou monitoramento gerenciado
- o fluxo foi validado localmente e com console provider; ainda falta credencial real da Meta para o piloto pago

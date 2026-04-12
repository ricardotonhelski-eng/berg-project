# Pilot readiness

Este MVP continua estritamente focado em manicure e em pequena escala operacional.

## O que ficou pronto para piloto

- webhook do WhatsApp pronto para Meta Cloud API
- verificacao de `X-Hub-Signature-256` com `WHATSAPP_APP_SECRET`
- fila de notificacoes com retry e backoff
- estados de notificacao `PENDING`, `SENT` e `FAILED`
- resumo operacional das notificacoes por endpoint interno
- `errorId` e `requestId` em falhas nao tratadas
- logs estruturados para criacao de pedido, aceite, recusa, cancelamento, remarcacao, conclusao e mensagens

## Configuracao minima para piloto

API:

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

1. configurar uma conta real da Meta com webhook e numero habilitado
2. preencher segredos reais no bot
3. validar `hub.challenge` e assinatura do webhook
4. acompanhar `GET /internal/notifications/summary`
5. revisar falhas com `errorId` e logs do processo
6. validar pelo menos um fluxo real completo com cliente e profissional

## Limites conhecidos desta fase

- o bot continua guiado; nao ha IA sofisticada
- ainda nao existe painel admin completo
- a persistencia operacional interna ainda esta otimizada para SQLite no runtime local
- para concorrencia maior e rotina de piloto mais robusta, PostgreSQL passa a ser a proxima recomendacao

# Meta Cloud API setup

Este passo a passo prepara o bot para uma conta real da Meta WhatsApp Cloud API, sem abrir escopo alem do MVP de manicure.

## Variaveis usadas pelo bot

Preencha em [apps/whatsapp-bot/.env](../apps/whatsapp-bot/.env):

```text
WHATSAPP_PROVIDER=meta
WHATSAPP_VERIFY_TOKEN=um-token-secreto-escolhido-por-voce
WHATSAPP_APP_SECRET=app-secret-da-meta
WHATSAPP_ACCESS_TOKEN=access-token-da-meta
WHATSAPP_PHONE_NUMBER_ID=phone-number-id-da-meta
WHATSAPP_GRAPH_VERSION=v23.0
```

## O que cada variavel significa

- `WHATSAPP_PROVIDER`: ativa o provider real da Meta
- `WHATSAPP_VERIFY_TOKEN`: valor digitado no painel da Meta ao configurar o webhook
- `WHATSAPP_APP_SECRET`: segredo do app em `App settings > Basic`
- `WHATSAPP_ACCESS_TOKEN`: token usado para enviar mensagens pela Graph API
- `WHATSAPP_PHONE_NUMBER_ID`: identificador do numero em `WhatsApp > API Setup`
- `WHATSAPP_GRAPH_VERSION`: versao da Graph API usada pelo bot

## Passos exatos

1. Crie ou abra um app na Meta com o produto WhatsApp.
2. Em `WhatsApp > API Setup`, copie o `Phone number ID`.
3. Gere um token.
   Para teste rapido, o proprio `API Setup` oferece token temporario.
   Para piloto real, prefira token de system user com as permissoes `whatsapp_business_messaging` e `whatsapp_business_management`.
4. Em `App settings > Basic`, copie o `App Secret`.
5. Exponha o bot em HTTPS publico.
   Exemplo de callback final: `https://seu-dominio-ou-tunnel/webhooks/meta/whatsapp`
6. Em `WhatsApp > Configuration > Webhooks`, informe:
   - callback URL: `https://seu-dominio-ou-tunnel/webhooks/meta/whatsapp`
   - verify token: o mesmo valor de `WHATSAPP_VERIFY_TOKEN`
7. Clique em verificar. O endpoint `GET /webhooks/meta/whatsapp` deve responder o `hub.challenge`.
8. Assine o campo `messages` no webhook.
9. Reinicie o bot com `WHATSAPP_PROVIDER=meta`.
10. Envie uma mensagem de teste para o numero conectado e confirme:
    - o webhook chega
    - a assinatura `X-Hub-Signature-256` passa
    - a resposta sai pela Graph API

## Como mapear o que vem do painel da Meta

- `Phone number ID` -> `WHATSAPP_PHONE_NUMBER_ID`
- `App secret` -> `WHATSAPP_APP_SECRET`
- `Webhook verify token` escolhido por voce -> `WHATSAPP_VERIFY_TOKEN`
- `Temporary access token` ou `System user access token` -> `WHATSAPP_ACCESS_TOKEN`

## Checklist rapido de validacao

1. `GET /webhooks/meta/whatsapp` retorna o challenge
2. `POST /webhooks/meta/whatsapp` com assinatura invalida retorna `401`
3. mensagem recebida gera log de inbound no bot
4. mensagem de resposta sai pela Graph API
5. notificacoes de confirmacao e conclusao aparecem como `SENT`

## Referencias oficiais

- [Meta WhatsApp Cloud API getting started](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started)
- [Meta WhatsApp webhooks overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview)
- [Meta webhook payload validation](https://developers.facebook.com/docs/graph-api/webhooks/getting-started#validate-payloads)

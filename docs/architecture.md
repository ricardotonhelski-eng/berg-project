# Arquitetura tecnica inicial

## Principios

1. Vertical unica: manicure
2. Poucos servicos, regras claras e baixo acoplamento
3. Backend central como fonte de verdade
4. Bot e apps finos, com logica de negocio no backend
5. Simplicidade operacional acima de expansao prematura

## Proposta tecnica

### Monorepo

- `apps/api`
- `apps/whatsapp-bot`
- `apps/professional-app`
- `apps/admin`
- `packages/domain`
- `packages/config`

## Servicos

### 1. Backend/API

Responsabilidade:
- cadastro de profissionais
- catalogo fixo de servicos
- agenda e disponibilidade
- criacao de booking requests
- motor de oferta e aceite
- criacao de appointments
- chat e historico
- avaliacao
- operacao admin

Stack sugerida:
- Node.js + TypeScript
- Fastify
- Prisma
- PostgreSQL

Motivo:
- rapido para MVP
- simples de operar
- bom encaixe para regras transacionais de agenda e aceite

### 2. Bot de WhatsApp

Responsabilidade:
- receber mensagem do cliente
- manter contexto da conversa
- chamar camada de IA para conduzir o fluxo
- consultar e acionar backend
- enviar respostas e mensagens do chat para o WhatsApp

Stack sugerida:
- Node.js + TypeScript
- webhook HTTP simples
- adaptador para provedor WhatsApp

Observacao:
- o bot nao deve guardar regra critica de agenda
- ele conversa, coleta dados e chama a API

### 3. App da profissional

Responsabilidade:
- login
- agenda
- novos chamados
- aceite/recusa
- confirmacao
- chat
- historico

Stack sugerida:
- React + Vite PWA mobile-first

Motivo:
- mais rapido que app nativo no MVP
- experiencia suficiente para uso operacional inicial
- instalavel como app no celular se necessario

### 4. Painel admin minimo

Responsabilidade:
- ativar/desativar profissionais
- gerenciar catalogo fixo
- consultar pedidos, conversas e suporte basico

Stack sugerida:
- React + Vite web

## Integracoes

- WhatsApp provider via webhook
- modelo de IA apenas para conduzir a conversa do cliente
- backend como controlador de regras e estados

## Dados e consistencia

### Banco principal

- PostgreSQL unico no MVP

### Regra de consistencia critica

O aceite de chamado e a reserva do horario acontecem dentro de uma mesma transacao.

Passos do aceite:
1. carregar booking request
2. validar status ainda aberto
3. validar oferta ainda ativa
4. validar disponibilidade atual da profissional
5. criar appointment
6. fechar ofertas concorrentes
7. atualizar booking request para atribuido

## Modulos principais previstos no backend

- professionals
- service-catalog
- availability
- booking-requests
- dispatch
- appointments
- conversations
- reviews
- admin

## Estrategia de crescimento

Manter esta arquitetura ate validar:
- volume de pedidos
- comportamento do fluxo de aceite
- uso diario do app da profissional

So depois disso considerar:
- filas assicronas
- Redis
- push notifications
- app nativo

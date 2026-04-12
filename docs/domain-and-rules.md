# Entidades e regras de negocio

## Entidades principais

### Professional

Representa a manicure cadastrada no sistema.

Campos principais:
- id
- full_name
- phone
- status
- salon_name
- fixed_location_address
- service_radius_note
- accepts_new_requests

### ProfessionalService

Lista quais servicos fixos a profissional executa.

Campos principais:
- id
- professional_id
- service_code
- enabled

### ServiceDefinition

Catalogo fixo de manicure do MVP.

Campos principais:
- code
- name
- duration_minutes
- fixed_price_cents
- active

### AvailabilityRule

Regras recorrentes da agenda da profissional.

Campos principais:
- id
- professional_id
- weekday
- start_time
- end_time
- active

### Customer

Cliente identificado principalmente pelo WhatsApp.

Campos principais:
- id
- whatsapp_number
- display_name
- notes

### BookingRequest

Pedido inicial antes da atribuicao final.

Campos principais:
- id
- customer_id
- requested_service_code
- requested_start_at
- preferred_professional_id nullable
- request_mode (`selected_professional` ou `first_available`)
- status

### DispatchOffer

Oferta enviada a uma profissional elegivel.

Campos principais:
- id
- booking_request_id
- professional_id
- status
- expires_at

### Appointment

Reserva confirmada, ja atribuida a uma profissional.

Campos principais:
- id
- booking_request_id
- professional_id
- customer_id
- service_code
- start_at
- end_at
- status
- fixed_price_cents

### Conversation

Canal de chat ligado a um appointment.

Campos principais:
- id
- appointment_id
- status

### Message

Mensagem do chat.

Campos principais:
- id
- conversation_id
- sender_type
- sender_id
- channel (`whatsapp` ou `pro_app`)
- body
- created_at

### Review

Avaliacao da cliente apos atendimento concluido.

Campos principais:
- id
- appointment_id
- customer_id
- professional_id
- rating
- comment

## Regras de negocio principais

1. O produto trabalha apenas com manicure no MVP.
2. Todo servico tem preco fixo definido no catalogo.
3. A profissional atende em local fixo proprio.
4. O cliente nunca usa app neste MVP; o canal do cliente e WhatsApp.
5. Um pedido pode ser:
   - direcionado a uma profissional escolhida pela cliente
   - oferecido para varias profissionais elegiveis quando a cliente pedir qualquer disponivel
6. Apenas profissionais ativas, com servico habilitado e horario livre podem receber oferta.
7. O primeiro aceite valido vence.
8. O aceite precisa ser atomico: ao confirmar, o sistema fecha as outras ofertas e reserva o horario.
9. Nao pode existir conflito entre appointments da mesma profissional.
10. Chat so existe depois da criacao do appointment.
11. Avaliacao so pode ser enviada depois de appointment `completed`.
12. Em caso de expiracao ou recusa, o bot precisa voltar com nova opcao curta para a cliente.

## Regra critica de agenda

O horario da profissional deve ser protegido no backend. A regra nao pode depender so da interface.

Recomendacao:
- usar PostgreSQL como fonte de verdade
- gravar appointments em transacao
- aplicar protecao de conflito por `professional_id + intervalo de tempo`
- preferir `exclusion constraint` com faixa de tempo para impedir sobreposicao

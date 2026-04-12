import { createBookingRequest, getAvailableProfessionals, getServices } from "../../adapters/api-client";
import type { BotSession } from "../conversation-state/store";
import { clearSession, getSession, saveSession } from "../conversation-state/store";

function formatCurrency(cents: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(cents / 100);
}

function parseDateTime(text: string) {
  const match = text.trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/);

  if (!match) {
    return null;
  }

  const [, year, month, day, hour, minute] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), 0, 0);

  return Number.isNaN(date.getTime()) ? null : date;
}

function initialReply() {
  return "Oi! Vou te ajudar a marcar sua manicure. Para começar, qual é o seu nome?";
}

function buildServiceReply(services: Awaited<ReturnType<typeof getServices>>) {
  return [
    "Perfeito. Escolha o servico respondendo com o numero:",
    ...services.map((service, index) => `${index + 1}. ${service.name} - ${formatCurrency(service.fixedPriceCents)}`)
  ].join("\n");
}

function buildProfessionalsReply(professionals: Awaited<ReturnType<typeof getAvailableProfessionals>>) {
  return [
    "Encontrei estas profissionais disponiveis para esse horario:",
    ...professionals.map(
      (professional, index) => `${index + 1}. ${professional.fullName} - ${professional.salonName} - ${professional.locationAddress}`
    ),
    "0. Pode ser a primeira profissional disponivel"
  ].join("\n");
}

function buildConfirmationReply(session: BotSession) {
  const selectedProfessional =
    session.requestMode === "FIRST_AVAILABLE"
      ? "primeira profissional disponivel"
      : session.availableProfessionals?.find((professional) => professional.id === session.selectedProfessionalId)?.fullName ??
        "profissional selecionada";

  return [
    "Confirma este pedido?",
    `Cliente: ${session.customerName}`,
    `Servico: ${session.serviceName}`,
    `Horario: ${session.startAtIso}`,
    `Profissional: ${selectedProfessional}`,
    "Responda SIM para confirmar ou NAO para cancelar."
  ].join("\n");
}

export async function handleInboundMessage(phone: string, text: string) {
  const normalizedText = text.trim();
  const current = getSession(phone);

  if (!current) {
    saveSession({
      phone,
      step: "ASK_NAME"
    });

    return {
      reply: initialReply()
    };
  }

  if (normalizedText.toUpperCase() === "CANCELAR") {
    clearSession(phone);

    return {
      reply: "Tudo bem. Quando quiser tentar de novo, me mande uma mensagem."
    };
  }

  if (current.step === "ASK_NAME") {
    const services = await getServices();
    saveSession({
      ...current,
      step: "ASK_SERVICE",
      customerName: normalizedText
    });

    return {
      reply: buildServiceReply(services)
    };
  }

  if (current.step === "ASK_SERVICE") {
    const services = await getServices();
    const index = Number(normalizedText) - 1;
    const selectedService = services[index];

    if (!selectedService) {
      return {
        reply: "Nao entendi. Responda com o numero do servico desejado."
      };
    }

    saveSession({
      ...current,
      step: "ASK_START",
      serviceCode: selectedService.code,
      serviceName: selectedService.name
    });

    return {
      reply: "Qual horario voce prefere? Responda no formato AAAA-MM-DD HH:mm. Exemplo: 2026-04-14 10:00"
    };
  }

  if (current.step === "ASK_START") {
    const startAt = parseDateTime(normalizedText);

    if (!startAt) {
      return {
        reply: "Use o formato AAAA-MM-DD HH:mm. Exemplo: 2026-04-14 10:00"
      };
    }

    const professionals = await getAvailableProfessionals(current.serviceCode!, startAt.toISOString());

    if (professionals.length === 0) {
      return {
        reply: "Nao encontrei profissionais disponiveis nesse horario. Tente outro horario no formato AAAA-MM-DD HH:mm."
      };
    }

    saveSession({
      ...current,
      step: "ASK_PROFESSIONAL",
      startAtIso: startAt.toISOString(),
      availableProfessionals: professionals
    });

    return {
      reply: buildProfessionalsReply(professionals)
    };
  }

  if (current.step === "ASK_PROFESSIONAL") {
    const choice = Number(normalizedText);

    if (Number.isNaN(choice)) {
      return {
        reply: "Responda com o numero da profissional escolhida ou 0 para a primeira disponivel."
      };
    }

    if (choice === 0) {
      const nextSession = saveSession({
        ...current,
        step: "ASK_CONFIRMATION",
        requestMode: "FIRST_AVAILABLE",
        selectedProfessionalId: undefined
      });

      return {
        reply: buildConfirmationReply(nextSession)
      };
    }

    const professional = current.availableProfessionals?.[choice - 1];

    if (!professional) {
      return {
        reply: "Opcao invalida. Escolha um numero da lista enviada."
      };
    }

    const nextSession = saveSession({
      ...current,
      step: "ASK_CONFIRMATION",
      requestMode: "SELECTED_PROFESSIONAL",
      selectedProfessionalId: professional.id
    });

    return {
      reply: buildConfirmationReply(nextSession)
    };
  }

  if (current.step === "ASK_CONFIRMATION") {
    const answer = normalizedText.toUpperCase();

    if (answer !== "SIM" && answer !== "NAO") {
      return {
        reply: "Responda SIM para confirmar ou NAO para cancelar."
      };
    }

    if (answer === "NAO") {
      clearSession(phone);

      return {
        reply: "Pedido cancelado. Se quiser tentar de novo, me mande uma mensagem."
      };
    }

    const bookingRequest = await createBookingRequest({
      customerName: current.customerName!,
      whatsappNumber: phone,
      serviceCode: current.serviceCode!,
      startAt: current.startAtIso!,
      requestMode: current.requestMode!,
      preferredProfessionalId: current.selectedProfessionalId
    });

    saveSession({
      ...current,
      step: "DONE",
      bookingRequestId: bookingRequest.id
    });

    return {
      reply: `Pedido criado com sucesso. Codigo: ${bookingRequest.id}. Agora vamos aguardar o aceite da profissional.`
    };
  }

  clearSession(phone);

  return {
    reply: initialReply()
  };
}

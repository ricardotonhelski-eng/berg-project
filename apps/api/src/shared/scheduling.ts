import { prisma } from "../lib/prisma";
import type { Prisma } from "../generated/prisma/client";

export interface SchedulingProfessionalSummary {
  id: string;
  fullName: string;
  salonName: string;
  locationAddress: string;
}

type ProfessionalWithRules = Prisma.ProfessionalGetPayload<{
  include: {
    services: true;
    availabilityRules: true;
  };
}>;

function getWeekdayAndMinutes(date: Date) {
  return {
    weekday: date.getDay(),
    minutes: date.getHours() * 60 + date.getMinutes()
  };
}

export function toRequestedEndAt(startAt: Date, durationMinutes: number) {
  return new Date(startAt.getTime() + durationMinutes * 60_000);
}

function matchesAvailability(professional: ProfessionalWithRules, startAt: Date, endAt: Date, serviceCode: string) {
  const hasService = professional.services.some((service) => service.serviceCode === serviceCode && service.enabled);

  if (!hasService || professional.status !== "ACTIVE" || !professional.acceptsNewRequests) {
    return false;
  }

  const start = getWeekdayAndMinutes(startAt);
  const end = getWeekdayAndMinutes(endAt);

  return professional.availabilityRules.some((rule) => {
    if (!rule.active) {
      return false;
    }

    return (
      rule.weekday === start.weekday &&
      start.weekday === end.weekday &&
      start.minutes >= rule.startMinutes &&
      end.minutes <= rule.endMinutes
    );
  });
}

export async function hasAppointmentConflict(
  professionalId: string,
  startAt: Date,
  endAt: Date,
  client: Prisma.TransactionClient | typeof prisma = prisma
) {
  const conflictingAppointment = await client.appointment.findFirst({
    where: {
      professionalId,
      status: {
        in: ["CONFIRMED"]
      },
      startAt: {
        lt: endAt
      },
      endAt: {
        gt: startAt
      }
    }
  });

  return Boolean(conflictingAppointment);
}

export async function getEligibleProfessionals(serviceCode: string, startAt: Date, endAt: Date) {
  return getEligibleProfessionalsForClient(prisma, serviceCode, startAt, endAt);
}

export async function getEligibleProfessionalsForClient(
  client: Prisma.TransactionClient | typeof prisma,
  serviceCode: string,
  startAt: Date,
  endAt: Date
) {
  const professionals = await client.professional.findMany({
    where: {
      status: "ACTIVE",
      acceptsNewRequests: true,
      services: {
        some: {
          serviceCode,
          enabled: true
        }
      }
    },
    include: {
      services: true,
      availabilityRules: true
    }
  });

  const eligible: SchedulingProfessionalSummary[] = [];

  for (const professional of professionals) {
    if (!matchesAvailability(professional, startAt, endAt, serviceCode)) {
      continue;
    }

    if (await hasAppointmentConflict(professional.id, startAt, endAt, client)) {
      continue;
    }

    eligible.push({
      id: professional.id,
      fullName: professional.fullName,
      salonName: professional.salonName,
      locationAddress: professional.locationAddress
    });
  }

  return eligible;
}

export async function assertProfessionalEligible(professionalId: string, serviceCode: string, startAt: Date, endAt: Date) {
  return assertProfessionalEligibleForClient(prisma, professionalId, serviceCode, startAt, endAt);
}

export async function assertProfessionalEligibleForClient(
  client: Prisma.TransactionClient | typeof prisma,
  professionalId: string,
  serviceCode: string,
  startAt: Date,
  endAt: Date
) {
  const professional = await client.professional.findUnique({
    where: {
      id: professionalId
    },
    include: {
      services: true,
      availabilityRules: true
    }
  });

  if (!professional) {
    return false;
  }

  if (!matchesAvailability(professional, startAt, endAt, serviceCode)) {
    return false;
  }

  if (await hasAppointmentConflict(professional.id, startAt, endAt, client)) {
    return false;
  }

  return true;
}

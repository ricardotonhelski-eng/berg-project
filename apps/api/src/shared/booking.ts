import { AppError, invariant } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { Prisma } from "../generated/prisma/client";
import { assertProfessionalEligible, getEligibleProfessionals, hasAppointmentConflict, toRequestedEndAt } from "./scheduling";

const OFFER_EXPIRATION_MINUTES = 10;

export async function createBookingRequest(input: {
  customerName: string;
  whatsappNumber: string;
  serviceCode: string;
  startAt: Date;
  requestMode: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE";
  preferredProfessionalId?: string;
}) {
  const service = await prisma.serviceDefinition.findUnique({
    where: {
      code: input.serviceCode
    }
  });

  invariant(service?.active, 404, "Service not found");

  const endAt = toRequestedEndAt(input.startAt, service.durationMinutes);

  let eligibleProfessionalIds: string[] = [];

  if (input.requestMode === "SELECTED_PROFESSIONAL") {
    invariant(input.preferredProfessionalId, 400, "Preferred professional is required");

    const isEligible = await assertProfessionalEligible(input.preferredProfessionalId, input.serviceCode, input.startAt, endAt);
    invariant(isEligible, 409, "Selected professional is not available");

    eligibleProfessionalIds = [input.preferredProfessionalId];
  } else {
    const eligibleProfessionals = await getEligibleProfessionals(input.serviceCode, input.startAt, endAt);
    invariant(eligibleProfessionals.length > 0, 409, "No professionals available for this slot");

    eligibleProfessionalIds = eligibleProfessionals.map((professional) => professional.id);
  }

  const expiresAt = new Date(Date.now() + OFFER_EXPIRATION_MINUTES * 60_000);

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.upsert({
      where: {
        whatsappNumber: input.whatsappNumber
      },
      update: {
        displayName: input.customerName
      },
      create: {
        whatsappNumber: input.whatsappNumber,
        displayName: input.customerName
      }
    });

    const bookingRequest = await tx.bookingRequest.create({
      data: {
        customerId: customer.id,
        requestedServiceCode: input.serviceCode,
        requestedStartAt: input.startAt,
        requestedEndAt: endAt,
        requestMode: input.requestMode,
        preferredProfessionalId: input.preferredProfessionalId
      }
    });

    await tx.dispatchOffer.createMany({
      data: eligibleProfessionalIds.map((professionalId) => ({
        bookingRequestId: bookingRequest.id,
        professionalId,
        status: "PENDING",
        expiresAt
      }))
    });

    return tx.bookingRequest.findUniqueOrThrow({
      where: {
        id: bookingRequest.id
      },
      include: {
        customer: true,
        requestedService: true,
        preferredProfessional: true,
        offers: {
          include: {
            professional: true
          },
          orderBy: {
            createdAt: "asc"
          }
        }
      }
    });
  });
}

export async function rejectOffer(offerId: string, professionalId: string) {
  return prisma.$transaction(async (tx) => {
    const offer = await tx.dispatchOffer.findUnique({
      where: {
        id: offerId
      },
      include: {
        bookingRequest: true
      }
    });

    invariant(offer, 404, "Offer not found");
    invariant(offer.professionalId === professionalId, 403, "Offer does not belong to this professional");
    invariant(offer.status === "PENDING", 409, "Offer is no longer pending");
    invariant(offer.bookingRequest.status === "OPEN", 409, "Booking request is already closed");

    await tx.dispatchOffer.update({
      where: {
        id: offer.id
      },
      data: {
        status: "REJECTED",
        respondedAt: new Date()
      }
    });

    const openOffers = await tx.dispatchOffer.count({
      where: {
        bookingRequestId: offer.bookingRequestId,
        status: "PENDING"
      }
    });

    if (openOffers === 0) {
      await tx.bookingRequest.update({
        where: {
          id: offer.bookingRequestId
        },
        data: {
          status: "UNFULFILLED"
        }
      });
    }

    return tx.dispatchOffer.findUniqueOrThrow({
      where: {
        id: offerId
      },
      include: {
        bookingRequest: true
      }
    });
  });
}

export async function acceptOffer(offerId: string, professionalId: string) {
  return prisma
    .$transaction(async (tx) => {
      const offer = await tx.dispatchOffer.findUnique({
        where: {
          id: offerId
        },
        include: {
          professional: {
            include: {
              services: true,
              availabilityRules: true
            }
          },
          bookingRequest: {
            include: {
              customer: true,
              requestedService: true
            }
          }
        }
      });

      invariant(offer, 404, "Offer not found");
      invariant(offer.professionalId === professionalId, 403, "Offer does not belong to this professional");
      invariant(offer.status === "PENDING", 409, "Offer is no longer pending");
      invariant(offer.expiresAt.getTime() > Date.now(), 409, "Offer has expired");
      invariant(offer.bookingRequest.status === "OPEN", 409, "Booking request is no longer open");

      const stillEligible = await assertProfessionalEligible(
        professionalId,
        offer.bookingRequest.requestedServiceCode,
        offer.bookingRequest.requestedStartAt,
        offer.bookingRequest.requestedEndAt
      );

      invariant(stillEligible, 409, "Professional is no longer available for this slot");

      const claimed = await tx.bookingRequest.updateMany({
        where: {
          id: offer.bookingRequestId,
          status: "OPEN"
        },
        data: {
          status: "ASSIGNED",
          assignedProfessionalId: professionalId
        }
      });

      invariant(claimed.count === 1, 409, "Another professional already accepted this request");

      const conflict = await hasAppointmentConflict(
        professionalId,
        offer.bookingRequest.requestedStartAt,
        offer.bookingRequest.requestedEndAt,
        tx
      );

      invariant(!conflict, 409, "This slot has just been booked by another appointment");

      const appointment = await tx.appointment.create({
        data: {
          bookingRequestId: offer.bookingRequestId,
          professionalId,
          customerId: offer.bookingRequest.customerId,
          serviceCode: offer.bookingRequest.requestedServiceCode,
          startAt: offer.bookingRequest.requestedStartAt,
          endAt: offer.bookingRequest.requestedEndAt,
          fixedPriceCents: offer.bookingRequest.requestedService.fixedPriceCents,
          locationAddress: offer.professional.locationAddress
        }
      });

      await tx.dispatchOffer.update({
        where: {
          id: offer.id
        },
        data: {
          status: "ACCEPTED",
          respondedAt: new Date()
        }
      });

      await tx.dispatchOffer.updateMany({
        where: {
          bookingRequestId: offer.bookingRequestId,
          id: {
            not: offer.id
          },
          status: "PENDING"
        },
        data: {
          status: "SUPERSEDED",
          respondedAt: new Date()
        }
      });

      const conversation = await tx.conversation.create({
        data: {
          appointmentId: appointment.id
        }
      });

      await tx.message.create({
        data: {
          conversationId: conversation.id,
          senderType: "SYSTEM",
          senderName: "Sistema",
          channel: "SYSTEM",
          body: `Atendimento confirmado com ${offer.professional.fullName}.`
        }
      });

      return tx.appointment.findUniqueOrThrow({
        where: {
          id: appointment.id
        },
        include: {
          professional: true,
          customer: true,
          service: true,
          conversation: {
            include: {
              messages: {
                orderBy: {
                  createdAt: "asc"
                }
              }
            }
          }
        }
      });
    })
    .catch((error) => {
      if (error instanceof AppError) {
        throw error;
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        throw new AppError(409, "Offer could not be accepted");
      }

      throw error;
    });
}

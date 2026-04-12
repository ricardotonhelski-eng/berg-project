import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { ZodError } from "zod";

import { env } from "./config/env";
import { authPlugin } from "./lib/auth";
import { AppError } from "./lib/errors";
import { prisma } from "./lib/prisma";
import { appointmentRoutes } from "./modules/appointments/routes";
import { authRoutes } from "./modules/auth/routes";
import { availabilityRoutes } from "./modules/availability/routes";
import { bookingRequestRoutes } from "./modules/booking-requests/routes";
import { conversationRoutes } from "./modules/conversations/routes";
import { dispatchRoutes } from "./modules/dispatch/routes";
import { internalRoutes } from "./modules/internal/routes";
import { serviceCatalogRoutes } from "./modules/service-catalog/routes";

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: env.JWT_SECRET });
  await app.register(authPlugin);

  app.get("/health", async () => ({ ok: true }));

  await app.register(authRoutes, { prefix: "/auth" });
  await app.register(serviceCatalogRoutes);
  await app.register(availabilityRoutes);
  await app.register(bookingRequestRoutes);
  await app.register(dispatchRoutes);
  await app.register(appointmentRoutes);
  await app.register(conversationRoutes);
  await app.register(internalRoutes, { prefix: "/internal" });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        message: error.message,
        details: error.details
      });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        message: "Validation failed",
        details: error.flatten()
      });
    }

    app.log.error(error);

    return reply.status(500).send({
      message: "Internal server error"
    });
  });

  app.addHook("onClose", async () => {
    await prisma.$disconnect();
  });

  return app;
}

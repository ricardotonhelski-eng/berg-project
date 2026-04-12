import bcrypt from "bcryptjs";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post("/login", async (request) => {
    const body = loginSchema.parse(request.body);

    const professional = await prisma.professional.findUnique({
      where: {
        email: body.email.toLowerCase()
      }
    });

    if (!professional || professional.status !== "ACTIVE") {
      throw new AppError(401, "Invalid credentials");
    }

    const passwordMatches = await bcrypt.compare(body.password, professional.passwordHash);

    if (!passwordMatches) {
      throw new AppError(401, "Invalid credentials");
    }

    const token = await app.jwt.sign({
      professionalId: professional.id,
      email: professional.email
    });

    return {
      token,
      professional: {
        id: professional.id,
        email: professional.email,
        fullName: professional.fullName,
        salonName: professional.salonName,
        locationAddress: professional.locationAddress
      }
    };
  });

  app.get("/me", { preHandler: app.authenticate }, async (request) => {
    const professional = await prisma.professional.findUniqueOrThrow({
      where: {
        id: request.userContext!.professionalId
      },
      include: {
        services: {
          include: {
            service: true
          }
        }
      }
    });

    return {
      id: professional.id,
      email: professional.email,
      fullName: professional.fullName,
      salonName: professional.salonName,
      locationAddress: professional.locationAddress,
      services: professional.services.map((service) => ({
        code: service.service.code,
        name: service.service.name,
        enabled: service.enabled
      }))
    };
  });
};

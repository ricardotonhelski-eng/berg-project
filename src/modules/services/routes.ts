import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { invariant } from "../../lib/errors.js";
import { SERVICE_STATUSES } from "../../lib/domain.js";

const serviceBodySchema = z.object({
  providerId: z.string().cuid().optional(),
  title: z.string().min(3).max(120),
  description: z.string().min(10).max(1_500),
  category: z.string().min(2).max(80),
  status: z.enum(SERVICE_STATUSES).optional(),
  priceCents: z.number().int().positive(),
  durationMinutes: z.number().int().min(15).max(1_440),
  currency: z.string().min(3).max(3).default("BRL"),
});

const serviceUpdateSchema = serviceBodySchema.partial();

const listServicesQuerySchema = z.object({
  providerId: z.string().cuid().optional(),
  category: z.string().optional(),
  search: z.string().optional(),
  status: z.enum(SERVICE_STATUSES).optional(),
});

export const servicesRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/",
    {
      schema: {
        tags: ["Services"],
        summary: "List services",
        querystring: listServicesQuerySchema,
      },
    },
    async (request) =>
      prisma.service.findMany({
        where: {
          providerId: request.query.providerId,
          category: request.query.category,
          status: "PUBLISHED",
          OR: request.query.search
            ? [
                {
                  title: {
                    contains: request.query.search,
                    mode: "insensitive",
                  },
                },
                {
                  description: {
                    contains: request.query.search,
                    mode: "insensitive",
                  },
                },
              ]
            : undefined,
        },
        include: {
          provider: {
            select: {
              id: true,
              fullName: true,
              providerProfile: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
  );

  app.get(
    "/mine",
    {
      preHandler: fastify.authorize(["PROVIDER", "ADMIN"]),
      schema: {
        tags: ["Services"],
        summary: "List services for provider/admin management",
        security: [{ bearerAuth: [] }],
        querystring: listServicesQuerySchema,
      },
    },
    async (request) =>
      prisma.service.findMany({
        where: {
          providerId: request.authUser.role === "ADMIN" ? request.query.providerId : request.authUser.sub,
          category: request.query.category,
          status: request.query.status,
          OR: request.query.search
            ? [
                {
                  title: {
                    contains: request.query.search,
                    mode: "insensitive",
                  },
                },
                {
                  description: {
                    contains: request.query.search,
                    mode: "insensitive",
                  },
                },
              ]
            : undefined,
        },
        include: {
          provider: {
            select: {
              id: true,
              fullName: true,
              providerProfile: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
  );

  app.get(
    "/:id",
    {
      schema: {
        tags: ["Services"],
        summary: "Get service details",
        params: z.object({
          id: z.string().cuid(),
        }),
      },
    },
    async (request) => {
      const service = await prisma.service.findUnique({
        where: { id: request.params.id },
        include: {
          provider: {
            select: {
              id: true,
              fullName: true,
              providerProfile: true,
            },
          },
        },
      });

      invariant(service, 404, "Service not found");

      return service;
    },
  );

  app.post(
    "/",
    {
      preHandler: fastify.authorize(["PROVIDER", "ADMIN"]),
      schema: {
        tags: ["Services"],
        summary: "Create a service",
        security: [{ bearerAuth: [] }],
        body: serviceBodySchema,
      },
    },
    async (request, reply) => {
      const body = request.body;
      const providerId = request.authUser.role === "ADMIN" ? body.providerId : request.authUser.sub;

      invariant(providerId, 400, "Provider is required");

      const provider = await prisma.user.findUnique({
        where: { id: providerId },
      });

      invariant(provider, 404, "Provider not found");
      invariant(provider.role === "PROVIDER", 400, "Selected user is not a provider");

      const service = await prisma.service.create({
        data: {
          providerId,
          title: body.title,
          description: body.description,
          category: body.category,
          status: body.status ?? "PUBLISHED",
          priceCents: body.priceCents,
          durationMinutes: body.durationMinutes,
          currency: body.currency,
        },
      });

      return reply.status(201).send(service);
    },
  );

  app.patch(
    "/:id",
    {
      preHandler: fastify.authorize(["PROVIDER", "ADMIN"]),
      schema: {
        tags: ["Services"],
        summary: "Update a service",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
        body: serviceUpdateSchema,
      },
    },
    async (request) => {
      const existingService = await prisma.service.findUnique({
        where: { id: request.params.id },
      });

      invariant(existingService, 404, "Service not found");
      invariant(
        request.authUser.role === "ADMIN" || existingService.providerId === request.authUser.sub,
        403,
        "You cannot update this service",
      );

      return prisma.service.update({
        where: { id: request.params.id },
        data: request.body,
      });
    },
  );

  app.delete(
    "/:id",
    {
      preHandler: fastify.authorize(["PROVIDER", "ADMIN"]),
      schema: {
        tags: ["Services"],
        summary: "Archive a service",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
      },
    },
    async (request, reply) => {
      const existingService = await prisma.service.findUnique({
        where: { id: request.params.id },
      });

      invariant(existingService, 404, "Service not found");
      invariant(
        request.authUser.role === "ADMIN" || existingService.providerId === request.authUser.sub,
        403,
        "You cannot archive this service",
      );

      await prisma.service.update({
        where: { id: request.params.id },
        data: {
          status: "ARCHIVED",
        },
      });

      return reply.status(204).send();
    },
  );
};

import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { invariant } from "../../lib/errors.js";
import { sanitizeUser } from "../../lib/users.js";
import { USER_ROLES, USER_STATUSES } from "../../lib/domain.js";

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(8).max(20).optional(),
  bio: z.string().max(500).optional().nullable(),
  avatarUrl: z.string().url().optional().nullable(),
});

const listUsersQuerySchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(USER_STATUSES),
});

export const usersRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/providers",
    {
      schema: {
        tags: ["Users"],
        summary: "List public providers",
      },
    },
    async () => {
      const providers = await prisma.user.findMany({
        where: {
          role: "PROVIDER",
          status: "ACTIVE",
        },
        include: {
          providerProfile: true,
          services: {
            where: { status: "PUBLISHED" },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      return providers.map((provider) => sanitizeUser(provider));
    },
  );

  app.get(
    "/me",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Users"],
        summary: "Get current user profile",
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const user = await prisma.user.findUnique({
        where: { id: request.authUser.sub },
        include: {
          providerProfile: true,
        },
      });

      invariant(user, 404, "User not found");

      return sanitizeUser(user);
    },
  );

  app.patch(
    "/me",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Users"],
        summary: "Update current user profile",
        security: [{ bearerAuth: [] }],
        body: updateProfileSchema,
      },
    },
    async (request) => {
      const user = await prisma.user.update({
        where: { id: request.authUser.sub },
        data: request.body,
        include: {
          providerProfile: true,
        },
      });

      return sanitizeUser(user);
    },
  );

  app.get(
    "/",
    {
      preHandler: fastify.authorize(["ADMIN"]),
      schema: {
        tags: ["Users"],
        summary: "List users for admins",
        security: [{ bearerAuth: [] }],
        querystring: listUsersQuerySchema,
      },
    },
    async (request) => {
      const users = await prisma.user.findMany({
        where: {
          role: request.query.role,
          status: request.query.status,
        },
        include: {
          providerProfile: true,
        },
        orderBy: { createdAt: "desc" },
      });

      return users.map((user) => sanitizeUser(user));
    },
  );

  app.patch(
    "/:id/status",
    {
      preHandler: fastify.authorize(["ADMIN"]),
      schema: {
        tags: ["Users"],
        summary: "Update user status",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
        body: updateStatusSchema,
      },
    },
    async (request) => {
      const user = await prisma.user.update({
        where: { id: request.params.id },
        data: {
          status: request.body.status,
        },
        include: {
          providerProfile: true,
        },
      });

      return sanitizeUser(user);
    },
  );
};


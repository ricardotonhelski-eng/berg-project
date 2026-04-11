import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { parseDurationToMs } from "../../lib/duration.js";
import { hashToken } from "../../lib/tokens.js";
import { AppError, invariant } from "../../lib/errors.js";
import { sanitizeUser } from "../../lib/users.js";
import { env } from "../../config/env.js";

const registerBaseSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  phone: z.string().min(8).max(20).optional(),
  bio: z.string().max(500).optional(),
  avatarUrl: z.string().url().optional(),
});

const registerProviderSchema = registerBaseSchema.extend({
  headline: z.string().max(160).optional(),
  documentNumber: z.string().max(40).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  payoutAccountRef: z.string().max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

function buildAuthResponse(user: Record<string, unknown>, accessToken: string, refreshToken: string) {
  return {
    accessToken,
    refreshToken,
    user,
  };
}

async function issueTokens(
  fastify: FastifyInstance,
  user: { id: string; email: string; role: "CUSTOMER" | "PROVIDER" | "ADMIN" },
  request: { ip: string; userAgent?: string },
) {
  const refreshTokenRecord = await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: "pending",
      expiresAt: new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_TTL)),
      ipAddress: request.ip,
      userAgent: request.userAgent,
    },
  });

  const accessToken = fastify.jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: "access",
    },
    {
      expiresIn: env.JWT_ACCESS_TTL,
    },
  );

  const refreshToken = fastify.jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: "refresh",
      tokenId: refreshTokenRecord.id,
    },
    {
      expiresIn: env.JWT_REFRESH_TTL,
      key: env.JWT_REFRESH_SECRET,
    },
  );

  await prisma.refreshToken.update({
    where: { id: refreshTokenRecord.id },
    data: {
      tokenHash: hashToken(refreshToken),
    },
  });

  return { accessToken, refreshToken };
}

export const authRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    "/register/customer",
    {
      schema: {
        tags: ["Auth"],
        summary: "Register a customer",
        body: registerBaseSchema,
      },
    },
    async (request, reply) => {
      const body = request.body;
      const existingUser = await prisma.user.findUnique({
        where: { email: body.email.toLowerCase() },
      });

      invariant(!existingUser, 409, "Email already in use");

      const user = await prisma.user.create({
        data: {
          fullName: body.fullName,
          email: body.email.toLowerCase(),
          passwordHash: await hashPassword(body.password),
          phone: body.phone,
          bio: body.bio,
          avatarUrl: body.avatarUrl,
          role: "CUSTOMER",
          status: "ACTIVE",
        },
      });

      const tokens = await issueTokens(fastify, user, {
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });

      return reply.status(201).send(buildAuthResponse(sanitizeUser(user), tokens.accessToken, tokens.refreshToken));
    },
  );

  app.post(
    "/register/provider",
    {
      schema: {
        tags: ["Auth"],
        summary: "Register a provider",
        body: registerProviderSchema,
      },
    },
    async (request, reply) => {
      const body = request.body;
      const existingUser = await prisma.user.findUnique({
        where: { email: body.email.toLowerCase() },
      });

      invariant(!existingUser, 409, "Email already in use");

      const user = await prisma.user.create({
        data: {
          fullName: body.fullName,
          email: body.email.toLowerCase(),
          passwordHash: await hashPassword(body.password),
          phone: body.phone,
          bio: body.bio,
          avatarUrl: body.avatarUrl,
          role: "PROVIDER",
          status: "ACTIVE",
          providerProfile: {
            create: {
              headline: body.headline,
              documentNumber: body.documentNumber,
              city: body.city,
              state: body.state,
              payoutAccountRef: body.payoutAccountRef,
            },
          },
        },
        include: {
          providerProfile: true,
        },
      });

      const tokens = await issueTokens(fastify, user, {
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });

      return reply.status(201).send(buildAuthResponse(sanitizeUser(user), tokens.accessToken, tokens.refreshToken));
    },
  );

  app.post(
    "/login",
    {
      schema: {
        tags: ["Auth"],
        summary: "Login with email and password",
        body: loginSchema,
      },
    },
    async (request) => {
      const body = request.body;
      const user = await prisma.user.findUnique({
        where: { email: body.email.toLowerCase() },
        include: {
          providerProfile: true,
        },
      });

      invariant(user, 401, "Invalid credentials");
      invariant(user.status === "ACTIVE", 403, "User is not active");

      const passwordMatches = await verifyPassword(body.password, user.passwordHash);
      invariant(passwordMatches, 401, "Invalid credentials");

      const tokens = await issueTokens(fastify, user, {
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });

      return buildAuthResponse(sanitizeUser(user), tokens.accessToken, tokens.refreshToken);
    },
  );

  app.post(
    "/refresh",
    {
      schema: {
        tags: ["Auth"],
        summary: "Refresh access token",
        body: refreshSchema,
      },
    },
    async (request) => {
      const { refreshToken } = request.body;

      let payload;
      try {
        payload = fastify.jwt.verify(refreshToken, {
          key: env.JWT_REFRESH_SECRET,
        }) as {
          sub: string;
          email: string;
          role: "CUSTOMER" | "PROVIDER" | "ADMIN";
          type: "refresh";
          tokenId: string;
        };
      } catch {
        throw new AppError(401, "Invalid refresh token");
      }

      invariant(payload.type === "refresh", 401, "Invalid refresh token");
      invariant(payload.tokenId, 401, "Invalid refresh token");

      const tokenRecord = await prisma.refreshToken.findUnique({
        where: { id: payload.tokenId },
      });

      invariant(tokenRecord, 401, "Refresh token not found");
      invariant(!tokenRecord.revokedAt, 401, "Refresh token already revoked");
      invariant(tokenRecord.expiresAt.getTime() > Date.now(), 401, "Refresh token expired");
      invariant(tokenRecord.tokenHash === hashToken(refreshToken), 401, "Refresh token mismatch");

      await prisma.refreshToken.update({
        where: { id: tokenRecord.id },
        data: {
          revokedAt: new Date(),
        },
      });

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          providerProfile: true,
        },
      });

      invariant(user, 404, "User not found");

      const tokens = await issueTokens(fastify, user, {
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });

      return buildAuthResponse(sanitizeUser(user), tokens.accessToken, tokens.refreshToken);
    },
  );

  app.post(
    "/logout",
    {
      schema: {
        tags: ["Auth"],
        summary: "Revoke refresh token",
        body: refreshSchema,
      },
    },
    async (request, reply) => {
      const { refreshToken } = request.body;

      try {
        const payload = fastify.jwt.verify(refreshToken, {
          key: env.JWT_REFRESH_SECRET,
        }) as { tokenId?: string };

        if (payload.tokenId) {
          await prisma.refreshToken.updateMany({
            where: {
              id: payload.tokenId,
            },
            data: {
              revokedAt: new Date(),
            },
          });
        }
      } catch {
        throw new AppError(401, "Invalid refresh token");
      }

      return reply.status(204).send();
    },
  );

  app.get(
    "/me",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Auth"],
        summary: "Get authenticated user",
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
};

import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { serializerCompiler, validatorCompiler, jsonSchemaTransform } from "fastify-type-provider-zod";

import { env, corsOrigin } from "./config/env.js";
import { AppError } from "./lib/errors.js";
import { pgPool, prisma } from "./lib/prisma.js";
import { USER_ROLES, type AuthTokenPayload, type UserRole } from "./lib/domain.js";
import { healthRoutes } from "./routes/health.js";
import { authRoutes } from "./modules/auth/routes.js";
import { usersRoutes } from "./modules/users/routes.js";
import { servicesRoutes } from "./modules/services/routes.js";
import { agendaRoutes } from "./modules/agenda/routes.js";
import { ordersRoutes } from "./modules/orders/routes.js";
import { chatRoutes } from "./modules/chat/routes.js";
import { reviewsRoutes } from "./modules/reviews/routes.js";
import { disputesRoutes } from "./modules/disputes/routes.js";
import { payoutsRoutes } from "./modules/payouts/routes.js";

function isUserRole(value: string): value is UserRole {
  return USER_ROLES.includes(value as UserRole);
}

export async function buildApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === "production"
        ? { level: env.LOG_LEVEL }
        : {
            level: env.LOG_LEVEL,
            transport: {
              target: "pino-pretty",
              options: {
                translateTime: "SYS:standard",
                ignore: "pid,hostname",
              },
            },
          },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, {
    origin: corsOrigin,
    credentials: true,
  });

  await app.register(helmet);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
  });

  await app.register(jwt, {
    secret: env.JWT_ACCESS_SECRET,
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "Berg API",
        version: "0.1.0",
        description: "Marketplace API com JWT, RBAC, agenda, pedidos, chat, reviews, disputas e payouts.",
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
          },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  await app.register(swaggerUi, {
    routePrefix: "/docs",
  });

  app.decorate("authenticate", async function authenticate(request) {
    try {
      const payload = await request.jwtVerify<AuthTokenPayload>();

      if (payload.type !== "access" || !isUserRole(payload.role)) {
        throw new AppError(401, "Invalid access token");
      }

      request.authUser = payload;
    } catch (error) {
      throw error instanceof AppError ? error : new AppError(401, "Unauthorized");
    }
  });

  app.decorate("authorize", function authorize(roles: UserRole[]) {
    return async (request, reply) => {
      await app.authenticate(request, reply);

      if (!roles.includes(request.authUser.role)) {
        throw new AppError(403, "Forbidden");
      }
    };
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        message: error.message,
        details: error.details,
      });
    }

    if (typeof error === "object" && error !== null && "validation" in error) {
      return reply.status(400).send({
        message: "Validation failed",
        details: (error as { validation: unknown }).validation,
      });
    }

    app.log.error(error);

    return reply.status(500).send({
      message: "Internal server error",
    });
  });

  app.addHook("onClose", async () => {
    await prisma.$disconnect();
    await pgPool.end();
  });

  await app.register(healthRoutes);
  await app.register(authRoutes, { prefix: "/auth" });
  await app.register(usersRoutes, { prefix: "/users" });
  await app.register(servicesRoutes, { prefix: "/services" });
  await app.register(agendaRoutes, { prefix: "/agenda" });
  await app.register(ordersRoutes, { prefix: "/orders" });
  await app.register(chatRoutes, { prefix: "/chat" });
  await app.register(reviewsRoutes, { prefix: "/reviews" });
  await app.register(disputesRoutes, { prefix: "/disputes" });
  await app.register(payoutsRoutes, { prefix: "/payouts" });

  return app;
}

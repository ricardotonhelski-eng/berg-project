import type { FastifyReply, FastifyRequest } from "fastify";

import type { AuthTokenPayload, UserRole } from "../lib/domain.js";

declare module "fastify" {
  interface FastifyRequest {
    authUser: AuthTokenPayload;
  }

  interface FastifyInstance {
    authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void>;
    authorize(roles: UserRole[]): (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}


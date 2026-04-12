import type { JwtPayload } from "../lib/auth";

declare module "fastify" {
  interface FastifyRequest {
    userContext?: JwtPayload;
  }

  interface FastifyInstance {
    authenticate: (request: FastifyRequest) => Promise<void>;
  }
}

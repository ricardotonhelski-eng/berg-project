import type { FastifyInstance, FastifyRequest } from "fastify";
import fp from "fastify-plugin";

import { AppError } from "./errors";

export interface JwtPayload {
  professionalId: string;
  email: string;
}

export const authPlugin = fp(async function authPlugin(app: FastifyInstance) {
  app.decorate("authenticate", async (request: FastifyRequest) => {
    try {
      const payload = await request.jwtVerify<JwtPayload>();
      request.userContext = payload;
    } catch {
      throw new AppError(401, "Unauthorized");
    }
  });
});

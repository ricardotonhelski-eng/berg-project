import type { FastifyReply, FastifyRequest } from "fastify";

import { env } from "../config/env";
import { AppError } from "./errors";

export async function assertInternalBotRequest(request: FastifyRequest, _reply: FastifyReply) {
  const secret = request.headers["x-bot-secret"];

  if (typeof secret !== "string" || secret !== env.BOT_SHARED_SECRET) {
    throw new AppError(401, "Unauthorized");
  }
}

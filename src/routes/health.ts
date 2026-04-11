import type { FastifyPluginAsync } from "fastify";

export const healthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/health",
    {
      schema: {
        tags: ["System"],
        summary: "Health check",
      },
    },
    async () => ({
      ok: true,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
  );
};

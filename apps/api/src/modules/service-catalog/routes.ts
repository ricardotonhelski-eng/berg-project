import type { FastifyPluginAsync } from "fastify";

import { prisma } from "../../lib/prisma";

export const serviceCatalogRoutes: FastifyPluginAsync = async (app) => {
  app.get("/public/services", async () =>
    prisma.serviceDefinition.findMany({
      where: {
        active: true
      },
      orderBy: {
        name: "asc"
      }
    })
  );
};

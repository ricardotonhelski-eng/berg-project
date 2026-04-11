import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

import { env } from "../src/config/env.js";
import { hashPassword } from "../src/lib/password.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

const adapter = new PrismaPg(pool, {
  disposeExternalPool: false,
});

const prisma = new PrismaClient({
  adapter,
});

async function main() {
  const adminPasswordHash = await hashPassword("Admin123!");
  const customerPasswordHash = await hashPassword("Cliente123!");
  const providerPasswordHash = await hashPassword("Prestador123!");

  const admin = await prisma.user.upsert({
    where: { email: "admin@berg.local" },
    update: {},
    create: {
      email: "admin@berg.local",
      fullName: "Administrador Berg",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      status: "ACTIVE",
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: "cliente@berg.local" },
    update: {},
    create: {
      email: "cliente@berg.local",
      fullName: "Cliente Demo",
      passwordHash: customerPasswordHash,
      role: "CUSTOMER",
      status: "ACTIVE",
      phone: "11999999999",
    },
  });

  const provider = await prisma.user.upsert({
    where: { email: "prestador@berg.local" },
    update: {},
    create: {
      email: "prestador@berg.local",
      fullName: "Prestador Demo",
      passwordHash: providerPasswordHash,
      role: "PROVIDER",
      status: "ACTIVE",
      phone: "11888888888",
      bio: "Prestador de servicos para demonstracao da API.",
      providerProfile: {
        create: {
          headline: "Especialista em manutencao residencial",
          documentNumber: "12345678900",
          city: "Sao Paulo",
          state: "SP",
          payoutAccountRef: "pix:prestador@berg.local",
        },
      },
    },
    include: {
      providerProfile: true,
    },
  });

  if (provider.providerProfile) {
    await prisma.availabilitySlot.deleteMany({
      where: {
        providerProfileId: provider.providerProfile.id,
      },
    });

    await prisma.availabilitySlot.createMany({
      data: [
        {
          providerProfileId: provider.providerProfile.id,
          dayOfWeek: 1,
          startMinutes: 8 * 60,
          endMinutes: 18 * 60,
          timezone: "America/Sao_Paulo",
          active: true,
        },
        {
          providerProfileId: provider.providerProfile.id,
          dayOfWeek: 3,
          startMinutes: 8 * 60,
          endMinutes: 18 * 60,
          timezone: "America/Sao_Paulo",
          active: true,
        },
        {
          providerProfileId: provider.providerProfile.id,
          dayOfWeek: 5,
          startMinutes: 8 * 60,
          endMinutes: 18 * 60,
          timezone: "America/Sao_Paulo",
          active: true,
        },
      ],
    });
  }

  const existingService = await prisma.service.findFirst({
    where: {
      providerId: provider.id,
      title: "Manutencao eletrica residencial",
    },
  });

  const service =
    existingService ??
    (await prisma.service.create({
      data: {
        providerId: provider.id,
        title: "Manutencao eletrica residencial",
        description: "Servico demonstrativo para agendamento, pedidos, chat e payout.",
        category: "Eletrica",
        status: "PUBLISHED",
        priceCents: 25_000,
        durationMinutes: 120,
        currency: "BRL",
      },
    }));

  console.log({
    adminId: admin.id,
    customerId: customer.id,
    providerId: provider.id,
    serviceId: service.id,
  });
}

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  await pool.end();
}

import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import pg from "pg";

import { env } from "../src/config/env";
import { PrismaClient } from "../src/generated/prisma/client";

const pool = new pg.Pool({
  connectionString: env.DATABASE_URL
});
const adapter = new PrismaPg(pool);

const prisma: InstanceType<typeof PrismaClient> = new PrismaClient({ adapter });

async function syncProfessionalServices(professionalId: string, serviceCodes: string[]) {
  await prisma.professionalService.deleteMany({
    where: {
      professionalId
    }
  });

  await prisma.professionalService.createMany({
    data: serviceCodes.map((serviceCode) => ({
      professionalId,
      serviceCode,
      enabled: true
    }))
  });
}

async function syncAvailabilityRules(
  professionalId: string,
  rules: Array<{
    weekday: number;
    startMinutes: number;
    endMinutes: number;
    active: boolean;
  }>
) {
  await prisma.availabilityRule.deleteMany({
    where: {
      professionalId
    }
  });

  await prisma.availabilityRule.createMany({
    data: rules.map((rule) => ({
      professionalId,
      ...rule
    }))
  });
}

async function main() {
  await prisma.serviceDefinition.upsert({
    where: {
      code: "classic-manicure"
    },
    update: {
      name: "Manicure classica",
      durationMinutes: 60,
      fixedPriceCents: 4500,
      active: true
    },
    create: {
      code: "classic-manicure",
      name: "Manicure classica",
      durationMinutes: 60,
      fixedPriceCents: 4500,
      active: true
    }
  });

  await prisma.serviceDefinition.upsert({
    where: {
      code: "gel-manicure"
    },
    update: {
      name: "Manicure em gel",
      durationMinutes: 90,
      fixedPriceCents: 7000,
      active: true
    },
    create: {
      code: "gel-manicure",
      name: "Manicure em gel",
      durationMinutes: 90,
      fixedPriceCents: 7000,
      active: true
    }
  });

  const passwordHash = await bcrypt.hash("123456", 10);

  const ana = await prisma.professional.upsert({
    where: {
      email: "ana@berg.local"
    },
    update: {
      passwordHash,
      fullName: "Ana Lima",
      phone: "11911111111",
      status: "ACTIVE",
      salonName: "Studio Ana Lima",
      locationAddress: "Rua das Flores, 120 - Centro",
      acceptsNewRequests: true
    },
    create: {
      email: "ana@berg.local",
      passwordHash,
      fullName: "Ana Lima",
      phone: "11911111111",
      status: "ACTIVE",
      salonName: "Studio Ana Lima",
      locationAddress: "Rua das Flores, 120 - Centro",
      acceptsNewRequests: true
    }
  });

  await syncProfessionalServices(ana.id, ["classic-manicure", "gel-manicure"]);
  await syncAvailabilityRules(ana.id, [
    { weekday: 1, startMinutes: 540, endMinutes: 1080, active: true },
    { weekday: 2, startMinutes: 540, endMinutes: 1080, active: true },
    { weekday: 3, startMinutes: 540, endMinutes: 1080, active: true },
    { weekday: 4, startMinutes: 540, endMinutes: 1080, active: true },
    { weekday: 5, startMinutes: 540, endMinutes: 1080, active: true }
  ]);

  const bia = await prisma.professional.upsert({
    where: {
      email: "bia@berg.local"
    },
    update: {
      passwordHash,
      fullName: "Beatriz Souza",
      phone: "11922222222",
      status: "ACTIVE",
      salonName: "Atelie Bia Nails",
      locationAddress: "Av. Paulista, 900 - Bela Vista",
      acceptsNewRequests: true
    },
    create: {
      email: "bia@berg.local",
      passwordHash,
      fullName: "Beatriz Souza",
      phone: "11922222222",
      status: "ACTIVE",
      salonName: "Atelie Bia Nails",
      locationAddress: "Av. Paulista, 900 - Bela Vista",
      acceptsNewRequests: true
    }
  });

  await syncProfessionalServices(bia.id, ["classic-manicure"]);
  await syncAvailabilityRules(bia.id, [
    { weekday: 1, startMinutes: 600, endMinutes: 1080, active: true },
    { weekday: 3, startMinutes: 600, endMinutes: 1080, active: true },
    { weekday: 5, startMinutes: 600, endMinutes: 1080, active: true }
  ]);

  await prisma.customer.upsert({
    where: {
      whatsappNumber: "5511999999999"
    },
    update: {
      displayName: "Cliente Demo"
    },
    create: {
      whatsappNumber: "5511999999999",
      displayName: "Cliente Demo"
    }
  });

  console.log(
    JSON.stringify(
      {
        seeded: true,
        destructive: false,
        professionals: [
          {
            email: ana.email,
            password: "123456"
          },
          {
            email: bia.email,
            password: "123456"
          }
        ]
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

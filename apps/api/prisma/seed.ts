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

async function main() {
  await prisma.notification.deleteMany();
  await prisma.botSession.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.review.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.dispatchOffer.deleteMany();
  await prisma.bookingRequest.deleteMany();
  await prisma.availabilityRule.deleteMany();
  await prisma.professionalService.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.professional.deleteMany();
  await prisma.serviceDefinition.deleteMany();

  await prisma.serviceDefinition.createMany({
    data: [
      {
        code: "classic-manicure",
        name: "Manicure classica",
        durationMinutes: 60,
        fixedPriceCents: 4500
      },
      {
        code: "gel-manicure",
        name: "Manicure em gel",
        durationMinutes: 90,
        fixedPriceCents: 7000
      }
    ]
  });

  const passwordHash = await bcrypt.hash("123456", 10);

  const professionals = await Promise.all([
    prisma.professional.create({
      data: {
        email: "ana@berg.local",
        passwordHash,
        fullName: "Ana Lima",
        phone: "11911111111",
        salonName: "Studio Ana Lima",
        locationAddress: "Rua das Flores, 120 - Centro",
        services: {
          createMany: {
            data: [
              { serviceCode: "classic-manicure", enabled: true },
              { serviceCode: "gel-manicure", enabled: true }
            ]
          }
        },
        availabilityRules: {
          createMany: {
            data: [
              { weekday: 1, startMinutes: 540, endMinutes: 1080, active: true },
              { weekday: 2, startMinutes: 540, endMinutes: 1080, active: true },
              { weekday: 3, startMinutes: 540, endMinutes: 1080, active: true },
              { weekday: 4, startMinutes: 540, endMinutes: 1080, active: true },
              { weekday: 5, startMinutes: 540, endMinutes: 1080, active: true }
            ]
          }
        }
      }
    }),
    prisma.professional.create({
      data: {
        email: "bia@berg.local",
        passwordHash,
        fullName: "Beatriz Souza",
        phone: "11922222222",
        salonName: "Atelie Bia Nails",
        locationAddress: "Av. Paulista, 900 - Bela Vista",
        services: {
          createMany: {
            data: [{ serviceCode: "classic-manicure", enabled: true }]
          }
        },
        availabilityRules: {
          createMany: {
            data: [
              { weekday: 1, startMinutes: 600, endMinutes: 1080, active: true },
              { weekday: 3, startMinutes: 600, endMinutes: 1080, active: true },
              { weekday: 5, startMinutes: 600, endMinutes: 1080, active: true }
            ]
          }
        }
      }
    })
  ]);

  await prisma.customer.create({
    data: {
      whatsappNumber: "5511999999999",
      displayName: "Cliente Demo"
    }
  });

  console.log(
    JSON.stringify(
      {
        seeded: true,
        professionals: professionals.map((professional) => ({
          email: professional.email,
          password: "123456"
        }))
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

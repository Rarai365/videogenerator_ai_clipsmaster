import { PrismaClient } from "../generated/client/index.js";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding subscription plans...");
  const plans = [
    {
      key: "free",
      name: "Free",
      priceCents: 0,
      billingInterval: "monthly",
      processingMinutesLimit: 30,
      clipsLimit: 15,
      storageLimitBytes: BigInt(2) * BigInt(1024 * 1024 * 1024),
    },
    {
      key: "creator",
      name: "Creator",
      priceCents: 2900,
      billingInterval: "monthly",
      processingMinutesLimit: 300,
      clipsLimit: 150,
      storageLimitBytes: BigInt(50) * BigInt(1024 * 1024 * 1024),
    },
    {
      key: "pro",
      name: "Pro",
      priceCents: 7900,
      billingInterval: "monthly",
      processingMinutesLimit: 1200,
      clipsLimit: 600,
      storageLimitBytes: BigInt(250) * BigInt(1024 * 1024 * 1024),
    },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { key: plan.key },
      update: plan,
      create: plan,
    });
  }

  console.log("Seeding admin user...");
  const adminPasswordHash = await bcrypt.hash("Admin123!", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@clipforge.local" },
    update: {},
    create: {
      email: "admin@clipforge.local",
      passwordHash: adminPasswordHash,
      name: "Admin",
      role: "ADMIN",
      emailVerifiedAt: new Date(),
    },
  });

  console.log("Seeding demo user...");
  const demoPasswordHash = await bcrypt.hash("Demo1234!", 12);
  const demoUser = await prisma.user.upsert({
    where: { email: "demo@clipforge.local" },
    update: {},
    create: {
      email: "demo@clipforge.local",
      passwordHash: demoPasswordHash,
      name: "Demo Creator",
      role: "USER",
      emailVerifiedAt: new Date(),
    },
  });

  const freePlan = await prisma.subscriptionPlan.findUniqueOrThrow({ where: { key: "free" } });
  for (const user of [admin, demoUser]) {
    await prisma.subscription.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        planId: freePlan.id,
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }

  console.log("Seed complete.");
  console.log("  Admin login: admin@clipforge.local / Admin123!");
  console.log("  Demo login:  demo@clipforge.local / Demo1234!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

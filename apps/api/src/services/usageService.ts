import { prisma } from "../lib/prisma.js";
import { ApiError } from "../middleware/errorHandler.js";

function currentPeriodKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export async function getUserPlanAndUsage(userId: string) {
  const subscription = await prisma.subscription.findUnique({
    where: { userId },
    include: { plan: true },
  });
  if (!subscription) {
    throw new ApiError("No active subscription found for this user.", 500);
  }

  const periodKey = currentPeriodKey();
  const [processingMinutes, clipsGenerated, storageBytes] = await Promise.all([
    prisma.usageRecord.aggregate({
      where: { userId, metric: "PROCESSING_MINUTES", periodKey },
      _sum: { amount: true },
    }),
    prisma.usageRecord.aggregate({
      where: { userId, metric: "CLIPS_GENERATED", periodKey },
      _sum: { amount: true },
    }),
    prisma.usageRecord.aggregate({
      where: { userId, metric: "STORAGE_BYTES" },
      _sum: { amount: true },
    }),
  ]);

  return {
    plan: subscription.plan,
    subscription,
    usage: {
      processingMinutesUsed: processingMinutes._sum.amount ?? 0,
      clipsGeneratedUsed: clipsGenerated._sum.amount ?? 0,
      storageBytesUsed: storageBytes._sum.amount ?? 0,
    },
  };
}

export async function assertWithinLimit(
  userId: string,
  metric: "PROCESSING_MINUTES" | "CLIPS_GENERATED" | "STORAGE_BYTES",
  additionalAmount: number,
): Promise<void> {
  const { plan, usage } = await getUserPlanAndUsage(userId);

  const limitMap = {
    PROCESSING_MINUTES: { used: usage.processingMinutesUsed, limit: plan.processingMinutesLimit },
    CLIPS_GENERATED: { used: usage.clipsGeneratedUsed, limit: plan.clipsLimit },
    STORAGE_BYTES: { used: usage.storageBytesUsed, limit: Number(plan.storageLimitBytes) },
  } as const;

  const { used, limit } = limitMap[metric];
  if (used + additionalAmount > limit) {
    throw new ApiError(
      `This action would exceed your plan's ${metric.toLowerCase().replace("_", " ")} limit ` +
        `(${used}/${limit} used). Please upgrade your plan or free up usage.`,
      402,
    );
  }
}

export async function recordUsage(
  userId: string,
  metric: "PROCESSING_MINUTES" | "CLIPS_GENERATED" | "STORAGE_BYTES" | "AI_CALLS",
  amount: number,
): Promise<void> {
  await prisma.usageRecord.create({
    data: { userId, metric, amount, periodKey: currentPeriodKey() },
  });
}

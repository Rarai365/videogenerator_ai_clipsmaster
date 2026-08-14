import { prisma } from "../lib/prisma.js";

function currentPeriodKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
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

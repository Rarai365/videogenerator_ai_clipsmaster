import { Router } from "express";
import { updateSubscriptionPlanSchema } from "@clipforge/shared";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../middleware/errorHandler.js";
import { recordAuditLog } from "../services/auditService.js";
import { videoProcessingQueue, clipRenderingQueue } from "../lib/queues.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

adminRouter.get("/users", async (req, res, next) => {
  try {
    const search = String(req.query.search ?? "");
    const users = await prisma.user.findMany({
      where: search ? { email: { contains: search, mode: "insensitive" } } : undefined,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isSuspended: true,
        createdAt: true,
        subscription: { include: { plan: true } },
        _count: { select: { videos: true, clips: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/users/:id/suspend", async (req, res, next) => {
  try {
    const suspend = Boolean(req.body?.suspend ?? true);
    const reason = req.body?.reason ? String(req.body.reason) : null;
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { isSuspended: suspend, suspendedReason: suspend ? reason : null },
    });
    await prisma.adminAction.create({
      data: {
        adminUserId: req.user!.sub,
        action: suspend ? "user.suspend" : "user.unsuspend",
        targetType: "User",
        targetId: user.id,
        metadata: { reason },
      },
    });
    res.json({ user: { id: user.id, isSuspended: user.isSuspended } });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/users/:id/role", async (req, res, next) => {
  try {
    const role = String(req.body?.role ?? "");
    if (!["USER", "ADMIN", "SUPPORT"].includes(role)) throw new ApiError("Invalid role.", 400);
    const user = await prisma.user.update({ where: { id: req.params.id }, data: { role: role as never } });
    await prisma.adminAction.create({
      data: { adminUserId: req.user!.sub, action: "user.role_change", targetType: "User", targetId: user.id, metadata: { role } },
    });
    res.json({ user: { id: user.id, role: user.role } });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/jobs", async (req, res, next) => {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
    const jobs = await prisma.processingJob.findMany({
      where: status ? { status: status as never } : undefined,
      include: { video: { select: { id: true, originalFileName: true, userId: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/jobs/:id/retry", async (req, res, next) => {
  try {
    const job = await prisma.processingJob.findUniqueOrThrow({ where: { id: req.params.id } });
    await prisma.processingJob.update({
      where: { id: job.id },
      data: { status: "QUEUED", currentStage: "queued", progressPct: 0, errorMessage: null },
    });
    await videoProcessingQueue.add(
      "process-video",
      { processingJobId: job.id, videoId: job.videoId, targetDurations: [30, 60] },
      { attempts: 3 },
    );
    await prisma.adminAction.create({
      data: { adminUserId: req.user!.sub, action: "job.retry", targetType: "ProcessingJob", targetId: job.id },
    });
    res.status(202).json({ success: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/usage/overview", async (_req, res, next) => {
  try {
    const [userCount, videoCount, clipCount, failedJobCount, storageAgg] = await Promise.all([
      prisma.user.count(),
      prisma.video.count(),
      prisma.clip.count(),
      prisma.processingJob.count({ where: { status: "FAILED" } }),
      prisma.usageRecord.aggregate({ where: { metric: "STORAGE_BYTES" }, _sum: { amount: true } }),
    ]);
    res.json({
      userCount,
      videoCount,
      clipCount,
      failedJobCount,
      totalStorageBytes: storageAgg._sum.amount ?? 0,
      queues: {
        videoProcessing: await videoProcessingQueue.getJobCounts(),
        clipRendering: await clipRenderingQueue.getJobCounts(),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/plans", async (_req, res, next) => {
  try {
    const plans = await prisma.subscriptionPlan.findMany({ orderBy: { priceCents: "asc" } });
    res.json({ plans });
  } catch (err) {
    next(err);
  }
});

adminRouter.put("/plans/:key", validateBody(updateSubscriptionPlanSchema), async (req, res, next) => {
  try {
    const plan = await prisma.subscriptionPlan.upsert({
      where: { key: req.params.key },
      update: {
        name: req.body.name,
        priceCents: req.body.priceCents,
        billingInterval: req.body.billingInterval,
        processingMinutesLimit: req.body.processingMinutesLimit,
        clipsLimit: req.body.clipsLimit,
        storageLimitBytes: BigInt(req.body.storageLimitBytes),
        isActive: req.body.isActive,
      },
      create: {
        key: req.params.key!,
        name: req.body.name,
        priceCents: req.body.priceCents,
        billingInterval: req.body.billingInterval,
        processingMinutesLimit: req.body.processingMinutesLimit,
        clipsLimit: req.body.clipsLimit,
        storageLimitBytes: BigInt(req.body.storageLimitBytes),
        isActive: req.body.isActive,
      },
    });
    await recordAuditLog({
      userId: req.user!.sub,
      action: "admin.plan.update",
      targetType: "SubscriptionPlan",
      targetId: plan.id,
    });
    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/audit-log", async (req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { user: { select: { email: true } } },
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/errors", async (_req, res, next) => {
  try {
    const [failedJobs, failedExports, failedPublishing] = await Promise.all([
      prisma.processingJob.findMany({ where: { status: "FAILED" }, orderBy: { updatedAt: "desc" }, take: 50 }),
      prisma.export.findMany({ where: { status: "FAILED" }, orderBy: { createdAt: "desc" }, take: 50 }),
      prisma.publishingJob.findMany({ where: { status: "FAILED" }, orderBy: { updatedAt: "desc" }, take: 50 }),
    ]);
    res.json({ failedJobs, failedExports, failedPublishing });
  } catch (err) {
    next(err);
  }
});

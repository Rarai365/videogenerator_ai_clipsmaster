import { randomUUID } from "node:crypto";
import { Router } from "express";
import { createPublishingJobSchema } from "@clipforge/shared";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../middleware/errorHandler.js";
import { encryptSecret } from "../lib/crypto.js";
import { publishingQueue } from "../lib/queues.js";
import { PLATFORM_CAPABILITIES, getOAuthAuthorizeUrl, type SocialPlatformKey } from "../services/socialPlatforms.js";
import { recordAuditLog } from "../services/auditService.js";

export const socialRouter = Router();
socialRouter.use(requireAuth);

socialRouter.get("/capabilities", (_req, res) => {
  res.json({ capabilities: Object.values(PLATFORM_CAPABILITIES) });
});

socialRouter.get("/accounts", async (req, res, next) => {
  try {
    const accounts = await prisma.socialAccount.findMany({
      where: { userId: req.user!.sub, revokedAt: null },
      select: {
        id: true,
        platform: true,
        displayName: true,
        connectedAt: true,
        supportsDirectPublish: true,
      },
    });
    res.json({ accounts });
  } catch (err) {
    next(err);
  }
});

socialRouter.post("/:platform/connect", async (req, res, next) => {
  try {
    const platform = req.params.platform.toUpperCase() as SocialPlatformKey;
    if (!PLATFORM_CAPABILITIES[platform]) throw new ApiError("Unknown platform.", 400);

    const state = randomUUID();
    const authorizeUrl = getOAuthAuthorizeUrl(platform, state);

    if (authorizeUrl) {
      res.json({ mode: "redirect", authorizeUrl, state });
      return;
    }

    // No OAuth client configured for this platform (either not implemented -
    // TikTok - or missing local dev credentials). Create a clearly-labeled
    // mock connection so the rest of the publishing UI/workflow can still be
    // exercised end-to-end without real credentials.
    const account = await prisma.socialAccount.create({
      data: {
        userId: req.user!.sub,
        platform,
        externalAccountId: `mock-${randomUUID()}`,
        displayName: `${PLATFORM_CAPABILITIES[platform].displayName} (mock connection)`,
        accessTokenEnc: encryptSecret("mock-access-token"),
        supportsDirectPublish: PLATFORM_CAPABILITIES[platform].supportsDirectPublish,
      },
    });
    await recordAuditLog({
      userId: req.user!.sub,
      action: "social.mock_connected",
      targetType: "SocialAccount",
      targetId: account.id,
    });
    res.json({ mode: "mock_connected", account: { id: account.id, displayName: account.displayName } });
  } catch (err) {
    next(err);
  }
});

socialRouter.delete("/accounts/:id", async (req, res, next) => {
  try {
    const account = await prisma.socialAccount.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
    });
    if (!account) throw new ApiError("Account not found.", 404);
    await prisma.socialAccount.update({ where: { id: account.id }, data: { revokedAt: new Date() } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

socialRouter.post("/publish", validateBody(createPublishingJobSchema), async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({ where: { id: req.body.clipId, userId: req.user!.sub } });
    if (!clip) throw new ApiError("Clip not found.", 404);
    if (clip.status !== "READY") throw new ApiError("Clip is not ready to publish yet.", 409);

    const account = await prisma.socialAccount.findFirst({
      where: { id: req.body.socialAccountId, userId: req.user!.sub, revokedAt: null },
    });
    if (!account) throw new ApiError("Connected social account not found.", 404);
    if (!account.supportsDirectPublish) {
      throw new ApiError(
        "This platform does not support direct publishing yet. Please export and upload manually.",
        409,
      );
    }

    const publishingJob = await prisma.publishingJob.create({
      data: {
        clipId: clip.id,
        userId: req.user!.sub,
        socialAccountId: account.id,
        title: req.body.title,
        caption: req.body.caption,
        hashtags: req.body.hashtags,
        status: req.body.scheduledAt ? "SCHEDULED" : "PUBLISHING",
        scheduledAt: req.body.scheduledAt ? new Date(req.body.scheduledAt) : null,
      },
    });

    const delay = req.body.scheduledAt
      ? Math.max(0, new Date(req.body.scheduledAt).getTime() - Date.now())
      : 0;
    await publishingQueue.add(
      "publish-clip",
      { publishingJobId: publishingJob.id },
      { attempts: 3, delay },
    );

    await recordAuditLog({
      userId: req.user!.sub,
      action: "clip.publish_requested",
      targetType: "PublishingJob",
      targetId: publishingJob.id,
    });

    res.status(202).json({ publishingJob });
  } catch (err) {
    next(err);
  }
});

socialRouter.get("/publishing-jobs", async (req, res, next) => {
  try {
    const jobs = await prisma.publishingJob.findMany({
      where: { userId: req.user!.sub },
      include: { analytics: true, socialAccount: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

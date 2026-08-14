import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";
import { getUserPlanAndUsage } from "../services/usageService.js";
import { ApiError } from "../middleware/errorHandler.js";
import { recordAuditLog } from "../services/auditService.js";

export const subscriptionRouter = Router();
subscriptionRouter.use(requireAuth);

subscriptionRouter.get("/", async (req, res, next) => {
  try {
    const result = await getUserPlanAndUsage(req.user!.sub);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

subscriptionRouter.get("/plans", async (_req, res, next) => {
  try {
    const plans = await prisma.subscriptionPlan.findMany({ where: { isActive: true } });
    res.json({ plans });
  } catch (err) {
    next(err);
  }
});

subscriptionRouter.post("/change-plan", async (req, res, next) => {
  try {
    const planKey = String(req.body?.planKey ?? "");
    const plan = await prisma.subscriptionPlan.findUnique({ where: { key: planKey } });
    if (!plan || !plan.isActive) throw new ApiError("Plan not found.", 404);

    // Real billing (Stripe/etc.) integration point: this endpoint updates the
    // subscription record directly for demo/local purposes. A production
    // deployment would create a checkout session here and only flip the plan
    // once the payment provider's webhook confirms payment.
    const subscription = await prisma.subscription.update({
      where: { userId: req.user!.sub },
      data: { planId: plan.id, status: "ACTIVE" },
    });

    await recordAuditLog({
      userId: req.user!.sub,
      action: "subscription.plan_changed",
      targetType: "Subscription",
      targetId: subscription.id,
      metadata: { newPlan: plan.key },
    });

    res.json({ subscription });
  } catch (err) {
    next(err);
  }
});

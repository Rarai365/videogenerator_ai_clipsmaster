import "./lib/bigintJson.js";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import morgan from "morgan";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.routes.js";
import { videoRouter } from "./routes/video.routes.js";
import { clipRouter } from "./routes/clip.routes.js";
import { exportRouter } from "./routes/export.routes.js";
import { socialRouter } from "./routes/social.routes.js";
import { subscriptionRouter } from "./routes/subscription.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { projectRouter } from "./routes/project.routes.js";
import { generalApiRateLimiter } from "./middleware/rateLimit.js";
import { verifyCsrf } from "./middleware/csrf.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_APP_URL,
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));

  // morgan's default/combined formats log only method+path+status - request
  // bodies (and therefore passwords/tokens) are never included.
  app.use(morgan(env.NODE_ENV === "development" ? "dev" : "combined"));

  app.get("/healthz", (_req, res) => res.json({ status: "ok" }));
  app.get("/readyz", async (_req, res) => {
    res.json({ status: "ready" });
  });

  app.use("/api", generalApiRateLimiter);
  app.use(verifyCsrf);

  app.use("/api/auth", authRouter);
  app.use("/api/projects", projectRouter);
  app.use("/api/videos", videoRouter);
  app.use("/api/clips", clipRouter);
  app.use("/api/exports", exportRouter);
  app.use("/api/social", socialRouter);
  app.use("/api/subscription", subscriptionRouter);
  app.use("/api/admin", adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

import { Router } from "express";
import { createProjectSchema } from "@clipforge/shared";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { prisma } from "../lib/prisma.js";

export const projectRouter = Router();
projectRouter.use(requireAuth);

projectRouter.get("/", async (req, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { videos: true, clips: true } } },
    });
    res.json({ projects });
  } catch (err) {
    next(err);
  }
});

projectRouter.post("/", validateBody(createProjectSchema), async (req, res, next) => {
  try {
    const project = await prisma.project.create({
      data: { userId: req.user!.sub, name: req.body.name, description: req.body.description },
    });
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

projectRouter.delete("/:id", async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
    });
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    await prisma.project.delete({ where: { id: project.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

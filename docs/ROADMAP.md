# Implementation Roadmap

This repository implements Phases 0–6 below as a working, locally-runnable monorepo.
Phases 7+ are documented as the future path but not implemented.

## Phase 0 — Foundations
- Monorepo tooling (pnpm workspaces, TypeScript, ESLint/Prettier), Docker Compose dev
  stack, environment configuration for dev/test/staging/prod.

## Phase 1 — Data & Auth
- Prisma schema covering identity, content, processing, clips, delivery, commerce, ops.
- Migrations + seed data (sample plans, admin user, demo content).
- Registration, login, refresh, password reset, RBAC middleware, rate limiting, audit
  logging.

## Phase 2 — AI Abstraction & Storage
- Provider-agnostic interfaces for STT, LLM content analysis, music recommendation,
  face-tracking/reframe, storage. Mock implementations for all, real adapters for
  OpenAI/Anthropic/Deepgram/S3 gated by env keys.

## Phase 3 — Processing Pipeline
- BullMQ queues + worker consumers implementing the 15-stage pipeline in
  `docs/ARCHITECTURE.md#6-ai-pipeline`, with FFmpeg-backed media operations and
  persisted stage-by-stage progress.

## Phase 4 — API Surface
- REST endpoints for videos, jobs/progress, clips, edit configs, exports, social
  connections/publishing, subscriptions/usage, admin.

## Phase 5 — Frontend
- Landing, auth pages, onboarding, dashboard, upload, processing, clip library, editor,
  export, publishing, account settings, subscription/usage, admin dashboard — responsive,
  connected to the real API (no static mock screens).

## Phase 6 — Quality & Delivery
- Automated tests (unit + integration) for auth, AI abstraction, scoring, pipeline
  logic, key endpoints. Lint/typecheck/test CI workflow. Full documentation set.

## Phase 7 — Future Improvements (not implemented here)
- Real diarization/face-tracking ML models (current mocks use deterministic heuristics).
- GPU-accelerated rendering (`h264_nvenc`) in worker containers.
- TikTok Content Posting API integration once platform approval is granted.
- Team/workspace collaboration, multi-seat billing.
- Richer multi-track editor (layered overlays, keyframed animation).
- A/B hook testing and automated performance-driven re-ranking beyond the basic
  feedback-loop schema included here.
- Read replicas / sharding once analytics read volume requires it.

# Testing

All packages use [Vitest](https://vitest.dev/).

```bash
pnpm test                              # every workspace
pnpm --filter @clipforge/shared test
pnpm --filter @clipforge/worker test
pnpm --filter @clipforge/api test      # needs Postgres + Redis (see below)
pnpm --filter @clipforge/web test
```

## What's covered

| Package | Tests | Needs live infra? |
|---|---|---|
| `packages/shared` | `scoringEngine.test.ts` — AI Content Potential Score factor behavior. `ai/mock/mockContentAnalysis.test.ts` — category detection heuristics, quote grounding. `validation/schemas.test.ts` — Zod schema edge cases (password policy, enum/range validation). | No |
| `apps/worker` | `pipeline/candidateGenerator.test.ts` — clip boundary generation, word-boundary snapping, minimum-length filtering. `media/reframe.test.ts` — crop window math, piecewise crop expression generation, clamping. `media/captions.test.ts` — ASS subtitle generation, karaoke tags, injection escaping. | No (all pure functions; FFmpeg/DB code is not exercised by unit tests) |
| `apps/api` | `lib/crypto.test.ts` — AES-256-GCM round-trip, tamper detection. `app.test.ts` — end-to-end auth flow (register → login → `/me` → logout) via `supertest`, route protection (401s), input validation (400s), duplicate-registration handling (409). | **Yes** — Postgres + Redis (real DB writes for users/tokens) |
| `apps/web` | `lib/format.test.ts` — duration/byte/percentage formatting helpers used across the dashboard, library, and subscription pages. | No |

## Running `apps/api` tests locally

```bash
docker compose up -d postgres redis
pnpm prisma:generate
pnpm prisma:migrate
pnpm prisma:seed   # required: registration ties a new user to the seeded "free" plan
pnpm --filter @clipforge/api test
```

`apps/api/vitest.config.ts` loads `apps/api/src/test/setupEnv.ts` first,
which fills in safe default secrets (`JWT_ACCESS_SECRET`, `CSRF_SECRET`,
`TOKEN_ENCRYPTION_KEY`) if they aren't already set, so you don't need a full
`.env` just to run tests — only `DATABASE_URL`/`REDIS_URL` need to point at
real (test) instances.

## CI

`.github/workflows/ci.yml` runs on every push/PR: spins up Postgres + Redis
as GitHub Actions service containers, generates the Prisma client, applies
migrations, then runs `pnpm lint`, `pnpm typecheck`, `pnpm test`, and
`pnpm build` across the whole monorepo.

## What's intentionally not covered by automated tests

FFmpeg command execution itself (requires the binary and real media files),
real third-party API calls (OpenAI/Anthropic/Deepgram/YouTube/Meta
adapters), and full browser-level UI interaction tests are not covered here
— see `docs/FUTURE_IMPROVEMENTS.md` for suggested next steps (e.g. a small
fixture video for worker integration tests, Playwright for the web app).

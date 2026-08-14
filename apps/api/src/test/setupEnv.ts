// Ensures required env vars are present before any module (e.g. config/env.ts)
// is imported by a test file, so tests don't depend on a real .env existing.
process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://clipforge:clipforge@localhost:5432/clipforge_test";
process.env.REDIS_URL ??= "redis://localhost:6379";
process.env.JWT_ACCESS_SECRET ??= "test-only-access-secret-that-is-at-least-32-chars";
process.env.CSRF_SECRET ??= "test-only-csrf-secret";
process.env.TOKEN_ENCRYPTION_KEY ??= "test-only-token-encryption-key-32b";

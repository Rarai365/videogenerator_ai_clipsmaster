import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";

// These tests exercise the real Express app end-to-end (auth flow, route
// protection, validation). They require a running Postgres + Redis - see
// docs/TESTING.md. In CI these are provided as service containers.
const app = createApp();

function extractCookieValue(
  setCookieHeader: string | string[] | undefined,
  name: string,
): string | undefined {
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const raw = cookies.find((c) => c.startsWith(`${name}=`));
  return raw?.split(";")[0]?.slice(name.length + 1);
}

describe("health checks", () => {
  it("GET /healthz returns ok without auth", async () => {
    const res = await request(app).get("/healthz");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});

describe("route protection", () => {
  it("rejects unauthenticated access to a protected route", async () => {
    const res = await request(app).get("/api/videos");
    expect(res.status).toBe(401);
  });

  it("rejects unauthenticated access to admin routes", async () => {
    const res = await request(app).get("/api/admin/users");
    expect(res.status).toBe(401);
  });

  it("returns 404 for an unknown route", async () => {
    const res = await request(app).get("/api/this-route-does-not-exist");
    expect(res.status).toBe(404);
  });
});

describe("input validation", () => {
  it("rejects registration with a weak password", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: `test-${Date.now()}@example.com`, password: "weak", name: "Test" });
    expect(res.status).toBe(400);
  });

  it("rejects login with a malformed email", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "not-an-email", password: "whatever" });
    expect(res.status).toBe(400);
  });
});

describe("auth flow", () => {
  const email = `test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const password = "TestPassword1";

  it("registers, logs in, fetches the current user, then logs out", async () => {
    const agent = request.agent(app);

    const registerRes = await agent.post("/api/auth/register").send({ email, password, name: "Test User" });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user.email).toBe(email);
    // Password must never be echoed back in any auth response.
    expect(registerRes.body.user.passwordHash).toBeUndefined();

    const loginRes = await agent.post("/api/auth/login").send({ email, password });
    expect(loginRes.status).toBe(200);
    const accessToken = loginRes.body.accessToken as string;
    expect(typeof accessToken).toBe("string");

    const meRes = await agent.get("/api/auth/me").set("Authorization", `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(email);

    // Regression check: SubscriptionPlan.storageLimitBytes is a Prisma
    // BigInt column, which JSON.stringify cannot serialize by default. This
    // must not 500 (see apps/api/src/lib/bigintJson.ts).
    const subscriptionRes = await agent
      .get("/api/subscription")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(subscriptionRes.status).toBe(200);
    expect(typeof subscriptionRes.body.plan.storageLimitBytes).toBe("number");

    // Logout is a state-changing request outside the CSRF-exempt bootstrap
    // routes, so it must echo back the csrf_token cookie issued at login as
    // the x-csrf-token header (double-submit pattern) - see docs/AUTHENTICATION.md.
    const csrfToken = extractCookieValue(loginRes.headers["set-cookie"], "csrf_token");
    expect(csrfToken).toBeTruthy();

    const logoutRes = await agent
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .set("x-csrf-token", csrfToken!);
    expect(logoutRes.status).toBe(204);
  });

  it("rejects login with an incorrect password", async () => {
    const res = await request(app).post("/api/auth/login").send({ email, password: "WrongPassword1" });
    expect(res.status).toBe(401);
  });

  it("rejects a duplicate registration for the same email", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email, password, name: "Test User Again" });
    expect(res.status).toBe(409);
  });
});

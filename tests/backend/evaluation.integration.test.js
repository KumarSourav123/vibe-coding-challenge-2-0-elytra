import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as evaluationRoute } from "@/app/api/evaluation/route";
import { User } from "@/backend/models";
import { ROLES } from "@/backend/utils/constants";
import { createUser, startTestDatabase, stopTestDatabase } from "../helpers/db";

// Evaluation mode (docs/API_CONTRACTS.md §2.27).
describe("GET /api/evaluation", () => {
  let mongo;

  beforeAll(async () => {
    mongo = await startTestDatabase("sports-academy-evaluation-test");
    for (const [email, role] of [
      ["coach@academy.test", ROLES.COACH],
      ["scout@academy.test", ROLES.SCOUT],
    ]) {
      await createUser({ name: role, email, password: "demo-pass-123", role });
    }
    // A real (non-demo) account must never be listed.
    await createUser({ name: "Real", email: "real@club.test", password: "real-pass-123", role: ROLES.COACH });
  });

  afterAll(() => stopTestDatabase(mongo));
  afterEach(() => vi.unstubAllEnvs());

  it("does not exist unless EVALUATION_MODE=true", async () => {
    for (const value of [undefined, "", "false", "TRUE", "1"]) {
      vi.stubEnv("EVALUATION_MODE", value);
      expect((await evaluationRoute()).status).toBe(404);
    }
  });

  it("shows the access codes and the demo logins when enabled", async () => {
    vi.stubEnv("EVALUATION_MODE", "true");
    vi.stubEnv("SEED_PASSWORD", "demo-pass-123");
    const res = await evaluationRoute();
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toEqual({
      accessCodes: { coach: "test-coach-code", scout: "test-scout-code" },
      demoAccounts: [
        { role: "COACH", name: "Coach Demo", email: "coach@academy.test" },
        { role: "SCOUT", name: "Scout Demo", email: "scout@academy.test" },
      ],
      demoPassword: "demo-pass-123",
    });
  });

  it("hides a role's code when its sign-up is turned off", async () => {
    vi.stubEnv("EVALUATION_MODE", "true");
    vi.stubEnv("SCOUT_SIGNUP_CODE", "");
    vi.stubEnv("COACH_SIGNUP_CODE", "short");
    const { data } = await (await evaluationRoute()).json();
    expect(data.accessCodes).toEqual({ coach: null, scout: null });
  });

  it("never reveals real secrets or non-demo accounts", async () => {
    vi.stubEnv("EVALUATION_MODE", "true");
    const text = await (await evaluationRoute()).text();
    expect(text).not.toContain(process.env.AUTH_SECRET);
    expect(text).not.toContain(process.env.MONGODB_URI);
    expect(text).not.toContain("real@club.test");
    expect(text).not.toMatch(/passwordHash|scrypt/);
  });

  it("lists no demo logins (and no password) before the seed has run", async () => {
    vi.stubEnv("EVALUATION_MODE", "true");
    vi.stubEnv("SEED_PASSWORD", "demo-pass-123");
    await User.deleteMany({ email: { $in: ["coach@academy.test", "scout@academy.test"] } });
    const { data } = await (await evaluationRoute()).json();
    expect(data).toMatchObject({ demoAccounts: [], demoPassword: null });
  });
});

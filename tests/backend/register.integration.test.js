import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as meRoute } from "@/app/api/auth/me/route";
import { POST as registerRoute } from "@/app/api/auth/register/route";
import { User } from "@/backend/models";
import { startTestDatabase, stopTestDatabase } from "../helpers/db";
import { makeRequest, sessionCookieFrom } from "../helpers/requests";

const register = (body) => registerRoute(makeRequest("/api/auth/register", { method: "POST", body }));
const me = (cookie) => meRoute(makeRequest("/api/auth/me", { cookie }));

// Coach / Scout sign-up with access codes (§2.5) against a real in-memory MongoDB.
// The codes come from vitest.config.mjs: test-coach-code / test-scout-code.
describe("POST /api/auth/register", () => {
  let mongo;

  beforeAll(async () => {
    mongo = await startTestDatabase("sports-academy-register-test");
  });

  afterAll(() => stopTestDatabase(mongo));
  afterEach(() => vi.unstubAllEnvs());

  const coach = {
    name: "Coach Kim",
    email: "kim@academy.test",
    password: "kim-password-1",
    role: "COACH",
    accessCode: "test-coach-code",
  };

  it("registers a coach with the right code, logs them in and lands on /coach", async () => {
    const res = await register(coach);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      success: true,
      message: "Account created",
      data: { homePath: "/coach", user: { role: "COACH", email: "kim@academy.test", mustChangePassword: false } },
    });
    expect(body.data.user).not.toHaveProperty("academy");
    const cookie = sessionCookieFrom(res);
    expect((await me(cookie)).status).toBe(200);
    const stored = await User.findOne({ email: "kim@academy.test" }).select("+passwordHash");
    expect(stored.passwordHash).toMatch(/^scrypt\$/);
  });

  it("registers a scout with the scout code", async () => {
    const res = await register({ ...coach, email: "scout.sam@academy.test", role: "SCOUT", accessCode: "test-scout-code" });
    expect(res.status).toBe(201);
    expect((await res.json()).data.homePath).toBe("/scout");
  });

  it("accepts a code with surrounding spaces", async () => {
    const res = await register({ ...coach, email: "spaces@academy.test", accessCode: "  test-coach-code  " });
    expect(res.status).toBe(201);
  });

  it("rejects a wrong access code (and the other role's code) without creating a user", async () => {
    for (const accessCode of ["wrong-code-123", "test-scout-code"]) {
      const res = await register({ ...coach, email: "intruder@academy.test", accessCode });
      expect(res.status).toBe(403);
      expect((await res.json()).errors[0]).toMatchObject({ field: "accessCode", code: "INVALID_ACCESS_CODE" });
    }
    expect(await User.exists({ email: "intruder@academy.test" })).toBeNull();
  });

  it("checks the access code before revealing that an email exists", async () => {
    const res = await register({ ...coach, accessCode: "wrong-code-123" }); // kim@ already exists
    expect(res.status).toBe(403);
  });

  it("returns 409 for an existing email with a valid code", async () => {
    const res = await register(coach);
    expect(res.status).toBe(409);
    expect((await res.json()).errors[0]).toMatchObject({ field: "email", code: "DUPLICATE" });
  });

  it("refuses PLAYER self-registration", async () => {
    const res = await register({ ...coach, email: "p@academy.test", role: "PLAYER" });
    expect(res.status).toBe(400);
    expect((await res.json()).errors[0].field).toBe("role");
  });

  it("is disabled when the role's code is not configured or too short", async () => {
    for (const value of ["", "short"]) {
      vi.stubEnv("COACH_SIGNUP_CODE", value);
      const res = await register({ ...coach, email: "late@academy.test", accessCode: value || "anything-123" });
      expect(res.status).toBe(403);
      expect((await res.json()).errors[0].code).toBe("REGISTRATION_DISABLED");
    }
  });

  it("validates fields, including password length", async () => {
    const res = await register({ name: "", email: "bad", password: "short", role: "COACH", accessCode: "" });
    expect(res.status).toBe(400);
    const fields = (await res.json()).errors.map((e) => e.field).sort();
    expect(fields).toEqual(["accessCode", "email", "name", "password"]);
  });
});

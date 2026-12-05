import { User } from "@/backend/models";
import { DEMO_ACCOUNTS } from "@/backend/utils/demoAccounts";
import { AppError } from "@/backend/utils/errors";
import { connectToDatabase } from "@/lib/mongodb";

/**
 * Evaluation mode (docs/API_CONTRACTS.md §2.27): for the competition judges,
 * publicly reveals the Coach/Scout sign-up access codes and the demo logins so
 * they can be copy-pasted. OFF unless EVALUATION_MODE=true. Never reveals
 * MONGODB_URI, AUTH_SECRET or any real user's password.
 */

export function isEvaluationMode() {
  return process.env.EVALUATION_MODE === "true";
}

/** A sign-up code, or null when that role's sign-up is off (unset or too short). */
function signupCode(name) {
  const value = process.env[name];
  return value && value.length >= 8 ? value : null;
}

export async function getEvaluationInfo() {
  // When off, behave as if the endpoint didn't exist.
  if (!isEvaluationMode()) {
    throw new AppError("Not found", 404, [{ code: "NOT_FOUND", message: "Not found" }]);
  }

  // Only list demo accounts that really exist (i.e. `npm run seed` ran).
  await connectToDatabase();
  const users = await User.find({ email: { $in: DEMO_ACCOUNTS.map((a) => a.email) }, isActive: true });
  const existing = new Set(users.map((u) => u.email));

  return {
    accessCodes: { coach: signupCode("COACH_SIGNUP_CODE"), scout: signupCode("SCOUT_SIGNUP_CODE") },
    demoAccounts: DEMO_ACCOUNTS.filter((a) => existing.has(a.email)).map(({ email, role, name }) => ({ role, name, email })),
    // The shared password `npm run seed` gave the demo accounts.
    demoPassword: users.length ? process.env.SEED_PASSWORD || null : null,
  };
}

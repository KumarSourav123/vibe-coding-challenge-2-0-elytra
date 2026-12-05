/**
 * Development seed: one demo Coach, one demo Scout and one demo Player account.
 *
 *   npm run seed
 *
 * Reads MONGODB_URI and SEED_PASSWORD from .env.local. Existing accounts are
 * left untouched (the script is safe to re-run). Refuses to run in production.
 */
import { Player, User } from "@/backend/models";
import { DEMO_ACCOUNTS } from "@/backend/utils/demoAccounts";
import { hashPassword, PASSWORD_MIN_LENGTH } from "@/backend/utils/password";
import { connectToDatabase, disconnectFromDatabase } from "@/lib/mongodb";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed with NODE_ENV=production.");
  }

  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`Set SEED_PASSWORD (at least ${PASSWORD_MIN_LENGTH} characters) in .env.local.`);
  }

  await connectToDatabase();
  const passwordHash = await hashPassword(password);

  for (const { player: profile, ...account } of DEMO_ACCOUNTS) {
    if (await User.exists({ email: account.email })) {
      console.log(`skip    ${account.role.padEnd(6)} ${account.email} (already exists)`);
      continue;
    }

    const player = profile ? await Player.create(profile) : null;
    await User.create({ ...account, passwordHash, player: player?._id ?? null });
    console.log(`created ${account.role.padEnd(6)} ${account.email}`);
  }

  console.log("\nLog in at /login with these emails and your SEED_PASSWORD.");
}

main()
  .catch((error) => {
    console.error(`Seed failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());

import { Player } from "@/backend/models";
import { connectToDatabase } from "@/lib/mongodb";
import { AppError } from "./errors";

/**
 * The player profile of the signed-in user. Identity comes only from the
 * session user, never from the request.
 * @throws {AppError} 404 NO_PLAYER_PROFILE
 */
export async function findOwnPlayer(user) {
  await connectToDatabase();
  const player = user.player ? await Player.findById(user.player) : null;
  if (!player) {
    throw new AppError("No player profile is linked to this account", 404, [
      { code: "NO_PLAYER_PROFILE", message: "No player profile is linked to this account" },
    ]);
  }
  return player;
}

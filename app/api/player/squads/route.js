import { requireRole } from "@/backend/middleware/auth";
import { getOwnSquads } from "@/backend/services/squadService";
import { successResponse } from "@/backend/utils/apiResponse";
import { ROLES } from "@/backend/utils/constants";
import { handleRouteError } from "@/backend/utils/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/player/squads - own in/out status and average only */
export async function GET(request) {
  try {
    const user = await requireRole(request, ROLES.PLAYER);
    const squads = await getOwnSquads(user);
    return successResponse({ squads, count: squads.length }, "Squads fetched");
  } catch (error) {
    return handleRouteError(error);
  }
}

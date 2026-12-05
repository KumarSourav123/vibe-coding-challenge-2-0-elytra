import { requireRole } from "@/backend/middleware/auth";
import { lockSquad } from "@/backend/services/squadService";
import { successResponse } from "@/backend/utils/apiResponse";
import { ROLES } from "@/backend/utils/constants";
import { handleRouteError } from "@/backend/utils/errors";

export const runtime = "nodejs";

/** POST /api/squads/:id/lock - lock the draft for good */
export async function POST(request, { params }) {
  try {
    await requireRole(request, ROLES.COACH);
    const { id } = await params;
    return successResponse({ squad: await lockSquad(id) }, "Squad locked");
  } catch (error) {
    return handleRouteError(error);
  }
}

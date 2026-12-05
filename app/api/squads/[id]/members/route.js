import { requireRole } from "@/backend/middleware/auth";
import { swapMember } from "@/backend/services/squadService";
import { successResponse } from "@/backend/utils/apiResponse";
import { ROLES } from "@/backend/utils/constants";
import { handleRouteError } from "@/backend/utils/errors";
import { readJsonBody } from "@/backend/utils/request";
import { validateSwapInput } from "@/backend/validators/squadValidator";

export const runtime = "nodejs";

/** PATCH /api/squads/:id/members - swap a member, or remove one who is no longer Ready */
export async function PATCH(request, { params }) {
  try {
    await requireRole(request, ROLES.COACH);
    const { id } = await params;
    const input = validateSwapInput(await readJsonBody(request));
    return successResponse({ squad: await swapMember(id, input) }, "Squad updated");
  } catch (error) {
    return handleRouteError(error);
  }
}

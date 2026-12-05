import { requireRole } from "@/backend/middleware/auth";
import { listCandidates } from "@/backend/services/squadService";
import { successResponse } from "@/backend/utils/apiResponse";
import { ROLES } from "@/backend/utils/constants";
import { handleRouteError } from "@/backend/utils/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/squads/:id/candidates - players who can be swapped in */
export async function GET(request, { params }) {
  try {
    await requireRole(request, ROLES.COACH);
    const { id } = await params;
    const candidates = await listCandidates(id);
    return successResponse({ candidates, count: candidates.length }, "Candidates fetched");
  } catch (error) {
    return handleRouteError(error);
  }
}

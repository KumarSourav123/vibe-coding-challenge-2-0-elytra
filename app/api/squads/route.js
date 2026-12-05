import { requireRole } from "@/backend/middleware/auth";
import { generateSquad, getSquad, listSquads } from "@/backend/services/squadService";
import { successResponse } from "@/backend/utils/apiResponse";
import { ROLES } from "@/backend/utils/constants";
import { handleRouteError } from "@/backend/utils/errors";
import { readJsonBody } from "@/backend/utils/request";
import { validateCreateSquadInput, validateSquadQuery } from "@/backend/validators/squadValidator";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/squads?sport=&date= (one squad, filtered by role) or no query (list) - see docs/API_CONTRACTS.md §3 */
export async function GET(request) {
  try {
    const user = await requireRole(request, ROLES.COACH, ROLES.SCOUT);
    const query = validateSquadQuery(request.nextUrl.searchParams);
    if (!query) {
      const squads = await listSquads();
      return successResponse({ squads, count: squads.length }, "Squads fetched");
    }
    return successResponse({ squad: await getSquad(query, user.role) }, "Squad fetched");
  } catch (error) {
    return handleRouteError(error);
  }
}

/** POST /api/squads - generate a draft squad */
export async function POST(request) {
  try {
    const coach = await requireRole(request, ROLES.COACH);
    const input = validateCreateSquadInput(await readJsonBody(request));
    return successResponse(await generateSquad(input, coach), "Squad created", 201);
  } catch (error) {
    return handleRouteError(error);
  }
}

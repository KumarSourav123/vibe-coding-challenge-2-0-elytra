/**
 * Client for the trial squad endpoints (docs/API_CONTRACTS.md §3).
 * Every function resolves to an apiRequest result.
 */
import { apiRequest } from "@/frontend/utils/apiClient";

export const SQUADS_ENDPOINT = "/api/squads";

const squadUrl = (id, part) => `${SQUADS_ENDPOINT}/${encodeURIComponent(id)}/${part}`;

/** Every squad (id, sport, date, status), newest date first. */
export function listSquads() {
  return apiRequest(SQUADS_ENDPOINT);
}

/** @param {{ sport: string, date: string }} input - date as "YYYY-MM-DD" */
export function getSquad({ sport, date }) {
  return apiRequest(SQUADS_ENDPOINT, { query: { sport, date } });
}

/** @param {{ sport: string, date: string }} input -> data { squad, skipped } */
export function generateSquad(input) {
  return apiRequest(SQUADS_ENDPOINT, { method: "POST", body: input });
}

export function getCandidates(id) {
  return apiRequest(squadUrl(id, "candidates"));
}

/** @param {{ removePlayerId: string, addPlayerId?: string }} input */
export function swapMember(id, input) {
  return apiRequest(squadUrl(id, "members"), { method: "PATCH", body: input });
}

export function lockSquad(id) {
  return apiRequest(squadUrl(id, "lock"), { method: "POST" });
}

/** The signed-in player's own in/out status (no id: the server uses the session). */
export function getOwnSquads() {
  return apiRequest("/api/player/squads");
}

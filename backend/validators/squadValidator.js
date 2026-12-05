import mongoose from "mongoose";
import { formatDateOnly } from "@/backend/utils/date";
import { normalizeSport } from "@/backend/utils/sport";
import { checkString, createValidator } from "./common";
import { checkDateOnly } from "./sessionValidator";

const SPORT = { label: "Sport", min: 1, max: 50 };

/** Sport and date, with the date returned as "YYYY-MM-DD" text. */
function checkSportAndDate(v, sport, date) {
  return {
    sport: normalizeSport(checkString(v, "sport", sport, SPORT)),
    date: formatDateOnly(checkDateOnly(v, "date", date)),
  };
}

/** POST /api/squads body. */
export function validateCreateSquadInput(body) {
  const v = createValidator();
  const input = checkSportAndDate(v, body.sport, body.date);
  v.throwIfErrors();
  return input;
}

/** GET /api/squads query: both sport and date (one squad), or neither (list). */
export function validateSquadQuery(searchParams) {
  const sport = searchParams.get("sport") ?? "";
  const date = searchParams.get("date") ?? "";
  if (!sport && !date) return null;

  const v = createValidator();
  const input = checkSportAndDate(v, sport, date);
  v.throwIfErrors();
  return input;
}

/** PATCH /api/squads/:id/members body. `addPlayerId` is optional. */
export function validateSwapInput(body) {
  const v = createValidator();
  const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);

  const removePlayerId = body.removePlayerId;
  if (!isId(removePlayerId)) v.add("removePlayerId", "Choose a valid player to remove");

  const addPlayerId = body.addPlayerId ?? null;
  if (addPlayerId !== null && !isId(addPlayerId)) v.add("addPlayerId", "Choose a valid player to add");
  if (addPlayerId !== null && addPlayerId === removePlayerId) v.add("addPlayerId", "Choose a different player to add");

  v.throwIfErrors();
  return { removePlayerId, addPlayerId };
}

import { Player, Squad } from "@/backend/models";
import { readinessRows } from "@/backend/services/readinessService";
import { ROLES, SQUAD_STATUS } from "@/backend/utils/constants";
import { AppError } from "@/backend/utils/errors";
import { conflictError, findByIdOrThrow, notFoundError } from "@/backend/utils/recordLookup";
import { connectToDatabase } from "@/lib/mongodb";

/**
 * Trial squads (docs/SQUAD_DECISIONS.md, API_CONTRACTS.md §3). Readiness comes
 * only from readinessService.readinessRows, so there is one Ready formula.
 * Callers must already have checked the role.
 */

export const MAX_SQUAD_SIZE = 5;

const round1 = (n) => Math.round(n * 10) / 10;
const isDuplicateKey = (error) => error?.code === 11000;

const squadExists = () =>
  new AppError("A squad for this sport and date already exists", 409, [
    { code: "SQUAD_EXISTS", message: "A squad for this sport and date already exists" },
  ]);
const squadLocked = () =>
  new AppError("This squad is locked and can no longer be changed", 409, [
    { code: "SQUAD_LOCKED", message: "This squad is locked and can no longer be changed" },
  ]);
const alreadySelected = (message) =>
  new AppError(message, 409, [{ field: "addPlayerId", code: "PLAYER_ALREADY_SELECTED", message }]);
const notEligible = (field, message) => new AppError(message, 422, [{ field, code: "NOT_ELIGIBLE", message }]);

/**
 * Ranking order (pure, so it can be tested on its own): higher average (no
 * score last), then more matches in the sport, then higher attendance, then
 * lower player id. Exact values are compared; rounding is for display only.
 */
export function compareRanked(a, b) {
  if (a.average !== b.average) {
    if (a.average === null) return 1;
    if (b.average === null) return -1;
    return b.average - a.average;
  }
  if (a.matches !== b.matches) return b.matches - a.matches;
  if (a.attendance !== b.attendance) return b.attendance - a.attendance;
  return a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0;
}

/** One readiness row -> the values squads rank and filter on. Inactive = not Ready. */
function toEntry(row) {
  const { matchesPlayed, completedSessions, sessionsAttended, isReady } = row.readiness;
  return {
    playerId: row.player.id,
    name: row.player.name,
    isReady: isReady && row.player.isActive,
    average: matchesPlayed ? row.performance.totalScore / matchesPlayed : null,
    matches: matchesPlayed,
    attendance: completedSessions ? sessionsAttended / completedSessions : 0,
  };
}

/** Active players Ready in `sport`, best first. */
async function rankedReady(sport) {
  const rows = await readinessRows({ isActive: true }, sport);
  return rows.map(toEntry).filter((e) => e.isReady).sort(compareRanked);
}

/** Players already in a squad on `date` (other than `exceptId`) -> that squad's sport. */
async function playersTakenOn(date, exceptId = null) {
  const squads = await Squad.find({ date, ...(exceptId && { _id: { $ne: exceptId } }) }).select("sport members.player");
  return new Map(squads.flatMap((s) => s.members.map((m) => [String(m.player), s.sport])));
}

/** Live status of every member: name, Ready in the squad's sport, ranking values. */
async function memberStatus(squad) {
  const ids = squad.members.map((m) => String(m.player));
  const [rows, players] = await Promise.all([
    readinessRows({ _id: { $in: ids } }, squad.sport),
    Player.find({ _id: { $in: ids } }).select("name"),
  ]);
  const live = new Map(rows.map((row) => [row.player.id, toEntry(row)]));
  const names = new Map(players.map((p) => [String(p._id), p.name]));
  return squad.members.map((member) => {
    const id = String(member.player);
    const entry = live.get(id) ?? { isReady: false, average: null, matches: 0, attendance: 0 };
    return { ...entry, playerId: id, name: names.get(id) ?? "Unknown player", stored: member };
  });
}

/** Coach view: every member with `isReady`. Live ranking for drafts, the snapshot once locked. */
async function toCoachView(squad) {
  const status = await memberStatus(squad);
  const locked = squad.status === SQUAD_STATUS.LOCKED;
  const members = locked
    ? status
        .map((s) => ({ playerId: s.playerId, name: s.name, average: s.stored.average, rank: s.stored.rank, isReady: s.isReady }))
        .sort((a, b) => a.rank - b.rank)
    : [...status].sort(compareRanked).map((s, index) => ({
        playerId: s.playerId,
        name: s.name,
        average: s.average === null ? null : round1(s.average),
        rank: index + 1,
        isReady: s.isReady,
      }));
  return { id: String(squad._id), sport: squad.sport, date: squad.date, status: squad.status, isShort: squad.isShort, members };
}

/** Scout view: members who aren't Ready are left out entirely, and ranks are renumbered. */
async function toScoutView(squad) {
  const view = await toCoachView(squad);
  const members = view.members
    .filter((m) => m.isReady)
    .map(({ playerId, name, average }, index) => ({ playerId, name, average, rank: index + 1 }));
  return { ...view, members };
}

/** Why a write matched nothing: gone, locked meanwhile, or edited meanwhile. */
async function changedMeanwhile(id) {
  const current = await Squad.findById(id).select("status");
  if (!current) return notFoundError("Squad");
  return current.status === SQUAD_STATUS.LOCKED ? squadLocked() : conflictError("Squad");
}

async function loadDraft(id) {
  const squad = await findByIdOrThrow(Squad, id, "Squad");
  if (squad.status === SQUAD_STATUS.LOCKED) throw squadLocked();
  return squad;
}

/**
 * Generate a draft: the top 5 Ready players of the sport, skipping anyone
 * already in a squad on that date. If another request picks one of them at the
 * same moment (the database's unique index rejects it), it is worked out again.
 */
export async function generateSquad({ sport, date }, coach) {
  await connectToDatabase();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await Squad.exists({ sport, date })) throw squadExists();
    const [ranked, taken] = await Promise.all([rankedReady(sport), playersTakenOn(date)]);

    const picked = [];
    const skipped = [];
    for (const entry of ranked) {
      if (picked.length === MAX_SQUAD_SIZE) break;
      const otherSport = taken.get(entry.playerId);
      if (otherSport) {
        skipped.push({ playerId: entry.playerId, name: entry.name, reason: `Already in the ${otherSport} squad on ${date}` });
      } else {
        picked.push(entry);
      }
    }

    try {
      const squad = await Squad.create({
        sport,
        date,
        members: picked.map((e) => ({ player: e.playerId })),
        isShort: picked.length < MAX_SQUAD_SIZE,
        createdBy: coach._id,
      });
      return { squad: await toCoachView(squad), skipped };
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      if (error.keyPattern?.sport) throw squadExists();
      // A player was just picked by another squad that date: try again with fresh data.
    }
  }
  throw conflictError("Squad");
}

/** Every squad, newest date first (no members): lets coaches and scouts find one. */
export async function listSquads() {
  await connectToDatabase();
  const squads = await Squad.find().sort({ date: -1, sport: 1 });
  return squads.map((s) => ({ id: String(s._id), sport: s.sport, date: s.date, status: s.status }));
}

/** One squad by sport and date, shaped for the caller's role. */
export async function getSquad({ sport, date }, role) {
  await connectToDatabase();
  const squad = await Squad.findOne({ sport, date });
  if (!squad) throw notFoundError("Squad");
  return role === ROLES.COACH ? toCoachView(squad) : toScoutView(squad);
}

/** Players who can be swapped in: Ready in the sport, not in this squad, not in another squad that date. */
export async function listCandidates(id) {
  const squad = await findByIdOrThrow(Squad, id, "Squad");
  if (squad.status === SQUAD_STATUS.LOCKED) return [];
  const members = new Set(squad.members.map((m) => String(m.player)));
  const [ranked, taken] = await Promise.all([rankedReady(squad.sport), playersTakenOn(squad.date, squad._id)]);
  return ranked
    .filter((e) => !members.has(e.playerId) && !taken.has(e.playerId))
    .map((e) => ({ playerId: e.playerId, name: e.name, average: e.average === null ? null : round1(e.average) }));
}

/**
 * Swap one member for another, or remove a member who is no longer Ready.
 * Saved only while the squad is still the same DRAFT (compare-and-set).
 */
export async function swapMember(id, { removePlayerId, addPlayerId }) {
  const squad = await loadDraft(id);
  const ids = squad.members.map((m) => String(m.player));
  if (!ids.includes(removePlayerId)) {
    throw new AppError("That player is not in this squad", 404, [
      { field: "removePlayerId", code: "NOT_FOUND", message: "That player is not in this squad" },
    ]);
  }

  if (!addPlayerId) {
    const leaving = (await memberStatus(squad)).find((s) => s.playerId === removePlayerId);
    if (leaving.isReady) {
      throw notEligible("removePlayerId", "A Ready player can only be swapped for another player, not removed");
    }
  } else {
    if (ids.includes(addPlayerId)) throw notEligible("addPlayerId", "That player is already in this squad");
    const [row] = await readinessRows({ _id: addPlayerId }, squad.sport);
    if (!row || !toEntry(row).isReady) throw notEligible("addPlayerId", `That player is not Ready in ${squad.sport}`);
    const otherSport = (await playersTakenOn(squad.date, squad._id)).get(addPlayerId);
    if (otherSport) throw alreadySelected(`That player is already in the ${otherSport} squad on ${squad.date}`);
  }

  const members = ids.filter((m) => m !== removePlayerId).map((player) => ({ player }));
  if (addPlayerId) members.push({ player: addPlayerId });

  let updated;
  try {
    updated = await Squad.findOneAndUpdate(
      { _id: squad._id, status: SQUAD_STATUS.DRAFT, __v: squad.__v },
      { $set: { members, isShort: members.length < MAX_SQUAD_SIZE }, $inc: { __v: 1 } },
      { new: true, runValidators: true }
    );
  } catch (error) {
    if (isDuplicateKey(error)) throw alreadySelected(`That player is already in another squad on ${squad.date}`);
    throw error;
  }
  if (!updated) throw await changedMeanwhile(squad._id);
  return toCoachView(updated);
}

/** Lock: every member must still be Ready. Freezes members, averages, ranks and the SHORT flag. */
export async function lockSquad(id) {
  const squad = await loadDraft(id);
  if (squad.members.length === 0) {
    throw new AppError("Add at least one player before locking", 422, [
      { code: "SQUAD_EMPTY", message: "Add at least one player before locking" },
    ]);
  }

  const status = await memberStatus(squad);
  const notReady = status.filter((s) => !s.isReady);
  if (notReady.length) {
    throw new AppError(
      "Swap out players who are no longer Ready before locking",
      409,
      notReady.map((s) => ({ code: "SQUAD_NOT_READY", playerId: s.playerId, message: `${s.name} is no longer Ready` }))
    );
  }

  const members = [...status].sort(compareRanked).map((s, index) => ({
    player: s.playerId,
    average: s.average === null ? null : round1(s.average),
    rank: index + 1,
  }));
  const updated = await Squad.findOneAndUpdate(
    { _id: squad._id, status: SQUAD_STATUS.DRAFT, __v: squad.__v },
    {
      $set: { status: SQUAD_STATUS.LOCKED, lockedAt: new Date(), members, isShort: members.length < MAX_SQUAD_SIZE },
      $inc: { __v: 1 },
    },
    { new: true, runValidators: true }
  );
  if (!updated) throw await changedMeanwhile(squad._id);
  return toCoachView(updated);
}

/**
 * The signed-in player's squads: every squad in their sports (or that includes
 * them), with only their own in/out status and average. Identity comes from
 * the session user, never from the request.
 */
export async function getOwnSquads(user) {
  await connectToDatabase();
  const player = user.player ? await Player.findById(user.player) : null;
  if (!player) {
    throw new AppError("No player profile is linked to this account", 404, [
      { code: "NO_PLAYER_PROFILE", message: "No player profile is linked to this account" },
    ]);
  }

  const [squads, rows] = await Promise.all([
    Squad.find({ $or: [{ sport: { $in: player.sports } }, { "members.player": player._id }] }).sort({ date: -1, sport: 1 }),
    readinessRows({ _id: player._id }),
  ]);
  const liveAverage = new Map(rows.map((row) => [row.sport, toEntry(row).average]));
  const id = String(player._id);

  return squads.map((squad) => {
    const mine = squad.members.find((m) => String(m.player) === id);
    const value = mine && squad.status === SQUAD_STATUS.LOCKED ? mine.average : liveAverage.get(squad.sport);
    return {
      id: String(squad._id),
      sport: squad.sport,
      date: squad.date,
      status: squad.status,
      selected: Boolean(mine),
      average: value == null ? null : round1(value),
    };
  });
}

import { Match, Player, Session } from "@/backend/models";
import { ATTENDANCE_STATUS, READINESS_RULES, SESSION_STATUS } from "@/backend/utils/constants";
import { formatDateOnly } from "@/backend/utils/date";
import { findByIdOrThrow, notFoundError } from "@/backend/utils/recordLookup";
import { AppError } from "@/backend/utils/errors";
import { connectToDatabase } from "@/lib/mongodb";

/**
 * Readiness and performance (docs/API_CONTRACTS.md §2.22-2.26), always
 * computed from real records:
 *   READY = attendance >= 75% of CLOSED sessions AND matches played >= 2
 */

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Pure readiness rule. The threshold uses integer arithmetic, so exactly 75%
 * qualifies and floating-point rounding can never flip the result.
 */
export function computeReadiness({ completedSessions = 0, sessionsAttended = 0, matchesPlayed = 0 }) {
  const { MIN_ATTENDANCE_PERCENT, MIN_MATCHES_PLAYED } = READINESS_RULES;
  const meetsAttendance = completedSessions > 0 && sessionsAttended * 100 >= MIN_ATTENDANCE_PERCENT * completedSessions;

  return {
    isReady: meetsAttendance && matchesPlayed >= MIN_MATCHES_PLAYED,
    attendancePercent: completedSessions ? round1((sessionsAttended / completedSessions) * 100) : 0,
    sessionsAttended,
    completedSessions,
    matchesPlayed,
    requirements: { minAttendancePercent: MIN_ATTENDANCE_PERCENT, minMatchesPlayed: MIN_MATCHES_PLAYED },
  };
}

export function computePerformance({ matchesPlayed = 0, totalScore = 0, bestScore = null }) {
  return {
    totalScore,
    averageScore: matchesPlayed ? round1(totalScore / matchesPlayed) : null,
    bestScore: matchesPlayed ? bestScore : null,
  };
}

/**
 * Attendance and match stats per player AND sport, from two aggregations.
 * @param {mongoose.Types.ObjectId[]} playerIds limit to these players
 * @returns {Promise<Map<string, { completedSessions, sessionsAttended, matchesPlayed, totalScore, bestScore }>>}
 *   keyed by statsKey(playerId, sport)
 */
async function aggregateStats(playerIds) {
  const onlyPlayers = (path) => [{ $match: { [path]: { $in: playerIds } } }];

  const [attendance, matches] = await Promise.all([
    Session.aggregate([
      { $match: { status: SESSION_STATUS.CLOSED } },
      { $unwind: "$attendance" },
      ...onlyPlayers("attendance.player"),
      {
        $group: {
          _id: { player: "$attendance.player", sport: "$sport" },
          completedSessions: { $sum: 1 },
          sessionsAttended: { $sum: { $cond: [{ $eq: ["$attendance.status", ATTENDANCE_STATUS.PRESENT] }, 1, 0] } },
        },
      },
    ]),
    Match.aggregate([
      { $unwind: "$participants" },
      ...onlyPlayers("participants.player"),
      {
        $group: {
          _id: { player: "$participants.player", sport: "$sport" },
          matchesPlayed: { $sum: 1 },
          totalScore: { $sum: "$participants.score" },
          bestScore: { $max: "$participants.score" },
        },
      },
    ]),
  ]);

  const stats = new Map();
  const entry = ({ player, sport }) => {
    const key = statsKey(player, sport);
    if (!stats.has(key)) stats.set(key, { ...EMPTY_STATS });
    return stats.get(key);
  };
  for (const row of attendance) Object.assign(entry(row._id), { completedSessions: row.completedSessions, sessionsAttended: row.sessionsAttended });
  for (const row of matches) Object.assign(entry(row._id), { matchesPlayed: row.matchesPlayed, totalScore: row.totalScore, bestScore: row.bestScore });
  return stats;
}

const statsKey = (playerId, sport) => `${playerId}|${sport}`;

const EMPTY_STATS = Object.freeze({ completedSessions: 0, sessionsAttended: 0, matchesPlayed: 0, totalScore: 0, bestScore: null });

const toProfile = (player, sports = player.sports) => ({
  id: String(player._id),
  name: player.name,
  age: player.age,
  sports: [...sports],
  isActive: player.isActive,
});

/** Readiness and performance of one player in one sport. */
function toSportEntry(player, sport, stats) {
  const values = stats.get(statsKey(player._id, sport)) ?? EMPTY_STATS;
  return { sport, readiness: computeReadiness(values), performance: computePerformance(values) };
}

/**
 * One row per player and sport for players matching `query`, sorted by name
 * then sport. Pass `sport` to get only that sport's rows. This is the single
 * place readiness is worked out for lists (dashboards, scouts, squads).
 */
export async function readinessRows(query, sport = null) {
  await connectToDatabase();
  const players = await Player.find(sport ? { ...query, sports: sport } : query).sort({ name: 1, _id: 1 });
  const stats = await aggregateStats(players.map((p) => p._id));
  return players.flatMap((player) =>
    [...player.sports]
      .filter((s) => !sport || s === sport)
      .sort()
      .map((s) => ({ player: toProfile(player), ...toSportEntry(player, s, stats) }))
  );
}

/** Coach dashboard (§2.22). `summary` counts every player-sport row, before filters. */
export async function getCoachDashboard({ sport, readiness }) {
  const all = await readinessRows({});
  const players = all.filter(
    (row) =>
      (!sport || row.sport === sport) && (readiness === "all" || row.readiness.isReady === (readiness === "ready"))
  );
  const ready = all.filter((row) => row.readiness.isReady).length;
  return { summary: { players: all.length, ready, notReady: all.length - ready }, players };
}

/**
 * Scout list (§2.25): active players, only in the sports where they are Ready.
 * Their other sports are not sent at all.
 */
export async function listReadyPlayers({ sport }) {
  const ready = (await readinessRows({ isActive: true })).filter((row) => row.readiness.isReady);
  const readySports = new Map();
  for (const row of ready) readySports.set(row.player.id, [...(readySports.get(row.player.id) ?? []), row.sport]);
  return ready
    .filter((row) => !sport || row.sport === sport)
    .map((row) => ({ ...row, player: { ...row.player, sports: readySports.get(row.player.id) } }));
}

/**
 * Full performance detail for one player (§ "Player performance detail"): one
 * block per sport the player currently plays.
 */
async function buildPerformanceDetail(player) {
  const [stats, sessions, matches] = await Promise.all([
    aggregateStats([player._id]),
    Session.find({ status: SESSION_STATUS.CLOSED, "attendance.player": player._id }).sort({ date: -1, closedAt: -1 }),
    Match.find({ "participants.player": player._id }).sort({ date: -1, createdAt: -1 }),
  ]);

  const id = String(player._id);
  const sports = player.sports.map((sport) => ({
    ...toSportEntry(player, sport, stats),
    attendance: sessions
      .filter((s) => s.sport === sport)
      .map((s) => ({
        sessionId: String(s._id),
        date: formatDateOnly(s.date),
        sport: s.sport,
        status: s.attendance.find((r) => String(r.player) === id).status,
      })),
    matches: matches
      .filter((m) => m.sport === sport)
      .map((m) => ({
        matchId: String(m._id),
        date: formatDateOnly(m.date),
        sport: m.sport,
        opponent: m.opponent,
        score: m.participants.find((p) => String(p.player) === id).score,
      })),
  }));
  return { profile: toProfile(player), sports };
}

const findPlayerOrThrow = (id) => findByIdOrThrow(Player, id, "Player");

/** Coach view of any player (§2.23). */
export async function getPlayerPerformance(id) {
  return buildPerformanceDetail(await findPlayerOrThrow(id));
}

/** Signed-in player's own dashboard (§2.24). Identity comes only from the session user. */
export async function getOwnDashboard(user) {
  await connectToDatabase();
  const player = user.player ? await Player.findById(user.player) : null;
  if (!player) {
    throw new AppError("No player profile is linked to this account", 404, [
      { code: "NO_PLAYER_PROFILE", message: "No player profile is linked to this account" },
    ]);
  }
  return buildPerformanceDetail(player);
}

/**
 * Scout view of one player (§2.26): only the Ready sports. Inactive, or Ready
 * in none, is reported exactly like an unknown id, so scouts can't learn they exist.
 */
export async function getReadyPlayerForScout(id) {
  const player = await findPlayerOrThrow(id);
  if (!player.isActive) throw notFoundError("Player");
  const { sports } = await buildPerformanceDetail(player);
  const ready = sports.filter((entry) => entry.readiness.isReady);
  if (ready.length === 0) throw notFoundError("Player");
  return { profile: toProfile(player, ready.map((entry) => entry.sport)), sports: ready };
}

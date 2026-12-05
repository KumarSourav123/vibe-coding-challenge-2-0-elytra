import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as coachDashboardRoute } from "@/app/api/coach/dashboard/route";
import { GET as playerDashboardRoute } from "@/app/api/player/dashboard/route";
import { GET as scoutPlayerRoute } from "@/app/api/scout/players/[id]/route";
import { GET as scoutListRoute } from "@/app/api/scout/players/route";
import { Match, Player, Session } from "@/backend/models";
import { ROLES } from "@/backend/utils/constants";
import { parseDateOnly } from "@/backend/utils/date";
import { migratePlayerSports } from "@/lib/migrations";
import mongoose from "mongoose";
import { createUser, loginAs, startTestDatabase, stopTestDatabase } from "../helpers/db";
import { makeRequest } from "../helpers/requests";

const PASSWORD = "multi-pass-123";

/*
 * Dev plays Cricket and Football.
 *   Cricket : 2/2 sessions, 2 matches (80, 0)  -> READY, average 40
 *   Football: 1/2 sessions, 1 match (100)      -> not ready
 */
describe("players with more than one sport", () => {
  let mongo;
  let dev;
  const cookie = {};

  const get = async (route, path, who, params) => route(makeRequest(path, { cookie: who }), params);
  const json = async (res) => (await res.json()).data;

  beforeAll(async () => {
    mongo = await startTestDatabase("sports-academy-multisport-test");
    dev = await Player.create({ name: "Dev Dual", age: 16, sports: ["cricket", "football"] });

    const day = (n) => parseDateOnly(`2026-11-0${n}`);
    const session = (n, sport, status) =>
      Session.create({ date: day(n), sport, status: "CLOSED", closedAt: new Date(), attendance: [{ player: dev._id, status }] });
    await session(1, "Cricket", "PRESENT");
    await session(2, "Cricket", "PRESENT");
    await session(3, "Football", "PRESENT");
    await session(4, "Football", "ABSENT");

    const match = (n, sport, score) =>
      Match.create({ date: day(n), sport, opponent: "XI", participants: [{ player: dev._id, score }] });
    await match(1, "Cricket", 80);
    await match(2, "Cricket", 0);
    await match(3, "Football", 100);

    for (const [key, fields] of [
      ["coach", { role: ROLES.COACH }],
      ["scout", { role: ROLES.SCOUT }],
      ["dev", { role: ROLES.PLAYER, player: dev._id }],
    ]) {
      const email = `${key}@multi.test`;
      await createUser({ name: key, email, password: PASSWORD, ...fields });
      cookie[key] = (await loginAs(email, PASSWORD)).cookie;
    }
  });

  afterAll(() => stopTestDatabase(mongo));

  it("works out readiness and average separately for each sport", async () => {
    const data = await json(await get(coachDashboardRoute, "/api/coach/dashboard", cookie.coach));
    expect(data.summary).toEqual({ players: 2, ready: 1, notReady: 1 });
    const bySport = Object.fromEntries(data.players.map((row) => [row.sport, row]));
    expect(bySport.Cricket.readiness).toMatchObject({ isReady: true, completedSessions: 2, matchesPlayed: 2 });
    expect(bySport.Cricket.performance.averageScore).toBe(40); // 0 is a real score
    expect(bySport.Football.readiness).toMatchObject({ isReady: false, attendancePercent: 50, matchesPlayed: 1 });

    const own = await json(await get(playerDashboardRoute, "/api/player/dashboard", cookie.dev));
    expect(own.sports.map((s) => [s.sport, s.readiness.isReady, s.matches.length])).toEqual([
      ["Cricket", true, 2],
      ["Football", false, 1],
    ]);
  });

  it("never sends a scout anything about a sport the player isn't Ready in", async () => {
    const list = await json(await get(scoutListRoute, "/api/scout/players", cookie.scout));
    const detail = await json(
      await get(scoutPlayerRoute, "/", cookie.scout, { params: Promise.resolve({ id: String(dev._id) }) })
    );
    expect(list.players.map((r) => r.sport)).toEqual(["Cricket"]);
    expect(detail.sports.map((s) => s.sport)).toEqual(["Cricket"]);
    expect(JSON.stringify([list, detail])).not.toContain("Football");

    const football = await json(await get(scoutListRoute, "/api/scout/players?sport=football", cookie.scout));
    expect(football.players).toEqual([]);
  });

  it("upgrades players saved with a single sport, once, without losing data", async () => {
    const players = mongoose.connection.db.collection("players");
    const { insertedId } = await players.insertOne({ name: "Old Shape", age: 18, sport: "Hockey", isActive: true });

    expect((await migratePlayerSports(mongoose.connection)).modifiedCount).toBe(1);
    expect((await migratePlayerSports(mongoose.connection)).modifiedCount).toBe(0);
    expect(await players.findOne({ _id: insertedId })).toMatchObject({ sports: ["Hockey"], sport: "Hockey" });
    expect((await Player.find({ sports: "Hockey" })).map((p) => p.name)).toEqual(["Old Shape"]);
    expect((await Player.findById(dev._id)).sports).toEqual(["Cricket", "Football"]); // untouched
  });
});

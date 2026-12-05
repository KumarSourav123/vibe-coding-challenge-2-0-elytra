import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as playerSquadsRoute } from "@/app/api/player/squads/route";
import { GET as candidatesRoute } from "@/app/api/squads/[id]/candidates/route";
import { POST as lockRoute } from "@/app/api/squads/[id]/lock/route";
import { PATCH as membersRoute } from "@/app/api/squads/[id]/members/route";
import { GET as squadsGetRoute, POST as squadsPostRoute } from "@/app/api/squads/route";
import { Match, Player, Session, Squad } from "@/backend/models";
import { compareRanked } from "@/backend/services/squadService";
import { ROLES } from "@/backend/utils/constants";
import { parseDateOnly } from "@/backend/utils/date";
import { createUser, loginAs, startTestDatabase, stopTestDatabase } from "../helpers/db";
import { makeRequest } from "../helpers/requests";

const PASSWORD = "squad-pass-123";
const SETUP_DAY = parseDateOnly("2026-10-01");
const ctx = (id) => ({ params: Promise.resolve({ id }) });

describe("compareRanked (pure ranking order)", () => {
  const e = (playerId, average, matches = 2, attendance = 1) => ({ playerId, average, matches, attendance });
  const order = (...entries) => entries.sort(compareRanked).map((x) => x.playerId);

  it("ranks by average, and puts no score last (0 is a real score)", () => {
    expect(order(e("a", null), e("b", 0), e("c", 40))).toEqual(["c", "b", "a"]);
  });
  it("breaks ties by matches, then attendance, then lower player id", () => {
    expect(order(e("b", 50, 2), e("a", 50, 3))).toEqual(["a", "b"]);
    expect(order(e("a", 50, 2, 0.8), e("b", 50, 2, 0.9))).toEqual(["b", "a"]);
    expect(order(e("6650b", 50), e("6650a", 50))).toEqual(["6650a", "6650b"]);
    // Same input, same result, every time.
    expect(order(e("6650b", 50), e("6650a", 50))).toEqual(order(e("6650a", 50), e("6650b", 50)));
  });
});

describe("trial squads API", () => {
  let mongo;
  const cookie = {};
  const p = {};

  // ---- requests ----
  const send = async (route, method, path, who, body, params) => {
    const res = await route(makeRequest(path, { method, cookie: who, body }), params);
    return { status: res.status, body: await res.json() };
  };
  const generate = (sport, date, who = cookie.coach) => send(squadsPostRoute, "POST", "/api/squads", who, { sport, date });
  const view = (sport, date, who = cookie.coach) =>
    send(squadsGetRoute, "GET", `/api/squads?sport=${encodeURIComponent(sport)}&date=${date}`, who);
  const swap = (id, body, who = cookie.coach) => send(membersRoute, "PATCH", "/", who, body, ctx(id));
  const lock = (id, who = cookie.coach) => send(lockRoute, "POST", "/", who, undefined, ctx(id));
  const candidates = (id, who = cookie.coach) => send(candidatesRoute, "GET", "/", who, undefined, ctx(id));
  const names = (squad) => squad.members.map((m) => m.name);

  // ---- records ----
  let sessionDay = 0;
  /** A closed session in `sport` with this player PRESENT or ABSENT. */
  const attend = (player, sport, status = "PRESENT") =>
    Session.create({
      date: parseDateOnly(`2026-09-${String((sessionDay++ % 28) + 1).padStart(2, "0")}`),
      sport,
      status: "CLOSED",
      closedAt: new Date(),
      attendance: [{ player: player._id, status }],
    });
  /** A player with one attended session and one match per score in each sport. */
  async function makePlayer(key, sportScores) {
    p[key] = await Player.create({ name: key, age: 17, sports: Object.keys(sportScores) });
    for (const [sport, scores] of Object.entries(sportScores)) {
      await attend(p[key], sport);
      for (const score of scores) {
        await Match.create({ date: SETUP_DAY, sport, opponent: "XI", participants: [{ player: p[key]._id, score }] });
      }
    }
    return p[key];
  }
  const id = (key) => String(p[key]._id);

  beforeAll(async () => {
    mongo = await startTestDatabase("sports-academy-squads-test");

    // Cricket: six Ready players averaging 90..40, plus a 95 with only one match (not Ready).
    for (const [key, avg] of [["Cr90", 90], ["Cr80", 80], ["Cr70", 70], ["Cr60", 60], ["Cr50", 50], ["Cr40", 40]]) {
      await makePlayer(key, { Cricket: [avg, avg] });
    }
    await makePlayer("Cr95one", { Cricket: [95] });
    // Hockey: only four Ready players.
    for (const [key, avg] of [["Ho1", 40], ["Ho2", 30], ["Ho3", 20], ["Ho4", 0]]) await makePlayer(key, { Hockey: [avg, avg] });
    // Badminton: a tie for fifth place at 50; Bd50a has more matches.
    for (const [key, avg] of [["Bd90", 90], ["Bd80", 80], ["Bd70", 70], ["Bd60", 60]]) await makePlayer(key, { Badminton: [avg, avg] });
    await makePlayer("Bd50a", { Badminton: [50, 50, 50] });
    await makePlayer("Bd50b", { Badminton: [50, 50] });
    // Football and Tennis share a two-sport player.
    await makePlayer("Dev", { Football: [100, 100], Tennis: [100, 100] });
    await makePlayer("Fo1", { Football: [10, 10] });
    await makePlayer("Te1", { Tennis: [10, 10] });

    const accounts = [
      ["coach", { role: ROLES.COACH }],
      ["scout", { role: ROLES.SCOUT }],
      ["ho1", { role: ROLES.PLAYER, player: p.Ho1._id }],
      ["cr40", { role: ROLES.PLAYER, player: p.Cr40._id }],
    ];
    for (const [key, fields] of accounts) {
      const email = `${key}@squad.test`;
      await createUser({ name: key, email, password: PASSWORD, ...fields });
      cookie[key] = (await loginAs(email, PASSWORD)).cookie;
    }
  });

  afterAll(() => stopTestDatabase(mongo));

  describe("generation", () => {
    let cricket;

    it("test 1: six Ready players averaging 90..40 -> the top five are in, 40 is out", async () => {
      const res = await generate("cricket", "2026-12-10");
      expect(res.status).toBe(201);
      cricket = res.body.data.squad;
      expect(cricket).toMatchObject({ sport: "Cricket", date: "2026-12-10", status: "DRAFT", isShort: false });
      expect(cricket.members.map((m) => [m.name, m.average, m.rank])).toEqual([
        ["Cr90", 90, 1],
        ["Cr80", 80, 2],
        ["Cr70", 70, 3],
        ["Cr60", 60, 4],
        ["Cr50", 50, 5],
      ]);
      expect(res.body.data.skipped).toEqual([]);
    });

    it("test 2: a 95 average with only one match is not considered", async () => {
      expect(names(cricket)).not.toContain("Cr95one");
      const list = (await candidates(cricket.id)).body.data.candidates.map((c) => c.name);
      expect(list).toEqual(["Cr40"]);
    });

    it("test 3: four Ready players -> all four are in and the squad is SHORT", async () => {
      const res = await generate("Hockey", "2026-12-10");
      expect(res.status).toBe(201);
      expect(res.body.data.squad.isShort).toBe(true);
      expect(names(res.body.data.squad)).toEqual(["Ho1", "Ho2", "Ho3", "Ho4"]);
      expect(res.body.data.squad.members.at(-1).average).toBe(0); // 0 is a real score, not "no score"
    });

    it("tie for fifth: more matches wins", async () => {
      const squad = (await generate("Badminton", "2026-12-10")).body.data.squad;
      expect(names(squad)).toEqual(["Bd90", "Bd80", "Bd70", "Bd60", "Bd50a"]);
    });

    it("an empty SHORT draft when nobody is Ready", async () => {
      const squad = (await generate("Archery", "2026-12-10")).body.data.squad;
      expect(squad).toMatchObject({ isShort: true, members: [] });
      expect((await lock(squad.id)).body.errors[0].code).toBe("SQUAD_EMPTY");
    });

    it("refuses a second squad for the same sport and date, and validates input", async () => {
      const again = await generate("CRICKET", "2026-12-10");
      expect(again.status).toBe(409);
      expect(again.body.errors[0].code).toBe("SQUAD_EXISTS");
      const bad = await generate("", "2026-02-30");
      expect(bad.status).toBe(400);
      expect(bad.body.errors.map((e) => e.field).sort()).toEqual(["date", "sport"]);
    });
  });

  describe("one squad per player per date (test 4)", () => {
    it("generation skips a player already picked that date and says why", async () => {
      const football = (await generate("Football", "2026-12-11")).body.data.squad;
      expect(names(football)).toContain("Dev");

      const tennis = await generate("Tennis", "2026-12-11");
      expect(names(tennis.body.data.squad)).toEqual(["Te1"]);
      expect(tennis.body.data.skipped).toEqual([
        { playerId: id("Dev"), name: "Dev", reason: "Already in the Football squad on 2026-12-11" },
      ]);
      expect((await candidates(tennis.body.data.squad.id)).body.data.candidates).toEqual([]);

      // Adding them by hand is refused.
      const res = await swap(tennis.body.data.squad.id, { removePlayerId: id("Te1"), addPlayerId: id("Dev") });
      expect(res.status).toBe(409);
      expect(res.body.errors[0].code).toBe("PLAYER_ALREADY_SELECTED");
    });

    it("another date is fine", async () => {
      expect(names((await generate("Tennis", "2026-12-12")).body.data.squad)).toEqual(["Dev", "Te1"]);
    });
  });

  describe("swapping and locking", () => {
    let squad;
    beforeAll(async () => {
      squad = (await view("Cricket", "2026-12-10")).body.data.squad;
    });

    it("validates the swap", async () => {
      expect((await swap(squad.id, { removePlayerId: "bad" })).status).toBe(400);
      expect((await swap(squad.id, { removePlayerId: id("Cr40"), addPlayerId: id("Cr90") })).status).toBe(404);
      const notReady = await swap(squad.id, { removePlayerId: id("Cr50"), addPlayerId: id("Cr95one") });
      expect(notReady.status).toBe(422);
      expect(notReady.body.errors[0].code).toBe("NOT_ELIGIBLE");
      expect((await swap(squad.id, { removePlayerId: id("Cr50"), addPlayerId: id("Cr90") })).status).toBe(422);
      const removeReady = await swap(squad.id, { removePlayerId: id("Cr90") });
      expect(removeReady.status).toBe(422);
      expect((await swap("665000000000000000000999", { removePlayerId: id("Cr90") })).status).toBe(404);
    });

    it("a draft member who stops being Ready blocks locking until swapped out", async () => {
      await attend(p.Cr60, "Cricket", "ABSENT"); // 1 of 2 = 50%
      const coachView = (await view("Cricket", "2026-12-10")).body.data.squad;
      expect(coachView.members.find((m) => m.name === "Cr60").isReady).toBe(false);

      const refused = await lock(squad.id);
      expect(refused.status).toBe(409);
      expect(refused.body.errors).toEqual([expect.objectContaining({ code: "SQUAD_NOT_READY", playerId: id("Cr60") })]);

      const swapped = await swap(squad.id, { removePlayerId: id("Cr60"), addPlayerId: id("Cr40") });
      expect(swapped.status).toBe(200);
      expect(names(swapped.body.data.squad)).toEqual(["Cr90", "Cr80", "Cr70", "Cr50", "Cr40"]);
    });

    it("a member who is no longer Ready may be removed without a replacement (squad becomes SHORT)", async () => {
      await attend(p.Ho4, "Hockey", "ABSENT");
      const hockey = (await view("Hockey", "2026-12-10")).body.data.squad;
      const res = await swap(hockey.id, { removePlayerId: id("Ho4") });
      expect(res.status).toBe(200);
      expect(res.body.data.squad).toMatchObject({ isShort: true });
      expect(names(res.body.data.squad)).toEqual(["Ho1", "Ho2", "Ho3"]);
    });

    it("locks, freezing members, averages and the SHORT flag", async () => {
      const res = await lock(squad.id);
      expect(res.status).toBe(200);
      expect(res.body.data.squad).toMatchObject({ status: "LOCKED", isShort: false });
      expect(res.body.data.squad.members.map((m) => [m.name, m.average, m.rank])).toEqual([
        ["Cr90", 90, 1],
        ["Cr80", 80, 2],
        ["Cr70", 70, 3],
        ["Cr50", 50, 4],
        ["Cr40", 40, 5],
      ]);
    });

    it("test 5: a locked squad can't be changed, regenerated or locked again; data is unchanged", async () => {
      const before = await Squad.findById(squad.id).lean();
      const changed = await swap(squad.id, { removePlayerId: id("Cr40"), addPlayerId: id("Cr60") });
      expect(changed.status).toBe(409);
      expect(changed.body.errors[0].code).toBe("SQUAD_LOCKED");
      expect((await lock(squad.id)).body.errors[0].code).toBe("SQUAD_LOCKED");
      expect((await generate("Cricket", "2026-12-10")).body.errors[0].code).toBe("SQUAD_EXISTS");
      expect(await Squad.findById(squad.id).lean()).toEqual(before);
      expect((await candidates(squad.id)).body.data.candidates).toEqual([]);
    });

    it("the averages stay frozen after more matches are played", async () => {
      await Match.create({ date: SETUP_DAY, sport: "Cricket", opponent: "Late", participants: [{ player: p.Cr90._id, score: 0 }] });
      const locked = (await view("Cricket", "2026-12-10")).body.data.squad;
      expect(locked.members[0]).toMatchObject({ name: "Cr90", average: 90, rank: 1 });
    });
  });

  describe("a locked member who stops being Ready", () => {
    let hockey;
    beforeAll(async () => {
      hockey = (await view("Hockey", "2026-12-10")).body.data.squad;
      expect((await lock(hockey.id)).status).toBe(200);
      await attend(p.Ho1, "Hockey", "ABSENT"); // 1 of 2 = 50%
    });

    it("the stored squad doesn't change; the coach sees them flagged", async () => {
      const coachView = (await view("Hockey", "2026-12-10")).body.data.squad;
      expect(coachView.members.map((m) => [m.name, m.rank, m.isReady])).toEqual([
        ["Ho1", 1, false],
        ["Ho2", 2, true],
        ["Ho3", 3, true],
      ]);
    });

    it("the scout gets no name, id or average for them, and no replacement", async () => {
      const res = await view("Hockey", "2026-12-10", cookie.scout);
      expect(res.body.data.squad.members).toEqual([
        { playerId: id("Ho2"), name: "Ho2", average: 30, rank: 1 },
        { playerId: id("Ho3"), name: "Ho3", average: 20, rank: 2 },
      ]);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain(id("Ho1"));
      expect(text).not.toContain('"Ho1"');
      expect(text).not.toContain("isReady");
    });

    it("the player still sees their own status", async () => {
      const own = (await send(playerSquadsRoute, "GET", "/api/player/squads", cookie.ho1)).body.data.squads;
      expect(own).toEqual([
        { id: hockey.id, sport: "Hockey", date: "2026-12-10", status: "LOCKED", selected: true, average: 40 },
      ]);
    });
  });

  describe("visibility and data leaks", () => {
    it("scouts never get a non-Ready player, even in a draft", async () => {
      const draft = (await generate("Rugby", "2026-12-20")).body.data.squad; // nobody plays Rugby
      expect(draft.members).toEqual([]);
      const res = await view("Badminton", "2026-12-10", cookie.scout);
      expect(res.body.data.squad.status).toBe("DRAFT");
      expect(names(res.body.data.squad)).toEqual(["Bd90", "Bd80", "Bd70", "Bd60", "Bd50a"]);
      expect(JSON.stringify(res.body)).not.toMatch(/Bd50b|isReady|email/);
    });

    it("a player sees only their own in/out status and average, drafts labelled DRAFT", async () => {
      const res = await send(playerSquadsRoute, "GET", "/api/player/squads?playerId=" + id("Cr90"), cookie.cr40);
      expect(res.body.data.squads).toEqual([
        expect.objectContaining({ sport: "Cricket", date: "2026-12-10", status: "LOCKED", selected: true, average: 40 }),
      ]);
      expect(JSON.stringify(res.body)).not.toMatch(/Cr90|Cr80|Cr50|members|playerId/);
    });

    it("coach and scout can list squads to find one", async () => {
      const list = (await send(squadsGetRoute, "GET", "/api/squads", cookie.scout)).body.data.squads;
      expect(list[0]).toMatchObject({ sport: "Rugby", date: "2026-12-20", status: "DRAFT" });
      expect(JSON.stringify(list)).not.toContain("members");
      expect((await view("Cricket", "2030-01-01")).status).toBe(404);
      expect((await send(squadsGetRoute, "GET", "/api/squads?sport=Cricket", cookie.coach)).status).toBe(400);
    });

    it("every role is checked on the server", async () => {
      const squadId = (await view("Cricket", "2026-12-10")).body.data.squad.id;
      expect((await generate("Cricket", "2026-12-30", cookie.scout)).status).toBe(403);
      expect((await generate("Cricket", "2026-12-30", cookie.ho1)).status).toBe(403);
      expect((await generate("Cricket", "2026-12-30", null)).status).toBe(401);
      expect((await view("Cricket", "2026-12-10", cookie.ho1)).status).toBe(403);
      expect((await candidates(squadId, cookie.scout)).status).toBe(403);
      expect((await swap(squadId, { removePlayerId: id("Cr40") }, cookie.scout)).status).toBe(403);
      expect((await lock(squadId, cookie.scout)).status).toBe(403);
      expect((await send(playerSquadsRoute, "GET", "/", cookie.coach)).status).toBe(403);
      expect((await send(playerSquadsRoute, "GET", "/", null)).status).toBe(401);
    });
  });

  describe("simultaneous requests", () => {
    beforeAll(async () => {
      await makePlayer("Duo", { Golf: [70, 70], Polo: [70, 70] });
      await makePlayer("Go1", { Golf: [10, 10] });
      await makePlayer("Po1", { Polo: [10, 10] });
    });

    it("two requests for the same sport and date: one wins, one gets 409", async () => {
      const results = await Promise.all([generate("Golf", "2027-01-01"), generate("Golf", "2027-01-01")]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await Squad.countDocuments({ sport: "Golf", date: "2027-01-01" })).toBe(1);
    });

    it("two sports at once for a player Ready in both: they land in only one squad", async () => {
      const [golf, polo] = await Promise.all([generate("Golf", "2027-01-02"), generate("Polo", "2027-01-02")]);
      expect([golf.status, polo.status]).toEqual([201, 201]);
      const withDuo = [golf, polo].filter((r) => names(r.body.data.squad).includes("Duo"));
      expect(withDuo).toHaveLength(1);
      expect(await Squad.countDocuments({ date: "2027-01-02", "members.player": p.Duo._id })).toBe(1);
    });

    it("two swaps adding the same player on one date: one succeeds, one is refused", async () => {
      const golf = await Squad.create({ sport: "Golf", date: "2027-01-03", members: [{ player: p.Go1._id }] });
      const polo = await Squad.create({ sport: "Polo", date: "2027-01-03", members: [{ player: p.Po1._id }] });
      const results = await Promise.all([
        swap(String(golf._id), { removePlayerId: id("Go1"), addPlayerId: id("Duo") }),
        swap(String(polo._id), { removePlayerId: id("Po1"), addPlayerId: id("Duo") }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(results.find((r) => r.status === 409).body.errors[0].code).toBe("PLAYER_ALREADY_SELECTED");
      expect(await Squad.countDocuments({ date: "2027-01-03", "members.player": p.Duo._id })).toBe(1);
    });

    it("a swap and a lock at the same time: never both", async () => {
      const golf = (await view("Golf", "2027-01-01")).body.data.squad;
      const member = golf.members[0].playerId;
      await makePlayer("Go2", { Golf: [5, 5] });
      const [swapped, locked] = await Promise.all([
        swap(golf.id, { removePlayerId: member, addPlayerId: id("Go2") }),
        lock(golf.id),
      ]);
      // Whichever lands first wins; the other is refused instead of overwriting it.
      expect([swapped.status, locked.status].filter((s) => s === 200).length).toBeGreaterThanOrEqual(1);
      const stored = await Squad.findById(golf.id);
      const final = stored.members.map((m) => String(m.player));
      if (locked.status === 200) {
        expect(stored.status).toBe("LOCKED");
        expect(final).toEqual(locked.body.data.squad.members.map((m) => m.playerId));
        if (swapped.status !== 200) expect(swapped.body.errors[0].code).toMatch(/SQUAD_LOCKED|CONFLICT/);
      } else {
        expect(locked.status).toBe(409);
        expect(stored.status).toBe("DRAFT");
        expect(final).toContain(id("Go2"));
      }
    });
  });
});

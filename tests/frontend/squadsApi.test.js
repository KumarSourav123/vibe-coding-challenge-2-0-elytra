import { afterEach, describe, expect, it, vi } from "vitest";
import { generateSquad, getSquad, lockSquad, swapMember } from "@/frontend/features/squads/api/squadsApi";
import { formatAverage } from "@/frontend/features/squads/utils/squadText";

const reply = () => vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: {} }), { status: 200 }));

describe("squadsApi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calls the contract paths and methods", async () => {
    const fetch = reply();
    vi.stubGlobal("fetch", fetch);
    const call = () => {
      const [url, options] = fetch.mock.lastCall;
      return [url, options.method, options.body && JSON.parse(options.body)];
    };

    await getSquad({ sport: "Table Tennis", date: "2026-12-10" });
    expect(call()).toEqual(["/api/squads?sport=Table+Tennis&date=2026-12-10", "GET", undefined]);

    fetch.mockImplementation(reply());
    await generateSquad({ sport: "Cricket", date: "2026-12-10" });
    expect(call()).toEqual(["/api/squads", "POST", { sport: "Cricket", date: "2026-12-10" }]);

    fetch.mockImplementation(reply());
    await swapMember("abc", { removePlayerId: "x", addPlayerId: "y" });
    expect(call()).toEqual(["/api/squads/abc/members", "PATCH", { removePlayerId: "x", addPlayerId: "y" }]);

    fetch.mockImplementation(reply());
    await lockSquad("abc");
    expect(call()).toEqual(["/api/squads/abc/lock", "POST", undefined]);
  });

  it("shows 0 as a score and null as No score", () => {
    expect(formatAverage(0)).toBe("0");
    expect(formatAverage(null)).toBe("No score");
    expect(formatAverage(72.5)).toBe("72.5");
  });
});

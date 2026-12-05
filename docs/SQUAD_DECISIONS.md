# Trial Squad: Rules and Decisions (Round 2)

**Status: multiple sports (section 4) and the squad backend are built. The coach and player screens are built; the scout screen is next.** The API is in [API_CONTRACTS.md](API_CONTRACTS.md#3-proposed-endpoints). If the organisers answer any point differently, **their answer wins**.

## 1. The rules (from the problem statement)

1. The coach picks one sport and one date.
2. Only **Ready** players of that sport qualify.
3. They are ranked by average match score in that sport, highest first. No score comes last. **0 is a real score.**
4. The top 5 are in. With fewer than 5, all are in and the squad is marked **SHORT**.
5. A player can be in only **one squad per date**, across all sports. Other dates are free.
6. The coach can swap names while the squad is a **draft**.
7. A **locked** squad can never be changed, regenerated or deleted.

## 2. Who sees what

| Role | Sees |
| --- | --- |
| Coach | The squad and averages; can swap until it's locked |
| Scout | The squad and each average, **never a player who isn't Ready** |
| Player | Only whether they are in or out, and their own average |

## 3. Our decisions (the statement doesn't say)

| Topic | Decision |
| --- | --- |
| Tie | Higher average → more matches in that sport → higher attendance % → lower player ID. Exact values are compared; rounding is only for display |
| Locked player stops being Ready | The stored squad doesn't change. Scouts don't get that player's name, ID or average, and no replacement is shown. The coach sees them flagged **No longer Ready**. The player still sees their own status |
| Draft member stops being Ready | Locking is refused until the coach swaps them out. The coach may also remove them, and the squad becomes SHORT |
| Player already picked elsewhere that date | Generation skips them, takes the next eligible player and tells the coach why. Adding them by hand is refused (409) |
| One squad per sport and date | Creating it again is refused (409) |
| Drafts | Count towards the one-squad-per-date rule. Scouts and players can see them, labelled **DRAFT** |
| Averages | Live while draft; saved as a snapshot at lock |
| Date | The trial date, stored as `YYYY-MM-DD` text. Readiness uses all records at the time of the request |
| Readiness for squads | Attendance and match count are counted **within the selected sport** |
| Inactive players | Treated as not Ready |

### Added by us while planning (please check)

| Topic | Decision | Why |
| --- | --- | --- |
| No Ready players at all | An empty SHORT draft is created | "Fewer than 5: include all" also covers zero |
| Locking an empty squad | Refused (422) | A locked empty squad could never be fixed |
| Ranks shown to a scout | Numbered 1, 2, 3… over the players the scout can see | A gap in the numbers would reveal a hidden player |
| A player's average when they are out | Their current average | There is no snapshot for players outside the squad |
| Past dates | Allowed | Same as sessions and matches |

## 4. Multiple sports (approved and built)

Before Round 2 a player had exactly one `sport`, and readiness counted every session and match together. "Same player, second sport, same day" needs more than that.

**Smallest safe change**

- `Player.sport` (text) becomes `Player.sports` (a list of 1 to 5 different sports).
- **Existing data:** when the app first connects to the database, any player without `sports` gets `sports: [sport]`. It's safe to run repeatedly, and nothing is deleted.
- Sessions and matches keep their single `sport`. A player is eligible if that sport is in their list.

**Readiness becomes per sport, on every screen**, so a player can't be Ready on one screen and not on another. It's the same formula (75% attendance and 2 matches), counted only over that sport's closed sessions and matches. Squads reuse this one calculation.

**What changes on screen and in the API**

| Area | Change |
| --- | --- |
| Add / edit player | Choose one or more sports |
| Player list and details | Show all sports; the sport filter matches any of them |
| `POST` / `PATCH /api/players` | `sport` becomes `sports: []` |
| Session roster and attendance | Includes players who have that sport |
| Match eligibility | Same, plus the existing "present that day" rule |
| Coach readiness page and overview | One row per player **per sport**; the Ready / not Ready counts count these rows |
| Player dashboard, coach's player view | A readiness block for each sport |
| Scout list and details | Only the sports in which the player is Ready; other sports are not sent at all |
| Seed script, tests, mock data | Updated to the new shape |

**Removing a sport** from a player keeps the old attendance and scores, but they no longer count unless the sport is added back. In a draft squad of that sport, the player counts as not Ready.

## 5. Questions for the organisers

1. Swapping always removes someone. So a SHORT draft **can't be topped up** if another player becomes Ready later. Should the coach be able to add into a free place?
2. There is no way to delete a draft. Is that intended?

Until they answer, we follow the statement: no adding without removing, and no deleting.

# AthleteIQ

**AthleteIQ** is a web app for a sports academy. Coaches track **practice attendance** and **match scores** and pick **trial squads**, players follow their own progress, and scouts see only the players who are **ready**.

🌐 **Live site:**(https://athleteiq-elytra.vercel.app/)

---

## Who uses it

| Role | What they do |
| --- | --- |
| **Coach** | Adds players, runs practice sessions, marks attendance, records matches and scores, picks trial squads |
| **Player** | Sees only their own attendance, matches, readiness and squad result |
| **Scout** | Sees only the players who are **Ready**, and the squads |

---

## How it works

1. **Sign up.** Coaches and scouts create an account at *Sign up* with the **access code** the academy gives them (one code for coaches, one for scouts).
2. **Add players.** The coach adds each player with an email and a temporary password. The player picks their own password at first sign-in.
3. **Practice sessions.** Create a session, mark each player **Present** or **Absent**, then **close** it. A closed session can't be changed.
4. **Matches.** Only players who were **Present** at that day's closed session can be picked. Enter a score for each.
5. **Readiness.** AthleteIQ works out who is Ready on its own, separately for each sport.
6. **Trial squads.** The coach generates a squad, adjusts it and locks it.

### When is a player "Ready"?

> **Attendance of 75% or more** (in closed sessions) **and at least 2 matches played.**

---

## Features

- Three roles, each with its own pages and permissions
- Add, edit, deactivate and reset players, each with 1 to 5 sports
- Trial squads with ranking, swapping, locking and role-based views
- Practice sessions with attendance that locks when closed
- Matches with per-player scores, open to present players only
- Live readiness for coaches, a personal dashboard for players, and a Ready list for scouts
- A **guided tour** that explains each page the first time you visit (you can switch it off)
- Works on phones and computers

---

## Trial squads

The coach picks a squad of up to **5 Ready players** for one sport and date.

- Ranked by average score in that sport (0 is a real score; no score comes last). Ties: more matches, then higher attendance, then lower player ID.
- Fewer than 5 Ready players: all are in, and the squad is marked **SHORT**.
- One squad per player per date, even across sports.
- The coach can swap players while it's a **DRAFT**. A **LOCKED** squad can never change.
- A scout never sees a player who isn't Ready. A player sees only **In / Out** and their own average.

All rules and decisions: [docs/SQUAD_DECISIONS.md](docs/SQUAD_DECISIONS.md).

---

## Kept simple or visible for evaluation

These are on purpose, to make judging easy:

- **Yellow "For evaluation only" box.** It shows demo logins on *Sign in* and the Coach / Scout access codes on *Sign up*, with **Use** buttons. It's switched on with `EVALUATION_MODE=true` and will be turned off after judging, when the codes become secret again.
- **Demo accounts.** `coach@academy.test`, `scout@academy.test` and `player@academy.test` are made by `npm run seed` and all share one password.
- **No emails are sent.** The coach passes login details to players directly.
- **No "forgot password" email.** The coach resets a player's password instead.
- **One academy.** All coaches share the same players, sessions and matches.
- **Practice sessions can't be edited or deleted** once created. An unused open session simply doesn't count.

---

## Run it on your computer

1. Install: `npm install`
2. Copy `.env.example` to `.env.local` and fill in `MONGODB_URI`, `AUTH_SECRET`, `COACH_SIGNUP_CODE`, `SCOUT_SIGNUP_CODE` and `SEED_PASSWORD` (the file explains each one).
3. Create the demo accounts: `npm run seed`
4. Start: `npm run dev`, then open http://localhost:3000

Check everything at once (code style, all tests and a production build) with `npm run check`.

---

## How it's built (in one minute)

AthleteIQ is **one Next.js app**. The pages and the API live together and deploy to Vercel as a single project.

```text
app/        Pages (what you see) and API routes (/api/...)
frontend/   Screens and reusable UI pieces, grouped by feature
backend/    Rules and data: models, services, validation, security checks
lib/        Shared basics: database connection, login tokens, role paths
tests/      300+ automated tests, run against a real (temporary) database
zdocs/       All documentation
```

- **Stack:** Next.js, React, MongoDB with Mongoose, and Tailwind CSS. Logins are built in-house with Node's built-in crypto, with no auth library.
- **Safety:** every API checks who you are and what you're allowed to do *on the server*, never trusting the browser.

---

## More details

- [Documentation guide](docs/README.md): which document to read for what
- [How to test the app, step by step](docs/MANUAL_TEST_PLAN.md) (no coding needed)
- [How AthleteIQ is built](docs/ARCHITECTURE.md)
- [Deployment & settings](docs/DEPLOYMENT.md)

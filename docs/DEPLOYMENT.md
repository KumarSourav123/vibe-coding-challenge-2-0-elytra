# Deployment & Settings

## Environment variables

Set these in `.env.local` (on your computer) and in **Vercel → Project → Settings → Environment Variables** (live site).

| Name | Needed | What it is |
| --- | --- | --- |
| `MONGODB_URI` | Always | MongoDB Atlas connection string. Put a database name after `.net/`, e.g. `/sports-academy`. **Secret** |
| `AUTH_SECRET` | Always | 32+ random characters used to sign logins. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. **Secret**. Changing it logs everyone out |
| `COACH_SIGNUP_CODE` / `SCOUT_SIGNUP_CODE` | To allow sign-up | Access codes coaches / scouts type at *Sign up* (8+ characters). Leave empty to turn off sign-up for that role. **Keep secret** |
| `SEED_PASSWORD` | Dev / evaluation | Password for the demo accounts made by `npm run seed` |
| `EVALUATION_MODE` | Optional | `true` shows the demo logins and access codes to judges. Default `false` |
| `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_APP_URL` | Optional | Display name (default `AthleteIQ`) and site address |

`MONGODB_URI` and `AUTH_SECRET` are never shown anywhere in the app, even in evaluation mode.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Run locally at http://localhost:3000 |
| `npm run build` / `npm start` | Production build and run |
| `npm test` / `npm run lint` | Automated tests and code checks |
| `npm run check` | Lint, all tests and a production build, in one go (run before every deploy) |
| `npm run seed` | Create the demo Coach, Scout and Player accounts (safe to re-run; skips existing ones) |

`seed` uses the database in `.env.local`. To run them on the live database, temporarily point `MONGODB_URI` there, then switch it back.

## Getting the live site ready for judging

1. Run `npm run seed` against the live database.
2. In Vercel, set `EVALUATION_MODE=true`, `SEED_PASSWORD` (the same value you seeded with), `COACH_SIGNUP_CODE` and `SCOUT_SIGNUP_CODE`. Redeploy.

## After judging

1. Set `EVALUATION_MODE=false` in Vercel and redeploy. The yellow box disappears.
2. Change `COACH_SIGNUP_CODE` and `SCOUT_SIGNUP_CODE` in Vercel to new secret values and redeploy, so the codes judges saw stop working.

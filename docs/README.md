# AthleteIQ Documentation

Start with the document that matches what you want to do.

| I want to… | Read |
| --- | --- |
| Understand what AthleteIQ is and how to use it | [../README.md](../README.md) |
| Test the whole app step by step (no coding needed) | [MANUAL_TEST_PLAN.md](MANUAL_TEST_PLAN.md) |
| See how the app is built: folders, data, security | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Put it online or change its settings | [DEPLOYMENT.md](DEPLOYMENT.md) |
| See every API endpoint, request and response | [API_CONTRACTS.md](API_CONTRACTS.md) |
| Work on the server side (models, services, rules) | [BACKEND.md](BACKEND.md) |
| Work on the screens (components, pages, styling) | [FRONTEND.md](FRONTEND.md) |
| See what was built, and when | [FEATURE_TRACKER.md](FEATURE_TRACKER.md) and [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) |
| Know how the two-person team worked | [TEAM_DEVELOPMENT_GUIDE.md](TEAM_DEVELOPMENT_GUIDE.md) |
| See the Round 2 trial squad rules and decisions | [SQUAD_DECISIONS.md](SQUAD_DECISIONS.md) |
| Reuse the AI prompts used during development | [AI_PROMPT_TEMPLATES.md](AI_PROMPT_TEMPLATES.md) |

**Words used in these docs**

| Word | Meaning |
| --- | --- |
| Access code | A secret code the academy gives coaches (or scouts) so they can sign up. Set in `.env` as `COACH_SIGNUP_CODE` / `SCOUT_SIGNUP_CODE` |
| Squad | Up to 5 Ready players for one sport and date. *Draft* can change; *locked* can't. *Short* means fewer than 5 |
| Session | A practice session. It's *open* while attendance is marked and *closed* once final |
| Ready | At least 75% attendance in closed sessions **and** at least 2 matches played |
| Evaluation mode | A switch that shows demo logins and access codes to judges |

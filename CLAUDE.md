# Dual

Mobile demo app where two friends "dual" to keep up a hobby (guitar, running, ...). They check in daily, confirm each other, and see who is winning with 7 dots per person over a 7-day duel. One-off class demo, no real traffic: keep everything simple.

**Hard rule: every piece of data on screen comes from the API/database. No seeded, sample, mock or hardcoded content** (no fixed names, numbers, dates or fake friends; text is generated from data). The graded demo is two real people on two phones (see `docs/DEMO.md`).

## Source of truth for design
Figma is rate-limited. Use `design/spec.md` (tokens + screen specs) and the PNG exports in `design/png/` (Hobby, Friend, Accept, Today, Done, Duel, Result, Groups, You, Save, Break; Lock.png is kept for reference only and is not in the app). PNGs are 2x (Duel.png is 1x). Original Figma: page "Dual v2 · Improved", row "Claude's Pick" (Break from the "Base" row). If a screen is unclear, ask the user; do not guess.

## Stack
- `/app`: React Native + Expo (TypeScript, Expo Router). Must run in Expo Go on iOS and Android, so only Expo Go compatible packages (no custom native modules, no dev builds). Expo SDK 58 (React Native 0.88, React 19.3): it must match the Expo Go in the stores; the user's iPhone has Expo Go 58.0.0, and each Expo Go build supports only one SDK. Do not change the SDK without checking the phones' Expo Go version. Expo APIs change between SDKs: check https://docs.expo.dev/versions/v58.0.0/ before using one. Expo web is used as the second player in demos (`react-native-web`).
- `/api`: FastAPI (Python), SQLAlchemy, deployed on Render free tier (Oregon, the same region as the Neon database) at https://dual-api-memp.onrender.com (auto-deploys from `main`).
- Database: Postgres on Neon free tier. Never Render Postgres (expires after 30 days).
- Web app (live at https://dual-3d1g.onrender.com): the Expo web export (`npx expo export --platform web`, static output) is a free Render static site (`dual-web` in `render.yaml`, auto-deploys from `main`, `docs/RENDER_WEB.md`), installable from the browser ("Add to Home Screen"). `app/app/+html.tsx` (meta tags; it must render `headNodes`/`bodyNodes` or the page is blank), `app/public/` (manifest, icons), icons drawn by `design/make_icons.py`. "Send by text" uses `navigator.share` on web. Keep `CORS_ORIGINS` on the API to the static site URL plus localhost.
- Monorepo: `/app`, `/api`, `/design`, `/docs`.

## Folder structure (target)
```
app/
  app/                 Expo Router routes (screens only, thin)
    (tabs)/            today (Home), groups, explore, you (Profile), plus tab bar
    ...                index (launcher), welcome, auth, verify, interests, avatar, start-habits, hobby, friend, code, accept, settings, edit-profile, shop, habit/[id], person/[id], chat/[id], duel/[id], done/[id], result/[id], break/[id]
  src/
    theme/             theme.ts: ALL colors, fonts, spacing, radii (light + dark "Midnight")
    avatar/            parts.ts (generated from the Procreate file, design/avatar/), look.ts (slots, order, encode/decode)
    components/        Button, Avatar, Dots, Card, TabBar, ...
    data/              DataSource interface, types.ts, apiSource.ts (the real one), mockSource.ts (explicit opt-in), catalog.ts (hobbies), hooks
    lib/               duel helpers, dates, storage, routes
    state/             onboarding choices (hobby, minutes, picked friend)
api/
  app/                 FastAPI app
  scripts/             presenter tools: advance_duel.py, purge_seed_data.py
  tests/
  requirements.txt
design/                spec.md + png/
docs/PLAN.md           build plan
```

## Commands
App (from `/app`):
- `npm install`
- `npx expo start` then scan the QR in Expo Go (phone and PC on the same Wi-Fi; use `--tunnel` if the network blocks it)
- `npx tsc --noEmit` type check
API (from `/api`):
- `python -m venv .venv && .venv\Scripts\activate && pip install -r requirements-dev.txt`
- `pytest` runs the tests on in-memory SQLite (conftest forces `DATABASE_URL=sqlite://` and refuses any other database, so tests never touch Neon)
- `uvicorn app.main:app --reload --host 0.0.0.0` (without `DATABASE_URL` it uses a local `dev.db` SQLite file)
- `python check_db.py` smoke-checks the database in `api/.env` (creates tables, never prints the URL)
- `python scripts/advance_duel.py --list` / `<invite code or id> <days>` moves a duel forward in the database (presenter tool, to show the Result). `python scripts/purge_seed_data.py` deletes the old demo accounts.
- Env: `DATABASE_URL` (Neon), `JWT_SECRET`, `CORS_ORIGINS`, `BREVO_API_KEY` + `EMAIL_FROM` (sign-up codes; empty = the code is logged instead, `docs/EMAIL.md`). Local `.env` is gitignored. Never ask the user to paste secrets into chat; never read `api/.env` (run `check_db.py` instead).
- API layout: `app/main.py` (app, CORS, startup create_all and drop of old columns; creates no data), `config.py`, `db.py`, `models.py`, `migrate.py`, `schemas.py` (camelCase, mirrors `app/src/data/types.ts`), `logic.py` (all duel rules), `security.py`, `verification.py` (sign-up codes, Brevo), `explore.py` (people you may know, trending, live duals feed), `routers/{auth,duels,users,groups,explore}.py`, `tests/`. A change to a rule or field goes into the TypeScript types/interface, `apiSource.ts` and `logic.py` together (and `mockSource.ts` if the mock needs it).
- Never start a server on a port the user may be using without checking (`Get-NetTCPConnection`); the user runs their own `uvicorn ... --host 0.0.0.0` on port 8000. Test servers bind 127.0.0.1 and you stop only the processes you started.

App env (`app/.env`, inlined at bundle time, restart with `npx expo start -c` after changes):
- `EXPO_PUBLIC_API_URL`: API base URL. REQUIRED: if it is missing or the server is unreachable the app shows a clear error / Offline state, never mock data
- `EXPO_PUBLIC_USE_MOCK=true`: explicit opt-in to an in-memory mock for ONE local user (no other people, nothing saved, no clock). Off by default; never switched on automatically

## Design rules
- Match the Figma/PNGs closely, using real React Native components (`View`, `Text`, `Pressable`, `ScrollView`). No web code, no Tailwind, no HTML.
- Every color, font, font size, spacing value and radius comes from `app/src/theme/theme.ts`. No hardcoded hex or magic numbers in screens/components. Theme is a typed object with two palettes (light and Midnight dark, same keys), picked from the phone setting or from You > Appearance (Automatic / Light / Dark). Every new color goes into BOTH palettes. Use a `useTheme()` hook, not direct imports of a palette; use `card`/`cardRaised` for raised surfaces and `link` for link text (not `white`/`blue`).
- Font: Inter (via `@expo-google-fonts/inter`). Icons: `lucide-react-native` (matches the design's icon style).
- Brand: maroon `#6e1023`. Orange `#f28c38` means "do this now" (check-in actions). Never use orange for decoration elsewhere.
- Progress is 7 dots per person in a daily duel, and one dot per check-in slot (1 weekly, N for "N times a week", the API's `slots`) in the others (`Dots` component): you = blue, opponent = maroon-bright, empty = light gray, today = orange ring.
- Five slots: Home (`today`), Groups, +, Explore, Profile (`you`), so the + sits in the middle. "+" starts a new duel (Hobby flow). No other tabs.
- Screens have 22pt side padding, 60pt top. Respect safe areas.

## Scope
Real, from the API and database: sign up / log in / log out (the first screen for anyone signed out is Welcome: Create account and Log in only, no guests), email verification with a 6-digit code (`app/verification.py`; email only, no phone sign-up yet; accounts made before verification existed count as verified), interests (picked right after Verify, changed in Edit profile), an avatar editor (paper doll from Ari's Procreate art, `design/avatar/`: parts per slot plus colors, stored as an encoded look in `users.avatar`; full body on Profile, the head in every avatar circle, the initial until someone makes one; made right after interests), Explore (`api/app/explore.py`: search people and hobbies, trending duals = hobbies with the most live duals, duals happening now = other people's live duals when both players show on Explore (Settings), ideas from my interests and past duals, people you may know from shared interests / people dualed in common / new accounts, invite code), pick a hobby, find a real friend by name or email (or invite by text with a code), pending invites and accept (by name, or by typing an invite code after logging in: on Today and in the + flow), one-tap check-in, confirm each other, 7-dot progress, rest day / pause / forfeit, Result (only when a duel really ends), rematch, You stats (duels won, days checked in, current streak) and a small progression system computed on read from existing data (XP, Bronze/Silver/Gold/Platinum/Diamond tiers at 0/500/1200/2500/5000 XP with one working perk, friendship levels, 10 trophies earned from real activity, one of which can be worn as a title shown under your name on Profile and Groups (`api/app/trophies.py`); every number in `api/app/progression.py`), Groups (people you've dueled with their friendship level, wins leaderboard).
Not in the app: guest accounts (every user has an account; an invite opened while signed out goes Welcome -> sign up / log in -> Accept), seed data, demo tools, the Database screen, fast-forward buttons, Strava/sync labels, Sunday recap, Apple/Google sign-in, the lock-screen widget, Dual+, accepting via web link, real-money stakes. New accounts start empty ("No duels yet").
Avatar shop (`api/app/shop.py`, every price and rank in `api/app/progression.py` SHOP): coins are computed on read from real activity (check-ins, finished duels, wins, trophies, habit check-ins) minus what was spent; only purchases are stored. Who someone is (skin, every hairstyle, facial hair, the face, glasses, the headscarf) and the starter clothes are free and never locked; other outfits and extras are bought with coins and unlock by rank. In-game coins only: never bought with real money. **Bet on yourself (coins only, team decision):** when creating or accepting a compete duel you can stake 10/25/50 coins (`progression.STAKES`, `duels.creator_stake`/`opponent_stake`): held while it runs, won back double on a win, lost on a loss, returned on a tie. Celebrations (rank up with what it unlocked, a new trophy, a partner who accepted) are computed from real data; what was already shown is remembered on the phone (`lib/useCelebrations.ts`). Sign-up ends with picking community habits to start with (`app/start-habits.tsx`), and joined habits sit on Home with one-tap check-in. Home's **To do** lists everything to tap today (invites, partners to confirm, duel and habit check-ins) and crosses items off in place. Accountability is the duel's `verification`, picked in setup and agreed by both (the friend accepts it or suggests another, back and forth; SCRUM-15): partner confirms, **photo** (`expo-image-picker` + `expo-image-manipulator`; stored in `checkin_photos`, the partner accepts or declines it and a declined photo can be retaken that day) or honor (counts right away). A bet must be matched by the one accepting, or it's off for both (a suggested change of method calls it off too). Inside a duel: a **chat** with **suggestions** to pause it, change the daily minutes or the length, which the other player accepts or declines (`api/app/chat.py`, `duel_messages`), and anyone's **profile** with our head to head (`api/app/profiles.py`).
Fixed by design (not user data): the hobby catalog and challenge templates, the community habits list, the shop's prices, 2 rest days (3 from Silver), the XP and tier numbers, and short rule/microcopy. The 7-day duel length stays fixed until the configurable-length ticket ships.

**Flexibility is the core of Dual (decided after the demo feedback, tracked in the Jira project SCRUM).** In scope now, built in phases: duel settings stored on the duel (`frequency` daily / weekly / perWeek with `timesPerWeek`, `verification` mutual / photo / honor, `mode` compete / together, optional `unit` + `target`), a custom hobby and goal, a two-level hobby catalog with search, check-in frequency, configurable duel length, verification both players agree on, Compete/Together mode, numeric goals, challenge templates (a fixed catalog that pre-fills the settings; never fake users or duels), separate Profile and Settings screens, Edit profile (bio, interests, preset avatar, city), titles/trophies, harder tier progression, multiple leaderboards, custom group names. Candidates, only if time allows: milestones, difficulty, a Discover feed built only from real public duels (an honest empty state). A setting's field exists in the model before its rule does: fields are added in the TypeScript types, `schemas.py`, `models.py`/`migrate.py`, `apiSource.ts` and `mockSource.ts` together; the rule goes into `logic.py` and the app in a later ticket.
**Strangers are in scope (team decision):** many people have no friend to learn with, so Dual matches them with anyone on the app. Explore suggests anyone (shared interests and friends of friends first), has community habits anyone can join (`api/app/habits.py`: a fixed list like "Read 20 pages a day", real members and daily check-ins, a leaderboard of everyone in each), and "Search for a partner" in the + flow posts a duel under "Looking for a partner" on Explore for anyone to accept (`duels.find_partner`).
Still out of scope (pitch roadmap only): real-money stakes or betting, phone-number sign-up, contacts import.

## Git workflow (simplified Git Flow; details in CONTRIBUTING.md)
- `main`: production / demo-ready. Render deploys from it. Never commit directly; only merge via pull request.
- `develop`: integration branch. Branch all work from it, merge back via PR.
- `feature/<short-name>`: one per phase or feature, from `develop` (e.g. `feature/phase-1-theme`, `feature/today-screen`, `feature/api-auth`).
- `fix/<short-name>`: bug fixes, from `develop`.
- `hotfix/<short-name>`: urgent fixes from `main`, merged into `main` AND `develop`.
- No staging branch (one free Render service): `main` is what we deploy.
- Commits and PR titles use Conventional Commits: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `style:`. Small, focused commits. Never commit secrets or `.env` files.
- Each phase = one feature branch -> PR into `develop` (what changed, how to test on a phone, screenshots for UI). PRs into `develop` need no approval (the user merges them); only `main` needs 1 approval.
- When `develop` is stable and demo-ready, PR `develop` -> `main` titled `release: v0.x.0` and tag it (`v0.1.0`, `v0.2.0`, ...). **Release PRs into `main` are merged with a merge commit, never squashed or rebased** (a squash makes `main` and `develop` diverge and the next release conflicts in every file; if it conflicts anyway, open the release PR from a `chore/release-v0.x.0` branch made from `main` with `develop` merged in, same tree as `develop`). Feature, fix and chore PRs into `develop` are squashed. See CONTRIBUTING.md.
- Delete every branch after it is merged, on GitHub and locally: feature, fix, chore, hotfix and **release** branches (`chore/release-v0.x.0`) alike. After a release PR is merged and tagged, delete its branch too. (`git branch -d` may say "not fully merged" for a release branch, because it checks against the branch you are on, not `main`: confirm with `git merge-base --is-ancestor <branch> origin/main`, then use `git branch -D`.)
- Use `gh pr create --base develop` to open PRs; if `gh` is unavailable, give the user the GitHub compare link instead.
- Before starting a phase: `git switch develop && git pull`, then create the feature branch. Never push or merge without the user's go-ahead.

## Visual verification (every phase with new screens)
Run the API on a throwaway SQLite file (`DATABASE_URL=sqlite:///./ui_test.db uvicorn app.main:app --port 8000`, never against Neon) and Expo web (`EXPO_PUBLIC_API_URL=http://localhost:8000 EXPO_PUBLIC_USE_MOCK=false npx expo start --web --port 8099 --clear`), open it with Claude in Chrome, screenshot every new screen at phone size and compare side by side with `design/png/` and `design/spec.md`. Fix differences before merging and list what could not be matched in the PR.
- The browser viewport is desktop-wide: wrap the app in a 390x844 frame, e.g. `document.write('<div style="width:390px;height:844px;transform:scale(0.72);transform-origin:0 0"><iframe id="f" src="/today" style="width:390px;height:844px;border:0"></iframe></div>')`, then change `f.src` per screen and use the `zoom` action. Two "phones" = two tabs on different origins (`localhost:8099` and `127.0.0.1:8099` have separate localStorage). Stacked screens stay mounted: target the last matching input/button. Test the real flow (register, invite, accept, check in) with two accounts; run `scripts/advance_duel.py` against the same SQLite file to reach the Result. After testing, grep the code for leftover fixed names and numbers.
- Metro on this machine sometimes serves stale shared modules (theme, Screen) after edits: if a change does not show up, kill the server and restart with `--clear`.
- Web has no safe-area insets: top padding is `max(inset + 12, 60)` so web and phones both get Figma's 60.

## Working rules
- Build in small phases; after each: say how to run/test on a phone, then commit (Conventional Commits) on the phase's feature branch and open a PR into `develop`.
- Do not write code beyond the approved phase. Ask before changing scope.
- Data access: screens only use hooks from `app/src/data/`, never `fetch` directly. Any new field/endpoint goes into the `DataSource` interface, `apiSource`, the API (and the opt-in mock) in the same change. Do not add sample content or hardcoded names/numbers to screens: generate every string from data.
- Neon (before Phase 4) and Render (before Phase 6): stop and give the user step-by-step setup instructions when reaching those phases.
- Keep secrets out of git.

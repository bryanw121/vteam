# User acceptance testing (UAT)

Run before every store release and every big launch. It answers one question: **can a real
person do everything vteam offers, on every platform, today?** The automated suites prove the
parts; UAT walks the whole thing as players, hosts and organizers do, and records the answer
per case and per platform.

## What's here

| File | What it is |
| --- | --- |
| `cases.yaml` | The catalog: one case per thing a person does (id, persona, platforms, priority, steps, what must be true, which automated checks cover it, which platforms still need a walk). |
| `runs/<date>.json` | One UAT run: manual results per case and platform, findings, the build tested. |
| `runs/<date>.md` | The report the runner writes from the JSON and the CI results. |
| `../../scripts/uat/run.mjs` | Starts the automated layers and writes the report. |
| `../../__tests__/uatCatalog.test.ts` | Keeps the catalog honest (below). |

## Platforms and personas

Platforms: `ios` (iPhone app: TestFlight build or the simulator), `android` (Android app),
`mweb` (a phone browser, Safari and Chrome), `dweb` (a desktop browser, ≥1000 px).
Personas: guest, player, host, owner (club), organizer (tournament), admin, scorekeeper.

Priorities: **P0** blocks the launch if it fails. **P1** is fixed before the marketing push.
**P2** is polish.

## How to run it

1. **Pick the build.** The commit on `main` you will ship (TestFlight takes every merge; the
   beta site is `main` on the beta database).
2. **Start the automated layers** (about 45 minutes, mostly the iPhone and Android builds):
   ```bash
   node scripts/uat/run.mjs dispatch            # integration, Android, iPhone, iPhone shots,
                                                # phone browsers, production watch, job/server
                                                # health, stability, feed freshness, schema drift
   ```
   and open a pull request (even a docs-only one, like the UAT run file) so `ci.yml` runs the
   full Playwright e2e, RLS, pgTAP and browser checks, which only run on pull requests.
3. **Walk the manual cases** (`manual:` in `cases.yaml`). Web on
   `https://beta.vteamvolleyball.com` (phone width 390 and desktop); the iPhone app from
   TestFlight; Android on the emulator or a borrowed phone. Use a test account, never a real
   player's. Live-only cases (Google sign-in, auth emails) are walked on vteamvolleyball.com
   with a test account. Claude can walk the web cases in its browser.
4. **Record results** in `runs/<date>.json`:
   ```json
   {
     "date": "2026-12-05",
     "build": "7f70dc6",
     "since": "2026-12-05T23:00:00Z",
     "ciRun": 47600000000,
     "manual": { "EVT-01": { "mweb": { "status": "pass" }, "ios": { "status": "fail", "note": "…", "issue": 540 } } },
     "findings": [{ "severity": "P1", "title": "…", "detail": "…", "issue": 540 }]
   }
   ```
   Status is `pass`, `fail`, `blocked` (couldn't run it: say why) or `skip`.
5. **Write the report**: `node scripts/uat/run.mjs report --run docs/uat/runs/<date>.json`.
   It joins each workflow's newest run with the manual results and lists launch blockers
   (P0 cases failing or blocked) first.
6. **Exit criteria**: no P0 failing or blocked, every P1 failure has an issue with an owner and
   date, production health all green. Every failure found gets a guard with its fix (CLAUDE.md:
   "Every problem gets a guard").

## Keeping it reusable

- A new screen fails `__tests__/uatCatalog.test.ts` until it has a case with its `route`.
- A renamed or deleted test, flow or workflow fails the same test while a case still points at it.
- New feature PRs add or update their case in the same PR (steps, what must be true, `auto`).
- Ids are never reused; retire a case with `retired: <why>` instead of deleting it.
- When automation grows to cover a manual walk, drop that platform from `manual:`.

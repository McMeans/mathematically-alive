<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Mathematically Alive

Next.js (TypeScript) site: pick a college football team, see what has to happen for it to make its conference championship game and the College Football Playoff. Project concept doc: https://claude.ai/artifact/AChusu68g5WjTAnFv7MvgX

- `src/core`: all logic (data model, game odds, season simulation, tiebreakers, path finding). Framework-free, so it runs in the browser, scripts and a future MCP server. Public API is `src/core/index.ts`.
- `src/app`: Next.js App Router UI. Not unit-tested.
- `tests/blackbox`: black-box tests. These are what the coverage gate measures.
- `tests/unit`: optional white-box tests. Keep them, but they don't count toward the gate.
- `fixtures/`: test data (schedules, results) and the scripts that generate them.

Package manager: pnpm (`corepack enable` once; npm's lockfile drops other platforms' native bindings, which broke CI). Dev: `pnpm dev`. Lint: `pnpm lint`. Types: `pnpm typecheck`. Test: `pnpm test`. Build: `pnpm build`.

## Sessions

- Work in the main checkout (this folder), not a new worktree, unless asked. Branch here as usual.
- Keep one dev server running: `pnpm dev` on port 3000 (in Claude Code, `preview_start` with name `dev`, which reuses it if already up). Don't start a second dev server on another port.
- After UI changes, check them in that running site; Next.js hot-reloads, so no restart needed.
- Other docs: `SPEC.md` (what the app does, how numbers are made, rules the code follows; read before changing `src/core`), `PRODUCT.md` (users, purpose, voice; read before UI or copy work).
- The block at the top of this file between the `nextjs-agent-rules` markers is written by `next dev`; leave it to Next. Edit only what's below it.

## Black-box testing as we go

Every change to `src/core` behavior ships with black-box tests in the same change.

- Black-box tests import only from `@/core`, never from a file inside it.
- Drive public inputs (a schedule, completed results, locked what-ifs, a seed), assert on public outputs (odds, projected records, standings, path lists). No mocks of internals and no asserting on private state.
- Don't export anything just to test it. If code can't be reached through the public API, question whether it should exist.
- Simulations take a seed, so tests are deterministic. No `Math.random()` in `src/core`.
- Name tests after the behavior: `"a locked upset raises the underdog's title odds"`.
- Fixtures go in `fixtures/`, made by a script, never hand-edited. A test needing a tiny made-up conference may build it inline.
- Path and odds wording the user sees belongs in `src/core`, so black-box tests can check it. The app only shows it.
- Bug fix: first write a black-box test that reproduces the bug, then fix it.

## Before calling a change done

1. `pnpm lint` and `pnpm typecheck` pass.
2. Run the coverage gate: `scripts/coverage-gate.sh`. When it fails, follow `.agents/skills/coverage-gate/SKILL.md`. It runs the whole test suite, so skip a separate `pnpm test`. It must pass at the threshold in the script. Never lower the threshold without asking.
3. For a branch or PR, review it with the checklist in `.agents/skills/pr-review/SKILL.md`.

## Brand

Design B, the stadium scoreboard (drafts: `docs/redesign/b-scoreboard.html`, `docs/redesign/b-lab.html`). A green board with lit numbers on a light gray ground; light-only.

**The full design guide is [`docs/DESIGN.md`](docs/DESIGN.md)**: tokens, type scale, components, layout (phone, desktop, short desktop), motion, accessibility, do/don't, and known drift. Read it before building UI, and update it in the same change when the design moves. The summary:

- Type: Saira Condensed 600–800 for board lettering and every number (`font-display`, the `cond` and `plate` classes), Public Sans for reading (`font-sans`).
- Colors (Tailwind tokens in `src/app/globals.css`): `board` greens for the header and game boards; `plate` cream for the current nav item and Share; `lamp` amber for a pick or the lit thing (`lamp-ink` as text on the ground); `root` green and `drop` red for gains and losses in odds on the board; `ground`/`paper` light grays with `ink` text.
- One meaning per color: amber is what's picked or lit; green is a gain in odds, red a loss; numbers are lit digits on the board, never boxes. Only buttons get an outline; a pick fills amber.
- Team logos from CollegeFootballData (`logos-dark` on the board, `logos` on light or amber). `TeamLogo` in `src/app/explorer/Board.tsx`.
- Mark: a football whose laces form a pulse line. `src/app/Logo.tsx` (cream ball, board-green pulse on the board; pass `color`/`pulse` on light grounds); below 48px it drops the lace ticks. Favicon `src/app/icon.svg` and `public/logo.svg` are the board-green ball with a cream pulse.

## Working across agents

This repo is worked on by more than one coding agent (Claude Code, Gemini CLI, Antigravity, Codex). Keep it tool-neutral:

- This file is the single source of project rules. `CLAUDE.md` only imports it; `.gemini/settings.json` points Gemini at it. Don't put rules anywhere else.
- Shared skills live in `.agents/skills/<name>/SKILL.md`, with `name` and `description` frontmatter. `.claude/skills/<name>` entries are symlinks to them. Add a new shared skill there, not in a tool's own folder.
- Scripts that CI or any agent runs live in `scripts/`, not inside a skill or tool folder.
- Hand off through git: commit work in progress to the branch and keep the PR description current (what's done, what's left, open questions), so the next agent can pick up from the branch alone.

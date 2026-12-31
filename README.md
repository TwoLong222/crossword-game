# Crossword Game

A standalone crossword game for desktop and mobile web, in development.

**Status: Milestone 1, the foundation.** The app has a Home screen, a Settings screen with light and dark themes, and local storage for settings. There is no playable puzzle yet: Campaign, Daily Challenge and Free Play are listed as "Not available yet".

## Run it

Needs Node.js 22.22.2 or later in the 22 line, 24.15 or later in the 24 line, or 26 and above. Node 23 and 25 are not supported.

```bash
npm ci
```

```bash
npm run dev
```

## Scripts

| Command | What it does |
|---|---|
| `npm run check` | Type check, lint, unit tests and production build |
| `npm run e2e` | Browser tests in Chromium, against the production build |
| `npm run e2e:all` | The same in Chromium, Firefox and WebKit |
| `npm run build` | Builds to `dist/` |
| `npm run preview` | Serves that build |

Browser tests need Playwright's browsers: `npx playwright install chromium firefox webkit`. On Linux, WebKit may also need `npx playwright install-deps webkit`.

## Structure

| Folder | Content |
|---|---|
| `src/app` | Startup, routes, theme, crash screen, notices |
| `src/features` | Screens |
| `src/ui` | Shared components and design tokens |
| `src/persistence` | Local database |
| `src/config` | Settings and their defaults. A *rule module*: no browser, clock, randomness or packages |
| `tools` | The lint rule that enforces this, and the Content Security Policy |

Later milestones add more modules. The full plan is in the [Technical Design, §3](docs/TECHNICAL_DESIGN.md).

## Documents

- [Product requirements](docs/PRD.md)
- [Technical design](docs/TECHNICAL_DESIGN.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Architecture decisions](docs/ARCHITECTURE_DECISIONS.md)
- [Content workflow](docs/CONTENT_WORKFLOW.md): how clues are drafted, reviewed and released

## License

- **Source code:** MIT License. The `LICENSE` file will follow once the copyright holder's name is confirmed.
- **Puzzles, clues and other game content:** All Rights Reserved. The MIT License does not cover them.

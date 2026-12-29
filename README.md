# T TO DO

Local-first exam revision tracker for B.Tech CSE end-sem preparation. Bright, light-only interface (`#F6F8FF` background, `#14213D` text) with matching local SVG subject illustrations, automatic revision scheduling, and zero backend or login. The `localStorage` key (`btech-revision-tracker-data`) and backup format identifier stay unchanged so existing saved ticks and older backups continue to load seamlessly.

## Features

- **Home**: Countdown (`X days left`) with one colourful overall progress bar, **Today** (up to 5 priority units with one-tap next-step buttons like `Mark studied` / `Finish R1`–`R5` and **Undo**), and **Semester 3** / **Semester 2** picture cards showing `% ready`, progress bar, and next revision date.
- **Automatic Schedule & Status**:
  - Next revision spacing: after `Studied` **1 day**, `R1` **3 days**, `R2` **5 days**, `R3` **7 days**, `R4` **10 days**, capped at the day before that subject's exam (default `15 Jan 2027`). Past dates display **Today**; all five revisions done shows **Done**.
  - Automatic status: unstudied = **Not started**, `Studied` only = **Weak**, `R1`–`R4` = **OK**, all five (`R1`–`R5`) = **Strong**.
- **Subject Page**: Matching illustration banner expanding from the Home card, `% ready` bar, `dd/mm/yyyy` exam date, **In end-sems** switch, sequential unlock checklist (`R1` after `Studied`, `R2` after `R1`, …, `PYQs` after `Studied`), cascade unticking with **Undo**, inline renaming, row action menu (`Rename unit` / `Delete unit` with confirmation), confetti on completing a full revision, and stacked unit card blocks on phones (no sideways scrolling).
- **Progress & Data Safety**: Weakest-first progress overview with filters (`All`, `Not started`, `Weak`, `Untouched 7+ days`), versioned schema (`v3`) with migrations (`v0 → v1 → v2 → v3`), corruption recovery screen, multi-tab sync, validated JSON export/import with 7-day backup reminder, `RESET`-guarded reset, and offline PWA support.

## Commands

```bash
npm run dev        # Start local dev server
npm run build      # Type-check and build production bundle + service worker
npm run lint       # Run Oxlint
npm run test       # Run Vitest unit & store tests
npm run test:e2e   # Run Playwright tests against production preview (desktop + 360px mobile)
npm run check      # Run types, lint, unit tests, production build, and Playwright E2E
```

*(On Windows PowerShell where `npm.ps1` is blocked, use `npm.cmd`.)*

## Deploying on Vercel

Push this repository and import it in Vercel (preset **Vite**, build command `npm run build`, output directory `dist`). `vercel.json` handles SPA routing and excludes PWA assets (`sw.js`, `manifest.webmanifest`, icons) from HTML rewrites.

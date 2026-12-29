# T TO DO

Local-first exam revision tracker for B.Tech CSE end-sem preparation. Everything runs in the browser with no backend, no login, and automatic `localStorage` persistence. (The storage key `btech-revision-tracker-data` and backup format identifier stay unchanged so existing data and older backups continue to load cleanly.)

## Features

- **Growth Ring Dials (SVG)**: Centre disc = first study, rings `R1` (`#9CC3F7`) to `R5` (`#8B2FD0`), split per unit. Arcs remain full colour for 3 days after touching a unit, then fade linearly to `35%` by day 14 (visual only).
- **Study Next**: Prioritizes 3 units by exam within 3 days, never studied (nearest exam first), Weak, then longest untouched. Past exams and subjects with **In end-sems** off are excluded.
- **Subject Table**: Sticky unit column for `360px` mobile screens, `44×44px` tap targets, sequential unlock chain (`R1` after `Studied`, `R2` after `R1`, …, `PYQs` after `Studied`), cascade unticking with scoped **Undo**, inline unit renaming, add/remove units, confidence ratings, and optional exam date.
- **Data Safety**: Versioned schema (`v2`) under `btech-revision-tracker-data` with migrations (`v0 → v1 → v2`), corruption/future-version write blocking with a recovery screen, multi-tab sync + pre-write conflict reconciliation, validated JSON export/import with `Last backup: X days ago` reminder after 7 days, and `RESET`-guarded reset.
- **Offline PWA**: Installs on laptop/phone and works offline. Updates prompt before activating and never touch saved data.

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

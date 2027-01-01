# T TO DO

Exam revision tracker for B.Tech CSE end-sem preparation, featuring a tactical dark HUD aesthetic (`#060907` obsidian, `#0d1412` chamfered panels, `#3dfc8a` neon green, `#fd9432` amber, **Chakra Petch** + **JetBrains Mono**), an Ebbinghaus forgetting-curve engine, motion micro-interactions, offline PWA persistence, and **Supabase Auth + cross-browser cloud sync**.

The `localStorage` key (`btech-revision-tracker-data`), backup format identifier, and versioned schema (`v4`) stay backward-compatible so existing saved ticks and older backups migrate cleanly without loss.

## Features

- **Home**: Asymmetric tactical hero with `OdometerNumber` countdown, terminal boot readout with blinking cursor, floating telemetry HUD chips around the `HeroOrb3D` orbital readiness gauge, liquid-shimmer progress bar, `Priority Target` banner with quick `Revise Done` + datetime picker, `Focus Timer` (`25m`/`50m`/`5m`), and numbered `01`–`05` chamfered Semester 3 / Semester 2 `TiltCard3D` subject cards with Z-axis parallax SVG illustrations.
- **Revise Queue**: Slide-over urgency queue sorted by forgetting-curve retention and days to exam, with radar pulse dots on `< 60%` critical units, search, semester filter, and instant `Undo`.
- **Subject Page**: Shared-element header transition, sequential unlock checklist (`Studied` → `R1`–`R5`) with SVG path checkmark draw + ripple and padlock shake-to-unlock morph, inline renaming, row action menu (`Rename` / `Delete` with `Undo`), per-unit forgetting curve modal (sawtooth history, forecast, revision edit/delete, notes), CSV export, and stacked mobile unit blocks.
- **Progress Tab**: Animated 10-axis **Subject Radar Polygon Bloom**, diagonal **12-Week Study Heatmap Wave** (`84` days), streak counts, and numbered subject readiness leaderboard.
- **Profile & Cloud Sync**:
  - Dedicated Student Profile page (`/profile`) backed by `public.user_profiles` + local fallback, avatar monogram & badge color swatches, daily target, password update, and focus stats.
  - Optional Supabase Login, Signup, Email Confirmation Resend, and Password Reset (`/login`, `/signup`) backed by Row-Level Security (`public.user_tracker_state`, `public.cloud_snapshots`, `public.study_sessions`, `public.user_profiles`).
  - Automatic restore on sign-in in a new browser, `650ms` debounced cloud pushes, and offline local-first fallback (`"Continue without account"`).
  - Bulk Exam Timetable editor, validated JSON export/import, CSV export, print view, `RESET`-guarded reset, Rolling IndexedDB auto-backup snapshot, and corruption recovery screen.
- **Animations & Polish**: 44px tactical grid with radial neon/amber drift, chamfered `.hud` hover elevation, `.float` telemetry chips, `.scan` sweeps, blinking `.cursor`, `layoutId` navbar & filter pills, `Ctrl+K` / `Cmd+K` Terminal Command Palette, and full `prefers-reduced-motion` support.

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

Push to GitHub and import the repository in Vercel (preset **Vite**, build command `npm run build`, output directory `dist`). `vercel.json` handles SPA routing, strict cache headers (`no-cache` on `/`, `/index.html`, `/sw.js`), and excludes PWA assets from HTML rewrites.

Public Supabase client defaults are wired in `src/lib/supabase.ts` so Vercel works out of the box; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel Environment Variables if you ever point to a different Supabase project (see `.env.example`).

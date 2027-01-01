# AGENTS.md

Astro 5 site (Spanish, `es-CL`) for the #EnergyChallenge school energy-saving contest. The public pages are static. `/app/`, `/admin/`, `/firma/` and `/rules/` are static shells with React islands backed by Firebase. The product spec is `SPEC.md` plus `specs/*/SPEC.md`; read the relevant one before changing behavior.

## Commands

- `npm run dev` — dev server at `localhost:4321`
- `npm run build` — static build to `dist/`
- `npm run check` — type check (Astro, React, shared, functions)
- `npm test` — domain tests (`node --test`, no emulator needed)
- `npm run test:emulador` — Cloud Functions and Firestore rules against the emulators; needs Java 21 and `firebase-tools@15`, and `npm --prefix functions run build` first
- `npm run preview` — serve the built `dist/`
- `npm run deploy` — builds and deploys everything (site, functions, rules) to the Firebase project `energychallenge-app`; `npm run deploy:sitio` deploys only hosting. Both need an authenticated `firebase` CLI
- `npm run deploy:redireccion` — replaces the old site `energychallenge` (project `myappt51`) with a redirect. Run it only when the owner asks
- `npx prettier --write <file>` — Prettier is configured (tabs, single quotes, no semicolons, width 100) but has no npm script; format only the files you touch

Use npm: `node_modules` was installed with npm and `package-lock.json` is the current lockfile. `bun.lock` is a stale duplicate — don't update it.

## App zones (`/app/`, `/admin/`, `/firma/`, `/rules/`)

- `shared/dominio/` holds types and rules with no Firebase imports; it runs in the browser for feedback and in `functions/` for the real decision. Put contest rules there, with tests.
- All writes except `usuarios/{uid}` go through callables in `functions/src/` (`index.ts` for editions, rules and roles; `inscripcion.ts` for registration and withdrawals, `consultas.ts` for questions, `historial.ts` for past editions). They check the role from the account (not the token), run in a transaction and write to `auditoria`. Firestore rules deny everything not listed.
- `ediciones/{anio}` is public once active. Draft and surprise prizes live only in `ediciones/{anio}/reservado/premios`; never copy their content to the public document.
- Firestore cannot hide fields: keep energy figures out of any document that mentors or other schools can read (spec GEN-9, DAT-7).
- Emails are documents in `correos`, written with `encolar()` under a deterministic id so retries never send twice. The scheduled function `enviarCorreos` delivers them through Gmail (`functions/src/cola.ts`, `smtp.ts`); the account lives in the Secret Manager secret `correo-smtp` and is read at run time. Never use Firebase Extensions: the service shuts down on 2027-03-31.
- Signature links are `/firma/#code`; only the SHA-256 of the code names the `firmas` document. Never log the code.
- `ediciones/{anio}/respuestas` is public: never write who asked there. `participa(p)` is the single test for "admitted and not withdrawn or disqualified".
- `recordatoriosDePlazos` runs in `southamerica-east1` because Cloud Scheduler is not available in Santiago; everything else stays in `southamerica-west1`.
- `historial` is empty until the owner confirms past results. Do not load it from `records.json` or `ranking.toml`.
- `firebase.json` covers the whole project `energychallenge-app`. `firebase.redireccion.json` is only the redirect from the old address. Never deploy anything else to `myappt51`; it is shared with other apps.
- Imports inside `shared/`, `functions/src/` and `src/features/` need explicit `.ts`/`.tsx` extensions, because Node runs the tests directly.
- Styles for these zones are in `src/styles/app.css`, through `LayoutApp.astro`. `specs/10-diseno/SPEC.md` is the design reference for the whole app (its section 7 tracks the status per page): dark space and neon, one fixed color per contest stage (`--t-*`), headers through `Portada`/`Titulo`. App images are the small WebP files in `src/assets/app/`, derived from `kitties/` and `galactic2.png`.

## Routing and page structure

- `src/pages/` maps 1:1 to URLs: `/`, `/fullcolor/`, `/plan/`, `/ranking/`, `/records/`, `/rules/2026/`, plus the app zones above.
- `/rules/2026` is a static archive. From 2027, `/rules/{year}` shows the rules published from `/admin/` (a hosting rewrite; locally use `/rules/?anio=2027`).
- `src/components/ContentPage.astro` is the wrapper for public inner pages: `LayoutApp` + `BarraPublica` (site navigation) + `src/styles/publico.css` + the #ecRadio player in the flow. Pass `titulo` and `descripcion`; `hasPlayer={false}` drops the player. Start the page with `<Portada>` from `src/features/Portada.tsx`, rendered statically (no `client:` directive).
- Only the home page (`/`, `/fullcolor/`) uses `LayoutColor`, with the video background, the animated logo and `ClientRouter`.

## Content, dates, and sponsors

- `src/models/ChallengeContext.ts` is the single source for the challenge year, milestones, and sponsors. The exported `ctx` uses `new Challenge(new Date(2026, 5, 5, 10), 8)` — JS months are 0-indexed, so `5` is June.
- Known inconsistencies in that file: the constructor's `challengeMonth` argument is ignored (`setChallengePeriod(launch, 8)` hardcodes August), and `awardsDates` is still `new Date(2025, 11, 15, 12, 0)`. Fix these when rolling over a season.
- The year is also hardcoded in copy, not derived from `ctx.year`: `#ec26` in `Player.astro`, "Noviembre 2026" in `SubscribeButton.astro`, `#ec25` in both layouts' meta descriptions, and "Registro 2022-2025" in `records/index.astro`. Grep the old year when updating.
- The records table renders `src/assets/records.json` directly; edit the JSON, not the page markup.
- The winners page (`/ranking/`) reads `src/data/ranking.toml` through `src/models/Ranking.ts`. Update `anio`, `actualizado`, `bajada` and the `[[ganadores]]` blocks there; the three lowest `puesto` values form the podium and the rest render as the positions table.

## Assets

- Import assets in frontmatter (`import x from '../assets/...'`) and use `x.src`; only `public/` files are served from the site root (e.g. `/ec-ico.svg`).
- `src/assets/` contains large committed media (mp4 ~15–20 MB, PNG ~8 MB, mp3). `Flare.astro` imports the background video and `Player.astro` the audio, so builds and clones are heavy; don't move or delete these without checking imports.
- `dist copy/` is a committed snapshot of the 2025 launch build. Nothing regenerates it — never edit it. Real build output is `dist/` (gitignored).

## Styling

- Styles live in scoped `<style>` blocks inside components (Astro supports CSS nesting). `src/styles/global.css` is unused and not imported anywhere.
- Rules content uses a custom `<bold>` element styled in `ContentPage.astro` for accent-colored highlights; `<b>`/`<strong>` won't get that styling.

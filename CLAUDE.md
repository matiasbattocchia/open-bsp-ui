# Claude Code Instructions

## UI

Read the README.md.

## API

Read the [OpenBSP API README](../open-bsp-api/README.md) for project context,
architecture, deployment, and **local development workflow** (database schema
changes, migrations, type generation).

## Testing locally

The UI runs against the API's local Supabase stack (`supabase start` in
`../open-bsp-api`). `.env` holds DEV, PROD and LOCAL blocks; the last one
defined wins, and LOCAL is last. Reuse a running dev server (Vite picks up
edits); see the dev-server notes in memory before starting one.

- **Log in** at `http://localhost:<port>/login?email=true`: the flag shows an
  email and password form instead of Google sign-in. The users are the seed's
  (`auth.users` in `../open-bsp-api/supabase/seed.sql`, each user's password
  is in its `crypt(...)`). Mountain Peaks holds most of the test data.
- **Seed data** loads with `supabase db reset`, which wipes the local
  database; to add new seed rows to a running one, run just those statements
  with `psql` (port 54322).

### Mock data for UI features

A UI feature that shows a new kind of data leaves mock rows of it in
`../open-bsp-api/supabase/seed.sql`, stored as the webhook or dispatcher
would store them, so the next person can see it without a real account.
Every message row states its `status`: the default is `pending`, which would
dispatch it or wake an agent.

## Side panel conventions

The panel's pieces are classes in `src/global.css` (`@layer components`) and a
few components; use them rather than retyping their utilities.

- **Text has two tones, by role.** `.instructions` (dark) holds what a page
  or section is about: its intro, steps, requirements, consequences. A hint
  (light) is one field's aid, last in its `<label>` after the input:
  `<p className="hint">`, or `<div className="hint">` for several lines or a
  list. An action's explanation is a plain `<p>` before it. Text is 14px; the
  `.label` is the only 12px.
- **Errors**: `FieldError` for one field (its hint in red, inside the label),
  `FormError` for the whole form or page, or a warning that serious.
- **Footer buttons** are full width, 16px: `primary`, `secondary`,
  `destructive` (the `Button` component, for loading and `confirm`).
  `SectionFooter` spaces them; don't add a gap.
- **An action in the body** is a `chip` (a `<button>`, or an `<a>` to leave
  the app) on its own line, after the text that explains it: never inline
  beside a field.
- **Text buttons** (Advanced options, Add variable, a card's actions) are
  `link`, plus `muted` for the one that backs off.
- **Picking one of a few options** is `PillToggle`.
- **Links** take their text's color, and the primary one inside a `<p>`, with
  no underline. antd's styles sit in the `antd` layer, below the app's, so a
  class on a link (or any element antd styles globally) wins without `!`.

## Before committing

Run **`npm run check`** (prettier + eslint + tsc — the exact CI gate in
`.github/workflows/check.yml`). `npm run format` fixes formatting.

The `.claude/hooks/check-edited.sh` PostToolUse hook only formats files touched
by Edit/Write; **files rewritten through Bash (sed, python heredocs, `cat >`)
skip it entirely** and are the usual cause of a red `prettier --check` in CI.
After any scripted bulk edit, run `npm run check` — a `.githooks/pre-push` hook
enforces the same gate if `core.hooksPath` is configured.

## Key Conventions

- **Schema files** live in `../open-bsp-api/supabase/schemas/` — always edit
  these, never create tables directly via SQL queries or write migration files
  by hand.
- **`db_types.ts`** is auto-generated. Never edit manually. See "Syncing types"
  below.
- **Hand-written shared types** (message/status/extra/template types, e.g.
  `OrganizationExtra`, `MediaTypes`, `IncomingMessage`) are **mirrored** from
  the API's `_shared/types/*` into `src/supabase/types/*`. See "Syncing types"
  below.

## Syncing types (API → UI)

The UI mirrors the API's types but cannot use them verbatim — it uses
extensionless imports, omits server-only deps and webhook/endpoint types it
never ingests, and intentionally diverges on a few fields. So a re-sync is
**paste → fix imports/prune → re-apply divergences**, never a blind copy.

- **`src/supabase/db_types.ts`** (DB-generated): the source of truth is the live
  DB. Regenerate in the API repo, then copy here — **but ensure the `billing`
  schema is included** (a bare `gen types` can default to public-only and
  silently drop it, breaking `useBilling`). When unsure, prefer the API repo's
  checked-in `_shared/db_types.ts` only if it carries `billing`; otherwise keep
  the existing copy. IG/feature work that only touches `extra` JSON columns
  needs no regen.
- **`src/supabase/types/*`** mirror `../open-bsp-api/.../_shared/types/*`:
  - Each intentional difference is tagged inline with `// @ui-divergence: …`.
    Preserve these across a paste — do **not** let an API paste overwrite them.
  - Pure UI-only additions (no API counterpart) live in `types/ui_types.ts`,
    which is never overwritten by a paste.
  - `types/database_types.ts` is UI-bespoke (typed `Database` wrapper, strict
    agent rows) — not mirrored.
- **Run `npm run types:sync-check`** (`scripts/check-type-sync.sh`) to list
  every `@ui-divergence` tag and show a normalized diff of each mirrored file vs
  the API source — this is how you find drift and the exact lines to re-apply
  after a paste.
- After any sync: `npm run build` (tsc) + `npm run lint` must stay green.

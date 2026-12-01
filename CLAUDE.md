# Nabava Taprav

Mobile-first purchase list: articles, suppliers, per-supplier article names, stock-based order calculation, order emails opened in the user's mail app. See README.md.

Stack: React + TypeScript + Vite, Tailwind + shadcn/ui, Supabase, Vitest, hosted on Vercel. Scripts: `npm run dev` (port 8080), `npm run lint`, `npm test`, `npm run build`.

## Who works here

Two collaborators work on this repo at the same time: Matej Bokal (repo owner, technical, GitHub `MatejBokal`) and one non-technical teammate (GitHub `jakasodja`). Both use Claude Code. GitHub, Vercel and Supabase are the only platforms in use; do not reintroduce any other editor or hosting platform.

If the person you are talking to is not technical (check `gh api user --jq .login`; anyone but `MatejBokal`):
- Reply in the language they write in (usually Slovenian), in plain words. Describe changes as what the app now does, never in terms of files, branches or code.
- Do all git, GitHub and terminal steps yourself. Never ask them to run a command or edit a file.
- They do not run the app locally. They try changes on the **preview link** (see below), which uses the real data.
- Before building anything non-trivial, say in two or three sentences what you will change and ask if that is what they want.
- The project commands are `/nova` (start a new change), `/predogled` (get the preview link) and `/objavi` (put the change live). Suggest them when they fit.

## How a change goes live

1. New branch from an up-to-date `main` (see Git workflow).
2. Make the change, run `npm test` and `npm run build`, commit, push, open a pull request.
3. GitHub Actions (`.github/workflows/ci.yml`) runs tests and build, then applies new migrations to the live database. After a merge to `main` it also deploys Edge Functions from `supabase/functions/`.
4. Vercel builds a preview for the branch. The user checks it there.
5. On the user's explicit "objavi" / "publish" / "ship it" (never on your own), merge with `/objavi`. Vercel then deploys `main` to production (https://nabava-prototip.vercel.app) within about a minute.

`main` is protected: merging requires the "Tests and build" check to pass. Never try to get around a failing check; fix the cause.

Both collaborators have the same rights. Either of them may build anything in this repo, including database permission (RLS) changes, data changes and Edge Functions. Do not refuse a task or hand it to the other person because of who is asking.

## Git workflow (always)

- Never commit or push to `main`, never force-push, never use `--admin` to merge.
- Start every task on a new branch from an up-to-date `main`: `git fetch origin`, then `git switch -c <firstname>/<short-topic> origin/main` (firstname from `git config user.name`, lowercase, no accents).
- Commit small and often with clear messages. Push the branch with `git push -u origin HEAD`.
- Before opening a pull request and before merging: merge the latest `origin/main` into the branch, then run `npm test` and `npm run build`; both must pass. `npm run lint` already reports errors from before this workflow existed (mostly `any` types), so just make sure your change adds no new ones.
- Open the pull request with `gh pr create`. The description says, in plain language, what changed, why, and how to see it working.
- Merge only when the user explicitly asks, only with `gh pr merge --squash --delete-branch`, and only once all checks are green.
- If merging `main` produces conflicts: resolve them only when both sides are plainly independent. If both people changed the same logic, stop and tell the user to check with the other collaborator.
- After a pull request is merged, switch back to `main`, pull, and start the next task on a fresh branch.
- Unfinished work from an earlier session: check `gh pr list --author @me` and existing local branches before starting something new, and continue on that branch if it is the same topic.

## Database (shared, live, real data)

There is only one Supabase project and it holds the real data. Previews and production both use it. So:

- Schema changes go only through new files in `supabase/migrations/`, named `<YYYYMMDDHHMMSS>_<short_name>.sql` (UTC timestamp of now). CI applies them to the live database as soon as the pull request is pushed.
- Any SQL is allowed in a migration: new tables and columns, `UPDATE`/`DELETE` of data, `DROP`, `RENAME`, `ALTER COLUMN`, replacing RLS policies, `SECURITY DEFINER` functions. For new tables follow the pattern of `supabase/migrations/20261130120000_sales_recipes.sql` (grants, RLS enabled, authenticated policy).
- Because CI runs a migration on the real data as soon as it is pushed: before pushing one that deletes, renames or changes existing data, or changes who can see data (RLS), tell the user in plain words what will happen to the real data and push after they say yes. When replacing RLS policies, make sure every currently working account still sees what it needs, or the app stops working for everyone.
- Never edit or delete a migration file once it has been pushed (it may already be applied). Fix mistakes with a new migration.
- After a schema change, update `src/integrations/supabase/types.ts` by hand to match.
- Database changes go through migrations rather than SQL run by hand, so they are recorded and applied the same way for everyone. Never delete or bulk-change real data from code you are testing.
- The app must keep working for the other person while a change is in progress: new columns must be optional for existing code.
- Edge Functions go in `supabase/functions/<name>/index.ts`; CI deploys them after a merge to `main` (needs the `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` repository secrets). Function secrets (e.g. SMTP) and dashboard settings (Auth redirect URLs, email sender) are set in the Supabase dashboard, which both collaborators can open; if a change needs one, tell the user exactly where to click.

## Things that can hurt the other person

- Never commit `.env` or any secret (secrets live in GitHub repository secrets, Vercel and Supabase).
- `src/components/OrderList.tsx` (~55 KB) and `src/hooks/useNabavni.ts` are large and central, so they are the most likely places for two people to collide. Prefer extracting new code into new files over growing them, and keep edits there small and focused.
- Sign-up is closed: until an in-app invite exists, user accounts are created in the Supabase dashboard (Authentication → Users → Add user → Create new user, with "Auto Confirm User" on). Do not add an open sign-up form back.

## Known leftovers

- `docs/plans/` holds the earlier feature plans. They are history, not instructions. Exception: `docs/plans/organizacija-in-pravice-2026-12-01.md` is the active plan for organizations and permissions; follow its build order and its decisions table.
- `docs/za-sodelavca/CLAUDE.md` is the setup file sent to a new collaborator (it sets up their computer when opened in an empty folder); ignore it otherwise. `docs/navodila-za-sodelavca.md` explains how to use it.

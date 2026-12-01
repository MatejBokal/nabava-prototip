# Nabava Taprav

A simple, mobile-first purchase list. It holds the articles and their suppliers, plus a back-office area where each article's name *at the supplier* is set, so every order email names things exactly as that supplier expects.

- Enter the current stock and the app calculates how much to order, or type the order quantity directly.
- Each article is assigned to a supplier. Orders are sent per supplier: the app opens a prepared email in the user's mail app (Outlook), and the user presses send.
- Articles can have ingredients (recipes): ordering such an article adds the needed ingredients to the order. Each user chooses which storages to hide from their own list.

## Stack

React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Supabase (database, auth, edge functions), Vitest.

## Development

Requires Node.js and npm.

```sh
npm i
cp .env.example .env   # then fill in the three Supabase values
npm run dev            # http://localhost:8080
```

Other scripts: `npm run lint`, `npm test`, `npm run build`.

## How we work

GitHub is the only place this project lives, and [Claude Code](https://claude.com/claude-code) is how it gets developed. There are two collaborators, working at the same time, so:

- Nobody commits directly to `main`. Every change is made on its own branch and arrives through a pull request; `main` is protected.
- GitHub Actions runs tests and build on every pull request, applies new database migrations to Supabase, and deploys Edge Functions after a merge ([.github/workflows/ci.yml](.github/workflows/ci.yml)).
- Vercel builds a preview for every pull request (against the live database) and deploys `main` to production.
- Claude Code does the git work and follows [CLAUDE.md](CLAUDE.md). Project commands: `/nova` (start a change), `/predogled` (preview link), `/objavi` (merge and go live).
- New collaborator setup: send them [docs/za-sodelavca/CLAUDE.md](docs/za-sodelavca/CLAUDE.md), see [docs/navodila-za-sodelavca.md](docs/navodila-za-sodelavca.md).

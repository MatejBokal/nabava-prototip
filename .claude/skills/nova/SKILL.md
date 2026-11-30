---
name: nova
description: Start a new change to the app (new feature or adjustment) on a fresh branch from the latest main. Use when the user wants to start something new ("nova sprememba", "rad bi dodal ...", "spremeni ...").
---

Start a new change. The user may be non-technical: talk in their language, in plain words, and do every git step yourself.

1. Check for unfinished work first: `git status --short`, `git branch --show-current`, and `gh pr list --author @me --state open`.
   - If there are uncommitted changes, commit them on their current branch and push it, so nothing is lost.
   - If an open pull request is about the same thing the user now asks for, continue on that branch instead of starting a new one, and say so.
2. `git fetch origin`, then `git switch -c <firstname>/<short-topic> origin/main`. `<firstname>` is the first word of `git config user.name`, lowercase without accents; `<short-topic>` is 2 to 4 English words joined by dashes.
3. If the user already said what they want, restate it in two or three plain sentences (what will look or work differently in the app) and ask whether that is right before building. If they did not, ask what they would like to change.
4. Build it following CLAUDE.md (database rules included). Commit and push as you go, then open the pull request and tell the user that the preview link will be ready in a minute or two (`/predogled`).

$ARGUMENTS

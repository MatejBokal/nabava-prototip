---
name: objavi
description: Put the current change live in production by merging its pull request into main. Use only when the user explicitly asks to publish ("objavi", "daj v živo", "publish", "ship it").
disable-model-invocation: true
---

Publish the current change. Only do this because the user asked for it now.

1. Make sure everything is committed and pushed, and that there is an open pull request for the current branch (`gh pr view --json number,state,title,url`). If there is none, do `/predogled` steps first and ask the user to check the preview before publishing.
2. Bring the branch up to date: `git fetch origin`, `git merge origin/main`. On conflicts follow CLAUDE.md (independent changes: resolve; same logic changed by both people: stop and tell the user to talk to the other collaborator). Then `npm test` and `npm run build` must pass; push.
3. If the merge brought in new changes from the other person, tell the user in one sentence and offer to check the preview again before publishing.
4. Wait for all checks: `gh pr checks --watch --interval 15`. If any fails, do not publish: fix it (or explain it needs Matej) and start over.
5. Merge: `gh pr merge --squash --delete-branch`. Never use `--admin`.
6. Switch back: `git switch main`, `git pull`.
7. Tell the user in plain words that the change is live at https://nabava-prototip.vercel.app within about a minute (a page reload may be needed on their phone), and what it changed. Suggest `/nova` for the next change.

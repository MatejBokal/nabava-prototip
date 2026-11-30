---
name: predogled
description: Give the user the preview link where the current change can be tried on real data before it goes live. Use when the user wants to see, try or test the change ("predogled", "pokaži", "kje lahko pogledam").
---

Get the preview link for the current branch and give it to the user, in their language and in plain words.

1. Make sure all work is committed and pushed (`git status --short`; commit and `git push -u origin HEAD` if needed). If there is no pull request for the branch yet (`gh pr view --json number`), run `npm test` and `npm run build`, then open one with `gh pr create` (plain-language description).
2. Wait for checks with `gh pr checks --watch --interval 15` (run it in the background if it takes long). If "Tests and build" or "Migration safety" fails, read the log (`gh run view --log-failed`), fix the cause, push again, and repeat. If the migration check fails because the change needs something destructive, tell the user that part needs Matej.
3. Read the link from the Vercel comment on the pull request:
   `gh pr view --json comments --jq '[.comments[] | select(.author.login=="vercel")][-1].body | capture("[[]Preview[]][(](?<u>https://[^)]+)[)]").u'`
   If the comment is not there yet, wait a little and try again.
4. Give the user the link and tell them:
   - It uses the **real data**, exactly like the live app. Anything they save, change or delete there really happens. To try things out, use a test article or supplier they create and delete afterwards.
   - They log in with their usual app account.
   - Short list of what to try, matching the change.
   - When they are happy, they say "objavi" and the change goes live.

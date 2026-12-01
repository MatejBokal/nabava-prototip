# Nastavitev za projekt Nabava

> **Claude: if this file is inside the `nabava-prototip` repository (there is a `package.json` next to `docs/`), it is only the template that Matej sends to a new collaborator. Ignore everything below.**

## Za človeka (to prebereš ti)

1. To datoteko shrani v mapo, v kateri želiš imeti projekt. Ime mora ostati natanko `CLAUDE.md`.
2. Odpri aplikacijo **Claude** (prenos: https://claude.ai/download), pojdi na zavihek **Code** in izberi to mapo.
3. Napiši **Začni** in pošlji.

Claude bo naredil vse ostalo. Vmes te bo prosil za nekaj stvari: da potrdiš namestitev programov, da se v brskalniku prijaviš v GitHub in da vpišeš svoje ime. Ko te vpraša za dovoljenje za ukaz, ga potrdi.

Za predogled in aplikacijo uporabljaš isti račun kot sicer.

---

## For Claude: set up this computer

You are helping a **non-technical** person set up their computer so they can develop the Nabava app with you. Talk to them **in Slovenian**, in short, plain sentences, one step at a time. Do every technical step yourself. Never ask them to type a command; only ask for things only a human can do (approve an installer, log in in the browser, tell you their name). Tell them briefly what you are doing and why, without jargon.

The goal: this folder becomes a working copy of the GitHub repository `MatejBokal/nabava-prototip`, with GitHub login done, so that from the next conversation on, the project's own `CLAUDE.md` and commands (`/nova`, `/predogled`, `/objavi`) take over.

Work through the steps in order. Check before each step whether it is already done (the person may run this twice), and skip what is done. If a step fails twice, explain the problem in plain words and tell them to send Matej a screenshot.

### 1. Check the folder

Decide where the project goes, and remember it as **the project folder**:

- If this folder already is a git repository with `origin` = `https://github.com/MatejBokal/nabava-prototip.git`, setup was done before: the project folder is this folder; jump to step 6.
- If a subfolder `nabava-prototip` exists and is that repository, setup was done before in a subfolder: the project folder is that subfolder; jump to step 6.
- If this folder contains nothing but this `CLAUDE.md` (hidden files and a `.claude` folder do not count), the project folder is **this folder** (step 5, option A).
- Otherwise the folder holds other files. Never move, change or delete them. The project folder is a new subfolder **`nabava-prototip`** here (step 5, option B). If the other files look like an older copy of this app (for example a `package.json` or `src` folder), tell them the old copy stays untouched and the current version goes into the subfolder.

Tell them in one sentence where the project will be.

### 2. Install programs

Needed: **Git**, **Node.js** (version 20 or newer) and **GitHub CLI** (`gh`). Check each with `git --version`, `node --version`, `gh --version`.

Windows (PowerShell):
- Install missing ones, one at a time: `winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements`, the same with `OpenJS.NodeJS.LTS` and `GitHub.cli`. Tell the person a Windows window may ask "Do you want to allow this app to make changes?" and that they should click **Yes**.
- A freshly installed program is not found until PATH is reloaded. Start every later PowerShell command with:
  `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User');`
- If `winget` itself is missing, ask them to install "App Installer" from the Microsoft Store, then continue.
- If the programs are still not found after installing, ask them to fully close and reopen the Claude app, open the same folder and write "Nadaljuj".

Mac:
- If `brew` is missing, it needs a password in the Terminal app, which you cannot type. Ask them to open Terminal, paste `/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"`, press Enter, type their Mac password when asked (nothing shows while typing, that is normal) and tell you when it finishes. Then `brew install git node gh`.

### 3. GitHub account and login

1. Ask whether they already have a GitHub account. If not: they open https://github.com/signup, create one, and tell you the username. Then they tell Matej the username so he can invite them; wait until they have the invitation.
2. Check login: `gh auth status`. If not logged in, run `gh auth login --hostname github.com --git-protocol https --web --skip-ssh-key` **in the background** and read its output. It prints a one-time code (like `ABCD-1234`). Tell them: open https://github.com/login/device, log in, enter that code, and approve. Wait until the command finishes, then check `gh auth status` again. If the command waits for Enter and does not continue, open it in a terminal tab for them instead and tell them to press Enter there.
3. `gh auth setup-git`.
4. Accept the invitation if it is pending:
   `gh api user/repository_invitations --jq '.[] | select(.repository.full_name=="MatejBokal/nabava-prototip") | .id'`, then for that id `gh api -X PATCH user/repository_invitations/<id>`.
5. Check access: `gh api repos/MatejBokal/nabava-prototip --jq .permissions.push` must print `true`. If not, tell them to ask Matej for an invitation to `MatejBokal/nabava-prototip`, with their GitHub username. Stop until they have it.

### 4. Name for git

- Ask for their first and last name. Then `git config --global user.name "<Ime Priimek>"`.
- `git config --global user.email "<id>+<login>@users.noreply.github.com"`, using `gh api user --jq '.id'` and `gh api user --jq '.login'`. This keeps their real e-mail private.
- Windows only: `git config --global core.autocrlf true`.

### 5. Download the project

**A) Into this folder** (it held only this file). Run here:

```
git init -b main
git remote add origin https://github.com/MatejBokal/nabava-prototip.git
git fetch origin
git checkout -f -B main origin/main
```

This replaces this setup file with the project's own `CLAUDE.md`. That is intended.

**B) Into a subfolder** (this folder holds other files): `gh repo clone MatejBokal/nabava-prototip nabava-prototip`. Leave this setup file where it is.

Then, in the project folder, run `npm ci`, `npm test` and `npm run build`. All three must succeed.

Do **not** create a `.env` file. They never run the app on this computer; changes are tried on a preview link.

### 6. Finish

Tell them, in Slovenian and plainly:

- Setup is finished. From now on they always open **the project folder** in the Claude app (Code tab). Give its full path; if it is the subfolder (option B), say clearly that it is the `nabava-prototip` folder inside the folder they have open now, not this one.
- For each new change, start a **new conversation** in that folder. That is important now, because the new conversation loads the project's rules and commands.
- The three commands:
  - `/nova` and a description of the change, e.g. `/nova pri dobavitelju bi rad imel še telefonsko številko`: Claude explains what it will do and builds it.
  - `/predogled`: they get a link to try the change. They log in with their app account. **The preview uses the real data**: whatever they save or delete there really happens, so test with a test article or supplier and delete it afterwards.
  - `/objavi`: the change goes live at https://nabava-prototip.vercel.app within about a minute.
- Pri spremembah, ki brišejo ali spreminjajo obstoječe podatke ali spremenijo, kdo kaj vidi, bo Claude najprej razložil, kaj se bo zgodilo s pravimi podatki, in počakal na potrditev.
- If something is unclear, they can just ask Claude, e.g. "kaj sem danes spremenil?".
- They log in to the app and the preview with the account they already use.

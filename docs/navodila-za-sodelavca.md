# Novi sodelavec: kako ga nastaviti

1. Na GitHubu ga povabi v repozitorij (Settings → Collaborators → Add people) in mu v Supabase ustvari račun za aplikacijo (Authentication → Users → Add user → Create new user, z vklopljenim "Auto Confirm User").
2. Pošlji mu datoteko [`docs/za-sodelavca/CLAUDE.md`](za-sodelavca/CLAUDE.md). Ime datoteke mora ostati `CLAUDE.md`.
3. On datoteko shrani v poljubno mapo, jo odpre v aplikaciji Claude (zavihek Code) in napiše **Začni**. Claude namesti programe, ga prijavi v GitHub in prenese projekt: v to mapo, če je prazna, sicer v podmapo `nabava-prototip` (ostalih datotek ne spreminja). Na vrhu datoteke so navodila zanj, spodaj pa navodila za Claude.

Potem vsako spremembo začne v novem pogovoru v tej mapi, z ukazi `/nova`, `/predogled` in `/objavi`.

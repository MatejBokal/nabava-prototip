# Napredek – Nabava Taprav

Kratko stanje in odprto delo. Podrobnosti končanih sprememb so v opisih pull requestov (PR), načrti v `docs/plans/`.
Ko je sprememba objavljena, popravi ta seznam v istem PR-ju.

## Stanje (19. 12. 2026)

Aplikacija je v živo. Odprtih PR-jev ob nastanku te datoteke ni bilo.

Zadnje objavljeno:

- 9. 12. 2026 – Inventura po skladiščih: štetje po policah, izvoz, zgodovina (#26).
- 9. 12. 2026 – Nabavnik pregleda zahteve oddelkov: potrdi, na zalogi ali delno (#27).
- 7. 12. 2026 – Premikanje artiklov samo, ko je vklopljeno (#25).
- 5. 12. 2026 – Vsak uporabnik ima svoj seznam zalog in naročil (#24).
- 2. 12. 2026 – Oddelki z »Oddaj«, recepti in plan pripravljalnice, nastavitve po sklopih, člani in pravice (#20–#23).

## Naslednje

Aktivni načrt je `docs/plans/organizacija-in-pravice-2026-12-01.md`. 1. in 2. korak sta zgrajena.

- [ ] 3. korak: povabila po e-pošti in stran za nastavitev gesla.
- [ ] 4. korak: zamenjava pravil v bazi. Pred tem Matej naredi varnostno kopijo, potrebna pa sta tudi izrecna potrditev in preizkus s testnim računom, ki vidi samo eno skladišče.

## Na kaj paziti

- Do 4. koraka pravice veljajo samo v aplikaciji, ne v bazi. Novih ljudi do takrat ne vabimo.
- Predogled in živa aplikacija uporabljata isto bazo s pravimi podatki.
- Pred drugo organizacijo je treba odstraniti začasno privzeto vrednost `organization_id` (glej načrt).

# Organizacija, admini, vabila in pravice (načrt z odločitvami, 1. in 2. korak zgrajena)

Spodaj je, kaj želimo, kaj v bazi danes to preprečuje, v kakšnem vrstnem redu gradimo in kaj je že odločeno.

## Kaj želimo

- Podjetje je organizacija. En ali več računov v njej je **admin**.
- Admin povabi uporabnika in mu določi:
  - **področja**, ki jih vidi (Hrana, Pijača ...),
  - **skladišča**, ki jih vidi,
  - **dejanja**, ki jih sme: vnos zaloge in količin, pošiljanje naročil, urejanje artiklov in dobaviteljev, predloge, »Nova nabava«.
- Uporabnik **oddelka** (npr. pripravljalnica) sestavi potrebo svojega oddelka. Vnese lahko:
  - **izdelke** s sestavinami, iz katerih aplikacija izračuna surovine (kot danes »Pripravljalnica: +...«), in
  - **posamezne surovine** neposredno.
- Glavni nabavnik pri vsaki surovini vidi skupno količino in razčlenitev po oddelkih ter naroči.

Primer: pripravljalnica vnese 10 l omake (0,5 kg paradižnika na liter) in še 2 kg paradižnika. Nabavnik pri paradižniku vidi »Pripravljalnica: 7 kg«.

## Kaj danes manjka

1. **Baza ne loči uporabnikov.** Vsak prijavljen sme brati in spreminjati vse (`auth.uid() IS NOT NULL`). Skrivanje samo v aplikaciji ni zaščita.
2. **En artikel ima eno vrstico v `orders`.** Vnos oddelka bi prepisal nabavnikovega. Oddelek potrebuje svojo tabelo.
3. **Področja so shranjena samo na napravi** (`useCategories`, localStorage). Za pravice po področjih morajo v bazo.
4. **Artikel pozna skladišče po imenu** (`storage_type`), ne po id. Preimenovanje bi spremenilo pravice, zato naj pravica kaže na id, artikel pa naj dobi `storage_id`.
5. **Na napravi ostane predpomnilnik** (IndexedDB) prejšnjega uporabnika. Ob menjavi računa ga je treba počistiti, neposlane spremembe pa vezati na uporabnika.
6. **»Nova nabava« pobriše vse.** Dogovoriti se je treba, kdaj se pobrišejo potrebe oddelkov.
7. **Računov ni mogoče ustvariti iz aplikacije.** Registracija je zaprta, strani za nastavitev gesla ni.

## Predlagane nove tabele

| Tabela | Vsebina |
|---|---|
| `organizations` | podjetje |
| `organization_members` | uporabnik, organizacija, vloga (admin / član), oddelek, dovoljena dejanja |
| `member_categories`, `member_storages` | kaj član vidi |
| `departments` | npr. Pripravljalnica |
| `department_requests` | oddelek, artikel, količina, kdo, kdaj, stanje (osnutek / oddano / naročeno) |
| `categories` | področja namesto localStorage |

Vse tabele dobijo `organization_id`, obstoječi podatki pripadejo prvi organizaciji. Brez nastavljenih pravic novi član ne vidi ničesar.

## Dela, ki so bila prej rezervirana za Mateja

Od 1. 12. 2026 jih lahko naredi kdorkoli od naju (glej `CLAUDE.md`), migracije z njimi CI uporabi kot vse ostale:

- **Zamenjava obstoječih pravil (RLS)** na `articles`, `suppliers`, `orders`, `storage_types`, `email_templates`, `article_recipes`, `recipe_exclusions`, `sales_recipes` in `article_packagings`, verjetno s pomožno funkcijo `SECURITY DEFINER` (npr. »je admin«).
- **Vpis `organization_id` in `storage_id`** v obstoječe vrstice.
- **Povabila**: Edge Function v `supabase/functions/` (CI jo objavi po združitvi v `main`), ki preveri, da je klicatelj admin, in povabi uporabnika s service role ključem. Poleg tega stran za nastavitev gesla, pošiljatelj e-pošte (SMTP) in dovoljeni povratni naslovi v Supabase (nastavi se v nadzorni plošči Supabase, oba imava dostop).

## Vrstni red, da se nič ne ustavi

1. Nove tabele in polja, stara pravila še veljajo. Vsi obstoječi računi postanejo člani s polnim dostopom.
2. Aplikacija: upravljanje članov, prikaz po pravicah, vnos oddelka, razčlenitev pri nabavniku.
3. Povabila in stran za geslo.
4. Zamenjava pravil v bazi. **Pred tem Jaka obvesti Mateja, da naredi varnostno kopijo baze** (samo Matej ima geslo za bazo). Pred zamenjavo še preizkus s testnim računom, ki vidi samo eno skladišče. Povabila novim ljudem šele po tem koraku.

### Stanje (2. 12. 2026)

- **1. korak** zgrajen (#19).
- **2. korak** zgrajen: oddelki in nabavni list oddelka z »Oddaj« (#20), recepti in plan pripravljalnice s povezavami sestavin (#22, glej docs/plans/recepti-pripravljalnice-2026-12-02.md), nastavitve po sklopih (#21), člani in pravice v aplikaciji ter področja v bazi (#23). Admin doda obstoječi račun z e-naslovom (funkcija add_member_by_email); kdo je član, se vidi v aplikaciji (Nastavitve, Člani in pravice).
- **Naslednje:** 3. korak (povabila po e-pošti in stran za geslo), nato 4. korak (zamenjava pravil v bazi, pred tem Matejeva varnostna kopija in izrecna potrditev).
- Do 4. koraka pravice veljajo samo v aplikaciji: kdor pozna API, še vedno pride do vseh podatkov. Novih ljudi zato še ne vabimo.

### Opombe po 1. koraku (za 2. korak in naprej)

- Nove tabele so za aplikacijo zaenkrat samo za branje. Pravila za pisanje pridejo z zasloni v 2. koraku, vključno z zaščito, da organizacija ne ostane brez admina.
- Račun, ustvarjen po 1. koraku v nadzorni plošči Supabase, ni član nobene organizacije. Dokler ni zaslona za člane, ga je treba dodati z migracijo, sicer po 4. koraku ne vidi ničesar.
- `organization_id` ima začasno privzeto vrednost (prva organizacija), da sedanja aplikacija deluje. Odstrani jo, ko aplikacija pošilja svojo, **pred drugo organizacijo**.
- `categories` vsebuje Hrano, Pijačo, Embalažo in področja, ki jih podatki že uporabljajo. Aplikacija področja še bere z naprave, imena dodatnih področij preverita v 2. koraku.
- `articles.storage_id` vzdržuje baza. Preimenovanje skladišča danes artikle v prikazu premakne v »Ostalo« (aplikacija povezuje po imenu); v 2. koraku naj aplikacija bere `storage_id`.

## Odločitve

| Vprašanje | Odločitev | Stanje |
|---|---|---|
| Prvi admini | Matej in Jaka (oba obstoječa računa). | odločeno (Matej) |
| Ali račun lahko pripada več organizacijam? | **Da, več organizacijam.** Izbira organizacije se prikaže samo, če račun pripada več organizacijam (po prijavi, in kasneje za menjavo); kdor je v eni sami, izbire ne vidi in dela kar v njej. Pravila v bazi preverjajo članstvo v organizaciji vrstice. | odločeno (Matej) |
| Ali oddelek pritisne »Oddaj«, ali nabavnik vidi vnose sproti? | »Oddaj«, da nabavnik ne naroči napol vnesenega seznama. Nabavnik dobi potrebe šele po »Oddaj«. | odločeno (Jaka) |
| Ali sme oddelek popraviti že oddano? | Da, dokler nabavnik ne naroči. | odločeno (Matej) |
| Ali se potrebe oddelka ob »Nova nabava« pobrišejo? | Samo že naročene. | odločeno (Jaka) |
| Ali ima kak polizdelek v sestavinah drug polizdelek? (Danes se sestavine razčlenijo samo eno raven; če da, je treba računati po več ravneh.) | Da. Surovine se računajo skozi vse ravni, z zaščito pred krogom (A vsebuje B, B vsebuje A). | odločeno (Jaka) |

Claude: preden začneš graditi del, ki je odvisen od vrstice z oznako »Jaka potrdi« ali »Jaka odgovori«, vprašaj Jaka in odgovor zapiši v to tabelo.

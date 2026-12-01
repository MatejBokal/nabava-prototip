# Organizacija, admini, vabila in pravice (predlog, še ni zgrajeno)

Za Mateja: spodaj je, kaj želimo, kaj v bazi danes to preprečuje in kaj potrebujemo od tebe.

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

## Kaj potrebujemo od Mateja

- **Zamenjava obstoječih pravil (RLS)** na `articles`, `suppliers`, `orders`, `storage_types`, `email_templates`, `article_recipes`, `recipe_exclusions`, `sales_recipes` in `article_packagings`. To spremeni, kdo vidi obstoječe podatke, zato ni naloga za samodejne migracije. Verjetno bo potrebna tudi pomožna funkcija `SECURITY DEFINER` (npr. »je admin«).
- **Vpis `organization_id` in `storage_id`** v obstoječe vrstice.
- **Povabila**: strežniška funkcija (Supabase Edge Function), ki preveri, da je klicatelj admin, in povabi uporabnika s service role ključem. Poleg tega stran za nastavitev gesla in nastavljen pošiljatelj e-pošte (SMTP) ter dovoljeni povratni naslovi v Supabase.
- **Prvi admin(i)**: kateri računi.

## Vrstni red, da se nič ne ustavi

1. Nove tabele in polja, stara pravila še veljajo. Vsi obstoječi računi postanejo člani s polnim dostopom.
2. Aplikacija: upravljanje članov, prikaz po pravicah, vnos oddelka, razčlenitev pri nabavniku.
3. Povabila in stran za geslo.
4. Matej zamenja pravila v bazi. Pred tem preizkus s testnim računom, ki vidi samo eno skladišče. Povabila novim ljudem šele po tem koraku.

## Odprta vprašanja

- Ali račun lahko pripada več organizacijam? Predlog: zaenkrat eni.
- Ali oddelek pritisne »Oddaj«, ali nabavnik vidi vnose sproti? Predlog: »Oddaj«, da nabavnik ne naroči napol vnesenega seznama.
- Ali sme oddelek popraviti že oddano? Predlog: da, dokler nabavnik ne naroči.
- Ali se potrebe oddelka ob »Nova nabava« pobrišejo? Predlog: samo že naročene.
- Sestavine se danes razčlenijo samo eno raven. Ali ima kak polizdelek v sestavinah drug polizdelek? Potem je treba računati po več ravneh.

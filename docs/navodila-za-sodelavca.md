# Navodila za začetek (enkratna nastavitev)

Ta navodila so za novega sodelavca, ki bo aplikacijo Nabava razvijal s pomočjo Claude Code. Programiranja ni treba znati: Claudu poveš, kaj želiš, on naredi spremembo, ti jo pogledaš na predogledu in jo nato objaviš.

## Kaj potrebuješ od Mateja

- **Povabilo na GitHub** v repozitorij `MatejBokal/nabava-prototip` (pride po e-pošti, sprejmi ga).
- **Račun za aplikacijo** (e-pošta in geslo), s katerim se prijaviš v https://nabava-prototip.vercel.app.

Gesel za bazo ali drugih skrivnosti ne potrebuješ.

## 1. Kar narediš sam (10 minut)

1. Ustvari GitHub račun (če ga še nimaš) in sprejmi Matejevo povabilo.
2. Namesti aplikacijo **Claude** za računalnik (https://claude.ai/download) in se prijavi.
3. V aplikaciji Claude odpri zavihek **Code**, izberi mapo **Dokumenti** in v pogovor prilepi:

   > Nastavi mi računalnik za razvoj projekta MatejBokal/nabava-prototip po navodilih v docs/navodila-za-sodelavca.md (razdelek "2. Kar naredi Claude"). Navodila preberi na https://github.com/MatejBokal/nabava-prototip/blob/main/docs/navodila-za-sodelavca.md. Pogovarjaj se z mano v slovenščini.

4. Claude te bo vmes prosil za kakšno potrditev (namestitev programov, prijava v GitHub v brskalniku). Potrdi.
5. Ko konča, v aplikaciji Claude odpri mapo **Dokumenti\nabava-prototip**. To je mapa, v kateri boš vedno delal.

## 2. Kar naredi Claude

Ta del je za Claude Code na sodelavčevem računalniku. Vse korake izvedi sam, uporabniku samo povej, kaj potrebuješ (potrditve, prijava v brskalniku). Pogovarjaj se v slovenščini, preprosto.

1. **Programi.** Preveri `git --version`, `node --version` (potrebna 20 ali novejša), `gh --version`. Manjkajoče namesti:
   - Windows: `winget install --id Git.Git -e`, `winget install --id OpenJS.NodeJS.LTS -e`, `winget install --id GitHub.cli -e` (uporabnik potrdi okno za dovoljenje). Po namestitvi bo morda treba ponovno zagnati aplikacijo Claude, da se programi najdejo.
   - Mac: najprej Homebrew (https://brew.sh), nato `brew install git node gh`.
2. **GitHub prijava.** `gh auth login --hostname github.com --git-protocol https --web` (uporabnik se prijavi v brskalniku s kodo, ki jo izpišeš), nato `gh auth setup-git`. Preveri z `gh api user --jq .login`.
3. **Git podatki.** `git config --global user.name "<Ime Priimek>"` (vprašaj uporabnika) in `git config --global user.email "<login>@users.noreply.github.com"` z GitHub loginom iz prejšnjega koraka.
4. **Projekt.** V mapi Dokumenti: `gh repo clone MatejBokal/nabava-prototip`, nato v tej mapi `npm ci`, `npm test` in `npm run build`. Vsi trije morajo uspeti.
5. **Dostop.** Preveri, da ima uporabnik pravico pisanja: `gh api repos/MatejBokal/nabava-prototip --jq .permissions.push` mora vrniti `true`. Če ne, naj sprejme povabilo ali vpraša Mateja.
6. Uporabniku povej, naj v aplikaciji Claude odpre mapo `Dokumenti\nabava-prototip` in v njej začne nov pogovor. Tam velja `CLAUDE.md` s pravili projekta.

Datoteke `.env` ne ustvarjaj: sodelavec aplikacije ne zaganja na svojem računalniku.

## 3. Vsakdanje delo

V aplikaciji Claude, v mapi `nabava-prototip`, za vsako spremembo začni **nov pogovor**:

| Napiši | Kaj se zgodi |
|---|---|
| `/nova` in opis, npr. `/nova pri dobavitelju bi rad imel še telefonsko številko` | Claude začne novo spremembo, ti jo razloži in jo naredi. |
| `/predogled` | Dobiš povezavo, kjer spremembo preizkusiš. Prijaviš se s svojim računom za aplikacijo. |
| `/objavi` | Sprememba gre v živo na https://nabava-prototip.vercel.app (v približno minuti). |

Dobro je vedeti:

- **Predogled uporablja prave podatke.** Kar tam shraniš, spremeniš ali izbrišeš, se res zgodi. Za preizkušanje si ustvari testni artikel ali dobavitelja in ga potem izbriši.
- Pred objavo se samodejno preverijo testi. Če kaj ne gre skozi, Claude to popravi ali pove, da mora pomagati Matej.
- Nekaterih sprememb baze (brisanje ali preimenovanje stvari, spreminjanje obstoječih podatkov) Claude sam ne sme narediti. Takrat ti bo rekel, da to naredi Matej.
- Matej lahko hkrati dela na svojih spremembah. Če bi oba spreminjala isto stvar, te bo Claude opozoril, da se uskladita.
- Če ti nekaj ni jasno, Claudu preprosto napiši vprašanje, npr. "kaj sem danes spremenil?" ali "ali je moja zadnja sprememba že v živo?".

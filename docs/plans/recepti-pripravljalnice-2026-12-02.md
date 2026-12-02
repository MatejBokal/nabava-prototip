# Recepti pripravljalnice (načrt z odločitvami)

Pripravljalnica sama vodi svoje recepte in plan dela. Nabavnik dobi samo surovine, ki jih mora naročiti. Nobenemu ni treba čakati drugega.

## Kdo kaj dela

| Kdo | Kaj | Kdaj |
|---|---|---|
| Pripravljalnica | Recepti: izdelek, izplen (»za X enot«, enote po svoje: kos, GN, bidon, kozarec ...), sestavine s količino in enoto, po komponentah. Sestavina je lahko tudi drug recept (polizdelek). | kadarkoli |
| Pripravljalnica | Plan: pri vsakem izdelku zaloga in koliko narediti, nato »Oddaj«. | pred nabavo |
| Aplikacija | Ob »Oddaj« preračuna plan v surovine skozi vse ravni, zaloga polizdelkov zmanjša potrebo. Nabavniku pošlje samo seznam »sestavina, količina, enota«. | ob »Oddaj« |
| Nabavnik | Nepovezano sestavino (npr. »Gorčica, g«) enkrat poveže z artiklom in pretvorbo (npr. 1 g = 0,001 kg). Povezava velja za vse recepte in vse prihodnje plane. | ko mu ustreza |

Nepovezana sestavina se ne izgubi: nabavnik vidi opozorilo s količino. Ko jo poveže, se količina takoj prišteje artiklu.

## Odločitve

| Vprašanje | Odločitev | Stanje |
|---|---|---|
| Enote | Vsak izdelek ima svojo enoto (kos, GN, bidon ...). Enote si pripravljalnica določa sama (prosto besedilo s predlogi že uporabljenih). Recept je za 1 enoto ali za X enot. | odločeno (Jaka) |
| Kdo vidi recepte | Samo pripravljalnica (njen oddelek) in admini. **Nabavnik receptov ne vidi**, tudi v bazi ne; dobi samo izračunane surovine. | odločeno (Jaka) |
| Zaloga polizdelkov | Spremljamo: zaloga izdelka zmanjša, koliko ga je treba narediti, in zaloga polizdelka zmanjša surovine zanj. | odločeno (Jaka) |
| Cena surovin | Ne, za to je tabela RVC. | odločeno (Jaka) |
| Uvoz | Iz tabele MERITVE PRIPRAVLJALNICE (zavihka Izdelki in Sestavine), v aplikaciji z nalaganjem datoteke. Recepti ne gredo v ta javni repozitorij. | odločeno (Jaka) |

## Gradimo v dveh delih

1. **Recepti**: tabele, urejanje receptov v pripravljalnici, uvoz iz tabele.
2. **Plan in povezave**: plan z zalogo in »Oddaj«, izračun surovin, nabiralnik nepovezanih sestavin pri nabavniku, naročanje in »Nova nabava« kot pri ostalih potrebah oddelkov.

Sestavine pri artiklih (nabavnikov seznam) ostanejo, kot so; za pripravljalnico jih nadomestijo njeni recepti.

# Plan koncepta: Ризница istorijskih i zavičajnih avatara za КАРТА.СРБ

> **Status realizacije (2026-12-15):** Implementirano u produkciji!
> - **Izabrani likovni stil:** Stil B — *Књишки гваш (Warm Stylized Storybook Gouache)* sa providnom pozadinom (`128×128 px` WebP, ~4–7 KB po sličici).
> - **Naziv u aplikaciji:** **Ризница** (trenutno **84/100** avatara u 11 kategorija: Ношње 12, Владари 5, Устаници 5, Духовност 5, Занимања 7, Личности 14, Капе 7, Кокарде 11, Заставе 3, Оружје 6, Животиње 9) + **Основни** (**100** SVG avatara, `avatar-01.svg`–`avatar-100.svg`).
> - **Pragovi otključavanja:** 150 bodova / Пријатељ карте (Ризница), 500 bodova / Добротвор (srebrni okvir), 1.000 bodova / Задужбинар / власник (zlatni okvir).
> - **Preostalo do 100 u Ризници (nakon reseta nedeljne kvote 18. decembra):**
>   - *Ispravka (1):* **Црногорска капа** (po korisnikovoj referenci sa 5 zlatnih lukova od ruba ka unutrašnjosti i 4 ocila unutar luka).
>   - *Личности (+5 → 19):* **Вук Мандушић**, **Старина Новак**, **Краљевић Марко**, **Стеван Синђелић**, **Мајор Милан Тепић**.
>   - *Заставе (+5 → 8):* **Застава Цара Душана**, **Устаничка застава (1804)**, **Застава Српске Војводине (1848)**, **Четничка застава**, **Грб/застава Котроманића**.
>   - *Капе (+3 → 10):* **Официрска шајкача са шилтом**, **Војвођански паорски шешир**, **Средњовековни витешки шлем**.
>   - *Ношње / Устаници (+3):* **Солунац (1914–1918)**, **Далматинац / Бокељ**, **Крајишник**.

Ovaj dokument je poslužio kao polazna osnova za detaljnu razradu dizajna, tehničke implementacije i promocije posebne kolekcije avatara.

---

## 1. Cilj
Kreirati prepoznatljivu, vizuelno ujednačenu kolekciju „posebnih“ avatara koja:
- **Motiviše saradnike** da unose kvalitetne stavke, događaje, zapise i korisna mišljenja (otključavanje kroz bodove).
- **Podstiče novčanu podršku** (dobrotvori i zadužbinari dobijaju pristup kolekciji kao nenametljiv znak zahvalnosti — bez zaključavanja funkcionalnosti sajta).
- **Gradi identitet zajednice** i služi kao privlačan vizuelni mamac pri predstavljanju platforme na društvenim mrežama.

---

## 2. Tematske celine kolekcije (muški i ženski likovi)

### A. Narodne nošnje i zavičajni likovi (od Like do Grčke)
Prepoznatljiva oglavlja, kape, marame, vez i boje krajeva koje **КАРТА.СРБ** pokriva:
- Lika i Kordun (lička kapa, crveno-crni kontrast)
- Dalmacija i Krajina
- Bosna i Hercegovina (dinarski motivi)
- Crna Gora (crnogorska kapa, zlatovez)
- Šumadija (šajkača, jelek, ženska marama/libade)
- Vojvodina (paorski šešir, zlatovez, svečana marama)
- Kosovo i Metohija (kosovski vez, crveni i zlatni motivi)
- Južna i Stara Srbija / Makedonija / Egejska oblast

### B. Istorijski i epski arhetipovi (muški i ženski)
- **Vladari i vlastela:** knez, kneginja, car, carica (krune, dijademe, brokat, zlatni oreol/detalji)
- **Junaci i borci:** hajduk, uskok, srednjovekovni vitez, vojvoda
- **Duhovnost i pismenost:** monah-letopisac, monahinja, stari kartograf, putopisac, učitelj
- **Narodno stvaralaštvo:** guslar, vezilja

---

## 3. Likovni standard (ključno za čitljivost na 32–40 px!)
Lekcija iz prvog prototipa (`hajduk`): detaljno ulje u širem kadru sa tamnom pozadinom lepo izgleda u punoj veličini, ali se u krugu od `40×40 px` teže razaznaje.

Zato za celu kolekciju definisati strog vizuelni vodič pre masovnog generisanja:
1. **Krupni kadar (close-up):** lice + karakteristična kapa/kruna/oglavlje popunjavaju **75–85%** kruga (bez suvišnih pejzaža u pozadini).
2. **Svetla, čista, kontrastna pozadina:** topli pergament, svetlo nebo ili jednobojni pastel/oker/plavi ton prilagođen nošnji — tako da se silueta odmah čita i na `32×32 px`.
3. **Čist ilustrativni stil:** jasne konture, izražajne boje nošnje, manje sitnog šuma (da svi avatari deluju kao jedna autorska serija istog umetnika).
4. **Obavezan test na 40×40 px i 32×32 px** pre prihvatanja stila (prvo napraviti 2–3 probna prototipa različitih stilova i izabrati najbolji!).

---

## 4. Sistem otključavanja (bodovi + podrška)
Razraditi tačne pragove i nivoe (npr. 3 sloja):
- **Osnovni (besplatni):** postojeći SVG avatari (`slike/avatari/avatar-*.svg`).
- **Zavičajni / Saradnički nivo (npr. 150–200+ bodova ili podrška):** serija narodnih nošnji (od Like do Grčke) + hajduk, guslar, putopisac, kartograf...
- **Zadužbinarski / Visoki nivo (npr. 500+ bodova ili zadužbinar):** carevi, carice, knezovi, kneginje, vitezovi, monasi-letopisci (uz mogućnost diskretne zlatne ivice oko kruga avatara).
- Tehnički detalji: čuvanje statusa otključavanja (`korisnik` / `izbor_podrske` + bodovi), validacija na backendu (`PUT /api/user/update`) da zaključani avatar ne može da se postavi ručnim zahtevom.

---

## 5. Kako predstaviti i izreklamirati kolekciju (mamac za korisnike)
1. **U tabu „Корисник“ (izbor avatara):**
   - Prikazati celu galeriju novih avatara, ali zaključani imaju diskretnu ikonicu katanca i jasnu poruku na klik/hover (npr. *„Откључава се са 200 бодова или подршком пројекту“* + direktan link ka tabu **Подршка** ili **Упутство**).
   - Vizuelno viđenje onoga što može da se otključa je najjači prirodni motivator!
2. **U tabu „Подршка“ (новчана подршка):**
   - Kratka traka sa 5–6 kružnih primera istorijskih avatara kao lep znak zahvalnosti za dobrotvore i zadužbinare.
3. **U tabu „Опште“ (избор сарадника i новости):**
   - Prikaz avatara pored imena top 5 saradnika + najava nove kolekcije u novostima (i „пуш“ obaveštenje kad bude spremna).
4. **Društvene mreže (promocija):**
   - Kolaž / promo slika „Изабери свој лик на Карта.СРБ — од Лике до Грчке“ (taman može i u postojeći blok *Приједлози и идеје за подјелу* u tabu **Подршка**).

---

## 6. Predlog redosleda rada u sledećoj sesiji
1. Definisati tačan broj avatara za prvu fazu (npr. 16 ili 24 za start, sa prostorom za širenje do 64) i tačne pragove otključavanja.
2. Napraviti 2–3 probna prototipa različitih likovnih stilova i testirati ih u realnom `40×40 px` kružnom prikazu.
3. Kada se potvrdi pobednički stil, generisati prvu seriju avatara (optimizovanu u WebP/JPG/PNG formatu).
4. Implementirati zaključavanje/otključavanje u `sections/korisnik.html`, `sections/korisnik.js` i `server.js`, plus promotivni prikaz u `sections/podrska.html` i `sections/opste.html`.

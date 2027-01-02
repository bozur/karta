# Школа (School Corner) Tab - Feature Documentation

This document describes the curated **Школа** section designed for primary (1st–8th grade) and high school (I–IV grade) students, parents, and teachers across Serbian lands and the diaspora.

**Last Updated:** 2027-01-02  
**Files:** `sections/skola.html`, `sections/skola.js`, `data/skola_seed.js`, `data/skola_seed_faza2.js`, `data/skola_seed_faza3.js`, `data/skola_seed_geo_5_8.js`, `data/skola_seed_ist_5_8.js`, `db.js`, `server.js`, `index.html`, `karta.html`, `karta.js`

*(UI note `2027-01-02`: `.skola-oblast-kartica` unit cards use the unified neutral card style without a decorative orange left border, keeping colored left borders strictly for highlighted callout boxes like `.skola-teze-box`.)*

---

## 1. Overview & Architecture

- **Completely separate from adult themes:** Curated school topics (`skola_oblasti`) and items (`skola_stavke`) live in dedicated PostgreSQL tables, independent from user-contributed `table_1..table_N` themes, ensuring age-appropriate and verified content.
- **Navigation placement:** Icon `bi-book` (`#skola_tab_icon`) placed on the far right of `#navodi`, immediately next to **Излаз**.
- **Two access modes:**
  1. **Guest Student Mode (without login):** Accessible from `index.html` via `#guest-skola-btn` (**„УЂИ КАО УЧЕНИК — БЕЗ ПРИЈАВЕ“**) linking to `karta.html?skola=1`. Uses `GET /api/check-auth?optional=1` (returns `200 OK` `{ authenticated: false }`). Hides all non-school tabs, shows only **Школа** and **Пријава / Излаз**, allows full map study, tests, local progress tracking (`localStorage`), and emailing test reports to a teacher, with zero write access to main map tables.
  2. **Authenticated Mode:** Full access to all tabs plus persistent server-side test progress (`skola_rezultati`) and saved test history across devices.

---

## 2. Database Schema (`db.js` → `ensureSkolaSchema`)

### `skola_oblasti`
| Column | Type | Description |
|--------|------|-------------|
| `id` | `SERIAL PRIMARY KEY` | Topic ID |
| `razred` | `INTEGER NOT NULL` | `1..8` (Primary School) or `9..12` (High School `I..IV`) |
| `predmet` | `VARCHAR(40)` | `'svet_oko_nas'`, `'istorija'`, `'geografija'` |
| `programi` | `TEXT[]` | Regional curriculum tags: `['SVI']`, `['RS']`, `['SRP']`, `['CG']`, `['MK']` |
| `slug` | `VARCHAR(120) UNIQUE` | Idempotent seed identifier |
| `naziv`, `kratak_opis`, `teze` | `VARCHAR`, `TEXT`, `JSONB` | Topic title, summary, and *"Шта треба да знаш"* bullet points |
| `centar_lat`, `centar_lng`, `zum` | `DOUBLE PRECISION`, `INTEGER` | Initial map viewport when opening the topic |
| `planirani_broj` | `INTEGER` | Target item count for coverage % display |

### `skola_stavke`
| Column | Type | Description |
|--------|------|-------------|
| `id` | `SERIAL PRIMARY KEY` | Item ID |
| `oblast_id` | `INTEGER FK` | References `skola_oblasti(id)` |
| `naziv`, `alternativni_nazivi` | `VARCHAR`, `TEXT` | Display name + pipe-delimited accepted answers for text quizzes |
| `tip_geometrije` | `VARCHAR(20)` | `'Point'`, `'LineString'` (rivers, mountain ranges, corridors), or `'Polygon'` (national parks, deserts, continents, seas/lakes) |
| `geometrija` | `JSONB` | GeoJSON geometry object |
| `godina`, `godina_tekst` | `INTEGER`, `VARCHAR(60)` | Optional historical year for chronology/date quizzes |
| `opis`, `kategorija`, `redosled` | `TEXT`, `VARCHAR`, `INTEGER` | Student-friendly description, category (drives map color), ordering |

### `skola_rezultati`
Stores completed test results with unique verification codes (`SK-XXXXXX`), `korisnik_id` (nullable for guest teacher reports), `oblast_id`, `tip_testa`, `ime_ucenika`, `odeljenje`, `tacnih`, `ukupno`, `ukupno_odstupanje_m`, `vreme_sek`, and `detalji` (`JSONB`).

---

## 3. API Endpoints (`server.js`)

Publicly allowed in the `/api` auth middleware (alongside `/api/config/mapbox` so basemap tiles load in guest mode):
- `GET /api/skola/oblasti?razred=&predmet=&program=` — Lists active topics with item count, year count, and coverage %.
- `GET /api/skola/oblasti/:id` — Returns full topic details and ordered `skola_stavke`.
- `GET /api/skola/top?oblast_id=&tip_testa=` — Public leaderboard of Top 10 registered solvers (displaying only usernames, no personal data): per-topic/per-test (ranked by accuracy %, avg deviation for blind map, and time) or overall (ranked by passed distinct tests ≥80% and average accuracy).
- `POST /api/skola/rezultati` — Protected by `skolaSubmitLimiter` (30 req / 15 min) and `skolaEmailLimiter` (8 emails / hour). Auto-saved on quiz completion for logged-in users. Server-side email sending (`sendEmail`) is **blocked (`403`) for unauthenticated guests** so guest activity never consumes Resend quota; instead, the UI provides **„Копирај извјештај“** (for Viber/WhatsApp/email) and **„Пошаљи са своје е-поште“** (`mailto:`), which send from the student's/parent's own device at zero server cost.

Authenticated only:
- `GET /api/skola/napredak` — Returns best percentage per `(oblast_id, tip_testa)` for the logged-in user.
- `GET /api/skola/moji-rezultati` — Returns the last 25 saved test attempts for the logged-in user.

---

## 4. Interactive Tests & Progress Tracking (`sections/skola.js`)

- **School levels & regional programs:**
  - Level toggle: **Основна школа (1–8)** | **Средња школа (I–IV)**.
  - Program selector: **Све српске земље (заједно)** (default — also ideal for diaspora), **Србија**, **Република Српска**, **Црна Гора**, **Македонија (Стара Србија)**.
- **4 Original Map-Based Test Modes** (map zoom is never forcibly changed during tests):
  1. **Слијепа карта (`slepa_karta`)**: Switches to clean label-free basemap (`layersVisible = false`), computes exact deviation in meters/km using `Turf.js` (`turf.distance`, `turf.pointToLineDistance`, `turf.booleanPointInPolygon` → `0 m` inside polygons/on rivers), draws deviation line, tracks timer and total deviation.
  2. **Погоди са карте (`pogodi_sa_karte`)**: Displays unlabeled markers/lines/polygons on the clean map; student clicks the matching feature.
  3. **Година ↔ Догађај (`godina_dogadjaj`)**: Bidirectional historical test with Cyrillic/Latin tolerant text matching + quick-choice fallback.
  4. **Хронолошка путања (`hronologija`)**: Displays 4 historical locations on the map; student clicks them from oldest to newest, drawing a timeline path.
- **Dynamic Question Pool:** For topics with >6 items, students can switch between **Брзи тест (6–8, мења питања)** (prioritizing unmastered/missed items) and **Пун тест (сви појмови)**.
- **Progress Tracking:** Threshold **≥ 80%** marks a test as passed (`✓`). Displays per-grade progress bar with *"Следећи неположени →"* jump link, per-topic test badges, grade completion checkmarks, and a collapsible overview across all 12 grades.

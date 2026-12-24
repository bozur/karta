# Podrska (Support) Tab - Feature Documentation

This document describes all features and behaviors of the "podrska" (support) tab for supporting the project (`карта.срб`) through data entry, document uploads, social media sharing, and financial contributions.

**Last Updated:** 2026-12-15  
**Files:** `sections/podrska.html`, `sections/podrska.js`, `sections/urednik.js`, `karta.html`, `karta.js`, `pregled.html`, `js/pregled.js`, `server.js`, `database/create_podrska_uplate_tables.sql`

---

## Overview

The `podrska` tab uses an accordion-style layout matching the `opste` tab, with three collapsible sections (`унос података`, `друштвене мреже`, and `новчана подршка`).

---

## 1. Accordion Structure

- **Collapsible sections** (toggled via Bootstrap 4 `data-toggle="collapse"` with `bi-arrows-expand` icon):
  1. `унос података` (`#podrska_unos_podataka_sadrzaj`) — covers items, events, records/documents, and opinions/ratings.
  2. `друштвене мреже` (`#podrska_drustvene_mreze_sadrzaj`)
  3. `новчана подршка` (`#podrska_novcana_sadrzaj`) — expanded by default; contains domestic/international payment options and a brief overview of what financial support enables.

---

## 2. Social Media Sharing & Map Export (`друштвене мреже`)

Allows users to export the currently visible Leaflet map area directly in platform-ready formats, branded with **`карта.срб`** and the default slogan `"карта кроз векове, изнад митова и легенди"` (or a custom/active-theme caption via `#podrska_mreze_natpis`).

### Supported Export Formats
- **Facebook / Viber / WhatsApp**: `1200×630` PNG (`karta-srb-facebook-viber.png`)
- **Instagram Post**: `1080×1080` PNG (`karta-srb-instagram.png`)
- **Story / TikTok**: `1080×1920` (9:16) PNG (`karta-srb-story-tiktok.png`)
- **TikTok / Reels Video**: `720×1280` (9:16) 10-second silent Ken Burns zoom + pan animation (`MediaRecorder` + `canvas.captureStream(30)`), ready for users to add background music inside TikTok/Instagram.

### Map Rendering Requirements
- All four Mapbox tile layers in `karta.js` use `crossOrigin: 'anonymous'` so map tiles, SVG overlays, marker icons (including weighted `L.divIcon` markers), and marker clusters can be composited cleanly onto an HTML5 Canvas.
- `ucitajSvgKaoSliku()` in `sections/podrska.js` clones Leaflet SVG overlays and strips Leaflet's CSS `transform: translate3d(...)` before rasterizing to Canvas (since `snimiKartuKaoCanvas()` already positions each SVG via `getBoundingClientRect()`), preventing double-offset misalignment of border polygons after panning/centering the map.
- When the right-side panel (`#section-content`) is open on desktop, cropping automatically centers on the visible portion of the map to the left of the panel.

### Interactive Public Share Links (`Јавна веза за групни приказ карте` & Single-Item Share)
Allows logged-in users and editors to share interactive, read-only map previews that guests can open immediately without logging in (with a clear 1-click Google Sign-In CTA to explore the full platform):

1. **Single-Item Signed Public Link (`/p/:temaId/:itemId/:sig`)**:
   - Triggered via **„Подијели ставку као јавну везу за брзи приступ“** inside the point detail sidebar (`karta.js`), with a quick link below opening `Подршка → друштвене мреже` (without toggling the tab closed if already open).
   - Secured with a 10-character HMAC-SHA256 signature (`SHARE_LINK_SECRET` / `SESSION_SECRET`) so guests cannot enumerate other IDs; invalid/tampered links redirect (`302`) to `/`.
   - Opens `pregled.html` + `js/pregled.js` with the map zoomed to the item, an open detail card (full description, source, period, linked record name), and read-only **Мишљења (comments)**.
   - Dynamic Open Graph metadata (`og:title`, `og:description`, and `og:image` served via Mapbox Static Images API at `/api/public/og-image/p/:temaId/:itemId/:sig.jpg`, cached in RAM).

2. **Group / Map-View Public Link (`/s/:slug` and optional `?autoplay=1`)**:
   - Triggered via **„Направи јавну везу за тренутни приказ“** in `Подршка → друштвене мреже` (`sections/podrska.html` / `sections/podrska.js`).
   - **Viewport & Camera Preservation**: Always saves the active map `center` + `zoom` (`view: { lat, lng, zoom }`) so recipients see the exact framed area. The checkbox **„Само тренутно видљиви дио карте (чува зум и област)“** (`#podrska_javni_samo_vidljivo`, checked by default) filters shared items to only those intersecting the visible map bounds.
   - **Automatic Open Graph Map Image**: Automatically captures a `1200×630` JPEG snapshot of the current map (restoring full map first if playback is running), stores it in `javni_prikazi.og_image` in PostgreSQL, and serves it at `/api/public/og-image/s/:slug.jpg` so Viber, Facebook, WhatsApp, and Telegram display the actual map preview.
   - **Chronological Film Playback**: Sets with 2+ dated items display a floating film bar (`Филм / Пауза`, timeline slider, active year, `Све` reset). Point themes step across actual sorted event timestamps (skipping empty centuries); border theme (`ID 6`) uses interval playback with `js/borders.js` dashed internal regions and solid outer outlines; non-border polygons/rivers use standard blue (`#3388ff`) and auto-show centroid icons when `< 36px`. Checking **„Аутоматски покрени филм кроз вријеме при отварању везе“** appends `?autoplay=1`.
   - **User vs. Editor Permissions**:
     - Regular logged-in users: up to **5 public sets per 24h**, capped at `SEARCH_DIRECT_LIMIT` (1,500 approved items), auto-generated safe title (no arbitrary promo text), teaser-only popups (truncated description, no sources), automatically deleted after **90 days** (`cleanupExpiredJavniPrikazi()`).
     - Editors/owners: optional custom title, intro description, custom Latin slug, optional full description/sources (`punOpis`), permanent retention (`is_curated = TRUE`), and inline management list (copy/delete + `👁️ N` view count badge via `/api/urednik/javni-prikazi`).

3. **Security, Caching, View Tracking & Database (`server.js`)**:
   - PostgreSQL table `javni_prikazi` auto-created by `ensureJavniPrikaziSchema()` (columns: `id`, `slug`, `naslov`, `opis`, `tema_id`, `pun_opis`, `aktivan`, `snapshot_json`, `og_image`, `broj_stavki`, `kreirao_id`, `is_curated`, `pregleda`, `poslednji_pregled`, `kreiran`, `azuriran`).
   - `trackPublicSetView(slug, req)` increments `pregleda` and updates `poslednji_pregled` when `GET /api/public/set/:slug` is loaded by a real browser (filtering link-preview/crawler bots and throttling repeats per IP + slug for 5 minutes).
   - `/api/public/*` is whitelisted in the global `/api` auth guard and protected by `publicPreviewLimiter` (60 req / 15 min per IP).
   - Server-side RAM caches: `publicPointCache` (max 500, 10 min TTL), `publicSetCache` (max 200, 10 min TTL), and `publicOgImageCache` (max 40 images, 30 min TTL).
   - Daily `cleanupExpiredJavniPrikazi()` removes expired non-curated sets (`> 90 days`).

- **Quick Share Buttons & Homepage OG Preview**:
  - **Viber**, **WhatsApp**, **Facebook**, and **Подели / Копирај** (uses native `navigator.share` on supported devices, with clipboard fallback). Once a group public link is generated, all four buttons automatically share that interactive link instead of the generic homepage URL.
  - Both `index.html` and `karta.html` include Open Graph and Twitter meta tags pointing to the sunlit homepage preview card `slike/og-preview.jpg` via exact punycode (`https://www.xn--80aa2azak.xn--90a3ac/slike/og-preview.jpg`) for rich link previews on Viber, WhatsApp, Facebook, and Telegram.
  - Social media promo pack includes `slike/mreze/07_Изабери_свој_лик_на_КАРТА_СРБ.png` (`1080×1080` avatar showcase).

---

## 3. Financial Support (`новчана подршка`)

### Payment Tabs (`#podrska_placanje_blok`)

1. **Домаће уплате** (default tab)
   - **Desktop**: Dynamically generates a **National Bank of Serbia (NBS) IPS QR code** (`qrcode-generator` loaded in `karta.html`) labeled *"НБС IPS QR за једнократну уплату"*. Because NBS IPS `K:PR` requires an amount (`I:`), the blurred preview QR uses a neutral placeholder (without personal details) until the user enters an amount or clicks one of the quick-pick chips (`500`, `1.000`, `2.000`, `5.000`). Manual payment details are hidden behind *"Прикажи податке за уплату"* and populated lazily on click.
   - **Mobile**: Shows the amount input and **"Преузми IPS QR код"** button at the top for m-banking gallery import; manual payment slip details (`#podrska_mobile_detalji`) with one-tap Copy buttons are hidden behind *"Прикажи податке за ручну уплату"* and populated lazily on click.
   - **Monthly Standing Order Note**: Highlighted warm box encouraging users to set up a monthly standing order (*месечни трајни налог*) for any amount in their m-banking app, noting they can optionally be listed as a **Добротвор** in `опште → избор подршке`.

2. **Иностране уплате**
   - **Primary**: **Ko-fi** button (`https://ko-fi.com/kartasrb`) with inline Ko-fi SVG icon, recommended for international donations up to ~400 € (card / PayPal; explicitly notes it does not support domestic Serbian payments per NBS/PayPal rules).
   - **Secondary (collapsible)**: Direct international bank transfer (**IBAN / SWIFT**) recommended for amounts over 400 €, populated lazily only when expanded, with one-tap Copy buttons for Beneficiary, IBAN, SWIFT/BIC, and Reference.

### Privacy & Configuration
All payment details are centralized in `PODRSKA_CONFIG` at the top of `sections/podrska.js`:
- Recipient name is stored as character-code arrays (`primalacKod`, `primalacLatinicaKod`) and decoded at runtime only when generating a real QR code or when the user explicitly clicks to reveal manual payment details (preventing plaintext indexing by search engines/scrapers).
- Domestic: `racunPrikaz`, `sifraPlacanja`, `svrhaPrikaz`, `svrhaLatinica`
- International (`inostranstvo`): `kofiUrl`, `iban`, `swift`, `banka`, `svrha`

---

## 4. Gratitude Avatars & Purpose of Support Blocks

- **Automatic Supporter Identification (`username #ID`)**: For logged-in users, `sections/podrska.js` automatically appends `username #ID` to **Сврха уплате** (domestic manual slip), **NBS IPS QR** (ASCII-transliterated, always preserving `#ID` within the 35-character NBS field limit), **IBAN / SWIFT** reference, and the **Ko-fi** guidance note so donations can be matched accurately to user accounts for unlocking avatar tiers.
- **Знак захвалности (`podrska-avatari-kartica`)**: Previews the **Ризница** historical & regional avatar collection (`.webp`, 100 avatars) unlocked by financial support tiers or contributor points, with clickable links to:
  - `опште → избор сарадника` (`#podrska_otvori_saradnike_link` on *"бодовима сарадника"*),
  - `корисник` profile avatar picker (`#podrska_otvori_avatare_link`),
  - `опште → избор подршке` (`#podrska_otvori_izbor_podrske_link`).
- **Шта омогућава ваша подршка (`.podrska-namena-kartica`)**: Public monthly income charts and live progress badges are intentionally omitted so visitors focus on the value and ongoing development of `карта.срб` rather than raw hosting bills. Lists five areas funded by donations:
  1. **Заштита система и података** (`bi-shield-lock`) — security, attack protection, regular backups.
  2. **Рад система** (`bi-hdd-network`) — hosting, database, domain.
  3. **Одржавање садржаја** (`bi-check2-circle`) — verification, approvals, corrections, user support.
  4. **Даљи развој** (`bi-stars`) — new features, themes, continuous improvement.
  5. **Независност** (`bi-compass`) — ad-free operation without sponsor influence.

---

## 5. Private Donation Tracking (Owner Only)

### PostgreSQL Tables
Auto-created on first request by `ensurePodrskaTables(pool)` in `server.js` (SQL also saved in `database/create_podrska_uplate_tables.sql`):
- `podrska_podesavanja (kljuc VARCHAR(100) PRIMARY KEY, vrednost VARCHAR(255), azurirano TIMESTAMP)` — stores `mesecni_troskovi` and `troskovi_odrzavanja`.
- `uplate_mesecne (godina INTEGER, mesec INTEGER, iznos INTEGER, azurirano TIMESTAMP, PRIMARY KEY (godina, mesec))` — stores monthly donation totals in RSD.
- `podrska_dobrotvori (id SERIAL PRIMARY KEY, ime VARCHAR(150), nivo VARCHAR(30), napomena VARCHAR(255), kreirano TIMESTAMP)` — stores opt-in supporters (`zaduzbinar`, `dobrotvor`, `prijatelj`) displayed in `опште → избор подршке` without monetary amounts.

### API Endpoints (`server.js`)
- `GET /api/urednik/uplate` (owner-only) — Returns `{ success, mesecniTroskovi, troskoviOdrzavanja, meseci }` for private tracking in `Уредник → уплате`.
- `POST /api/urednik/uplate` (owner-only) — Updates `mesecniTroskovi`, `troskoviOdrzavanja`, and monthly RSD totals.
- `GET /api/opste/podrska` (public) — Returns `{ success, dobrotvori }` (names, tiers, optional notes; no amounts) for `опште → избор подршке`.
- `POST /api/urednik/dobrotvori` & `DELETE /api/urednik/dobrotvori/:id` (owner-only) — Add/remove opt-in supporters from `Уредник → уплате`.
- `GET /api/urednik/javni-prikazi` & `DELETE /api/urednik/javni-prikazi/:id` (editor-only via `requireUrednikAccess`) — Manage curated public map share sets from the `друштвене мреже` section.

---

## Version History

| Date | Changes | Modified By |
|------|---------|-------------|
| 2025-12-04 | Initial documentation created | AI Assistant |
| 2026-11-22 | Documented accordion layout, NBS IPS QR & Ko-fi/SWIFT payment tabs, 12-month chart, DB/API, and social media map image/video export | AI Assistant |
| 2026-12-05 | Removed public 12-month income chart and header status badge; added "Шта омогућава ваша подршка" block; restricted `GET /api/urednik/uplate` to owner-only for private tracking | AI Assistant |
| 2026-12-15 | Documented 5-item support purpose block, monthly standing order callout, lazy-revealed/encoded recipient name privacy, avatar gratitude links to `опште`, and `requireUrednikAccess` fix on `/api/urednik/javni-prikazi` | AI Assistant |
| 2026-12-15 | Added interactive public share links (`/p/:temaId/:itemId/:sig` with details + comments, `/s/:slug` with viewport/zoom preservation, film playback & `?autoplay=1`, dynamic OG map images, `javni_prikazi` table, RAM caches, and 90-day auto-cleanup of non-curated sets); fixed weighted `L.divIcon` marker capture in `snimiKartuKaoCanvas()` | AI Assistant |
| 2026-12-21 | Added smart logged-in / post-login deep-link redirect (`/?next=...` -> `/karta.html?open=p:...|s:...`, `?preview=1` for guest preview), expired-link notice (`/?veza=istekla`), grouped notification preferences in `Корисник` (including `obavjestenja_nalazi`), weekly evergreen drip `posebni_nalazi` (editor proposals require owner approval) with 1-click HMAC unsubscribe, and persistent Resend daily/monthly quota tracker (`email_dnevni_brojac`) in `Уредник → посебни налази` | AI Assistant |
| 2026-12-15 | Added view counter (`pregleda`, `poslednji_pregled`) on `javni_prikazi` via `GET /api/public/set/:slug` (bot-filtered, 5-min IP+slug throttled) and displayed `👁️ N` badge in the editor list (`#podrska_urednik_prikazi_lista`) | AI Assistant |
| 2026-12-15 | Documented automatic `username #ID` payment identification (NBS IPS QR 35-char ASCII, manual slip, SWIFT, Ko-fi), **Ризница** naming (100 WebP avatars), homepage OG preview (`slike/og-preview.jpg` with punycode), and `07_Изабери_свој_лик_на_КАРТА_СРБ.png` promo collage | AI Assistant |

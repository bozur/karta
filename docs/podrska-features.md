# Podrska (Support) Tab - Feature Documentation

This document describes all features and behaviors of the "podrska" (support) tab for supporting the project (`карта.срб`) through data entry, document uploads, social media sharing, and financial contributions.

**Last Updated:** 2026-12-05  
**Files:** `sections/podrska.html`, `sections/podrska.js`, `sections/urednik.js`, `karta.html`, `karta.js`, `server.js`, `database/create_podrska_uplate_tables.sql`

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
- All four Mapbox tile layers in `karta.js` use `crossOrigin: 'anonymous'` so map tiles, SVG overlays, marker icons, and marker clusters can be composited cleanly onto an HTML5 Canvas.
- When the right-side panel (`#section-content`) is open on desktop, cropping automatically centers on the visible portion of the map to the left of the panel.

### Quick Share Buttons
- **Viber**, **WhatsApp**, **Facebook**, and **Подели / Копирај** (uses native `navigator.share` on supported devices, with clipboard fallback).

---

## 3. Financial Support (`новчана подршка`)

### Payment Tabs (`#podrska_placanje_blok`)

1. **Домаће уплате** (default tab)
   - **Desktop**: Dynamically generates a **National Bank of Serbia (NBS) IPS QR code** (`qrcode-generator` loaded in `karta.html`) using Latin ASCII text (`Bozur Vujicic`, `podrska za razvoj karta.srb`, payment code `289`, and 18-digit account auto-formatted from `racunPrikaz`). Because NBS IPS `K:PR` requires an amount (`I:`), the QR code is blurred with a prompt until the user enters an amount or clicks one of the quick-pick chips (`500`, `1.000`, `2.000`, `5.000`), plus a toggle link to view manual payment details.
   - **Mobile**: Automatically displays formatted payment slip details with one-tap Copy buttons (copying Latin text without diacritics for banking app compatibility) and an inline amount input next to **"Преузми IPS QR код"** for m-banking gallery import, plus a toggle to view the QR code directly.

2. **Иностране уплате**
   - **Primary**: **Ko-fi** button (`https://ko-fi.com/kartasrb`) with inline Ko-fi SVG icon, recommended for international donations up to ~400 € (card / PayPal; explicitly notes it does not support domestic Serbian payments per NBS/PayPal rules).
   - **Secondary (collapsible)**: Direct international bank transfer (**IBAN / SWIFT**) recommended for amounts over 400 €, with one-tap Copy buttons for Beneficiary, IBAN, SWIFT/BIC, and Reference.

### Configuration
All payment details are centralized in `PODRSKA_CONFIG` at the top of `sections/podrska.js`:
- Domestic: `primalac`, `primalacLatinica`, `racunPrikaz`, `sifraPlacanja`, `svrhaPrikaz`, `svrhaLatinica`
- International (`inostranstvo`): `kofiUrl`, `primalac`, `iban`, `swift`, `banka`, `svrha`

---

## 4. Purpose of Support Block (`Шта омогућава ваша подршка`)

- Public monthly income charts and live progress badges are intentionally omitted so visitors focus on the value and ongoing development of `карта.срб` rather than raw hosting bills.
- Below the payment card, `.podrska-namena-kartica` lists four areas funded by donations: system operation (hosting, database, domain, backups), content maintenance (verification, approvals, corrections, user support), further development, and independence (ad-free operation).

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

---

## Version History

| Date | Changes | Modified By |
|------|---------|-------------|
| 2025-12-04 | Initial documentation created | AI Assistant |
| 2026-11-22 | Documented accordion layout, NBS IPS QR & Ko-fi/SWIFT payment tabs, 12-month chart, DB/API, and social media map image/video export | AI Assistant |
| 2026-12-05 | Removed public 12-month income chart and header status badge; added "Шта омогућава ваша подршка" block; restricted `GET /api/urednik/uplate` to owner-only for private tracking | AI Assistant |

# Teme (Themes) Tab - Feature Documentation

This document describes all features and behaviors of the "teme" (themes) tab for searching, displaying, and managing map markers by theme categories.

**Last Updated:** 2026-12-15  
**Files:** `sections/teme.html`, `sections/teme.js`, `js/borders.js`, `karta.js`, `db.js`, `server.js`, `database/postgresql_schema.sql`

---

## Overview

The teme tab allows users to select a theme/category, then search for map markers using hierarchical filters. It results in GeoJSON markers with custom icons. Key features include a completely dynamic "Novo" (Insert) section for proposing new data via map drawing, integration with "Dogadjaji" (Events) for temporal context, and strict state management to prevent data loss during theme switching.

---

## 1. Database Schema

### Table: `teme`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | SERIAL / INT | PRIMARY KEY | Unique theme identifier |
| `naziv` | VARCHAR(100) | NOT NULL, UNIQUE | Theme name |
| `opis` | TEXT | NULL | Theme explanation shown in "појашњење за изабрану тему" |
| `zakljucano` | BOOLEAN | NOT NULL, DEFAULT FALSE | Locks new item proposals for this theme |
| `vaznost` | SMALLINT | NOT NULL, DEFAULT 0 | Manual editorial importance level (`0`–`2`, shown as `🙏` / `🙏🙏`) |
| `aktuelnost` | SMALLINT | NOT NULL, DEFAULT 0 | Manual editorial hotness/activity level (`0`–`2`, shown as `🔥` / `🔥🔥`) |

**Index:** `idx_naziv` on `naziv`

### Table: `teme_opcije`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | INT | PRIMARY KEY, IDENTITY(1,1) | Unique option identifier |
| `tema_id` | INT | NOT NULL, FK → `teme.id` | Theme this option belongs to |
| `tip` | NVARCHAR(20) | NOT NULL, CHECK IN ('razred', 'vrsta', 'podvrsta') | Option type |
| `redosled` | INT | NOT NULL | Order/position in dropdown (0-based index) |
| `vrednost` | NVARCHAR(100) | NOT NULL | The actual option value/text |
| `boja` | VARCHAR(20) | NULL | Optional hex color per option (used by border theme `vrsta`; preserved on theme updates) |

### Table: `Table_{tema_id}`

**Dynamic tables** for each theme (`table_1`, `table_2`, ... — including all newly created themes) containing actual map data:

| Column | Type | Description |
|--------|------|-------------|
| id | SERIAL | Primary key |
| vrsta | VARCHAR(2) | Type code |
| podvrsta | VARCHAR(2) | Subtype code |
| razred | VARCHAR(2) | Class code |
| prostorno | TEXT | Spatial data (WKT/legacy geometry) |
| tacke | TEXT | GeoJSON coordinates array (`[lng, lat]`, etc.) |
| tacke0 | VARCHAR(4000) | GeoJSON geometry type (`Point`, `LineString`, `Polygon`) |
| min_lat | DOUBLE PRECISION | Minimum latitude of feature bounding box (auto-populated) |
| max_lat | DOUBLE PRECISION | Maximum latitude of feature bounding box (auto-populated) |
| min_lng | DOUBLE PRECISION | Minimum longitude of feature bounding box (auto-populated) |
| max_lng | DOUBLE PRECISION | Maximum longitude of feature bounding box (auto-populated) |
| broj | INTEGER | Weight/count per item (NOT NULL DEFAULT 1; used when `teme.koristi_broj = true`) |
| vrijeme0 | TIMESTAMP | Start time |
| vrijeme1 | TIMESTAMP | End time |
| opis | VARCHAR(255) | Description |
| izvor | VARCHAR(255) | Source |
| dodao | INTEGER | User ID who created |
| dodao_vrijeme | TIMESTAMP | Creation timestamp |
| izmjenio | INTEGER | User ID who modified |
| izmjenio_vrijeme | TIMESTAMP | Modification timestamp |
| zapis | INTEGER | Reference to zapisi |
| stanje | VARCHAR(2) | Approval status: '0' = pending, '1' = approved |

**Spatial Index:** Partial composite B-tree index `idx_table_{tema_id}_bbox_approved` on `(min_lat, max_lat, min_lng, max_lng) WHERE stanje = '1'`, automatically verified/migrated on startup in `db.js` and created for every new theme.

---

## 2. Theme Selection

### Theme Dropdown
**Element:** `#teme_izbor`  
**Default Option:** "изабери:" (value = "0")

### Behavior
1. **Loading:** Fetches themes from `/api/v2/themes` on load (with `cache: 'no-store'`).
2. **Option Indicators:** Standard `<option>` labels show:
    - `🔒` prefix before the theme name when `zakljucano` is true.
    - `🔥` / `🔥🔥` suffix after the name when `aktuelnost` is `1` / `2`.
    - `🙏` / `🙏🙏` suffix after the name when `vaznost` is `1` / `2`.
3. **Persistence:** Selected theme ID is stored in `window.lastSelectedTeme`.
4. **Blocking:** If the user attempts to change the theme while there are unsaved rows in the "Novo" section:
    - The change is **blocked**.
    - The dropdown visually reverts to the previous selection.
    - An alert appears: "Нова претрага нија могућа док постоје приједлози за унос у дијелу 'ново'".
    - The alert auto-hides after 3 seconds.

---

## 3. Layer Visibility Toggle

### Checkbox Control
**Element:** `#switch_slojevi` ("слојеви")
- **Checked:** Default map styles (Standard/Satellite). `window.layersVisible = true`.
- **Unchecked:** Clean map styles (No roads/labels). `window.layersVisible = false`.

---

## 4. Search Functionality

### Dynamic Form Loading
**Function:** `loadTemeContent(valueSelected)`
- Injects `teme.html` template.
- Populates dropdowns (razred, vrsta, podvrsta) from `/api/v2/theme-options/:id`.

### Search Blocking
- Similar to theme selection, **searching is blocked** if there are unsaved rows in the "Novo" section.
- Displays the same blocking alert message to prevent data loss.

---

## 5. Map Search

### Form Fields
- **Разред/Врста/Подврста:** Dropdowns populated dynamically.
- **Просторно/Временски:** Accuracy toggles.
- **Извор:** Source filter.
- **Опис:** Text search (full row).
- **Почетак/Крај (од/до):** Time span range (also triggers Events search).

### Behavior
- **API:** POST `/api/search`
- **Universal Threshold (1,500 items):**
  - **≤ 1,500 matching items:** Returns all matching items directly as a GeoJSON `FeatureCollection` (`mode: 'features'`, `viewportMode: false`).
  - **> 1,500 matching items:** Automatically switches to **bbox + server-side grid clustering** (`viewportMode: true`) for speed and anti-scraping protection:
    - When > 1,500 items fall inside the current visible viewport (`bbox`), the server returns only aggregated cluster markers (`mode: 'clusters'`) with `{ count, lat, lng, south, west, north, east }` — no raw coordinates or item IDs.
    - Clicking a cluster zooms into its bounding box.
    - Panning or zooming automatically refreshes the visible viewport (debounced 350ms, aborting stale requests). Once ≤ 1,500 items are in view, individual clickable markers/geometries are returned (`mode: 'features'`).
- **„Све“ (`#teme_prikazi_sve_checkbox`):**
  - Located next to „скупи“ (`#gr_cluster_checkbox`) in the Teme tab.
  - Visible **only** to the owner (all themes) or an editor assigned to the selected theme; unchecked by default.
  - Strictly verified on the server (`perms.canModerateTema(tabela)`); unauthorized `showAll` requests are ignored.
- **Icons & Magnitude (`koristi_broj`):** Uses `window.createIcon(r, tabela, broj)` to generate theme-specific markers (`ikone/{tema}/{razred}.png`). Themes with `koristi_broj = true` (currently Themes **4** „логори за Србе“, **5** „страдања Срба“, and **14** „србске битке“, configurable in Уредник → нова тема) use high-resolution **`128×148`** icons so scaled markers stay sharp. Items with `broj > 1` render with a logarithmically scaled razred icon, tiered halo/badge, and magnitude-based `zIndexOffset` (so major sites sit above nearby smaller markers), while both server-side and client-side clusters sum `broj` (`SUM(broj)`). For Theme 4 (`логори за Србе`), `broj` stores the upper estimate of inmates with a steep curve (`30`–`1,000,000`), and `db.js` ensures the extra razred options `7: аустроугарски`, `8: маџарски`, and `9: муслимански` plus `koristi_broj = true`.
- **Small Polygon Helper Marker:** When a `Polygon` / `MultiPolygon` (outside border theme `6`) is smaller than `36px` on screen, `onEachFeature` displays a centroid `helperMarker` using `window.createIcon(r, tabela, broj)` (including the `broj` badge and `zIndexOffset`) and automatically hides the marker once zoomed in enough to view the polygon clearly (`≥ 36px`). Input forms („ново“ row + map popup) and point details display the `број` field only for themes with `koristi_broj = true`.
- **Events:** Automatically triggers `searchDogadjajiForTeme(od, do)` to find overlapping events.

---

## 6. Map Markers & Popups

### Markers
- **Icons:** Dynamic based on `tema_id` and `razred`.
- **Global Access:** `createIcon` and `onEachFeature` are globally exposed in `karta.js` to ensure consistent rendering.

### Popups
- **Layout:**
    - Clean design with minimal padding.
    - **Header:** Link icon to details (`pointinfo`).
    - **Fields:** Razred, Vrsta, Podvrsta (Dropdowns), Opis, Izvor.
    - **Time:** `Pocetak` and `Kraj` fields are stacked vertically (separate rows) to fit narrow popup width.
    - **Zapis:** Dropdown synced with theme.
- **Data Binding:**
    - **Two-Way Sync:** Changes in the popup immediately reflect in the corresponding "Novo" sidebar row, and vice-versa.
    - **Focus Sync:** Clicking "Иди на ред" in the popup scrolls the sidebar to the relevant row.

---

## 7. Insert (Novo) Section & Drawing Tools

### Overview
A dynamic section that allows users to propose new data points, lines, or polygons for the selected theme.

### Drawing Tools
- **Visibility:** "Alat" checkbox appears only after a search is performed.
- **Toggle:** Checking "Alat" enables Leaflet Draw controls.
- **Creation:** Drawing a marker/shape automatically adds a new row to the "Novo" list and `window.temeInsertRows`.

### "Novo" Rows
- **Dynamic List:** Rows appear in `#teme_insert_rows_container`.
- **Fields per Row:**
    - Opis (Text)
    - Razred, Vrsta, Podvrsta (Dropdowns - synced with search options)
    - Pocetak, Kraj (Datetime-local)
    - Izvor (Text)
    - Zapis (Dropdown - Filtered by current theme)
- **Zapis Filtering:**
    - The "Zapis" dropdown fetches data from `/api/zapisi/search` filtering strictly by `tema_id`.
    - If no records match, shows "нема записа".
- **Interaction:**
    - **Focus:** Clicking a row input highlights the map object (yellow halo) and opens its popup.
    - **Deletion:** Clicking the red "x" removes the row **and** the map object. It also **force-closes** the popup to prevent ghost UI.

### State Persistence
- **Variable:** `window.temeInsertRows` stores all geometry and data.
- **Tab Switching:** Data persists when navigating away from and back to the Teme tab.

---

## 8. Events Integration

### Overview
The Teme tab automatically searches for and displays "Dogadjaji" (Events) that overlap with the selected time span (`od` - `do`).

### UI
- **Section:** Collapsible "Догађаји" section below the map/search tools. Results are loaded in the background after a search, and the section **remains collapsed** until the user manually expands it.
- **Hide-on-Map Control:** Header includes a synchronized „сакриј са карте“ button (`#teme_clear_dogadjaji_btn`) that appears whenever event markers are shown on the map and calls `window.hideAllDogadjajiOnMap()` to remove them and close `#dogadjaj_layer`.
- **Results:** Compact table matching the `Догађаји` tab layout — all cells top-aligned (`vertical-align: top`), minimal width (`width: 1%; white-space: nowrap;`) for the ID and Geo-icon columns, and full remaining width for the description.
- **Interaction:** Clicking an event opens its detailed view and pans to its marker (loading `dogadjaji.js` dynamically if needed).
- **Playback Integration (`прикажи као снимак`):**
  - Includes an opt-in checkbox `прикажи и догађаје` (`#playback_show_dogadjaji_checkbox`), **unchecked by default**.
  - When unchecked, playback renders only theme items without automatically opening `#dogadjaj_layer` or placing event markers.
  - When checked, overlapping events are shown via `window.viewDogadjaj(id, { panTo: false })` (top-center detail layer + map marker without changing map centering). Unchecking mid-playback immediately closes the active event layer and removes its marker.

---

## 9. Sidebar Panel (Details)

Displays full details when a search result marker key (anchored link) is clicked. Uses `pointinfo` attribute to fetch data from `/api/points/:id`.

---

## 10. Border Theme (`границе`, Theme ID 6)

All specialized border behaviors are strictly isolated via `window.isBorderTheme(tabela)` in `js/borders.js` (currently `BORDER_THEME_IDS = ['6']`), leaving all point/event themes unchanged.

### Semantic Structure (`teme_opcije` for Theme 6)
- **`razred`** (polity level): `царевина`, `краљевина`, `кнежевина`, `деспотовина`, `војводство`, `бановина`, `република`, `област`.
- **`vrsta`** (sovereign polity / color): `Србска`, `Римска`, `Турска`, `Бугарска`, `Угарска`, `Аустријска`, `Млетачка`, `Немачка`, `Руска`, `Француска`, `Грчка`, `Румунија`, `Остало` — each stores an optional hex color in `teme_opcije.boja` (returned by `GET /api/v2/theme-options/:id` under `colors`), with a deterministic Golden Angle HSL fallback for any newly added polity.
- **`podvrsta`** (hierarchical status): `самостална`, `вазална` (colored by its suzerain's `vrsta`), `у саставу` (internal subdivision/province).

### Cartographic Rendering & Interaction (`js/borders.js`)
- **Stacked transparency (3–4 layers):** Low fill opacities (`0.20` sovereign, `0.11` vassal, `0.06–0.09` subdivision) keep underlying map geography legible.
- **Unified solid outer outlines:** `renderBorderOuterOutlines()` merges touching polygons of the same `vrsta` using `turf.union` to draw one crisp solid outer border (`weight: 2.8`), while sovereign cores use `stroke: false` so internal boundaries with vassals (`dashArray: '6, 5'`) and subdivisions (`dashArray: '2, 4'` / `'4, 4'`) render cleanly without overlapping solid strokes.
- **Z-order & hover:** `sortGeoJSONFeatures()` orders `самостална` bottom → `вазална` middle → `у саставу` top (and largest to smallest within each rank). Hovering a sovereign state highlights the entire realm (core + vassals of the same `vrsta`); hovering a vassal or subdivision highlights only that entity with its own tooltip and popup.
- **Dynamic legend:** `updateBorderLegend()` displays a bottom-left legend showing the three border line styles and only the polities (`vrsta`) currently visible on screen (removed automatically on theme switch).

### Editorial Lock & Overlap-Avoidance Drawing
- **Locking (`zakljucano = TRUE`):** Regular users cannot submit border polygons (they submit reference maps via email or `Записи`), while the owner and editors assigned to the theme can still insert (`canCurrentUserShowAll` / `perms.canModerateTema`).
- **„Избјегни преклапање“ (`#teme_avoid_overlap_checkbox`):** Visible only for border themes alongside `алат`. Uses `turf.difference` (`clipBorderOverlaps()`) against currently visible `самостална` and `вазална` borders (same time slice) both on `draw:created.teme` (with `minZoom = 4` instead of `13`) and on `draw:edited` save, rebuilding a clean `L.polygon` without duplicate closing points so Leaflet.Draw vertex editing stays fully functional.

### Temporal Search, Clean Single-Year Preview & Playback
- **Interval overlap search (`POST /api/search`):** For Theme 6, `od`/`do` uses `(vrijeme1 IS NULL OR vrijeme1 >= @od)` and `(vrijeme0 IS NULL OR vrijeme0 <= @do)` and includes `opis` in `properties.o`.
- **No multi-century stacking:** After clicking `тражи` on Theme 6, `initBorderTimelinePreview()` renders a single clean point-in-time snapshot (`vrijeme0 <= t < vrijeme1`) and opens `#playback_info_layer` in paused mode with a timeline scrubber (`#playback_scrubber`), speed selector (`0.5s / 1s / 2s / 3s`), and `HistoricalDate` BC/AD support.
- **Date clamping:** `clampBorderTimeRange()` clamps both `calculatePlaybackRange()` and the timeline scrubber to the user's searched `[od, do]` range so polities never disappear by scrubbing past the searched end date.
- **GeoJSON Import Tools:** `data/import6_granice.js` imports GeoJSON `Polygon`/`MultiPolygon` sets into `table_6` (with `--dry-run` validation and automatic bbox calculation); `data/build_granice_1331_1355.js` builds topologically exact, Natural Earth 50m coastline-clipped borders via PostGIS.

---

## 11. API Endpoints Summary

- **GET `/api/v2/themes`**: List of themes.
- **GET `/api/v2/theme-options/:id`**: Options for a theme.
- **POST `/api/search`**: Main map search.
- **POST `/api/zapisi/search`**: Search for Zapis records (used for dropdown filtering).
- **POST `/api/dogadjaji/search`**: Search for overlapping events.

---

## 11. Critical Behaviors

### Blocking Logic
To prevent data loss, the system **strictly blocks** the following actions if `window.temeInsertRows` is not empty:
1.  Changing the Theme via dropdown.
2.  Submitting a new Search.

**User Feedback:** The UI shows a blocking alert ("Нова претрага нија могућа...") which clears after 3 seconds.

### State Consistency
- **`window.tabela`**: Strictly synchronized with `window.lastSelectedTeme` before any search/map operation.
- **Map Objects**: Markers and Popups use the global `window.tabela` to ensure they render with the correct context (icons/labels) even if specific local variables are stale.

---

## 12. Global Variables

| Variable | Scope | Purpose |
|----------|-------|---------|
| `window.lastSelectedTeme` | Global | Persists selected theme ID. |
| `window.temeInsertRows` | Global | Array of pending insert objects {geometry, layer, data}. |
| `window.temeState` | Global | Stores search results and time span for persistence. |
| `window.tabela` | Global | Active theme ID used by map renderers. |
| `window.createIcon` | Global | Helper to create theme-specific Leaflet icons. |
| `window.onEachFeature` | Global | Helper to bind popups to features. |

---

## 13. File Structure

```
sections/
  teme.html       - HTML template
  teme.js         - Logic: Search, Drawing, Sync, Persistence
  
docs/
  teme-features.md - This documentation
```

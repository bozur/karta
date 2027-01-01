# Korisnik (User Profile) Tab - Feature Documentation

This document describes all features and behaviors of the "korisnik" (user profile) tab for viewing and editing user information.

**Last Updated:** 2027-01-01  
**Files:** `sections/korisnik.html`, `sections/korisnik.js`, `js/moja-karta.js`, `karta.html`, `karta.js`, `css/custom.css`, `js/jquery-comments.js`, `server.js`, `slike/avatari/kolekcija/catalog.json`

---

## Overview

The korisnik tab allows logged-in users to view their profile statistics and edit their personal information including name, email, profile picture URL, and password. The system includes comprehensive validation, password strength requirements, and real-time error feedback.

---

## 1. Database Schema

### Table: `korisnik`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | INT | PRIMARY KEY, IDENTITY(1,1) | Unique user identifier |
| `ime` | NVARCHAR(20) | NULL | First name (4-20 chars) |
| `prezime` | NVARCHAR(20) | NULL | Last name (4-20 chars) |
| `korisnik` | NVARCHAR(20) | NULL | Username (4-20 chars) |
| `eposta` | NVARCHAR(50) | NOT NULL, UNIQUE | Email address (7-50 chars) |
| `lozinka` | NVARCHAR(255) | NULL | Bcrypt hashed password (NULL for Google-only users) |
| `google_id` | VARCHAR(255) | NULL, UNIQUE | Google OAuth 2.0 unique subject identifier |
| `slika_url` | NVARCHAR(255) | NULL | Profile picture URL (min 5 chars) |
| `pristup0` | DATETIME2 | NULL | First login timestamp |
| `pristup1` | DATETIME2 | NULL | Last login timestamp |
| `brojac_pristupa` | INT | DEFAULT 0 | Total login count |
| `moze_ucitati` | BIT | DEFAULT 0 | Upload permission flag |
| `nivo_podrske` | VARCHAR(30) | NULL | Support tier (`prijatelj`, `dobrotvor`, `zaduzbinar`), auto-added by `server.js` |
| `obavjestenja_nalazi` | SMALLINT | NOT NULL DEFAULT 1 | Opt-in for weekly special findings & map displays (Push + email), auto-added by `server.js` |
| `poslednji_nalaz_poslat` | TIMESTAMPTZ | NULL | Timestamp of the last weekly special finding delivered to the user, auto-added by `server.js` |

---

## 2. User Information Display

### Title Display

**Element:** `#user-display`  
**Priority:** Username > Email > "Корисник"  
**Format:** Plain text next to "Корисник" title

### Statistics Panel ("Преглед")

**Container:** Two-column responsive card grid (`.korisnik-pregled-grid`, collapses to 1 column below `480px`) combining **"Мој налог"** and **"Од посљедње посјете"** into a single accordion section (`#korisnik_pregled_podaci`) styled consistently with other tabs (`#f8f9fa` card, `#dee2e6` border, `3px solid #f5a615` left accent).

| Column | Field | Element ID | Source |
|--------|-------|-----------|--------|
| Мој налог | Прва посјета | `#first-visit` | `pristup0` |
| Мој налог | Посљедња посјета | `#last-visit` | `pristup1` |
| Мој налог | Број пријава | `#login-count` | `brojac_pristupa` |
| Мој налог | Ставки / Догађаја / Записа | `#items-count`, `#events-count`, `#records-count` | User contributions |
| Мој налог | Бодови сарадника / Подршка | `#user-points-count`, `#user-support-label` | Points & support tier |
| Од посљедње посјете | Новости / Тема / Ставки / Догађаја / Записа | `#news-since-last`, `#topics-since-last`, `#items-since-last`, `#events-since-last`, `#records-since-last` | Site delta since `pristup1` |

### Activity Panel ("Од посљедње посјете")

**Container:** Gray background box with rounded corners

| Field | Element ID | Description |
|-------|-----------|-------------|
| Новости | `#news-since-last` | (Placeholder - not implemented) |
| Тема | `#topics-since-last` | (Placeholder - not implemented) |
| Ставки | `#items-since-last` | (Placeholder - not implemented) |
| Записа | `#records-since-last` | (Placeholder - not implemented) |
| Примједби | `#comments-since-last` | (Placeholder - not implemented) |

**Note:** Activity tracking fields are UI placeholders for future implementation.

---

## 3. Edit Profile Form

### Collapsible Section

**Toggle Element:** `#korisnik_izmjeni`  
**Label:** "промјена корисничких података" with expand icon (collapsed by default; positioned above **моје карте**)  
**Content:** `#korisnik_izmjeni_podaci` (Bootstrap collapse)

### Form Fields

| Field | ID | Type | Required | Validation |
|-------|-----|------|----------|------------|
| Име | `edit_ime` | Text | No | 4-20 chars (if provided) |
| Презиме | `edit_prezime` | Text | No | 4-20 chars (if provided) |
| Корисник | `edit_korisnik` | Text | No | 4-20 chars (if provided) |
| Е-пошта | `edit_eposta` | Email | **Yes** | 7-50 chars, valid email format |
| Слика УРЛ | `edit_slika_url` | Text | No | Min 5 chars (if provided) |
| Лозинка | `edit_lozinka` | Password | **Yes** | Current password for verification |
| Нова лозинка | `edit_nova_lozinka` | Password | No | 7-50 chars, strength requirements |
| Поново нова лозинка | `edit_potvrdi_lozinka` | Password | No | Must match nova_lozinka |

### Password Visibility Toggle

**Icons:** Bootstrap Icons `bi-eye` / `bi-eye-slash`  
**Behavior:** Click to toggle between password/text input type

**Toggle Elements:**
- `#toggle_lozinka` - Current password
- `#toggle_nova_lozinka` - New password
- `#toggle_potvrdi_lozinka` - Confirm new password

---

## 4. Validation Rules

### Email Validation

**Regex:** `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`

**Trigger:** On blur and on form submit  
**Error Message:** "неисправна е-пошта"  
**Visual:** Red border on field

### Password Strength Requirements

**Function:** `validatePasswordStrength(password)`

**Requirements:**
- Minimum 7 characters
- Maximum 50 characters
- At least one number (0-9)
- At least one capital letter (A-Z)
- At least one special character: `!@#$%^&*()_+-=[]{}`;':"\\|,.<>/?`

**Error Message:** "лозинка је преслаба (мин. 7 карактера, број, велико слово, специјални карактер)"

### Password Confirmation

**Validation:** `nova_lozinka` must equal `potvrdi_lozinka`

**Trigger:** On blur of confirm field and on form submit  
**Error Message:** "нова лозинка мора да буде иста у оба поља"  
**Visual:** Red border on both password fields

### Required Fields

**Mandatory:**
- `eposta` - Email address
- `lozinka` - Current password (for verification)

**Error Messages:**
- Both missing: "лозинка/е-пошта су обавезни"
- Email missing: "е-пошта је обавезно поље"
- Password missing: "лозинка је обавезно поље"

---

## 5. Form Submission

### API Endpoint

**Endpoint:** `/api/user/update`  
**Method:** PUT  
**Content-Type:** `application/json`

### Request Payload

```json
{
  "ime": "First Name",
  "prezime": "Last Name",
  "korisnik": "username",
  "eposta": "email@example.com",
  "slika_url": "https://example.com/image.jpg",
  "lozinka": "current_password",
  "nova_lozinka": "new_password"
}
```

**Note:** `null` sent for empty optional fields

### Server-Side Validation

1. **Authentication check** - User must be logged in
2. **Current password verification** - Bcrypt compare
3. **Email format validation** - Regex check
4. **Email uniqueness check** - Must not be used by another user
5. **New password hashing** - Bcrypt with salt rounds = 10

### Response Handling

**Success (200):**
```json
{
  "success": true,
  "message": "Подаци су успјешно ажурирани"
}
```

**Actions:**
- Show success message (green, 3 seconds)
- Clear password fields
- Reload user info from server
- Update cached data in `window.korisnikUserData`
- Update session data if email/username changed

**Error (400/401/409/500):**
```json
{
  "error": "Error message in Serbian"
}
```

**Actions:**
- Show error message in `#form_error` div
- Keep form data intact
- Re-enable submit button

---

## 6. Error Display

### Error Element

**ID:** `#form_error`  
**Default Color:** Orange  
**Success Color:** Green  
**Display:** Hidden by default, shown on validation errors

### Field Error Styling

**Visual:** Red border on invalid fields  
**Clearing:** Automatically cleared on input/blur

### Real-Time Validation

**Email:**
- Validated on blur
- Error cleared on input

**Password Confirmation:**
- Validated on blur of confirm field
- Error cleared on input of either password field

---

## 7. Data Persistence

### Global Cache

**Variable:** `window.korisnikUserData`  
**Purpose:** Persist user data across tab switches  
**Scope:** Window-level (survives section navigation)

### Cache Behavior

**On first load:**
- Fetch from `/api/user-info`
- Store in `window.korisnikUserData`
- Populate display and form

**On subsequent loads:**
- Check if cache exists
- Use cached data if available
- Skip API call for faster display

**On successful update:**
- Refresh cache from server
- Update display with new data

---

## 8. API Endpoints

### GET /api/user-info

**Authentication:** Required (session-based)

**Response:**
```json
{
  "user": {
    "id": 1,
    "ime": "First",
    "prezime": "Last",
    "username": "user123",
    "email": "user@example.com",
    "slika_url": "https://example.com/pic.jpg",
    "pristup0": "2025-01-01T10:00:00.000Z",
    "pristup1": "2025-12-04T12:00:00.000Z",
    "brojac_pristupa": 42
  }
}
```

**Errors:**
- 401: Not authenticated
- 404: User not found
- 500: Internal server error

### PUT /api/user/update

**Authentication:** Required (session-based)

**Request:** See section 5

**Response:** See section 5

**Errors:**
- 400: Validation error (missing fields, invalid format)
- 401: Invalid current password
- 409: Email already in use by another user
- 500: Internal server error

---

## 9. Initialization

### On Document Ready:
- Call `initKorisnikSection()`

### On Section Load (if already loaded):
- Calls `initKorisnikSection()` via section reload

### Initialization Steps:
1. Check for cached user data in `window.korisnikUserData`
2. If cached: Restore display from cache
3. If not cached: Fetch from `/api/user-info`
4. Populate form fields with user data
5. Attach event handlers:
   - Password visibility toggles
   - Email validation (blur/input)
   - Password confirmation validation (blur/input)
   - Form submission

---

## 10. Date/Time Formatting

**Function:** `formatDate(dateString)`

**Input:** ISO 8601 datetime string  
**Output:** `DD.MM.YYYY HH:MM`  
**Example:** `04.12.2025 15:30`

**Fallback:** Returns `-` if date is null/undefined

---

## 11. Critical Behaviors Summary

### ✅ DO:
- Require current password for any profile update
- Validate email format on both client and server
- Enforce password strength requirements for new passwords
- Hash passwords with bcrypt before storing
- Clear password fields after successful update
- Show success message for 3 seconds then hide
- Cache user data for faster subsequent loads
- Update session if email/username changes
- Prioritize username over email in display

### ❌ DON'T:
- Don't allow updates without current password verification
- Don't accept weak passwords (enforce strength rules)
- Don't allow duplicate email addresses
- Don't show passwords in plain text by default
- Don't lose form data on validation errors
- Don't submit form if validation fails
- Don't forget to re-enable submit button after error
- Don't trust client-side validation alone (validate on server)

---

## 12. Error Messages Reference

| Scenario | Message | Display Location |
|----------|---------|------------------|
| Email and password missing | "лозинка/е-пошта су обавезни" | `#form_error` |
| Email missing | "е-пошта је обавезно поље" | `#form_error` |
| Password missing | "лозинка је обавезно поље" | `#form_error` |
| Invalid email format | "неисправна е-пошта" | `#form_error` |
| Passwords don't match | "нова лозинка мора да буде иста у оба поља" | `#form_error` |
| Weak password | "лозинка је преслаба (мин. 7 карактера, број, велико слово, специјални карактер)" | `#form_error` |
| Update success | "Подаци су успјешно ажурирани" | `#form_error` (green) |
| Wrong current password | "Неисправна лозинка" | `#form_error` |
| Email already exists | "Е-пошта је већ у употреби" | `#form_error` |
| Server error | "Грешка при ажурирању података" | `#form_error` |
| Not authenticated | "Not authenticated" | HTTP 401 |
| User not found | "User not found" | HTTP 404 |

---

## 13. Security Features

### Password Hashing
- **Algorithm:** Bcrypt
- **Salt Rounds:** 10
- **Storage:** Hashed password only (never plain text)

### Authentication
- **Method:** Session-based (`req.session.user`)
- **Verification:** Current password required for updates
- **Session Update:** Email/username changes reflected in session

### Input Validation
- **Client-side:** Real-time validation with visual feedback
- **Server-side:** Comprehensive validation before database update
- **SQL Injection:** Protected by parameterized queries (`mssql` library)

### Email Uniqueness
- **Check:** Query database for existing email (excluding current user)
- **Error:** 409 Conflict if email already in use

---

## 14. UI/UX Features

### Collapsible Form
- **Default State:** Collapsed (hidden)
- **Toggle:** Click "измјени" to expand/collapse
- **Icon:** `bi-arrows-expand` (Bootstrap Icons)

### Password Visibility
- **Icons:** Eye (hidden) / Eye-slash (visible)
- **Toggle:** Click icon to show/hide password
- **Fields:** All three password fields independently toggleable

### Loading Indicator
- **Element:** `#form_izmjeni_cekanje` spinner
- **Visibility:** Hidden by default, shown during submission
- **Button State:** Disabled during submission

### Error Feedback
- **Visual:** Red borders on invalid fields
- **Text:** Error message in orange (errors) or green (success)
- **Clearing:** Automatic on input/blur events

---

## 8. New Features (2025-12-31)

### Unique Username Enforcement

**Backend Validation:**
- Username must be unique across all users
- Check performed before registration and profile update
- Error: "Корисничко име већ постоји"

**Frontend Validation:**
- Real-time availability check on username field blur
- Visual feedback (green checkmark or red X)

### Password Visibility Toggle

**Feature:** Eye icon to show/hide password

**Implementation:**
- Icon: Bootstrap Icons `bi-eye` / `bi-eye-slash`
- Toggle between `type="password"` and `type="text"`
- Applied to all password fields (login, registration, profile edit)

**Location:**
- Login page (`index.html`)
- Registration form
- Profile edit password fields

### New Database Columns

**Counter Fields:**
| Column | Type | Description |
|--------|------|-------------|
| brojac_stavki | INTEGER | Total items inserted (sum of table_1-6) |
| brojac_zapisa | INTEGER | Total records uploaded |
| brojac_dogadjaja | INTEGER | Total events created |
| brojac_primjedbi | INTEGER | Total comments posted |

**Email Preferences:**
| Column | Type | Description |
|--------|------|-------------|
| obavjestenja | BOOLEAN | Email notification opt-in (default: TRUE) |

**Admin Fields:**
| Column | Type | Description |
|--------|------|-------------|
| blokiran | BOOLEAN | User blocked status |
| napomena | TEXT | Admin notes about user |

### Statistics Display Updates

**Enhanced Display:**
- Counter values shown in statistics panel
- Formatted numbers with proper spacing
- Consistent text styling across sections

**Calculation:**
- Counters synchronized via urednik tab
- Updated on record approval/insertion
- Formula: See urednik-features.md for sync logic

---

### Avatar System — Ризница & Основни (`GET /api/avatars`)

The profile edit form includes an always-expanded avatar picker (`#avatar_picker_collapse`) with two tabs plus custom image upload (max 100 KB):

1. **Ризница (`#avatar_tab_kolekcija`)** — Special Serbian historical, regional, spiritual, insurgent, heraldic, and nature collection in **Style B — Књишки гваш (Warm Stylized Storybook Gouache)**:
   - Stored in `slike/avatari/kolekcija/` as transparent `128×128 px` WebP files (~4–7 KB each; served with `maxAge: '7d'` and automatic `.png` → `.webp` fallback for legacy profile URLs) and indexed by `slike/avatari/kolekcija/catalog.json`.
   - **100 avatars** organized into **11 dynamic category filter pills** (`AVATAR_CATEGORY_ORDER` in `sections/korisnik.js`): `Ношње` (14), `Владари` (5), `Устаници` (6), `Духовност` (5), `Занимања` (7), `Личности` (19), `Капе` (10), `Кокарде` (11), `Заставе` (8), `Оружје` (6), `Животиње` (9).
2. **Основни (`#avatar_tab_osnovni`)** — **100 free vector SVG avatars** (`slike/avatari/avatar-01.svg` through `avatar-100.svg`), loaded and numerically sorted dynamically by `GET /api/avatars`.

#### Unlock Tiers & Rings (`getUserAvatarEligibility()` in `server.js`)
Unlocked via **either** contributor points **or** support tier (`korisnik.nivo_podrske`):
- **Tier 0:** 100 basic SVGs + custom upload.
- **Tier 1 (`unlockedTier = 1`):** Unlocks the entire **Ризница** (`≥ 150` points OR `prijatelj`).
- **Tier 2 (`unlockedTier = 2`, `ringType = 'silver'`):** Silver ring + soft silver radial glow (`.avatar-silver-ring` in `css/custom.css`) around *any* chosen avatar (`≥ 500` points OR `dobrotvor`).
- **Tier 3 (`unlockedTier = 3`, `ringType = 'gold'`):** Gold ring + soft gold radial glow (`.avatar-gold-ring` in `css/custom.css`) around *any* chosen avatar (`≥ 1000` points OR `zaduzbinar` OR site owner).

#### Security, Consistency & Live Sync
- **Backend lock enforcement:** `PUT /api/user/update` rejects locked Ризница URLs with `HTTP 403` and normalizes legacy `.png` collection URLs to `.webp`.
- **Username uniqueness:** `POST /api/user/check-username` and `PUT /api/user/update` enforce trimmed, case-insensitive uniqueness (`LOWER(TRIM(korisnik)) = LOWER(@username)`).
- **Live comment & profile sync:** Saving a profile updates `window.currentUserProfilePic` and `window.currentUserAvatarRing` immediately; `GET /api/comments` joins live `k.slika_url` and `avatar_ring` so all past and new comments reflect the user's current avatar and silver/gold ring (`js/jquery-comments.js`).
- **Contributor progress display:** Profile header shows live contributor points (`#user-points-count`), active support tier (`#user-support-label`), locked-avatar progress bar (`#avatar_locked_info`), and quick links to `Подршка` and `Опште`.

---

### Моје карте — Personal Maps, Custom Home View, Basemaps & Film (`js/moja-karta.js`)

The bottom-most accordion section in `sections/korisnik.html` (`#korisnik_mojakarta` / `#korisnik_mojakarta_podaci`, **initially open** `collapse show`) provides a private workspace for each user, independent of editor-curated public themes.

#### Database Schema (`korisnik_moja_karta`, auto-created in `server.js`)
| Column | Type | Description |
|--------|------|-------------|
| `korisnik_id` | `INTEGER PRIMARY KEY` | FK to `korisnik(id) ON DELETE CASCADE` |
| `home_view` | `JSONB` | `{ enabled, lat, lng, zoom, basemap, layersVisible, autoOpenMapId }` |
| `maps` | `JSONB` | Array of named personal maps `[{ id, name, template, color, view, features: [...] }]` |
| `updated_at` | `TIMESTAMPTZ` | Last modification timestamp |

Each GeoJSON feature in `maps[].features` stores `properties: { id, title, description, datum0, datum1, color, icon }` and supports `Point`, `LineString`, `MultiLineString`, `Polygon`, and `MultiPolygon`.

#### API Endpoints (`server.js`)
- `GET /api/user/my-maps` — Returns `{ home_view, maps, quota }` for the authenticated user (`Cache-Control: no-store`).
- `PUT /api/user/my-maps` — Partial or full save of `home_view` and/or `maps` (dedicated `6mb` JSON body limit on this route only; full coordinate, geometry, hex color, and quota validation).
- `DELETE /api/user/my-maps/home-view` — Resets `home_view` to default (Skadar) without deleting saved personal maps.

#### Scaled Quotas (`getUserMyMapsQuota()` in `server.js`)
| User Status | Max Items (total) | Max Maps | Max Payload |
|-------------|-------------------|----------|-------------|
| Основни налог (Tier 0) | 200 | 15 | 500 KB |
| Пријатељ карте / 150+ бодова (Tier 1) | 400 | 25 | 1 MB |
| Добротвор / 500+ бодова (Tier 2) | 1.000 | 40 | 2.5 MB |
| Задужбинар / Уредник / 1.000+ бодова (Tier 3) | 2.000 | 60 | 5 MB |

#### Key UI & Map Capabilities
- **5 Basemaps (`window.setMapBasemap` in `karta.js`):** Терен (`teren`), Чист терен (`teren_clean`, synced with `#switch_slojevi`), Сателит (`satelit`), Рељеф (`outdoors`), Светла (`light`) — all using the existing Mapbox token.
- **Custom Home View:** One-click „Сачувај тренутни поглед“ saves center, zoom, basemap, and `layersVisible`; optional „као почетни приказ“ auto-loads the selected personal map on login (deep links `?open=...` always take precedence).
- **Starter Templates („Идеје и предлози“):** Always accessible via link/button — 🌍 *Моја путовања*, ❤️ *Омиљена места*, 🌳 *Родбина и породични корени*, 🏠 *Некретнине и планови*, ⛰️ *Излети и стазе*, 📍 *Празна карта*.
- **Familiar Drawing & Editing:** Uses `Leaflet.draw` via the `алат` checkbox on a dedicated `window.userPersonalLayer` (persists across public theme searches). Each item has a white teardrop pin with colored border & icon, hover tooltip, and popup form with `почетак` (`datum0`) / `крај` (`datum1`) via `initHistoricalFlatpickr`. Clicking an item in the right panel centers it smoothly at the current zoom level (accounting for open panel width).
- **Personal Film Playback („Пусти као филм“):** Chronological playback for maps with `>= 2` dated items (`datum0`–`datum1` intervals), scrubber, speed selector, pause/stop, and optional dashed journey path.
- **GeoJSON Export & Import:** Download active personal map as `.geojson` or import `.geojson`/`.json` files with automatic property mapping and server quota enforcement.
- **Mobile Support (`<= 768px`):** Enabling `алат` auto-collapses the side panel and displays a floating bottom bar („Заврши и врати се“) for unobstructed drawing.
- **Privacy & Sharing Note:** Top notice clarifies maps are private to the user, with a direct link to **Подршка → друштвене мреже** for optional image/public-link sharing.

---

## Version History

| Date | Changes | Modified By |
|------|---------|-------------|
| 2025-12-04 | Initial documentation created | AI Assistant |
| 2025-12-31 | Added unique username enforcement, password visibility toggle, new counter fields (brojac_stavki, brojac_zapisa, brojac_dogadjaja, brojac_primjedbi), email preferences (obavjestenja), admin fields (blokiran, napomena), updated database schema to PostgreSQL | AI Assistant |
| 2026-12-15 | Documented `nivo_podrske`, full avatar system (Ризница 100 transparent WebP avatars across 11 categories + 100 basic SVG avatars), 3-tier unlock & silver/gold rings, `403` lock enforcement, `.png`→`.webp` fallback, trimmed case-insensitive username uniqueness, and live comment avatar/ring sync | AI Assistant |
| 2027-01-01 | Added **Моје карте** (`korisnik_moja_karta`, `js/moja-karta.js`, `/api/user/my-maps`, custom home view, 5 basemaps, scaled quotas 200–2000, `datum0`/`datum1` film playback, GeoJSON export/import, starter templates, mobile draw bar) and renamed „измјени“ to „промјена корисничких података“ | AI Assistant |


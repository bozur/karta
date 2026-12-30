# Urednik (Editor/Admin) Tab - Feature Documentation

This document describes all features and behaviors of the "urednik" (editor/admin) tab for managing content approval, user administration, and system maintenance.

**Last Updated:** 2026-12-21  
**Files:** `sections/urednik.html`, `sections/urednik.js`, `server.js`, `database/add_tema_prava_and_audit.sql`

---

## Overview

The urednik tab is an administrative interface accessible only to users with editor privileges (`urednik` field in `korisnik` table). It provides tools for content moderation, search/editing of existing records, user management, and system maintenance.

### Accordion & Live Header Indicators
- **Accordion ("harmonika"):** All collapsible sections inside `#urednik_content` use `data-parent="#urednik_content"`, so only one subsection can be open at a time to reduce accidental admin edits.
- **Live Summary Counts (`GET /api/urednik/summary-counts`):** Loaded automatically when the Urednik tab opens and refreshed after moderation/edit/delete/backup actions. Displays pill badges next to headings before expanding:
  - `пријављена мишљења`: red badge (`#badge_reported_misljenja`) when reported opinions > 0
  - `одобравање ставки`: yellow badge (`#badge_pending_stavki`) when pending items > 0
  - `одобравање догађаја`: yellow badge (`#badge_pending_dogadjaja`) when pending events > 0
  - `одобравање записа`: yellow badge (`#badge_pending_zapisa`) when pending records > 0
  - `посебни налази`: amber badge (`#badge_pending_nalazi`) when editor-proposed weekly findings await owner approval
  - `пошта`: red badge (`#badge_unread_posta`) when unread inbound emails or contact-form messages exist (owner-only)
  - `покретање бекапа`: compact date of last backup + `+N` new entries badge (`#badge_backup_info`) with breakdown tooltip

### Пошта (Owner Mini-Inbox & Anonymous Replies as `kontakt@карта.срб`)
- **Database:** `posta_poruke` table auto-created by `ensurePostaSchema()` in `server.js`. Captures both contact-form submissions (`POST /api/kontakt`) and inbound emails sent/replied to `kontakt@карта.срб` (`POST /api/resend-webhook`, fetching full body & attachment metadata from Resend's Receiving API when the webhook only sends metadata).
- **Replies without exposing personal email:** Owner replies via `POST /api/urednik/posta/:id/odgovori`, sent straight through Resend API as `КАРТА.СРБ <kontakt@xn--80aa2azak.xn--90a3ac>` (plain text + clean HTML). Reply history is linked via `parent_id`.
- **Inbound Attachments (images, PDFs, documents):** Metadata is stored in `prilozi_json`; clicking a file calls owner-only `GET /api/urednik/posta/:id/prilog/:attId`, which fetches a fresh 1-hour `download_url` from Resend (`GET /emails/receiving/:email_id/attachments`) and streams it to the owner without bloating the database or disk.
- **Gmail Notification:** Inbound emails still trigger a short notification to `OWNER_GMAIL` reminding the owner to reply inside `Уредник → пошта`.

### Посебни налази (Evergreen Weekly Drip) & Resend Quota Tracker
- **Role-based workflow:**
  - **Editors** can submit proposals (`POST /api/urednik/posebni-nalazi`), edit or delete their own pending items, and view approved items. All editor submissions enter with `status = 'pending'` and are **never sent** until approved by the owner.
  - **Owner** submissions are immediately `approved`. The owner can approve/reject proposals, pause/resume active findings, edit/delete any item, send a test Push + Email (`POST /api/urednik/posebni-nalazi/:id/test`), and view delivery/open stats per item.
- **Compact Scalable UI:** Auto-suggests the next free `redosled` number (`1, 2, 3...`), renders high-contrast status pills (`одобрено`, `паузирано`, `чека одобрење`, `одбијено`), supports search + status filtering for 200–300+ entries, and uses single-row collapsible cards that expand on click to show the Push text, full email body, link permanence badge (`стална веза` / `привремена (90 д.)` / `непостојећа веза!`), open-rate stats (`послато / отворено (%)`), and action buttons.
- **Permanent Link Validation & Auto-Promotion:** When saving or approving a `/s/<slug>` link (accepting Cyrillic, Punycode, or relative URLs and normalizing to `/s/...`), `validateAndPromoteNalazUrl()` verifies the link exists and automatically promotes temporary 90-day user links (`is_curated = FALSE`) to permanent (`is_curated = TRUE`) upon owner save/approval. Single-item `/p/...` links are inherently permanent.
- **Click Tracking, Forwarding & Viber/WhatsApp Share:** Both Push notifications and the email main CTA route through `GET /api/public/n/:id`, atomically incrementing `posebni_nalazi.otvoreno` before redirecting to the target `/s/...` or `/p/...` link (opening the full map for logged-in users, or the guest preview with 1-click Google Sign-In for forwarded non-users). Every email also includes direct **Viber** and **WhatsApp** share buttons pointing to the canonical public URL.
- **Global Master Switch (`posebni_nalazi_podesavanja`):** Owner-only toggle at the top of `посебни налази` (`POST /api/urednik/posebni-nalazi/podesavanja`) lets the owner pause or resume the entire weekly drip without changing individual finding statuses (defaults to **paused**; manual `Проба` keeps working).
- **Scheduler (`runWeeklyNalaziDrip` in `server.js`):** Runs only when `NODE_ENV === 'production'` (or `ENABLE_LOCAL_DRIP=1`) and the global master switch is enabled. Checks every 2 hours, sends only between **10:00 and 20:00 Europe/Belgrade**, delivers the next unsent approved finding per user every **7 days** (starting 3 days after first login), respects `obavjestenja_nalazi` and `kanal_obavjestenja`, enforces a daily email cap of `75%` of `RESEND_DAILY_LIMIT` (leaving reserve for auth/comment emails), and includes an HMAC-signed 1-click unsubscribe link (`/api/public/unsubscribe-nalazi/:uid/:sig`).
- **Resend Quota Dashboard (`#resend_quota_box`, owner-only):** Persisted in PostgreSQL table `email_dnevni_brojac` (updated on every `sendEmail()` call, counting `to` + `bcc`). Displays today's usage vs. `RESEND_DAILY_LIMIT` (default `100`, broken down into findings vs. other emails), current month usage vs. `RESEND_MONTHLY_LIMIT` (default `3000`), 30-day daily peak, and a warning banner above 80%.

---

## 1. Access Control & Role Hierarchy

### Roles & Per-Theme Permissions
- **Главни уредник / Власник (Owner):** `korisnik.urednik` (`1` / `'1'` / `'vlasnik'`). Full access to all sections of the Urednik tab, including user management, theme creation/locking, news, backups, counters, donations, and moderating all content. Cannot be promoted or blocked via the UI.
- **Тематски уредник (Theme Editor):** Users with one or more rows in `korisnik_tema_prava` where `nivo = 'urednik'`. They see the Urednik tab, but **only** `претрага ставки` and `одобравање ставки`, strictly scoped to their assigned themes (both UI and backend API). Their own submissions in assigned themes and in `dogadjaji` are auto-approved.
- **Директан унос (Auto-Approve / Trusted Contributor):**
  - **Per-theme:** `korisnik_tema_prava.nivo = 'direktan_unos'` — items in those themes and events (`dogadjaji`) are immediately published (`stanje = '1'`) with `odobrio = dodao` (self-approved) and `odobrio_vrijeme = CURRENT_TIMESTAMP`.
  - **Global:** `korisnik.moze_ucitati = true` — auto-approves submissions across all themes, `dogadjaji`, and `zapisi`.
- **БЛОКИРАН (`korisnik.blokiran = true`):** Immediately revokes access across all protected and insert endpoints.
- **Performance & Caching:** Permissions are cached in-memory in `server.js` (`userPermissionsCache`, 2-minute TTL) and invalidated immediately on `POST /api/urednik/users/update`, keeping public map reads untouched and avoiding extra DB load.
- **Approval Audit Trail:** `odobrio` and `odobrio_vrijeme` are recorded in `table_1..table_N`, `dogadjaji`, and `zapisi` on both manual approval and self-approval (`odobrio = dodao / korisnik_id`), stored in the DB without changing public map popups.

---

## 2. Unos Novosti (News Insertion)

### Purpose
Insert news items that appear in the "Opste" tab.

### Form Fields

| Field | ID | Type | Required | Validation |
|-------|-----|------|----------|------------|
| Опис | `novosti_opis` | Textarea | Yes | Min 10 chars, Max 4000 chars |

### Behavior

**Submit Button:** `#btn_unesi_novosti`  
**API Endpoints:** `POST /api/novosti`, `PUT /api/novosti/:id` (edit `opis`, `vrijeme`, `vaznost` without re-sending email), `PUT /api/novosti/:id/vaznost`, `DELETE /api/novosti/:id`

**Existing News List (`#urednik_novosti_lista`):**
- Each row displays date, truncated text, importance selector, pencil icon (`✎`) for inline editing of date/time (`vrijeme`) and text (`opis`), and trash icon (`🗑`) to delete with confirmation.

**Validation:**
- Minimum 10 characters
- Maximum 4000 characters
- Error: "Опис мора имати најмање 10 карактера."

**Success:**
- Message: "Новости успјешно додате!" (green)
- Form clears automatically
- News appears in Opste tab

**Database:**
```sql
INSERT INTO novosti (opis, vrijeme, uneo)
VALUES (@opis, CURRENT_TIMESTAMP, @user_id)
```

---

## 3. Nova Tema (New Theme)

### Status
**Placeholder** - Not yet implemented

**Purpose:** Create new themes for the teme system

---

## 4. Status i Oznake Tema (Theme Locking, Hotness & Importance)

### Purpose
Manage per-theme editorial flags: lock/unlock themes to prevent new submissions, and manually set `aktuelnost` (0–2) and `vaznost` (0–2) indicators displayed in the Teme dropdown.

### Display

**Section Heading:** `статус и ознаке тема` (`#urednik_zakljucavanje_tema`)  
**Container:** `#theme_lock_list`  
**Loading:** `#theme_lock_loading`  
**Alerts:** `#theme_lock_alerts`

### Behavior

**On Section Expand:**
- Loads all themes from `/api/v2/themes` (`cache: 'no-store'`)
- Displays each theme with three inline controls on the right:
  - **Актуелност (🔥):** cycles `0 → 1 → 2 → 0` on click (muted `🔥` when 0, `🔥` when 1, `🔥🔥` when 2)
  - **Важност (🙏):** cycles `0 → 1 → 2 → 0` on click (muted `🙏` when 0, `🙏` when 1, `🙏🙏` when 2)
  - **Закључавање (🔒 / 🔓):** toggles `zakljucano` on click
- Immediately syncs `window.temeMetadata` and refreshes `loadThemesDropdown()` if available.

**API Endpoints:**
- `POST /api/urednik/teme/toggle-lock` (`{ tema_id }`)
- `POST /api/urednik/teme/update-oznake` (`{ tema_id, vaznost, aktuelnost }`, values clamped to `0–2`)

**Database:**
```sql
UPDATE teme SET zakljucano = @zakljucano WHERE id = @tema_id;
UPDATE teme SET vaznost = @vaznost, aktuelnost = @aktuelnost WHERE id = @tema_id;
```

---

## 5. Prijavljena Mišljenja (Reported Opinions)

### Purpose
Review and moderate user-reported opinions (comments with `downvote_count > 0`).

### Display

**Header Badge:** `#badge_reported_misljenja` (red pill badge shown when count > 0)  
**Container:** `#primedbe_body`  
**Loading:** `#primedbe_loading`  
**Alerts:** `#primedbe_alerts` (shows `"Нема пријављених мишљења."` when empty)

### Behavior

**On Section Expand:**
- Loads reported comments from `GET /api/urednik/comments/reported`
- Displays comment content, author, target ID/theme, upvotes/downvotes

**Actions:**
- Mark as reviewed (`✓`, `POST /api/urednik/comments/:id/dismiss`) — sets `pregledano_downvotes = downvote_count` on `comments` so the comment leaves the queue (without altering user votes) and only reappears if it receives new downvotes later.
- Delete comment (`DELETE /api/comments/:id`) and refresh summary counts.

---

## 6. Корисници (User List, Search & Management)

### Purpose
Browse, filter, sort, search, and manage user accounts (Owner only).

### Controls & Auto-Load
- **Auto-Load on Expand:** Expanding `#urednik_pretraga_korisnika_podaci` automatically fetches the first page of users without requiring a search query.
- **Search Input (`#user_search_input`) & Button (`#btn_user_search`):** Optional filter matching username (`korisnik`), email (`eposta`), first name (`ime`), or last name (`prezime`); empty input lists all users.
- **Role Filter (`#user_filter_select`):** `all` (`Сви корисници`), `urednici` (`Уредници` — Owner or theme editors), `direktan` (`Директан унос` — global `moze_ucitati` or per-theme `direktan_unos`), `blokirani` (`Блокирани`).
- **Sort (`#user_sort_select`):** `last_login` (`Последња пријава`), `newest` (`Најновији`), `most_active` (`Највише уноса` — sum of `brojac_stavki + brojac_dogadjaja + brojac_zapisa`), `logins` (`Највише пријава`), `name` (`По имену (А–Ш)`).

### Results & Pagination
- **Summary (`#user_search_summary`):** Displays range and total count (`Приказано X–Y од N`).
- **Table (`#user_search_body`):**
  - `ID`
  - `Корисник` (username, role/status badges, last login date, and contribution/login count)
  - `Е-пошта` (email)
- **Pagination (`#user_search_pagination`):** 25 users per page with `#btn_users_prev` / `#btn_users_next` controls.
- **Click Behavior:** Opens `#user_detail_panel`; after saving edits, returning to the list (`#btn_back_to_user_search`) refreshes the current page so updated badges appear immediately.

### User Detail Panel

**Container:** `#user_detail_panel`

#### Display Fields

**Profile Section:**
- Profile picture (`u_detail_img`)
- Full name (`u_detail_name`)
- Username (`u_detail_username`)
- Email (`u_detail_email`)

**Access Statistics:**
- Прва посјета (`u_detail_p0`) - First login (`DD.MM.YYYY. HH:MM`)
- Задња посјета (`u_detail_p1`) - Last login (`DD.MM.YYYY. HH:MM`)
- Пријава (`u_detail_count`) - Login count

**Activity Statistics:**
- Ставки (`u_detail_stavki`) - Items count (`brojac_stavki`)
- Догађаја (`u_detail_dogadjaja`) - Events count (`brojac_dogadjaja`)
- Записа (`u_detail_zapisa`) - Records count (`brojac_zapisa`)
- Мишљења (`u_detail_misljenja`) - Opinions/comments count (`brojac_misljenja`, counted live from `comments WHERE creator = k.id`)

#### Edit Fields (Owner Only)

**Checkboxes & Badges:**
- `#u_detail_owner_badge` - Shown if the user is Owner (`Главни уредник`)
- `u_detail_moze_ucitati` - Global auto-approve (`Директан унос за све` — all themes, events, and records)
- `u_detail_blokiran` - **BLOCKED** status (red, disabled for Owner)

**Per-Theme Permissions Matrix (`#u_detail_tema_prava_list`):**
- Lists every theme with a 3-state selector: `обичан` (requires approval), `директан унос` (auto-approve), `уредник теме` (auto-approve + approve/edit/delete items in that theme).
- Includes bulk-set links (`Све: обичан | директан | уредник`).

**Support Tier Selector (`#u_detail_nivo_podrske`):**
- Assigns `korisnik.nivo_podrske` (`""` none, `prijatelj` — Tier 1 Ризница, `dobrotvor` — Tier 2 silver ring, `zaduzbinar` — Tier 3 gold ring). Saving clears `opsteStatsCache` so updated rings appear immediately in `Опште → избор сарадника`.

**Textarea:**
- `u_detail_napomena` - Admin notes

**Save Button:** `#btn_update_user`

### API Endpoints

**List / Search:** `GET /api/urednik/users/search?q=&filter=all|urednici|direktan|blokirani&sort=last_login|newest|most_active|logins|name&page=1&limit=25` (returns paginated `results` with role counts/badges, `pristup0`, `pristup1`, `brojac_pristupa`, `brojac_doprinosa`, plus `total`, `page`, `limit`, `totalPages`)  
**Get Details:** `GET /api/urednik/users/:id` (returns user stats, `nivo_podrske`, `tema_prava`, and all `teme`)  
**Update:** `POST /api/urednik/users/update` (updates `moze_ucitati`, `blokiran`, `nivo_podrske`, `napomena`, `tema_prava`, and invalidates `userPermissionsCache` + `opsteStatsCache`)

---

## 7. Pretraga Stavki (Item Search & Edit)

### Purpose
Search existing map items across themes and edit or delete them via the left sidebar (`openStavkaEditForm`).

### API Endpoints
- **Search:** `POST /api/search`
- **Update:** `PUT /api/urednik/stavke/:tabela/:id`
- **Delete:** `DELETE /api/urednik/stavke/:tabela/:id`

---

## 7b. Pretraga Događaja (Event Search, Edit & Delete)

### Purpose
Allow editors to search all events (both approved `stanje='1'` and pending `stanje='0'`), inspect details, edit fields, or delete inaccurate events.

### Search Form (`#form_pretraga_dogadjaja`)
- Filters: `ID`, `корисник`, `опис`, `од` / `до` (flatpickr datetime), `просторно`, `временски`, `стање`, `извор`
- Results table (`#ud_dogadjaj_search_body`): shows ID, truncated description (with yellow `чека` badge for pending rows), start date, username.

### Detail / Edit Panel (`#ud_dogadjaj_detail_panel`)
- Clicking a row opens the inline edit form (and pans the map to a marker if coordinates exist).
- Editable fields: `опис`, `почетак`, `крај`, `извор`, `запис`, `стање`, `координате`.
- Actions: **Измијени** (`#btn_update_urednik_dogadjaj`) and **Обриши** (`#btn_delete_urednik_dogadjaj`, with confirmation; also decrements user's `brojac_dogadjaja`).

### API Endpoints
- **Search:** `POST /api/urednik/dogadjaji/search`
- **Get Details:** `GET /api/urednik/dogadjaji/:id`
- **Update:** `PUT /api/urednik/dogadjaji/:id`
- **Delete:** `DELETE /api/urednik/dogadjaji/:id`

---

## 7c. Pretraga Zapisa (Record Search, Edit & Delete)

### Purpose
Allow editors to search all uploaded records (both approved and pending), download/inspect the attached file, edit metadata, or delete records.

### Search Form (`#form_pretraga_zapisa`)
- Filters: `ID`, `тема`, `назив`, `корисник`, `опис`, `тагови`, `стање`
- Results table (`#uz_zapis_search_body`): shows ID, title (with yellow `чека` badge for pending rows), theme, username.

### Detail / Edit Panel (`#uz_zapis_detail_panel`)
- Clicking a row opens the inline edit form with a direct file download link (`/api/zapisi/:id`).
- Editable fields: `назив`, `тема`, `стање`, `опис`, `тагови`.
- Actions: **Измијени** (`#btn_update_urednik_zapis`) and **Обриши** (`#btn_delete_urednik_zapis`, with confirmation; deletes physical file from disk, nulls `dogadjaji.zapis` references, and decrements user's `brojac_zapisa`).

### API Endpoints
- **Search:** `POST /api/urednik/zapisi/search`
- **Get Details:** `GET /api/urednik/zapisi/:id`
- **Update:** `PUT /api/urednik/zapisi/:id`
- **Delete:** `DELETE /api/urednik/zapisi/:id`

---

## 8. Odobravanje Stavki (Item Approval)

### Purpose
Approve or delete pending map items (teme submissions with `stanje='0'`).

### Two-View System

#### Summary View

**Container:** `#stavke_approval_summary`

**Display:**
- List of themes with pending items
- Count of pending items per theme
- Click theme to view details

#### Detail View

**Container:** `#stavke_approval_detail`

**Table Columns:**
- Опис (description)
- Разред (class)
- Врста (type)
- Подврста (subtype)
- Почетак (start time)
- Крај (end time)
- Корисник (username)
- Извор (source)
- Запис (record reference)
- ✓ Approve checkbox (green background)
- ✗ Delete checkbox (red background)

**Header Checkboxes:**
- `#stavke_approve_all` - Select all for approval
- `#stavke_delete_all` - Select all for deletion

**Validation:**
- Cannot approve and delete same item
- Checking one unchecks the other

**Execute Button:** `#btn_izvrsi_stavke`

### API Endpoints

**Load Summary:** `GET /api/urednik/stavke/pending-summary`  
**Load Details:** `GET /api/urednik/stavke/pending/:tema_id`  
**Process:** `POST /api/urednik/stavke/process`

**Request Payload:**
```json
{
  "approve": [1, 2, 3],
  "delete": [4, 5, 6],
  "tema_id": 1
}
```

**Database Actions:**
```sql
-- Approve
UPDATE table_X
SET stanje = '1', odobrio = @admin_id, odobrio_vrijeme = CURRENT_TIMESTAMP
WHERE id IN (@approve_ids)

-- Delete
DELETE FROM table_X
WHERE id IN (@delete_ids)
```

---

## 9. Odobravanje Događaja (Event Approval)

### Purpose
Approve or delete pending events (dogadjaji with `stanje='0'`).

### Display

**Container:** `#dogadjaji_approval_results`  
**Table Body:** `#dogadjaji_approval_body`

### Table Columns

- ID
- Опис (description)
- Почетак (start time)
- Крај (end time)
- Корисник (username)
- 📍 Location icon (if coordinates exist)
- ✓ Approve checkbox (green)
- ✗ Delete checkbox (red)

### Header Checkboxes

- `#dogadjaji_approve_all`
- `#dogadjaji_delete_all`

### Map Integration

**On Section Expand:**
- Clears all map layers from other tabs
- Loads pending dogadjaji on map (orange markers)
- Loads approved dogadjaji for comparison (calendar icons)

**On Row Click:**
- Centers map on event location
- Highlights event marker
- Opens popup with event details

**On Section Collapse:**
- Clears all dogadjaji approval markers

### Execute Button

**ID:** `#btn_izvrsi_dogadjaji`

**Process:**
1. Collect checked approve/delete IDs
2. Validate no conflicts
3. Send to `/api/urednik/dogadjaji/process`
4. Reload pending list
5. Update map display

### API Endpoints

**Load Pending:** `GET /api/urednik/dogadjaji/pending`  
**Process:** `POST /api/urednik/dogadjaji/process`

**Database Actions:**
```sql
-- Approve
UPDATE dogadjaji
SET stanje = '1'
WHERE id IN (@approve_ids)

-- Delete
DELETE FROM dogadjaji
WHERE id IN (@delete_ids)
```

---

## 10. Odobravanje Zapisa (Record Approval)

### Purpose
Approve or delete pending file uploads (zapisi with `stanje='0'`).

### Display

**Container:** `#zapisi_approval_results`  
**Table Body:** `#zapisi_approval_body`

### Table Columns

- ID
- Назив (filename) - clickable link to preview
- Опис (description)
- Тема (theme name)
- Корисник (username)
- ✓ Approve checkbox (green)
- ✗ Delete checkbox (red)

### Header Checkboxes

- `#zapisi_approve_all`
- `#zapisi_delete_all`

### Execute Button

**ID:** `#btn_izvrsi_zapisi`

### API Endpoints

**Load Pending:** `GET /api/urednik/zapisi/pending`  
**Process:** `POST /api/urednik/zapisi/process`

**Database Actions:**
```sql
-- Approve
UPDATE zapisi
SET stanje = '1'
WHERE id IN (@approve_ids)

-- Delete (also removes file from disk)
DELETE FROM zapisi
WHERE id IN (@delete_ids)
```

---

## 11. Pokretanje Bekapa (Streaming DB & Delta File Backups)

### Purpose
Download streaming backups of both the PostgreSQL database and uploaded files (`uploads/`), track the last backup timestamps independently, and monitor how many new database entries and files have been added since the last backup.

### Header Indicator
- `#badge_backup_info` next to `покретање бекапа` displays `(<db_date> +<count>)` (blue badge when > 0, red when >= 50, tooltip with breakdown).

### Expanded Panel (`#urednik_pokretanje_bekapa_podaci`)
- **База података:** Shows last DB backup date (`#bekap_last_date`), new entries count (`#bekap_new_total`), and breakdown (`#bekap_new_breakdown`: `ставки`, `догађаја`, `записа`, `мишљења`).
- **Фајлови записа (`uploads/`):** Shows last file backup date (`#bekap_files_last_date`) and count + size of new files (`#bekap_files_new_info`).
- **Buttons:**
  - `#btn_download_db_backup` (`преузми бекап базе`) — streams gzip-compressed JSON of all public tables (`karta-baza-YYYY-MM-DD_HH-mm.json.gz`) directly to disk and logs `tip = 'baza'` in `bekap_log`.
  - `#btn_download_files_backup` (`преузми фајлове (делта ZIP)`) — streams a store-only (`store: true`, low RAM/CPU) ZIP archive of only new/modified files in `uploads/` since the last file backup (plus `manifest.json`), or all files when `#bekap_files_full_mode` is checked, and logs `tip = 'fajlovi'` in `bekap_log`.

### API Endpoints & Database
- **Summary:** `GET /api/urednik/summary-counts`
- **Database Backup Stream:** `GET /api/urednik/backup/database`
- **Files Backup Stream (Delta/Full):** `GET /api/urednik/backup/files?mode=delta|full`
- **Manual Mark Backup:** `POST /api/urednik/backup/mark`
- **Database Table:** `bekap_log (id, created_at, korisnik_id, tip, napomena)` (auto-created via `ensureBekapLogTable(pool)`)

---

## 12. Pokretanje Brojača (Counter Sync)

### Purpose
Manually synchronize user contribution counters.

### Behavior

**Button:** `#btn_sync_counters`  
**API Endpoint:** `POST /api/urednik/sync-counters`

**Process:**
1. Counts all contributions per user:
   - `brojac_stavki` - Items in table_1 through table_6
   - `brojac_dogadjaja` - Events in dogadjaji
   - `brojac_zapisa` - Records in zapisi
   - `brojac_primjedbi` - Comments in comments
2. Updates `korisnik` table
3. Returns success message

**Success Message:** "Бројачи су успјешно синхронизовани!" (green, auto-hide after 5s)

**Database:**
```sql
UPDATE korisnik
SET brojac_stavki = (SELECT COUNT(*) FROM table_X WHERE dodao = korisnik.id),
    brojac_dogadjaja = (SELECT COUNT(*) FROM dogadjaji WHERE korisnik_id = korisnik.id),
    brojac_zapisa = (SELECT COUNT(*) FROM zapisi WHERE korisnik_id = korisnik.id),
    brojac_primjedbi = (SELECT COUNT(*) FROM comments WHERE creator = korisnik.id)
WHERE id = @user_id
```

---

## 12b. Uplate (Monthly Support Donations & Technical Costs)

### Purpose
Manage the monthly technical cost threshold (RSD) and monthly collected donation totals for the past 12 months (including the current month), which directly drive the progress badge and 12-month bar chart in the `Podrska` tab.

### UI Elements (`sections/urednik.html`)
- **Collapse section:** `#urednik_uplate` / `#urednik_uplate_podaci`
- **Technical costs input:** `#uplate_troskovi_input` (`Месечни технички трошкови (РСД)`)
- **12-month table:** `#uplate_meseci_body` (current month highlighted at the top with `(текући)`)
- **Save button:** `#btn_sacuvaj_uplate` (`сачувај`)
- **Alerts / Loading:** `#uplate_alerts`, `#uplate_loading`

### Behavior (`sections/urednik.js`)
- `initUplateAdmin()` binds `shown.bs.collapse` to `loadUplateAdmin()` (`GET /api/podrska/uplate`) and click handler to `saveUplateAdmin()` (`POST /api/urednik/uplate`).
- Validates non-negative integer amounts on both frontend and backend.
- Database tables `podrska_podesavanja` and `uplate_mesecne` are auto-created via `ensurePodrskaTables(pool)` in `server.js` (also documented in `database/create_podrska_uplate_tables.sql`).

---

## 12c. Sistem i Analitika (Owner-Only System Health & Community Analytics)

### Purpose
Provide the owner with a lightweight, in-app overview of server resources, database/disk limits (aligned with Render Starter 512 MB RAM and 15 GB persistent disk), 7/30-day community activity trends, public share preview views, and recent runtime errors without leaving the Urednik tab.

### UI Elements (`sections/urednik.html`)
- **Collapse section (owner-only):** `#urednik_sistem_analitika` (`систем и аналитика`) / `#urednik_sistem_analitika_podaci`
- **Refresh controls:** `#sys_analytics_updated`, `#btn_sys_analytics_refresh` (`освежи`), `#sys_analytics_loading`, `#sys_analytics_error`
- **1. Ресурси и сервер:**
  - Node RAM progress bar (`#sys_ram_label`, `#sys_ram_bar` vs 512 MB; warning ≥ 70%, danger ≥ 85%)
  - `uploads/` disk usage progress bar (`#sys_disk_label`, `#sys_disk_bar` vs 15 GB; warning ≥ 75%, danger ≥ 90%)
  - Server uptime & Node version (`#sys_uptime_val`), PostgreSQL DB size & active/pool connections (`#sys_db_val`), active sessions (`#sys_sessions_val`), Push subscriptions (`#sys_push_val`), and top 6 largest DB tables (`#sys_top_tables`)
- **2. Активност заједнице:**
  - Total users, Google accounts, and active users in last 24h / 7d / 30d (`#sys_users_summary`)
  - 7-day / 30-day table (`#sys_activity_tbody`): new users, new stavke (all themes), events, records, comments, and contact messages
  - Top 5 most active themes in the last 30 days (`#sys_top_themes`)
- **3. Јавни прикази (`/s/...`):**
  - Total active shared sets and total views (`#sys_public_summary`) + top 6 most-viewed sets (`#sys_public_top_list`) with clickable links and view counts
- **4. Последње грешке (од рестарта):**
  - Badge (`#sys_errors_count`) and list (`#sys_errors_list`) of up to 25 recent `5xx` API responses and failed Resend email calls
  - Slow API requests (`> 1.5s`, excluding backup downloads) shown in `#sys_slow_wrap` / `#sys_slow_list` (up to 15)

### Behavior & API (`sections/urednik.js`, `server.js`)
- `initSystemAnalytics()` binds `show.bs.collapse.sysAnalytics` to `loadSystemAnalytics(false)` and `#btn_sys_analytics_refresh` to `loadSystemAnalytics(true)`.
- **API Endpoint:** `GET /api/urednik/system-analytics` (owner-only via `requireOwner`, 60-second in-memory cache bypassed with `?refresh=1`).
- **In-memory ring buffers (`server.js`):** Middleware records `5xx` errors (`recentServerErrors`, max 25) and slow API requests (`recentSlowRequests`, max 15) since last restart; `sendEmail()` also pushes Resend failures into `recentServerErrors`.
- **Public Share View Tracking (`javni_prikazi`):** `ensureJavniPrikaziSchema()` auto-adds `pregleda INTEGER DEFAULT 0` and `poslednji_pregled TIMESTAMP WITH TIME ZONE`. `trackPublicSetView(slug, req)` increments views on `GET /api/public/set/:slug` while filtering preview/crawler bots and throttling repeats per IP + slug for 5 minutes.

---

## 13. Global Functions

### showAlert(container, message, type)

**Purpose:** Display styled alert messages

**Parameters:**
- `container` - jQuery element
- `message` - Alert text
- `type` - 'success' (green) or 'danger' (orange)

**Usage:**
```javascript
showAlert($('#novosti_alerts'), 'Success!', 'success');
```

---

## 14. Critical Behaviors Summary

### ✅ DO:
- Verify editor privileges before showing tab
- Validate all inputs before submission
- Prevent approve + delete conflicts
- Clear map layers when switching sections
- Provide clear success/error feedback
- Auto-hide success messages after 3-5 seconds
- Reload data after processing actions

### ❌ DON'T:
- Don't allow non-editors to access any urednik endpoints
- Don't approve and delete same item
- Don't forget to clear map when closing dogadjaji approval
- Don't skip validation on bulk operations
- Don't leave orphaned files when deleting zapisi

---

## 15. Error Messages Reference

| Scenario | Message | Display Location |
|----------|---------|------------------|
| News too short | "Опис мора имати најмање 10 карактера." | `#novosti_alerts` |
| News too long | "Опис не смије бити дужи од 4000 карактера." | `#novosti_alerts` |
| News success | "Новости успјешно додате!" | `#novosti_alerts` (green) |
| Counter sync success | "Бројачи су успјешно синхронизовани!" | `#brojaca_alerts` (green) |
| Approval conflict | "Не можете одобрити и обрисати исту ставку." | Respective alerts div |
| Server error | "Грешка при комуникацији са сервером" | Respective alerts div |

---

## Version History

| Date | Changes | Modified By |
|------|---------|-------------|
| 2025-12-31 | Initial documentation created | AI Assistant |
| 2026-11-22 | Added Uplate (monthly donations & technical costs) admin section | AI Assistant |
| 2026-11-25 | Added accordion behavior, live summary badges, user opinions count, Pretraga Događaja/Zapisa (search/edit/delete), renamed Prijavljena Mišljenja, and backup tracking (`bekap_log`) | AI Assistant |
| 2026-12-15 | Added owner-only `систем и аналитика` dashboard (`GET /api/urednik/system-analytics`), in-memory error/slow-request ring buffers, and view counter (`pregleda`) on `javni_prikazi` | AI Assistant |

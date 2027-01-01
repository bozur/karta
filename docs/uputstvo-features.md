# Водич (Unified Instructions & Contact) — Feature Documentation

> [!NOTE]
> **Updated 2027-01-01:** The legacy `uputstvo` and `kontakt` tabs have been merged into a single **"Водич"** tab (`title2="pomoc"`, icon `bi-compass`, files `sections/pomoc.html` and `sections/pomoc.js`).
>
> **Layout:**
> - **Top (always visible):** Intro text, Terms/Privacy links, and PWA install card (when applicable).
> - **Single flat accordion (`#pomoc_accordion`):**
>   1. **Кратки видео водич** (`bi-film`) — auto-expanded only if `!window.currentUserIntroSeen`; collapsed for returning users to save space.
>   2. **теме**, **мишљења**, **догађаји**, **записи**, **опште**, **корисник**, **подршка**, **школа** — concise guides per tab.
>   3. **контакт (пишите нам)** — placed at the bottom and **open by default** (`collapse show`) for returning users, with the contact form and last 10 sent messages.

This document also preserves the legacy reference for `sections/uputstvo.html`.

**Last Updated:** 2027-01-01  
**Files:** `sections/pomoc.html`, `sections/pomoc.js` (replacing `sections/uputstvo.html`, `sections/uputstvo.js`)

---

## Overview

The uputstvo tab displays instructions and help content for using the application. Content is embedded directly within the HTML and organized into collapsible sections (accordion style) for better readability.

---

## 1. Tab Structure

### HTML Structure

**File:** `sections/uputstvo.html`

The content is organized into a Bootstrap accordion structure (`#uputstvo_accordion`).

```html
<!-- Main Container -->
<div id="uputstvo_accordion">

    <!-- Section Item -->
    <div id="uputstvo_teme">
        <strong>Title</strong> 
        <span class="bi bi-arrows-expand" data-toggle="collapse" data-target="#content_id"></span>
    </div>
    
    <!-- Collapsible Content -->
    <div id="content_id" class="collapse" data-parent="#uputstvo_accordion">
        <div>...Content...</div>
    </div>
    
    <!-- ... more sections ... -->

</div>
```

**Sections:**
1.  **Теме** (Themes)
2.  **Мишљења** (Opinions)
3.  **Догађаји** (Events)
4.  **Записи** (Records)
5.  **Опште** (General)
6.  **Корисник** (User)
7.  **Подршка** (Support)
8.  **Контакт** (Contact)

### Initial State
- **Introduction & Legal Links:** Visible at the top — introductory paragraph (`#p0`) followed directly by links to **Услови коришћења** (`uslovi.html`) and **Приватност** (`privatnost.html`), opening in a new tab (`target="_blank" rel="noopener noreferrer"`) so logged-in users can read them without logging out or losing their current map view.
- **PWA Install Panel (`#uputstvo_pwa_install_panel`):** Shown conditionally below the legal links when PWA installation guidance is applicable.
- **Sections:** All collapsed by default. Clicking a header expands that section and collapses others (accordion behavior).

---

## 2. Content Loading

### Static Content

The content is **static** and embedded directly in `uputstvo.html`.

**Previous Behavior (Deprecated):**
- Previously loaded dynamically from `uputstvo.txt`.
- This file and mechanism have been **removed**.

### JavaScript Functionality

**File:** `sections/uputstvo.js`

```javascript
function initUputstvoSection() {
    console.log('Uputstvo section initialized');
    // No dynamic loading logic required
}
```

The initialization function exists for consistency with the application's module loading system but performs no active content fetching.

---

## 3. Styling

### Accordion Styling

- **Headers:** Bold text (`<strong>`) with an expand icon (`.bi-arrows-expand`).
- **Icons:** Bootstrap Icons.
- **Behavior:** Standard Bootstrap collapse plugin.

---

## 4. Content Maintenance

### Editing Instructions

To update the instructions:
1.  Open `sections/uputstvo.html`.
2.  Locate the relevant section div (e.g., `#uputstvo_teme_sadrzaj`).
3.  Edit the text content directly within the HTML.
4.  **Note:** Ensure text remains within the inner `div` of the collapse container to ensure proper padding/margins.

### Adding New Sections

1.  Copy an existing section block (header `div` + content `div`).
2.  Update IDs to be unique (e.g., `#uputstvo_newsection` and `#uputstvo_newsection_sadrzaj`).
3.  Update `data-target` in the header to point to the new content ID.
4.  Keep `data-parent="#uputstvo_accordion"` to maintain accordion behavior.

---

## 5. Accessibility

- **Keyboard:** Standard HTML tab navigation.
- **Screen Readers:** Bootstrap collapse attributes (`aria-expanded`, etc.) should be managed by the Bootstrap JS library (ensure library version supports this or add manually if needed).

---

## Version History

| Date | Changes | Modified By |
|------|---------|-------------|
| 2025-12-06 | Initial documentation created | AI Assistant |
| 2025-12-31 | Confirmed current accordion structure with all sections (teme, dogadjaji, zapisi, opste, korisnik, podrska, kontakt), static content embedded in HTML | AI Assistant |


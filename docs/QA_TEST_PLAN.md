# Image Storage Refactor — QA Test Plan

> **14 slices · 1 server · 3 UI feature areas · 1 date integration**
>
> This plan covers **UI/UX verification only** — server logic (services, DB, LLM)
> is already covered by 615 unit/integration tests across 67 test files.
>
> **Manual browser testing required.** No Playwright/Cypress infrastructure exists
> yet. Each test includes step-by-step instructions + expected results.

---

## How to Run

```bash
# Start the dev server
pnpm --filter @dsim/web exec vite

# In another terminal, start the backend
pnpm --filter @dsim/server exec tsx src/index.ts

# Open http://localhost:5173 in a browser
```

Before testing, ensure you have:
- A **world** with at least 1 location and some outfit definitions
- A **character** in that world with a portrait + expressions + at least 1 claimed outfit
- Uploaded images (PNG or JPEG, various aspect ratios: square 1:1, portrait 2:3, landscape 16:9)

---

## Test Environment Checklist

| Check | Value |
|-------|-------|
| Browser | Chrome latest, Firefox latest |
| Viewport | Desktop 1920×1080, Tablet 768×1024, Mobile 375×667 |
| Backend | Running on :8787 |
| Frontend | Running on :5173 |
| Test data | See seed instructions below |

### Quick Seed

1. Create a world named **"QA Test World"**
2. Add outfit definitions: `Casual`, `Formal`, `Beachwear`
3. Add a location **"Rooftop Bar"** with outfit preference `Casual`
4. Create character **"Mira"** (age 25)
5. Upload 3+ expression images (happy.png, sad.png, portrait.jpg)
6. Claim the `Casual` outfit for Mira, upload a portrait + 2 expressions for it
7. Save the character

---

## Test Area A: CSS — Portrait Rendering System

> Ensures all portrait instances display correctly with the new width-fixed,
> height-dynamic approach. Covers the `.portrait` base class changes from Slice 9.

### A.1 Portrait Base Class — No Cropping

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Upload a **square (1:1)** image as a character portrait | Portrait displays at full width; height equals width (square) |
| 2 | Upload a **landscape (16:9)** image as a location image | Location photo displays at full width; height is ~56% of width |
| 3 | Upload a **portrait (2:3)** image as an expression | Expression thumbnail shows full image, no cropping |
| 4 | Hover over any portrait card | Image scales up slightly (1.05×); transition is smooth |

### A.2 Initials Fallback — No Image

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Create a new character with no portrait | Portrait area shows initials (e.g. "MI") with visible height |
| 2 | Check the `.initials` has padding | Text is vertically centered with space above/below |
| 3 | Open the character in the character editor | Empty portrait shows initials, not collapsed to 0 height |

### A.3 Circular Variant — `.portrait.round`

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open the **Messages** app in phone | Character avatars are perfect circles |
| 2 | Open the **Faces** (social feed) app | Post author avatars are perfect circles |
| 3 | Open the **Constellation** app | Character nodes are perfect circles |
| 4 | Upload a square image to a character | Round avatar displays as a circle (cropped to fill) |

### A.4 Small Variant — `.portrait.sm`

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Check the **Message thread list** | Each thread's avatar is exactly 42×42px |
| 2 | Check **People gallery plates** | Portraits are exactly 94px wide |
| 3 | Check **Date setup cards** | Portrait is exactly 64px wide |

### A.5 Character Editor Rail — `.ce-portrait-img`

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open character editor | Portrait is 120px wide; height follows image aspect ratio |
| 2 | View on mobile (≤800px) | Portrait is 64px wide; max-height 96px |
| 3 | Upload a very tall image (1:3 ratio) | Height is capped at 180px (desktop) |

### A.6 Profile Rail — `.prof-rail-img`

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open a character's profile page | Profile portrait is 128px wide; height follows image |
| 2 | Check max-height | Tall images capped at 192px |

### A.7 Date Scene — Outfit Portrait

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Start a date at the **Rooftop Bar** (outfitPreference: Casual) | Date plate portrait shows the Casual outfit's portrait |
| 2 | During the date, character changes expression | Outfit expression image cross-fades in (320ms animation) |
| 3 | Verify expression fallback | If Casual lacks an expression image, default outfit's expression is used |

### A.8 Reduced Motion

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Enable `prefers-reduced-motion: reduce` in browser dev tools | Portrait hover scale animations disabled |
| 2 | Start a date | Expression crossfade animation disabled |

---

## Test Area B: Character Editor — Portrait Modal

> Covers Slice 10 changes: replacing AssetPicker with a clickable portrait
> and the PortraitModal component.

### B.1 Portrait Display & Click

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open character editor | Portrait image is displayed at natural aspect ratio |
| 2 | Click the portrait image | PortraitModal opens with current image preview |
| 3 | Click outside the modal | Modal closes without saving |
| 4 | Click the **Cancel** button | Modal closes without saving |

### B.2 Portrait Upload via Modal

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open PortraitModal | Current portrait shows in preview |
| 2 | Click **Choose image** | File picker opens (accepts PNG/JPEG) |
| 3 | Select a new image | New image appears in preview immediately |
| 4 | Click **Save** | Modal closes; new portrait appears in character editor |
| 5 | Save the character | Portrait persists on reload |

### B.3 Portrait Upload — Edge Cases

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Try uploading a **very large file** (>10MB) | Server returns 413/400; error message shown in modal |
| 2 | Try uploading a **non-image file** (.pdf, .txt) | Server rejects; error message shown |
| 3 | Try uploading a **GIF** (unsupported format) | Server rejects with "Unsupported image type" |
| 4 | Click **Save** without any upload (no change) | Modal closes; existing portrait unchanged |
| 5 | Click **Save** on a character with no portrait and no upload | Save button is disabled |

### B.4 Portrait Modal — Responsive

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Resize viewport to mobile width | Modal width is 90% of viewport, max 520px |
| 2 | Preview image | Image scales to fit modal width, height auto |
| 3 | Modal content scrolls if too tall | `overflow-y: auto` with `max-height: 90vh` |

---

## Test Area C: Character Editor — Expression Grid

> Covers Slice 10 changes: the 4-column expression grid replacing the old
> per-expression AssetPicker rows.

### C.1 Grid Display

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open character editor | Expressions section shows a 4-column CSS grid |
| 2 | Expand expressions (click header) | Grid shows all 18 expressions in 4 columns = 5 rows |
| 3 | Check expression label format | Labels are uppercase monospace, centered below thumbnails |
| 4 | Check empty cells | Cells without images show a `+` placeholder icon, 60px min-height |

### C.2 Thumbnail Display

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Upload a square expression image | Thumbnail fills cell width, height follows aspect ratio |
| 2 | Upload a tall expression image | Thumbnail fills cell width, height follows; may be taller than wide |
| 3 | Verify image quality | Images render at natural resolution, not stretched or pixelated |

### C.3 Delete Expression

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Hover over a populated expression cell | Red ✕ button appears (opacity transitions from 0→1) |
| 2 | Click the ✕ button | Confirmation overlay appears: "Remove?" with Yes/No buttons |
| 3 | Click **No** on confirmation | Expression image remains unchanged |
| 4 | Click **Yes** on confirmation | Image is removed; cell returns to placeholder state |
| 5 | Save character | Expression removal persists on reload |

### C.4 Upload Single Expression

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Click an empty expression cell | File picker opens |
| 2 | Select an image named `happy.png` | Cell updates with thumbnail; expression mapped as "happy" |
| 3 | Click a populated cell | File picker opens to replace existing image |
| 4 | Select a differently-named image | Expression slot updates with new image |
| 5 | Save character | Expression persists on reload |

### C.5 Batch Upload

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Click **Upload images** button | File picker opens (accepts multiple files) |
| 2 | Select files: `happy.png`, `portrait.jpg`, `sad.png` | All three upload; images auto-sort to correct slots |
| 3 | Verify `happy.png` → expression `happy` | Happy expression cell shows thumbnail |
| 4 | Verify `portrait.jpg` → portrait slot | Portrait updates |
| 5 | Verify `sad.png` → expression `sad` | Sad expression cell shows thumbnail |
| 6 | Try uploading a file with no matching token `random123.jpg` | File uploads but doesn't map to any slot (`type: other`) |

### C.6 Expression Grid Edge Cases

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Upload 18 different expression images | All 18 cells populated with correct thumbnails |
| 2 | Delete all expressions one by one | Grid returns to all-placeholder state |
| 3 | Batch-upload 30 files at once | All upload; server processes each; grid updates |
| 4 | Upload image named `the_happy_of_portrait.png` | Stop words filtered; portrait slot wins → portrait updates |
| 5 | Upload `happy_smiling.png` | Rightmost token wins → expression "smiling", not "happy" |

---

## Test Area D: Character Editor — Outfit Tabs

> Covers Slice 11 changes: the outfit sub-tab bar, claim popover, and
> per-outfit appearance/portrait/expression editing.

### D.1 Outfit Tab Bar Display

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open character editor for a character in a world with outfit definitions | **Default** tab is visible (always present) |
| 2 | Check tabs location | Tabs appear between the identity fields and the portrait card |
| 3 | **Default** tab styling | Active tab has accent background color |

### D.2 Claim Outfit

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Click **+ Claim** button | Popover appears listing unclaimed outfit names |
| 2 | Verify filtering | World's outfit definitions listed minus already-claimed ones |
| 3 | Click an outfit name in popover | New tab appears with the outfit name; popover closes; tab becomes active |
| 4 | Click **+ Claim** again | Popover shows remaining unclaimed outfits (claimed ones filtered out) |
| 5 | Claim all available outfits | **+ Claim** button still shows popover; popover says "No unclaimed outfits" |

### D.3 Outfit Tab Content — Default

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Select **Default** tab | Shows portrait + expression grid (same as before outfits) |
| 2 | Check appearance | No appearance textarea for default (uses character's base appearance field in another tab) |

### D.4 Outfit Tab Content — Claimed Outfit

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Select a claimed outfit tab | Shows: appearance textarea, portrait slot, expression grid |
| 2 | Enter outfit appearance text | "How they look in this outfit" placeholder shown |
| 3 | Upload outfit portrait | Portrait displayed; stored for this outfit only |
| 4 | Upload outfit expressions | Expressions displayed in grid; stored for this outfit only |
| 5 | Switch back to **Default** tab | Default portrait/expressions unchanged (outfit is separate) |
| 6 | Switch back to outfit tab | Outfit portrait/expressions still shown (data preserved) |

### D.5 Delete Outfit

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Click **×** on a non-Default outfit tab | Confirmation dialog appears: "Remove outfit '{name}' and all its images?" |
| 2 | Click **Cancel** | Dialog closes; tab and data unchanged |
| 3 | Click **×** and then **Remove** | Tab is removed; outfit data deleted; switches to Default tab |
| 4 | Verify **Default** tab has no × button | Default tab has no delete option (can't be removed) |
| 5 | Delete outfit, save, reload | Outfit is gone permanently |

### D.6 Outfit Tab Responsive

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Claim 6+ outfits | Tabs wrap to next line; horizontal scroll not forced |
| 2 | Mobile viewport | Tabs stack/scroll as needed on narrow screens |

### D.7 Outfit Persistence

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Claim an outfit, add appearance + portrait + 3 expressions | All data visible in outfit tab |
| 2 | Save the character | "Saved!" feedback shown |
| 3 | Reload the page | Outfit tab still present; all data restored |
| 4 | Open character in different browser/world-select | Same outfit data renders |

---

## Test Area E: World Editor — Outfit Definitions & Location Preference

> Covers Slice 12 changes: outfit definitions management and per-location
> outfit preference dropdown.

### E.1 Outfit Definitions Section

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open world editor | **Outfit Definitions** section visible (between lore/rules and locations) |
| 2 | Check hint text | "Define the outfits available in this world." description shown |
| 3 | Type an outfit name and press **Enter** | Name appears in the tag list below |
| 4 | Type an outfit name and click **Add** | Name appears in the tag list |
| 5 | Add multiple outfits (Casual, Formal, Beachwear) | All shown as tags with × remove buttons |
| 6 | Type empty/whitespace name | **Add** button disabled |

### E.2 Delete Outfit Definition

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Click **×** on an outfit tag | Tag is removed from list |
| 2 | Verify empty state | When all tags removed, shows "(no outfits defined yet)" |

### E.3 Max Outfits Limit

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Add 20 outfit definitions | All 20 accept |
| 2 | Try adding a 21st | Warning "Maximum 20 outfits" shown; Add button disabled |
| 3 | Delete one, then add one more | Count stays at 20 |

### E.4 No Duplicates

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Add outfit "Casual" | Tag appears |
| 2 | Type "Casual" again | Duplicate is NOT added (case-sensitive or case-insensitive check) |

### E.5 Persistence

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Add 3 outfit definitions | Tags displayed |
| 2 | Save world | "Save" feedback; page reloads / world list refreshes |
| 3 | Re-open world editor | All 3 outfit definitions still present |

### E.6 Location Outfit Preference

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open a location card in world editor | **Outfit Preference** dropdown visible (after image/photo field) |
| 2 | Click dropdown | Options: "— None —" + all defined outfit names |
| 3 | Select "Casual" | Dropdown shows "Casual" |
| 4 | Save world | Preference persists on reload |
| 5 | Add a new outfit "Formal" to definitions | Location dropdown now also shows "Formal" |
| 6 | Delete an outfit definition | Any location that had that preference is reset to "— None —" |

### E.7 World Editor Responsive

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Add 20 outfits on mobile | Tags wrap; no horizontal overflow |
| 2 | Location cards on mobile | Dropdown still functional and tappable |

---

## Test Area F: Gallery Page

> Covers Slice 13 changes: the `/gallery` route, grouped image display,
> enlarged modal, and delete flow.

### F.1 Navigation & Initial Load

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Navigate to `/gallery` | Page loads with three sections: Characters, Locations, Orphaned |
| 2 | Verify gallery opens from Settings | Settings has "Image Gallery" link card → click → navigates to /gallery |
| 3 | Check page heading | "Image Gallery" title shown |

### F.2 Character Section

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Verify character grouping | Characters grouped by name; each shows their outfits |
| 2 | Check default outfit | Character's portrait + expressions listed under no outfit label |
| 3 | Check claimed outfits | Each claimed outfit shows as a subgroup with outfit name label |
| 4 | Verify expression labels | Each expression image shows its expression name |

### F.3 Location Section

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Check location images | All location images listed; labeled by location name |
| 2 | Verify grouping | Locations grouped by world (world name shown) |

### F.4 Orphaned Section

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Check orphaned assets | Images with no character/location reference listed here |
| 2 | Verify labeling | Filename shown as label |
| 3 | Empty state | If no orphaned assets, shows "(no images)" |

### F.5 Search/Filter

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Type a character name in search | Only matching character's tiles shown (others hidden) |
| 2 | Type an expression name | Only matching expression tiles shown |
| 3 | Type a non-matching string | "No characters" / "(no images)" placeholders shown |
| 4 | Clear search | All tiles reappear |

### F.6 Image Thumbnails

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Check thumbnail sizing | All thumbnails are 120px wide; height follows image |
| 2 | Hover over thumbnail | Border color changes; delete button appears |
| 3 | Click thumbnail | Enlarged modal opens with full image |

### F.7 Enlarged Modal

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Open enlarged modal | Large image shown; filename displayed below |
| 2 | Modal overlay | Semi-transparent dark background; modal centered |
| 3 | Click outside modal | Modal closes |
| 4 | Check **Delete** button in modal | Red danger button shown; clicking triggers deletion (see F.8) |

### F.8 Delete from Gallery

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Hover over a tile | ✕ button appears |
| 2 | Click ✕ | Confirmation overlay: "Delete this image?" with Remove/Cancel |
| 3 | Click **Cancel** | Tile and image unchanged |
| 4 | Click **Remove** | Image deleted from filesystem; tile removed from gallery; all references cleared |
| 5 | Verify cascade | Character's portrait/expression reference also cleared |
| 6 | Navigate to character editor | Image removed from character's slot |

### F.9 Empty & Error States

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Delete all images in gallery | All sections show "(no characters)" / "(no location images)" / "(no images)" |
| 2 | Kill backend server | Gallery shows error banner with message |

---

## Test Area G: Date UI — Outfit-Aware Portraits

> Covers Slice 14 changes: the Portrait component's `outfit` prop and
> the server-side `activeOutfitName` resolution.

### G.1 Outfit Portrait on Date (Location with Preference)

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Create a location with outfitPreference = "Casual" | Set in World Editor |
| 2 | Ensure character has "Casual" outfit claimed + images uploaded | Outfit exists |
| 3 | Start a date at that location | Date plate portrait shows **Casual outfit's** portrait |
| 4 | During date → expression changes | Outfit's expression images are used |

### G.2 Expression Fallback

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Claim an outfit but only upload a portrait (no expressions) | Outfit exists with portrait, no expressionAssets |
| 2 | Start a date at a location preferring that outfit | Portrait shows outfit portrait; expressions fall back to default |

### G.3 No Outfit Preference (Default Behavior)

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Start a date at a location with outfitPreference = None | Character's default portrait + expressions used |
| 2 | Verify existing behavior preserved | Same as before the refactor |

### G.4 Synthetic Locations (room:, prop:)

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Start a date at the character's **private room** | Default outfit used (no outfit preference on synthetic venues) |
| 2 | Start a date at a **property** (owned/rented) | Default outfit used |

### G.5 Character Without Outfits

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Create a character in a world with outfit definitions but do NOT claim any | No outfits at all |
| 2 | Start a date at any location | Default outfit used (backward compatible) |

### G.6 Outfit Appearance in Prompt

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Start a date at an outfit-preferenced location | System prompt includes "Current outfit: Casual" |
| 2 | Check the Appearance line | Uses outfit appearance instead of default (when present) |
| 3 | Check "Preview prompt" in character editor | Not applicable — only visible in live date system prompt |

### G.7 Expression Crossfade

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Start a date with an active outfit | Portrait img has `key` prop (remount on expression change) |
| 2 | Send a message during date → character expression changes | Portrait cross-fades (320ms opacity animation) |

---

## Test Area H: Regression Tests

> Core functionality that must NOT be broken by the refactor.

### H.1 Character CRUD

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Create a character | Works; character appears in world selector |
| 2 | Edit all fields (name, age, description, etc.) | All save and reload correctly |
| 3 | Delete a character | Character removed; associated images deleted from filesystem |
| 4 | Verify shared assets NOT deleted | If asset shared with another character, it remains after delete |

### H.2 World CRUD

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Create a world | Works |
| 2 | Add locations with images | Images upload and display |
| 3 | Delete a world | World and its location images deleted; characters detached |
| 4 | Verify other worlds' images NOT deleted | Cascade is scoped to the deleted world only |

### H.3 Import/Export (Packs)

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Export a character with outfits (`.hmchr`) | File downloads; all outfit images included |
| 2 | Import the character into a different world | Character appears; outfit images imported with new IDs |
| 3 | Export a world with location images (`.hmwrld`) | File downloads; location images included |
| 4 | Import the world | All location images restored; character outfit images restored |

### H.4 Image Upload

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Upload an image via `/api/assets` with characterId | Asset stored with correct character_id |
| 2 | Upload an image without scope | Asset stored with null character_id/location_id |
| 3 | Upload a corrupted/minimal PNG | Server validates; accepts valid PNG magic bytes |
| 4 | Upload a non-PNG/JPEG | Server rejects with 400 |

### H.5 Date System

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Start a date | Date begins normally; messages stream |
| 2 | End date | Evaluation summary shown |
| 3 | Resume a date (refresh) | Date continues with previous context restored |

---

## Test Area I: Responsive Design

> Test all UI features across breakpoints.

### I.1 Desktop (1920×1080)

| Feature | Pass Criteria |
|---------|--------------|
| Character editor | Full layout; portrait 120px; 4-column grid visible |
| World editor | Sidebar + main content visible; outfit section readable |
| Gallery | Three sections side-by-side viewable; tiles wrap in rows |
| Date page | Date plate sidebar + message area; portrait visible |

### I.2 Tablet (768×1024)

| Feature | Pass Criteria |
|---------|--------------|
| Character editor | Single-column; portrait 64px; grid goes to 3 or 2 columns |
| World editor | Sidebar collapses or overlays |
| Gallery | Tiles adjust; no horizontal scroll |
| Date page | Dossier slides under or overlays |

### I.3 Mobile (375×667)

| Feature | Pass Criteria |
|---------|--------------|
| Character editor | Portrait 64px; grid may go to 2 columns; all buttons tappable |
| Expression grid | 2-column on smallest screens; cells touch-friendly (min 44px tap target) |
| Portrait modal | 90% width; scrollable; close/cancel easily tappable |
| Gallery | Single-column tiles; search usable |
| Outfit tabs | Wrapping or scrollable horizontally |

---

## Test Area J: Error Handling & Edge Cases

### J.1 Network Errors

| Scenario | Expected Behavior |
|----------|------------------|
| Backend down on page load | Error banner displayed; retry button/logic where applicable |
| Upload fails mid-way | Error message shown; existing data preserved |
| Save fails | Error shown; form data NOT lost (draft preserved) |
| Delete fails | Error shown; item NOT removed from UI |

### J.2 Race Conditions

| Scenario | Expected Behavior |
|----------|------------------|
| Click Save multiple times quickly | Only one save request sent (button disabled during save) |
| Upload while a generation is running | Both operations complete independently |
| Switch world while gallery is loading | Gallery shows new world's data (or handles stale response) |

### J.3 Data Integrity

| Scenario | Expected Behavior |
|----------|------------------|
| Upload image, delete character, verify image gone | Image removed from filesystem + DB |
| Upload image, delete world, verify location image gone | Image removed |
| Two characters share same portrait via pack import | Both characters reference same imported asset |
| Create outfit, delete world definition, location preference cleared | Location shows "None" |

### J.4 Off-by-One / Boundary

| Scenario | Expected Behavior |
|----------|------------------|
| 20th outfit definition accepted; 21st rejected | Limit enforced |
| Upload exactly MAX_UPLOAD_BYTES file | Accepted |
| Upload MAX_UPLOAD_BYTES + 1 file | Rejected with size error |
| Empty batch upload (0 files) | No-op or "No files" message |

---

## Approval Criteria

Before the release can be signed off, ALL of the following must pass:

### 🔴 Blocker (Must Pass — Release Blocked)

| ID | Criteria | Verification Method |
|----|----------|-------------------|
| **B1** | All 615 unit/integration tests pass | `pnpm test` |
| **B2** | Server TypeScript compilation clean | `tsc --noEmit -p apps/server/tsconfig.json` |
| **B3** | Web TypeScript compilation clean | `tsc --noEmit -p apps/web/tsconfig.json` |
| **B4** | Shared package TypeScript compilation clean | `tsc --noEmit -p packages/shared/tsconfig.json` |
| **B5** | Character can be created, edited, saved, and deleted | Manual test H.1 |
| **B6** | World can be created, edited, saved, and deleted | Manual test H.2 |
| **B7** | Image upload works (single and batch) | Manual tests B.2, C.5 |
| **B8** | Portrait modal opens, uploads, and saves | Manual test B.1–B.2 |
| **B9** | Expression grid displays and updates | Manual test C.1–C.4 |
| **B10** | Outfit tabs render, claim, edit, and delete | Manual test D.1–D.5 |
| **B11** | World editor outfit definitions add/remove/persist | Manual test E.1–E.5 |
| **B12** | Gallery loads, displays grouped images | Manual test F.1–F.4 |
| **B13** | Gallery delete cascade works | Manual test F.8 |
| **B14** | Date starts and progresses normally | Manual test H.5 |
| **B15** | Portrait renders without cropping (all contexts) | Manual test A.1–A.7 |
| **B16** | Initials fallback has visible height | Manual test A.2 |
| **B17** | No console errors during normal operation | Browser dev tools console |

### 🟡 High Priority (Must Pass for Production)

| ID | Criteria | Verification Method |
|----|----------|-------------------|
| **H1** | Round/small portrait variants correct | Manual test A.3–A.4 |
| **H2** | Character editor rail portrait not cropped | Manual test A.5 |
| **H3** | Profile rail portrait not cropped | Manual test A.6 |
| **H4** | Outfit portrait used during date when applicable | Manual test G.1 |
| **H5** | Expression fallback when outfit lacks expression | Manual test G.2 |
| **H6** | Default outfit used when no preference set | Manual test G.3 |
| **H7** | Batch upload auto-sorts correctly | Manual test C.5 |
| **H8** | Delete expression with confirmation | Manual test C.3 |
| **H9** | Claim outfit popover works | Manual test D.2 |
| **H10** | Delete outfit with confirmation | Manual test D.5 |
| **H11** | Location outfit preference persists | Manual test E.6 |
| **H12** | Gallery search filters correctly | Manual test F.5 |
| **H13** | Gallery enlarged modal opens/closes | Manual test F.7 |
| **H14** | Settings page links to gallery | Manual test F.1 |
| **H15** | Import/export packs with outfit images | Manual test H.3 |

### 🟡 Medium Priority

| ID | Criteria | Verification Method |
|----|----------|-------------------|
| **M1** | Reduced motion respected | Manual test A.8 |
| **M2** | Error states displayed for network failures | Manual test J.1 |
| **M3** | Empty states in gallery | Manual test F.9 |
| **M4** | Max outfit limit enforced (20) | Manual test E.3 |
| **M5** | No duplicate outfit definitions | Manual test E.4 |
| **M6** | Responsive layout at tablet (768×1024) | Manual test I.2 |
| **M7** | Responsive layout at mobile (375×667) | Manual test I.3 |
| **M8** | Synthetic locations use default outfit | Manual test G.4 |
| **M9** | Character without outfits backward compatible | Manual test G.5 |
| **M10** | Portrait modal upload error displayed | Manual test B.3 |

### 🟢 Low Priority (Polish)

| ID | Criteria | Verification Method |
|----|----------|-------------------|
| **L1** | Crossfade animation smooth (320ms) | Visual check |
| **L2** | Hover states consistent across all interactive elements | Visual check |
| **L3** | Focus-visible outlines present for keyboard navigation | Tab through page |
| **L4** | Batch upload hint text visible | Manual check |
| **L5** | Delete confirmation text clear and readable | Visual check |
| **L6** | Gallery tile labels don't overflow | Manual check |
| **L7** | Outfit tab × button accessible (title attribute) | Manual check |

---

## Test Execution Log (Template)

Use this template to track each test session:

```
Test Date: YYYY-MM-DD
Tester: [name]
Browser: Chrome/Firefox/Edge [version]
OS: Windows/macOS/Linux
Backend Commit: [sha]
Frontend Commit: [sha]

Blocker Tests:
  B1: ✅ / ❌
  B2: ✅ / ❌
  ...

High Priority:
  H1: ✅ / ❌
  ...

Medium Priority:
  M1: ✅ / ❌
  ...

Low Priority:
  L1: ✅ / ❌
  ...

Notes:
- Bugs found:
  1. [description] — [severity] — [status]
  2. ...
- Observations:
  - ...
```

---

## Bug Report Template

When bugs are found during testing, use this template:

```markdown
### Bug: [Short title]

**Area:** [CSS/Character Editor/World Editor/Gallery/Date UI]
**Severity:** Blocker / High / Medium / Low
**Test ID:** [e.g., B5, H3, M2]

**Steps to Reproduce:**
1. Go to ...
2. Click ...
3. ...

**Expected:** ...
**Actual:** ...

**Browser:** Chrome 123
**Viewport:** 1920×1080
**Screenshot:** [path]

**Notes:** [optional context]
```

---

## Automated Test Opportunities

These areas are good candidates for future Playwright/Cypress E2E tests:

| Test Area | Framework | Value |
|-----------|-----------|-------|
| Portrait modal open/close/save | Playwright | High |
| Expression grid render and delete | Playwright | High |
| Batch upload flow | Playwright | Medium |
| Gallery search filter | Playwright | Medium |
| Outfit tab switching | Playwright | High |
| World editor outfit CRUD | Playwright | Medium |
| Date startup with outfit | Playwright | High |
| Portrait rendering (visual diff) | Playwright/Screenshot | Medium |

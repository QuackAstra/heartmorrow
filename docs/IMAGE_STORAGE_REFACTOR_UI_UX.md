# Image Storage Refactor — UI/UX Evaluation

## Current State: All Portrait Contexts Cataloged

Every place in the app where `.portrait` is rendered, how it's sized, and whether it crops.

### Base Class (`apps/web/src/styles.css:677`)

```css
.portrait {
  position: relative; border-radius: var(--radius); overflow: hidden;
  background: linear-gradient(150deg, var(--accent-2), var(--accent));
  display: flex; align-items: center; justify-content: center;
  aspect-ratio: 3 / 4; width: 100%;
}
.portrait img {
  width: 100%; height: 100%; object-fit: cover; display: block;
}
```

**Problem**: `aspect-ratio: 3/4` + `object-fit: cover` forces ALL portrait images into a rigid portrait crop. A wide image (e.g. a landscape location photo) gets zoom-cropped. An uploaded expression image with different proportions gets squeezed.

### All Override Styles

| Context | File:Line | Override | Problem? |
|---------|-----------|----------|----------|
| **People gallery plates** | `styles.css:528` | `width: 94px` | ✅ Inherits 3:4 |
| **Dashboard scroll strip** | `dashboard.page.css:136` | `width: 100%` | ✅ Inherits 3:4 |
| **Date setup picker** | `date.page.css:50` | `width: 100%` | ✅ Inherits 3:4 |
| **Date preview** | `date.page.css:234` | `width: 70px` | ✅ Inherits 3:4 |
| **Date opening card** | `date.page.css:776` | `.date-opening-portrait` wrapper 84px | ✅ Inherits 3:4 |
| **Date dossier plate** | `date.page.css:1129-1132` | None on `.portrait` itself | ✅ Inherits 3:4 |
| **Date setup preview** | `styles.css:548` | `width: 64px` | ✅ Inherits 3:4 |
| **Character editor rail** | `creator.page.css:253` | `width: 120px; height: 120px` | ❌ Hardcoded square! |
| **Character editor mobile** | `creator.page.css:258` | `width: 64px; height: 64px` | ❌ Hardcoded square! |
| **Profile rail** | `profile.page.css:120` | `width: 128px; height: 128px` | ❌ Hardcoded square! |
| **World selector cast** | `worldselect.page.css:181` | `width: 100%; height: 100%` | ✅ Inherits 3:4 |
| **Phone comms avatar** | `phone-comms.css:136` | `width: 44px; height: 44px; border-radius: 50%` | ✅ Circular, intentional |
| **Phone faces avatar** | `phone-faces.css:136` | `width: 38px; height: 38px; border-radius: 50%` | ✅ Circular, intentional |
| **Round variant** | `styles.css:722` | `.portrait.round { aspect-ratio: 1; border-radius: 50% }` | ✅ Circular, intentional |
| **Small variant** | `styles.css:723` | `.portrait.sm { width: 46px; height: 46px }` | ✅ Square, intentional |
| **Medium variant** | `styles.css:724` | `.portrait.md { width: 76px }` | ✅ Inherits 3:4 |

### The Specific Problems

1. **Character Editor rail** (`.ce-portrait-img`): Forces 120×120 square. A portrait image gets cropped to a square → loses top/bottom.
2. **Profile rail** (`.prof-rail-img`): Forces 128×128 square. Same crop issue.
3. **Base `.portrait`** forces all images into 3:4, even when the uploaded image is a different ratio (e.g. a location photo at 16:9, or an expression image at 1:1).

---

## Proposed Changes

### Principle: Width-Fixed, Height-Dynamic

Every `.portrait` container sets a **fixed width** and lets the height follow the image's natural aspect ratio. Images use `object-fit: contain` (or no `object-fit` at all, letting the `<img>` tag's natural rendering handle it) instead of `object-fit: cover`.

This way:
- A 2:3 portrait image → fills width, height is 1.5× width (proper portrait)
- A 1:1 square image → fills width, height equals width
- A 16:9 location photo → fills width, height is 0.5625× width (widescreen)
- **No cropping, no distortion**

### CSS Changes

#### 1. Base `.portrait` class (`styles.css`)

```css
/* Before */
.portrait {
  aspect-ratio: 3 / 4; width: 100%;
}
.portrait img {
  width: 100%; height: 100%; object-fit: cover;
}

/* After */
.portrait {
  width: 100%;
  /* Remove fixed aspect-ratio — height follows the image */
  /* Keep the background gradient for the initials fallback */
}
.portrait img {
  width: 100%;
  height: auto;
  display: block;
  /* Remove object-fit — natural image rendering preserves aspect ratio */
}
```

#### 2. `initials` fallback needs a min-height

When no image is loaded (initials-only), the `.portrait` div collapses to 0 height. Add:

```css
.portrait .initials {
  font-size: 2.2rem;
  padding: 1em 0; /* gives vertical space when no image */
}
```

#### 3. Fix hardcoded squares

```css
/* Before */
.portrait.ce-portrait-img {
  width: 120px;
  height: 120px; /* ← remove this */
}
@media (max-width: 800px) {
  .portrait.ce-portrait-img { width: 64px; height: 64px; } /* ← remove height */
}

/* After */
.portrait.ce-portrait-img {
  width: 120px;
  /* height auto — follows image */
  max-height: 180px; /* cap so a 3:4 portrait doesn't overflow the editor rail */
}
@media (max-width: 800px) {
  .portrait.ce-portrait-img { width: 64px; max-height: 96px; }
}
```

```css
/* Before */
.prof-rail-img {
  width: 128px;
  height: 128px;
}

/* After */
.prof-rail-img {
  width: 128px;
  max-height: 192px; /* 3:4 cap */
}
```

#### 4. Round/small variants keep explicit sizing

The `.portrait.round` `.portrait.sm` `.portrait.md` cases are deliberate sizes (circular avatars, small inline faces). They should KEEP their fixed dimensions and `object-fit: cover` to fill the circle/square.

```css
.portrait.round {
  border-radius: 50%;
  aspect-ratio: 1; /* keep — circle needs square */
  box-shadow: ...;
}
.portrait.round img {
  width: 100%; height: 100%; object-fit: cover; /* keep — fill the circle */
}
.portrait.sm { width: 46px; height: 46px; }
.portrait.sm img { width: 100%; height: 100%; object-fit: cover; }
```

---

## Gallery Page — UI Concept

The new `/gallery` page needs its own visual language:

```
┌──────────────────────────────────────────────────┐
│  Gallery                                          │
│  [Search...]                    [Upload+]         │
├──────────────────────────────────────────────────┤
│                                                    │
│  ── Characters ──                                  │
│                                                    │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ │
│  │  img    │ │  img    │ │  img    │ │  img    │ │
│  │ Portrait│ │ happy   │ │ sad     │ │ angry   │ │
│  │         │ │         │ │         │ │         │ │
│  │ ┌─────┐ │ │ ┌─────┐ │ │ ┌─────┐ │ │ ┌─────┐ │ │
│  │ │  ✕  │ │ │ │  ✕  │ │ │ │  ✕  │ │ │ │  ✕  │ │
│  │ └─────┘ │ │ └─────┘ │ │ └─────┘ │ │ └─────┘ │ │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘ │
│                                                    │
│  ── Locations ──                                   │
│                                                    │
│  ┌─────────┐ ┌─────────┐                           │
│  │  img    │ │  img    │                           │
│  │ Café    │ │ Park    │                           │
│  └─────────┘ └─────────┘                           │
│                                                    │
│  ── Orphaned (unlinked) ──                         │
│  (no images)                                       │
│                                                    │
└──────────────────────────────────────────────────┘
```

### Gallery CSS Principles

- **Same grid as AssetPicker**: A flexible `display: flex; flex-wrap: wrap; gap` grid.
- **Images are width-fixed, height-dynamic**: `width: 120px; height: auto; max-height: 200px;`
- **Each tile**: Image + overlay label + delete button on hover.
- **Sections**: Separated by section headers with a mono kicker.
- **Empty sections**: Show "(no images)" in the muted style.

---

## Character Editor — Expression Grid Concept

The new expression grid replaces the current `AssetPicker` list:

```
┌─────────────────────────────────────┐
│  Portrait                           │
│  ┌─────────────────────────────┐   │
│  │                             │   │
│  │    [click to change]       │   │
│  │                             │   │
│  └─────────────────────────────┘   │
│                                     │
│  ── Expressions ──                  │
│                                     │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐     │
│  │ 🖼 │ │ 🖼 │ │ 🖼 │ │ 🖼 │     │
│  │happy│ │smile│ │flirt│ │tender│  │
│  │  ✕  │ │  ✕  │ │  ✕  │ │  ✕  │  │
│  └────┘ └────┘ └────┘ └────┘     │
│                                     │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐     │
│  │ 🖼 │ │ 🖼 │ │ 🖼 │ │ 🖼 │     │
│  │shy  │ │blush│ │thght│ │surpr│  │
│  │  ✕  │ │  ✕  │ │  ✕  │ │  ✕  │  │
│  └────┘ └────┘ └────┘ └────┘     │
│                                     │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐     │
│  │ 🖼 │ │ 🖼 │ │    │ │    │     │
│  │excit│ │bored│ │uncom│ │worr│  │
│  │  ✕  │ │  ✕  │ │     │ │     │  │
│  └────┘ └────┘ └────┘ └────┘     │
│                                     │
│  ┌────┐ ┌────┐ ┌────┐              │
│  │    │ │ 🖼 │ │ 🖼 │              │
│  │anno│ │sad │ │hurt│  │angry│    │
│  │    │ │  ✕  │ │  ✕  │ │  ✕  │     │
│  └────┘ └────┘ └────┘ └────┘     │
│                                     │
│  [Upload images]  [Pick existing]   │
└─────────────────────────────────────┘
```

### Expression Grid CSS

```css
.ce-expression-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 12px 0;
}

.ce-expression-cell {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px;
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-sm);
  background: var(--ink-2);
  transition: border-color 0.12s;
}
.ce-expression-cell:hover {
  border-color: var(--border-bright);
}

.ce-expression-thumb {
  width: 100%;
  /* Fixed width, dynamic height follows image */
  border-radius: 4px;
  overflow: hidden;
  background: var(--panel-2);
  min-height: 60px; /* placeholder space when no image */
  display: flex;
  align-items: center;
  justify-content: center;
}
.ce-expression-thumb img {
  width: 100%;
  height: auto;
  display: block;
}
.ce-expression-thumb .placeholder {
  font-size: 1.6rem;
  opacity: 0.3;
  color: var(--text-mute);
}

.ce-expression-label {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-dim);
  text-align: center;
}

.ce-expression-delete {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(224, 122, 130, 0.85);
  color: white;
  border: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  opacity: 0;
  transition: opacity 0.12s;
}
.ce-expression-cell:hover .ce-expression-delete {
  opacity: 1;
}
```

---

## Portrait Modal — UI Concept

Clicking the portrait opens a **modal** for changing it:

```
┌────────────────────────────────────┐
│  Change Portrait                    │
├────────────────────────────────────┤
│                                     │
│  ┌──────────────────────────────┐  │
│  │                              │  │
│  │     Current portrait         │  │
│  │     (large preview)          │  │
│  │                              │  │
│  └──────────────────────────────┘  │
│                                     │
│  ── Upload new ──                   │
│  [Choose file]                      │
│                                     │
│  ── Or pick from existing ──        │
│                                     │
│  ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐  │
│  │  │ │  │ │  │ │  │ │  │ │  │  │
│  └──┘ └──┘ └──┘ └──┘ └──┘ └──┘  │
│                                     │
│  [Cancel]           [Save]         │
└────────────────────────────────────┘
```

---

## World Editor — Outfit Definitions

```
┌─────────────────────────────────────┐
│  Outfit Definitions                  │
│                                     │
│  [Add outfit...]    [Add]          │
│                                     │
│  ┌────────────────────────────────┐ │
│  │ Casual                    [×]  │ │
│  ├────────────────────────────────┤ │
│  │ Formal                    [×]  │ │
│  ├────────────────────────────────┤ │
│  │ Beachwear                 [×]  │ │
│  └────────────────────────────────┘ │
│                                     │
│  These outfits are available to     │
│  characters in this world. Each     │
│  character can claim any subset.   │
└─────────────────────────────────────┘
```

Each name is a tag/token. Capped at ~20 entries. Draggable to reorder? Possibly over-engineered — a simple list with × delete is enough for MVP.

---

## Location — Outfit Preference

Each location card in the World Editor gains a dropdown:

```
Location: "Rooftop Bar"
┌─────────────────────────────────┐
│  Description: ...               │
│  Tags: ...                      │
│  Indoor: ☐                      │
│  Price tier: [Nice  ▼]          │
│  Image: [Choose file] [×]      │
│                                 │
│  Outfit preference:             │
│  [— None —          ▼]         │
│   — None —                      │
│   Casual                        │
│   Formal                        │
│   Beachwear                     │
└─────────────────────────────────┘
```

---

## Summary of Concrete CSS Changes Needed

| File | Change | Reason |
|------|--------|--------|
| `styles.css:677` | Remove `aspect-ratio: 3/4` from `.portrait` base | Let images keep natural ratio |
| `styles.css:685` | Change `height: 100%; object-fit: cover` to `height: auto` | No cropping |
| `styles.css` | Add `min-height` to `.portrait .initials` | Prevent collapsed placeholder |
| `creator.page.css:253` | Remove `height: 120px` from `.ce-portrait-img` | Fix square crop in editor |
| `creator.page.css:258` | Remove `height: 64px` from mobile editor | Fix square crop on mobile |
| `profile.page.css:120` | Remove `height: 128px` from `.prof-rail-img` | Fix square crop in profile |
| `styles.css:722` | Keep `.portrait.round { aspect-ratio: 1 }` | Circular avatars need square |
| `styles.css:723` | Keep `.portrait.sm { width: 46px; height: 46px }` | Small avatars need fixed size |
| New | `.ce-expression-grid` CSS | Expression grid for editor |
| New | `.ce-expression-cell` CSS | Expression cell styling |
| New | `.gallery-*` CSS | Gallery page styling |

### Outfit Tab UI Approach

Outfit tabs should be a **sub-tab bar** under the main editor tabs, sharing the identity/portrait section's space:

```
[Identity] [Personality] [Profile] [Relationships] [World]
    ↓
    ── Outfits ──
    [Default] [Casual] [Formal] [+ Claim]
    │           │
    │           └─ Appearance: "Wearing a blazer..."
    │              Portrait: [🖼] [×]
    │              Expressions: [grid...]
    │
    └─ (Default is always first, always present)
```

The **Claim button** opens a small popover listing unclaimed outfits from the world's `outfitDefinitions`, with a single click to add.

**Delete outfit button**: Shown as a small `[×]` on the outfit tab itself (not the first/default one), with a confirmation dialog.

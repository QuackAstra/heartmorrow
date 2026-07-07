# Image Storage Refactor — Requirements & Plan

## 1. Requirements

### 1.1 Scoped Character Images
- Images uploaded to a **character** are stored **with that character** (not in a global flat pool).
- The `assets` table gains a foreign-key relationship: `character_id` (nullable) and `location_id` (nullable).
- A character's images are displayed and managed **from the character editor** — no separate global asset picker for everyday use.

### 1.2 Auto-Sorting by Name (Batch Upload)
- When uploading one or more images **to a character**, filenames are parsed **token-by-token**:
  1. Strip the file extension.
  2. Split the stem on common delimiters: spaces, underscores, hyphens, commas, periods, parentheses, brackets, `+`, `-`, `_`, `|`, `/`, `\`, `·`.
  3. Filter out noise (empty tokens, single characters, very common noise words like "the", "a", "an", "of", "and", "for", "with", "in", "on", "at", "by", "no", "is", "it", "to", "from").
  4. Each remaining token, lowercased and trimmed, is matched against:
     - The canonical `EXPRESSIONS` list (e.g. "happy", "smiling", "angry")
     - The string "portrait" (for the portrait slot)
     - The world's `outfitDefinitions` list (e.g. "bikini", "casual", "formal")
- **Matching rules**: Since tokens and delimiters are both ignored, virtually any filename works:
  - `happy.png` → expression: `happy`
  - `Portrait.jpg` → portrait slot
  - `Emma_happy_bikini.png` → outfit: `bikini`, expression: `happy`
  - `Emma - Happy, blue bikini.jpeg` → outfit: `bikini`, expression: `happy`
  - `CharacterName_HAPPY_smiling_beach.png` → outfit: `beach`, expressions: `happy`, `smiling` (last expression wins if multiple match)
  - `portrait casual.png` → portrait slot + outfit: `casual`
  - `angry_formal.jpg` → outfit: `formal`, expression: `angry`
- If multiple expression tokens match, the **last one** wins (rightmost in the filename).
- If multiple outfit tokens match, the **last one** wins.
- If no expression token matches, the image is stored as type `other`.
- If no outfit token matches, it's assigned to the **default outfit**.
- This enables **batch uploading**: select a folder of files → each is auto-sorted to the correct character's outfit/expression slot by filename alone.

### 1.3 Cascade Deletion
- **Character deleted** → all associated image files (filesystem) and asset rows (database) are **deleted**.
- **World deleted** → all location images are deleted.
- No orphaned asset rows or stale files on disk.

### 1.4 Image Deletion from Character Editor
- Each expression slot and the portrait slot has a **delete/clear button** that removes the asset row + filesystem file.
- Confirmation dialog before destructive delete.

### 1.5 Expression Grid UI
- Expressions are displayed in a **responsive grid** (e.g., 4 columns).
- Each cell shows the expression image (or a placeholder if none), the expression name, and a delete button.
- Clicking the **portrait** opens a **modal** where the portrait can be changed (upload new / pick existing).

### 1.6 Scoped Location Images
- Location images (a location's photo) are stored **with the location**.
- The `LocationSchema` already has `imageAssetId` — but the asset row needs a `location_id` FK for cascade.
- When a world is deleted, **all location images** are deleted.

### 1.7 Import/Export (Images Always Included — MVP)
- **Character export** (`.hmchr`): images are ALWAYS included. No toggle for MVP.
- **Character import**: images are ALWAYS included. No toggle for MVP.
- **World export** (`.hmwrld`): images are ALWAYS included (already handled by `collectCharacterAssetIds` + `gatherAssets`).
- **World import**: images are ALWAYS included.
- *Future: a toggle can be added additively (a query param / schema field) without breaking existing packs.*

### 1.8 Global Image Gallery
- New route in **Settings** → button linking to `/gallery`.
- The gallery page displays **ALL images** in a grid, organized by:
  - **Characters** (grouped by character name, then by outfit)
  - **Locations** (grouped by location name within worlds)
  - **Orphaned** (images not linked to any character or location)
- Each image in the gallery can be:
  - **Viewed** (click to enlarge)
  - **Deleted** (with cascade awareness — warn if linked)
  - **Reassigned** to a different character/location/expression slot/outfit

### 1.9 Outfits System

#### 1.9.1 Concept
- Every character has a **default outfit** (the base `appearance` + `portraitAssetId` + `expressionAssets`).
- The **World** defines an optional list of additional outfit names (e.g. `"Casual"`, `"Formal"`, `"Beachwear"`).
- A **Character** can have an `OutfitState` for any subset of the world's defined outfit names.
- Each `OutfitState` has its own:
  - **`appearance`** (text description — how they look in this outfit)
  - **`portraitAssetId`** (outfit-specific portrait image)
  - **`expressionAssets`** (expression → asset id map, like the base character)
- **Locations** can declare an `outfitPreference` — which outfit name suits them best.
- When a date is set at a location with an `outfitPreference`, and the character has an `OutfitState` for that outfit, the date scene uses that outfit's appearance + portrait + expressions. Otherwise falls back to the default outfit.

#### 1.9.2 World Editor — Outfit Definitions
- New section in the World Editor: a list of outfit names the world supports.
- Each outfit is simply a name (string). Add/remove/reorder.
- These names are available for characters to define outfit states for, and for locations to preference.

#### 1.9.3 Character Editor — Outfit Tabs
- The portrait/expression section is the **Default Outfit** tab.
- Additional tabs appear for each outfit the character has defined (from the world's list).
- A button lets the character "claim" an outfit from the world's definitions — clicking it adds an outfit tab.
- Each outfit tab has its own:
  - **Appearance field** (linked textarea, LLM-generable)
  - **Portrait slot** (upload/pick image)
  - **Expression grid** (same 4-column grid as the default outfit)
- **Outfit images are stored as assets with `character_id` set**. The references are stored in the character's `outfits` JSON blob (`portraitAssetId` + `expressionAssets`). No separate metadata on the asset row needed — the character's `outfits` Record IS the canonical reference.
- **Batch upload with outfit naming**: Filenames are tokenized (split on `[ _-,.+()\[\]|/\\·]`, then filtered). Tokens are matched against `EXPRESSIONS` + `"portrait"` + the world's `outfitDefinitions`. Outfit and expression are resolved independently from the same token pool:
  - `Emma_happy_bikini.png` → outfit: `bikini`, expression: `happy`
  - `portrait casual.png` → outfit: `casual`, portrait slot
  - `angry_formal.jpg` → outfit: `formal`, expression: `angry`
  - `CharacterName_HAPPY_smiling_beach.png` → outfit: `beach`, expression: `smiling` (last expression token wins)
- No rigid prefix/separator convention — the filename just needs to **contain** the words somewhere.

#### 1.9.4 Location — Outfit Preference
- Each location's editor card gains an `outfitPreference` dropdown showing the world's outfit names (plus "None" = no preference).
- When set, the date system picks the best outfit for that location.

#### 1.9.5 LLM Generation
- When the LLM generates a character profile (via `generateCharacterProfile` or the unified generator), the world's `outfitDefinitions` are included in the prompt.
- The LLM generates an `appearance` description for each outfit.
- The schema `ProfileGeneration` gains an optional `outfitAppearances: Record<string, string>` field.

#### 1.9.6 Prompt Integration
- When a character is wearing a specific outfit, the prompt builder injects:
  ```
  Current outfit: Casual
  Appearance: Wearing a faded denim jacket over a band t-shirt, ripped jeans, and weathered sneakers.
  ```
- This replaces or supplements the base `appearance` line, so the LLM visualizes the character in the right clothes.

#### 1.9.7 Import/Export
- Outfit definitions on the world travel with the world share file (`.hmwrld`).
- Outfit states on characters travel with the character share file (`.hmchr`).
- Outfit images (portrait + expressions per outfit) are collected by `collectCharacterAssetIds()` and travel with the respective pack.
- `includeImages` toggle controls whether outfit images come along (same as portrait images).

---

## 2. Database Changes

### 2.1 Schema Migration (Additive)

```sql
-- New columns on assets table (additive via COLUMN_MIGRATIONS)
ALTER TABLE assets ADD COLUMN character_id TEXT REFERENCES characters(id) ON DELETE CASCADE;
ALTER TABLE assets ADD COLUMN location_id TEXT;
-- NOTE: location_id is a LOGICAL reference only — no FK constraint, because
-- locations are embedded JSON in the worlds table, not their own table.
-- Cascade deletion for location images is handled in application code
-- (worldsService.deleteWorld iterates locations and deletes their assets).
```

### 2.2 New Indexes

```sql
CREATE INDEX IF NOT EXISTS idx_assets_character ON assets(character_id);
CREATE INDEX IF NOT EXISTS idx_assets_location ON assets(location_id);
```

### 2.3 `AssetSchema` Update (`packages/shared/src/schemas/entities.ts`)

Add optional fields:
```ts
characterId: id.nullable().default(null),
locationId: id.nullable().default(null),
```

### 2.4 `AssetTypeSchema` Update

Add: `'portrait'` and `'expression'` are already valid types. No change needed, but the type system needs to support auto-sorting logic.

### 2.5 New Schemas (`packages/shared/src/schemas/entities.ts`)

```ts
/** One outfit a character can wear. Default outfit = the character's base fields. */
export const OutfitStateSchema = z.object({
  name: z.string().min(1),
  appearance: z.string().default(''),
  portraitAssetId: id.nullable().default(null),
  /** expression label -> asset id. Falls back to the default outfit's expression
   *  when this outfit has no image for a given expression. */
  expressionAssets: z.record(z.string(), z.string()).default({}),
});
export type OutfitState = z.infer<typeof OutfitStateSchema>;
```

### 2.6 Schema Updates

| Schema | New Field | Type |
|--------|-----------|------|
| `WorldSchema` | `outfitDefinitions` | `z.array(z.string()).default([])` |
| `CharacterSchema` | `outfits` | `z.record(z.string(), OutfitStateSchema).default({})` |
| `LocationSchema` | `outfitPreference` | `z.string().nullable().default(null)` |

---

## 3. API Changes

### 3.1 New / Modified Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/characters/:id/images/batch` | Upload multiple images to a character (multipart, multiple files). Auto-sorts by filename → portrait/expression/other. Supports outfit prefix (e.g. `casual_happy.png` → outfit "Casual"). |
| `GET` | `/api/gallery` | List ALL images grouped by character (with outfits) / location / orphaned. |

### 3.2 Existing Endpoint Modifications

| Method | Path | Change |
|--------|------|--------|
| `POST` | `/api/assets` | Accept optional `characterId` / `locationId` / `outfitName` fields in multipart metadata. |
| `DELETE` | `/api/characters/:id` | Cascade-delete all character's images (all outfits) before the DB delete. |
| `DELETE` | `/api/worlds/:id` | Cascade-delete all location images before the DB delete. |
| `GET` | `/api/packs/character/:id` | Images always included (no toggle needed for MVP). |
| `POST` | `/api/packs/export` | Images always included. |

---

## 4. Frontend Changes

### 4.1 New Page: Gallery (`/gallery`)

- Grid layout showing all images grouped by character (and their outfits) then by location.
- Each tile: thumbnail + name/label + delete button.
- Filter/search bar.
- Modal on click: enlarged view + reassignment controls.
- Accessible from Settings page.

### 4.2 New Page Route

```tsx
<Route path="/gallery" element={<Gallery />} />
```

### 4.3 Character Editor — Portrait & Outfits Section

**Important UI principle**: All portrait containers use **width-fixed, height-dynamic** sizing. The `.portrait` base class removes its hardcoded `aspect-ratio: 3/4` and `object-fit: cover` — instead, images render at their natural aspect ratio. Width is controlled by the container; height follows the image. See `IMAGE_STORAGE_REFACTOR_UI_UX.md` for full CSS details.

**Default Outfit tab**: Replaces the current `AssetPicker` with:

- **Portrait**: A clickable portrait that opens a modal for upload/replace. Shows a large preview. Below it: upload new / pick from existing.
- **Expression Grid**: A **4-column grid** of expression cells. Each cell shows:
  - Thumbnail image (width-fixed, height-dynamic) or a placeholder icon when empty.
  - Expression name label (mono, uppercase, muted).
  - Delete button (appears on hover, top-right corner, circular red button).
  - Clicking an empty cell opens an upload dialog. Clicking a populated cell replaces the image.
- **Batch upload button**: Opens a file picker accepting multiple files. Auto-sorts by name (see §1.2). Includes outfit prefix parsing.
- **Delete with confirmation**: Each delete action triggers a small confirmation dialog ("Remove this image?").

**Outfit Tabs**: For each outfit the character has defined:
- A **sub-tab bar** below the main editor tabs: `[Default] [Casual] [Formal] [+ Claim]`
- The Default tab is always present and selected by default.
- Each outfit tab mirrors the Default Outfit layout: appearance textarea, portrait slot, expression grid.
- **Claim Outfit button** (`+` tab): Opens a small popover listing unclaimed outfit names from the world's `outfitDefinitions`. Clicking one adds a new tab and an empty OutfitState to the character data.
- **Delete outfit button**: Small `×` on the outfit tab itself (not the Default tab), with a confirmation dialog. Removes the outfit's images and the tab.

### 4.4 World Editor — Outfit Definitions

- New section under the lore/rules card.
- Text input with Add button: type an outfit name, press Enter, it appears in the list.
- Outfit names are displayed as tags/tokens with a delete (×) button.
- Persisted as part of `world.locations` is unchanged — outfits are on the `world` itself.

### 4.5 Location — Outfit Preference in World Editor

- Each location card in the World Editor gains an `outfitPreference` dropdown.
- Populated from the world's `outfitDefinitions`, plus a "— None —" option.
- Saved as part of `WorldUpdate.locations[i].outfitPreference`.

### 4.6 Settings — Gallery Link

```tsx
<Link to="/gallery" className="set-card framed">
  <Icon name="image" size={22} />
  <div>
    <div className="kicker">{t('settings.gallery.kicker')}</div>
    <h2>{t('settings.gallery.head')}</h2>
    <p>{t('settings.gallery.blurb')}</p>
  </div>
</Link>
```

### 4.7 CSS System Changes

The `.portrait` base class in `apps/web/src/styles.css` is modified:

- **Remove** `aspect-ratio: 3/4` from `.portrait` — let images keep their natural aspect ratio.
- **Change** `.portrait img` from `height: 100%; object-fit: cover` to `height: auto` — no cropping.
- **Add** `min-height` to `.portrait .initials` — prevents collapsed placeholder when no image.
- **Keep** `.portrait.round { aspect-ratio: 1 }` — circular avatars need forced square.
- **Keep** `.portrait.sm { width: 46px; height: 46px }` — small avatars need fixed size.
- **Fix** `.ce-portrait-img` and `.prof-rail-img` — remove hardcoded `height` overrides that force squares on portrait images.
- **New** CSS classes for the expression grid, gallery page, and portrait modal.

See `IMAGE_STORAGE_REFACTOR_UI_UX.md` for the complete CSS specification.

---

## 5. Service Layer Changes

### 5.1 `asset-service.ts`

- `saveUploadedAsset()` — accept optional `characterId` / `locationId`. When set, the asset row stores these for scoped queries.
- `deleteAsset()` — when deleting, also remove image references from:
  - Character's `portraitAssetId`
  - Character's `expressionAssets` values
  - Character's `outfits[*].portraitAssetId`
  - Character's `outfits[*].expressionAssets` values
  - Location's `imageAssetId`
- `listCharacterAssets(characterId, outfitName?)` — new function. Filters assets by `character_id` (and optionally by checking if their id appears in the outfit's references).
- `listLocationAssets(worldId, locationId)` — new function.
- `getGallery()` — new function returning grouped assets (by character → outfit, by location, orphaned).

### 5.2 `character-service.ts`

- `deleteCharacter()` — before deleting the DB row, collect all character's asset ids:
  - `portraitAssetId`
  - All values from `expressionAssets`
  - All `portraitAssetId` values from each outfit
  - All values from each outfit's `expressionAssets`
  - Call `deleteAsset()` for each collected id **in a transaction**.
- `uploadCharacterImages(characterId, files[], world?)` — new function that processes batch uploads:
  1. For each file, extract the stem (no extension) and split into tokens:
     - Split on `[ _-,.+()\[\]|/\\·]`
     - Filter out empty tokens and single-character tokens
     - Filter out stop-words: `the`, `a`, `an`, `of`, `and`, `for`, `with`, `in`, `on`, `at`, `by`, `no`, `is`, `it`, `to`, `from`
     - Lowercase each token
  2. Match tokens (rightmost match wins):
     - Check each token against canonical `EXPRESSIONS` array → **expression**
     - Check each token against `"portrait"` → **portrait slot** (overrides expression)
     - Check each token against `world.outfitDefinitions` (if world provided) → **outfit name**
  3. If an outfit was matched: the asset is stored for that outfit. Update `character.outfits[outfitName].portraitAssetId` or `character.outfits[outfitName].expressionAssets[name]`.
  4. If no outfit was matched: the asset is stored for the default outfit. Update `character.portraitAssetId` or `character.expressionAssets[name]`.
  5. If no expression and no portrait token matched: store as type `other` with `characterId` set.
  6. Save each asset with `character_id` set.
- `resolveCharacterOutfit(characterId, outfitName)` — resolve an outfit state, falling back to default outfit for any missing expression images. Pure function, no side effects.

### 5.3 `world-service.ts`

- `deleteWorld()` — before the transaction that deletes the world:
  1. Collect all `imageAssetId` from every location.
  2. Call `getDb().transaction()` → delete each asset (row + file), then proceed with world deletion.
  - **No FK constraint** on `location_id` — pure application-level cascade.

### 5.4 `pack-service.ts`

- `collectCharacterAssetIds()` — also collect from `character.outfits[*].portraitAssetId` and `character.outfits[*].expressionAssets` values.
- `exportCharacterPack()` / `exportWorldPack()` — images always included. No toggle needed.

### 5.5 `prompt-builder.ts`

- `PromptContext` interface gains:
  ```ts
  activeOutfit: {
    name: string;
    appearance: string;
    portraitAssetId: string | null;
    expressionAssets: Record<string, string>;
  } | null;
  ```
- `buildPromptContextForSession()` — after resolving the location, check if `location.outfitPreference` is set AND the character has a matching outfit. If so, set `activeOutfit` in the context.
- `buildSystemPrompt()` — when `ctx.activeOutfit` is set, inject:
  - `Current outfit: Casual` (or whatever the outfit name is)
  - Replace the `Appearance:` line with the outfit's appearance description.
  - Keep the rest of CHARACTER DATA unchanged (personality, likes, etc. don't change with clothes).
- When `ctx.activeOutfit` is null, behavior is unchanged (uses `c.appearance`).

### 5.6 `character-from-image.ts` / character generation

- `ProfileGenerationSchema` gains `outfitAppearances: z.record(z.string(), z.string()).default({})`.
- `CharacterTemplateGenerationSchema` gains `outfitAppearances: z.record(z.string(), z.string()).catch({})`.
- `generateCharacterProfile()` — accepts optional `worldId`. When set, loads the world's `outfitDefinitions` and includes them in the prompt so the LLM can generate one appearance per outfit.
- `generateCharacterFromSources()` — the world is already available. Include `outfitDefinitions` in the build-stage prompt.
- `boundGeneratedTemplate()` — apply `boundText()` to each outfit appearance value.
- The generated `outfitAppearances` are mapped into the character's `outfits` field at save time (creating `OutfitState` entries with just the appearance set; portrait/expressions are added separately).

---

## 6. Implementation Order

| Step | What | Effort | Key Files |
|------|------|--------|-----------|
| 1 | **Shared schemas**: `AssetSchema.characterId`/`locationId`, `OutfitStateSchema`, `World.outfitDefinitions`, `Character.outfits`, `Location.outfitPreference`. Extend LLM generation schemas with `outfitAppearances`. | Small | `packages/shared/src/schemas/entities.ts`, `llm.ts` |
| 2 | **DB migration**: Add `character_id`, `location_id` columns + indexes to `assets` table. `location_id` has NO FK constraint. | Small | `apps/server/src/db/schema.ts` |
| 3 | **Asset service**: Scoped upload, cascade delete (walk all references: portrait, expressions, ALL outfits), list helpers, gallery query. | Medium | `apps/server/src/services/asset-service.ts` |
| 4 | **Character service**: Batch upload with auto-sort + outfit prefix parsing (`{outfit}_{slot}.ext`). Cascade delete on `deleteCharacter`. Outfit resolution helper. | Medium | `apps/server/src/services/character-service.ts` |
| 5 | **World service**: Cascade delete location images in `deleteWorld()` (application-level, since locations are JSON-in-world). | Small | `apps/server/src/services/world-service.ts` |
| 6 | **Prompt builder**: `PromptContext.activeOutfit` field. Outfit-aware appearance injection in `buildSystemPrompt()`. | Small | `apps/server/src/prompt/prompt-builder.ts` |
| 7 | **LLM generation**: Extend generation schemas + prompts with `outfitAppearances`. Pass world's `outfitDefinitions` into prompts. | Small | `packages/shared/src/schemas/llm.ts`, `apps/server/src/services/character-service.ts`, `apps/server/src/prompt/prompt-builder.ts` |
| 8 | **Pack service**: Extend `collectCharacterAssetIds()` for `character.outfits[*]`. Images always included — no toggle for MVP. | Small | `apps/server/src/services/pack-service.ts` |
| 9 | **API routes**: Add batch upload endpoint, extend existing asset upload, add gallery endpoint. | Medium | `apps/server/src/routes/assets.ts`, new gallery route, `apps/web/src/lib/api.ts` |
| 10 | **CSS system update**: Fix `.portrait` base class (remove forced `aspect-ratio: 3/4`, fix hardcoded squares on `.ce-portrait-img` and `.prof-rail-img`, add expression grid CSS). | Small | `apps/web/src/styles.css`, `apps/web/src/pages/creator.page.css`, `apps/web/src/pages/profile.page.css` |
| 11 | **Character Editor UI**: Portrait modal, expression grid (4-col), outfit sub-tabs, batch upload button, delete with confirm. | Large | `apps/web/src/pages/CharacterEditor.tsx`, `apps/web/src/pages/creator.page.css` |
| 12 | **World Editor UI**: Outfit definitions list (add/remove outfit names), location outfit preference dropdown per location card. | Medium | `apps/web/src/pages/WorldEditor.tsx` |
| 13 | **Gallery page + route + settings link**. | Medium | New `apps/web/src/pages/Gallery.tsx`, `apps/web/src/App.tsx`, `apps/web/src/pages/Settings.tsx` |
| 14 | **Date UI**: `Portrait` component reads active outfit's images. `ActiveDate` carries outfit name. | Small | `apps/web/src/components/Portrait.tsx`, `apps/server/src/services/conversation-service.ts` |

---

## 7. Data Model Summary

```
World
├── outfitDefinitions: string[]          ← outfit names available in this world
├── locations: Location[]
│   ├── imageAssetId: string | null
│   ├── outfitPreference: string | null  ← which outfit suits this location
│   └── ...

Character
├── appearance: string                   ← default outfit appearance
├── portraitAssetId: string | null       ← default outfit portrait
├── expressionAssets: Record<string, string>  ← default outfit expressions
├── outfits: Record<string, OutfitState>  ← keyed by outfit name
│   └── OutfitState
│       ├── appearance: string
│       ├── portraitAssetId: string | null
│       └── expressionAssets: Record<string, string>
└── ...

Asset
├── character_id: string | null          ← FK to character (or null for global)
├── location_id: string | null           ← FK for location images
└── ...
```

---

## 8. Design Principles

- **Deterministic > LLM**: Filename-based auto-sorting is a pure string-matching operation (case-insensitive comparison against canonical lists). Outfit resolution is a simple preference match. No LLM calls for runtime outfit selection.
- **Cascade safety**: Asset files are deleted only after the DB transaction succeeds. If the transaction rolls back, files are NOT deleted.
- **Backward compatibility**: Existing characters without outfits work exactly as before. The default outfit IS the character's base appearance/portrait/expressions.
- **No orphaned data**: Every asset must be reachable through a character, location, or the gallery.
- **Image inheritance**: If an outfit doesn't have an image for a specific expression, the default outfit's expression image is used as fallback. This lets creators define outfits with only a portrait and a few key expressions, without having to re-upload every expression.
- **Outfits are world-scoped**: Outfit names come from the world's definition list. A character can only wear outfits defined by the world they belong to.
- **Synthetic locations are outfit-unaware**: `room:` and `prop:` locations have no `outfitPreference`. Default outfit applies.
- **Location images use application-level cascade**: Since locations are JSON-in-world, `deleteWorld()` collects and deletes location images in application code. No FK constraint on `location_id`.
- **Images always travel in packs** for MVP. No toggle needed.
- **Outfit naming convention for batch uploads**: Token-based matching — split filename on delimiters, match each token independently against known vocabularies (expressions, "portrait", outfit names). No rigid prefix/separator convention. `Emma - Happy, blue bikini.jpeg` works identically to `emma_happy_bikini.png`.
- **Multiple tokens**: The rightmost matching expression token wins. The rightmost matching outfit token wins. Portrait keyword overrides expression slot. This lets filenames contain character names, descriptors, and other noise without breaking matching.
- **Width-fixed, height-dynamic**: All `.portrait` containers set a fixed width and let the height follow the image's natural aspect ratio. No hardcoded `aspect-ratio` or `height` overrides that force cropping. The one exception is `.portrait.round` (circular avatars) and `.portrait.sm` (small inline avatars), which need fixed square dimensions for layout stability.

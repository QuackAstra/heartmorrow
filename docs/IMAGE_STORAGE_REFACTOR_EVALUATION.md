# Architecture Evaluation — Image Refactor + Outfits

## Research Summary

Every system the plan touches has been examined. Here's what I found:

### 1. How Data Flows

```
World (DB row, JSON columns for locations/flags/config)
  ├── locations: Location[]        ← embedded JSON
  │     └── imageAssetId, priceTier, tags, indoor
  └── characters: Character[]      ← separate DB table with JSON columns
        ├── portraitAssetId, expressionAssets, appearance
        ├── likes[], dislikes[], datingStats{}  ← all JSON columns
        └── outfits?               ← (new) Record<string, OutfitState>

Session (date) → resolved location via resolveSessionLocation()
  → PromptContext built via buildPromptContextForSession()
    → PromptContext.location (resolved Location with imageAssetId, etc.)
    → buildSystemPrompt() injects appearance, portrait, etc.
      → LLM dialogue
```

### 2. Key Architectural Facts

| Fact | Implication for Plan |
|------|---------------------|
| **Locations are JSON-in-world**, not a separate table | No FK → no `ON DELETE CASCADE`. Location image deletion must be **application-level** in `deleteWorld()` |
| **Character already stores JSON blobs** (`expressionAssets`, `likes`, `datingStats`, `links`, `employment`) | Adding `outfits: Record<string, OutfitState>` is perfectly consistent with existing patterns |
| **World already stores JSON blobs** (`locations`, `featureFlags`, `gamblingConfig`) | Adding `outfitDefinitions: string[]` is consistent |
| **`resolveSessionLocation()`** generates synthetic locations for `room:` and `prop:` prefixes | These synthetic locations won't have `outfitPreference`, so they'll naturally fall back to default outfit |
| **`PromptContext`** is assembled in `buildPromptContextForSession()` with the resolved location | This is THE place to resolve the active outfit: `location.outfitPreference` → `character.outfits[name]` |
| **`buildSystemPrompt()`** hardcodes `c.appearance` at line 221 | Needs to conditionally use outfit appearance instead |
| **`Portrait` component** reads `character.portraitAssetId` and `character.expressionAssets` | Needs to accept optional outfit overrides |
| **`buildCharacterFromSourcesMessages()`** already receives the world | World's `outfitDefinitions` can be passed to the LLM for generation |
| **Existing `/api/assets` route** handles multipart upload with metadata fields | Can be extended with `characterId`/`outfitName` instead of creating duplicate routes |

---

## Plan Evaluation

### ✅ What Works Well

1. **FK columns on `assets` table** — correct approach. Simple, backward-compatible, enables `ON DELETE CASCADE` for characters.

2. **Outfits as JSON on character** — exactly how every other complex field works (`datingStats`, `expressionAssets`, `links`). Zero schema migration needed for the character table itself.

3. **Outfit definitions on world** — consistent with `featureFlags` and `gamblingConfig`. Read in one query.

4. **Expression fallback** — critical UX win. If an outfit only has a portrait, existing expressions still work.

5. **Filename auto-sort** — deterministic, no LLM needed. Matches the project's "Deterministic > Heuristic > LLM" principle.

### ⚠️ What Needs to Change

#### Issue 1: Import/Export Toggle Complexity

**Plan says**: Add `?includeImages=true` to packs export and import.

**Reality**: This adds ~6 new query params, modifies `PackExportRequestSchema`, adds toggle UI to export dialog AND import dialog. For the MVP, **images should always be included**. The toggle is a nice-to-have that can be added later without breaking changes (it's additive to the schema).

**Change**: Remove `includeImages` toggle from Phase 1. Always include images in packs. Document as future work.

#### Issue 2: Redundant Image Routes

**Plan says**: Create `/api/characters/:id/images`, `/api/characters/:id/images/:outfitName`, etc.

**Reality**: The existing `POST /api/assets` route already handles multipart uploads with metadata fields. The `AssetUploadFieldsSchema` can be extended with `characterId`, `locationId`, `outfitName`. The ONLY new route needed is the **batch upload** endpoint (`POST /api/characters/:id/images/batch`) which accepts multiple files and applies auto-sort logic.

**Change**: Don't create separate CRUD routes. Extend existing `POST /api/assets` with character/location scoping. Add only ONE new route for batch upload with auto-sort.

#### Issue 3: Location Cascade — Application-Level Only

**Plan says**: Add `location_id TEXT REFERENCES locations(id) ON DELETE CASCADE`.

**Reality**: There IS no `locations` table. Locations are JSON arrays inside the `worlds` table. `ON DELETE CASCADE` CANNOT work.

**Change**: `location_id` on assets is a **logical reference only** — no FK constraint. Cascade deletion happens in `deleteWorld()` by iterating each location's `imageAssetId` and calling `deleteAsset()`.

#### Issue 4: Outfit Naming Convention for Batch Uploads

**Plan says**: Match `portrait` and expression names from filenames.

**Reality**: For **per-outfit** uploads, we need an outfit prefix convention. E.g. `casual_portrait.png` → outfit "Casual", slot "portrait". `casual_happy.png` → outfit "Casual", expression "happy". Only needed when uploading to the character (not scoped to a specific outfit tab).

**Change**: Add outfit prefix parsing: `{outfitName}_{slot}.ext` where `{outfitName}` is NOT in the EXPRESSIONS list and IS in the world's `outfitDefinitions`. When matched, routes to that outfit's slot instead of the default.

#### Issue 5: PromptContext Needs activeOutfit

**Plan says**: "Prompt builder injects Current outfit:..." in section 5.5.

**Reality**: The prompt builder doesn't have access to the resolved outfit. The `PromptContext` needs a new field:

```ts
activeOutfit: {
  name: string;
  appearance: string;
  portraitAssetId: string | null;
  expressionAssets: Record<string, string>;
} | null;
```

This is resolved in `buildPromptContextForSession()` where both location and character are available.

#### Issue 6: ProfileGenerationSchema Extension Needs World Input

**Plan says**: Extend `ProfileGenerationSchema` with `outfitAppearances`.

**Reality**: `generateCharacterProfile()` currently takes `GenerateProfileInput` which doesn't have a world id. To pass outfit definitions to the LLM, the function signature needs updating to accept an optional world context.

**Minor issue**: the LLM prompting needs to include the list of outfit names so it can generate one appearance per outfit.

#### Issue 7: Avatar/Portrait Component for Dates

**Plan says**: Nothing about the date UI.

**Reality**: The `Portrait` component is used in the date scene to show the character's current expression. When an outfit is active, the component needs to look at the outfit's `portraitAssetId` and `expressionAssets` instead of the character's base ones.

**Change**: The `ActiveDate` type (returned by `getActiveDateForWorld`) should include `activeOutfitName: string | null` so the client can resolve the right images.

#### Issue 8: Collection of Outfit Assets in Packs Already Works

**Plan says**: Update `collectCharacterAssetIds()` to walk outfits.

**Reality**: ✅ This is correct and straightforward. The function already iterates `portraitAssetId` and `expressionAssets.values()`. Just needs one more loop over `Object.values(character.outfits)`.

---

## Revised Implementation Order

| Step | What | Effort | Dependencies |
|------|------|--------|-------------|
| 1 | **Shared schemas**: `AssetSchema` + `characterId`/`locationId`. `OutfitStateSchema`. `World.outfitDefinitions`. `Character.outfits`. `Location.outfitPreference`. | Small | None |
| 2 | **DB migration**: Add `character_id`, `location_id` columns + indexes to `assets` table. | Small | Step 1 |
| 3 | **Asset service**: Scoped upload, cascade delete (walk portrait/expressions/ALL outfits references), list helpers, gallery. | Medium | Steps 1-2 |
| 4 | **Character service**: Batch upload with auto-sort + outfit prefix parsing. Cascade delete on deleteCharacter. | Medium | Step 3 |
| 5 | **World service**: Cascade delete location images in deleteWorld. | Small | Step 3 |
| 6 | **Prompt builder**: `PromptContext.activeOutfit`. Outfit-aware appearance injection. | Small | Step 1 |
| 7 | **LLM generation**: Extend `ProfileGenerationSchema` + `CharacterTemplateGenerationSchema` with `outfitAppearances`. Update prompts. | Small | Step 1 |
| 8 | **Pack service**: Extend `collectCharacterAssetIds()` for outfits. (Images always included.) | Small | Steps 1, 3 |
| 9 | **Character Editor UI**: Portrait modal, expression grid, outfit tabs, batch upload, delete. | Large | Steps 1-8 |
| 10 | **World Editor UI**: Outfit definitions list, location outfit preference dropdown. | Medium | Step 1 |
| 11 | **Gallery page + route + settings link**. | Medium | Step 3 |
| 12 | **Date UI**: `Portrait` component reads active outfit's images. `ActiveDate` carries outfit name. | Small | Steps 1, 6 |

---

## Key Design Principles (Refined)

1. **Don't fight the existing patterns.** Outfits go in `character.outfits` (a JSON Record), just like `expressionAssets`. No new tables.

2. **Synthetic locations are outfit-unaware.** `room:` and `prop:` locations have no `outfitPreference`, so they always use the default outfit. This is correct behavior.

3. **Location images are application-level cascade.** Since locations are JSON-in-world, `deleteWorld()` must collect and delete location images in application code.

4. **Images always travel in packs for MVP.** The `includeImages` toggle adds UI+API surface with no immediate benefit. Add later.

5. **Outfit naming convention for batch uploads:** Files named `{outfit}_{expression}.ext` or `{outfit}_portrait.ext` route to that outfit. Files named `{expression}.ext` or `portrait.ext` route to the default outfit. This makes batch uploads work seamlessly across all outfits.

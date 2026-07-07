# Image Storage Refactor — Slice Implementation Plan

> **14 sequential slices**, each on its own branch, fully tested and verified before
> the next begins. See each `.github/prompts/slice-{N}.prompt.md` for the detailed
> implementation prompt.

---

## Overview

This refactor adds **scoped character/location images**, an **outfits system**,
and a **global gallery** to Heartmorrow. Everything is broken into thin vertical
slices — each a self-contained feature with schema changes, logic, tests, and
(where applicable) UI/UX verification.

### Dependency Graph

```
 1 (Schemas) ──→ 2 (DB) ──→ 3 (Asset Svc) ──→ 4 (Char Svc) ──→ 5 (World+Prompt)
                                                      │
                                                      ├─→ 6 (LLM Gen)
                                                      ↓
                                               7 (Pack Svc)
                                                      ↓
                                               8 (Routes)
                                                      ↓
                                          ┌───────┴───────┐
                                          ↓                ↓
                                     9 (CSS)        12 (World Editor)
                                          ↓                ↓
                                    10 (Char Editor)      │
                                          ↓                │
                                    11 (Char Outfits)     │
                                          ↓                ↓
                                    13 (Gallery) ──→ 14 (Date UI)
```

**Rules:**
- Slices are implemented **in order** — each depends on the previous.
- Before starting a slice, branch from `master` (or the previous merged branch).
- After merging, pull the updated `master` before branching for the next slice.

---

## Slice 1: Shared Schema Foundations

**Branch:** `slice-1-schema-foundations`

**Files changed:**
- `packages/shared/src/schemas/entities.ts` — Add `AssetSchema.characterId`, `AssetSchema.locationId`, `OutfitStateSchema`, `WorldSchema.outfitDefinitions`, `CharacterSchema.outfits`, `LocationSchema.outfitPreference`
- `packages/shared/src/schemas/api.ts` — Add `OutfitNameFields` to asset upload types
- `packages/shared/src/schemas/llm.ts` — Add `outfitAppearances` to `ProfileGenerationSchema` and `CharacterTemplateGenerationSchema`
- `packages/shared/src/index.ts` — Export new schemas
- `packages/shared/src/vocab.ts` — Export `STOP_WORDS` set if not already exported

**Test criteria:**
1. `AssetSchema` parses with optional `characterId` and `locationId`
2. `OutfitStateSchema` validates name, appearance, portraitAssetId, expressionAssets
3. `WorldSchema` parses with default `outfitDefinitions: []`
4. `CharacterSchema` parses with default `outfits: {}`
5. `LocationSchema` parses with default `outfitPreference: null`
6. `ProfileGenerationSchema` parses with default `outfitAppearances: {}`
7. Existing schemas still parse identically (backward compatibility)

**Verify:**
- `npx tsc --noEmit -p packages/shared/tsconfig.json`

---

## Slice 2: Database Migration

**Branch:** `slice-2-db-migration`

**Files changed:**
- `apps/server/src/db/schema.ts` — Add columns `character_id`, `location_id` to assets table via `COLUMN_MIGRATIONS`; add indexes
- `apps/server/src/db/repositories.ts` — Update `assetsRepo` row converter + insert/update to handle new columns

**Test criteria:**
1. Migration runs without error on fresh DB
2. Migration runs without error on existing DB (no duplicate column error)
3. `assetsRepo.insert()` stores `character_id` and `location_id`
4. `assetsRepo.get()` returns `characterId` and `locationId`
5. Indexes are created
6. Existing asset queries still work (backward compatibility)

**Verify:**
- `pnpm --filter @dsim/server exec vitest run` (all existing tests pass)

---

## Slice 3: Asset Service — Scoped Operations

**Branch:** `slice-3-asset-service`

**Files changed:**
- `apps/server/src/services/asset-service.ts` — Extend `saveUploadedAsset()` with optional `characterId`/`locationId`; add `listCharacterAssets()`, `listLocationAssets()`, `getGallery()`, `deleteAsset()` with reference cleanup (walk character portrait/expressions/outfits + location references)
- `apps/server/src/services/asset-service.test.ts` — New test file

**Test criteria:**
1. `saveUploadedAsset` with `characterId` stores it in the DB
2. `saveUploadedAsset` with `locationId` stores it in the DB
3. `listCharacterAssets(id)` returns only assets for that character
4. `listLocationAssets(worldId, locationId)` returns only assets for that location
5. `deleteAsset(id)` removes the DB row AND the filesystem file
6. `deleteAsset(id)` clears references from character's `portraitAssetId`, `expressionAssets`, and `outfits[*]` fields
7. `getGallery()` returns grouped result with characters/locations/orphaned sections
8. Backward compatible: existing `saveUploadedAsset` without scope fields still works

**Verify:**
- `pnpm --filter @dsim/server exec vitest run` (all tests pass, including new ones)

---

## Slice 4: Character Service — Cascade Delete & Batch Upload

**Branch:** `slice-4-character-service`

**Files changed:**
- `apps/server/src/services/character-service.ts` — Extend `deleteCharacter()` to cascade-delete all asset files before DB delete; add `uploadCharacterImages()` with filename auto-sort; add `resolveCharacterOutfit()` helper
- `apps/server/src/services/character-service.test.ts` — Update or add tests

**Test criteria:**
1. `deleteCharacter(id)` deletes all character assets (portrait, expressions, ALL outfits) from filesystem + DB
2. `uploadCharacterImages(charId, files, world)` with `happy.png` stores as default outfit expression `happy`
3. `uploadCharacterImages` with `portrait.jpg` stores as default outfit portrait
4. `uploadCharacterImages` with `emma_happy_bikini.png` stores as outfit `bikini` expression `happy`
5. `uploadCharacterImages` with `portrait casual.png` stores as outfit `casual` portrait
6. `uploadCharacterImages` with no matching expression/portrait tokens stores as type `other` with `characterId`
7. Rightmost matching expression token wins (e.g. `happy_smiling.png` → expression `smiling`)
8. Rightmost matching outfit token wins
9. `resolveCharacterOutfit(character, outfitName)` returns outfit state with fallback to default outfit for missing expression images
10. Seeded filename matching is deterministic (same filenames → same results)

**Verify:**
- `pnpm --filter @dsim/server exec vitest run` (all tests pass)

---

## Slice 5: World Cascade + Prompt Builder — Outfit Awareness

**Branch:** `slice-5-world-prompt`

**Files changed:**
- `apps/server/src/services/world-service.ts` — Extend `deleteWorld()` to cascade-delete location images (application-level, iterate location `imageAssetId` values)
- `apps/server/src/prompt/prompt-builder.ts` — Add `activeOutfit` to `PromptContext`; resolve active outfit in `buildPromptContextForSession()`; inject outfit appearance in `buildSystemPrompt()`
- `apps/server/src/services/world-service.test.ts` — Update or add tests

**Test criteria:**
1. `deleteWorld(id)` with `deleteCharacters=true` deletes all location image assets
2. `deleteWorld(id)` with `deleteCharacters=false` still deletes location image assets
3. Location images are cleaned up before the world DB row is deleted (application-level cascade)
4. `buildPromptContextForSession()` sets `activeOutfit` when location has `outfitPreference` AND character has that outfit
5. `buildPromptContextForSession()` leaves `activeOutfit` null when no outfit preference is set
6. `buildSystemPrompt()` injects "Current outfit: {name}" when `activeOutfit` is set
7. `buildSystemPrompt()` replaces the `Appearance:` line with the outfit's appearance when active
8. Existing prompt behavior is unchanged when `activeOutfit` is null

**Verify:**
- `pnpm --filter @dsim/server exec vitest run` (all tests pass)

---

## Slice 6: LLM Generation — Outfit Appearances

**Branch:** `slice-6-llm-generation`

**Files changed:**
- `packages/shared/src/schemas/llm.ts` — Already extended in Slice 1; verify `outfitAppearances` is present
- `apps/server/src/services/character-service.ts` — Update `generateCharacterProfile()` to accept optional `worldId` and pass outfit definitions in prompt; update `generateCharacterFromSources()` to include outfit definitions
- `apps/server/src/prompt/prompt-builder.ts` — Add outfit definition context to character generation prompts
- `apps/server/src/services/character-from-image.test.ts` — Update test to verify outfit appearances in generation

**Test criteria:**
1. `generateCharacterProfile()` with `worldId` includes outfit definitions in the LLM prompt
2. `generateCharacterProfile()` without `worldId` does NOT include outfit definitions (backward compat)
3. Generated `outfitAppearances` are mapped to `character.outfits` at save time (creating `OutfitState` entries with appearance set)
4. `boundGeneratedTemplate()` applies `boundText()` to each outfit appearance value
5. Existing character generation (no outfits) works identically

**Verify:**
- `pnpm --filter @dsim/server exec vitest run` (all tests pass)

---

## Slice 7: Pack Service — Outfit Asset Collection

**Branch:** `slice-7-pack-service`

**Files changed:**
- `apps/server/src/services/pack-service.ts` — Extend `collectCharacterAssetIds()` to walk `character.outfits[*].portraitAssetId` and `character.outfits[*].expressionAssets` values

**Test criteria:**
1. `collectCharacterAssetIds(character)` includes portrait from default outfit
2. `collectCharacterAssetIds(character)` includes expression assets from default outfit
3. `collectCharacterAssetIds(character)` includes portrait from each additional outfit
4. `collectCharacterAssetIds(character)` includes expression assets from each additional outfit
5. Character export includes all outfit images (always, no toggle)
6. World export includes all character + location images (always, no toggle)
7. Imported character has correct outfit images

**Verify:**
- `pnpm --filter @dsim/server exec vitest run` (all tests pass)

---

## Slice 8: API Routes + Client

**Branch:** `slice-8-api-routes`

**Files changed:**
- `apps/server/src/routes/assets.ts` — Extend `POST /api/assets` with optional `characterId`, `locationId`, `outfitName` fields in multipart metadata
- `apps/server/src/routes/characters.ts` — Add `POST /api/characters/:id/images/batch` endpoint (multipart, multiple files, auto-sort)
- `apps/server/src/routes/gallery.ts` — New route: `GET /api/gallery` (grouped response)
- `apps/server/src/app.ts` — Register gallery route
- `apps/web/src/lib/api.ts` — Add `api.uploadCharacterImages()`, `api.getGallery()`, extend `api.uploadAsset()`

**Test criteria:**
1. `POST /api/assets` with `characterId` saves scoped asset
2. `POST /api/assets` with `locationId` saves scoped asset
3. `POST /api/assets` without scope fields works as before
4. `POST /api/characters/:id/images/batch` with multiple files auto-sorts correctly
5. `POST /api/characters/:id/images/batch` with outfit-prefixed filenames routes to correct outfit
6. `GET /api/gallery` returns properly grouped response
7. All endpoints return proper error codes on bad input

**Verify:**
- `pnpm --filter @dsim/server exec vitest run` (all tests pass)
- Manual curl/Postman test of new endpoints

---

## Slice 9: CSS System Update

**Branch:** `slice-9-css-update`

**Files changed:**
- `apps/web/src/styles.css` — Fix `.portrait` base class (remove `aspect-ratio: 3/4`; change `object-fit: cover` to `height: auto`; add `min-height` to `.initials`; keep `.portrait.round` + `.portrait.sm`)
- `apps/web/src/pages/creator.page.css` — Fix `.ce-portrait-img` (remove hardcoded `height`; add `max-height`)
- `apps/web/src/pages/profile.page.css` — Fix `.prof-rail-img` (remove hardcoded `height`; add `max-height`)
- `apps/web/src/styles.css` — Add expression grid CSS classes (`.ce-expression-grid`, `.ce-expression-cell`, `.ce-expression-thumb`, `.ce-expression-label`, `.ce-expression-delete`)
- `apps/web/src/styles.css` — Add portrait modal CSS classes
- `apps/web/src/styles.css` — Add gallery page CSS classes

**Test criteria (UI/UX verification — MUST use browser):**
1. Open browser to character editor — portrait renders at natural aspect ratio, not cropped to square
2. Open browser to profile page — rail portrait renders at natural aspect ratio
3. Open browser to date page — all portrait instances render without cropping
4. Upload a wide image (e.g. 16:9) — it displays in full, not zoom-cropped
5. Upload a square image — it displays as square, not stretched
6. Verify `.portrait.round` (phone avatars) still renders as perfect circle
7. Verify `.portrait.sm` (small avatars) still has fixed dimensions
8. Empty portrait (initials only) has visible height, not collapsed

**Verify:**
- `npx tsc --noEmit -p apps/web/tsconfig.json`
- Visual check in browser for ALL portrait contexts

---

## Slice 10: Character Editor — Portrait Modal & Expression Grid

**Branch:** `slice-10-character-editor-portraits`

**Files changed:**
- `apps/web/src/pages/CharacterEditor.tsx` — Replace `AssetPicker` with:
  - Portrait: clickable image opening a modal for upload/replace
  - Expression grid: 4-column grid with thumbnails, labels, delete buttons
  - Batch upload button
  - Delete with confirmation dialog
- `apps/web/src/pages/creator.page.css` — Add expression grid CSS (or moved to styles.css in Slice 9)
- `apps/web/src/components/PortraitModal.tsx` — New component: modal for changing portrait
- `apps/web/src/i18n/locales/en/pages.json` — Add i18n keys for character editor portrait section

**Test criteria (UI/UX verification — MUST use browser):**
1. Open character editor — portrait is displayed correctly (width-fixed, height-dynamic)
2. Click portrait — modal opens showing current portrait + upload/pick options
3. Upload new portrait image — image appears immediately
4. Expression grid shows all expressions in 4-column grid
5. Empty expression cells show placeholder icon
6. Populated expression cells show thumbnail image + label
7. Hover over expression cell — delete button appears
8. Click delete on expression — confirmation dialog appears
9. Confirm delete — image is removed from grid
10. Upload via batch upload button — multiple files auto-sort to correct slots
11. Cancel delete — image remains

**Verify:**
- `npx tsc --noEmit -p apps/web/tsconfig.json`
- Full UI walkthrough in browser

---

## Slice 11: Character Editor — Outfit Tabs

**Branch:** `slice-11-character-editor-outfits`

**Files changed:**
- `apps/web/src/pages/CharacterEditor.tsx` — Add outfit sub-tab bar `[Default] [Casual] [Formal] [+ Claim]`; each outfit tab mirrors default layout (appearance, portrait, expression grid); claim outfit popover; delete outfit button
- `apps/web/src/i18n/locales/en/pages.json` — Add i18n keys for outfit tabs

**Test criteria (UI/UX verification — MUST use browser):**
1. Character editor shows `[Default]` tab with existing portrait/expression content
2. `[+ Claim]` button opens popover listing world's unclaimed outfit definitions
3. Click an outfit name in popover — new tab appears with empty appearance/portrait/expressions
4. Switch between Default and outfit tabs — content swaps correctly
5. Upload outfit portrait — stored for that outfit only
6. Upload outfit expression — stored for that outfit only, fallback to default when missing
7. Default outfit is NOT deletable (no × on Default tab)
8. Non-default outfit tab has × — click shows confirmation dialog
9. Confirm outfit deletion — tab is removed, outfit images are deleted
10. Cancel outfit deletion — tab remains

**Verify:**
- `npx tsc --noEmit -p apps/web/tsconfig.json`
- Full UI walkthrough in browser

---

## Slice 12: World Editor — Outfit Definitions & Location Preference

**Branch:** `slice-12-world-editor-outfits`

**Files changed:**
- `apps/web/src/pages/WorldEditor.tsx` — Add outfit definitions section (text input + Add; tag list with × delete; persisted to world); add `outfitPreference` dropdown to each location card
- `apps/web/src/i18n/locales/en/pages.json` — Add i18n keys for outfit definitions section

**Test criteria (UI/UX verification — MUST use browser):**
1. World editor shows "Outfit Definitions" section
2. Type outfit name + click Add — appears in the tag list
3. Add multiple outfits — all appear
4. Click × on an outfit tag — it's removed from the list
5. Save world — outfits persist on reload
6. Each location card shows an `outfitPreference` dropdown
7. Dropdown lists "— None —" plus all defined outfit names
8. Select an outfit preference and save — preference persists on reload
9. Add a new outfit definition — it appears in all location dropdowns
10. Delete an outfit definition — removed from all location dropdowns

**Verify:**
- `npx tsc --noEmit -p apps/web/tsconfig.json`
- Full UI walkthrough in browser

---

## Slice 13: Gallery Page

**Branch:** `slice-13-gallery`

**Files changed:**
- `apps/web/src/pages/Gallery.tsx` — New page component: grouped grid display (characters by outfit, locations, orphaned); thumbnail tiles with hover delete; click-to-enlarge modal
- `apps/web/src/App.tsx` — Add `<Route path="/gallery" element={<Gallery />} />`
- `apps/web/src/pages/Settings.tsx` — Add gallery link button
- `apps/web/src/i18n/locales/en/pages.json` — Add i18n keys for gallery page

**Test criteria (UI/UX verification — MUST use browser):**
1. Navigate to `/gallery` — page displays with sectioned grid
2. Character section shows characters grouped by outfit
3. Location section shows location images
4. Orphaned section shows unlinked images
5. Each thumbnail shows image + label
6. Hover over thumbnail — delete button appears
7. Click image — enlarged modal opens
8. Close modal — returns to grid
9. Delete image from gallery — confirmation dialog appears
10. Confirm delete — image removed from gallery and all character/location references
11. Settings page has gallery link — click navigates to /gallery
12. Empty sections show "(no images)" placeholder

**Verify:**
- `npx tsc --noEmit -p apps/web/tsconfig.json`
- Full UI walkthrough in browser

---

## Slice 14: Date UI — Outfit-Aware Portraits

**Branch:** `slice-14-date-ui-outfits`

**Files changed:**
- `apps/web/src/components/Portrait.tsx` — Accept optional `outfit` prop with overrides for `portraitAssetId` and `expressionAssets`
- `apps/server/src/services/conversation-service.ts` — Add `activeOutfitName` to `ActiveDate` type
- `apps/web/src/state/app-context.tsx` — Expose `activeOutfitName` from active date state
- `apps/web/src/pages/DatePage.tsx` — Pass outfit data to Portrait component

**Test criteria (UI/UX verification — MUST use browser):**
1. Start a date at a location with `outfitPreference` set — character displays outfit portrait
2. Character expressions during date use outfit's expression images (falling back to default when missing)
3. Start a date at a location without `outfitPreference` — character uses default outfit (existing behavior preserved)
4. Character with outfit shows outfit appearance in prompt context
5. Switch between expressions during date — correct outfit expression image is shown
6. Synthetic locations (room:, prop:) always use default outfit

**Verify:**
- `npx tsc --noEmit -p apps/web/tsconfig.json`
- `pnpm --filter @dsim/server exec vitest run` (all tests pass)
- Full date flow walkthrough in browser

---

## Branch Naming Convention

```
slice-{N}-{short-kebab-descriptor}
```

Examples: `slice-1-schema-foundations`, `slice-10-character-editor-portraits`

## Merge Order

Each slice must be **merged to `master`** before the next slice branches off.
No parallel branches — sequential only.

## Test Command Reference

```bash
# TypeScript compile checks
npx tsc --noEmit -p packages/shared/tsconfig.json
npx tsc --noEmit -p apps/server/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json

# Run all server tests
pnpm --filter @dsim/server exec vitest run

# Run specific test file
pnpm --filter @dsim/server exec vitest run -- src/services/asset-service.test.ts
```

## UI/UX Verification

Slices 9–14 require **browser-based UI verification**. Use `pnpm --filter @dsim/web exec vite` to
start the dev server, then manually walk through the test criteria in a browser.
Screenshots should be attached to the PR for visual changes.

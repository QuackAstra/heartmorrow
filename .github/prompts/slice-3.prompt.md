# Slice 3: Asset Service — Scoped Operations

## Scope

Extend the asset service with scoped upload, cascade-aware deletion, and gallery querying.
This is the core service that all other slices depend on.

## Files to Change

### `apps/server/src/services/asset-service.ts`

1. **Extend `SaveAssetInput` interface** — add optional fields:
   ```ts
   characterId?: string;
   locationId?: string;
   outfitName?: string;
   ```

2. **Extend `saveUploadedAsset()`** — pass `characterId` / `locationId` to the repo insert.

3. **Add `saveScopedAsset()`** — convenience wrapper that handles the save + auto-update character/world references.

4. **Rewrite `deleteAsset()`** — before deleting the DB row, walk ALL references and clear them:
   - Check if any character's `portraitAssetId` matches → clear it
   - Check all characters' `expressionAssets` values → clear matching key
   - Check all characters' `outfits[*].portraitAssetId` → clear it
   - Check all characters' `outfits[*].expressionAssets` values → clear matching key
   - Check all locations (iterate world locations) for matching `imageAssetId` → clear it
   - Then delete the file and DB row

   **Important:** This requires reading all worlds and characters. Be efficient — query only what's needed.

5. **Add `listCharacterAssets(characterId)`** — returns all assets where `character_id` matches.

6. **Add `listLocationAssets(worldId, locationId)`** — returns the single asset for `locationId` (locations have at most one image). Query by `location_id` on the assets table.

7. **Add `getGallery()`** — returns grouped result:
   ```ts
   interface GalleryResult {
     characters: Array<{
       characterId: string;
       characterName: string;
       outfits: Array<{
         outfitName: string | null; // null = default outfit
         portrait: Asset | null;
         expressions: Array<{ name: string; asset: Asset | null }>;
       }>;
     }>;
     locations: Array<{
       worldId: string;
       worldName: string;
       locationName: string;
       asset: Asset | null;
     }>;
     orphaned: Asset[];
   }
   ```

### `apps/server/src/services/asset-service.test.ts` — NEW FILE

Create a comprehensive test file:

1. `saveUploadedAsset` with `characterId` stores it correctly
2. `saveUploadedAsset` with `locationId` stores it correctly
3. `listCharacterAssets` returns only the character's assets
4. `listLocationAssets` returns the location's asset
5. `deleteAsset` removes DB row + filesystem file
6. `deleteAsset` clears reference from character's `portraitAssetId`
7. `deleteAsset` clears reference from character's `expressionAssets`
8. `deleteAsset` clears reference from character's `outfits[*].portraitAssetId`
9. `deleteAsset` clears reference from location's `imageAssetId`
10. `getGallery` groups assets correctly with characters, locations, orphaned
11. `getGallery` handles empty DB gracefully
12. Backward compatible: existing `saveUploadedAsset` without scope fields still works

## Test Helpers

Use the standard test helpers: `resetDb()`, create world/character helpers. See existing patterns in `pack.test.ts` or `character-service.test.ts`.

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
pnpm --filter @dsim/server exec vitest run -- src/services/asset-service.test.ts
pnpm --filter @dsim/server exec vitest run
```

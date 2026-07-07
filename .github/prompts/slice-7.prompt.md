# Slice 7: Pack Service — Outfit Asset Collection

## Scope

Extend the pack export/import system to include outfit images. Images are always included — no toggle for MVP.

## Files to Change

### `apps/server/src/services/pack-service.ts`

1. **Extend `collectCharacterAssetIds()`** — currently collects:
   - `c.portraitAssetId`
   - All values from `c.expressionAssets`
   
   Add collection from outfits:
   - All values of `c.outfits[*].portraitAssetId`
   - All values of `c.outfits[*].expressionAssets`
   
   The function signature is unchanged — it just walks more properties.

   ```ts
   // Existing code:
   if (c.portraitAssetId) into.add(c.portraitAssetId);
   for (const v of Object.values(c.expressionAssets)) if (v) into.add(v);
   
   // Add:
   for (const outfit of Object.values(c.outfits)) {
     if (outfit.portraitAssetId) into.add(outfit.portraitAssetId);
     for (const v of Object.values(outfit.expressionAssets)) if (v) into.add(v);
   }
   ```

2. **No changes needed to export/import functions** — since `collectCharacterAssetIds()` is the single source of truth for asset gathering, extending it automatically includes outfit images in exports. The `gatherAssets` helper (used by world export) also uses this function.

3. **No toggle needed** — images are always included for MVP. Document as future work if desired.

## Test Criteria

Update `pack.test.ts`:

1. Character with outfit has outfit portrait collected
2. Character with outfit has outfit expression images collected
3. Character with multiple outfits has all outfit images collected
4. `collectCharacterAssetIds` deduplicates if same asset used in multiple outfits
5. Character export (`.hmchr`) includes outfit images
6. Character import restores outfit images correctly (new asset IDs, remapped references)
7. World export includes all character + location images (unchanged behavior)
8. Character without outfits — existing behavior unchanged

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
pnpm --filter @dsim/server exec vitest run -- src/services/pack.test.ts
pnpm --filter @dsim/server exec vitest run
```

# Slice 4: Character Service — Cascade Delete & Batch Upload

## Scope

Extend `deleteCharacter()` to cascade-delete all associated assets. Add batch upload with filename auto-sort. Add outfit resolution helper.

## Files to Change

### `apps/server/src/services/character-service.ts`

1. **Extend `deleteCharacter(id)`** — before calling `charactersRepo.delete(id)`:
   - Collect all asset IDs:
     - `character.portraitAssetId`
     - All values from `character.expressionAssets`
     - All `portraitAssetId` values from each outfit
     - All values from each outfit's `expressionAssets`
   - Call `deleteAsset()` for each collected ID
   - Wrap in `getDb().transaction()` for atomicity
   - **Important:** Only delete assets that belong to THIS character (check `character_id`)

2. **Add `uploadCharacterImages(characterId, files, world?)`** — batch upload with auto-sort:
   ```ts
   export function uploadCharacterImages(
     characterId: string,
     files: Array<{ buffer: Buffer; originalFilename: string; mimeType: string }>,
     world?: World,
   ): Asset[]
   ```
   
   Algorithm per file:
   1. Extract stem (strip extension): `path.parse(originalFilename).name`
   2. Split stem on regex: `/[ _\-,.+()\[\]|/\\·]+/`
   3. Filter out:
      - Empty tokens
      - Single-character tokens
      - Stop words: `['the', 'a', 'an', 'of', 'and', 'for', 'with', 'in', 'on', 'at', 'by', 'no', 'is', 'it', 'to', 'from']`
   4. Lowercase each token
   5. Match tokens (rightmost wins):
      - If token === `'portrait'` → portrait slot
      - If token is in `EXPRESSIONS` list (from `vocab.ts`) → expression
      - If world is provided and token is in `world.outfitDefinitions` → outfit name
   6. Resolve slot:
      - If outfit matched + portrait matched → `character.outfits[outfit].portraitAssetId = asset.id`
      - If outfit matched + expression matched → `character.outfits[outfit].expressionAssets[expression] = asset.id`
      - If no outfit + portrait → `character.portraitAssetId = asset.id`
      - If no outfit + expression → `character.expressionAssets[expression] = asset.id`
      - If nothing matched → store as type `other` with `characterId` set
   7. Save asset with `characterId` and `character_id` in DB
   8. Save character via `charactersRepo.update()`

3. **Add `resolveCharacterOutfit(character, outfitName)`** — returns resolved outfit:
   ```ts
   export function resolveCharacterOutfit(
     character: Character,
     outfitName: string,
   ): { portraitAssetId: string | null; expressionAssets: Record<string, string>; appearance: string }
   ```
   - If character has `outfits[outfitName]`, merge with default:
     - portrait: outfit's portraitAssetId ?? character.portraitAssetId
     - expressionAssets: {...character.expressionAssets, ...outfit.expressionAssets} — outfit overrides win
     - appearance: outfit.appearance || character.appearance
   - If character doesn't have the outfit, return default outfit fields unchanged

### `apps/server/src/services/character-service.test.ts`

Add tests:

1. `deleteCharacter` deletes portrait asset file + DB row
2. `deleteCharacter` deletes all expression assets
3. `deleteCharacter` deletes all outfit assets
4. `deleteCharacter` does NOT delete assets belonging to OTHER characters
5. `uploadCharacterImages` with `happy.png` → default outfit expression `happy`
6. `uploadCharacterImages` with `portrait.jpg` → default outfit portrait
7. `uploadCharacterImages` with `emma_happy_bikini.png` → outfit `bikini` expression `happy`
8. `uploadCharacterImages` with `portrait casual.png` → outfit `casual` portrait
9. `uploadCharacterImages` with no matching tokens → type `other` with characterId
10. Rightmost expression token wins: `happy_smiling.png` → expression `smiling`
11. Rightmost outfit token wins: `casual_formal_happy.png` → outfit `formal`
12. Stop words filtered: `the happy of and portrait.png` → portrait
13. `resolveCharacterOutfit` returns default when character has no outfits
14. `resolveCharacterOutfit` returns outfit data merged with default fallbacks
15. Filename matching is deterministic (same input → same output every time)

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
pnpm --filter @dsim/server exec vitest run -- src/services/character-service.test.ts
pnpm --filter @dsim/server exec vitest run
```

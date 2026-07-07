# Slice 5: World Cascade + Prompt Builder — Outfit Awareness

## Scope

Add location image cascade to `deleteWorld()`. Make the prompt builder outfit-aware.

## Files to Change

### `apps/server/src/services/world-service.ts`

1. **Extend `deleteWorld(id, deleteCharacters)`** — before the transaction deletes the world:
   - Load the world to get its locations
   - Collect all `imageAssetId` values from `world.locations`
   - In the transaction, call `deleteAsset()` for each location image
   - **Important:** This is application-level cascade — there's no FK constraint on `location_id` because locations are JSON-in-world

   Placement: do this inside the `db.transaction()` callback, before `worldsRepo.delete(id)`.

### `apps/server/src/prompt/prompt-builder.ts`

2. **Extend `PromptContext` interface** — add:
   ```ts
   activeOutfit: {
     name: string;
     appearance: string;
     portraitAssetId: string | null;
     expressionAssets: Record<string, string>;
   } | null;
   ```

3. **Extend `buildPromptContextForSession()`** — after resolving the location:
   - Check if `location.outfitPreference` is set AND non-null
   - Check if the character has `character.outfits[location.outfitPreference]`
   - If both, set `activeOutfit` in the context using `resolveCharacterOutfit()` (from Slice 4)
   - If either is missing, set `activeOutfit: null`

4. **Extend `buildSystemPrompt()`** — when `ctx.activeOutfit` is set:
   - Add a line: `Current outfit: {name}`
   - Replace the `Appearance:` line with the outfit's appearance (instead of `c.appearance`)
   - Keep all other character data unchanged (personality, likes, etc.)
   - When `ctx.activeOutfit` is null, behavior is unchanged (uses `c.appearance`)

## Test Criteria

### World cascade tests (world-service.test.ts):

1. `deleteWorld(id)` with `deleteCharacters=true` deletes location image assets
2. `deleteWorld(id)` with `deleteCharacters=false` still deletes location image assets
3. Location images are deleted before the world DB row (transaction succeeds)
4. Location images are NOT deleted if transaction rolls back (safety)

### Prompt builder tests (prompt-coherence.test.ts or new test):

5. `buildPromptContextForSession()` sets `activeOutfit` when location has `outfitPreference` AND character has that outfit
6. `buildPromptContextForSession()` sets `activeOutfit: null` when location has no `outfitPreference`
7. `buildPromptContextForSession()` sets `activeOutfit: null` when character doesn't have the preferred outfit
8. `buildSystemPrompt()` with `activeOutfit` set — output contains "Current outfit: {name}"
9. `buildSystemPrompt()` with `activeOutfit` set — appearance line uses outfit appearance
10. `buildSystemPrompt()` with `activeOutfit: null` — output is identical to current behavior
11. Synthetic locations (`room:`, `prop:` prefixes) always result in `activeOutfit: null`

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
pnpm --filter @dsim/server exec vitest run -- src/services/world-service.test.ts
pnpm --filter @dsim/server exec vitest run -- src/services/prompt-coherence.test.ts
pnpm --filter @dsim/server exec vitest run
```

# Slice 6: LLM Generation — Outfit Appearances

## Scope

Update the LLM character generation to produce outfit appearances. The schemas were extended in Slice 1; now wire them up.

## Files to Change

### `apps/server/src/services/character-service.ts`

1. **Update `generateCharacterProfile()`** — accept optional `worldId` in its input:
   - When `worldId` is provided, load the world via `getWorld(worldId)`
   - Include the world's `outfitDefinitions` in the system prompt
   - The LLM generates one appearance per outfit name in `outfitAppearances`
   - When `worldId` is NOT provided, omit outfit context (backward compatible)

2. **Update `generateCharacterFromSources()`** — the world is already available:
   - Include `outfitDefinitions` from the world in the build-stage prompt
   - Map generated `outfitAppearances` to character's `outfits` field

3. **Add save logic** — after generation, map `outfitAppearances` to `OutfitState` entries:
   ```ts
   // For each outfit name + appearance in the generated result:
   character.outfits[name] = {
     name,
     appearance,
     portraitAssetId: null,
     expressionAssets: {},
   };
   ```

### `apps/server/src/prompt/prompt-builder.ts`

4. **Add prompt context for outfit generation** — in the character generation prompt section:
   - Include: "This world supports the following outfits: {list of names}"
   - Instruction: "For each outfit, write a brief appearance description (1-2 sentences describing how the character looks in that outfit — clothes, style, vibe)"

### `apps/server/src/services/character-from-image.test.ts`

5. **Update existing test** — verify that:
   - When `worldId` with `outfitDefinitions` is provided, the prompt includes outfit context
   - Generated `outfitAppearances` are mapped to character's `outfits` field
   - Existing tests without outfits still pass

## Test Criteria

1. `generateCharacterProfile()` with `worldId` includes outfit definitions in the LLM prompt
2. `generateCharacterProfile()` without `worldId` does NOT include outfit definitions (backward compat)
3. Generated `outfitAppearances` are mapped to `character.outfits` at save time
4. `boundGeneratedTemplate()` applies `boundText()` to each outfit appearance value
5. Existing character generation (no outfits) produces identical results
6. Each outfit appearance is stored as an `OutfitState` with only the appearance set (portrait/expressions null/empty)

## Note

Use `ScriptedAdapter` to mock LLM responses. The test should verify the prompt CONTENT (not the LLM call itself). See existing patterns in `character-from-image.test.ts`.

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
pnpm --filter @dsim/server exec vitest run -- src/services/character-from-image.test.ts
pnpm --filter @dsim/server exec vitest run
```

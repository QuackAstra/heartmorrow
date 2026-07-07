# Slice 1: Shared Schema Foundations

## Scope

Add all new shared schemas to `packages/shared/` — no server or UI changes yet.
This is the foundation every other slice depends on.

## Files to Change

### `packages/shared/src/schemas/entities.ts`

1. **`AssetSchema`** — add optional fields:
   ```ts
   characterId: id.nullable().default(null),
   locationId: id.nullable().default(null),
   ```

2. **`OutfitStateSchema`** — new schema:
   ```ts
   export const OutfitStateSchema = z.object({
     name: z.string().min(1),
     appearance: z.string().default(''),
     portraitAssetId: id.nullable().default(null),
     expressionAssets: z.record(z.string(), z.string()).default({}),
   });
   export type OutfitState = z.infer<typeof OutfitStateSchema>;
   ```

3. **`WorldSchema`** — add field:
   ```ts
   outfitDefinitions: z.array(z.string()).default([]),
   ```

4. **`CharacterSchema`** — add field:
   ```ts
   outfits: z.record(z.string(), OutfitStateSchema).default({}),
   ```

5. **`LocationSchema`** — add field:
   ```ts
   outfitPreference: z.string().nullable().default(null),
   ```

### `packages/shared/src/schemas/api.ts`

6. Add `characterId` / `locationId` / `outfitName` to asset upload schemas.
   - Find `AssetUploadFieldsSchema` or the multipart metadata schema and extend it.

### `packages/shared/src/schemas/llm.ts`

7. **`ProfileGenerationSchema`** — add:
   ```ts
   outfitAppearances: z.record(z.string(), z.string()).default({}),
   ```

8. **`CharacterTemplateGenerationSchema`** — add:
   ```ts
   outfitAppearances: z.record(z.string(), z.string()).catch({}),
   ```

### `packages/shared/src/index.ts`

9. Export `OutfitStateSchema` and `OutfitState` type.

## Test Criteria

Write a new test file `packages/shared/src/schemas/entities.test.ts` (or add to existing test):

1. `AssetSchema` parses with optional `characterId` and `locationId`
2. `OutfitStateSchema` validates: name required, appearance default empty, portraitAssetId nullable, expressionAssets default empty object
3. `OutfitStateSchema` rejects empty name
4. `WorldSchema` parses with default `outfitDefinitions: []`
5. `WorldSchema` includes `outfitDefinitions` when provided
6. `CharacterSchema` parses with default `outfits: {}`
7. `CharacterSchema` includes `outfits` record when provided
8. `LocationSchema` parses with default `outfitPreference: null`
9. `LocationSchema` parses with `outfitPreference` string
10. `ProfileGenerationSchema` parses with default `outfitAppearances: {}` — backward compatible with existing generated profiles
11. Existing `WorldSchema` input (no outfitDefinitions) still parses fine

## Verify

```bash
npx tsc --noEmit -p packages/shared/tsconfig.json
pnpm --filter @dsim/shared exec vitest run
```

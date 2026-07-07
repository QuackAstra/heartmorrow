# Slice 14: Date UI — Outfit-Aware Portraits

## Scope

Make the `Portrait` component outfit-aware. Pass active outfit information from the server through to the date scene.

## Files to Change

### `apps/server/src/services/conversation-service.ts`

1. **Extend `ActiveDate` type** (or the return type of `getActiveDateForWorld`) — add:
   ```ts
   activeOutfitName: string | null;
   ```

2. **Resolve active outfit name** — in the function that builds the active date response:
   - Load the session's location
   - If the location has `outfitPreference`, include it as `activeOutfitName`
   - If not, `activeOutfitName: null`

### `apps/web/src/components/Portrait.tsx`

3. **Extend `Portrait` props** — accept optional outfit override:
   ```ts
   export function Portrait({
     character,
     className = '',
     expression,
     memorial = false,
     crossfade = false,
     outfit, // NEW
   }: {
     character: Pick<Character, 'name' | 'portraitAssetId' | 'expressionAssets'>;
     className?: string;
     expression?: string | null;
     memorial?: boolean;
     crossfade?: boolean;
     outfit?: { // NEW
       portraitAssetId: string | null;
       expressionAssets: Record<string, string>;
     } | null;
   })
   ```

4. **Update asset resolution logic** — when `outfit` is provided:
   - Resolve expression asset from `outfit.expressionAssets` first, then fall back to `character.expressionAssets`
   - Resolve portrait from `outfit.portraitAssetId` first, then fall back to `character.portraitAssetId`
   - When `outfit` is null, behavior is identical to current

   ```tsx
   // New resolution logic:
   const expressionAssetId = expression
     ? (outfit?.expressionAssets[expression] ?? character.expressionAssets[expression])
     : undefined;
   const asset = assetById(expressionAssetId) ?? assetById(outfit?.portraitAssetId) ?? assetById(character.portraitAssetId);
   ```

### `apps/web/src/state/app-context.tsx`

5. **Expose `activeOutfitName`** — in the app context or date state:
   - If the active date response includes `activeOutfitName`, make it available
   - Load the full character's outfit data when needed

### `apps/web/src/pages/DatePage.tsx`

6. **Pass outfit to Portrait** — in the date scene, where `Portrait` is rendered:
   ```tsx
   // Resolve the active outfit from character.outfits[activeOutfitName]
   const activeOutfit = activeOutfitName && character.outfits[activeOutfitName]
     ? character.outfits[activeOutfitName]
     : null;
   
   <Portrait
     character={character}
     expression={currentExpression}
     outfit={activeOutfit}
     crossfade
   />
   ```

## Test Criteria (UI/UX — MUST verify in browser)

1. Start a date at a location with `outfitPreference` set — character displays the outfit's portrait
2. During the date, character expressions use the outfit's expression images
3. When an outfit doesn't have a specific expression image, fall back to default outfit's expression
4. Start a date at a location without `outfitPreference` — character uses default outfit (existing behavior unchanged)
5. Start a date in a world where the character has no outfits — default outfit used (backward compatible)
6. Synthetic locations (`room:`, `prop:`) always use default outfit
7. Character with outfit shows outfit appearance in the prompt context (visible in the system prompt)
8. Switch between expressions during date — outfit expression image cross-fades correctly
9. Portrait component renders correctly with all existing props (memorial, round, sm, etc.)

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
pnpm --filter @dsim/server exec vitest run
# Start dev server and run a full date flow in browser:
# pnpm --filter @dsim/web exec vite
```

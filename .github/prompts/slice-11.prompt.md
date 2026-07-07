# Slice 11: Character Editor — Outfit Tabs

## Scope

Add outfit sub-tabs to the character editor. Each tab mirrors the default outfit layout (appearance, portrait, expression grid). Add claim outfit and delete outfit functionality.

## Files to Change

### `apps/web/src/pages/CharacterEditor.tsx`

1. **Add outfit sub-tab bar** — below the main editor tabs, above the portrait section:
   ```tsx
   <div className="ce-outfit-tabs">
     <button className={activeOutfit === null ? 'active' : ''} onClick={() => setActiveOutfit(null)}>
       Default
     </button>
     {Object.keys(character.outfits).map(name => (
       <button key={name} className={activeOutfit === name ? 'active' : ''} onClick={() => setActiveOutfit(name)}>
         {name}
         {name !== 'default' && (
           <span className="ce-outfit-delete" onClick={(e) => { e.stopPropagation(); confirmDeleteOutfit(name); }}>
             ×
           </span>
         )}
       </button>
     ))}
     <button className="ce-outfit-claim" onClick={() => setShowClaimPopover(true)}>
       + Claim
     </button>
   </div>
   ```

2. **Claim Outfit popover** — when `showClaimPopover` is true:
   - Show a small popover/list below the button
   - List unclaimed outfit names from the world's `outfitDefinitions`
   - Filter out names already in `character.outfits`
   - Clicking a name:
     1. Creates a new `OutfitState` in `character.outfits[name]`
     2. Closes the popover
     3. Switches to the new tab

3. **Conditional rendering** — based on `activeOutfit`:
   - When `activeOutfit === null`: show default outfit portrait + expression grid (the existing content from Slice 10)
   - When `activeOutfit === name`: show that outfit's:
     - **Appearance textarea** (linked to `character.outfits[name].appearance`)
     - **Portrait slot** (reusing `PortraitModal` from Slice 10, but saving to `character.outfits[name].portraitAssetId`)
     - **Expression grid** (same 4-column grid, but using `character.outfits[name].expressionAssets`)

4. **Delete outfit** — when × on an outfit tab is clicked:
   - Show confirmation: "Remove outfit {name} and all its images?"
   - On confirm:
     1. Delete all assets referenced by that outfit (portrait + expressions)
     2. Delete `character.outfits[name]`
     3. Switch back to Default tab

5. **Save integration** — when saving the character:
   - Include the full `outfits` record in the character update
   - Ensure outfit images are saved with `character_id` set (handled by upload functions from earlier slices)

### `apps/web/src/i18n/locales/en/pages.json`

Add keys:
```json
{
  "character": {
    "outfits": {
      "default": "Default",
      "claim": "Claim",
      "claimOutfit": "Claim Outfit",
      "noOutfitsAvailable": "No outfits defined for this world",
      "deleteConfirm": "Remove outfit \"{name}\" and all its images?",
      "appearance": "Outfit appearance",
      "appearanceHint": "How they look in this outfit"
    }
  }
}
```

## Test Criteria (UI/UX — MUST verify in browser)

1. Open character editor — shows `[Default]` tab with existing portrait/expressions
2. `[+ Claim]` button is visible
3. Click `[+ Claim]` — popover lists world's outfit definitions (filtering out already-claimed ones)
4. Click an outfit name in popover — new tab appears; popover closes
5. Tab shows outfit name with × button (except Default which has no ×)
6. Switch between tabs — portrait and expression grid swap to outfit-specific content
7. Upload portrait in outfit tab — stored for that outfit only (not affecting default)
8. Upload expression in outfit tab — stored for that outfit only
9. Default outfit's expressions still show when outfit doesn't have that expression (fallback)
10. Click × on outfit tab — confirmation dialog appears
11. Confirm delete — tab removed; outfit images deleted from filesystem
12. Cancel delete — tab remains
13. Character save includes all outfit data
14. On reload, outfit tabs + content are restored

## Verify

```bash
npx tsc --noEmit -p apps/web/tsconfig.json
# Start dev server and walk through all interactions:
# pnpm --filter @dsim/web exec vite
```

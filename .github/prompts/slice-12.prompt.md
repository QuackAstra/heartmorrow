# Slice 12: World Editor — Outfit Definitions & Location Preference

## Scope

Add outfit definitions to the world editor (add/remove outfit names). Add `outfitPreference` dropdown to each location card.

## Files to Change

### `apps/web/src/pages/WorldEditor.tsx`

1. **Add Outfit Definitions section** — new section/card in the world editor form:
   ```tsx
   <section className="we-section">
     <h2>{t('worldEditor.outfitDefinitions.head')}</h2>
     <p className="we-hint">{t('worldEditor.outfitDefinitions.hint')}</p>
     
     {/* Add outfit input */}
     <div className="we-outfit-add">
       <input
         type="text"
         value={newOutfitName}
         onChange={(e) => setNewOutfitName(e.target.value)}
         onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOutfit(); } }}
         placeholder={t('worldEditor.outfitDefinitions.addPlaceholder')}
       />
       <button onClick={addOutfit} disabled={!newOutfitName.trim()}>
         {t('common:add')}
       </button>
     </div>
     
     {/* Outfit tags list */}
     <div className="we-outfit-list">
       {world.outfitDefinitions.map((name, i) => (
         <div key={i} className="we-outfit-tag">
           <span>{name}</span>
           <button
             className="we-outfit-remove"
             onClick={() => removeOutfit(i)}
             aria-label={`Remove ${name}`}
           >
             ×
           </button>
         </div>
       ))}
       {world.outfitDefinitions.length === 0 && (
         <p className="we-empty">{t('worldEditor.outfitDefinitions.empty')}</p>
       )}
     </div>
   </section>
   ```

2. **State management:**
   - `newOutfitName` — controlled input for the add field
   - `addOutfit()` — adds to `world.outfitDefinitions` array, clears input
   - `removeOutfit(index)` — removes from array
   - Max ~20 entries (show warning if exceeded)

3. **Add `outfitPreference` dropdown to each location card:**
   - For each location in `world.locations`:
     ```tsx
     <div className="we-field">
       <label>{t('worldEditor.location.outfitPreference')}</label>
       <select
         value={location.outfitPreference ?? ''}
         onChange={(e) => updateLocationField(i, 'outfitPreference', e.target.value || null)}
       >
         <option value="">— {t('worldEditor.location.noPreference')} —</option>
         {world.outfitDefinitions.map((name) => (
           <option key={name} value={name}>{name}</option>
         ))}
       </select>
     </div>
     ```

4. **Save integration:**
   - The world update already sends the full locations array — adding `outfitPreference` to each location object is all that's needed
   - Outfit definitions are already part of `WorldSchema` — ensure the save includes them

### `apps/web/src/i18n/locales/en/pages.json`

Add keys:
```json
{
  "worldEditor": {
    "outfitDefinitions": {
      "head": "Outfit Definitions",
      "hint": "Define the outfits available in this world. Characters can claim any subset.",
      "addPlaceholder": "Add outfit...",
      "empty": "No outfits defined yet",
      "maxReached": "Maximum 20 outfits"
    },
    "location": {
      "outfitPreference": "Outfit preference",
      "noPreference": "None"
    }
  }
}
```

## Test Criteria (UI/UX — MUST verify in browser)

1. Open world editor — "Outfit Definitions" section is visible
2. Type outfit name + press Enter — appears in the list
3. Type outfit name + click Add — appears in the list
4. Add multiple outfits — all appear as tags with × buttons
5. Click × on an outfit tag — it's removed
6. Add 20 outfits — works
7. Try adding 21st — warning shown or button disabled
8. Save world — outfits persist after reload
9. Each location card shows "Outfit preference" dropdown
10. Dropdown has "[None]" plus all defined outfit names
11. Select an outfit preference — dropdown shows selected value
12. Save world — preference persists after reload
13. Add new outfit definition — appears in all location dropdowns
14. Delete outfit definition — removed from all location dropdowns (world.locations[i].outfitPreference set to null if it was using the deleted outfit)

## Verify

```bash
npx tsc --noEmit -p apps/web/tsconfig.json
# Start dev server and walk through all interactions:
# pnpm --filter @dsim/web exec vite
```

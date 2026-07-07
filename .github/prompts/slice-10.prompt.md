# Slice 10: Character Editor — Portrait Modal & Expression Grid

## Scope

Replace the current `AssetPicker` in the character editor with a portrait modal + expression grid. Add batch upload and delete with confirmation.

## Files to Change

### `apps/web/src/components/PortraitModal.tsx` — NEW FILE

Create a modal component for changing portrait:
```tsx
export function PortraitModal({
  characterId,
  currentAssetId,
  onClose,
  onSaved,
}: {
  characterId: string;
  currentAssetId: string | null;
  onClose: () => void;
  onSaved: (asset: Asset) => void;
}) {
  // State: current preview, file input, existing assets picker
  // Layout:
  // ┌──────────────────────┐
  // │  Change Portrait      │
  // │  [large preview]     │
  // │  Upload new: [file]  │
  // │  Pick existing: grid │
  // │  [Cancel] [Save]     │
  // └──────────────────────┘
  // On upload: call api.uploadAsset with characterId
  // On pick: select existing asset
  // On save: call onSaved with the asset
}
```

### `apps/web/src/pages/CharacterEditor.tsx`

1. **Replace the current `AssetPicker`** with a Portrait + Expression Grid section.

2. **Portrait section** (replaces the current single image picker):
   - Show current portrait in a clickable container (width-fixed, `.ce-portrait-img` class)
   - Click opens `PortraitModal`
   - On modal save, update `character.portraitAssetId`

3. **Expression Grid section** (new, below portrait):
   - Render a 4-column grid using `EXPRESSIONS` list (from `@dsim/shared`)
   - Each cell shows:
     - Thumbnail or placeholder icon
     - Expression name label (mono, uppercase)
     - Delete button on hover (circular, red)
   - Clicking empty cell → upload dialog for that expression
   - Clicking populated cell → replace image for that expression

4. **Batch upload button**:
   - Below the expression grid
   - `<input type="file" multiple accept="image/*" />`
   - On file select, call `api.uploadCharacterImages(characterId, files)`
   - Refresh the character data on success

5. **Delete with confirmation**:
   - Each delete action (portrait or expression) shows a small confirmation
   - Use existing `ConfirmDialog` component if available, or inline confirmation
   - "Remove this image?" with [Cancel] [Remove] buttons

6. **State management**:
   - Track `expressionRows: Array<{ name: string; assetId: string | null }>`
   - Map from `character.expressionAssets` on load
   - Update on upload/delete

### `apps/web/src/i18n/locales/en/pages.json`

Add keys:
```json
{
  "character": {
    "portrait": {
      "change": "Change Portrait",
      "upload": "Upload new",
      "pick": "Or pick from existing",
      "remove": "Remove this image?"
    },
    "expressions": {
      "title": "Expressions",
      "upload": "Upload expression",
      "remove": "Remove this expression image?"
    },
    "batchUpload": "Upload images",
    "batchUploadHint": "Select multiple files — names are auto-sorted to the correct expression slots"
  }
}
```

## Test Criteria (UI/UX — MUST verify in browser)

1. Open character editor — portrait displays correctly (width-fixed, height-dynamic)
2. Click portrait — modal opens showing current portrait
3. Upload new portrait via modal — image updates immediately
4. Close modal — no changes saved
5. Expression grid shows all 18 expressions in 4-column grid
6. Empty expression cells show placeholder icon (e.g. "+")
7. Populated expression cells show thumbnail image + uppercase label
8. Hover over expression cell — red delete button appears
9. Click delete — confirmation dialog appears
10. Confirm delete — image is removed from grid and from expressionAssets
11. Click empty expression cell — file dialog opens
12. Upload single expression image — cell updates with thumbnail
13. Batch upload multiple files with matching names — all auto-sort correctly
14. Upload file with no matching expression — stored as `other` type
15. Cancel delete — image remains

## Verify

```bash
npx tsc --noEmit -p apps/web/tsconfig.json
# Start dev server and walk through all interactions:
# pnpm --filter @dsim/web exec vite
```

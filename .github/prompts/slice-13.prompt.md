# Slice 13: Gallery Page

## Scope

Create a new `/gallery` page showing all images grouped by character (with outfits), locations, and orphaned. Add a gallery link in Settings.

## Files to Change

### `apps/web/src/pages/Gallery.tsx` — NEW FILE

Create a full gallery page component:

```tsx
export function Gallery() {
  const { t } = useTranslation(['pages', 'common']);
  const [gallery, setGallery] = useState<GalleryResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Load gallery data on mount
  // Filter locally by search query (match asset filename, character name, location name, outfit name)

  // Sections (filtered):
  // 1. Characters — grouped by character, then by outfit
  //    Each outfit section: portrait + expression thumbnails
  // 2. Locations — grouped by world, then by location name
  // 3. Orphaned — assets with no character_id and no location_id

  // Each tile:
  // - Thumbnail (width-fixed, height-dynamic)
  // - Label (expression name / outfit name / location name)
  // - Delete button (hover, with confirmation)
  
  // Click thumbnail → open enlarged modal
  // Modal: large image, delete button, close button
}
```

Structure:
```tsx
<div className="page page-gallery">
  <header className="page-header">
    <h1>{t('gallery.title')}</h1>
    <div className="gallery-search">
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={t('gallery.search')}
      />
    </div>
  </header>

  {/* Characters section */}
  <section className="gallery-section">
    <div className="gallery-section-header">Characters</div>
    {filteredCharacters.map(char => (
      <div key={char.characterId} className="gallery-group">
        <h3>{char.characterName}</h3>
        {char.outfits.map(outfit => (
          <div key={outfit.outfitName ?? 'default'} className="gallery-subgroup">
            {outfit.outfitName && (
              <span className="gallery-outfit-label">{outfit.outfitName}</span>
            )}
            <div className="gallery-grid">
              {/* Portrait tile */}
              {outfit.portrait && <GalleryTile ... />}
              {/* Expression tiles */}
              {outfit.expressions.filter(e => e.asset).map(...)}
            </div>
          </div>
        ))}
      </div>
    ))}
    {filteredCharacters.length === 0 && <p className="gallery-empty">(no characters)</p>}
  </section>

  {/* Locations section */}
  <section className="gallery-section">
    <div className="gallery-section-header">Locations</div>
    {/* Grouped by world */}
  </section>

  {/* Orphaned section */}
  <section className="gallery-section">
    <div className="gallery-section-header">Orphaned (unlinked)</div>
    <div className="gallery-grid">
      {orphaned.map(asset => <GalleryTile ... />)}
    </div>
    {orphaned.length === 0 && <p className="gallery-empty">(no images)</p>}
  </section>
</div>
```

### Gallery tile sub-component:
```tsx
function GalleryTile({ asset, label, onDelete }: { asset: Asset; label: string; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  
  if (confirming) {
    return (
      <div className="gallery-tile gallery-tile-confirm">
        <p>Delete this image?</p>
        <button onClick={() => { onDelete(); setConfirming(false); }}>Remove</button>
        <button onClick={() => setConfirming(false)}>Cancel</button>
      </div>
    );
  }
  
  return (
    <div className="gallery-tile">
      <img src={assetUrl(asset.path)} alt={asset.altText || label} />
      <div className="gallery-tile-label">{label}</div>
      <button className="gallery-tile-delete" onClick={() => setConfirming(true)}>✕</button>
    </div>
  );
}
```

### Enlarged view modal:
```tsx
{selectedAsset && (
  <div className="gallery-modal-overlay" onClick={() => setSelectedAsset(null)}>
    <div className="gallery-modal" onClick={(e) => e.stopPropagation()}>
      <img src={assetUrl(selectedAsset.path)} alt={selectedAsset.altText || ''} />
      <div className="gallery-modal-info">
        <span>{selectedAsset.filename}</span>
        <button onClick={() => confirmAndDelete(selectedAsset.id)}>Delete</button>
        <button onClick={() => setSelectedAsset(null)}>Close</button>
      </div>
    </div>
  </div>
)}
```

### `apps/web/src/App.tsx`

Add the route:
```tsx
<Route path="/gallery" element={<Gallery />} />
```

### `apps/web/src/pages/Settings.tsx`

Add a gallery link card:
```tsx
<Link to="/gallery" className="set-card framed">
  <Icon name="image" size={22} />
  <div>
    <div className="kicker">{t('settings.gallery.kicker')}</div>
    <h2>{t('settings.gallery.head')}</h2>
    <p>{t('settings.gallery.blurb')}</p>
  </div>
</Link>
```

### `apps/web/src/i18n/locales/en/pages.json`

Add keys:
```json
{
  "gallery": {
    "title": "Gallery",
    "search": "Search images...",
    "characters": "Characters",
    "locations": "Locations",
    "orphaned": "Orphaned (unlinked)",
    "empty": "(no images)",
    "noCharacters": "(no characters)",
    "noLocations": "(no locations)",
    "deleteConfirm": "Delete this image?",
    "deleteWarn": "This will remove it from all characters and locations."
  },
  "settings": {
    "gallery": {
      "kicker": "Media",
      "head": "Image Gallery",
      "blurb": "View and manage all images across characters and locations."
    }
  }
}
```

## Test Criteria (UI/UX — MUST verify in browser)

1. Navigate to `/gallery` — page displays with three sections
2. Characters section shows all characters with their images grouped by outfit
3. Locations section shows location images grouped by world
4. Orphaned section shows unlinked images (if any)
5. Each thumbnail shows image + label (expression name, outfit name, location name, etc.)
6. Hover over thumbnail — delete button appears
7. Click thumbnail — enlarged modal opens with full image
8. Close modal — returns to grid
9. Delete image from gallery — confirmation prompt appears
10. Confirm delete — image removed from gallery AND from all character/location references
11. Cancel delete — image remains
12. Search bar filters tiles by filename, character name, expression name
13. Empty sections show "(no images)" placeholder
14. Settings page has gallery link — click navigates to `/gallery`
15. Delete a character's portrait from gallery — character editor also shows it as removed

## Verify

```bash
npx tsc --noEmit -p apps/web/tsconfig.json
# Start dev server and walk through all interactions:
# pnpm --filter @dsim/web exec vite
```

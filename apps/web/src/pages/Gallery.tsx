import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Asset } from '@dsim/shared';
import { api, assetUrl } from '../lib/api';
import { Banner, Spinner } from '../components/ui';

export function Gallery() {
  const { t } = useTranslation(['pages', 'common']);
  const [gallery, setGallery] = useState<Awaited<ReturnType<typeof api.getGallery>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(undefined);
    try {
      setGallery(await api.getGallery());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const handleDelete = async (id: string) => {
    try {
      await api.deleteAsset(id);
      setConfirmDeleteId(null);
      setSelectedAsset(null);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const matches = (text: string): boolean =>
    !searchQuery || text.toLowerCase().includes(searchQuery.toLowerCase());

  if (loading) return <Spinner />;
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!gallery) return null;

  const Tile = ({ asset, label }: { asset: Asset; label: string }) => (
    <div className="gallery-tile">
      <img
        src={assetUrl(asset.path)}
        alt={asset.altText || label}
        onClick={() => setSelectedAsset(asset)}
      />
      <div className="gallery-tile-label">{label}</div>
      {confirmDeleteId === asset.id ? (
        <div className="gallery-tile-confirm" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <span style={{ color: 'white', fontSize: '0.65rem' }}>{t('pages:gallery.deleteConfirm')}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className="btn sm danger" style={{ fontSize: '0.6rem', padding: '2px 6px' }} onClick={() => handleDelete(asset.id)}>
              {t('common:remove')}
            </button>
            <button className="btn sm" style={{ fontSize: '0.6rem', padding: '2px 6px' }} onClick={() => setConfirmDeleteId(null)}>
              {t('common:cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button
          className="gallery-tile-delete"
          onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(asset.id); }}
        >
          ✕
        </button>
      )}
    </div>
  );

  return (
    <div className="page page-gallery" style={{ padding: '24px 20px' }}>
      <header className="page-header" style={{ marginBottom: 24 }}>
        <h1>{t('pages:gallery.title')}</h1>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('pages:gallery.search')}
          style={{ marginTop: 8, maxWidth: 300 }}
        />
      </header>

      {/* Characters section */}
      <section className="gallery-section">
        <div className="gallery-section-header">{t('pages:gallery.characters')}</div>
        {gallery.characters
          .filter((ch) => matches(ch.characterName))
          .map((ch) => (
            <div key={ch.characterId} style={{ marginBottom: 16 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>{ch.characterName}</h3>
              {ch.outfits.map((outfit) => (
                <div key={outfit.outfitName ?? '__default'} style={{ marginBottom: 8 }}>
                  {outfit.outfitName && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-dim)' }}>
                      {outfit.outfitName}
                    </span>
                  )}
                  <div className="gallery-grid">
                    {outfit.portrait && <Tile asset={outfit.portrait} label={outfit.outfitName ? `${outfit.outfitName} portrait` : 'Portrait'} />}
                    {outfit.expressions.filter((e) => e.asset).map((e) => (
                      <Tile key={e.name} asset={e.asset!} label={e.name} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        {gallery.characters.length === 0 && <p className="gallery-empty">{t('pages:gallery.noCharacters')}</p>}
      </section>

      {/* Locations section */}
      <section className="gallery-section">
        <div className="gallery-section-header">{t('pages:gallery.locations')}</div>
        <div className="gallery-grid">
          {gallery.locations
            .filter((loc) => matches(loc.locationName) && loc.asset)
            .map((loc) => (
              <Tile key={`${loc.worldId}-${loc.locationName}`} asset={loc.asset!} label={loc.locationName} />
            ))}
        </div>
        {gallery.locations.filter((loc) => loc.asset).length === 0 && <p className="gallery-empty">{t('pages:gallery.noLocations')}</p>}
      </section>

      {/* Orphaned section */}
      <section className="gallery-section">
        <div className="gallery-section-header">{t('pages:gallery.orphaned')}</div>
        <div className="gallery-grid">
          {gallery.orphaned
            .filter((a) => matches(a.filename))
            .map((a) => (
              <Tile key={a.id} asset={a} label={a.filename} />
            ))}
        </div>
        {gallery.orphaned.length === 0 && <p className="gallery-empty">{t('pages:gallery.emptyOrphaned')}</p>}
      </section>

      {/* Enlarged modal */}
      {selectedAsset && (
        <div className="portrait-modal-overlay" onClick={() => setSelectedAsset(null)}>
          <div className="portrait-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 700 }}>
            <img src={assetUrl(selectedAsset.path)} alt={selectedAsset.altText || ''} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 'var(--radius-sm)' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <span style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>{selectedAsset.filename}</span>
              <button className="btn sm danger" onClick={() => handleDelete(selectedAsset.id)}>
                {t('common:delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

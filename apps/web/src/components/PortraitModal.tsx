import { useState, useRef, useEffect, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { assetUrl, api } from '../lib/api';
import type { Asset } from '@dsim/shared';

/**
 * Modal for changing a character's portrait. Supports uploading a new image.
 */
export function PortraitModal({
  currentAssetId,
  onClose,
  onSaved,
}: {
  characterId: string;
  currentAssetId: string | null;
  onClose: () => void;
  onSaved: (asset: Asset) => void;
}) {
  const { t } = useTranslation(['pages', 'common']);
  const [previewAsset, setPreviewAsset] = useState<Asset | null>(null);
  const [currentAsset, setCurrentAsset] = useState<Asset | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentAssetId) {
      api.listAssets().then((assets) => {
        const found = assets.find((a) => a.id === currentAssetId);
        if (found) setCurrentAsset(found);
      }).catch(() => {});
    }
  }, [currentAssetId]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(undefined);
    try {
      const asset = await api.uploadAsset(file, 'portrait', '', '');
      setPreviewAsset(asset);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    const asset = previewAsset ?? currentAsset;
    if (asset) { onSaved(asset); onClose(); }
  };

  const previewUrl = previewAsset
    ? assetUrl(previewAsset.path)
    : currentAsset
      ? assetUrl(currentAsset.path)
      : null;

  return (
    <div className="portrait-modal-overlay" onClick={onClose}>
      <div className="portrait-modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t('pages:characterEditor.secPortrait')}</h2>

        <div className="portrait-modal-preview">
          {previewUrl ? (
            <img src={previewUrl} alt="" />
          ) : (
            <div className="placeholder" style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-mute)' }}>
              —
            </div>
          )}
        </div>

        <div className="portrait-modal-section">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg"
            onChange={handleFileUpload}
            style={{ display: 'none' }}
          />
          <button
            className="btn sm"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? t('pages:characterEditor.save') : t('common:chooseImage')}
          </button>
        </div>

        {error && <p style={{ color: 'var(--ember)' }}>{error}</p>}

        <div className="portrait-modal-actions" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="btn sm" onClick={onClose}>{t('common:cancel')}</button>
          <button className="btn sm primary" onClick={handleSave} disabled={!previewAsset && !currentAsset}>
            {t('pages:characterEditor.save')}
          </button>
        </div>
      </div>
    </div>
  );
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

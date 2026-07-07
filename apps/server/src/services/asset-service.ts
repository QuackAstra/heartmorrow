import fs from 'node:fs';
import path from 'node:path';
import {
  AssetSchema,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  type Asset,
  type AssetType,
  type AllowedImageMimeType,
  type Character,
  type World,
} from '@dsim/shared';
import { config, ensureDirectories } from '../config';
import { assetsRepo, charactersRepo, worldsRepo } from '../db/repositories';
import { newId } from '../lib/ids';
import { badRequest, notFound } from '../lib/errors';

const MIME_EXT: Record<AllowedImageMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

function isAllowedMime(mime: string): mime is AllowedImageMimeType {
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
}

/**
 * Resolve a relative path INSIDE the uploads directory, rejecting any path that
 * would escape it (path-traversal guard). Returns an absolute path.
 */
export function safeUploadsPath(relativePath: string): string {
  const root = path.resolve(config.uploadsDir);
  // Normalize backslashes to forward slashes so traversal segments are caught
  // consistently on POSIX, where `path.resolve` treats `\` as a literal
  // filename character rather than a separator.
  const normalized = relativePath.replace(/\\/g, '/');
  const target = path.resolve(root, normalized);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw badRequest('Resolved path escapes the uploads directory.');
  }
  return target;
}

export interface SaveAssetInput {
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
  type: AssetType;
  altText?: string;
  tags?: string[];
  /** Optional scope — FK to the character this asset belongs to. */
  characterId?: string;
  /** Optional scope — logical FK to the location this asset belongs to. */
  locationId?: string;
  /** When uploading to a character, which outfit this asset targets. */
  outfitName?: string;
}

export function saveUploadedAsset(input: SaveAssetInput): Asset {
  if (!isAllowedMime(input.mimeType)) {
    throw badRequest(
      `Unsupported image type "${input.mimeType}". Allowed: ${ALLOWED_IMAGE_MIME_TYPES.join(', ')}.`,
    );
  }
  if (input.buffer.byteLength === 0) {
    throw badRequest('Uploaded file is empty.');
  }
  if (input.buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw badRequest(`File too large (max ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MiB).`);
  }

  ensureDirectories();

  // Generate a safe stored filename — we NEVER trust the client's filename for
  // the on-disk name, eliminating path traversal at the source.
  const id = newId('asset');
  const ext = MIME_EXT[input.mimeType];
  const storedName = `${id}.${ext}`;
  const absPath = safeUploadsPath(storedName);
  fs.writeFileSync(absPath, input.buffer);

  const asset = AssetSchema.parse({
    id,
    type: input.type,
    path: storedName, // relative to uploads dir
    filename: sanitizeDisplayName(input.originalFilename) || storedName,
    mimeType: input.mimeType,
    altText: input.altText ?? '',
    tags: input.tags ?? [],
    metadata: { bytes: input.buffer.byteLength },
    characterId: input.characterId ?? null,
    locationId: input.locationId ?? null,
    createdAt: Date.now(),
  });
  return assetsRepo.insert(asset);
}

export function listAssets(): Asset[] {
  return assetsRepo.list();
}

/**
 * Read an uploaded asset's bytes from the controlled uploads directory. Path is
 * resolved through {@link safeUploadsPath} (traversal guard), so callers never
 * touch arbitrary filesystem paths. Used by server-side image generation to
 * base64-encode a portrait for a vision model.
 */
export function readAssetFile(id: string): { buffer: Buffer; mimeType: string } {
  const asset = getAsset(id);
  const abs = safeUploadsPath(asset.path);
  if (!fs.existsSync(abs)) throw notFound(`Asset ${id} file is missing.`);
  return { buffer: fs.readFileSync(abs), mimeType: asset.mimeType };
}

export function getAsset(id: string): Asset {
  const a = assetsRepo.get(id);
  if (!a) throw notFound(`Asset ${id} not found.`);
  return a;
}

export function deleteAsset(id: string): void {
  const asset = getAsset(id);

  // Walk ALL references to this asset across characters and worlds, clearing
  // each one so no orphaned pointers remain after the delete.
  const allChars = charactersRepo.list();
  for (const c of allChars) {
    let dirty = false;
    const patch: Record<string, unknown> = {};

    // Check default outfit references
    if (c.portraitAssetId === id) {
      patch.portraitAssetId = null;
      dirty = true;
    }
    for (const [expr, aid] of Object.entries(c.expressionAssets)) {
      if (aid === id) {
        const next = { ...c.expressionAssets };
        delete next[expr];
        patch.expressionAssets = next;
        dirty = true;
        break; // only one expression per label
      }
    }

    // Check all outfit references
    for (const [outfitName, outfit] of Object.entries(c.outfits)) {
      if (outfit.portraitAssetId === id) {
        patch.outfits = { ...c.outfits, [outfitName]: { ...outfit, portraitAssetId: null } };
        dirty = true;
      }
      for (const [expr, aid] of Object.entries(outfit.expressionAssets)) {
        if (aid === id) {
          const nextExprs = { ...outfit.expressionAssets };
          delete nextExprs[expr];
          patch.outfits = {
            ...(patch.outfits as Record<string, unknown> ?? c.outfits),
            [outfitName]: { ...outfit, expressionAssets: nextExprs },
          };
          dirty = true;
          break;
        }
      }
    }

    if (dirty) {
      charactersRepo.update({ ...c, ...patch, updatedAt: Date.now() });
    }
  }

  // Check all worlds' locations for matching imageAssetId
  const allWorlds = worldsRepo.list();
  for (const w of allWorlds) {
    let dirty = false;
    const nextLocations = w.locations.map((loc) => {
      if (loc.imageAssetId === id) {
        dirty = true;
        return { ...loc, imageAssetId: null };
      }
      return loc;
    });
    if (dirty) {
      worldsRepo.update({ ...w, locations: nextLocations, updatedAt: Date.now() });
    }
  }

  // Delete the filesystem file (best-effort) then the DB row
  try {
    const abs = safeUploadsPath(asset.path);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  } catch {
    // Best effort: still remove the DB row even if the file is already gone.
  }
  assetsRepo.delete(id);
}

/**
 * Return all assets whose character_id matches the given character.
 */
export function listCharacterAssets(characterId: string): Asset[] {
  return assetsRepo.listByCharacterId(characterId);
}

/**
 * Return the single location asset for a location, or null if none.
 * Locations have at most one image, referenced via imageAssetId on the location.
 */
export function listLocationAssets(worldId: string, locationId: string): Asset | null {
  const assets = assetsRepo.listByLocationId(locationId);
  return assets[0] ?? null;
}

// --- Gallery ----------------------------------------------------------------

export interface GalleryCharacterOutfit {
  outfitName: string | null; // null = default outfit
  portrait: Asset | null;
  expressions: Array<{ name: string; asset: Asset | null }>;
}

export interface GalleryCharacter {
  characterId: string;
  characterName: string;
  outfits: GalleryCharacterOutfit[];
}

export interface GalleryLocationEntry {
  worldId: string;
  worldName: string;
  locationName: string;
  asset: Asset | null;
}

export interface GalleryResult {
  characters: GalleryCharacter[];
  locations: GalleryLocationEntry[];
  orphaned: Asset[];
}

/**
 * Build a full gallery of all images grouped by character (with outfits),
 * location, and orphaned (unlinked) assets.
 */
export function getGallery(): GalleryResult {
  const allAssets = new Map(assetsRepo.list().map((a) => [a.id, a]));
  const allChars = charactersRepo.list();
  const allWorlds = worldsRepo.list();

  // Track which assets are linked so we can identify orphaned ones
  const linked = new Set<string>();

  // Build character groups
  const characters: GalleryCharacter[] = allChars.map((c) => {
    const outfitList: GalleryCharacterOutfit[] = [];

    // Default outfit
    const defaultPortrait = c.portraitAssetId ? allAssets.get(c.portraitAssetId) ?? null : null;
    if (defaultPortrait) linked.add(c.portraitAssetId!);
    const defaultExpressions = EXPRESSION_NAMES.map((name) => {
      const aid = c.expressionAssets[name];
      const asset = aid ? allAssets.get(aid) ?? null : null;
      if (asset) linked.add(aid!);
      return { name, asset };
    });
    outfitList.push({ outfitName: null, portrait: defaultPortrait, expressions: defaultExpressions });

    // Additional outfits
    for (const [outfitName, outfit] of Object.entries(c.outfits)) {
      const op = outfit.portraitAssetId ? allAssets.get(outfit.portraitAssetId) ?? null : null;
      if (op) linked.add(outfit.portraitAssetId!);
      const oExprs = EXPRESSION_NAMES.map((name) => {
        const aid = outfit.expressionAssets[name];
        const asset = aid ? allAssets.get(aid) ?? null : null;
        if (asset) linked.add(aid!);
        return { name, asset };
      });
      outfitList.push({ outfitName, portrait: op, expressions: oExprs });
    }

    return { characterId: c.id, characterName: c.name, outfits: outfitList };
  });

  // Build location groups
  const locations: GalleryLocationEntry[] = [];
  for (const w of allWorlds) {
    for (const loc of w.locations) {
      const asset = loc.imageAssetId ? allAssets.get(loc.imageAssetId) ?? null : null;
      if (asset) linked.add(loc.imageAssetId!);
      locations.push({ worldId: w.id, worldName: w.name, locationName: loc.name, asset });
    }
  }

  // Orphaned = assets not linked to any character or location
  const orphaned: Asset[] = [];
  for (const a of allAssets.values()) {
    if (!linked.has(a.id)) orphaned.push(a);
  }

  return { characters, locations, orphaned };
}

/** The canonical list of expression names, used to walk expressionAssets. */
const EXPRESSION_NAMES = [
  'neutral', 'happy', 'smiling', 'laughing', 'flirty', 'tender',
  'shy', 'blushing', 'thoughtful', 'surprised', 'excited', 'bored',
  'uncomfortable', 'worried', 'annoyed', 'sad', 'hurt', 'angry',
];

/** Keep a human-readable original name for display, stripped of path parts. */
function sanitizeDisplayName(name: string): string {
  const base = name.replace(/^.*[\\/]/, '').trim();
  return base.replace(/[^\w.\- ]+/g, '_').slice(0, 120);
}

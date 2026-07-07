import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resetDb } from '../test/helpers';
import { createWorld } from './world-service';
import { createCharacter } from './character-service';
import {
  saveUploadedAsset,
  listAssets,
  deleteAsset,
  listCharacterAssets,
  listLocationAssets,
  getGallery,
  getAsset,
} from './asset-service';
import { worldsRepo, charactersRepo } from '../db/repositories';

const STATS = { charm: 50, empathy: 50, humor: 50, confidence: 50, intellect: 50, style: 50 };

/** A buffer that begins with real PNG magic bytes so the upload accept path works. */
function pngBytes(tag: string): Buffer {
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`png-${tag}`)]);
}

function makeAsset(overrides: Record<string, unknown> = {}): string {
  return saveUploadedAsset({
    buffer: pngBytes('test'),
    originalFilename: 'test.png',
    mimeType: 'image/png',
    type: 'portrait',
    ...overrides,
  }).id;
}

beforeEach(() => resetDb());
// Clean up files written by each test
afterEach(() => {
  for (const a of listAssets()) {
    try { deleteAsset(a.id); } catch { /* already cleaned */ }
  }
});

describe('saveUploadedAsset — scoped', () => {
  it('stores with characterId', () => {
    const id = makeAsset({ characterId: 'char-1' });
    expect(getAsset(id).characterId).toBe('char-1');
  });

  it('stores with locationId', () => {
    const id = makeAsset({ locationId: 'loc-1' });
    expect(getAsset(id).locationId).toBe('loc-1');
  });

  it('defaults scope fields to null when omitted', () => {
    const id = makeAsset();
    const a = getAsset(id);
    expect(a.characterId).toBeNull();
    expect(a.locationId).toBeNull();
  });
});

describe('listCharacterAssets', () => {
  it('returns only assets for the given character', () => {
    const a1 = makeAsset({ characterId: 'char-a' });
    const a2 = makeAsset({ characterId: 'char-b' });
    const a3 = makeAsset({ characterId: 'char-a' });

    const results = listCharacterAssets('char-a');
    expect(results).toHaveLength(2);
    expect(results.map((a) => a.id).sort()).toEqual([a1, a3].sort());
  });

  it('returns empty array when no matches', () => {
    expect(listCharacterAssets('nonexistent')).toEqual([]);
  });
});

describe('listLocationAssets', () => {
  it('returns the asset for a location', () => {
    const id = makeAsset({ locationId: 'loc-1' });
    const result = listLocationAssets('w', 'loc-1');
    expect(result).not.toBeNull();
    expect(result!.id).toBe(id);
  });

  it('returns null when no match', () => {
    expect(listLocationAssets('w', 'nonexistent')).toBeNull();
  });
});

describe('deleteAsset — cascade reference clearing', () => {
  it('removes the DB row and filesystem file', () => {
    const id = makeAsset();
    deleteAsset(id);
    expect(() => getAsset(id)).toThrow();
  });

  it('clears character portraitAssetId reference', () => {
    const { w, character } = seedCharacter();
    const pid = makeAsset();
    charactersRepo.update({ ...character, portraitAssetId: pid, updatedAt: Date.now() });
    deleteAsset(pid);
    const reloaded = charactersRepo.get(character.id)!;
    expect(reloaded.portraitAssetId).toBeNull();
  });

  it('clears character expressionAssets reference', () => {
    const { character } = seedCharacter();
    const eid = makeAsset();
    charactersRepo.update({ ...character, expressionAssets: { happy: eid }, updatedAt: Date.now() });
    deleteAsset(eid);
    const reloaded = charactersRepo.get(character.id)!;
    expect(reloaded.expressionAssets).toEqual({});
  });

  it('clears character outfit portraitAssetId reference', () => {
    const { character, w } = seedCharacter();
    const pid = makeAsset();
    // Give the world an outfit definition so the character can have an outfit
    worldsRepo.update({ ...w, outfitDefinitions: ['Casual'], updatedAt: Date.now() });
    charactersRepo.update({
      ...character,
      outfits: { Casual: { name: 'Casual', appearance: '', portraitAssetId: pid, expressionAssets: {} } },
      updatedAt: Date.now(),
    });
    deleteAsset(pid);
    const reloaded = charactersRepo.get(character.id)!;
    expect(reloaded.outfits.Casual?.portraitAssetId).toBeNull();
  });

  it('clears character outfit expressionAssets reference', () => {
    const { character, w } = seedCharacter();
    const eid = makeAsset();
    worldsRepo.update({ ...w, outfitDefinitions: ['Casual'], updatedAt: Date.now() });
    charactersRepo.update({
      ...character,
      outfits: { Casual: { name: 'Casual', appearance: '', portraitAssetId: null, expressionAssets: { happy: eid } } },
      updatedAt: Date.now(),
    });
    deleteAsset(eid);
    const reloaded = charactersRepo.get(character.id)!;
    expect(reloaded.outfits.Casual?.expressionAssets).toEqual({});
  });

  it('clears location imageAssetId reference', () => {
    const { w } = seedCharacter();
    const lid = makeAsset();
    const locs = [{ id: 'loc-1', name: 'Café', description: '', tags: [], indoor: false, priceTier: 0, imageAssetId: lid, outfitPreference: null }];
    worldsRepo.update({ ...w, locations: locs, updatedAt: Date.now() });
    deleteAsset(lid);
    const reloaded = worldsRepo.get(w.id)!;
    expect(reloaded.locations[0]?.imageAssetId).toBeNull();
  });

  it('only clears references for the deleted asset, not unrelated ones', () => {
    const { character } = seedCharacter();
    const keep = makeAsset();
    const remove = makeAsset();
    charactersRepo.update({ ...character, portraitAssetId: keep, expressionAssets: { happy: remove }, updatedAt: Date.now() });
    deleteAsset(remove);
    const reloaded = charactersRepo.get(character.id)!;
    expect(reloaded.portraitAssetId).toBe(keep);
    expect(reloaded.expressionAssets).toEqual({});
  });
});

describe('getGallery', () => {
  it('groups assets by character with outfits', () => {
    const { character, w } = seedCharacter();
    const pid = makeAsset({ characterId: character.id });
    charactersRepo.update({ ...character, portraitAssetId: pid, updatedAt: Date.now() });

    worldsRepo.update({ ...w, outfitDefinitions: ['Casual'], updatedAt: Date.now() });
    const opid = makeAsset({ characterId: character.id });
    charactersRepo.update({
      ...character,
      portraitAssetId: pid,
      outfits: { Casual: { name: 'Casual', appearance: '', portraitAssetId: opid, expressionAssets: {} } },
      updatedAt: Date.now(),
    });

    const result = getGallery();
    expect(result.characters).toHaveLength(1);
    expect(result.characters[0]!.characterName).toBe('Test Character');
    expect(result.characters[0]!.outfits).toHaveLength(2); // default + Casual
    expect(result.characters[0]!.outfits[0]!.outfitName).toBeNull(); // default
    expect(result.characters[0]!.outfits[1]!.outfitName).toBe('Casual');
  });

  it('groups location assets', () => {
    const { w } = seedCharacter();
    const lid = makeAsset();
    const locs = [{ id: 'loc-1', name: 'Café', description: '', tags: [], indoor: false, priceTier: 0, imageAssetId: lid, outfitPreference: null }];
    worldsRepo.update({ ...w, locations: locs, updatedAt: Date.now() });

    const result = getGallery();
    expect(result.locations).toHaveLength(1);
    expect(result.locations[0]!.locationName).toBe('Café');
    expect(result.locations[0]!.asset!.id).toBe(lid);
  });

  it('identifies orphaned assets (not linked to any character or location)', () => {
    makeAsset(); // no characterId or locationId, not referenced by any character/world
    const result = getGallery();
    expect(result.orphaned).toHaveLength(1);
  });

  it('handles empty DB gracefully', () => {
    const result = getGallery();
    expect(result.characters).toEqual([]);
    expect(result.locations).toEqual([]);
    expect(result.orphaned).toEqual([]);
  });
});

// --- helpers ----------------------------------------------------------------

function seedCharacter() {
  const world = createWorld({ name: 'Test World' });
  const character = createCharacter({
    worldId: world.id,
    name: 'Test Character',
    age: 25,
    datingStats: STATS,
  });
  return { w: world, character };
}

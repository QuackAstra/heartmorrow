import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resetDb } from '../test/helpers';
import { createWorld, updateWorld } from './world-service';
import { createCharacter } from './character-service';
import {
  deleteCharacter,
  uploadCharacterImages,
  resolveCharacterOutfit,
} from './character-service';
import { saveUploadedAsset, listAssets, deleteAsset } from './asset-service';
import { charactersRepo, worldsRepo } from '../db/repositories';

const STATS = { charm: 50, empathy: 50, humor: 50, confidence: 50, intellect: 50, style: 50 };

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

function makeWorld() {
  const w = createWorld({ name: 'Test World' });
  return w;
}

function makeCharacter(worldId: string, overrides: Record<string, unknown> = {}) {
  return createCharacter({
    worldId,
    name: 'Test Character',
    age: 25,
    datingStats: STATS,
    ...overrides,
  });
}

beforeEach(() => resetDb());
afterEach(() => {
  for (const a of listAssets()) {
    try { deleteAsset(a.id); } catch { /* already gone */ }
  }
});

// --- deleteCharacter cascade ------------------------------------------------

describe('deleteCharacter', () => {
  it('deletes portrait asset file + DB row', () => {
    const w = makeWorld();
    const pid = makeAsset();
    const c = makeCharacter(w.id, { portraitAssetId: pid });
    expect(charactersRepo.get(c.id)).toBeDefined();
    deleteCharacter(c.id);
    expect(charactersRepo.get(c.id)).toBeUndefined();
    // Asset should also be gone (file + DB deleted by cascade)
    const remaining = listAssets();
    expect(remaining.find((a) => a.id === pid)).toBeUndefined();
  });

  it('deletes all expression assets', () => {
    const w = makeWorld();
    const e1 = makeAsset();
    const e2 = makeAsset();
    const c = makeCharacter(w.id, { expressionAssets: { happy: e1, sad: e2 } });
    deleteCharacter(c.id);
    const remaining = listAssets();
    expect(remaining.find((a) => a.id === e1)).toBeUndefined();
    expect(remaining.find((a) => a.id === e2)).toBeUndefined();
  });

  it('deletes all outfit assets', () => {
    const w = makeWorld();
    worldsRepo.update({ ...w, outfitDefinitions: ['Casual', 'Formal'], updatedAt: Date.now() });
    const op = makeAsset();
    const oe = makeAsset();
    const c = makeCharacter(w.id, {
      outfits: {
        Casual: { name: 'Casual', appearance: '', portraitAssetId: op, expressionAssets: { happy: oe } },
      },
    });
    deleteCharacter(c.id);
    const remaining = listAssets();
    expect(remaining.find((a) => a.id === op)).toBeUndefined();
    expect(remaining.find((a) => a.id === oe)).toBeUndefined();
  });

  it('does NOT delete assets belonging to OTHER characters', () => {
    const w = makeWorld();
    const shared = makeAsset();
    const c1 = makeCharacter(w.id, { portraitAssetId: shared });
    const c2 = makeCharacter(w.id, { portraitAssetId: shared });
    // c2 also references the same asset — deleting c1 should not remove it
    deleteCharacter(c1.id);
    const remaining = listAssets();
    expect(remaining.find((a) => a.id === shared)).toBeDefined();
  });
});

// --- uploadCharacterImages filename auto-sort --------------------------------

describe('uploadCharacterImages — auto-sort', () => {
  it('happy.png → default outfit expression happy', () => {
    const w = makeWorld();
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('happy'), originalFilename: 'happy.png', mimeType: 'image/png' },
    ]);
    expect(asset).toBeDefined();
    const reloaded = charactersRepo.get(c.id)!;
    expect(reloaded.expressionAssets['happy']).toBe(asset!.id);
    expect(asset!.characterId).toBe(c.id);
  });

  it('portrait.jpg → default outfit portrait', () => {
    const w = makeWorld();
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('port'), originalFilename: 'portrait.jpg', mimeType: 'image/jpeg' },
    ]);
    const reloaded = charactersRepo.get(c.id)!;
    expect(reloaded.portraitAssetId).toBe(asset!.id);
  });

  it('emma_happy_bikini.png → outfit bikini expression happy', () => {
    const w = makeWorld();
    worldsRepo.update({ ...w, outfitDefinitions: ['Bikini', 'Casual'], updatedAt: Date.now() });
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('hb'), originalFilename: 'emma_happy_bikini.png', mimeType: 'image/png' },
    ], worldsRepo.get(w.id));
    const reloaded = charactersRepo.get(c.id)!;
    expect(reloaded.outfits['bikini']?.expressionAssets['happy']).toBe(asset!.id);
  });

  it('portrait_casual.png → outfit casual portrait', () => {
    const w = makeWorld();
    worldsRepo.update({ ...w, outfitDefinitions: ['Casual'], updatedAt: Date.now() });
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('pc'), originalFilename: 'portrait casual.png', mimeType: 'image/png' },
    ], worldsRepo.get(w.id));
    const reloaded = charactersRepo.get(c.id)!;
    // portrait keyword → outfit's portraitAssetId
    expect(reloaded.outfits['casual']?.portraitAssetId).toBe(asset!.id);
  });

  it('no matching tokens → type other with characterId', () => {
    const w = makeWorld();
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('noise'), originalFilename: 'something_random.png', mimeType: 'image/png' },
    ]);
    const reloaded = charactersRepo.get(c.id)!;
    // No reference set on character
    expect(reloaded.portraitAssetId).toBeNull();
    expect(Object.keys(reloaded.expressionAssets)).toHaveLength(0);
    // But asset has characterId set
    expect(asset!.characterId).toBe(c.id);
  });

  it('rightmost expression token wins (happy_smiling.png → smiling)', () => {
    const w = makeWorld();
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('hs'), originalFilename: 'happy_smiling.png', mimeType: 'image/png' },
    ]);
    const reloaded = charactersRepo.get(c.id)!;
    expect(reloaded.expressionAssets['smiling']).toBe(asset!.id);
    expect(reloaded.expressionAssets['happy']).toBeUndefined(); // rightmost won
  });

  it('rightmost outfit token wins (casual_formal_happy.png → formal)', () => {
    const w = makeWorld();
    worldsRepo.update({ ...w, outfitDefinitions: ['Casual', 'Formal'], updatedAt: Date.now() });
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('cfh'), originalFilename: 'casual_formal_happy.png', mimeType: 'image/png' },
    ], worldsRepo.get(w.id));
    const reloaded = charactersRepo.get(c.id)!;
    expect(reloaded.outfits['formal']?.expressionAssets['happy']).toBe(asset!.id);
    expect(reloaded.outfits['casual']).toBeUndefined(); // rightmost won
  });

  it('stop words filtered (the happy of and portrait.png → portrait)', () => {
    const w = makeWorld();
    const c = makeCharacter(w.id);
    const [asset] = uploadCharacterImages(c.id, [
      { buffer: pngBytes('thp'), originalFilename: 'the happy of and portrait.png', mimeType: 'image/png' },
    ]);
    const reloaded = charactersRepo.get(c.id)!;
    // "portrait" is the meaningful token → portrait slot
    expect(reloaded.portraitAssetId).toBe(asset!.id);
    // "happy" is also present but portrait overrides expression
    expect(reloaded.expressionAssets['happy']).toBeUndefined();
  });

  it('filename matching is deterministic (same input → same output)', () => {
    const w = makeWorld();
    worldsRepo.update({ ...w, outfitDefinitions: ['Formal'], updatedAt: Date.now() });
    const c1 = makeCharacter(w.id);
    const c2 = makeCharacter(w.id);
    const file = { buffer: pngBytes('det'), originalFilename: 'angry_formal.jpg', mimeType: 'image/jpeg' };
    const [r1] = uploadCharacterImages(c1.id, [file], worldsRepo.get(w.id));
    const [r2] = uploadCharacterImages(c2.id, [file], worldsRepo.get(w.id));
    const reloaded1 = charactersRepo.get(c1.id)!;
    const reloaded2 = charactersRepo.get(c2.id)!;
    // Both should have routed to outfit 'formal', expression 'angry'
    expect(reloaded1.outfits['formal']?.expressionAssets['angry']).toBe(r1!.id);
    expect(reloaded2.outfits['formal']?.expressionAssets['angry']).toBe(r2!.id);
  });
});

// --- resolveCharacterOutfit --------------------------------------------------

describe('resolveCharacterOutfit', () => {
  it('returns default fields when character has no outfits', () => {
    const c = makeCharacter(makeWorld().id, {
      appearance: 'Base look',
      portraitAssetId: 'asset-p',
      expressionAssets: { happy: 'asset-h' },
    });
    const result = resolveCharacterOutfit(c, 'Nonexistent');
    expect(result.appearance).toBe('Base look');
    expect(result.portraitAssetId).toBe('asset-p');
    expect(result.expressionAssets).toEqual({ happy: 'asset-h' });
  });

  it('merges outfit data with default fallbacks', () => {
    const c = makeCharacter(makeWorld().id, {
      appearance: 'Base look',
      portraitAssetId: 'asset-p',
      expressionAssets: { happy: 'asset-h', sad: 'asset-s' },
      outfits: {
        Casual: {
          name: 'Casual',
          appearance: 'Casual look',
          portraitAssetId: null, // no outfit portrait → use default
          expressionAssets: { happy: 'asset-ch' }, // overrides default happy
        },
      },
    });
    const result = resolveCharacterOutfit(c, 'Casual');
    expect(result.appearance).toBe('Casual look');
    expect(result.portraitAssetId).toBe('asset-p'); // fell back to default
    expect(result.expressionAssets).toEqual({ happy: 'asset-ch', sad: 'asset-s' }); // merged, outfit overrides
  });

  it('uses outfit portrait when available', () => {
    const c = makeCharacter(makeWorld().id, {
      appearance: 'Base',
      portraitAssetId: 'asset-p',
      expressionAssets: {},
      outfits: {
        Formal: {
          name: 'Formal',
          appearance: 'Formal look',
          portraitAssetId: 'asset-op',
          expressionAssets: {},
        },
      },
    });
    const result = resolveCharacterOutfit(c, 'Formal');
    expect(result.portraitAssetId).toBe('asset-op'); // outfit portrait wins
    expect(result.appearance).toBe('Formal look');
  });

  it('returns default fields when outfitName does not exist', () => {
    const c = makeCharacter(makeWorld().id, {
      appearance: 'Base',
      portraitAssetId: 'asset-p',
      expressionAssets: {},
    });
    const result = resolveCharacterOutfit(c, 'Unknown');
    expect(result.portraitAssetId).toBe('asset-p');
    expect(result.appearance).toBe('Base');
  });
});

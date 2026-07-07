import { describe, it, expect, beforeEach } from 'vitest';
import { AssetSchema } from '@dsim/shared';
import { resetDb } from '../test/helpers';
import { assetsRepo } from '../db/repositories';
import { getDb, initDatabase } from '../db/index';

beforeEach(() => resetDb());

function makeAsset(overrides: Record<string, unknown> = {}) {
  return AssetSchema.parse({
    id: 'asset-test-1',
    type: 'portrait',
    path: 'test.png',
    filename: 'test.png',
    mimeType: 'image/png',
    tags: [],
    metadata: {},
    createdAt: Date.now(),
    ...overrides,
  });
}

describe('DB migration — assets scoped columns', () => {
  it('creates fresh DB with character_id and location_id columns', () => {
    // Re-init in-memory DB to simulate a fresh start
    initDatabase({ memory: true });
    const cols = getDb()
      .all<{ name: string }>('PRAGMA table_info(assets)')
      .map((r) => r.name);
    expect(cols).toContain('character_id');
    expect(cols).toContain('location_id');
  });

  it('runs migration idempotently without error', () => {
    // Init once (creates + adds columns), then init again (should not error)
    initDatabase({ memory: true });
    expect(() => initDatabase({ memory: true })).not.toThrow();
  });

  it('has indexes on character_id and location_id', () => {
    const indexes = getDb()
      .all<{ name: string }>('SELECT name FROM sqlite_master WHERE type = \'index\' AND tbl_name = \'assets\'')
      .map((r) => r.name);
    expect(indexes).toContain('idx_assets_character');
    expect(indexes).toContain('idx_assets_location');
  });
});

describe('assetsRepo — scoped queries', () => {
  it('inserts and retrieves an asset with characterId', () => {
    const asset = makeAsset({ characterId: 'char-1' });
    assetsRepo.insert(asset);
    const retrieved = assetsRepo.get(asset.id);
    expect(retrieved?.characterId).toBe('char-1');
    expect(retrieved?.locationId).toBeNull();
  });

  it('inserts and retrieves an asset with locationId', () => {
    const asset = makeAsset({ locationId: 'loc-1' });
    assetsRepo.insert(asset);
    const retrieved = assetsRepo.get(asset.id);
    expect(retrieved?.locationId).toBe('loc-1');
    expect(retrieved?.characterId).toBeNull();
  });

  it('inserts an asset without scope fields (backward compat)', () => {
    const asset = makeAsset(); // no characterId or locationId
    assetsRepo.insert(asset);
    const retrieved = assetsRepo.get(asset.id);
    expect(retrieved?.characterId).toBeNull();
    expect(retrieved?.locationId).toBeNull();
  });

  it('listByCharacterId returns only matching assets', () => {
    const charA = makeAsset({ id: 'a1', characterId: 'char-a' });
    const charB = makeAsset({ id: 'b1', characterId: 'char-b' });
    const unScoped = makeAsset({ id: 'c1' });
    assetsRepo.insert(charA);
    assetsRepo.insert(charB);
    assetsRepo.insert(unScoped);

    const results = assetsRepo.listByCharacterId('char-a');
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe('a1');
  });

  it('listByLocationId returns only matching assets', () => {
    const loc1 = makeAsset({ id: 'l1', locationId: 'loc-1' });
    const loc2 = makeAsset({ id: 'l2', locationId: 'loc-2' });
    assetsRepo.insert(loc1);
    assetsRepo.insert(loc2);

    const results = assetsRepo.listByLocationId('loc-1');
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe('l1');
  });

  it('listByCharacterId returns empty array when no matches', () => {
    const results = assetsRepo.listByCharacterId('nonexistent');
    expect(results).toEqual([]);
  });

  it('listByLocationId returns empty array when no matches', () => {
    const results = assetsRepo.listByLocationId('nonexistent');
    expect(results).toEqual([]);
  });

  it('list() still returns all assets regardless of scope', () => {
    const scoped = makeAsset({ id: 's1', characterId: 'char-1' });
    const plain = makeAsset({ id: 'p1' });
    assetsRepo.insert(scoped);
    assetsRepo.insert(plain);

    expect(assetsRepo.list()).toHaveLength(2);
  });
});

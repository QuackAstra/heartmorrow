import { describe, it, expect } from 'vitest';
import {
  AssetSchema,
  WorldSchema,
  CharacterSchema,
  LocationSchema,
  OutfitStateSchema,
  ProfileGenerationSchema,
  CharacterTemplateGenerationSchema,
} from '../index';

describe('AssetSchema', () => {
  it('parses with optional characterId and locationId', () => {
    const result = AssetSchema.parse({
      id: 'asset-1',
      type: 'portrait',
      path: 'some/path.png',
      filename: 'portrait.png',
      mimeType: 'image/png',
      characterId: 'char-1',
      locationId: null,
      createdAt: Date.now(),
    });
    expect(result.characterId).toBe('char-1');
    expect(result.locationId).toBeNull();
  });

  it('defaults characterId and locationId to null', () => {
    const result = AssetSchema.parse({
      id: 'asset-2',
      type: 'other',
      path: 'some/path.png',
      filename: 'image.png',
      mimeType: 'image/png',
      createdAt: Date.now(),
    });
    expect(result.characterId).toBeNull();
    expect(result.locationId).toBeNull();
  });

  it('accepts a locationId', () => {
    const result = AssetSchema.parse({
      id: 'asset-3',
      type: 'location',
      path: 'loc.jpg',
      filename: 'location.jpg',
      mimeType: 'image/jpeg',
      locationId: 'loc-1',
      createdAt: Date.now(),
    });
    expect(result.locationId).toBe('loc-1');
    expect(result.characterId).toBeNull();
  });
});

describe('OutfitStateSchema', () => {
  it('validates a minimal outfit state', () => {
    const result = OutfitStateSchema.parse({ name: 'Casual' });
    expect(result.name).toBe('Casual');
    expect(result.appearance).toBe('');
    expect(result.portraitAssetId).toBeNull();
    expect(result.expressionAssets).toEqual({});
  });

  it('validates a full outfit state', () => {
    const result = OutfitStateSchema.parse({
      name: 'Formal',
      appearance: 'Wearing a tuxedo.',
      portraitAssetId: 'asset-10',
      expressionAssets: { happy: 'asset-11', sad: 'asset-12' },
    });
    expect(result.name).toBe('Formal');
    expect(result.appearance).toBe('Wearing a tuxedo.');
    expect(result.portraitAssetId).toBe('asset-10');
    expect(result.expressionAssets).toEqual({ happy: 'asset-11', sad: 'asset-12' });
  });

  it('rejects empty name', () => {
    expect(() => OutfitStateSchema.parse({ name: '' })).toThrow();
  });

  it('rejects missing name', () => {
    expect(() => OutfitStateSchema.parse({})).toThrow();
  });
});

describe('WorldSchema', () => {
  it('parses with default outfitDefinitions', () => {
    const result = WorldSchema.parse({
      id: 'world-1',
      name: 'Test World',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    expect(result.outfitDefinitions).toEqual([]);
  });

  it('includes outfitDefinitions when provided', () => {
    const result = WorldSchema.parse({
      id: 'world-1',
      name: 'Test World',
      outfitDefinitions: ['Casual', 'Formal', 'Beachwear'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    expect(result.outfitDefinitions).toEqual(['Casual', 'Formal', 'Beachwear']);
  });

  it('backward compatible — no outfitDefinitions in input', () => {
    const result = WorldSchema.parse({
      id: 'world-1',
      name: 'Test World',
      locations: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    expect(result.outfitDefinitions).toEqual([]);
  });
});

describe('CharacterSchema', () => {
const STATS = { charm: 50, empathy: 50, humor: 50, confidence: 50, intellect: 50, style: 50 };

  it('parses with default outfits', () => {
    const result = CharacterSchema.parse({
      id: 'char-1',
      name: 'Mira',
      age: 27,
      datingStats: STATS,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    expect(result.outfits).toEqual({});
  });

  it('includes outfits record when provided', () => {
    const result = CharacterSchema.parse({
      id: 'char-1',
      name: 'Mira',
      age: 27,
      datingStats: STATS,
      outfits: {
        Casual: { name: 'Casual', appearance: 'Casual clothes', portraitAssetId: null, expressionAssets: {} },
        Formal: { name: 'Formal', appearance: 'Formal wear', portraitAssetId: 'asset-5', expressionAssets: { happy: 'asset-6' } },
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    expect(Object.keys(result.outfits)).toEqual(['Casual', 'Formal']);
    expect(result.outfits.Casual!.appearance).toBe('Casual clothes');
    expect(result.outfits.Formal!.portraitAssetId).toBe('asset-5');
    expect(result.outfits.Formal!.expressionAssets).toEqual({ happy: 'asset-6' });
  });

  it('backward compatible — no outfits in input', () => {
    const result = CharacterSchema.parse({
      id: 'char-1',
      name: 'Mira',
      age: 27,
      portraitAssetId: 'asset-1',
      expressionAssets: { happy: 'asset-2' },
      datingStats: STATS,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    expect(result.outfits).toEqual({});
    expect(result.portraitAssetId).toBe('asset-1');
    expect(result.expressionAssets).toEqual({ happy: 'asset-2' });
  });
});

describe('LocationSchema', () => {
  it('parses with default outfitPreference null', () => {
    const result = LocationSchema.parse({
      id: 'loc-1',
      name: 'Café',
    });
    expect(result.outfitPreference).toBeNull();
  });

  it('parses with outfitPreference string', () => {
    const result = LocationSchema.parse({
      id: 'loc-1',
      name: 'Rooftop Bar',
      outfitPreference: 'Casual',
    });
    expect(result.outfitPreference).toBe('Casual');
  });

  it('backward compatible — no outfitPreference field', () => {
    const result = LocationSchema.parse({
      id: 'loc-1',
      name: 'Park',
      description: 'A nice park',
      tags: ['outdoor'],
    });
    expect(result.outfitPreference).toBeNull();
  });
});

describe('ProfileGenerationSchema', () => {
  it('parses with default outfitAppearances', () => {
    const result = ProfileGenerationSchema.parse({});
    expect(result.outfitAppearances).toEqual({});
  });

  it('includes outfitAppearances when provided', () => {
    const result = ProfileGenerationSchema.parse({
      outfitAppearances: { Casual: 'Jeans and a t-shirt', Formal: 'Tuxedo' },
    });
    expect(result.outfitAppearances).toEqual({
      Casual: 'Jeans and a t-shirt',
      Formal: 'Tuxedo',
    });
  });

  it('backward compatible — no outfitAppearances in input', () => {
    const result = ProfileGenerationSchema.parse({
      appearance: 'Tall and athletic',
      personality: 'Friendly',
    });
    expect(result.outfitAppearances).toEqual({});
  });
});

describe('CharacterTemplateGenerationSchema', () => {
  it('parses with outfitAppearances via .catch default', () => {
    const result = CharacterTemplateGenerationSchema.parse({
      datingStats: {},
    });
    expect(result.outfitAppearances).toEqual({});
  });

  it('includes outfitAppearances when provided', () => {
    const result = CharacterTemplateGenerationSchema.parse({
      datingStats: {},
      outfitAppearances: { Beach: 'Swim trunks and sunglasses' },
    });
    expect(result.outfitAppearances).toEqual({ Beach: 'Swim trunks and sunglasses' });
  });

  it('catches invalid outfitAppearances gracefully', () => {
    const result = CharacterTemplateGenerationSchema.parse({
      datingStats: {},
      outfitAppearances: 'not-an-object', // invalid type
    });
    expect(result.outfitAppearances).toEqual({});
  });
});

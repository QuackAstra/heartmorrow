import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { LAST_SEEN_FLAG, LAST_DATE_FLAG, AFTERGLOW_MOOD_FLAG, AFTERGLOW_DAY_FLAG } from '@dsim/shared';
import { resetDb, seedWorldAndCharacter, ScriptedAdapter } from '../test/helpers';
import { setAdapterOverride } from '../llm/provider';
import { getRelationship } from './relationship-service';
import { stampLastSeen, stampLastDate, setRelationshipFlag } from './stat-service';
import { createSession, addPlayerMessage, endSession } from './conversation-service';
import { buildTextReplyMessages, buildDailyTextPlanMessages, buildSystemPrompt, messageText } from '../prompt/prompt-builder';

const systemTextOf = (msgs: ReturnType<typeof buildTextReplyMessages>) =>
  messageText(msgs[0]!.content).toLowerCase();
/** The whole assembled prompt (system + user), lowercased — afterglow rides in the user turn. */
const allTextOf = (msgs: ReturnType<typeof buildTextReplyMessages>) =>
  msgs.map((m) => messageText(m.content)).join('\n').toLowerCase();

describe('in-person last-date clock split (#24)', () => {
  beforeEach(() => resetDb());

  it('stampLastSeen sets only the neglect clock; stampLastDate sets both clocks', () => {
    const { character } = seedWorldAndCharacter();

    // Texting (last-seen only) must NOT advance the in-person clock the date greeting reads.
    stampLastSeen(character.id, 5);
    let flags = getRelationship(character.id).flags;
    expect(flags[LAST_SEEN_FLAG]).toBe(5);
    expect(flags[LAST_DATE_FLAG]).toBeUndefined();

    // A real in-person meeting advances both, so the absence beat resets correctly.
    stampLastDate(character.id, 8);
    flags = getRelationship(character.id).flags;
    expect(flags[LAST_SEEN_FLAG]).toBe(8);
    expect(flags[LAST_DATE_FLAG]).toBe(8);
  });
});

describe('text reply mirrors the date prompt emotional state (#1)', () => {
  beforeEach(() => resetDb());

  it('a recently broken-up character texts guarded, not blithely warm', () => {
    const { character } = seedWorldAndCharacter();
    setRelationshipFlag(character.id, 'state:brokenUp', true, { source: 'test' });
    const msgs = buildTextReplyMessages({
      character,
      relationship: getRelationship(character.id),
      recentTexts: [],
      playerName: 'Alex',
    });
    expect(systemTextOf(msgs)).toContain('recently broke up');
  });

  it('a jealous character carries the sting into texting', () => {
    const { character } = seedWorldAndCharacter();
    setRelationshipFlag(character.id, 'state:jealous', true, { source: 'test' });
    const msgs = buildTextReplyMessages({
      character,
      relationship: getRelationship(character.id),
      recentTexts: [],
      playerName: 'Alex',
    });
    expect(systemTextOf(msgs)).toContain('jealous and insecure');
  });

  it('a calm relationship adds no emotional-state clause', () => {
    const { character } = seedWorldAndCharacter();
    const msgs = buildTextReplyMessages({
      character,
      relationship: getRelationship(character.id),
      recentTexts: [],
      playerName: 'Alex',
    });
    const text = systemTextOf(msgs);
    expect(text).not.toContain('recently broke up');
    expect(text).not.toContain('jealous and insecure');
  });
});

describe("time-of-day anchors: a text can't assume a different time than it's read at", () => {
  beforeEach(() => resetDb());

  it('a live reply is anchored to the current phase', () => {
    const { character } = seedWorldAndCharacter();
    const msgs = buildTextReplyMessages({
      character,
      relationship: getRelationship(character.id),
      recentTexts: [],
      playerName: 'Alex',
      timeOfDay: 'evening',
    });
    expect(systemTextOf(msgs)).toContain('right now it is evening');
  });

  it('a reply with no clock (world-less play) adds no time anchor', () => {
    const { character } = seedWorldAndCharacter();
    const msgs = buildTextReplyMessages({
      character,
      relationship: getRelationship(character.id),
      recentTexts: [],
      playerName: 'Alex',
    });
    expect(systemTextOf(msgs)).not.toContain('right now it is');
  });
});

// --- activeOutfit -----------------------------------------------------------

describe('activeOutfit in system prompt', () => {
  beforeEach(() => resetDb());

  it('buildSystemPrompt with activeOutfit injects Current outfit line', () => {
    const { world, character } = seedWorldAndCharacter();
    const ctx = miniCtx({ world, character, activeOutfit: { name: 'Casual', appearance: 'Jeans and a tee', portraitAssetId: null, expressionAssets: {} } });
    const output = buildSystemPrompt(ctx, '');
    expect(output.toLowerCase()).toContain('current outfit: casual');
  });

  it('buildSystemPrompt with activeOutfit replaces Appearance line', () => {
    const { world, character } = seedWorldAndCharacter();
    const ctx = miniCtx({ world, character, activeOutfit: { name: 'Formal', appearance: 'A tailored suit', portraitAssetId: null, expressionAssets: {} } });
    const output = buildSystemPrompt(ctx, '');
    expect(output).toContain('Appearance: A tailored suit');
  });

  it('buildSystemPrompt without activeOutfit uses character.appearance', () => {
    const { world, character } = seedWorldAndCharacter();
    const ctx = miniCtx({ world, character, activeOutfit: null });
    const output = buildSystemPrompt(ctx, '');
    // Character from seedWorldAndCharacter has no appearance, so no Appearance line
    expect(output).not.toContain('Current outfit');
  });

  it('activeOutfit with empty appearance still shows outfit name but no Appearance line', () => {
    const { world, character } = seedWorldAndCharacter();
    const ctx = miniCtx({ world, character, activeOutfit: { name: 'Beachy', appearance: '', portraitAssetId: null, expressionAssets: {} } });
    const output = buildSystemPrompt(ctx, '');
    expect(output.toLowerCase()).toContain('current outfit: beachy');
    expect(output).not.toContain('Appearance:');
  });
});

/** Build a minimal PromptContext for testing the system prompt. */
function miniCtx(opts: {
  world: import('@dsim/shared').World;
  character: import('@dsim/shared').Character;
  activeOutfit: {
    name: string;
    appearance: string;
    portraitAssetId: string | null;
    expressionAssets: Record<string, string>;
  } | null;
}): import('../prompt/prompt-builder').PromptContext {
  return {
    world: opts.world,
    worldNotes: [],
    character: opts.character,
    relationship: getRelationship(opts.character.id),
    acquaintances: [],
    npcKnowledge: [],
    playerHeardAbout: [],
    canonFacts: [],
    effectiveDatingStats: opts.character.datingStats,
    memories: [],
    player: { id: 'p1', name: 'Alex', pronouns: 'they/them', personaNotes: '', money: 100, career: {}, gender: 'unspecified', sexuality: 'unspecified', createdAt: 0, updatedAt: 0 },
    session: { id: 's1', characterId: opts.character.id, locationId: null, mode: 'chat', summary: '', ended: false, createdAt: 0, updatedAt: 0 },
    location: null,
    venueTier: null,
    recentMessages: [],
    worldDay: null,
    chronicle: null,
    nsfwEnabled: false,
    weather: null,
    characterMood: null,
    holiday: null,
    timeOfDay: null,
    dayOfWeek: null,
    recentTexts: [],
    dateNeed: null,
    guardedness: 30,
    turnVerdict: null,
    firstMeeting: false,
    npcPartners: [],
    activeOutfit: opts.activeOutfit,
  };
}

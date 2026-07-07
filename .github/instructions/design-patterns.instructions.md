---
description: "Reusable design patterns, code conventions, and solution templates used throughout the Heartmorrow codebase. Consult before implementing new features."
applyTo: "**"
---

# Design Patterns & Common Solutions

## Structured LLM Calls

Every LLM call that mutates game state uses `callStructuredLlm(schema, messages, options)` in `apps/server/src/llm/structured.ts`. Returns `StructuredResult<T>` — if `!result.ok`, **do not mutate state**.

**Pattern:**
```ts
const result = await callStructuredLlm(MySchema, buildMyPrompt(context), {
  settings,
  task: 'Describe the task in plain English.',
  schemaName: 'MySchema',
  minMaxTokens: 512, // only for tiny outputs; default 2048 is fine for ~400 char prose
});
if (!result.ok) {
  recordEvent('my_call_failed', { error: result.error });
  // fail safe — no state mutation, let the caller decide
}
```

**Failure modes by call site:**
| Failure behavior | Examples |
|---|---|
| No-op (skip the turn, continue) | Session evaluation, text judge |
| Return null/fallback (day advances) | Day recap, email generation |
| Keep retry flag (try next day) | Relationship beat text |
| Throw badRequest (player retries) | DTR reaction |

**Existing schemas in `packages/shared/src/schemas/llm.ts`:**
- `TextReplySchema` — character text reply (body + tone enum). Default 2048 tokens.
- `GossipTextSchema` — gossip text body. Default 2048 tokens.
- `SessionEvaluationSchema` — date evaluation (deltas, memories, summary). minMaxTokens: 3000.
- `DayRecapSchema` — daily recap (headline + narrative). Default 2048 tokens.
- `TurnReactionSchema` — per-turn engagement judgment. minMaxTokens: 512.

## Service Functions

Export **named functions**, not classes or objects:
```ts
// ✅ Correct
export function getWorld(id: string): World { ... }
export function createWorld(input: WorldCreate): World { ... }

// ❌ Wrong
export default class WorldService { ... }
```

Error handling: throw `AppError` from `lib/errors.ts`:
```ts
import { badRequest, notFound, forbidden, conflict } from '../lib/errors';
if (!result) throw notFound('World not found.');
if (!enabled) throw forbidden('Feature not enabled.');
if (stamina <= 0) throw badRequest('Out of energy.');
```

The Fastify error handler catches these uniformly. Never return errors from services.

## Routes

Route files export an async function that registers handlers on a Fastify instance:
```ts
export async function myRoutes(app: FastifyInstance): Promise<void> {
  app.get('/my-path',
    { schema: docSchema({ tags: ['tag'], summary: '...' }) },
    async (req) => {
      const { worldId } = req.query as { worldId?: string };
      if (!worldId) throw badRequest('worldId is required.');
      // ... handler logic
    },
  );
}
```

Route params/queries validated via `parseInput(Schema, req.body)` (throws 400) or Fastify AJV schema (for OpenAPI docs). All routes registered in `app.ts` with prefix `/api`.

## Database

**Schema**: `apps/server/src/db/schema.ts` — one `SCHEMA_SQL` string with all `CREATE TABLE IF NOT EXISTS`, plus `COLUMN_MIGRATIONS` array for additive column changes.

**Repositories**: `apps/server/src/db/repositories.ts` — repo objects with CRUD methods:
```ts
export const myRepo = {
  get(id: string): MyType | undefined {
    const r = getDb().get<Row>('SELECT * FROM my_table WHERE id = ?', id);
    return r ? rowToMyType(r) : undefined;
  },
  list(): MyType[] {
    return getDb().all<Row>('SELECT * FROM my_table').map(rowToMyType);
  },
  insert(item: MyType): MyType {
    getDb().run('INSERT INTO my_table (...) VALUES (...)');
    return item;
  },
};
```

Row converters use `fromJson()` for JSON columns and `MySchema.parse()` for Zod validation. JSON is serialized with `j()` helper (`JSON.stringify` + null handling).

**Transactions**: Use a callback via `getDb().transaction(() => { ... })` for atomic multi-table writes. Uses savepoints for nesting.

## Tests

**One file per service** in `apps/server/src/services/`. Standard setup:
```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resetDb, ScriptedAdapter } from '../test/helpers';
import { setAdapterOverride } from '../llm/provider';

beforeEach(() => resetDb());
afterEach(() => setAdapterOverride(null));

// Helper to create test data
function myHelper() {
  const world = createWorld({ name: 'Test' });
  const character = createCharacter({ worldId: world.id, name: 'Test', age: 25 });
  return { world, character };
}
```

- `resetDb()` — clears all tables and re-inits (in-memory SQLite for tests).
- `ScriptedAdapter` — stub LLM that returns canned JSON responses.
- `setAdapterOverride(null)` — restores real adapter.
- For LLM-dependent tests: `setAdapterOverride(new ScriptedAdapter([JSON.stringify({ ... })]))`.

## Deterministic Systems (Seeded RNG)

All randomness in game logic uses **seeded FNV-1a hashing** via `hashFloat(seed: string)`, NOT `Math.random()`:

```ts
import { hashFloat } from '../lib/seeded-random';

// Outcome roll (deterministic buckets)
const roll = hashFloat(`my_key|${worldId}|${day}|${playerId}`);
const THRESHOLDS = [
  { max: 0.30, outcome: 'nothing' },
  { max: 0.50, outcome: 'item' },
  { max: 0.75, outcome: 'encounter' },
  { max: 1.00, outcome: 'rare' },
];
const match = THRESHOLDS.find((t) => roll < t.max);
return match!.outcome;

// Index pick (deterministic array index)
const idx = Math.floor(hashFloat(`pick:${seed}`) * items.length);
return items[idx % items.length]!;
```

**Key rule:** Same seed → same result every time. Seeds are composed of stable identifiers (worldId, locationId, day, playerId, etc.).

## Venue Pricing

Base costs in `packages/shared/src/venues.ts`:
```
Tier 0 (Free):    cost 0
Tier 1 (Modest):  cost 20
Tier 2 (Nice):    cost 50
Tier 3 (Lavish):  cost 100
```

`venueCost(tier)` = base cost (used for solo exploration / room entry).
`venueDateCost(tier)` = `venueCost(tier) * 2` (used for dates).

## Shared Package

**Schemas** in `packages/shared/src/schemas/` — each file exports Zod schemas + inferred types:
```ts
// entities.ts
export const MySchema = z.object({ ... });
export type MyType = z.infer<typeof MySchema>;
```

**Constants** in `packages/shared/src/constants.ts`:
- `GEN_TEXT.line = 2_000` — max chars for single-line LLM output
- `GEN_TEXT.label = 200` — max chars for labels/names
- `GEN_TEXT.blurb = 5_000` — max chars for paragraph output
- `DEFAULT_STAMINA_MAX = 3`, `ACTION_STAMINA_COST = 1`

**Barrel export** in `packages/shared/src/index.ts` — re-exports everything:
```ts
export * from './constants';
export * from './stats';
export * from './venues';
export * from './schemas/entities';
export * from './schemas/llm';
// ... all modules
```

## Web State Management

`useAppData()` in `apps/web/src/state/app-context.tsx` provides:
- `activeWorldId`, `activeWorld`, `worldState` — current world context
- `player` — player profile (money, name, persona)
- `assetById`, `reloadAssets` — asset cache
- `reloadPlayer`, `refreshWorldState` — refetch current state
- `activeDate`, `refreshActiveDate` — live date tracking
- `activeRoom`, `refreshActiveRoom` — live room tracking
- `sleep(day?)` — advance to next day
- `discoveryMode`, `advancedMode`, `theme` — settings

API calls in `apps/web/src/lib/api.ts` — typed functions wrapping `fetch`:
```ts
api.exploreLocation(worldId, locationId) → Promise<ExploreResult>
api.enterRoom(worldId, locationId) → Promise<ActiveRoom>
```

## i18n

All user-facing strings go through `useTranslation(['pages', 'common'])`:
```tsx
const { t } = useTranslation(['pages', 'common']);
// Usage:
<span>{t('pages:exploration.goAlone')}</span>
<span>{t('common:back')}</span>
```

Translation files in `apps/web/src/i18n/locales/en/` — `pages.json`, `common.json`, `phone.json`.

## Component Structure

Page components follow this pattern:
```tsx
export function MyPage() {
  const { t } = useTranslation(['pages', 'common']);
  const { activeWorldId, worldState, player } = useAppData();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const loadData = useCallback(async () => {
    if (!activeWorldId) return;
    setLoading(true);
    try { /* fetch data */ }
    catch (e) { setError(errorMessage(e)); }
    finally { setLoading(false); }
  }, [activeWorldId]);

  useEffect(() => { void loadData(); }, [loadData]);

  if (loading) return <Spinner />;
  if (error) return <Banner kind="error">{error}</Banner>;
  return ( /* JSX */ );
}
```

## System Architecture (Data Flow)

```
Browser (React) → HTTP → Fastify Server (:8787) → Services → SQLite
                                       ↕
                           callStructuredLlm → LLM endpoint
```

1. Browser sends HTTP request to local server
2. Server validates input (Zod/Fastify), calls service
3. Service applies game rules, may call LLM for generation
4. LLM returns structured JSON → validated before state mutation
5. Server persists to SQLite, returns response
6. Browser updates React state from response

## Scoped Image Storage (Outfits & Characters)

Since Slice 1 (Image Storage Refactor), images can be scoped to a character or location.

### Asset Scoping
- `AssetSchema` has `characterId` and `locationId` (both nullable).
- Images uploaded to a character store `character_id` in the DB — no separate metadata.
- Location images use `location_id` as a **logical reference only** (no FK constraint, since locations are JSON-in-world).

### Outfits System
- **World** defines `outfitDefinitions: string[]` — the list of outfit names available in that world.
- **Character** stores `outfits: Record<string, OutfitState>` — one `OutfitState` per claimed outfit.
- **Default outfit** = the character's base `appearance` + `portraitAssetId` + `expressionAssets`. Not stored in `outfits`.
- `OutfitState` has its own `appearance`, `portraitAssetId`, `expressionAssets`.
- Expression fallback: if an outfit lacks a specific expression image, the default outfit's expression is used.

### Filename Auto-Sort (Batch Upload)
Uploaded filenames are tokenized and matched deterministically:
1. Split stem on `/[ _\-,.+()\[\]|/\\·]+/`
2. Filter empty tokens, single chars, and stop words
3. Each token lowercased and matched against: `EXPRESSIONS`, `"portrait"`, and world's `outfitDefinitions`
4. Rightmost expression token wins; rightmost outfit token wins
5. Portrait keyword overrides expression
6. No match → stored as type `other` with `characterId` set

```ts
// Example matches:
'happy.png'                  → expression: happy
'portrait.jpg'               → portrait slot
'emma_happy_bikini.png'      → outfit: bikini, expression: happy
'portrait casual.png'        → outfit: casual, portrait slot
'angry_formal.jpg'           → outfit: formal, expression: angry
```

### Application-Level Cascade
- **Characters**: `deleteCharacter()` collects all asset IDs (portrait, expressions, ALL outfits) and deletes them in a transaction before the DB delete.
- **Worlds**: `deleteWorld()` iterates `world.locations[*].imageAssetId` and deletes each asset (application-level, since locations have no FK).
- The `deleteAsset()` function also walks all characters and worlds to clear references.

### Width-Fixed, Height-Dynamic Portraits
- `.portrait` base class uses `width: 100%` with NO `aspect-ratio` — height follows the image's natural aspect ratio.
- `.portrait img` uses `height: auto` with no `object-fit` — natural rendering, no cropping.
- Exception: `.portrait.round` (circular avatars) keeps `aspect-ratio: 1` and `object-fit: cover`.
- Exception: `.portrait.sm` (small avatars) keeps fixed `width: 46px; height: 46px`.
- Character editor rail `.ce-portrait-img` uses `width: 120px; max-height: 180px`.
- Profile rail `.prof-rail-img` uses `width: 128px; max-height: 192px`.

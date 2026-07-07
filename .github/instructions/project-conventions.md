---
description: "Architecture principles, coding conventions, and patterns for the Heartmorrow codebase. Read before designing or implementing features."
applyTo: "**"
---

# Heartmorrow Project Conventions

## Architecture & Philosophy

### Everything runs locally
The browser **never** talks to the model — it talks to a small local server, and that server talks to whatever OpenAI-API-compatible endpoint you point it at (LM Studio, Ollama, llama.cpp, vLLM, etc.). Characters, saves, art, and API keys never leave the user's machine.

### The server owns every rule
Plain dialogue streams as free text. But **every** change to game state — relationship deltas, mood/expression, memories, summaries, minigame content — comes from a separate **structured** call validated *before* anything is persisted. The model and the client can only ever **propose**; the server computes and clamps the result.

The central `callStructuredLlm` helper follows this flow:
1. Ask the model for JSON in your configured structured-output mode.
2. Parse **strictly** with `JSON.parse` — no regex extraction, no partial-JSON repair, no prose stripping.
3. Validate the result against a **Zod** schema.
4. On failure, re-prompt with a stricter repair prompt (the task, schema, validation errors, and its own bad output), lowering temperature each retry — and auto-downgrade the output mode (`json_schema → json_object → prompt_only`) if the endpoint rejects the format.
5. After the retry budget is exhausted, **fail safely** — the caller does **not** mutate the save.

All stat changes clamp to 0–100, money is debited only when affordable, and prices, item effects, and minigame rewards are all computed server-side.

## Development Priority (3-Tier System)

Always reach for the simpler, more reliable approach first. This hierarchy applies to every design decision, code review, and bug fix.

```
Tier 1: Deterministic          >  Tier 2: Heuristic          >  Tier 3: LLM
(regex, lookup table, formula,    (fuzzy match, scoring,        (structured generation,
 seeded RNG, SQL, if-else)         weighted ranking, rules)      free-form text)
```

**Tier 1 — Deterministic:** Same input → same output, always. Zero ambiguity, fully testable, zero runtime cost. *Use this whenever you possibly can.*

**Tier 2 — Heuristic:** A rule of thumb or scoring function that works *most of the time* without being provably correct. More flexible than deterministic, still inspectable. *Use this when deterministic isn't feasible.*

**Tier 3 — LLM:** Slowest, most expensive, least predictable. *Last resort — only when the problem is genuinely open-ended (natural language, creative content) and nothing else fits.*

### Before adding any LLM call, ask:
1. Can a simple condition or lookup cover 95% of cases?
2. Can a deterministic formula or regex do the job?
3. Can a heuristic scoring rule work well enough?

If yes to any: **don't call the rocket when a bicycle gets you there.**

### Where LLM IS appropriate
- Natural language generation (dialogue, narration, text messages)
- Date evaluation from structured context
- Character generation from free-form descriptions
- Email/flavor text generation from world context

### Where LLM is NOT appropriate
- Validating field formats (use Zod schemas + regex)
- Filtering/searching results (use SQL or array methods)
- Determining UI state (use boolean conditions)
- Scoring/ranking items (use deterministic formulas)
- Resolving game outcomes (use stat rolls)

## Adapt Before Creating

**This is an existing codebase with established patterns.** Before creating a new system, function, or component, study how existing similar problems were solved:

1. **Search the codebase** for existing patterns that solve analogous problems
2. **Check token/character budgets** against existing LLM calls — don't guess, check `callStructuredLlm` call sites for schema sizes and `maxTokens` values
3. **Reuse existing schemas** from `packages/shared/src/schemas/` where possible
4. **Extend existing tables** before creating new ones — the DB schema in `apps/server/src/db/schema.ts` is the source of truth

### Example: estimating LLM token budgets
Before proposing `maxTokens: 250` for a new NPC chat system, check existing patterns:
- `TextReplySchema` (1-3 sentence character reply) → **default 2048** (no explicit cap), output capped at `GEN_TEXT.line` (~2,000 chars)
- `GossipTextSchema` (1-3 sentence gossip) → **default 2048**
- `TurnReactionSchema` (tiny structured judgment) → **minMaxTokens: 512**

The rule: even with short output, the model needs headroom for system prompts, personality context, conversation history, and schema formatting instructions. Use existing call sites as templates.

## Key Files & Their Roles

| File | Purpose |
|---|---|
| `packages/shared/src/schemas/` | All Zod schemas — shared source of truth for data shapes |
| `packages/shared/src/schemas/llm.ts` | Structured output schemas for LLM calls |
| `packages/shared/src/constants.ts` | Game constants (GEN_TEXT limits, stamina, costs, etc.) |
| `packages/shared/src/venues.ts` | Venue pricing, `venueCost()` / `venueDateCost()` |
| `apps/server/src/db/schema.ts` | Database table definitions + column migrations |
| `apps/server/src/db/repositories.ts` | Data access layer — query builders |
| `apps/server/src/services/` | Business logic — all game rules live here |
| `apps/server/src/services/conversation-service.ts` | Date/meet session lifecycle (central LLM orchestration) |
| `apps/web/src/pages/` | React page components |
| `apps/web/src/lib/api.ts` | Client API layer — all server calls go through here |
| `apps/web/src/state/app-context.tsx` | Global app state (world, player, active date, active room) |

## Data Flow Rules

1. **Browser** sends HTTP requests to **local server** (Fastify on :8787)
2. **Server** validates input via Zod, applies game rules, calls LLM if needed
3. **LLM** returns structured JSON — validated before any state mutation
4. **Server** persists to SQLite, returns response to browser
5. **Browser** updates React state from response

## Two NPC Systems (Know the Difference)

| | Archetype NPCs | Main Characters |
|---|---|---|
| **Creation** | Procedural, per-archetype handlers | Authored by creator/user |
| **Relationships** | Ephemeral interactions | Full dating/texting/memories |
| **LLM usage** | None (all formula-driven) | Full (conversation, evaluation) |
| **Gated by** | `featureFlags.encounters` | Always available |

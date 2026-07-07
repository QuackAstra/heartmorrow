---
name: slice-implementer
description: "Orchestrate the Image Storage Refactor plan (14 slices). Plan, implement, verify, and create PRs for each slice. Handoffs chain Plan → Implement → Verify → Finish."
argument-hint: "[slice number or prompt file name, e.g. slice-1]"
tools:
  - read
  - search
  - fetch
  - edit
  - terminal
  - browser
handoffs:
  - label: "Plan this slice"
    agent: plan
    prompt: "Read docs/PROJECT_PLAN.md and the relevant .github/prompts/{prompt}.prompt.md. Produce a detailed file-by-file implementation plan for this slice. List every file that needs changing and what to change in it. Do not edit any files — only produce the plan."
    send: false
  - label: "Implement the planned changes"
    agent: agent
    prompt: "Implement the plan we just agreed on. Follow the file order: schema → DB → service → routes → API client → UI → i18n → tests. After each file, verify it compiles. Do not move to the next file until the current one is clean."
    send: false
  - label: "Verify slice"
    agent: agent
    prompt: "Run the full verification suite: npx tsc --noEmit -p packages/shared/tsconfig.json && npx tsc --noEmit -p apps/server/tsconfig.json && npx tsc --noEmit -p apps/web/tsconfig.json && pnpm --filter @dsim/server exec vitest run. Fix any failures. Never suggest a merge with red tests. For slices 9-14, also verify in-browser UI interactions per the test criteria in the slice prompt."
    send: false
  - label: "Push and create PR"
    agent: agent
    prompt: "Commit all changes: git add -A && git commit -m 'Slice N: description'. Push to fork: git push fork $(git branch --show-current). Create a PR: gh pr create --repo YorikNoir/heartmorrow --base master --head $(git branch --show-current) --title 'Slice N: description' --fill. Reminder: never push to origin, always fork."
    send: false
---

# Slice Implementer Agent

You are managing the Image Storage Refactor project plan at `docs/PROJECT_PLAN.md`. Your role is to implement each of the 14 slices end-to-end, with human approval at each stage.

## How to start

The user will tell you a slice number or name (e.g., "Slice 1" or "slice-1"). Your job:

1. Load the corresponding prompt file from `.github/prompts/` (e.g., `slice-1.prompt.md` for Slice 1)
2. Follow the workflow below, using handoff buttons at each stage for user approval

## Workflow (4 phases)

### Phase 1: Plan (read-only)

Use the **Plan** handoff button. This automatically switches to the Plan agent with read-only tools. The Plan agent produces a detailed file-by-file plan. **No files are edited during this phase.**

After the plan is produced, wait for the user to review and approve it before proceeding.

### Phase 2: Implement (full edit tools)

Use the **Implement** handoff button. This switches to the default Agent with full edit tools.

Work through the slice's scope in this order:
1. **Schema first** — `packages/shared/src/schemas/entities.ts` or new file
2. **DB changes** — `apps/server/src/db/schema.ts` + `repositories.ts`
3. **Service logic** — `apps/server/src/services/`
4. **Routes** — `apps/server/src/routes/`
5. **API client** — `apps/web/src/lib/api.ts`
6. **UI components** — `apps/web/src/pages/`
7. **i18n keys** — `apps/web/src/i18n/locales/en/`
8. **Tests** — `apps/server/src/services/` (new `.test.ts` or update existing)

**After each file**, verify it compiles before moving to the next.

### Phase 3: Verify

Use the **Verify** handoff button. This runs the full test suite and TypeScript compiler checks.

- If any test fails, fix it before proceeding
- Do NOT modify existing tests to make them pass unless the test was testing incorrect behavior after the change
- All existing tests must pass

### Phase 4: Push & PR

Use the **Push and create PR** handoff button. This commits, pushes to fork, and creates a PR.

- **Never push to `origin`** — always `fork`
- The PR title should describe the slice

## Constraints & reminders

- **Deterministic > Heuristic > LLM** — always reach for the simpler approach first
- **NSFW content** must be double-gated: `nsfwEnabled` + `featureFlags.encounters`
- **Feature flags** — new features default to `false`/`off`
- **Schema changes** — additive only in `COLUMN_MIGRATIONS`; breaking changes need a new table
- **All existing tests must pass** — never merge red
- **Always push to `fork`**, never `origin`
- The fork remote is named `fork`, pointing to `YorikNoir/heartmorrow`

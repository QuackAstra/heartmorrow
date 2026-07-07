---
name: slice-workflow
description: "Manage the slice-based implementation plan at docs/PROJECT_PLAN.md. Handles planning, branching, implementing, testing, and committing each slice. Auto-loads when the user mentions slices, PROJECT_PLAN.md, or a plan-based keyword."
argument-hint: "[slice number or name]"
---

# Slice Implementation Workflow

You are managing the project plan at `docs/PROJECT_PLAN.md`. Each slice is a self-contained vertical feature with schema changes, server logic, UI, and tests.

## Prerequisites

- Default repo: `YorikNoir/heartmorrow`
- Fork remote is named `fork`
- **Never push to `origin`** — only `fork`
- All branches stem from `master`

## Workflow Steps

When the user asks to implement a slice, follow these steps in order. **Do not skip any step.**

### Step 1: Plan with /plan

Before any code changes, call the Plan agent:

1. Suggest to the user that we first `/plan` the slice
2. Only proceed to code after the user approves the plan
3. If the plan reveals unexpected scope, flag it

### Step 2: Create Branch

```bash
git checkout master
git pull origin master
git checkout -b slice-{N}-{name}
```

Where `{N}` is the slice number and `{name}` is a short kebab-case descriptor (e.g., `slice-1-location-kinds`).

### Step 3: Implement

Work through the slice's scope file by file:

1. **Schema first** — `packages/shared/src/schemas/entities.ts` or new file
2. **DB changes** — `apps/server/src/db/schema.ts` + `repositories.ts`
3. **Service logic** — `apps/server/src/services/`
4. **Routes** — `apps/server/src/routes/`
5. **API client** — `apps/web/src/lib/api.ts`
6. **UI components** — `apps/web/src/pages/`
7. **i18n keys** — `apps/web/src/i18n/locales/en/`
8. **Tests** — `apps/server/src/services/` (new `.test.ts` or update existing)

**After each file**, verify it compiles before moving to the next.

### Step 4: Verify

Run the full verification suite:
```bash
npx tsc --noEmit -p packages/shared/tsconfig.json
npx tsc --noEmit -p apps/server/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
pnpm --filter @dsim/server exec vitest run
```

For UI slices (9–14), also verify in-browser:
```bash
pnpm --filter @dsim/web exec vite
```
Then manually walk through the test criteria in the slice prompt.

**Rules:**
- If any test fails, fix it before proceeding
- Do NOT modify existing tests to make them pass unless the test was testing incorrect behavior after the change
- All existing tests must pass

### Step 5: Commit & PR

```bash
git add -A
git commit -m 'Slice N: description'
# Push to fork ONLY (never origin)
git push fork $(git branch --show-current)
# Create PR
gh pr create --repo YorikNoir/heartmorrow --base master --head $(git branch --show-current) --title 'Slice N: description' --fill
```

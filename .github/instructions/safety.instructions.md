---
description: "Safety rules and operational guardrails for Copilot agent sessions. Read before executing any terminal or git commands."
applyTo: "**"
---

# Safety Guardrails

## Git Remotes

**Never push to `origin`** — the official HMDSimDev/heartmorrow repository. All automated git write actions (push, commit, PR) must target only the **fork** remote:

- `fork` → `https://github.com/YorikNoir/heartmorrow.git`
- Check `git remote -v` before any `git push`
- Use `git push fork <branch>` explicitly

## File Operations

- **Never delete data without confirmation** — do not `rm -rf`, `del /f`, or `Remove-Item -Recurse` unless the user explicitly asked for it
- **Never modify files outside the project workspace** — the workspace is `D:\Projects\Heartmorrow_Official`
- **Never overwrite `.env` or credentials files`

## Testing

- **Always run tests before suggesting a merge** — use `pnpm --filter @dsim/server exec vitest run`
- **Never merge with red tests** — fix failures first
- **Compile check both packages** — `npx tsc --noEmit -p apps/server/tsconfig.json` and `npx tsc --noEmit -p apps/web/tsconfig.json`
- **Keep existing tests passing** — don't delete or modify tests to make CI green

## Architecture

- **Deterministic > Heuristic > LLM** — always reach for the simpler approach first (see `project-conventions.md`)
- **Reuse existing patterns** — before creating a new system, check `design-patterns.instructions.md` for existing solutions
- **Schema changes require migration considerations** — additive changes only in `COLUMN_MIGRATIONS`; breaking changes need a new table

## Feature Flags

- New features should be gated behind feature flags (`featureFlags.*`) or settings (`LlmSettings.*`) with sensible defaults (usually `false`/`off`)
- NSFW content must be double-gated: `nsfwEnabled` + `featureFlags.encounters`

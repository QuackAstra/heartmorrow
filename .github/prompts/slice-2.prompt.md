# Slice 2: Database Migration

## Scope

Add `character_id` and `location_id` columns to the `assets` table via `COLUMN_MIGRATIONS` (additive).
Add indexes. Update the repository layer to read/write the new columns.

## Files to Change

### `apps/server/src/db/schema.ts`

1. Add to `COLUMN_MIGRATIONS` array (see existing pattern in the file):
   ```ts
   `ALTER TABLE assets ADD COLUMN character_id TEXT`,
   `ALTER TABLE assets ADD COLUMN location_id TEXT`,
   ```

2. Add indexes after the `CREATE TABLE IF NOT EXISTS assets` block:
   ```sql
   CREATE INDEX IF NOT EXISTS idx_assets_character ON assets(character_id);
   CREATE INDEX IF NOT EXISTS idx_assets_location ON assets(location_id);
   ```

   **Note:** `location_id` has NO FK constraint — locations are JSON-in-world, not a separate table. Cascade deletion is handled in application code (Slice 5).

### `apps/server/src/db/repositories.ts`

3. Update the assets repo row converter `rowToAsset()` to extract the new columns:
   ```ts
   characterId: nStr(r.character_id),
   locationId: nStr(r.location_id),
   ```

4. Update `assetsRepo.insert()` to include new columns in INSERT statement.

5. Verify `assetsRepo.update()` includes new columns (if it exists; may not need changes if it updates all columns via `AssetSchema.parse`).

6. Check `assetsRepo.listByCharacterId()` and `listByLocationId()` — add if not present:
   ```ts
   listByCharacterId(characterId: string): Asset[] { ... }
   listByLocationId(locationId: string): Asset[] { ... }
   ```

## Test Criteria

1. Fresh DB initializes with new columns present
2. Existing DB migration runs without "duplicate column" error
3. `assetsRepo.insert()` with `characterId` stores and retrieves it correctly
4. `assetsRepo.insert()` with `locationId` stores and retrieves it correctly
5. `assetsRepo.listByCharacterId(id)` returns only matching assets
6. `assetsRepo.listByLocationId(id)` returns only matching assets
7. `assetsRepo.listByCharacterId(id)` returns empty array when no matches
8. Indexes exist (verify via EXPLAIN QUERY PLAN or sqlite_master)
9. Existing asset inserts (without new columns) still work — default null

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
pnpm --filter @dsim/server exec vitest run
```

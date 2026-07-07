# Slice 8: API Routes + Client

## Scope

Add new API endpoints and extend existing ones. Add corresponding client functions.

## Files to Change

### `apps/server/src/routes/assets.ts`

1. **Extend `POST /api/assets`** — accept optional metadata fields in multipart form:
   - `characterId` (optional)
   - `locationId` (optional)
   - `outfitName` (optional)
   
   Pass these through to `saveUploadedAsset()` which will store them in the `AssetSchema` fields.

### `apps/server/src/routes/characters.ts`

2. **Add `POST /api/characters/:id/images/batch`** — multipart upload accepting MULTIPLE files:
   ```ts
   app.post('/api/characters/:id/images/batch',
     { schema: docSchema({ tags: ['Characters'], summary: 'Batch upload images to a character with auto-sort.' }) },
     async (req) => {
       const { id } = req.params as { id: string };
       const data = await req.file(); // Use Fastify multipart
       // Collect all files, then call uploadCharacterImages(characterId, files, world)
       // Return the array of created assets
     },
   );
   ```
   - Requires `@fastify/multipart` (check if already registered)
   - Loads the world for outfit definitions (needed for auto-sort)
   - Calls `uploadCharacterImages()` from Slice 4

### `apps/server/src/routes/gallery.ts` — NEW FILE

3. **Add `GET /api/gallery`**:
   ```ts
   export async function galleryRoutes(app: FastifyInstance): Promise<void> {
     app.get('/api/gallery',
       { schema: docSchema({ tags: ['Gallery'], summary: 'List all images grouped.' }) },
       async () => {
         return getGallery();
       },
     );
   }
   ```

### `apps/server/src/app.ts`

4. **Register the gallery route** — import and call `galleryRoutes(app)`.

### `apps/web/src/lib/api.ts`

5. **Add API client functions:**
   ```ts
   async uploadCharacterImages(characterId: string, files: File[]): Promise<Asset[]> {
     const formData = new FormData();
     for (const f of files) formData.append('files', f);
     const res = await fetch(`${BASE}/characters/${characterId}/images/batch`, { method: 'POST', body: formData });
     if (!res.ok) throw new ApiError(res);
     return res.json();
   }
   
   async getGallery(): Promise<GalleryResult> {
     return get<GalleryResult>('/gallery');
   }
   ```
   
   Also extend `uploadAsset()` to accept `characterId`/`locationId`/`outfitName` options.

## Test Criteria

Write a route test file `apps/server/src/routes/gallery.test.ts` or add to existing route tests:

1. `POST /api/assets` with `characterId` saves scoped asset (200)
2. `POST /api/assets` with `locationId` saves scoped asset (200)
3. `POST /api/assets` without scope works as before (200)
4. `POST /api/assets` with bad mime type (400)
5. `POST /api/characters/:id/images/batch` with single file (200, correct auto-sort)
6. `POST /api/characters/:id/images/batch` with multiple files (200, correct sorting)
7. `POST /api/characters/:id/images/batch` with outfit-prefixed filenames (200, correct outfit routing)
8. `POST /api/characters/:id/images/batch` with non-existent character (404)
9. `GET /api/gallery` returns grouped response (200)
10. `GET /api/gallery` works with empty assets (200, empty groups)

## Verify

```bash
npx tsc --noEmit -p apps/server/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
pnpm --filter @dsim/server exec vitest run
# Manual curl/Postman test:
# curl -X POST -F "files=@happy.png" http://localhost:8787/api/characters/{id}/images/batch
```

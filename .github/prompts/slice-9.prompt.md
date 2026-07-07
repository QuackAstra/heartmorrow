# Slice 9: CSS System Update

## Scope

Fix the `.portrait` base class to use width-fixed, height-dynamic sizing. Remove hardcoded square overrides on character editor and profile rails. Add expression grid and portrait modal CSS. Add gallery page CSS.

## Files to Change

### `apps/web/src/styles.css`

1. **Fix `.portrait` base class** — find the current definition and change:
   ```css
   /* BEFORE */
   .portrait {
     position: relative; border-radius: var(--radius); overflow: hidden;
     background: linear-gradient(150deg, var(--accent-2), var(--accent));
     display: flex; align-items: center; justify-content: center;
     aspect-ratio: 3 / 4; width: 100%;
   }
   .portrait img {
     width: 100%; height: 100%; object-fit: cover; display: block;
   }
   
   /* AFTER */
   .portrait {
     position: relative; border-radius: var(--radius); overflow: hidden;
     background: linear-gradient(150deg, var(--accent-2), var(--accent));
     display: flex; align-items: center; justify-content: center;
     width: 100%;
     /* aspect-ratio removed — height follows image */
   }
   .portrait img {
     width: 100%; height: auto; display: block;
     /* object-fit: cover removed — natural rendering preserves aspect ratio */
   }
   ```

2. **Add min-height to `.initials` fallback** — prevents collapse when no image:
   ```css
   .portrait .initials {
     font-size: 2.2rem;
     padding: 1em 0; /* gives vertical space when no image */
   }
   ```

3. **Keep `.portrait.round`** — circular avatars need forced square:
   ```css
   .portrait.round {
     border-radius: 50%;
     aspect-ratio: 1;
   }
   .portrait.round img {
     width: 100%; height: 100%; object-fit: cover;
   }
   ```

4. **Keep `.portrait.sm`** — small inline avatars need fixed size:
   ```css
   .portrait.sm { width: 46px; height: 46px; }
   .portrait.sm img { width: 100%; height: 100%; object-fit: cover; }
   ```

5. **Add expression grid CSS** — new classes:
   ```css
   .ce-expression-grid {
     display: grid;
     grid-template-columns: repeat(4, 1fr);
     gap: 8px;
     margin: 12px 0;
   }
   .ce-expression-cell {
     position: relative;
     display: flex;
     flex-direction: column;
     align-items: center;
     gap: 4px;
     padding: 6px;
     border: 1px solid var(--border-soft);
     border-radius: var(--radius-sm);
     background: var(--ink-2);
     transition: border-color 0.12s;
   }
   .ce-expression-cell:hover {
     border-color: var(--border-bright);
   }
   .ce-expression-thumb {
     width: 100%;
     border-radius: 4px;
     overflow: hidden;
     background: var(--panel-2);
     min-height: 60px;
     display: flex;
     align-items: center;
     justify-content: center;
   }
   .ce-expression-thumb img {
     width: 100%; height: auto; display: block;
   }
   .ce-expression-thumb .placeholder {
     font-size: 1.6rem;
     opacity: 0.3;
     color: var(--text-mute);
   }
   .ce-expression-label {
     font-family: var(--font-mono);
     font-size: 0.62rem;
     text-transform: uppercase;
     letter-spacing: 0.08em;
     color: var(--text-dim);
     text-align: center;
   }
   .ce-expression-delete {
     position: absolute;
     top: 2px;
     right: 2px;
     width: 20px; height: 20px;
     border-radius: 50%;
     background: rgba(224, 122, 130, 0.85);
     color: white;
     border: none;
     cursor: pointer;
     display: flex;
     align-items: center;
     justify-content: center;
     font-size: 10px;
     opacity: 0;
     transition: opacity 0.12s;
   }
   .ce-expression-cell:hover .ce-expression-delete {
     opacity: 1;
   }
   ```

6. **Add portrait modal CSS**:
   ```css
   .portrait-modal-overlay {
     position: fixed; inset: 0;
     background: rgba(0,0,0,0.6);
     display: flex;
     align-items: center;
     justify-content: center;
     z-index: var(--z-modal, 100);
   }
   .portrait-modal {
     background: var(--panel);
     border-radius: var(--radius-lg);
     padding: 24px;
     max-width: 520px;
     width: 90%;
     max-height: 90vh;
     overflow-y: auto;
   }
   .portrait-modal h2 {
     margin: 0 0 16px;
   }
   .portrait-modal-preview {
     width: 100%;
     max-height: 300px;
     overflow: hidden;
     border-radius: var(--radius);
     margin-bottom: 16px;
   }
   .portrait-modal-preview img {
     width: 100%; height: auto; display: block;
   }
   ```

7. **Add gallery page CSS**:
   ```css
   .gallery-section {
     margin-bottom: 32px;
   }
   .gallery-section-header {
     font-family: var(--font-mono);
     font-size: 0.7rem;
     text-transform: uppercase;
     letter-spacing: 0.1em;
     color: var(--text-dim);
     margin-bottom: 12px;
     padding-bottom: 4px;
     border-bottom: 1px solid var(--border-soft);
   }
   .gallery-grid {
     display: flex;
     flex-wrap: wrap;
     gap: 12px;
   }
   .gallery-tile {
     width: 120px;
     position: relative;
     border-radius: var(--radius-sm);
     overflow: hidden;
     background: var(--ink-2);
     border: 1px solid var(--border-soft);
     transition: border-color 0.12s;
     cursor: pointer;
   }
   .gallery-tile:hover {
     border-color: var(--border-bright);
   }
   .gallery-tile img {
     width: 100%; height: auto; display: block;
     max-height: 160px;
     object-fit: contain;
   }
   .gallery-tile-label {
     padding: 4px 6px;
     font-size: 0.7rem;
     color: var(--text-dim);
     text-align: center;
     overflow: hidden;
     text-overflow: ellipsis;
     white-space: nowrap;
   }
   .gallery-tile-delete {
     position: absolute;
     top: 2px;
     right: 2px;
     width: 20px; height: 20px;
     border-radius: 50%;
     background: rgba(224, 122, 130, 0.85);
     color: white;
     border: none;
     cursor: pointer;
     display: flex;
     align-items: center;
     justify-content: center;
     font-size: 10px;
     opacity: 0;
     transition: opacity 0.12s;
   }
   .gallery-tile:hover .gallery-tile-delete {
     opacity: 1;
   }
   .gallery-empty {
     color: var(--text-mute);
     font-style: italic;
     padding: 8px 0;
   }
   ```

### `apps/web/src/pages/creator.page.css`

8. **Fix `.ce-portrait-img`** — remove hardcoded height, add max-height:
   ```css
   /* BEFORE */
   .portrait.ce-portrait-img {
     width: 120px;
     height: 120px;
   }
   @media (max-width: 800px) {
     .portrait.ce-portrait-img { width: 64px; height: 64px; }
   }
   
   /* AFTER */
   .portrait.ce-portrait-img {
     width: 120px;
     max-height: 180px;
   }
   @media (max-width: 800px) {
     .portrait.ce-portrait-img { width: 64px; max-height: 96px; }
   }
   ```

### `apps/web/src/pages/profile.page.css`

9. **Fix `.prof-rail-img`** — remove hardcoded height, add max-height:
   ```css
   /* BEFORE */
   .prof-rail-img {
     width: 128px;
     height: 128px;
   }
   
   /* AFTER */
   .prof-rail-img {
     width: 128px;
     max-height: 192px;
   }
   ```

## Test Criteria (UI/UX — MUST verify in browser)

1. Open browser — all `.portrait` instances render at natural aspect ratio
2. Character editor rail — portrait is width-fixed, height-dynamic (not square-cropped)
3. Profile page rail — portrait is width-fixed, height-dynamic
4. Upload a 16:9 image — displays fully, not zoom-cropped
5. Upload a 1:1 square image — displays as square, not stretched
6. `.portrait.round` (phone avatars) — still renders as perfect circle
7. `.portrait.sm` (small avatars) — still has fixed 46×46 dimensions
8. Empty portrait (initials only) — has visible height, not collapsed
9. Date page portraits — all render without cropping
10. Expression grid classes compile (no CSS syntax errors)

## Verify

```bash
npx tsc --noEmit -p apps/web/tsconfig.json
# Start dev server and manually check all portrait contexts:
# pnpm --filter @dsim/web exec vite
```

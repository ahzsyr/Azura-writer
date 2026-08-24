# AZURA Writer — Architecture

**Identity:** a programmable Arabic handwriting rendering engine, with a studio around it.

This document defines the architectural invariants that govern all development. Cursor rules in `.cursor/rules/` encode the most critical rules for agent-assisted work.

---

## System diagram

```
                    ┌──────────────────────┐
                    │     React Studio     │
                    └──────────┬───────────┘
                               │
                               ▼
                    ┌──────────────────────┐
                    │   Zustand facade     │
                    │                      │
                    │  documentSlice       │
                    │  historySlice        │
                    │  sessionSlice        │
                    │  animationSlice      │
                    │  renderSlice         │
                    └──────┬───────┬───────┘
                           │       │
             ┌─────────────┘       └───────────────┐
             ▼                                     ▼
    ┌─────────────────┐                   ┌─────────────────┐
    │ WriterDocument  │                   │  EditorSession  │
    │      v4         │                   │                 │
    │                 │                   │  activeBlockId  │
    │  book.defaults  │                   │  projection     │
    │  pages[]        │                   │  zoom           │
    │  blocks[]       │                   │  selection      │
    └────────┬────────┘                   │  saveStatus     │
             │                            └─────────────────┘
      ┌──────┴──────┐
      ▼             ▼
ProjectRepository  .wrdoc
  (IndexedDB)   (interchange)
      │
AssetRepository
  (IndexedDB)
signatures / fonts / paper

             │
             ▼
         RenderBridge ← unchanged contract
             │
       TextEngine
           ↓
   GlyphClassification
           ↓
  WritingMotionEngine
           ↓
      EffectGraph
           ↓
      PaperEngine
           ↓
    DocumentScene
           ↓
  Static Export / Timeline
```

---

## Frozen pipeline

**Do not rewrite or redesign:**

- `TextEngine` (`src/lib/typography/TextEngine.ts`)
- `HarfBuzz` wrapper (`src/lib/typography/HarfBuzz.ts`)
- `GlyphClassification` (`src/lib/typography/GlyphClassification.ts`)
- `WritingMotionEngine` (`src/lib/motion/WritingMotionEngine.ts`)
- `EffectGraph` (`src/lib/effects/EffectGraph.ts`)
- `PaperEngine` (`src/lib/paper/Engine.ts`)
- `DocumentScene` / `SceneGraph` types (`src/types/SceneGraph.ts`)
- `RenderBridge` contract (`src/lib/worker/RenderBridge.ts`)
- `AnimationRenderer` (`src/lib/animation/AnimationRenderer.ts`)
- `SvgRenderer` (`src/lib/rendering/SvgRenderer.ts`)

Enhance at documented extension points; do not replace.

`documentForBlock` in `src/lib/rendering/RenderingEngine.ts` may stay as an **engine adapter** that builds a temporary document-shaped object from `WriterDocument` + a block for the frozen pipeline. It must read `WriterDocument` directly, not Zustand state.

---

## Two types: persisted truth vs session projection

### `WriterDocument` (persisted)

`WriterDocument` is the unit of storage and interchange. It contains only data that must survive a page reload.

```ts
// v4 shape (simplified)
type WriterDocument = {
  docName: string
  book: BookMeta            // includes book.defaults
  pages: DocumentPage[]
  blocks: WriterBlock[]     // AUTHORITATIVE for all rendering
  paperId: string
  paperOverrides: ...
  uploadedPaper: AssetRef | null
  customFonts: CustomFontRef[]  // id, family, assetId — no dataUrl
  pageSize: PageSizeName
  orientation: Orientation
  customPage?: { widthPt: number; heightPt: number }
  motionProfiles: NamedMotionProfile[]
  stylePresets: NamedStylePreset[]
  writingOrder?: WritingOrder
}
```

### `EditorSession` (never persisted)

`EditorSession` is the active UI projection. It is derived, never authoritative.

```ts
type EditorSession = {
  activePageId: string
  activeBlockId: string
  selectedBlockIds: string[]
  projection: EditorSessionProjection   // derived from active block
  zoom: number
  showGrid: boolean
  // ... other transient UI state
}

type EditorSessionProjection = {
  text?: string
  fontId?: string
  penId?: string
  effects?: DocEffectStep[]
  layout?: LayoutSettings
  writingMotion?: WritingMotionConfig
  blockTransform?: BlockTransform
  textDirection?: 'rtl' | 'ltr'
}
```

**Rule:** `EditorSession.projection` is never serialized. It is recomputed from the active block on load and on `activateBlock`.

---

## Cascade: create-time only

```text
book.defaults
      →  new block inherits fully specified clone + placement
      →  user edits that block instance
```

After creation, a block does **not** depend on `book.defaults` for rendering.

```text
book.defaults.fontId = "amiri"
block.style.fontId   = "noto-naskh"   ← authoritative

Later: book.defaults.fontId = "noto-kufi"
→ block.style.fontId still = "noto-naskh"   ← unchanged
```

**Operations that ARE explicit (require user intent):**

- "Set as book default" — writes `book.defaults` from the active block
- "Apply default to selected" — rewrites selected block(s) from `book.defaults`
- "Apply current style to all" — `applyStyleToSelection` with `target: 'all'`
- Template instantiation — creates new blocks from template defaults
- Migration — normalizes missing fields without changing rendering

**Operations that are NOT valid:**

- Changing `book.defaults` and expecting existing blocks to update
- An editor action that mutates an unselected block as a side effect
- `syncActiveBlock` writing top-level document fields into blocks (the old dual-write path)

---

## Storage: three tiers

| Tier | Contents | Implementation |
|------|----------|----------------|
| IndexedDB `projects` | `WriterDocument` JSON without binary blobs | `ProjectRepository` |
| IndexedDB `assets` | Binary blobs (signatures, textures, fonts) | `AssetRepository` |
| localStorage | UI prefs, theme, panel state, first-launch flag | `readLocal` / `writeLocal` |
| `.wrdoc` | Self-contained portable interchange (inlines assets as base64 on export) | `serializeWriterFile` |

**`AssetRef`**

Documents store only `{ assetId: string }` for any binary. The `AssetRepository` resolves a ref to a URL (data URL adapter in Phase A; blob URL in later phases).

```ts
type AssetRef = { assetId: string }
type CustomFontRef = { id: string; family: string; assetId: string }
```

**`.wrdoc` export** inlines asset bytes so the file is self-contained and portable. IndexedDB is the app store; `.wrdoc` is the interchange.

**Future:** `CloudRepository` can replace `IndexedDB` without editor changes because `ProjectRepository` / `AssetRepository` are the only persistence interface.

---

## History invariant

Undo/redo (`past[]`, `future[]`) records **`WriterDocument` snapshots only**.

The following must **never** push a history entry:

- `activateBlock`
- zoom change
- panel collapse / expand
- dialog open/close
- selection change (block, effect, page)
- save status update
- guide visibility toggle

The following **must** push a history entry:

- Any mutation of `blocks[]` content, style, motion, effects, or transform
- Any mutation of `pages[]` structure or paper
- Any mutation of `book.defaults` (explicit only)

---

## `SaveStatus`

```ts
type SaveStatus =
  | { status: 'idle' }
  | { status: 'dirty' }
  | { status: 'saving' }
  | { status: 'saved'; lastSuccessfulSaveAt: number }
  | { status: 'error'; message: string; lastSuccessfulSaveAt: number | null }
```

Autosave uses a debounce + serialized write queue. Stale overlapping writes must not land. Never silently fall back to memory.

### Save semantics

- **Autosave** — triggered automatically 1.2 s after any edit; writes to IndexedDB via `autosaveDocumentAsync`; clears `dirty` to `saved`. Independent of the disk file.
- **Save (⌘S)** — calls `runDiskSave('save')`; overwrites the retained `FileSystemFileHandle` when one exists, otherwise opens the file picker to establish one. Mirrors to IndexedDB afterward.
- **Save As (⌘⇧S)** — calls `runDiskSave('saveAs')`; always opens the picker; the chosen filename is adopted as `docName`; the new handle becomes active for future Saves. Mirrors to IndexedDB afterward.
- **`fileSession`** — store-level session state (`WrdocFileSession`). **Not** a field of `EditorSession` or `WriterDocument`. Cleared by `replaceDocument`; callers that hold an FSA handle must call `setFileSession` afterward.
- All disk saves go through `runDiskSave` in `src/lib/persistence/diskSave.ts` — no component may call `saveWrdocToDisk` + status updates directly.

---

## Renderer input contract

```text
RenderBridge.buildScene(doc: WriterDocument, params: RenderParams)
```

```ts
type RenderParams = {
  activePageId: string
  quality: 'draft' | 'high'
  animationTimeMs?: number
}
```

No renderer may read Zustand `EditorSession.projection` or any other session state. The render input is always `WriterDocument` + explicit `RenderParams`.

---

## Slice responsibilities

Zustand coordinates application state. Business and document logic live in `src/lib`, not in slices.

| Slice | Owns | Calls |
|-------|------|-------|
| `documentSlice` | `document: WriterDocument` | `src/lib/document/*` |
| `historySlice` | `past[]`, `future[]` | — |
| `sessionSlice` | `EditorSession`, `saveStatus` | — |
| `animationSlice` | `AnimationState` | — |
| `renderSlice` | SVG markup, ink layers, `isRendering` | `RenderBridge` |

A rule of thumb: if a function does not touch Zustand state, it belongs in `src/lib`, not in a slice.

---

## Architecture tests

These tests are architectural guards, not feature tests. They must be maintained as the codebase evolves.

1. **Document invariant** — existing block style unchanged when `book.defaults` mutates.
2. **Session invariant** — `activateBlock` updates `EditorSession`; `WriterDocument` snapshot unchanged; history length unchanged.
3. **Serialization invariant** — v4 JSON has no root projection fields (`text`, `fontId`, `penId`, `effects`, `writingMotion`, `blockTransform`).
4. **Render equivalence** — `render(v3Doc) === render(migrate(v3Doc → v4))` for seed, fonts, block styles.

---

## Extension points

Future phases plug in at these points without changing the frozen pipeline:

| Phase | Extension point | Status |
|-------|----------------|--------|
| B — Worker | `WorkerRenderBridge` implementing `RenderBridge` contract | Completed |
| C — Bidi | Unicode normalize + bidi analysis before `LayoutEngine` (`bidi.ts`) | Completed |
| C — Word wrap | `LayoutEngine.softWrap` replaced with word-boundary version (`wordWrap.ts`) | Completed |
| C — Ligature motion | `alignLigatureMotion` post-processes glyph motion (`arabicClusters.ts`) | Completed |
| C — Writing order | Logical→bidi→visual→writing→animation model (`writingOrder.ts`) | Completed |
| D — Quality tiers | `QualityTier` enum; `effectOverridesForQuality` + `QUALITY_DPI` in `qualityProfile.ts` | Completed |
| D — Stroke animation | `StrokeRevealLayer` composites on top of frozen `writingReveal` | Completed |
| D — Pressure model | `wordBoundaryPressureScale` in `pressureModel.ts`; hand profiles in `WriterDocument` | Completed |
| D — Directional bleed | `bleedDirectional` effect registered via `registerEffectNode` | Completed |
| E — FSA Save | `saveWrdocToDisk` / `runDiskSave` in `persistence/`; `fileSession` on store root (never `EditorSession`); Save overwrites retained handle, Save As always picks | Completed |
| E — Book PDF | `exportBookPdf` in `src/lib/export/bookPdf.ts`; production quality by default | Completed |
| E — GIF export | `GifExporter` + `VideoExportFormat 'gif'`; routed via `exportWritingAnimationVideo` | Completed |
| E — CSV shared pipeline | `src/lib/batch/{csvParse,pageFactory,importCsv,batchDocument}.ts`; deterministic seeds | Completed |
| F — Cloud | `CloudRepository` implementing `ProjectRepository` interface | Pending |

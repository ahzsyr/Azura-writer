# AZURA Writer — Roadmap

**Identity:** a programmable Arabic handwriting rendering engine, with a studio around it.

The goal is not "more ink effects." It is to build the best programmable Arabic handwriting rendering engine, then build the best editor around it. The existing rendering pipeline is technically sound and must be preserved and extended — not rewritten.

---

## Official sequence

```text
A → B → C → D → E → F
```

```text
Phase A — Foundation
   ↓
Phase B — Rendering Infrastructure
   ↓
Phase C — Arabic Layout
   ↓
Phase D — Realism
   ↓
Phase E — Export
   ↓
Phase F — Product
```

---

## Phase status

| Phase | Name | Status |
|-------|------|--------|
| 1 | UI modernization | Completed |
| 2 | Writing Motion (engine + UI) | Completed |
| 2.5 | Arabic Typography Enhancements | Completed |
| 3 | Effects 2.0 | Completed |
| 4A | Animation Preview | Completed |
| 4B | Video Export | Completed |
| 5 | Advanced Document Composition | Completed |
| 5A | Multi-text, styles, signature & date | Completed |
| 5.5 | Social Media Canvas | Completed |
| **A** | **Foundation (document/state/persistence)** | **Completed** |
| **B** | **Rendering Infrastructure** | **Completed** |
| **C** | **Arabic Layout** | **Completed** |
| **D** | **Realism** | **Completed** |
| **E** | **Export** | **In progress** |
| F | Product | Pending |

---

## Phase A — Foundation

**Status:** Completed
**Goal:** Stabilize document, persistence, and editor architecture without changing the rendering pipeline.

### Deliverables

1. Architecture spec (`ARCHITECTURE.md`) and Cursor rules
2. Repo + CI baseline (`.gitignore`, package rename, typecheck + lint + test + build)
3. `WriterDocument v4` — no root projection fields; block fields are persisted truth
4. `EditorSession` — active-block projection; never serialized
5. Thin Zustand slices (document / history / session / animation / render)
6. `ProjectRepository` + `AssetRepository` over IndexedDB; `AssetRef` in documents
7. Serialized autosave with explicit `SaveStatus`
8. Architecture tests (document invariant, session invariant, serialization invariant, render-equivalence migration)

### Invariants introduced in Phase A

- After block creation, a block does not depend on `book.defaults` for rendering.
- `EditorSession.projection` is never serialized into `.wrdoc`.
- Undo/redo records persisted document mutations only — never session, zoom, selection, or dialog state.
- No renderer reads Zustand session projection; render input is `WriterDocument` + explicit parameters.

See `ARCHITECTURE.md` for the full rules.

---

## Phase B — Rendering Infrastructure

**Status:** Completed
**Depends on:** Phase A

### Track B1 — RenderBridge worker

Move HarfBuzz shaping, EffectGraph, and WritingMotionEngine off the main thread.

- Formalize `RenderBridge` contract (already abstracted in `src/lib/worker/RenderBridge.ts`)
- Implement `WorkerRenderBridge` using a dedicated `render.worker.ts`
- UI calls `RenderBridge` — `MainThreadRenderBridge` and `WorkerRenderBridge` are interchangeable
- Add rendering benchmarks (render time per page, per block, per effect)

### Track B2 — Render caching

- Block-level cache keyed by `blockHash` (already sketched in `src/lib/rendering/blockHash.ts`)
- Cache invalidation on document mutation only; session changes never invalidate
- Per-page cache; cross-page cache for shared pen/paper

### Non-goals (Phase B)

- Rewriting the SVG renderer
- GPU/WebGL path (stub `supportsGPU: false` in `SVG_CAPABILITIES` — leave for later)

---

## Phase C — Arabic Layout

**Status:** Completed
**Depends on:** Phase B

### Track C1 — Word-aware wrapping

Replace glyph-advance soft-wrap in `LayoutEngine` with word-boundary-aware wrapping for Arabic and Latin. Wrapping must not break within connected Arabic letter groups.

### Track C2 — Bidi / mixed-script layout

Full bidirectional layout pipeline:

```text
Input
 ↓
Unicode normalization
 ↓
Bidi analysis (UAX #9)
 ↓
Script runs
 ↓
HarfBuzz shaping per run
 ↓
Glyph clusters
 ↓
Word / line layout
 ↓
Writing order
 ↓
Motion → Effects
```

Support: Arabic, Latin, digits, punctuation, mixed-direction text, bidi embedding, line breaks.

### Track C3 — Arabic cluster/mark improvements

- Ligature-aware motion (lam-alef and connected Naskh forms must not "float" as isolated glyphs)
- Writing-order model: logical → bidi/shaping → visual → writing → animation

### Non-goals (Phase C)

- Changing HarfBuzz shaping behavior
- Changing `GlyphClassification` Unicode ranges except to fix bugs

---

## Phase D — Realism

**Status:** Completed
**Depends on:** Phase C

### Track D1 — Stroke-path animation

Replace opacity/clip reveal with true stroke-path animation:

```text
glyph outline
 ↓
stroke sequence
 ↓
pen movement
 ↓
ink deposition
 ↓
paper interaction
```

Implemented as an **additional animation layer** on top of, not replacing, the current `writingReveal` system.

### Track D2 — Improved pressure + pen lift

- Pressure varies between words (pen lift)
- Paper fiber direction affecting bleed
- Per-writer "hand" profiles (saved motion + pressure + slant)

### Track D3 — Render quality profile

```text
Draft    — reduced grain, simplified effects, lower resolution
Standard — normal quality
High     — full effects, high resolution
Production — maximum quality for export
```

Wire `RenderContext.settings.quality` (already defined as `'draft' | 'high'`) to effect intensity.

---

## Phase E — Export

**Status:** In progress
**Depends on:** Phase D

### Deliverables

1. **E0 — FSA Save / Save As / Open** — File System Access API with in-place overwrite; retained `FileSystemFileHandle` in session; `downloadBlob` fallback.
2. **E1 — First-class `exportBookPdf`** — `src/lib/export/bookPdf.ts`; production quality by default; used by ExportDialog, MenuBar, batch export.
3. **E2 — Production GIF + video** — `GifExporter` using `gifenc`; `VideoExportFormat` extended with `'gif'`; final exports use `quality: 'production'`; production-DPI video resolution; deterministic seeds.
4. **E3 — Shared CSV pipeline** — `src/lib/batch/csvParse.ts` + `pageFactory.ts` + `importCsv.ts` + `batchDocument.ts`; both import and batch export use the same factory.
5. **E4 — CSV import UI** — preview + append pages to open document via `importCsvPages` (history push).
6. **E5 — CSV batch export UI** — build ephemeral batch doc → `exportBookPdf` + optional ZIP of PNGs; never mutates editor store.

---

## Phase F — Product

**Status:** Pending
**Depends on:** Phase E

- Smarter assistant (detect poetry vs letter vs social caption; suggest font/pen accordingly)
- PWA / offline (fonts + last book in service worker cache)
- Project management (duplicate, version, archive)
- Cloud sync (local-first, then optional sync; share link)
- Collaboration (future)
- Template marketplace

---

## Combined product example (target capability)

```text
Social Media
 → Instagram Story 1080×1920
 → Arabic handwriting with harakat
 → Separate diacritic color
 → Writing motion (fountain-pen)
 → Stroke-path write-on animation
 → Signature + date
 → Export MP4 1080×1920
```

---

## Non-goals (global)

- Rewriting HarfBuzz / OpenType / RenderBridge contracts
- Screen-recording the browser tab as a video export strategy
- Building a generic text editor (AZURA is a composition and rendering tool)
- Worker bridge migration as a prerequisite for rendering correctness

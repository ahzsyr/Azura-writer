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
| **E** | **Export** | **Completed** |
| **0.2** | **Composition & Editing** | **Completed** |
| **F** | **Product** | **Completed (F-01–F-14 + W-01)** |

v0.2.0 adds canvas-first composition: frame-width layout, 8-handle gizmo, direct text edit overlay, floating format bar, layers/pages UX, template slots/reset, font categories + license check, and production export (60 FPS, pixel ceiling, quality profiles)—without rewriting the frozen render pipeline.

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

**Status:** Completed — F-01–F-14 + W-01 workspace shell  
**Depends on:** Phase E

Ticket-ready backlog from studio feedback (interface, export, templates/signatures, Arabic typography, effects defaults). F-01 through F-14 are complete. **W-01** adds the slot-based multi-layout workspace.

### Priority order

```text
F-01 Effects off by default          ✓
F-02 Export visual parity            ✓
F-03 Video intro/outro pauses        ✓
F-04 Faster video export             ✓
F-05 Signature text vs image UX      ✓
F-06 Layout-first templates          ✓
F-07 Arabic text roles               ✓
F-08 Calligraphy fonts & import UX   ✓
F-09 Numeric property controls       ✓
F-10 Book/pages/layers setup UX      ✓
F-11 Calligraphy packs / Diwani / verse ✓
F-12 Header/footer + image-signature drop-zone ✓
F-13 Export speed / preview pause parity ✓
F-14 UI polish (ControlSlider, empty-state, align) ✓
W-01 WorkspaceShell slots + modes (P0–P2) ✓
```

### Workspace layout (W-01)

Slot-based shell with modes **Setup · Compose · Studio · Calligraphy · Present**. UI state lives in the editor session store (`workspaceLayout`, docks, suggestions)—never in `WriterDocument`. Frozen render pipeline untouched.

**Full-parity rule:** Studio is the capability baseline. Modes must not hide tools. They only change (1) section **order**, (2) **distribution** of Pages/Layers/Inspector/SectionPanel slots, (3) chrome **presentation** (full / compact / Present peeks), and (4) guided focus strips. Every mode exposes the full `NavSection` set via ordered `SectionNav` / `LeftNav` + `SectionPanel` (`src/lib/workspace/layoutConfig.ts`).

| Priority | Item | Status |
|----------|------|--------|
| P0 | `WorkspaceShell` slots | Done |
| P0 | Compose mode + Add menu | Done |
| P0 | Dedupe Pages/Layers per mode | Done |
| P0 | Numeric controls + reset | Done |
| P0 | Full-parity tools in every mode | Done |
| P1 | Calligraphy Basic/Advanced | Done |
| P1 | Contextual Inspector (page / block) | Done |
| P1 | Setup mode | Done |
| P1 | Responsive slot drawers | Done |
| P2 | Present mode + overlay | Done |
| P2 | Soft layout suggestions | Done |
| P2 | Shortcuts T/S/D/V/Space/F | Done |

### Feedback → ticket mapping

| Feedback area | Tickets |
|---------------|---------|
| Interface & Design | F-09, F-10, F-14, W-01 |
| Export Issues | F-02, F-03, F-04, F-13 |
| Templates & Signatures | F-05, F-06, F-12 |
| Arabic Typography | F-07, F-08, F-11 |
| Effects & Text | F-01 |

---

### F-01 — No effects on new elements (P0)

**Summary:** New text, signature, date, and writer blocks must start with an empty effects list so users opt into realism.

**Primary files:** `src/lib/document/blocks.ts`, `src/hooks/useEditorStore.ts` (`addBlock`, `addSignatureBlock`, `addDateBlock`, `addWriterBlock`), `src/lib/document/defaults.ts`, tests under `tests/blocks/`.

**Acceptance criteria:**

- [x] Adding text / signature / date / writer via UI yields `block.effects === []` (or equivalent empty list).
- [x] `addBlock` does **not** copy the active block’s effects; only explicit “Copy style” / duplicate may copy effects.
- [x] Changing pen after create does not auto-append pen preset effects unless the user runs an explicit “Apply pen effects” action (existing or new).
- [x] Templates and “Reset to book defaults” may still seed effects when those flows explicitly set them; blank/new-element create paths do not.
- [x] Unit tests cover create helpers + store add actions; existing docs with effects remain unchanged on load.

**Out of scope:** Redesigning the Effects panel UI beyond empty-state copy if needed for clarity.

---

### F-02 — Export visual parity with canvas (P0)

**Summary:** Static and video exports at Standard/Production must match the high-quality canvas preview for layout, effects intensity, paper, transforms, and signatures.

**Primary files:** `src/lib/rendering/qualityProfile.ts`, `src/lib/video/FrameRenderer.ts`, `src/components/ExportDialog/ExportDialog.tsx`, export/render bridge paths.

**Acceptance criteria:**

- [x] Exporting Standard or Production (static PNG/PDF and video) produces the same glyph layout, block transforms, and effect appearance as the live preview at quality `high` (no silent 25% effect scale for those profiles).
- [x] “Preview” / draft export profile remains allowed but is **labeled** as lower fidelity (effects/paper may differ).
- [x] Paper texture in video matches static/canvas for opaque backgrounds within documented pixel caps.
- [x] Image and text signatures export without extra rings/artifacts relative to canvas.
- [x] Multi-block docs use each block’s style/direction; export does not incorrectly fall back to root-only direction/seed when block fields differ.
- [x] Manual checklist documented in the ticket notes (one-page + multi-block + signature image + paper).

**Out of scope:** Full UI redesign of Export dialog; intro/outro pauses (F-03).

---

### F-03 — Video intro/outro pauses (P0)

**Summary:** Video exports include configurable pause before writing starts and after it finishes; defaults are 1s / 1s.

**Primary files:** `src/lib/animation/writingReveal.ts`, `src/lib/animation/AnimationRenderer.ts`, `src/lib/video/FrameRenderer.ts`, `src/components/ExportDialog/ExportDialog.tsx`, animation store types if persisted as export-only opts.

**Acceptance criteria:**

- [x] Export UI exposes **Pause before** and **Pause after** (seconds), default **1.0** and **1.0**.
- [x] Auto duration = before + natural writing duration + after.
- [x] Fixed duration accounts for pauses: writing cadence fits in the middle window; before shows full page with no reveal; after holds the completed frame.
- [x] Preview scrubber / animation preview uses the same pause semantics when those controls are shared (or export-only is documented in UI).
- [x] Unit tests: schedule with before=1000, after=1000 → first 1s all hidden (or progress 0), last 1s fully revealed.

**Out of scope:** Per-line artistic holds beyond existing line/word delays.

---

### F-04 — Faster video export (P1)

**Summary:** Reduce wall-clock time for typical HD exports without changing the frozen render pipeline contract.

**Primary files:** `src/lib/video/FrameRenderer.ts`, `src/lib/export/animation.ts`, MP4/WebM/GIF exporters, ExportDialog progress UI.

**Acceptance criteria:**

- [x] Scene/SVG preparation runs once per export (not per frame) for static geometry + reveal-only frames (already partially true—verify and close gaps).
- [x] “Fast preview” video path: lower default FPS or draft quality selectable; Production remains full quality.
- [x] Progress UI shows % and allows cancel; cancel stops further frame work within one frame boundary.
- [x] Benchmark note in PR: before/after time for a reference clip (e.g. 1080p, 5s writing, 30fps) on the same machine.
- [x] No rewrite of `SvgRenderer` / `RenderBridge` contract; optimizations stay at frame assembly / encode.

**Benchmark (F-04 / F-13):** WebM previously slept ~`1000/fps` ms per frame (wall-clock ≈ video length). F-13 switches to `captureStream(0)` + `requestFrame` when available and only yields to the UI between frames, so encode time tracks paint/encode cost rather than realtime duration. MP4 remains the offline prepare-once + FFmpeg path for production.

**Out of scope:** Native encoder apps; cloud encode.

---

### F-05 — Separate text vs image signature creation (P1)

**Summary:** Text signature and image signature are distinct create flows with clear inspector UX.

**Primary files:** `src/components/shell/Inspector.tsx`, SectionPanel / TopToolbar add actions, `src/lib/document/blocks.ts`, `src/components/shell/LayersPanel.tsx`.

**Acceptance criteria:**

- [x] UI offers **Add text signature** and **Add image signature** (chooser or two actions).
- [x] Text signature: typed name + font/style; no upload field required.
- [x] Image signature: upload-first empty block or immediate file picker; typed-name field hidden or secondary until image cleared.
- [x] Layers panel labels distinguish “Signature · text” vs “Signature · photo”.
- [x] Existing signature blocks (text, image, or both) still open and edit correctly.
- [x] F-01 applies: both create paths start with no effects.

**Out of scope:** Splitting into two persisted `block.type` values (keep `signature` type; mode is UX + fields).

---

### F-06 — Layout-first template library (P1)

**Summary:** Templates emphasize placement of text, signature, and date—not only school/exam/message scenarios.

**Primary files:** `src/lib/templates/presets/`, template registry/picker, `tests/templates/template.test.ts`.

**Acceptance criteria:**

- [x] Add at least **4 layout-first presets**, e.g.: centered quote; poem/stanza; letter close (body + date + signature); title + body zones. Keep existing presets or retag them.
- [x] Each new template documents zones via block frames/slots (margins, alignment)—placeholder Arabic is short and clearly replaceable.
- [x] Picker supports filter/tags: `layout`, `poetry`, `formal-close`, etc.
- [x] At least one template includes an **image-signature drop zone** (empty image signature slot) and one a **text signature**.
- [x] Applying a template produces valid `WriterDocument` v4; tests assert block counts/types/roles.

**Out of scope:** Full marketplace; user-authored template editor.

---

### F-07 — Arabic text roles: paragraph / quote / poem (P1)

**Summary:** First-class Arabic composition roles with typography defaults suited to calligraphy design—not body-text-only.

**Primary files:** document block style/role fields (extend in `src/lib/document/types.ts` / blocks), create flows, Inspector or floating format bar, templates in F-06.

**Acceptance criteria:**

- [x] User can create or assign role: **paragraph** | **quote** | **poem** on text blocks.
- [x] Each role applies distinct defaults (size, line height, alignment/measure hints, suggested font)—without mutating other blocks.
- [x] Poem role preserves intentional line breaks; quote uses display-oriented defaults; paragraph uses readable body defaults.
- [x] Roles persist in `.wrdoc` and round-trip in tests.
- [x] At least one template per role ships with F-06 or this ticket.

**Out of scope:** Full poetic meter tools; automatic verse detection.

---

### F-08 — Calligraphy fonts & local font import UX (P2)

**Summary:** Strengthen calligraphy font offering and make “use my fonts” obvious (local TTF/OTF import into HarfBuzz—no silent OS font enumeration).

**Primary files:** `src/components/FontSelector/FontSelector.tsx`, font manifest / license check, AssetRepository custom fonts.

**Acceptance criteria:**

- [x] Font picker surfaces a **Calligraphy / Handwriting** category with curated bundled fonts called out for display use.
- [x] **Import font** is a primary action; imported fonts shape via existing custom-font pipeline and appear in the list after import.
- [x] Insufficient-default messaging: empty or body-only state guides users to calligraphy category or import.
- [x] License script/check still passes for bundled fonts (`scripts/check-font-licenses.cjs`).
- [x] Docs/UI copy does not claim unrestricted “system font menu” unless a real OS bridge exists; product language is “import font file.”

**Out of scope:** Scraping all installed OS fonts without user file selection.

---

### F-09 — Canvas-first controls: numeric inputs over slider-only (P2)

**Summary:** Modernize value editing so designers can type exact values; reduce legacy slider-only feel.

**Primary files:** `src/components/shell/ControlSlider.tsx`, `src/components/shell/Inspector.tsx`, `src/components/shell/SectionPanel.tsx`, ExportDialog ranges.

**Acceptance criteria:**

- [x] Shared control pattern: **label + numeric field + optional scrub/slider** for font size, layout spacing/margins, transform (x/y/scale/rotation), motion amounts, and export timing.
- [x] Typing a valid number commits on blur/Enter; invalid input reverts.
- [x] Keyboard: arrow keys nudge by step; Shift multiplies step.
- [x] Existing slider gestures still work where retained.
- [x] No change to document model—UI-only.

**Out of scope:** Full Figma-like shell redesign (see F-10 for setup UX only).

---

### F-10 — Book / pages / layers setup UX (P2)

**Summary:** Make book, pages, layers, and elements easier to set up without hunting across sections.

**Primary files:** `src/components/Workspace.tsx`, `src/components/shell/RightDock.tsx`, empty states in Preview, PageThumbnails, LayersPanel.

**Acceptance criteria:**

- [x] Empty document shows a short setup path: page size/paper → add text / signature / date (with placement).
- [x] “Add element” remains reachable from canvas chrome (not only buried nav).
- [x] Pages and Layers remain visible in the right dock on desktop without opening unrelated Design/Realism sections.
- [x] New-user path can create a one-page composition with text + signature + date in under 5 actions (manual QA).

**Out of scope:** Mobile IA overhaul; renaming Phase 1 “UI modernization” as incomplete.

---


### F-11 — Calligraphy packs / Diwani / verse (P1)

**Summary:** First-class Arabic calligraphy style packs plus a `verse` text role. Packs set font/pen/motion/layout only — effects stay empty unless the user applies realism.

**Primary files:** `src/lib/styles/calligraphyPacks.ts`, `src/lib/document/types.ts` / `blocks.ts`, templates, SectionPanel / FloatingFormatBar.

**Acceptance criteria:**

- [x] Packs: Natural Hand, Formal, Brush, Ruqʿah, Diwani-style (OFL ornamental + import hint).
- [x] `applyCalligraphyPack` does not change `effects`.
- [x] `verse` role with distinct typography defaults; layout-verse template ships.
- [x] Unit tests cover pack effects invariant + role/template registry.

---

### F-12 — Header/footer + image-signature drop-zone (P1)

**Summary:** Layout templates for header/footer zones; empty image signatures show a canvas drop-zone and open a file picker on create.

**Primary files:** `src/lib/templates/presets/layout-header-footer.json`, `placement.ts`, VisualEditorOverlay, signature load helpers, TopToolbar / store create.

**Acceptance criteria:**

- [x] Header/footer layout preset with tagged slots.
- [x] Empty image signature shows dashed drop-zone; click/drop uploads.
- [x] Add image signature opens file picker after create.

---

### F-13 — Export speed / preview pause parity (P1)

**Summary:** Live preview uses the same intro/outro pauses as export; WebM/fast-preview paints without wall-clock sleep when possible.

**Primary files:** `Preview.tsx`, `writingReveal.ts`, `src/lib/export/animation.ts`, ExportDialog copy.

**Acceptance criteria:**

- [x] Preview scrubber applies 1s/1s (or configured) pauses via `applyIntroOutroPauses`.
- [x] WebM path no longer sleeps ~1/fps when frames can be captured faster.
- [x] Preview quality still caps FPS; benchmark note recorded for F-04/F-13.

---

### F-14 — UI polish: ControlSlider, empty-state, align (P2)

**Summary:** Finish F-09/F-10 leftovers — shared numeric controls everywhere, empty-state page-size CTA, overlay vertical align.

**Primary files:** FloatingFormatBar, ExportDialog, Preview empty state, VisualEditorOverlay.

**Acceptance criteria:**

- [x] FloatingFormatBar / Export leftover numbers use ControlSlider.
- [x] Empty canvas offers page size/paper CTA before add element.
- [x] Multi-select overlay toolbar includes vertical align (T/M/B).

---

### Deferred product ideas (not ticketed)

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

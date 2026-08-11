# Writer Roadmap

Authoritative product roadmap for AZURA Writer. The existing render core stays unchanged; new tracks plug in at documented extension points.

**Architecture rule:** Do not rebuild TextEngine, HarfBuzz, Effect Graph core, DocumentScene, or RenderBridge.

## Official sequence

```text
1 → 2 → 2.5 → 3 → 4A → 4B → 5 → 5.5
```

```text
Phase 1
   ↓
Phase 2 — Writing Motion
   ↓
Phase 2.5 — Arabic Typography
   ↓
Phase 3 — Effects 2.0
   ↓
Phase 4A — Animation Preview
   ↓
Phase 4B — Video Export
   ↓
Phase 5 — Advanced Features
   ↓
Phase 5.5 — Social Media Canvas
```

## Additive pipeline

Future architecture (additive — not a rewrite of the current path):

```text
TextEngine → GlyphClassification → WritingMotionEngine → EffectGraph → PaperEngine → DocumentScene

DocumentScene → StaticExport

DocumentScene → TimelineEngine → FrameRenderer → VideoEncoder
```

```mermaid
flowchart TD
  Text[TextEngine]
  Classify[GlyphClassification]
  Motion[WritingMotionEngine]
  Fx[EffectGraph]
  Paper[PaperEngine]
  Scene[DocumentScene]
  Static[StaticExport]
  Timeline[TimelineEngine]
  Frames[FrameRenderer]
  Encoder[VideoEncoder]
  Text --> Classify
  Classify --> Motion
  Motion --> Fx
  Fx --> Paper
  Paper --> Scene
  Scene --> Static
  Scene --> Timeline
  Timeline --> Frames
  Frames --> Encoder
```

Arabic mark classification sits after HarfBuzz shaping and before (or feeding) Writing Motion materials. Animation export reuses a finished `DocumentScene` — no per-frame HarfBuzz.

---

## Phase status (1–5)

| Phase | Name | Status |
|-------|------|--------|
| 1 | UI modernization (shell, canvas, styles/I/O) | Completed |
| 2 | Writing Motion (engine + UI) | Completed |
| 2.5 | Arabic Typography Enhancements | Completed |
| 3 | Effects 2.0 | Completed |
| 4A | Animation Preview | Completed |
| 4B | Video Export | Completed |
| 5 | Advanced Document Composition | Completed |
| 5A | Multi-text, styles, signature & date | Completed |
| 5.5 | Social Media Canvas | Completed |

Phase 5 remaining stretch: none (plugin effects registration shipped). Animated export is **Phase 4B**.

---

## Phase 1 — UI modernization

**Status:** Completed  
**Depends on:** —

Canvas-first shell (toolbar, section nav, inspector, status), canvas upgrades (zoom/fit/fullscreen, grid/snap, rulers), quick style chips, New/Open/Save `.wrdoc`, Export menu.

---

## Phase 2 — Writing Motion

**Status:** Completed  
**Depends on:** Phase 1

`WritingMotionConfig`, presets, `WritingMotionEngine`, pipeline insert between typography and effects, GlyphEngine randomness migrated to Motion, Motion panel UI + tests.

---

## Phase 2.5 — Arabic Typography Enhancements

**Status:** Completed  
**Depends on:** Phase 2

Separate color (and optional opacity) for Arabic diacritics (Harakat/Tashkeel) without changing HarfBuzz shaping.

### Extension points

- **Style model** (document/block style, e.g. `src/lib/document/index.ts`):

```ts
type ArabicMarksStyle = {
  enabled: boolean
  color: string
  opacity: number
  inheritEffects: boolean
}

// Example:
arabicMarks: {
  enabled: true,
  color: '#b23a48',
  opacity: 1,
  inheritEffects: true
}
```

- **Scene roles** (e.g. `src/types/SceneGraph.ts`):

```ts
type GlyphRole =
  | 'letter'
  | 'diacritic'
  | 'punctuation'
  | 'other'
```

- **Classification:** after HarfBuzz, using shaped glyph / Unicode cluster information — **not** raw string character index (HarfBuzz can reorder marks). Recognize common Arabic combining marks including Fatha, Damma, Kasra, Fathatan, Dammatan, Kasratan, Shadda, Sukun, Maddah, and Hamza-related marks where applicable.

- **Materials:**

```ts
inkBindings: {
  letter: 'primaryInk',
  diacritic: 'diacriticInk'
}
```

When `inheritEffects` is on, diacritics still receive pressure, feather, bleed, grain, dry ink, edge roughness, etc. — only the base color differs.

### UI

Style → Ink / Typography → **ARABIC MARKS**: toggle separate diacritic color, letter color, diacritic color, opacity, match ink effects.

### Tests

Reordered Harakat after shaping must keep correct roles and positioning.

### Non-goals

- Modifying HarfBuzz shaping
- Special-casing diacritic color inside `SvgRenderer` without semantic `GlyphRole` / bindings

### Pipeline slot

```text
Arabic Text → HarfBuzz → Glyph Geometry → GlyphClassification → Writing Motion → Effect Graph → Paper → Scene → SVG
```

---

## Phase 3 — Effects 2.0

**Status:** Completed  
**Sequence dependency:** Phase 2.5  
**Historical note:** Phase 3 was implemented before the later addition of Phase 2.5; its existing functionality does not require Phase 2.5 to remain usable.

Document-owned effect stack, card UI (enable/reorder/duplicate/remove), new ink effects. Motion owns letter geometry variation; effects own ink look only.

---

## Phase 4A — Animation Preview

**Status:** Completed (formerly “Phase 4”)  
**Depends on:** Phase 3

Preview-only progressive Write animation. No video export in this phase.

- Store: `animation: { playing, speed, pauseBetweenLines, naturalPauses, progress }` (`AnimationState` in `src/hooks/useEditorStore.ts`)
- **Write** control on canvas/toolbar; progress in status
- After SVG render, reveal glyphs by writing order; prefer opacity/clip keyed to scene glyph ids
- Avoid re-running HarfBuzz every frame
- Speed multiplier; optional line-break pauses; seeded natural pauses

**Primary UI:** `src/components/Preview/Preview.tsx`

### Non-goals (4A)

- Video / GIF / WebM / MP4 export (see Phase 4B)

---

## Phase 4B — Video Export

**Status:** Completed  
**Depends on:** Phase 4A

First-class deterministic animation export — **not** browser screen recording. Promotes the former Phase 5 stretch “Animated export” and builds on the existing stub at `src/lib/export/animation.ts`.

### Architecture

```text
Render scene once
  → store glyph/stroke geometry + writing order + timing
  → frame-specific visibility / transforms
  → capture frames
  → encode
```

```ts
interface AnimationRenderer {
  renderFrame(scene: DocumentScene, time: number): RenderedFrame
}
```

Shared by preview and export:

```text
Preview → AnimationRenderer → Frame sequence → VideoEncoder
```

### Data model (export / timeline)

```ts
type WritingAnimation = {
  enabled: boolean
  duration: number
  fps: number
  speed: number
  pauseBetweenLines: boolean
  naturalPauses: boolean
  revealMode: 'writing' | 'movement' | 'writing-and-movement'
}
```

Writing order: lines → glyphs, for natural progressive reveal.

### Formats roadmap

1. **WebM** — MediaRecorder (fast preview) ✅
2. **MP4 (H.264)** — FFmpeg.wasm frame encode ✅
3. **GIF** — subsequent format

### UI

Export → Static (SVG/PDF/PNG/JPG) vs Animated (Video). Video dialog: format (MP4 / WebM), resolution (including 1080×1920 / 1080×1080 / 1920×1080), FPS, duration, animation mode, background (paper / transparent), progress + cancel.

MP4 path: `DocumentScene → FrameRenderer → PNG sequence → FFmpeg.wasm → H.264`. Shared frame loop in `src/lib/video/FrameRenderer.ts`.

### Performance

Async export, progress UI, cancellation, non-blocking editor, controlled FPS, cached scene geometry, deterministic seeds, optional lower-resolution preview export.

### Non-goals

- Screen-recording the browser tab
- Blocking the editor during encode
- Re-running HarfBuzz per frame

---

## Phase 5 — Advanced Document Composition

**Status:** Completed  
**Sequence dependency:** Phase 4B  
**Status note:** Phase 5A shipped earlier; plugin effects registration completed this phase.

### Phase 5A — Completed

Multi-text boxes, per-block styles/motion/effects, multi-select, copy/paste style, signature & written date blocks, block-aware scene groups, Write order.

### Already shipped

Multi-page list, saved style presets, custom motion profiles.

### Plugin effects — Completed

- Plugins register via [`src/lib/plugins/registry.ts`](src/lib/plugins/registry.ts) into `EFFECT_REGISTRY` + `EFFECT_META`
- Builtin bootstrap (`inkFade`) loaded from Workspace
- Animated export → **Phase 4B** (not a Phase 5 stretch)

---

## Phase 5.5 — Social Media Canvas

**Status:** Completed  
**Depends on:** Phase 5

Page presets beyond physical paper (today: A4 + Letter via `PAGE_SIZES` in `src/lib/units/index.ts`). Canvas zoom/fit keeps display responsibility.

### Extension points

```ts
type PagePreset = {
  id: string
  name: string
  category: 'paper' | 'social' | 'custom'
  width: number
  height: number
  unit: 'px' | 'mm' | 'pt'
}
```

### Social Media presets

| Platform | Format | Size |
|----------|--------|------|
| Instagram | Square | 1080 × 1080 |
| Instagram | Portrait | 1080 × 1350 |
| Instagram | Story / Reel | 1080 × 1920 |
| TikTok | Vertical | 1080 × 1920 |
| YouTube | Landscape | 1920 × 1080 |
| YouTube | Shorts | 1080 × 1920 |
| Facebook | Post | 1080 × 1080 |
| Facebook | Portrait | 1080 × 1350 |
| Facebook | Story | 1080 × 1920 |
| X / Twitter | Post | 1600 × 900 |
| X / Twitter | Square | 1080 × 1080 |

Physical paper category: A4, A5, Letter, Legal, Custom.

### UI

PAGE → Preset category (Physical Paper / Social Media / Custom) → Format → dimensions; Custom Size. Safe area guides: show safe area, center guide, thirds (especially vertical social / Reels / Stories).

### Pairing

Social dimensions feed Phase 4B export resolutions for handwritten social content.

---

## Combined product example

A later implementation pass can compose:

Social Media → Instagram Story 1080×1920 → Arabic handwriting → diacritic color → writing motion → fountain-pen effects → Write animation → signature + date → export WebM 1080×1920

Result: an animated Arabic handwritten social story, not only a static image.

---

## Non-goals (global)

- Rewriting HarfBuzz / OpenType / RenderBridge contracts
- Worker bridge migration as a prerequisite for these tracks
- Solving video by recording the browser screen
- Changing the core pipeline instead of using the additive extension points above

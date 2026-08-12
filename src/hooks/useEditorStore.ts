'use client'

import { create } from 'zustand'
import {
  activateBlock,
  applyStyleToBlocks,
  blocksOnPage,
  cloneBlock,
  cloneEffects,
  cloneMotion,
  cloneStyle,
  copyBlocksToPage,
  createDateBlock,
  createDefaultDocument,
  createDefaultTextBlock,
  createId,
  createSignatureBlock,
  createWriterBlock,
  defaultWriterName,
  duplicatePage,
  formatWriterLabel,
  isPageLocked,
  movePage,
  renamePage as renamePageInDoc,
  reorderBlocksDocumentOrder as reorderBlocksDocumentOrderInDoc,
  reorderBlocksOnPage as reorderBlocksOnPageInDoc,
  setPageLocked as setPageLockedInDoc,
  setPageVisible as setPageVisibleInDoc,
  styleFromDocument,
  syncActiveBlock,
  touchBookModified,
  updateBlocksByIds,
  updateBookMeta,
  type PageGuidesOverrides,
  type BlockTransform,
  type CopiedBlockStyle,
  type DateFormat,
  type SignaturePresetId,
  type WritingMotionConfig,
  type WritingMotionPreset,
  type WriterBlock,
  type WriterDocument,
} from '@/lib/document'
import type { InkEditorLayer } from '@/lib/rendering/RenderContext'
import { color, opacity, pt, getPagePreset, type PageSizeName } from '@/lib/units'
import {
  resolveGuidePrefs,
  defaultGuidePrefs,
  type GuideLine,
  type GuidePrefs,
  type SafeAreaConfig,
} from '@/lib/guides'
import type { Orientation } from '@/lib/document'
import { getPenPreset } from '@/lib/pens/registry'
import { effectsFromPen, nextEffectId, type DocEffectStep } from '@/lib/effects/docEffects'
import { applyMotionPreset } from '@/lib/motion/presets'
import { applyStylePreset, type StylePresetId } from '@/lib/styles/presets'
import { createDocumentFromTemplate, extractTemplateFromDocument } from '@/lib/document/template'
import type { TemplateCategory } from '@/lib/document/template'
import { getTemplate } from '@/lib/templates/registry'
import { getUserTemplate, saveUserTemplate } from '@/lib/templates/userTemplates'

type HistoryEntry = WriterDocument

export type NavSection =
  | 'book'
  | 'pages'
  | 'text'
  | 'elements'
  | 'font'
  | 'pen'
  | 'motion'
  | 'effects'
  | 'paper'
  | 'layout'
  | 'view'
  | 'export'
  | 'print'
  | 'project'
  | 'templates'

export type SelectionTarget = 'block' | 'paper' | 'effect'
export type ApplyTarget = 'selected' | 'all'
export type EffectsApplyMode = 'replace' | 'merge'

export type AnimationState = {
  playing: boolean
  speed: number
  pauseBetweenLines: boolean
  naturalPauses: boolean
  progress: number
  /**
   * Harakat reveal order.
   * - afterLetters (default): write all base glyphs, then all diacritics
   * - withCharacter: each diacritic follows its base letter
   */
  diacriticMode: 'afterLetters' | 'withCharacter'
  /** Fraction of baseDelayMs used for diacritic (harakat) glyphs. 0–1. Default 0.3. */
  diacriticDelay: number
  /** Extra pause after each completed letter unit (base + diacritics). 0 = off. Default 0. */
  letterDelay: number
  /** Multiplier for inter-word pauses. Default 1. */
  wordPause: number
  /** Multiplier for inter-line pauses. Default 1. */
  linePause: number
  /** Writing acceleration: 0 = constant, 1 = strong speedup. Default 0. */
  acceleration: number
  /** Natural speed variation (micro-rhythm). 0 = none, 1 = strong. Default 0.15. */
  naturalVariation: number
}

export type SaveStatus = 'saved' | 'saving' | 'unsaved'

type EditorState = {
  document: WriterDocument
  past: HistoryEntry[]
  future: HistoryEntry[]
  svgMarkup: string
  /** Paper-only SVG for layered editor preview. */
  paperMarkup: string
  /** Filter defs shared by per-block ink layer SVGs. */
  svgDefsMarkup: string
  /** Per-block ink layers (no group transform — HTML parent applies CSS). */
  inkLayers: InkEditorLayer[]
  isRendering: boolean
  error: string | null
  selectedBlock: boolean
  selectedBlockIds: string[]
  /** Block currently in content-edit mode (double-click). */
  editingBlockId: string | null
  selectionTarget: SelectionTarget
  selectedEffectId: string | null
  inkBounds: { x: number; y: number; width: number; height: number }
  blockBoundsMap: Record<string, { x: number; y: number; width: number; height: number }>
  activeSection: NavSection
  zoom: number
  showGrid: boolean
  showRulers: boolean
  showSafeArea: boolean
  showCenterGuides: boolean
  showThirds: boolean
  snapToGrid: boolean
  /** Extended guide prefs (resolved from book + page + session). */
  guidePrefs: GuidePrefs
  /** Transient snap-feedback lines during drag (not in history). */
  activeSnapLines: GuideLine[]
  canvasFullscreen: boolean
  animation: AnimationState
  lastRenderMs: number
  glyphCount: number
  syncSelectedStyle: boolean
  copiedStyle: CopiedBlockStyle | null
  /** Clipboard for block copy/paste (Ctrl+C / Ctrl+V). */
  copiedBlocks: WriterBlock[] | null
  canvasFocused: boolean
  saveStatus: SaveStatus
  lastSavedAt: number | null
  /** Pre-gesture document snapshot for one-undo-per-drag transforms */
  transformBaseline: WriterDocument | null
  showShortcutsHelp: boolean
  showTemplatePicker: boolean

  setText: (text: string) => void
  setTextDirection: (dir: 'rtl' | 'ltr') => void
  setFontId: (fontId: string) => void
  setPenId: (penId: string) => void
  setPaperId: (paperId: string) => void
  setLayout: (partial: Partial<WriterDocument['layout']>) => void
  beginBlockTransform: () => void
  setBlockTransform: (partial: Partial<BlockTransform>) => void
  /** Apply delta to all unlocked selected blocks (and sync active mirrors). */
  applyTransformDeltaToSelection: (delta: {
    dx?: number
    dy?: number
    dScale?: number
    dRotation?: number
    absolute?: Partial<BlockTransform>
  }) => void
  commitBlockTransform: () => void
  cancelBlockTransform: () => void
  setPenOverride: (key: string, value: number) => void
  setPaperOverrides: (partial: WriterDocument['paperOverrides']) => void
  setUploadedPaperUrl: (url: string | null) => void
  setPage: (pageSize: PageSizeName, orientation: Orientation) => void
  setCustomPage: (size: { widthPt: number; heightPt: number }) => void
  addCustomFont: (id: string, name: string, dataUrl: string) => void
  applyPartial: (partial: Partial<WriterDocument>) => void
  setSelectedBlock: (v: boolean) => void
  setSelectionTarget: (t: SelectionTarget) => void
  setSelectedEffectId: (id: string | null) => void
  setInkBounds: (b: { x: number; y: number; width: number; height: number }) => void
  setBlockBoundsMap: (
    m: Record<string, { x: number; y: number; width: number; height: number }>,
  ) => void
  setActiveSection: (s: NavSection) => void
  setZoom: (z: number) => void
  setShowGrid: (v: boolean) => void
  setShowRulers: (v: boolean) => void
  setShowSafeArea: (v: boolean) => void
  setShowCenterGuides: (v: boolean) => void
  setShowThirds: (v: boolean) => void
  setShowMargins: (v: boolean) => void
  setSnapEnabled: (v: boolean) => void
  setSnapToGrid: (v: boolean) => void
  setGridStepPt: (v: number) => void
  setSnapThresholdPt: (v: number) => void
  setSafeAreaConfig: (config: SafeAreaConfig) => void
  setActiveSnapLines: (lines: GuideLine[]) => void
  setCanvasFullscreen: (v: boolean) => void
  setAnimation: (partial: Partial<AnimationState>) => void
  setDiagnosticsView: (glyphCount: number, lastRenderMs: number) => void
  setWritingMotion: (partial: Partial<WritingMotionConfig>) => void
  setWritingMotionPreset: (preset: WritingMotionPreset) => void
  randomizeMotionSeed: () => void
  setEffects: (effects: DocEffectStep[]) => void
  updateEffect: (id: string, partial: Partial<DocEffectStep>) => void
  addEffect: (type: string, amount?: number) => void
  removeEffect: (id: string) => void
  duplicateEffect: (id: string) => void
  reorderEffects: (from: number, to: number) => void
  applyStyle: (id: Exclude<StylePresetId, 'custom'>) => void
  setDocName: (name: string) => void
  setBookAuthor: (author: string) => void
  newDocument: () => void
  newDocumentFromTemplate: (templateId: string) => void
  saveCurrentAsTemplate: (name: string, description: string, category: import('@/lib/document/template').TemplateCategory) => void
  setShowTemplatePicker: (show: boolean) => void
  addPage: () => void
  removePage: (pageId: string) => void
  duplicateActivePage: () => void
  movePageUp: (pageId: string) => void
  movePageDown: (pageId: string) => void
  renamePage: (pageId: string, name: string) => void
  setPageLocked: (pageId: string, locked: boolean) => void
  setPageVisible: (pageId: string, visible: boolean) => void
  copySelectedBlocksToPage: (targetPageId: string) => void
  setActivePage: (pageId: string) => void
  addBlock: () => void
  addSignatureBlock: (text?: string, preset?: SignaturePresetId) => void
  addDateBlock: (opts?: {
    date?: string
    format?: DateFormat
    dateSource?: 'fixed' | 'today'
  }) => void
  addWriterBlock: (writerName?: string) => void
  removeBlock: (blockId: string) => void
  setActiveBlock: (blockId: string) => void
  selectBlock: (blockId: string, opts?: { additive?: boolean; toggle?: boolean }) => void
  selectAllBlocks: () => void
  clearSelection: () => void
  setEditingBlockId: (id: string | null) => void
  enterContentEdit: (blockId: string) => void
  exitContentEdit: () => void
  duplicateSelected: () => void
  copySelected: () => void
  pasteBlocks: () => void
  deleteSelected: () => void
  groupSelected: () => void
  ungroupSelected: () => void
  setSyncSelectedStyle: (v: boolean) => void
  copyStyle: () => void
  pasteStyle: () => void
  applyStyleToSelection: (target?: ApplyTarget) => void
  applyMotionToSelection: (target?: ApplyTarget, keepUniqueSeeds?: boolean) => void
  applyEffectsToSelection: (mode?: EffectsApplyMode, target?: ApplyTarget) => void
  applyLayoutToSelection: (target?: ApplyTarget) => void
  applyEverythingToSelection: (target?: ApplyTarget) => void
  alignSelected: (
    mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom',
  ) => void
  distributeSelected: (axis: 'horizontal' | 'vertical') => void
  bringForward: () => void
  bringToFront: () => void
  sendBackward: () => void
  sendToBack: () => void
  nudgeSelected: (dx: number, dy: number) => void
  setBlockLocked: (blockId: string, locked: boolean) => void
  setBlockVisible: (blockId: string, visible: boolean) => void
  setBlockWriter: (blockId: string, writer: string) => void
  updateDateBlock: (
    blockId: string,
    partial: Partial<{ date: string; format: DateFormat; dateSource: 'fixed' | 'today' }>,
  ) => void
  updateSignatureBlock: (
    blockId: string,
    partial: Partial<{
      text: string
      imageUrl: string | null
      imageMime: import('@/lib/document').SignatureImageMime | null
      imageNaturalWidth: number | null
      imageNaturalHeight: number | null
      imageWidthPt: number | null
    }>,
  ) => void
  setCanvasFocused: (v: boolean) => void
  saveMotionProfile: (name: string) => void
  loadMotionProfile: (id: string) => void
  saveCustomStyle: (name: string) => void
  loadCustomStyle: (id: string) => void
  undo: () => void
  redo: () => void
  setSvgMarkup: (markup: string) => void
  setEditorLayers: (layers: {
    paperMarkup: string
    svgDefsMarkup: string
    inkLayers: InkEditorLayer[]
  }) => void
  setRendering: (v: boolean) => void
  setError: (e: string | null) => void
  replaceDocument: (doc: WriterDocument) => void
  markUnsaved: () => void
  setSaveStatus: (status: SaveStatus, lastSavedAt?: number | null) => void
  setShowShortcutsHelp: (v: boolean) => void
  reorderBlocksOnPage: (orderedIds: string[]) => void
  /** Reorder text boxes in document/write order (index 0 = writes first). */
  reorderTextBoxes: (orderedIds: string[]) => void
}

function pushHistory(state: EditorState, next: WriterDocument): Partial<EditorState> {
  return {
    document: {
      ...next,
      book: touchBookModified(next.book),
    },
    past: [...state.past.slice(-49), state.document],
    future: [],
    saveStatus: 'unsaved' as const,
  }
}

function markCustomStyle(doc: WriterDocument): WriterDocument {
  return { ...doc, stylePresetId: 'custom' }
}

function snap(v: number, enabled: boolean): number {
  if (!enabled) return v
  return Math.round(v)
}

/** Write a guide pref change through to the active page's guidesOverrides (returns partial state, no history push). */
function writeGuideOverride(
  s: EditorState,
  patch: PageGuidesOverrides,
): Partial<EditorState> {
  const pageId = s.document.activePageId
  if (!pageId) return {}
  const pages = s.document.pages.map((p) =>
    p.id === pageId
      ? { ...p, guidesOverrides: { ...p.guidesOverrides, ...patch } }
      : p,
  )
  return { document: { ...s.document, pages } }
}

function targetIds(s: EditorState, target: ApplyTarget = 'selected'): string[] {
  if (target === 'all') {
    return blocksOnPage(s.document).map((b) => b.id)
  }
  return s.selectedBlockIds.length
    ? s.selectedBlockIds
    : s.document.activeBlockId
      ? [s.document.activeBlockId]
      : []
}

function commitStyleDoc(s: EditorState, next: WriterDocument): WriterDocument {
  let doc = syncActiveBlock(markCustomStyle(next))
  if (s.syncSelectedStyle) {
    const ids = targetIds(s, 'selected')
    const active = doc.blocks.find((b) => b.id === doc.activeBlockId)
    if (active && ids.length > 1) {
      doc = applyStyleToBlocks(
        doc,
        ids,
        active.style,
        active.writingMotion,
        active.effects,
      )
    }
  }
  return doc
}

const initialDoc = createDefaultDocument()

export const useEditorStore = create<EditorState>((set, get) => ({
  document: initialDoc,
  past: [],
  future: [],
  svgMarkup: '',
  paperMarkup: '',
  svgDefsMarkup: '',
  inkLayers: [],
  isRendering: false,
  error: null,
  selectedBlock: true,
  selectedBlockIds: [initialDoc.activeBlockId],
  editingBlockId: null,
  selectionTarget: 'block',
  selectedEffectId: null,
  inkBounds: { x: 48, y: 48, width: 400, height: 120 },
  blockBoundsMap: {},
  activeSection: 'text',
  zoom: 0.85,
  showGrid: false,
  showRulers: true,
  showSafeArea: true,
  showCenterGuides: true,
  showThirds: true,
  snapToGrid: false,
  guidePrefs: defaultGuidePrefs(),
  activeSnapLines: [],
  canvasFullscreen: false,
  animation: {
    playing: false,
    speed: 1,
    pauseBetweenLines: true,
    naturalPauses: true,
    progress: 1,
    diacriticMode: 'afterLetters',
    diacriticDelay: 0.3,
    letterDelay: 0.5,
    wordPause: 1.2,
    linePause: 1.5,
    acceleration: 0,
    naturalVariation: 0.3,
  },
  lastRenderMs: 0,
  glyphCount: 0,
  syncSelectedStyle: false,
  copiedStyle: null,
  copiedBlocks: null,
  canvasFocused: false,
  saveStatus: 'saved',
  lastSavedAt: null,
  transformBaseline: null,
  showShortcutsHelp: false,
  showTemplatePicker: false,

  setText: (text) =>
    set((s) => {
      const next = markCustomStyle({ ...s.document, text })
      return pushHistory(s, syncActiveBlock(next))
    }),
  setTextDirection: (textDirection) =>
    set((s) => pushHistory(s, commitStyleDoc(s, { ...s.document, textDirection }))),
  setFontId: (fontId) =>
    set((s) => pushHistory(s, commitStyleDoc(s, { ...s.document, fontId }))),
  setPenId: (penId) =>
    set((s) => {
      const pen = getPenPreset(penId)
      return pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          penId,
          penParamOverrides: {},
          effects: effectsFromPen(pen),
          layout: {
            ...s.document.layout,
            inkColor: color(pen.material.color as string),
          },
        }),
      )
    }),
  setPaperId: (paperId) =>
    set((s) => pushHistory(s, markCustomStyle({ ...s.document, paperId }))),
  setLayout: (partial) =>
    set((s) =>
      pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          layout: { ...s.document.layout, ...partial },
        }),
      ),
    ),
  setBlockTransform: (partial) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const snapOn = s.snapToGrid
      const next = {
        ...s.document.blockTransform,
        ...partial,
        xPt:
          partial.xPt != null
            ? snap(partial.xPt, snapOn)
            : s.document.blockTransform.xPt,
        yPt:
          partial.yPt != null
            ? snap(partial.yPt, snapOn)
            : s.document.blockTransform.yPt,
        scale: Math.max(0.5, Math.min(2, partial.scale ?? s.document.blockTransform.scale)),
        rotationDeg: Math.max(
          -45,
          Math.min(45, partial.rotationDeg ?? s.document.blockTransform.rotationDeg),
        ),
      }
      return {
        document: syncActiveBlock({ ...s.document, blockTransform: next }),
        selectionTarget: 'block' as const,
        selectedBlock: true,
      }
    }),
  beginBlockTransform: () =>
    set((s) => {
      if (s.transformBaseline) return s
      return {
        transformBaseline: structuredClone(s.document) as WriterDocument,
      }
    }),
  applyTransformDeltaToSelection: (delta) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const ids = targetIds(s)
      const snapOn = s.snapToGrid
      const originDoc = s.transformBaseline ?? s.document
      let next = updateBlocksByIds(s.document, ids, (b) => {
        if (b.locked) return b
        const orig =
          originDoc.blocks.find((x) => x.id === b.id)?.blockTransform ??
          b.blockTransform
        if (delta.absolute) {
          return {
            ...b,
            blockTransform: {
              ...orig,
              ...delta.absolute,
              xPt:
                delta.absolute.xPt != null
                  ? snap(delta.absolute.xPt, snapOn)
                  : orig.xPt,
              yPt:
                delta.absolute.yPt != null
                  ? snap(delta.absolute.yPt, snapOn)
                  : orig.yPt,
              scale: Math.max(
                0.5,
                Math.min(2, delta.absolute.scale ?? orig.scale),
              ),
              rotationDeg: Math.max(
                -45,
                Math.min(45, delta.absolute.rotationDeg ?? orig.rotationDeg),
              ),
            },
          }
        }
        const xPt = snap(orig.xPt + (delta.dx ?? 0), snapOn)
        const yPt = snap(orig.yPt + (delta.dy ?? 0), snapOn)
        const scale = Math.max(0.5, Math.min(2, orig.scale + (delta.dScale ?? 0)))
        const rotationDeg = Math.max(
          -45,
          Math.min(45, orig.rotationDeg + (delta.dRotation ?? 0)),
        )
        return {
          ...b,
          blockTransform: { ...orig, xPt, yPt, scale, rotationDeg },
        }
      })
      const active = next.blocks.find((b) => b.id === next.activeBlockId)
      if (active) {
        next = {
          ...next,
          blockTransform: { ...active.blockTransform },
        }
      }
      return {
        document: next,
        selectionTarget: 'block' as const,
        selectedBlock: true,
      }
    }),
  commitBlockTransform: () =>
    set((s) => {
      if (!s.transformBaseline) return s
      return {
        past: [...s.past.slice(-49), s.transformBaseline],
        future: [],
        transformBaseline: null,
        saveStatus: 'unsaved' as const,
        document: {
          ...s.document,
          book: touchBookModified(s.document.book),
        },
      }
    }),
  cancelBlockTransform: () =>
    set((s) => {
      if (!s.transformBaseline) return s
      return {
        document: s.transformBaseline,
        transformBaseline: null,
      }
    }),
  setShowShortcutsHelp: (showShortcutsHelp) => set({ showShortcutsHelp }),
  reorderBlocksOnPage: (orderedIds) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const next = reorderBlocksOnPageInDoc(
        s.document,
        s.document.activePageId,
        orderedIds,
      )
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  reorderTextBoxes: (orderedIds) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const next = reorderBlocksDocumentOrderInDoc(
        s.document,
        s.document.activePageId,
        orderedIds,
      )
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  setPenOverride: (key, value) =>
    set((s) => {
      const effects = s.document.effects.map((e) =>
        e.type === key ? { ...e, amount: value } : e,
      )
      return pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          penParamOverrides: { ...s.document.penParamOverrides, [key]: value },
          effects,
        }),
      )
    }),
  setPaperOverrides: (partial) =>
    set((s) =>
      pushHistory(s, {
        ...s.document,
        paperOverrides: { ...s.document.paperOverrides, ...partial },
      }),
    ),
  setUploadedPaperUrl: (url) =>
    set((s) => pushHistory(s, { ...s.document, uploadedPaperUrl: url })),
  setPage: (pageSize, orientation) =>
    set((s) => {
      const preset = getPagePreset(pageSize)
      const nextOrientation = preset?.lockOrientation ? 'portrait' : orientation
      return pushHistory(s, {
        ...s.document,
        pageSize,
        orientation: nextOrientation,
      })
    }),
  setCustomPage: (size) =>
    set((s) =>
      pushHistory(s, {
        ...s.document,
        pageSize: 'Custom',
        orientation: 'portrait',
        customPage: { widthPt: size.widthPt, heightPt: size.heightPt },
      }),
    ),
  addCustomFont: (id, name, dataUrl) =>
    set((s) =>
      pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          customFonts: [...s.document.customFonts, { id, name, dataUrl }],
          fontId: id,
        }),
      ),
    ),
  applyPartial: (partial) =>
    set((s) =>
      pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          ...partial,
          layout: partial.layout
            ? { ...s.document.layout, ...partial.layout }
            : s.document.layout,
          blockTransform: partial.blockTransform
            ? { ...s.document.blockTransform, ...partial.blockTransform }
            : s.document.blockTransform,
          writingMotion: partial.writingMotion
            ? { ...s.document.writingMotion, ...partial.writingMotion }
            : s.document.writingMotion,
        }),
      ),
    ),
  setSelectedBlock: (selectedBlock) =>
    set((s) => ({
      selectedBlock,
      selectionTarget: selectedBlock ? 'block' : 'paper',
      selectedBlockIds: selectedBlock
        ? s.selectedBlockIds.length
          ? s.selectedBlockIds
          : [s.document.activeBlockId]
        : [],
    })),
  setSelectionTarget: (selectionTarget) => set({ selectionTarget }),
  setSelectedEffectId: (selectedEffectId) =>
    set({
      selectedEffectId,
      selectionTarget: selectedEffectId ? 'effect' : get().selectionTarget,
      activeSection: selectedEffectId ? 'effects' : get().activeSection,
    }),
  setInkBounds: (inkBounds) => set({ inkBounds }),
  setBlockBoundsMap: (blockBoundsMap) => set({ blockBoundsMap }),
  setActiveSection: (activeSection) => set({ activeSection }),
  setZoom: (zoom) => set({ zoom: Math.max(0.35, Math.min(1.6, zoom)) }),
  setShowGrid: (showGrid) =>
    set((s) => ({ showGrid, guidePrefs: { ...s.guidePrefs, showGrid }, ...writeGuideOverride(s, { showGrid }) })),
  setShowRulers: (showRulers) =>
    set((s) => ({ showRulers, guidePrefs: { ...s.guidePrefs, showRulers }, ...writeGuideOverride(s, { showRulers }) })),
  setShowSafeArea: (showSafeArea) =>
    set((s) => ({ showSafeArea, guidePrefs: { ...s.guidePrefs, showSafeArea }, ...writeGuideOverride(s, { showSafeArea }) })),
  setShowCenterGuides: (showCenterGuides) =>
    set((s) => ({ showCenterGuides, guidePrefs: { ...s.guidePrefs, showCenterGuides }, ...writeGuideOverride(s, { showCenterGuides }) })),
  setShowThirds: (showThirds) =>
    set((s) => ({ showThirds, guidePrefs: { ...s.guidePrefs, showThirds }, ...writeGuideOverride(s, { showThirds }) })),
  setShowMargins: (showMargins) =>
    set((s) => ({ guidePrefs: { ...s.guidePrefs, showMargins }, ...writeGuideOverride(s, { showMargins }) })),
  setSnapEnabled: (snapEnabled) =>
    set((s) => ({ guidePrefs: { ...s.guidePrefs, snapEnabled }, ...writeGuideOverride(s, { snapEnabled }) })),
  setSnapToGrid: (snapToGrid) =>
    set((s) => ({ snapToGrid, guidePrefs: { ...s.guidePrefs, snapToGrid }, ...writeGuideOverride(s, { snapToGrid }) })),
  setGridStepPt: (gridStepPt) =>
    set((s) => ({ guidePrefs: { ...s.guidePrefs, gridStepPt }, ...writeGuideOverride(s, { gridStepPt }) })),
  setSnapThresholdPt: (snapThresholdPt) =>
    set((s) => ({ guidePrefs: { ...s.guidePrefs, snapThresholdPt }, ...writeGuideOverride(s, { snapThresholdPt }) })),
  setSafeAreaConfig: (safeArea) =>
    set((s) => ({ guidePrefs: { ...s.guidePrefs, safeArea }, ...writeGuideOverride(s, { safeArea }) })),
  setActiveSnapLines: (activeSnapLines) => set({ activeSnapLines }),
  setCanvasFullscreen: (canvasFullscreen) => set({ canvasFullscreen }),
  setAnimation: (partial) =>
    set((s) => ({ animation: { ...s.animation, ...partial } })),
  setDiagnosticsView: (glyphCount, lastRenderMs) => set({ glyphCount, lastRenderMs }),
  setWritingMotion: (partial) =>
    set((s) => {
      const writingMotion = {
        ...s.document.writingMotion,
        ...partial,
        preset: (partial.preset ?? 'custom') as WritingMotionPreset,
      }
      if (
        partial.preset == null &&
        (partial.amount != null ||
          partial.baselineDrift != null ||
          partial.rotationVariation != null ||
          partial.scaleVariation != null ||
          partial.spacingVariation != null ||
          partial.pressureVariation != null ||
          partial.frequency != null)
      ) {
        writingMotion.preset = 'custom'
      }
      return pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          writingMotion,
          layout: {
            ...s.document.layout,
            randomness: writingMotion.amount,
            seed: writingMotion.seed,
          },
        }),
      )
    }),
  setWritingMotionPreset: (preset) =>
    set((s) => {
      const writingMotion = applyMotionPreset(
        preset === 'custom' ? 'natural' : preset,
        s.document.writingMotion.seed,
      )
      if (preset === 'custom') writingMotion.preset = 'custom'
      return pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          writingMotion,
          layout: {
            ...s.document.layout,
            randomness: writingMotion.amount,
            seed: writingMotion.seed,
          },
        }),
      )
    }),
  randomizeMotionSeed: () =>
    set((s) => {
      const seed = Math.floor(Math.random() * 9998) + 1
      return pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          writingMotion: { ...s.document.writingMotion, seed },
          layout: { ...s.document.layout, seed },
        }),
      )
    }),
  setEffects: (effects) =>
    set((s) => pushHistory(s, commitStyleDoc(s, { ...s.document, effects }))),
  updateEffect: (id, partial) =>
    set((s) =>
      pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          effects: s.document.effects.map((e) => (e.id === id ? { ...e, ...partial } : e)),
        }),
      ),
    ),
  addEffect: (type, amount = 0.4) =>
    set((s) =>
      pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          effects: [
            ...s.document.effects,
            { id: nextEffectId(type), type, amount, enabled: true },
          ],
        }),
      ),
    ),
  removeEffect: (id) =>
    set((s) =>
      pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          effects: s.document.effects.filter((e) => e.id !== id),
        }),
      ),
    ),
  duplicateEffect: (id) =>
    set((s) => {
      const src = s.document.effects.find((e) => e.id === id)
      if (!src) return s
      const copy = { ...src, id: nextEffectId(src.type) }
      const idx = s.document.effects.findIndex((e) => e.id === id)
      const effects = [...s.document.effects]
      effects.splice(idx + 1, 0, copy)
      return pushHistory(s, commitStyleDoc(s, { ...s.document, effects }))
    }),
  reorderEffects: (from, to) =>
    set((s) => {
      const effects = [...s.document.effects]
      const [item] = effects.splice(from, 1)
      if (!item) return s
      effects.splice(to, 0, item)
      return pushHistory(s, commitStyleDoc(s, { ...s.document, effects }))
    }),
  applyStyle: (id) =>
    set((s) => {
      const next = applyStylePreset(s.document, id)
      return pushHistory(s, commitStyleDoc(s, next))
    }),
  setDocName: (docName) =>
    set((s) => ({
      document: updateBookMeta(
        { ...s.document, docName },
        { title: docName.replace(/\.wrdoc$/i, '') },
      ),
      saveStatus: 'unsaved',
    })),
  setBookAuthor: (author) =>
    set((s) =>
      pushHistory(
        s,
        updateBookMeta(s.document, {
          author,
          defaults: { ...s.document.book.defaults, writerName: author },
        }),
      ),
    ),
  newDocument: () => {
    const doc = createDefaultDocument()
    set({
      document: doc,
      past: [],
      future: [],
      selectedBlock: true,
      selectedBlockIds: [doc.activeBlockId],
      selectionTarget: 'block',
      saveStatus: 'saved',
      lastSavedAt: Date.now(),
    })
  },
  newDocumentFromTemplate: (templateId) => {
    const tpl = getTemplate(templateId) ?? getUserTemplate(templateId)
    if (!tpl) return
    const doc = createDocumentFromTemplate(tpl)
    const activePage = doc.pages.find((p) => p.id === doc.activePageId)
    const guidePrefs = resolveGuidePrefs({
      bookSettings: doc.book?.settings,
      pageOverrides: activePage?.guidesOverrides,
    })
    set({
      document: doc,
      past: [],
      future: [],
      selectedBlock: true,
      selectedBlockIds: [doc.activeBlockId],
      selectionTarget: 'block',
      saveStatus: 'saved',
      lastSavedAt: Date.now(),
      showTemplatePicker: false,
      guidePrefs,
      showGrid: guidePrefs.showGrid,
      showRulers: guidePrefs.showRulers,
      showSafeArea: guidePrefs.showSafeArea,
      showCenterGuides: guidePrefs.showCenterGuides,
      showThirds: guidePrefs.showThirds,
      snapToGrid: guidePrefs.snapToGrid,
    })
  },
  saveCurrentAsTemplate: (name, description, category) =>
    set((s) => {
      const tpl = extractTemplateFromDocument(s.document, { name, description, category })
      saveUserTemplate(tpl)
      return {}
    }),
  setShowTemplatePicker: (show) => set({ showTemplatePicker: show }),
  addPage: () =>
    set((s) => {
      const id = `page-${Date.now()}`
      const synced = syncActiveBlock(s.document)
      const writer = defaultWriterName(synced)
      const block = createDefaultTextBlock(id, {
        text: '',
        style: styleFromDocument(synced),
        writingMotion: cloneMotion(synced.writingMotion),
        effects: cloneEffects(synced.effects),
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: -2 },
        writer,
      })
      const next = activateBlock(
        {
          ...synced,
          pages: [
            ...synced.pages,
            {
              id,
              name: `Page ${synced.pages.length + 1}`,
              pageNumber: synced.pages.length + 1,
              locked: false,
              visible: true,
            },
          ],
          blocks: [...synced.blocks, block],
          activePageId: id,
        },
        block.id,
      )
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [block.id],
        selectedBlock: true,
      }
    }),
  removePage: (pageId) =>
    set((s) => {
      if (s.document.pages.length <= 1) return s
      const pages = s.document.pages
        .filter((p) => p.id !== pageId)
        .map((p, i) => ({ ...p, pageNumber: i + 1 }))
      const blocks = s.document.blocks.filter((b) => b.pageId !== pageId)
      const activePageId =
        s.document.activePageId === pageId ? pages[0]!.id : s.document.activePageId
      const pageBlocks = blocks.filter((b) => b.pageId === activePageId)
      const activeBlock = pageBlocks[0] ?? blocks[0]!
      const next = activateBlock(
        { ...s.document, pages, blocks, activePageId, activeBlockId: activeBlock.id },
        activeBlock.id,
      )
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [activeBlock.id],
      }
    }),
  duplicateActivePage: () =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const nextDoc = duplicatePage(synced, synced.activePageId)
      const newPage = nextDoc.pages.find(
        (p) => !synced.pages.some((op) => op.id === p.id),
      )
      if (!newPage) return s
      const firstBlock = nextDoc.blocks.find((b) => b.pageId === newPage.id)
      const next = firstBlock
        ? activateBlock({ ...nextDoc, activePageId: newPage.id }, firstBlock.id)
        : { ...nextDoc, activePageId: newPage.id }
      return {
        ...pushHistory(s, next),
        selectedBlockIds: firstBlock ? [firstBlock.id] : [],
        selectedBlock: Boolean(firstBlock),
      }
    }),
  movePageUp: (pageId) =>
    set((s) => ({ ...pushHistory(s, movePage(syncActiveBlock(s.document), pageId, -1)) })),
  movePageDown: (pageId) =>
    set((s) => ({ ...pushHistory(s, movePage(syncActiveBlock(s.document), pageId, 1)) })),
  renamePage: (pageId, name) =>
    set((s) => ({ ...pushHistory(s, renamePageInDoc(s.document, pageId, name)) })),
  setPageLocked: (pageId, locked) =>
    set((s) => ({ ...pushHistory(s, setPageLockedInDoc(s.document, pageId, locked)) })),
  setPageVisible: (pageId, visible) =>
    set((s) => ({ ...pushHistory(s, setPageVisibleInDoc(s.document, pageId, visible)) })),
  copySelectedBlocksToPage: (targetPageId) =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const ids = s.selectedBlockIds.length
        ? s.selectedBlockIds
        : [synced.activeBlockId]
      return pushHistory(
        s,
        copyBlocksToPage(synced, synced.activePageId, targetPageId, ids),
      )
    }),
  setActivePage: (pageId) =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const block = synced.blocks.find((b) => b.pageId === pageId) ?? synced.blocks[0]
      if (!block) return s
      const page = synced.pages.find((p) => p.id === pageId)
      const guidePrefs = resolveGuidePrefs({
        bookSettings: synced.book?.settings,
        pageOverrides: page?.guidesOverrides,
      })
      return {
        ...pushHistory(s, activateBlock({ ...synced, activePageId: pageId }, block.id)),
        selectedBlockIds: [block.id],
        selectedBlock: true,
        guidePrefs,
        showGrid: guidePrefs.showGrid,
        showRulers: guidePrefs.showRulers,
        showSafeArea: guidePrefs.showSafeArea,
        showCenterGuides: guidePrefs.showCenterGuides,
        showThirds: guidePrefs.showThirds,
        snapToGrid: guidePrefs.snapToGrid,
      }
    }),
  addBlock: () =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const pageBlocks = synced.blocks.filter((b) => b.pageId === synced.activePageId)
      const style = styleFromDocument(synced)
      const defaultText = style.textDirection === 'rtl' ? 'نص جديد' : 'New text'
      const block = createDefaultTextBlock(synced.activePageId, {
        text: defaultText,
        style,
        writingMotion: cloneMotion(synced.writingMotion),
        effects: cloneEffects(synced.effects),
        blockTransform: {
          xPt: 24,
          yPt: 80 + pageBlocks.length * 36,
          scale: 1,
          rotationDeg: style.writingAngleDeg,
        },
        zIndex: pageBlocks.length,
        writer: defaultWriterName(synced),
      })
      const next = activateBlock({ ...synced, blocks: [...synced.blocks, block] }, block.id)
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [block.id],
        selectedBlock: true,
        selectionTarget: 'block' as const,
        activeSection: 'text',
      }
    }),
  addSignatureBlock: (text = 'Signature', preset = 'natural') =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const block = createSignatureBlock(synced.activePageId, text, preset, undefined, {
        writer: defaultWriterName(synced),
        pageSize: synced.pageSize,
        orientation: synced.orientation,
        margins: synced.layout.margins,
      })
      const next = activateBlock({ ...synced, blocks: [...synced.blocks, block] }, block.id)
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [block.id],
        selectedBlock: true,
        selectionTarget: 'block' as const,
      }
    }),
  addDateBlock: (opts) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const block = createDateBlock(synced.activePageId, {
        ...opts,
        style: {
          ...styleFromDocument(synced),
          fontId: 'aref-ruqaa',
          fontSize: pt(16),
          textDirection: 'ltr',
        },
        writer: defaultWriterName(synced),
        pageSize: synced.pageSize,
        orientation: synced.orientation,
        margins: synced.layout.margins,
      })
      const next = activateBlock({ ...synced, blocks: [...synced.blocks, block] }, block.id)
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [block.id],
        selectedBlock: true,
        selectionTarget: 'block' as const,
      }
    }),
  addWriterBlock: (writerName) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const name = writerName?.trim() || defaultWriterName(synced)
      const block = createWriterBlock(synced.activePageId, {
        writerName: name,
        pageSize: synced.pageSize,
        orientation: synced.orientation,
        margins: synced.layout.margins,
      })
      const next = activateBlock({ ...synced, blocks: [...synced.blocks, block] }, block.id)
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [block.id],
        selectedBlock: true,
        selectionTarget: 'block' as const,
        activeSection: 'text',
      }
    }),
  removeBlock: (blockId) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const pageBlocks = s.document.blocks.filter(
        (b) => b.pageId === s.document.activePageId,
      )
      if (pageBlocks.length <= 1) return s
      const synced = syncActiveBlock(s.document)
      const blocks = synced.blocks.filter((b) => b.id !== blockId)
      const nextBlock =
        blocks.find((b) => b.pageId === synced.activePageId) ?? blocks[0]!
      return {
        ...pushHistory(s, activateBlock({ ...synced, blocks }, nextBlock.id)),
        selectedBlockIds: [nextBlock.id],
      }
    }),
  setActiveBlock: (blockId) =>
    set((s) => ({
      ...pushHistory(s, activateBlock(syncActiveBlock(s.document), blockId)),
      selectedBlockIds: [blockId],
      selectedBlock: true,
      selectionTarget: 'block' as const,
    })),
  selectBlock: (blockId, opts) =>
    set((s) => {
      const clicked = s.document.blocks.find((b) => b.id === blockId)
      const groupIds =
        clicked?.groupId
          ? blocksOnPage(s.document)
              .filter((b) => b.groupId === clicked.groupId)
              .map((b) => b.id)
          : [blockId]
      let ids = [...s.selectedBlockIds]
      if (opts?.toggle) {
        if (ids.includes(blockId)) {
          ids = ids.filter((id) => !groupIds.includes(id) && id !== blockId)
        } else {
          for (const id of groupIds) {
            if (!ids.includes(id)) ids.push(id)
          }
        }
      } else if (opts?.additive) {
        for (const id of groupIds) {
          if (!ids.includes(id)) ids.push(id)
        }
      } else {
        ids = groupIds
      }
      if (!ids.length) ids = [blockId]
      const activeId = ids.includes(blockId) ? blockId : ids[ids.length - 1]!
      return {
        document: activateBlock(syncActiveBlock(s.document), activeId),
        selectedBlockIds: ids,
        selectedBlock: true,
        selectionTarget: 'block' as const,
        editingBlockId: null,
      }
    }),
  selectAllBlocks: () =>
    set((s) => {
      const ids = blocksOnPage(s.document).map((b) => b.id)
      if (!ids.length) return s
      return {
        selectedBlockIds: ids,
        selectedBlock: true,
        selectionTarget: 'block' as const,
        editingBlockId: null,
        document: activateBlock(syncActiveBlock(s.document), ids[ids.length - 1]!),
      }
    }),
  clearSelection: () =>
    set({
      selectedBlock: false,
      selectedBlockIds: [],
      selectionTarget: 'paper',
      editingBlockId: null,
    }),
  setEditingBlockId: (editingBlockId) => set({ editingBlockId }),
  enterContentEdit: (blockId) =>
    set((s) => ({
      document: activateBlock(syncActiveBlock(s.document), blockId),
      selectedBlockIds: [blockId],
      selectedBlock: true,
      selectionTarget: 'block' as const,
      editingBlockId: blockId,
      canvasFocused: true,
    })),
  exitContentEdit: () => set({ editingBlockId: null }),
  duplicateSelected: () =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const ids = targetIds(s)
      const sources = synced.blocks.filter((b) => ids.includes(b.id))
      if (!sources.length) return s
      const groupMap = new Map<string, string>()
      const clones = sources.map((src) => {
        const clone = cloneBlock(src, { offset: true, newSeed: true })
        if (src.groupId) {
          let nextGroup = groupMap.get(src.groupId)
          if (!nextGroup) {
            nextGroup = createId('group')
            groupMap.set(src.groupId, nextGroup)
          }
          clone.groupId = nextGroup
        }
        return clone
      })
      const next = activateBlock(
        { ...synced, blocks: [...synced.blocks, ...clones] },
        clones[clones.length - 1]!.id,
      )
      return {
        ...pushHistory(s, next),
        selectedBlockIds: clones.map((c) => c.id),
        selectedBlock: true,
        editingBlockId: null,
      }
    }),
  copySelected: () =>
    set((s) => {
      const ids = targetIds(s)
      const sources = s.document.blocks.filter((b) => ids.includes(b.id))
      if (!sources.length) return s
      return {
        copiedBlocks: sources.map((src) =>
          cloneBlock(src, { offset: false, newSeed: false, pageId: src.pageId }),
        ),
      }
    }),
  pasteBlocks: () =>
    set((s) => {
      if (!s.copiedBlocks?.length || isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const pageId = synced.activePageId
      const groupMap = new Map<string, string>()
      const clones = s.copiedBlocks.map((src) => {
        const clone = cloneBlock(src, { offset: true, newSeed: true, pageId })
        if (src.groupId) {
          let nextGroup = groupMap.get(src.groupId)
          if (!nextGroup) {
            nextGroup = createId('group')
            groupMap.set(src.groupId, nextGroup)
          }
          clone.groupId = nextGroup
        } else {
          clone.groupId = null
        }
        return clone
      })
      const next = activateBlock(
        { ...synced, blocks: [...synced.blocks, ...clones] },
        clones[clones.length - 1]!.id,
      )
      return {
        ...pushHistory(s, next),
        selectedBlockIds: clones.map((c) => c.id),
        selectedBlock: true,
        editingBlockId: null,
      }
    }),
  deleteSelected: () =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const ids = new Set(targetIds(s))
      const pageId = synced.activePageId
      let nextBlocks = synced.blocks.filter((b) => !ids.has(b.id))
      const stillOnPage = nextBlocks.filter((b) => b.pageId === pageId)
      if (stillOnPage.length === 0) {
        const keep = synced.blocks.find((b) => b.pageId === pageId)
        if (keep) nextBlocks = [...nextBlocks, keep]
      }
      const active = nextBlocks.find((b) => b.pageId === pageId) ?? nextBlocks[0]
      if (!active) return s
      return {
        ...pushHistory(s, activateBlock({ ...synced, blocks: nextBlocks }, active.id)),
        selectedBlockIds: [active.id],
        editingBlockId: null,
      }
    }),
  groupSelected: () =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const ids = targetIds(s)
      if (ids.length < 2) return s
      const groupId = createId('group')
      const synced = syncActiveBlock(s.document)
      const next = updateBlocksByIds(synced, ids, (b) => ({ ...b, groupId }))
      return {
        ...pushHistory(s, next),
        selectedBlockIds: ids,
        selectedBlock: true,
      }
    }),
  ungroupSelected: () =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const ids = targetIds(s)
      if (!ids.length) return s
      const synced = syncActiveBlock(s.document)
      const selected = synced.blocks.filter((b) => ids.includes(b.id))
      const groupIds = new Set(
        selected.map((b) => b.groupId).filter((g): g is string => Boolean(g)),
      )
      if (!groupIds.size) return s
      const ungroupIds = blocksOnPage(synced)
        .filter((b) => b.groupId && groupIds.has(b.groupId))
        .map((b) => b.id)
      const next = updateBlocksByIds(synced, ungroupIds, (b) => ({
        ...b,
        groupId: null,
      }))
      return {
        ...pushHistory(s, next),
        selectedBlockIds: ungroupIds,
        selectedBlock: true,
      }
    }),
  setSyncSelectedStyle: (syncSelectedStyle) => set({ syncSelectedStyle }),
  copyStyle: () =>
    set((s) => {
      const block =
        s.document.blocks.find((b) => b.id === s.document.activeBlockId) ??
        s.document.blocks[0]
      if (!block) return s
      return {
        copiedStyle: {
          style: cloneStyle(block.style),
          writingMotion: cloneMotion(block.writingMotion),
          effects: cloneEffects(block.effects),
        },
      }
    }),
  pasteStyle: () =>
    set((s) => {
      if (!s.copiedStyle || isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const next = applyStyleToBlocks(
        synced,
        targetIds(s),
        s.copiedStyle.style,
        s.copiedStyle.writingMotion,
        s.copiedStyle.effects,
      )
      return pushHistory(s, next)
    }),
  applyStyleToSelection: (target = 'selected') =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const active = synced.blocks.find((b) => b.id === synced.activeBlockId)
      if (!active) return s
      return pushHistory(
        s,
        applyStyleToBlocks(synced, targetIds(s, target), active.style),
      )
    }),
  applyMotionToSelection: (target = 'selected', keepUniqueSeeds = true) =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const active = synced.blocks.find((b) => b.id === synced.activeBlockId)
      if (!active) return s
      const ids = targetIds(s, target)
      const next = updateBlocksByIds(synced, ids, (b) => ({
        ...b,
        writingMotion: {
          ...cloneMotion(active.writingMotion),
          seed: keepUniqueSeeds
            ? b.id === active.id
              ? active.writingMotion.seed
              : Math.floor(Math.random() * 9998) + 1
            : active.writingMotion.seed,
        },
      }))
      return pushHistory(s, next)
    }),
  applyEffectsToSelection: (mode = 'replace', target = 'selected') =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const active = synced.blocks.find((b) => b.id === synced.activeBlockId)
      if (!active) return s
      const ids = targetIds(s, target)
      const source = cloneEffects(active.effects)
      const next = updateBlocksByIds(synced, ids, (b) => {
        if (mode === 'replace') {
          return {
            ...b,
            effects: cloneEffects(source).map((e) => ({
              ...e,
              id: nextEffectId(e.type),
            })),
          }
        }
        const byType = new Map(b.effects.map((e) => [e.type, e]))
        for (const e of source) {
          const existing = byType.get(e.type)
          if (existing) {
            byType.set(e.type, { ...existing, amount: e.amount, enabled: e.enabled })
          } else {
            byType.set(e.type, { ...e, id: nextEffectId(e.type) })
          }
        }
        return { ...b, effects: [...byType.values()] }
      })
      return pushHistory(s, next)
    }),
  applyLayoutToSelection: (target = 'selected') =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const active = synced.blocks.find((b) => b.id === synced.activeBlockId)
      if (!active) return s
      const style = cloneStyle(active.style)
      return pushHistory(
        s,
        updateBlocksByIds(synced, targetIds(s, target), (b) => ({
          ...b,
          style: {
            ...b.style,
            letterSpacing: style.letterSpacing,
            lineSpacing: style.lineSpacing,
            alignment: style.alignment,
            writingAngleDeg: style.writingAngleDeg,
          },
        })),
      )
    }),
  applyEverythingToSelection: (target = 'selected') =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const active = synced.blocks.find((b) => b.id === synced.activeBlockId)
      if (!active) return s
      return pushHistory(
        s,
        applyStyleToBlocks(
          synced,
          targetIds(s, target),
          active.style,
          active.writingMotion,
          active.effects,
        ),
      )
    }),
  // --- alignSelected ---
  alignSelected: (mode) =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const ids = targetIds(s)
      const blocks = synced.blocks.filter((b) => ids.includes(b.id))
      if (blocks.length < 2) return s
      const bounds = s.blockBoundsMap
      const getBox = (b: WriterBlock) => {
        const ib = bounds[b.id] ?? s.inkBounds
        return {
          left: ib.x + b.blockTransform.xPt,
          top: ib.y + b.blockTransform.yPt,
          width: ib.width * b.blockTransform.scale,
          height: ib.height * b.blockTransform.scale,
        }
      }
      const boxes = blocks.map((b) => ({ b, box: getBox(b) }))
      const minL = Math.min(...boxes.map((x) => x.box.left))
      const maxR = Math.max(...boxes.map((x) => x.box.left + x.box.width))
      const minT = Math.min(...boxes.map((x) => x.box.top))
      const maxB = Math.max(...boxes.map((x) => x.box.top + x.box.height))
      const midX = (minL + maxR) / 2
      const midY = (minT + maxB) / 2
      const next = updateBlocksByIds(synced, ids, (b) => {
        const ib = bounds[b.id] ?? s.inkBounds
        const box = getBox(b)
        let xPt = b.blockTransform.xPt
        let yPt = b.blockTransform.yPt
        if (mode === 'left') xPt = minL - ib.x
        if (mode === 'right') xPt = maxR - box.width - ib.x
        if (mode === 'center') xPt = midX - box.width / 2 - ib.x
        if (mode === 'top') yPt = minT - ib.y
        if (mode === 'bottom') yPt = maxB - box.height - ib.y
        if (mode === 'middle') yPt = midY - box.height / 2 - ib.y
        return { ...b, blockTransform: { ...b.blockTransform, xPt, yPt } }
      })
      return pushHistory(s, next)
    }),
  distributeSelected: (axis) =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const ids = targetIds(s)
      const blocks = synced.blocks.filter((b) => ids.includes(b.id))
      if (blocks.length < 3) return s
      const bounds = s.blockBoundsMap
      const items = blocks
        .map((b) => {
          const ib = bounds[b.id] ?? s.inkBounds
          return {
            b,
            left: ib.x + b.blockTransform.xPt,
            top: ib.y + b.blockTransform.yPt,
            width: ib.width * b.blockTransform.scale,
            height: ib.height * b.blockTransform.scale,
          }
        })
        .sort((a, c) => (axis === 'horizontal' ? a.left - c.left : a.top - c.top))
      const first = items[0]!
      const last = items[items.length - 1]!
      if (axis === 'horizontal') {
        const span = last.left - first.left
        const step = span / (items.length - 1)
        const next = updateBlocksByIds(
          synced,
          items.map((i) => i.b.id),
          (b) => {
            const idx = items.findIndex((i) => i.b.id === b.id)
            const ib = bounds[b.id] ?? s.inkBounds
            return {
              ...b,
              blockTransform: {
                ...b.blockTransform,
                xPt: first.left + step * idx - ib.x,
              },
            }
          },
        )
        return pushHistory(s, next)
      }
      const span = last.top - first.top
      const step = span / (items.length - 1)
      const next = updateBlocksByIds(
        synced,
        items.map((i) => i.b.id),
        (b) => {
          const idx = items.findIndex((i) => i.b.id === b.id)
          const ib = bounds[b.id] ?? s.inkBounds
          return {
            ...b,
            blockTransform: {
              ...b.blockTransform,
              yPt: first.top + step * idx - ib.y,
            },
          }
        },
      )
      return pushHistory(s, next)
    }),
  bringForward: () =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const id = synced.activeBlockId
      const page = blocksOnPage(synced)
      const idx = page.findIndex((b) => b.id === id)
      if (idx < 0 || idx >= page.length - 1) return s
      const a = page[idx]!
      const b = page[idx + 1]!
      const next = updateBlocksByIds(synced, [a.id, b.id], (blk) => {
        if (blk.id === a.id) return { ...blk, zIndex: b.zIndex }
        if (blk.id === b.id) return { ...blk, zIndex: a.zIndex }
        return blk
      })
      return pushHistory(s, next)
    }),
  bringToFront: () =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const maxZ = Math.max(0, ...blocksOnPage(synced).map((b) => b.zIndex))
      return pushHistory(
        s,
        updateBlocksByIds(synced, [synced.activeBlockId], (b) => ({
          ...b,
          zIndex: maxZ + 1,
        })),
      )
    }),
  sendBackward: () =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const id = synced.activeBlockId
      const page = blocksOnPage(synced)
      const idx = page.findIndex((b) => b.id === id)
      if (idx <= 0) return s
      const a = page[idx]!
      const b = page[idx - 1]!
      const next = updateBlocksByIds(synced, [a.id, b.id], (blk) => {
        if (blk.id === a.id) return { ...blk, zIndex: b.zIndex }
        if (blk.id === b.id) return { ...blk, zIndex: a.zIndex }
        return blk
      })
      return pushHistory(s, next)
    }),
  sendToBack: () =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const minZ = Math.min(0, ...blocksOnPage(synced).map((b) => b.zIndex))
      return pushHistory(
        s,
        updateBlocksByIds(synced, [synced.activeBlockId], (b) => ({
          ...b,
          zIndex: minZ - 1,
        })),
      )
    }),
  nudgeSelected: (dx, dy) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const synced = syncActiveBlock(s.document)
      const ids = targetIds(s)
      const prefs = s.guidePrefs
      // For nudge, apply grid snap only (smart snap requires AABB context we skip here)
      let ndx = dx
      let ndy = dy
      if (prefs.snapEnabled && prefs.snapToGrid && prefs.gridStepPt > 0) {
        ndx = Math.round(dx / prefs.gridStepPt) * prefs.gridStepPt || dx
        ndy = Math.round(dy / prefs.gridStepPt) * prefs.gridStepPt || dy
      }
      const next = updateBlocksByIds(synced, ids, (b) => {
        if (b.locked) return b
        return {
          ...b,
          blockTransform: {
            ...b.blockTransform,
            xPt: b.blockTransform.xPt + ndx,
            yPt: b.blockTransform.yPt + ndy,
          },
        }
      })
      return pushHistory(s, next)
    }),
  setBlockLocked: (blockId, locked) =>
    set((s) =>
      pushHistory(
        s,
        updateBlocksByIds(syncActiveBlock(s.document), [blockId], (b) => ({
          ...b,
          locked,
        })),
      ),
    ),
  setBlockVisible: (blockId, visible) =>
    set((s) =>
      pushHistory(
        s,
        updateBlocksByIds(syncActiveBlock(s.document), [blockId], (b) => ({
          ...b,
          visible,
        })),
      ),
    ),
  setBlockWriter: (blockId, writer) =>
    set((s) =>
      pushHistory(
        s,
        updateBlocksByIds(syncActiveBlock(s.document), [blockId], (b) => {
          if (b.type === 'writer') {
            return {
              ...b,
              writer,
              text: formatWriterLabel(writer, b.writerLabel),
            }
          }
          return { ...b, writer }
        }),
      ),
    ),
  updateDateBlock: (blockId, partial) =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const next = updateBlocksByIds(synced, [blockId], (b) => {
        if (b.type !== 'date') return b
        return { ...b, ...partial }
      })
      if (next.activeBlockId === blockId) {
        return pushHistory(s, activateBlock(next, blockId))
      }
      return pushHistory(s, next)
    }),
  updateSignatureBlock: (blockId, partial) =>
    set((s) => {
      const synced = syncActiveBlock(s.document)
      const next = updateBlocksByIds(synced, [blockId], (b) => {
        if (b.type !== 'signature') return b
        return { ...b, ...partial }
      })
      if (next.activeBlockId === blockId) {
        return pushHistory(s, activateBlock(next, blockId))
      }
      return pushHistory(s, next)
    }),
  setCanvasFocused: (canvasFocused) => set({ canvasFocused }),
  saveMotionProfile: (name) =>
    set((s) => {
      const id = `motion-${Date.now()}`
      return {
        document: {
          ...s.document,
          motionProfiles: [
            ...s.document.motionProfiles,
            { id, name, config: { ...s.document.writingMotion } },
          ],
        },
      }
    }),
  loadMotionProfile: (id) =>
    set((s) => {
      const profile = s.document.motionProfiles.find((p) => p.id === id)
      if (!profile) return s
      return pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          writingMotion: { ...profile.config },
        }),
      )
    }),
  saveCustomStyle: (name) =>
    set((s) => {
      const id = `style-${Date.now()}`
      const { text: _t, blocks: _b, ...snapshot } = s.document
      void _t
      void _b
      return {
        document: {
          ...s.document,
          stylePresets: [...s.document.stylePresets, { id, name, snapshot }],
        },
      }
    }),
  loadCustomStyle: (id) =>
    set((s) => {
      const preset = s.document.stylePresets.find((p) => p.id === id)
      if (!preset) return s
      return pushHistory(
        s,
        commitStyleDoc(s, {
          ...s.document,
          ...preset.snapshot,
          text: s.document.text,
          blocks: s.document.blocks,
          stylePresetId: 'custom',
        } as WriterDocument),
      )
    }),
  undo: () =>
    set((s) => {
      if (!s.past.length) return s
      const previous = s.past[s.past.length - 1]!
      return {
        document: previous,
        past: s.past.slice(0, -1),
        future: [s.document, ...s.future],
        selectedBlockIds: [previous.activeBlockId],
      }
    }),
  redo: () =>
    set((s) => {
      if (!s.future.length) return s
      const next = s.future[0]!
      return {
        document: next,
        past: [...s.past, s.document],
        future: s.future.slice(1),
        selectedBlockIds: [next.activeBlockId],
      }
    }),
  setSvgMarkup: (svgMarkup) => set({ svgMarkup }),
  setEditorLayers: ({ paperMarkup, svgDefsMarkup, inkLayers }) =>
    set({ paperMarkup, svgDefsMarkup, inkLayers }),
  setRendering: (isRendering) => set({ isRendering }),
  setError: (error) => set({ error }),
  replaceDocument: (document) => {
    const activePage = document.pages.find((p) => p.id === document.activePageId)
    const guidePrefs = resolveGuidePrefs({
      bookSettings: document.book?.settings,
      pageOverrides: activePage?.guidesOverrides,
    })
    set({
      document,
      past: [],
      future: [],
      selectedBlock: true,
      selectedBlockIds: [document.activeBlockId],
      selectionTarget: 'block',
      saveStatus: 'saved',
      lastSavedAt: Date.now(),
      guidePrefs,
      showGrid: guidePrefs.showGrid,
      showRulers: guidePrefs.showRulers,
      showSafeArea: guidePrefs.showSafeArea,
      showCenterGuides: guidePrefs.showCenterGuides,
      showThirds: guidePrefs.showThirds,
      snapToGrid: guidePrefs.snapToGrid,
    })
  },
  markUnsaved: () => set({ saveStatus: 'unsaved' }),
  setSaveStatus: (status, lastSavedAt) =>
    set((s) => ({
      saveStatus: status,
      lastSavedAt: lastSavedAt === undefined ? s.lastSavedAt : lastSavedAt,
    })),
}))

export { color, opacity, pt }

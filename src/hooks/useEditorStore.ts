'use client'

import { create } from 'zustand'
import {
  applyStyleToBlocks,
  blocksOnPage,
  blocksOnPageByZ,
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
  createNeutralWritingMotion,
  defaultBlockFrameWidth,
  defaultWriterName,
  textRoleDefaults,
  clampBlockFrameWidth,
  clampBlockScale,
  clampBlockTransform,
  MIN_BLOCK_FRAME_WIDTH_PT,
  duplicatePage,
  formatWriterLabel,
  isPageLocked,
  movePage,
  projectionFromBlock,
  projectBlockOntoDocument,
  renamePage as renamePageInDoc,
  reorderBlocksDocumentOrder as reorderBlocksDocumentOrderInDoc,
  reorderBlocksOnPage as reorderBlocksOnPageInDoc,
  reorderPages as reorderPagesInDoc,
  sessionFromDocument,
  setPageLocked as setPageLockedInDoc,
  setPageVisible as setPageVisibleInDoc,
  styleFromBookDefaults,
  styleFromDocument,
  touchBookModified,
  updateBlocksByIds,
  updateBookMeta,
  type EditorSession,
  type PageGuidesOverrides,
  type BlockTransform,
  type CopiedBlockStyle,
  type DateFormat,
  type SignaturePresetId,
  type TextBlockRole,
  type WritingMotionConfig,
  type WritingMotionPreset,
  type WriterBlock,
  type WriterDocument,
  type WriterHandProfile,
} from '@/lib/document'
import { resetBlockToTemplateOrigin as resetBlockToTemplateOriginInDoc } from '@/lib/document/template'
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
import {
  applyCalligraphyPackToBlock,
} from '@/lib/styles/calligraphyPacks'
import { DISCOVERED_FONTS } from '@/lib/fonts/discoveredFonts.generated'
import { createDocumentFromTemplate, extractTemplateFromDocument } from '@/lib/document/template'
import type { TemplateCategory } from '@/lib/document/template'
import { getTemplate } from '@/lib/templates/registry'
import { getUserTemplate, saveUserTemplate } from '@/lib/templates/userTemplates'
import { importCsvIntoDocument } from '@/lib/batch/importCsv'
import type { CsvNormalizedRow } from '@/lib/batch/csvParse'
import { getLayoutConfig } from '@/lib/workspace/layoutConfig'

type HistoryEntry = WriterDocument

export type {
  NavSection,
  SelectionTarget,
  ApplyTarget,
  EffectsApplyMode,
  AnimationState,
  SaveStatus,
} from './slices/types'
import type {
  AnimationState,
  ApplyTarget,
  EffectsApplyMode,
  NavSection,
  SaveStatus,
  SelectionTarget,
} from './slices/types'

type EditorState = {
  document: WriterDocument
  /**
   * Active-block projection for UI inspectors.
   * Derived from the active block. Never serialized to .wrdoc.
   * The renderer must not read session — it reads WriterDocument + block directly.
   */
  session: EditorSession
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
  /** Studio shell mode — session/UI only, never in WriterDocument. */
  workspaceLayout: import('@/lib/workspace/layout').WorkspaceLayoutId
  toolsOpen: boolean
  leftDockOpen: boolean
  rightDockOpen: boolean
  activeTool: import('@/lib/workspace/layout').WorkspaceToolId
  /** Layout to restore when leaving Present. */
  lastNonPresentLayout: import('@/lib/workspace/layout').WorkspaceLayoutId
  /** Soft mode suggestion banner (non-forcing). */
  layoutSuggestion: import('@/lib/workspace/layout').WorkspaceLayoutId | null
  autoSuggestLayouts: boolean
  calligraphyAdvanced: boolean
  animation: AnimationState
  lastRenderMs: number
  glyphCount: number
  syncSelectedStyle: boolean
  copiedStyle: CopiedBlockStyle | null
  /** Clipboard for block copy/paste (Ctrl+C / Ctrl+V). */
  copiedBlocks: WriterBlock[] | null
  canvasFocused: boolean
  saveStatus: SaveStatus
  /** @deprecated Access via saveStatus.lastSuccessfulSaveAt when status === 'saved'. */
  lastSavedAt: number | null
  /** Pre-gesture document snapshot for one-undo-per-drag transforms */
  transformBaseline: WriterDocument | null
  showShortcutsHelp: boolean
  showTemplatePicker: boolean
  /** Retained FSA file handle for in-place Save. Null if opened via fallback or not yet saved. */
  fileSession: import('@/lib/persistence/fileHandle').WrdocFileSession

  setText: (text: string) => void
  setTextRole: (role: TextBlockRole) => void
  setTextDirection: (dir: 'rtl' | 'ltr') => void
  setFontId: (fontId: string) => void
  setPenId: (penId: string) => void
  /** Replace selected blocks' effects with the current pen preset effects (explicit opt-in). */
  applyPenEffects: () => void
  /** Apply calligraphy pack (font/pen/motion/layout) without changing effects. */
  applyCalligraphyPack: (id: import('@/lib/styles/calligraphyPacks').CalligraphyPackId) => void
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
    dWidth?: number
    dHeight?: number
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
  setWorkspaceLayout: (layout: import('@/lib/workspace/layout').WorkspaceLayoutId) => void
  setToolsOpen: (v: boolean) => void
  setLeftDockOpen: (v: boolean) => void
  setRightDockOpen: (v: boolean) => void
  setActiveTool: (tool: import('@/lib/workspace/layout').WorkspaceToolId) => void
  setLayoutSuggestion: (layout: import('@/lib/workspace/layout').WorkspaceLayoutId | null) => void
  setAutoSuggestLayouts: (v: boolean) => void
  setCalligraphyAdvanced: (v: boolean) => void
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
  reorderPages: (orderedIds: string[]) => void
  renamePage: (pageId: string, name: string) => void
  setPageLocked: (pageId: string, locked: boolean) => void
  setPageVisible: (pageId: string, visible: boolean) => void
  copySelectedBlocksToPage: (targetPageId: string) => void
  setActivePage: (pageId: string) => void
  addBlock: () => void
  addSignatureBlock: (
    text?: string,
    preset?: SignaturePresetId,
    opts?: { mode?: 'text' | 'image' },
  ) => void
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
  saveHandProfile: (name: string) => void
  applyHandProfile: (id: string, target: 'selected' | 'new-blocks') => void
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
  resetBlockToTemplateOrigin: (blockId: string, mode: 'position' | 'style' | 'all') => void
  resetSelectedBlocksToTemplateOrigin: (mode: 'position' | 'style' | 'all') => void
  markUnsaved: () => void
  setSaveStatus: (status: SaveStatus) => void
  setShowShortcutsHelp: (v: boolean) => void
  setFileSession: (session: import('@/lib/persistence/fileHandle').WrdocFileSession) => void
  importCsvPages: (rows: import('@/lib/batch/csvParse').CsvNormalizedRow[]) => void
  reorderBlocksOnPage: (orderedIds: string[]) => void
  /** Reorder text boxes in document/write order (index 0 = writes first). */
  reorderTextBoxes: (orderedIds: string[]) => void
}

/** Max undo/redo snapshots. Keep modest — each entry retains a full document graph. */
const HISTORY_LIMIT = 25

function pushHistory(state: EditorState, next: WriterDocument): Partial<EditorState> {
  const doc = { ...next, book: touchBookModified(next.book) }
  const activeBlock = doc.blocks.find((b) => b.id === doc.activeBlockId) ?? doc.blocks[0]
  const session: EditorSession = {
    ...state.session,
    activeBlockId: doc.activeBlockId,
    activePageId: doc.activePageId,
    projection: activeBlock ? projectionFromBlock(activeBlock) : state.session.projection,
  }
  return {
    document: doc,
    session,
    past: [...state.past.slice(-(HISTORY_LIMIT - 1)), state.document],
    future: [],
    saveStatus: { status: 'dirty' } satisfies SaveStatus,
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

/**
 * Apply a per-block patcher to the currently targeted block(s).
 * Replaces the root-field → syncActiveBlock → block write path (v4 architecture).
 * When syncSelectedStyle is on, the active block's complete style is propagated
 * to all selected blocks after the patcher runs.
 */
function patchSelectedBlocks(
  s: EditorState,
  patcher: (b: WriterBlock) => WriterBlock,
): WriterDocument {
  const ids = targetIds(s)
  let doc = updateBlocksByIds(markCustomStyle(s.document), ids, patcher)
  if (s.syncSelectedStyle) {
    const active = doc.blocks.find((b) => b.id === doc.activeBlockId)
    if (active && ids.length > 1) {
      doc = applyStyleToBlocks(doc, ids, active.style, active.writingMotion, active.effects)
    }
  }
  return doc
}

function idsForBlockAction(s: EditorState, blockId: string): string[] {
  return s.selectedBlockIds.includes(blockId) ? s.selectedBlockIds : [blockId]
}

function reorderSelectedLayers(
  doc: WriterDocument,
  ids: string[],
  mode: 'forward' | 'front' | 'backward' | 'back',
): WriterDocument {
  const selected = new Set(ids)
  const page = blocksOnPageByZ(doc, doc.activePageId)
  if (page.length < 2 || !page.some((b) => selected.has(b.id))) return doc

  let ordered = [...page]
  if (mode === 'front') {
    ordered = [
      ...page.filter((b) => !selected.has(b.id)),
      ...page.filter((b) => selected.has(b.id)),
    ]
  } else if (mode === 'back') {
    ordered = [
      ...page.filter((b) => selected.has(b.id)),
      ...page.filter((b) => !selected.has(b.id)),
    ]
  } else if (mode === 'forward') {
    for (let i = ordered.length - 2; i >= 0; i -= 1) {
      if (selected.has(ordered[i]!.id) && !selected.has(ordered[i + 1]!.id)) {
        const current = ordered[i]!
        ordered[i] = ordered[i + 1]!
        ordered[i + 1] = current
      }
    }
  } else {
    for (let i = 1; i < ordered.length; i += 1) {
      if (selected.has(ordered[i]!.id) && !selected.has(ordered[i - 1]!.id)) {
        const current = ordered[i]!
        ordered[i] = ordered[i - 1]!
        ordered[i - 1] = current
      }
    }
  }

  if (ordered.every((b, i) => b.id === page[i]?.id && b.zIndex === i + 1)) return doc
  const zById = new Map(ordered.map((b, i) => [b.id, i + 1]))
  return updateBlocksByIds(doc, ordered.map((b) => b.id), (b) => ({
    ...b,
    zIndex: zById.get(b.id) ?? b.zIndex,
  }))
}

const initialDoc = createDefaultDocument()

export const useEditorStore = create<EditorState>((set, get) => ({
  document: initialDoc,
  session: sessionFromDocument(initialDoc),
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
  workspaceLayout: 'compose',
  toolsOpen: true,
  leftDockOpen: false,
  rightDockOpen: false,
  activeTool: 'select',
  lastNonPresentLayout: 'compose',
  layoutSuggestion: null,
  autoSuggestLayouts: true,
  calligraphyAdvanced: false,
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
  saveStatus: { status: 'idle' } satisfies SaveStatus,
  lastSavedAt: null,
  transformBaseline: null,
  showShortcutsHelp: false,
  showTemplatePicker: false,
  fileSession: { handle: null, suggestedName: 'document.wrdoc' },

  setText: (text) =>
    set((s) => {
      const activeId = s.document.activeBlockId
      const next = markCustomStyle(
        updateBlocksByIds(s.document, [activeId], (b) =>
          'text' in b ? { ...b, text } : b,
        ),
      )
      return pushHistory(s, next)
    }),
  setTextRole: (role) =>
    set((s) => {
      const defaults = textRoleDefaults(role)
      return pushHistory(
        s,
        patchSelectedBlocks(s, (b) =>
          b.type === 'text'
            ? { ...b, role, style: { ...b.style, ...defaults } }
            : b,
        ),
      )
    }),
  setTextDirection: (textDirection) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => ({
      ...b,
      style: { ...b.style, textDirection },
    })))),
  setFontId: (fontId) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => ({
      ...b,
      style: { ...b.style, fontId },
    })))),
  setPenId: (penId) =>
    set((s) => {
      const pen = getPenPreset(penId)
      const inkColor = color(pen.material.color as string)
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        style: { ...b.style, penId, penParamOverrides: {}, inkColor },
        // Pen change does not auto-apply effects — use applyPenEffects().
      })))
    }),
  applyPenEffects: () =>
    set((s) => {
      return pushHistory(s, patchSelectedBlocks(s, (b) => {
        const pen = getPenPreset(b.style.penId)
        return { ...b, effects: effectsFromPen(pen) }
      }))
    }),
  applyCalligraphyPack: (id) =>
    set((s) => {
      const available = new Set([
        ...DISCOVERED_FONTS.map((f) => f.id),
        ...s.document.customFonts.map((f) => f.id),
      ])
      return pushHistory(
        s,
        patchSelectedBlocks(s, (b) => {
          const next = applyCalligraphyPackToBlock(b, id, available)
          return next
        }),
      )
    }),
  setPaperId: (paperId) =>
    set((s) => pushHistory(s, markCustomStyle({ ...s.document, paperId }))),
  setLayout: (partial) =>
    set((s) => {
      // writingSpeed stays on root layout (document-level, not per-block)
      const docPatch = partial.writingSpeed !== undefined
        ? { layout: { ...s.document.layout, writingSpeed: partial.writingSpeed } }
        : {}
      const doc = patchSelectedBlocks(s, (b) => ({
        ...b,
        style: {
          ...b.style,
          ...(partial.fontSize !== undefined && { fontSize: partial.fontSize }),
          ...(partial.letterSpacing !== undefined && { letterSpacing: partial.letterSpacing }),
          ...(partial.lineSpacing !== undefined && { lineSpacing: partial.lineSpacing }),
          ...(partial.penPressure !== undefined && { penPressure: partial.penPressure }),
          ...(partial.inkColor !== undefined && { inkColor: partial.inkColor }),
          ...(partial.opacity !== undefined && { opacity: partial.opacity }),
          ...(partial.arabicMarks !== undefined && { arabicMarks: partial.arabicMarks }),
          ...(partial.alignment !== undefined && { alignment: partial.alignment }),
        },
      }))
      return pushHistory(s, { ...doc, ...docPatch })
    }),
  setBlockTransform: (partial) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const activeId = s.document.activeBlockId
      const snapOn = s.snapToGrid
      const current =
        s.document.blocks.find((b) => b.id === activeId)?.blockTransform ??
        s.document.blockTransform
      const next = clampBlockTransform({
        ...current,
        ...partial,
        xPt: partial.xPt != null ? snap(partial.xPt, snapOn) : current.xPt,
        yPt: partial.yPt != null ? snap(partial.yPt, snapOn) : current.yPt,
        scale: partial.scale ?? current.scale,
        rotationDeg: partial.rotationDeg ?? current.rotationDeg,
        width: partial.width !== undefined ? partial.width : current.width,
        height: partial.height !== undefined ? partial.height : current.height,
      })
      const doc = updateBlocksByIds(s.document, [activeId], (b) => ({
        ...b,
        blockTransform: next,
      }))
      return {
        document: { ...doc, blockTransform: next },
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
            blockTransform: clampBlockTransform({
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
              scale: delta.absolute.scale ?? orig.scale,
              rotationDeg: delta.absolute.rotationDeg ?? orig.rotationDeg,
              width:
                delta.absolute.width !== undefined
                  ? delta.absolute.width
                  : orig.width,
              height:
                delta.absolute.height !== undefined
                  ? delta.absolute.height
                  : orig.height,
            }),
          }
        }
        const xPt = snap(orig.xPt + (delta.dx ?? 0), snapOn)
        const yPt = snap(orig.yPt + (delta.dy ?? 0), snapOn)
        const scale = clampBlockScale(orig.scale + (delta.dScale ?? 0))
        const rotationDeg = orig.rotationDeg + (delta.dRotation ?? 0)
        let width = orig.width
        let height = orig.height
        if (delta.dWidth != null) {
          width = clampBlockFrameWidth((orig.width ?? MIN_BLOCK_FRAME_WIDTH_PT) + delta.dWidth)
        }
        if (delta.dHeight != null) {
          height = Math.max(16, (orig.height ?? 80) + delta.dHeight)
        }
        return {
          ...b,
          blockTransform: clampBlockTransform({
            ...orig,
            xPt,
            yPt,
            scale,
            rotationDeg,
            width,
            height,
          }),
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
        past: [...s.past.slice(-(HISTORY_LIMIT - 1)), s.transformBaseline],
        future: [],
        transformBaseline: null,
        saveStatus: { status: 'dirty' } satisfies SaveStatus,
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
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => ({
      ...b,
      style: { ...b.style, penParamOverrides: { ...b.style.penParamOverrides, [key]: value } },
      effects: b.effects.map((e) => e.type === key ? { ...e, amount: value } : e),
    })))),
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
    set((s) => {
      const doc = { ...s.document, customFonts: [...s.document.customFonts, { id, name, dataUrl }] }
      const ids = targetIds(s)
      const next = updateBlocksByIds(markCustomStyle(doc), ids, (b) => ({
        ...b,
        style: { ...b.style, fontId: id },
      }))
      return pushHistory(s, next)
    }),
  applyPartial: (partial) =>
    set((s) => {
      const merged = {
        ...s.document,
        ...partial,
        layout: partial.layout ? { ...s.document.layout, ...partial.layout } : s.document.layout,
        blockTransform: partial.blockTransform
          ? { ...s.document.blockTransform, ...partial.blockTransform }
          : s.document.blockTransform,
        writingMotion: partial.writingMotion
          ? { ...s.document.writingMotion, ...partial.writingMotion }
          : s.document.writingMotion,
      }
      const presetStyle = styleFromDocument(merged)
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        style: { ...b.style, ...presetStyle },
        writingMotion: cloneMotion(merged.writingMotion),
        ...(partial.effects && { effects: cloneEffects(partial.effects) }),
      })))
    }),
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
  setWorkspaceLayout: (workspaceLayout) =>
    set((s) => {
      const cfg = getLayoutConfig(workspaceLayout)
      if (workspaceLayout === 'present') {
        return {
          workspaceLayout,
          canvasFullscreen: true,
          lastNonPresentLayout:
            s.workspaceLayout !== 'present' ? s.workspaceLayout : s.lastNonPresentLayout,
          layoutSuggestion: null,
          activeSection: cfg.defaultSection,
        }
      }
      return {
        workspaceLayout,
        canvasFullscreen: false,
        lastNonPresentLayout: workspaceLayout,
        layoutSuggestion: null,
        activeSection: cfg.defaultSection,
      }
    }),
  setToolsOpen: (toolsOpen) => {
    try {
      localStorage.setItem('azura:shell:tools-open', String(toolsOpen))
    } catch {
      /* ignore */
    }
    set({ toolsOpen })
  },
  setLeftDockOpen: (leftDockOpen) => set({ leftDockOpen }),
  setRightDockOpen: (rightDockOpen) => set({ rightDockOpen }),
  setActiveTool: (activeTool) => set({ activeTool }),
  setLayoutSuggestion: (layoutSuggestion) => set({ layoutSuggestion }),
  setAutoSuggestLayouts: (autoSuggestLayouts) => set({ autoSuggestLayouts }),
  setCalligraphyAdvanced: (calligraphyAdvanced) => set({ calligraphyAdvanced }),
  setCanvasFullscreen: (canvasFullscreen) =>
    set((s) => {
      if (canvasFullscreen) {
        return {
          canvasFullscreen: true,
          workspaceLayout: 'present' as const,
          lastNonPresentLayout:
            s.workspaceLayout !== 'present' ? s.workspaceLayout : s.lastNonPresentLayout,
        }
      }
      const restore = s.lastNonPresentLayout || 'compose'
      return {
        canvasFullscreen: false,
        workspaceLayout: restore === 'present' ? 'compose' : restore,
      }
    }),
  setAnimation: (partial) =>
    set((s) => ({ animation: { ...s.animation, ...partial } })),
  setDiagnosticsView: (glyphCount, lastRenderMs) => set({ glyphCount, lastRenderMs }),
  setWritingMotion: (partial) =>
    set((s) => {
      const activeBlock =
        s.document.blocks.find((b) => b.id === s.document.activeBlockId) ?? s.document.blocks[0]
      const baseMotion = activeBlock?.writingMotion ?? s.document.writingMotion
      const writingMotion = {
        ...baseMotion,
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
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        writingMotion: cloneMotion(writingMotion),
      })))
    }),
  setWritingMotionPreset: (preset) =>
    set((s) => {
      const activeBlock =
        s.document.blocks.find((b) => b.id === s.document.activeBlockId) ?? s.document.blocks[0]
      const baseSeed = activeBlock?.writingMotion.seed ?? s.document.writingMotion.seed
      const writingMotion = applyMotionPreset(
        preset === 'custom' ? 'natural' : preset,
        baseSeed,
      )
      if (preset === 'custom') writingMotion.preset = 'custom'
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        writingMotion: cloneMotion(writingMotion),
      })))
    }),
  randomizeMotionSeed: () =>
    set((s) => {
      const seed = Math.floor(Math.random() * 9998) + 1
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        writingMotion: { ...b.writingMotion, seed },
      })))
    }),
  setEffects: (effects) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => ({
      ...b,
      effects: cloneEffects(effects),
    })))),
  updateEffect: (id, partial) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => ({
      ...b,
      effects: b.effects.map((e) => (e.id === id ? { ...e, ...partial } : e)),
    })))),
  addEffect: (type, amount = 0.4) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => ({
      ...b,
      effects: [...b.effects, { id: nextEffectId(type), type, amount, enabled: true }],
    })))),
  removeEffect: (id) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => ({
      ...b,
      effects: b.effects.filter((e) => e.id !== id),
    })))),
  duplicateEffect: (id) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => {
      const src = b.effects.find((e) => e.id === id)
      if (!src) return b
      const copy = { ...src, id: nextEffectId(src.type) }
      const idx = b.effects.findIndex((e) => e.id === id)
      const effects = [...b.effects]
      effects.splice(idx + 1, 0, copy)
      return { ...b, effects }
    }))),
  reorderEffects: (from, to) =>
    set((s) => pushHistory(s, patchSelectedBlocks(s, (b) => {
      const effects = [...b.effects]
      const [item] = effects.splice(from, 1)
      if (!item) return b
      effects.splice(to, 0, item)
      return { ...b, effects }
    }))),
  applyStyle: (id) =>
    set((s) => {
      const preset = applyStylePreset(s.document, id)
      const presetStyle = styleFromDocument(preset)
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        style: { ...b.style, ...presetStyle },
        writingMotion: cloneMotion(preset.writingMotion),
        effects: cloneEffects(preset.effects),
      })))
    }),
  setDocName: (docName) =>
    set((s) => ({
      document: updateBookMeta(
        { ...s.document, docName },
        { title: docName.replace(/\.wrdoc$/i, '') },
      ),
      saveStatus: { status: 'dirty' } satisfies SaveStatus,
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
    const now = Date.now()
    set({
      document: doc,
      session: sessionFromDocument(doc),
      past: [],
      future: [],
      selectedBlock: true,
      selectedBlockIds: [doc.activeBlockId],
      selectionTarget: 'block',
      saveStatus: { status: 'saved', lastSuccessfulSaveAt: now } satisfies SaveStatus,
      lastSavedAt: now,
      fileSession: { handle: null, suggestedName: 'Untitled.wrdoc' },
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
    const now = Date.now()
    const tags = tpl.tags ?? []
    const suggestCalligraphy =
      tags.includes('poetry') ||
      templateId.includes('poem') ||
      templateId.includes('quote') ||
      templateId.includes('calligraphy')
    set((s) => ({
      document: doc,
      session: sessionFromDocument(doc),
      past: [],
      future: [],
      selectedBlock: true,
      selectedBlockIds: [doc.activeBlockId],
      selectionTarget: 'block' as const,
      saveStatus: { status: 'saved', lastSuccessfulSaveAt: now } satisfies SaveStatus,
      lastSavedAt: now,
      showTemplatePicker: false,
      guidePrefs,
      showGrid: guidePrefs.showGrid,
      showRulers: guidePrefs.showRulers,
      showSafeArea: guidePrefs.showSafeArea,
      showCenterGuides: guidePrefs.showCenterGuides,
      showThirds: guidePrefs.showThirds,
      snapToGrid: guidePrefs.snapToGrid,
      fileSession: { handle: null, suggestedName: 'Untitled.wrdoc' },
      workspaceLayout: suggestCalligraphy ? 'calligraphy' : 'compose',
      lastNonPresentLayout: suggestCalligraphy ? 'calligraphy' : 'compose',
      layoutSuggestion:
        s.autoSuggestLayouts && !suggestCalligraphy ? null : null,
      canvasFullscreen: false,
    }))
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
      const activeBlock =
        s.document.blocks.find((b) => b.id === s.document.activeBlockId) ?? s.document.blocks[0]
      const writer = defaultWriterName(s.document)
      const block = createDefaultTextBlock(id, {
        text: '',
        style: activeBlock ? { ...activeBlock.style } : styleFromDocument(s.document),
        writingMotion: cloneMotion(activeBlock?.writingMotion ?? s.document.writingMotion),
        // New page text starts without effects (F-01).
        effects: [],
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: -2 },
        writer,
      })
      const next = projectBlockOntoDocument(
        {
          ...s.document,
          pages: [
            ...s.document.pages,
            {
              id,
              name: `Page ${s.document.pages.length + 1}`,
              pageNumber: s.document.pages.length + 1,
              locked: false,
              visible: true,
            },
          ],
          blocks: [...s.document.blocks, block],
        },
        block,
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
      const activeBlock = pageBlocks[0] ?? blocks[0]
      if (!activeBlock) return s
      const next = projectBlockOntoDocument(
        { ...s.document, pages, blocks, activePageId },
        activeBlock,
      )
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [activeBlock.id],
      }
    }),
  duplicateActivePage: () =>
    set((s) => {
      const nextDoc = duplicatePage(s.document, s.document.activePageId)
      const newPage = nextDoc.pages.find(
        (p) => !s.document.pages.some((op) => op.id === p.id),
      )
      if (!newPage) return s
      const firstBlock = nextDoc.blocks.find((b) => b.pageId === newPage.id)
      const next = firstBlock
        ? projectBlockOntoDocument({ ...nextDoc, activePageId: newPage.id }, firstBlock)
        : { ...nextDoc, activePageId: newPage.id }
      return {
        ...pushHistory(s, next),
        selectedBlockIds: firstBlock ? [firstBlock.id] : [],
        selectedBlock: Boolean(firstBlock),
      }
    }),
  movePageUp: (pageId) =>
    set((s) => ({ ...pushHistory(s, movePage(s.document, pageId, -1)) })),
  movePageDown: (pageId) =>
    set((s) => ({ ...pushHistory(s, movePage(s.document, pageId, 1)) })),
  reorderPages: (orderedIds) =>
    set((s) => {
      const next = reorderPagesInDoc(s.document, orderedIds)
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  renamePage: (pageId, name) =>
    set((s) => ({ ...pushHistory(s, renamePageInDoc(s.document, pageId, name)) })),
  setPageLocked: (pageId, locked) =>
    set((s) => ({ ...pushHistory(s, setPageLockedInDoc(s.document, pageId, locked)) })),
  setPageVisible: (pageId, visible) =>
    set((s) => ({ ...pushHistory(s, setPageVisibleInDoc(s.document, pageId, visible)) })),
  copySelectedBlocksToPage: (targetPageId) =>
    set((s) => {
      const ids = s.selectedBlockIds.length
        ? s.selectedBlockIds
        : [s.document.activeBlockId]
      return pushHistory(
        s,
        copyBlocksToPage(s.document, s.document.activePageId, targetPageId, ids),
      )
    }),
  setActivePage: (pageId) =>
    set((s) => {
      const page = s.document.pages.find((p) => p.id === pageId)
      if (!page) return s
      // Only activate a block that lives on this page — never fall back to another page.
      const block = s.document.blocks.find((b) => b.pageId === pageId)
      const guidePrefs = resolveGuidePrefs({
        bookSettings: s.document.book?.settings,
        pageOverrides: page.guidesOverrides,
      })
      const nextDoc = block
        ? projectBlockOntoDocument({ ...s.document, activePageId: pageId }, block)
        : { ...s.document, activePageId: pageId }
      const session: EditorSession = {
        ...s.session,
        activePageId: pageId,
        activeBlockId: block?.id ?? s.session.activeBlockId,
        projection: block ? projectionFromBlock(block) : s.session.projection,
      }
      return {
        // Page navigation must not push history or mark dirty.
        document: nextDoc,
        session,
        selectedBlockIds: block ? [block.id] : [],
        selectedBlock: Boolean(block),
        selectionTarget: 'block' as const,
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
      const pageBlocks = s.document.blocks.filter((b) => b.pageId === s.document.activePageId)
      const style = styleFromBookDefaults(s.document)
      const defaultText = style.textDirection === 'rtl' ? 'نص جديد' : 'New text'
      const frameWidth = defaultBlockFrameWidth({
        pageSize: s.document.pageSize,
        orientation: s.document.orientation,
        customPage: s.document.customPage,
        margins: s.document.layout.margins,
      })
      const block = createDefaultTextBlock(s.document.activePageId, {
        text: defaultText,
        style,
        writingMotion: createNeutralWritingMotion(),
        // New text does not inherit effects or style from the selection.
        effects: [],
        blockTransform: {
          xPt: (s.document.layout.margins.left as number) || 24,
          yPt: (s.document.layout.margins.top as number) + pageBlocks.length * 36,
          scale: 1,
          rotationDeg: -2,
          width: frameWidth,
        },
        writer: defaultWriterName(s.document),
      })
      const next = projectBlockOntoDocument(
        { ...s.document, blocks: [...s.document.blocks, block] },
        block,
      )
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [block.id],
        selectedBlock: true,
        selectionTarget: 'block' as const,
        activeSection: 'text',
      }
    }),
  addSignatureBlock: (text = 'Signature', preset = 'simple', opts) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const mode = opts?.mode ?? 'text'
      const block = createSignatureBlock(
        s.document.activePageId,
        mode === 'image' ? '' : text,
        preset,
        undefined,
        {
          writer: defaultWriterName(s.document),
          pageSize: s.document.pageSize,
          orientation: s.document.orientation,
          margins: s.document.layout.margins,
        },
      )
      const stamped =
        mode === 'image'
          ? {
              ...block,
              templateSlot: block.templateSlot ?? 'signature-image',
              blockTransform: {
                ...block.blockTransform,
                width: block.blockTransform.width ?? 160,
                height: block.blockTransform.height ?? 64,
              },
            }
          : block
      const next = projectBlockOntoDocument(
        { ...s.document, blocks: [...s.document.blocks, stamped] },
        stamped,
      )
      return {
        ...pushHistory(s, next),
        selectedBlockIds: [stamped.id],
        selectedBlock: true,
        selectionTarget: 'block' as const,
      }
    }),
  addDateBlock: (opts) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const bookStyle = styleFromBookDefaults(s.document)
      const block = createDateBlock(s.document.activePageId, {
        ...opts,
        style: {
          fontId: bookStyle.fontId,
          penId: bookStyle.penId,
          fontSize: pt(16),
          textDirection: 'ltr',
        },
        writer: defaultWriterName(s.document),
        pageSize: s.document.pageSize,
        orientation: s.document.orientation,
        margins: s.document.layout.margins,
      })
      const next = { ...s.document, blocks: [...s.document.blocks, block], activeBlockId: block.id }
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
      const name = writerName?.trim() || defaultWriterName(s.document)
      const block = createWriterBlock(s.document.activePageId, {
        writerName: name,
        pageSize: s.document.pageSize,
        orientation: s.document.orientation,
        margins: s.document.layout.margins,
      })
      const next = { ...s.document, blocks: [...s.document.blocks, block], activeBlockId: block.id }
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
      const blocks = s.document.blocks.filter((b) => b.id !== blockId)
      const nextBlock =
        blocks.find((b) => b.pageId === s.document.activePageId) ?? blocks[0]!
      return {
        ...pushHistory(s, { ...s.document, blocks, activeBlockId: nextBlock.id }),
        selectedBlockIds: [nextBlock.id],
      }
    }),
  setActiveBlock: (blockId) =>
    set((s) => {
      const block = s.document.blocks.find((b) => b.id === blockId)
      if (!block) return s
      // Project block → roots for UI (doc.text, inspectors). No history.
      const nextDoc = projectBlockOntoDocument(s.document, block)
      const session: EditorSession = {
        ...s.session,
        activeBlockId: blockId,
        activePageId: block.pageId,
        projection: projectionFromBlock(block),
      }
      return {
        document: nextDoc,
        session,
        selectedBlockIds: [blockId],
        selectedBlock: true,
        selectionTarget: 'block' as const,
      }
    }),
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
      const activeBlock = s.document.blocks.find((b) => b.id === activeId)
      if (!activeBlock) return s
      const nextDoc = projectBlockOntoDocument(s.document, activeBlock)
      return {
        document: nextDoc,
        session: {
          ...s.session,
          activeBlockId: activeId,
          activePageId: activeBlock.pageId,
          projection: projectionFromBlock(activeBlock),
        },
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
      const activeId = ids[ids.length - 1]!
      const activeBlock = s.document.blocks.find((b) => b.id === activeId)
      if (!activeBlock) return s
      const nextDoc = projectBlockOntoDocument(s.document, activeBlock)
      return {
        selectedBlockIds: ids,
        selectedBlock: true,
        selectionTarget: 'block' as const,
        editingBlockId: null,
        document: nextDoc,
        session: {
          ...s.session,
          activeBlockId: activeId,
          projection: projectionFromBlock(activeBlock),
        },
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
    set((s) => {
      const block = s.document.blocks.find((b) => b.id === blockId)
      if (!block) return s
      const nextDoc = projectBlockOntoDocument(s.document, block)
      return {
        document: nextDoc,
        session: {
          ...s.session,
          activeBlockId: blockId,
          activePageId: block.pageId,
          projection: projectionFromBlock(block),
        },
        selectedBlockIds: [blockId],
        selectedBlock: true,
        selectionTarget: 'block' as const,
        editingBlockId: blockId,
        canvasFocused: true,
      }
    }),
  exitContentEdit: () => set({ editingBlockId: null }),
  duplicateSelected: () =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const ids = targetIds(s)
      const sources = s.document.blocks.filter((b) => ids.includes(b.id))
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
      const next = {
        ...s.document,
        blocks: [...s.document.blocks, ...clones],
        activeBlockId: clones[clones.length - 1]!.id,
      }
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
      const pageId = s.document.activePageId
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
      const next = {
        ...s.document,
        blocks: [...s.document.blocks, ...clones],
        activeBlockId: clones[clones.length - 1]!.id,
      }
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
      const ids = new Set(targetIds(s))
      const pageId = s.document.activePageId
      let nextBlocks = s.document.blocks.filter((b) => !ids.has(b.id))
      const stillOnPage = nextBlocks.filter((b) => b.pageId === pageId)
      if (stillOnPage.length === 0) {
        const keep = s.document.blocks.find((b) => b.pageId === pageId)
        if (keep) nextBlocks = [...nextBlocks, keep]
      }
      const active = nextBlocks.find((b) => b.pageId === pageId) ?? nextBlocks[0]
      if (!active) return s
      return {
        ...pushHistory(s, { ...s.document, blocks: nextBlocks, activeBlockId: active.id }),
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
      const next = updateBlocksByIds(s.document, ids, (b) => ({ ...b, groupId }))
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
      const selected = s.document.blocks.filter((b) => ids.includes(b.id))
      const groupIds = new Set(
        selected.map((b) => b.groupId).filter((g): g is string => Boolean(g)),
      )
      if (!groupIds.size) return s
      const ungroupIds = blocksOnPage(s.document)
        .filter((b) => b.groupId && groupIds.has(b.groupId))
        .map((b) => b.id)
      const next = updateBlocksByIds(s.document, ungroupIds, (b) => ({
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
      return pushHistory(s, applyStyleToBlocks(
        s.document,
        targetIds(s),
        s.copiedStyle.style,
        s.copiedStyle.writingMotion,
        s.copiedStyle.effects,
      ))
    }),
  applyStyleToSelection: (target = 'selected') =>
    set((s) => {
      const active = s.document.blocks.find((b) => b.id === s.document.activeBlockId)
      if (!active) return s
      return pushHistory(s, applyStyleToBlocks(s.document, targetIds(s, target), active.style))
    }),
  applyMotionToSelection: (target = 'selected', keepUniqueSeeds = true) =>
    set((s) => {
      const active = s.document.blocks.find((b) => b.id === s.document.activeBlockId)
      if (!active) return s
      const ids = targetIds(s, target)
      const next = updateBlocksByIds(s.document, ids, (b) => ({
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
      const active = s.document.blocks.find((b) => b.id === s.document.activeBlockId)
      if (!active) return s
      const ids = targetIds(s, target)
      const source = cloneEffects(active.effects)
      const next = updateBlocksByIds(s.document, ids, (b) => {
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
      const active = s.document.blocks.find((b) => b.id === s.document.activeBlockId)
      if (!active) return s
      const style = cloneStyle(active.style)
      return pushHistory(
        s,
        updateBlocksByIds(s.document, targetIds(s, target), (b) => ({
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
      const active = s.document.blocks.find((b) => b.id === s.document.activeBlockId)
      if (!active) return s
      return pushHistory(
        s,
        applyStyleToBlocks(
          s.document,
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
      const ids = targetIds(s)
      const blocks = s.document.blocks.filter((b) => ids.includes(b.id))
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
      const next = updateBlocksByIds(s.document, ids, (b) => {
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
      const ids = targetIds(s)
      const blocks = s.document.blocks.filter((b) => ids.includes(b.id))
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
          s.document,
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
        s.document,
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
      const next = reorderSelectedLayers(s.document, targetIds(s), 'forward')
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  bringToFront: () =>
    set((s) => {
      const next = reorderSelectedLayers(s.document, targetIds(s), 'front')
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  sendBackward: () =>
    set((s) => {
      const next = reorderSelectedLayers(s.document, targetIds(s), 'backward')
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  sendToBack: () =>
    set((s) => {
      const next = reorderSelectedLayers(s.document, targetIds(s), 'back')
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  nudgeSelected: (dx, dy) =>
    set((s) => {
      if (isPageLocked(s.document)) return s
      const ids = targetIds(s)
      const prefs = s.guidePrefs
      // For nudge, apply grid snap only (smart snap requires AABB context we skip here)
      let ndx = dx
      let ndy = dy
      if (prefs.snapEnabled && prefs.snapToGrid && prefs.gridStepPt > 0) {
        ndx = Math.round(dx / prefs.gridStepPt) * prefs.gridStepPt || dx
        ndy = Math.round(dy / prefs.gridStepPt) * prefs.gridStepPt || dy
      }
      const next = updateBlocksByIds(s.document, ids, (b) => {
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
      pushHistory(s, updateBlocksByIds(s.document, idsForBlockAction(s, blockId), (b) => ({ ...b, locked }))),
    ),
  setBlockVisible: (blockId, visible) =>
    set((s) =>
      pushHistory(s, updateBlocksByIds(s.document, idsForBlockAction(s, blockId), (b) => ({ ...b, visible }))),
    ),
  setBlockWriter: (blockId, writer) =>
    set((s) =>
      pushHistory(
        s,
        updateBlocksByIds(s.document, [blockId], (b) => {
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
      const next = updateBlocksByIds(s.document, [blockId], (b) => {
        if (b.type !== 'date') return b
        return { ...b, ...partial }
      })
      return pushHistory(s, next)
    }),
  updateSignatureBlock: (blockId, partial) =>
    set((s) => {
      const next = updateBlocksByIds(s.document, [blockId], (b) => {
        if (b.type !== 'signature') return b
        return { ...b, ...partial }
      })
      return pushHistory(s, next)
    }),
  setCanvasFocused: (canvasFocused) => set({ canvasFocused }),
  saveMotionProfile: (name) =>
    set((s) => {
      const id = `motion-${Date.now()}`
      const activeBlock =
        s.document.blocks.find((b) => b.id === s.document.activeBlockId) ?? s.document.blocks[0]
      const config = activeBlock?.writingMotion ?? s.document.writingMotion
      return {
        document: {
          ...s.document,
          motionProfiles: [
            ...s.document.motionProfiles,
            { id, name, config: { ...config } },
          ],
        },
      }
    }),
  loadMotionProfile: (id) =>
    set((s) => {
      const profile = s.document.motionProfiles.find((p) => p.id === id)
      if (!profile) return s
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        writingMotion: cloneMotion(profile.config),
      })))
    }),
  saveHandProfile: (name) =>
    set((s) => {
      const activeBlock =
        s.document.blocks.find((b) => b.id === s.document.activeBlockId) ??
        s.document.blocks[0]
      if (!activeBlock) return s
      const profile: WriterHandProfile = {
        id: `hand-${Date.now()}`,
        name,
        motion: cloneMotion(activeBlock.writingMotion),
        pressure: activeBlock.style.penPressure,
        slantDeg: activeBlock.style.writingAngleDeg,
      }
      return {
        document: {
          ...s.document,
          handProfiles: [...(s.document.handProfiles ?? []), profile],
        },
      }
    }),
  applyHandProfile: (id, target) =>
    set((s) => {
      const profile = (s.document.handProfiles ?? []).find((p) => p.id === id)
      if (!profile) return s
      if (target === 'selected') {
        return pushHistory(
          s,
          patchSelectedBlocks(s, (b) => ({
            ...b,
            writingMotion: cloneMotion(profile.motion),
            style: {
              ...b.style,
              penPressure: profile.pressure,
              writingAngleDeg: profile.slantDeg,
            },
          })),
        )
      }
      // 'new-blocks': store the preferred hand profile id in book settings
      return {
        document: {
          ...s.document,
          book: {
            ...s.document.book,
            settings: {
              ...(s.document.book as { settings?: Record<string, unknown> }).settings,
              defaultHandProfileId: id,
            },
          },
        },
      }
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
      const merged = {
        ...s.document,
        ...preset.snapshot,
        text: s.document.text,
        blocks: s.document.blocks,
        stylePresetId: 'custom' as const,
      } as WriterDocument
      const presetStyle = styleFromDocument(merged)
      return pushHistory(s, patchSelectedBlocks(s, (b) => ({
        ...b,
        style: { ...b.style, ...presetStyle },
        writingMotion: merged.writingMotion ? cloneMotion(merged.writingMotion) : b.writingMotion,
        effects: merged.effects ? cloneEffects(merged.effects) : b.effects,
      })))
    }),
  undo: () =>
    set((s) => {
      if (!s.past.length) return s
      const previous = s.past[s.past.length - 1]!
      const activeBlock = previous.blocks.find((b) => b.id === previous.activeBlockId)
      return {
        document: previous,
        session: {
          ...s.session,
          activeBlockId: previous.activeBlockId,
          activePageId: previous.activePageId,
          projection: activeBlock ? projectionFromBlock(activeBlock) : s.session.projection,
        },
        past: s.past.slice(0, -1),
        future: [s.document, ...s.future].slice(0, HISTORY_LIMIT),
        selectedBlockIds: [previous.activeBlockId],
      }
    }),
  redo: () =>
    set((s) => {
      if (!s.future.length) return s
      const next = s.future[0]!
      const activeBlock = next.blocks.find((b) => b.id === next.activeBlockId)
      return {
        document: next,
        session: {
          ...s.session,
          activeBlockId: next.activeBlockId,
          activePageId: next.activePageId,
          projection: activeBlock ? projectionFromBlock(activeBlock) : s.session.projection,
        },
        past: [...s.past, s.document].slice(-HISTORY_LIMIT),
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
    const now = Date.now()
    const suggestedName = document.docName.endsWith('.wrdoc')
      ? document.docName
      : `${document.docName}.wrdoc`
    set({
      document,
      session: sessionFromDocument(document),
      past: [],
      future: [],
      selectedBlock: true,
      selectedBlockIds: [document.activeBlockId],
      selectionTarget: 'block',
      saveStatus: { status: 'saved', lastSuccessfulSaveAt: now } satisfies SaveStatus,
      lastSavedAt: now,
      // Clear any stale FSA handle — callers with a real handle must setFileSession afterward.
      fileSession: { handle: null, suggestedName },
      guidePrefs,
      showGrid: guidePrefs.showGrid,
      showRulers: guidePrefs.showRulers,
      showSafeArea: guidePrefs.showSafeArea,
      showCenterGuides: guidePrefs.showCenterGuides,
      showThirds: guidePrefs.showThirds,
      snapToGrid: guidePrefs.snapToGrid,
    })
  },
  resetBlockToTemplateOrigin: (blockId, mode) =>
    set((s) => {
      const next = resetBlockToTemplateOriginInDoc(s.document, blockId, mode)
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  resetSelectedBlocksToTemplateOrigin: (mode) =>
    set((s) => {
      const ids = targetIds(s)
      const next = ids.reduce(
        (doc, id) => resetBlockToTemplateOriginInDoc(doc, id, mode),
        s.document,
      )
      if (next === s.document) return s
      return pushHistory(s, next)
    }),
  importCsvPages: (rows: CsvNormalizedRow[]) =>
    set((s) => {
      const next = importCsvIntoDocument(s.document, rows)
      return pushHistory(s, next)
    }),
  markUnsaved: () => set({ saveStatus: { status: 'dirty' } satisfies SaveStatus }),
  setSaveStatus: (status) => set({ saveStatus: status }),
  setFileSession: (session) => set({ fileSession: session }),
}))

export { color, opacity, pt }

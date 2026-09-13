/**
 * Store slice type interfaces for useEditorStore.
 *
 * These define the boundary of each slice. Business logic belongs in
 * src/lib/document; slices coordinate application state only.
 *
 * Slice → responsibility:
 *   documentSlice  — document: WriterDocument + document mutation actions
 *   historySlice   — past/future WriterDocument stack + undo/redo
 *   sessionSlice   — EditorSession, zoom, UI flags, saveStatus
 *   animationSlice — Write-preview animation state
 *   renderSlice    — SVG/ink markup, isRendering
 */

import type {
  WriterDocument,
  WriterBlock,
  EditorSession,
  Orientation,
  WritingMotionConfig,
  WritingMotionPreset,
  BlockTransform,
  CopiedBlockStyle,
  DateFormat,
  PageGuidesOverrides,
  SignaturePresetId,
  TextBlockRole,
  WriterHandProfile,
} from '@/lib/document'
import type {
  InkEditorLayer,
} from '@/lib/rendering/RenderContext'
import type { GuideLine, GuidePrefs, SafeAreaConfig } from '@/lib/guides'
import type { PageSizeName } from '@/lib/units'
import type { DocEffectStep } from '@/lib/effects/docEffects'
import type { StylePresetId } from '@/lib/styles/presets'
import type { WrdocFileSession } from '@/lib/persistence/fileHandle'
import type { TemplateCategory } from '@/lib/document/template'

// ---------------------------------------------------------------------------
// SaveStatus — rich structured type (replaces plain string enum)
// ---------------------------------------------------------------------------

/**
 * Rich save status. Never silently falls back to memory.
 *
 * idle    — document just loaded, no changes yet
 * dirty   — unsaved changes exist
 * saving  — write in progress
 * saved   — all changes persisted
 * error   — last write failed (metadata preserved for retry / display)
 */
export type SaveStatus =
  | { status: 'idle' }
  | { status: 'dirty' }
  | { status: 'saving' }
  | { status: 'saved'; lastSuccessfulSaveAt: number }
  | { status: 'error'; message: string; lastSuccessfulSaveAt: number | null }

// ---------------------------------------------------------------------------
// NavSection / selection helpers (shared across slices)
// ---------------------------------------------------------------------------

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

export type SelectionTarget = 'block' | 'paper' | 'page' | 'effect'
export type ApplyTarget = 'selected' | 'all'
export type EffectsApplyMode = 'replace' | 'merge'

// ---------------------------------------------------------------------------
// AnimationState
// ---------------------------------------------------------------------------

export type AnimationState = {
  playing: boolean
  speed: number
  pauseBetweenLines: boolean
  naturalPauses: boolean
  progress: number
  diacriticMode: 'afterLetters' | 'withCharacter'
  diacriticDelay: number
  letterDelay: number
  wordPause: number
  linePause: number
  acceleration: number
  naturalVariation: number
}

// ---------------------------------------------------------------------------
// documentSlice
// ---------------------------------------------------------------------------

export type DocumentSlice = {
  document: WriterDocument
  /** Snapshot before a drag gesture begins — one undo entry per drag. */
  transformBaseline: WriterDocument | null

  setText: (text: string) => void
  setTextDirection: (dir: 'rtl' | 'ltr') => void
  setFontId: (fontId: string) => void
  setPenId: (penId: string) => void
  applyPenEffects: () => void
  applyCalligraphyPack: (id: import('@/lib/styles/calligraphyPacks').CalligraphyPackId) => void
  setPaperId: (paperId: string) => void
  setLayout: (partial: Partial<WriterDocument['layout']>) => void
  beginBlockTransform: () => void
  setBlockTransform: (partial: Partial<BlockTransform>) => void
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
  setDocName: (name: string) => void
  setBookAuthor: (author: string) => void
  newDocument: () => void
  newDocumentFromTemplate: (templateId: string) => void
  saveCurrentAsTemplate: (name: string, description: string, category: TemplateCategory) => void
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
  setTextRole: (role: TextBlockRole) => void
  addDateBlock: (opts?: { date?: string; format?: DateFormat; dateSource?: 'fixed' | 'today' }) => void
  addWriterBlock: (writerName?: string) => void
  removeBlock: (blockId: string) => void
  setActiveBlock: (blockId: string) => void
  selectBlock: (blockId: string, opts?: { additive?: boolean; toggle?: boolean }) => void
  selectAllBlocks: () => void
  clearSelection: () => void
  duplicateSelected: () => void
  copySelected: () => void
  pasteBlocks: () => void
  deleteSelected: () => void
  groupSelected: () => void
  ungroupSelected: () => void
  applyStyleToSelection: (target?: ApplyTarget) => void
  applyMotionToSelection: (target?: ApplyTarget, keepUniqueSeeds?: boolean) => void
  applyEffectsToSelection: (mode?: EffectsApplyMode, target?: ApplyTarget) => void
  applyLayoutToSelection: (target?: ApplyTarget) => void
  applyEverythingToSelection: (target?: ApplyTarget) => void
  alignSelected: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void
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
  saveMotionProfile: (name: string) => void
  loadMotionProfile: (id: string) => void
  /**
   * Capture the active block's motion + pressure + slant as a named hand profile.
   * Persisted in `document.handProfiles`.
   */
  saveHandProfile: (name: string) => void
  /**
   * Apply a saved hand profile to selected blocks or seed future new blocks.
   * `target: 'selected'` — applies motion, pressure, slantDeg to the selection.
   * `target: 'new-blocks'` — stores the id as the default for createBlock.
   */
  applyHandProfile: (id: string, target: 'selected' | 'new-blocks') => void
  saveCustomStyle: (name: string) => void
  loadCustomStyle: (id: string) => void
  replaceDocument: (doc: WriterDocument) => void
  resetBlockToTemplateOrigin: (blockId: string, mode: 'position' | 'style' | 'all') => void
  resetSelectedBlocksToTemplateOrigin: (mode: 'position' | 'style' | 'all') => void
  reorderBlocksOnPage: (orderedIds: string[]) => void
  reorderTextBoxes: (orderedIds: string[]) => void
}

// ---------------------------------------------------------------------------
// historySlice
// ---------------------------------------------------------------------------

/**
 * History records WriterDocument snapshots only.
 * Session state (zoom, selection, guides, saveStatus) is never in history.
 */
export type HistorySlice = {
  past: WriterDocument[]
  future: WriterDocument[]

  undo: () => void
  redo: () => void
}

// ---------------------------------------------------------------------------
// sessionSlice
// ---------------------------------------------------------------------------

export type SessionSlice = {
  /**
   * Active-block projection for UI inspectors.
   * Recomputed by activateBlock; never serialized.
   * Renderer reads WriterDocument + block, not this.
   */
  session: EditorSession

  selectedBlock: boolean
  selectedBlockIds: string[]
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
  guidePrefs: GuidePrefs
  activeSnapLines: GuideLine[]
  canvasFullscreen: boolean
  workspaceLayout: import('@/lib/workspace/layout').WorkspaceLayoutId
  toolsOpen: boolean
  leftDockOpen: boolean
  rightDockOpen: boolean
  activeTool: import('@/lib/workspace/layout').WorkspaceToolId
  lastNonPresentLayout: import('@/lib/workspace/layout').WorkspaceLayoutId
  layoutSuggestion: import('@/lib/workspace/layout').WorkspaceLayoutId | null
  autoSuggestLayouts: boolean
  calligraphyAdvanced: boolean
  lastRenderMs: number
  glyphCount: number
  syncSelectedStyle: boolean
  copiedStyle: CopiedBlockStyle | null
  copiedBlocks: WriterBlock[] | null
  canvasFocused: boolean
  saveStatus: SaveStatus
  lastSavedAt: number | null
  showShortcutsHelp: boolean
  showTemplatePicker: boolean
  /** Retained FSA file handle for in-place Save. Null if opened via fallback or not yet saved. */
  fileSession: WrdocFileSession

  setSelectedBlock: (v: boolean) => void
  setSelectionTarget: (t: SelectionTarget) => void
  setSelectedEffectId: (id: string | null) => void
  setInkBounds: (b: { x: number; y: number; width: number; height: number }) => void
  setBlockBoundsMap: (m: Record<string, { x: number; y: number; width: number; height: number }>) => void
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
  setDiagnosticsView: (glyphCount: number, lastRenderMs: number) => void
  setSyncSelectedStyle: (v: boolean) => void
  copyStyle: () => void
  pasteStyle: () => void
  setEditingBlockId: (id: string | null) => void
  enterContentEdit: (blockId: string) => void
  exitContentEdit: () => void
  setCanvasFocused: (v: boolean) => void
  markUnsaved: () => void
  setSaveStatus: (status: SaveStatus) => void
  setShowShortcutsHelp: (v: boolean) => void
  setShowTemplatePicker: (show: boolean) => void
  setFileSession: (session: WrdocFileSession) => void
}

// ---------------------------------------------------------------------------
// animationSlice
// ---------------------------------------------------------------------------

export type AnimationSlice = {
  animation: AnimationState

  setAnimation: (partial: Partial<AnimationState>) => void
}

// ---------------------------------------------------------------------------
// renderSlice
// ---------------------------------------------------------------------------

export type RenderSlice = {
  svgMarkup: string
  paperMarkup: string
  svgDefsMarkup: string
  inkLayers: InkEditorLayer[]
  isRendering: boolean
  error: string | null

  setSvgMarkup: (markup: string) => void
  setEditorLayers: (layers: { paperMarkup: string; svgDefsMarkup: string; inkLayers: InkEditorLayer[] }) => void
  setRendering: (v: boolean) => void
  setError: (e: string | null) => void
}

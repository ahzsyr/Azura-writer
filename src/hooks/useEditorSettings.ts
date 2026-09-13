'use client'

/**
 * Persists lightweight editor preferences (zoom, activeSection, guide visibility,
 * workspace layout) to localStorage so they survive page reloads.
 *
 * Call once from Workspace. Reads on mount, writes on change.
 */

import { useEffect, useRef } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { readLocal, writeLocal } from '@/lib/persistence'
import {
  DEFAULT_WORKSPACE_LAYOUT,
  isWorkspaceLayoutId,
  type WorkspaceLayoutId,
} from '@/lib/workspace/layout'

const PREFS_KEY = 'azura-writer:editor-prefs'

type PersistedPrefs = {
  zoom?: number
  activeSection?: string
  showGrid?: boolean
  showRulers?: boolean
  showSafeArea?: boolean
  showCenterGuides?: boolean
  showThirds?: boolean
  snapEnabled?: boolean
  workspaceLayout?: string
  toolsOpen?: boolean
  autoSuggestLayouts?: boolean
  calligraphyAdvanced?: boolean
  lastNonPresentLayout?: string
}

function readPersistedPrefs(): PersistedPrefs {
  try {
    const raw = readLocal(PREFS_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as PersistedPrefs
  } catch {
    return {}
  }
}

function readToolsOpenFallback(): boolean {
  try {
    return localStorage.getItem('azura:shell:tools-open') !== 'false'
  } catch {
    return true
  }
}

export function useEditorSettings() {
  const zoom = useEditorStore((s) => s.zoom)
  const setZoom = useEditorStore((s) => s.setZoom)
  const activeSection = useEditorStore((s) => s.activeSection)
  const setActiveSection = useEditorStore((s) => s.setActiveSection)
  const showGrid = useEditorStore((s) => s.showGrid)
  const showRulers = useEditorStore((s) => s.showRulers)
  const showSafeArea = useEditorStore((s) => s.showSafeArea)
  const showCenterGuides = useEditorStore((s) => s.showCenterGuides)
  const showThirds = useEditorStore((s) => s.showThirds)
  const setShowGrid = useEditorStore((s) => s.setShowGrid)
  const setShowRulers = useEditorStore((s) => s.setShowRulers)
  const setShowSafeArea = useEditorStore((s) => s.setShowSafeArea)
  const setShowCenterGuides = useEditorStore((s) => s.setShowCenterGuides)
  const setShowThirds = useEditorStore((s) => s.setShowThirds)
  const guidePrefs = useEditorStore((s) => s.guidePrefs)
  const setSnapEnabled = useEditorStore((s) => s.setSnapEnabled)
  const workspaceLayout = useEditorStore((s) => s.workspaceLayout)
  const setWorkspaceLayout = useEditorStore((s) => s.setWorkspaceLayout)
  const toolsOpen = useEditorStore((s) => s.toolsOpen)
  const setToolsOpen = useEditorStore((s) => s.setToolsOpen)
  const autoSuggestLayouts = useEditorStore((s) => s.autoSuggestLayouts)
  const setAutoSuggestLayouts = useEditorStore((s) => s.setAutoSuggestLayouts)
  const calligraphyAdvanced = useEditorStore((s) => s.calligraphyAdvanced)
  const setCalligraphyAdvanced = useEditorStore((s) => s.setCalligraphyAdvanced)
  const lastNonPresentLayout = useEditorStore((s) => s.lastNonPresentLayout)

  const mounted = useRef(false)

  // Restore preferences on first mount
  useEffect(() => {
    if (mounted.current) return
    mounted.current = true
    const prefs = readPersistedPrefs()
    if (typeof prefs.zoom === 'number' && prefs.zoom > 0) setZoom(prefs.zoom)
    if (prefs.activeSection) {
      setActiveSection(prefs.activeSection as Parameters<typeof setActiveSection>[0])
    }
    if (typeof prefs.showGrid === 'boolean') setShowGrid(prefs.showGrid)
    if (typeof prefs.showRulers === 'boolean') setShowRulers(prefs.showRulers)
    if (typeof prefs.showSafeArea === 'boolean') setShowSafeArea(prefs.showSafeArea)
    if (typeof prefs.showCenterGuides === 'boolean') setShowCenterGuides(prefs.showCenterGuides)
    if (typeof prefs.showThirds === 'boolean') setShowThirds(prefs.showThirds)
    if (typeof prefs.snapEnabled === 'boolean') setSnapEnabled(prefs.snapEnabled)
    const layout: WorkspaceLayoutId = isWorkspaceLayoutId(prefs.workspaceLayout)
      ? prefs.workspaceLayout
      : DEFAULT_WORKSPACE_LAYOUT
    // Don't restore Present on reload — land in last non-present or compose.
    if (layout === 'present') {
      const restore = isWorkspaceLayoutId(prefs.lastNonPresentLayout)
        ? prefs.lastNonPresentLayout
        : DEFAULT_WORKSPACE_LAYOUT
      setWorkspaceLayout(restore === 'present' ? 'compose' : restore)
    } else {
      setWorkspaceLayout(layout)
    }
    if (typeof prefs.toolsOpen === 'boolean') setToolsOpen(prefs.toolsOpen)
    else setToolsOpen(readToolsOpenFallback())
    if (typeof prefs.autoSuggestLayouts === 'boolean') {
      setAutoSuggestLayouts(prefs.autoSuggestLayouts)
    }
    if (typeof prefs.calligraphyAdvanced === 'boolean') {
      setCalligraphyAdvanced(prefs.calligraphyAdvanced)
    }
  }, [
    setZoom,
    setActiveSection,
    setShowGrid,
    setShowRulers,
    setShowSafeArea,
    setShowCenterGuides,
    setShowThirds,
    setSnapEnabled,
    setWorkspaceLayout,
    setToolsOpen,
    setAutoSuggestLayouts,
    setCalligraphyAdvanced,
  ])

  // Persist preferences whenever they change (only after mount to avoid overwriting with defaults)
  useEffect(() => {
    if (!mounted.current) return
    const prefs: PersistedPrefs = {
      zoom,
      activeSection,
      showGrid,
      showRulers,
      showSafeArea,
      showCenterGuides,
      showThirds,
      snapEnabled: guidePrefs.snapEnabled,
      workspaceLayout: workspaceLayout === 'present' ? lastNonPresentLayout : workspaceLayout,
      toolsOpen,
      autoSuggestLayouts,
      calligraphyAdvanced,
      lastNonPresentLayout,
    }
    writeLocal(PREFS_KEY, JSON.stringify(prefs))
  }, [
    zoom,
    activeSection,
    showGrid,
    showRulers,
    showSafeArea,
    showCenterGuides,
    showThirds,
    guidePrefs.snapEnabled,
    workspaceLayout,
    toolsOpen,
    autoSuggestLayouts,
    calligraphyAdvanced,
    lastNonPresentLayout,
  ])
}

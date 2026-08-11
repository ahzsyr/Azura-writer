'use client'

/**
 * Persists lightweight editor preferences (zoom, activeSection, guide visibility)
 * to localStorage so they survive page reloads.
 *
 * Call once from Workspace. Reads on mount, writes on change.
 */

import { useEffect, useRef } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { readLocal, writeLocal } from '@/lib/persistence'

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
  }, [
    setZoom, setActiveSection, setShowGrid, setShowRulers,
    setShowSafeArea, setShowCenterGuides, setShowThirds, setSnapEnabled,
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
    }
    writeLocal(PREFS_KEY, JSON.stringify(prefs))
  }, [zoom, activeSection, showGrid, showRulers, showSafeArea, showCenterGuides, showThirds, guidePrefs.snapEnabled])
}

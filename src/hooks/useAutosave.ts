'use client'

import { useEffect, useRef } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { autosaveDocument } from '@/lib/persistence'

const DEBOUNCE_MS = 1200

/** Debounced local autosave wired to editor dirty state. */
export function useAutosave() {
  const document = useEditorStore((s) => s.document)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const setSaveStatus = useEditorStore((s) => s.setSaveStatus)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enabled = document.book?.settings?.autosaveEnabled !== false

  useEffect(() => {
    if (!enabled) return
    if (saveStatus !== 'unsaved') return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setSaveStatus('saving')
      const result = autosaveDocument(useEditorStore.getState().document)
      if (result.ok) {
        setSaveStatus('saved', Date.now())
      } else {
        setSaveStatus('unsaved')
      }
    }, DEBOUNCE_MS)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [document, saveStatus, enabled, setSaveStatus])
}

'use client'

import { useEffect, useRef } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { autosaveDocumentAsync } from '@/lib/persistence'

const DEBOUNCE_MS = 1200

/** Debounced async autosave (IDB via ProjectRepository) wired to editor dirty state. */
export function useAutosave() {
  const document = useEditorStore((s) => s.document)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const setSaveStatus = useEditorStore((s) => s.setSaveStatus)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enabled = document.book?.settings?.autosaveEnabled !== false

  useEffect(() => {
    if (!enabled) return
    if (saveStatus.status !== 'dirty') return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const snapshot = useEditorStore.getState().document
      setSaveStatus({ status: 'saving' })
      void autosaveDocumentAsync(snapshot).then((result) => {
        if (result.ok) {
          setSaveStatus({ status: 'saved', lastSuccessfulSaveAt: Date.now() })
        } else {
          setSaveStatus({
            status: 'error',
            message: result.error ?? 'Save failed',
            lastSuccessfulSaveAt: null,
          })
        }
      })
    }, DEBOUNCE_MS)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [document, saveStatus, enabled, setSaveStatus])
}

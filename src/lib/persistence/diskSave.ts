/**
 * runDiskSave — single entry point for all disk save operations.
 *
 * Centralises the Save / Save As orchestration so MenuBar, keyboard shortcuts,
 * and ExportDialog all behave identically:
 *
 *  1. Set status → saving
 *  2. Write to disk (FSA overwrite or picker)
 *  3. Adopt the resulting filename into the active document name when it differs
 *  4. Mirror to IndexedDB using the post-rename document snapshot
 *  5. Set status → saved | error; on cancel → dirty
 */

import type { WriterDocument } from '@/lib/document'
import type { SaveStatus } from '@/hooks/slices/types'
import type { WrdocFileSession } from './fileHandle'
import { saveWrdocToDisk } from './fileHandle'
import { autosaveDocumentAsync } from './autosave'

export type RunDiskSaveOpts = {
  doc: WriterDocument
  fileSession: WrdocFileSession
  setSaveStatus: (s: SaveStatus) => void
  setFileSession: (s: WrdocFileSession) => void
  /** Mutates the active document name in the store. May set saveStatus → dirty internally. */
  setDocName: (name: string) => void
  /**
   * Returns the freshest WriterDocument from the store.
   * Called after setDocName so the IDB mirror captures the updated name.
   */
  getLatestDoc: () => WriterDocument
}

/**
 * Orchestrate a disk save for the current document.
 *
 * @param mode  'save'   — overwrite the existing .wrdoc if a handle is held,
 *                         otherwise open the picker to establish one.
 *              'saveAs' — always open the picker; the new file becomes active.
 */
export async function runDiskSave(
  mode: 'save' | 'saveAs',
  opts: RunDiskSaveOpts,
): Promise<void> {
  const { doc, fileSession, setSaveStatus, setFileSession, setDocName, getLatestDoc } = opts

  setSaveStatus({ status: 'saving' })

  const result = await saveWrdocToDisk(doc, fileSession, mode)

  if (!result.ok) {
    if (result.cancelled) {
      setSaveStatus({ status: 'dirty' })
    } else {
      setSaveStatus({ status: 'error', message: result.error, lastSuccessfulSaveAt: null })
    }
    return
  }

  // Update file association in the session store.
  setFileSession(result.session)

  // Adopt the picker/handle filename as docName when it differs.
  // setDocName will mark the doc dirty internally; we override that below.
  const adoptedName = result.session.suggestedName
  if (adoptedName && adoptedName !== doc.docName) {
    setDocName(adoptedName)
  }

  // Re-assert saving status to override any dirty flag set by setDocName.
  // React 18 batches these synchronous set calls, so the UI only sees 'saving'.
  setSaveStatus({ status: 'saving' })

  // Mirror to IndexedDB using the post-rename document so IDB stays in sync.
  const latestDoc = getLatestDoc()
  const idb = await autosaveDocumentAsync(latestDoc)
  setSaveStatus(
    idb.ok
      ? { status: 'saved', lastSuccessfulSaveAt: Date.now() }
      : { status: 'error', message: idb.error ?? 'IDB mirror failed', lastSuccessfulSaveAt: null },
  )
}

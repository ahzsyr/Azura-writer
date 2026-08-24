/**
 * File System Access API helpers for .wrdoc Save / Save As / Open.
 *
 * Phase E0 — FSA-based .wrdoc file handling.
 *
 * Behavioral contract:
 *   Save  + retained handle → request permission → overwrite in place (no download)
 *   Save  + no handle       → showSaveFilePicker → keep handle (if FSA available)
 *   Save As                 → always showSaveFilePicker; store new handle
 *   Open  via FSA picker    → retain writable handle for future Save
 *   Open  via <input>       → null handle; Save will picker on next save
 *   FSA unavailable         → downloadBlob only as last resort
 *
 * The FileSystemFileHandle is never serialized into WriterDocument.
 * It lives only in the session store.
 */

import type { WriterDocument } from '@/lib/document'
import { serializeWriterFile, toWriterFile } from '@/lib/document'
import { downloadBlob } from '@/lib/export'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type WrdocFileSession = {
  /** Retained handle from the last FSA Save/SaveAs/Open. Null if opened via fallback. */
  handle: FileSystemFileHandle | null
  /** Filename used for picker suggestedName and downloadBlob fallback. */
  suggestedName: string
}

export type FileSaveResult =
  | { ok: true; session: WrdocFileSession }
  | { ok: false; error: string; cancelled?: boolean }

export type FileOpenResult =
  | { ok: true; text: string; session: WrdocFileSession }
  | { ok: false; error: string; cancelled?: boolean }

// ---------------------------------------------------------------------------
// Feature detection
// ---------------------------------------------------------------------------

type FsaWindow = Window & {
  showSaveFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle>
  showOpenFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle[]>
}

/** FSA permission methods are missing from default TS DOM typings. */
type FsaFileHandle = FileSystemFileHandle & {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>
}

function getFsaWindow(): FsaWindow | null {
  if (typeof window === 'undefined') return null
  return window as FsaWindow
}

function fsaAvailable(): boolean {
  return typeof getFsaWindow()?.showSaveFilePicker === 'function'
}

function fsaOpenAvailable(): boolean {
  return typeof getFsaWindow()?.showOpenFilePicker === 'function'
}

const WRDOC_TYPES = [
  {
    description: 'AZURA Writer Document',
    accept: { 'application/json': ['.wrdoc'] as `.${string}`[] },
  },
]

// ---------------------------------------------------------------------------
// Permission helpers
// ---------------------------------------------------------------------------

/**
 * Ensure the handle has readwrite permission, requesting it if needed.
 * Returns true if permission is granted.
 */
async function ensureWritePermission(handle: FileSystemFileHandle): Promise<boolean> {
  const fsa = handle as FsaFileHandle
  try {
    if (typeof fsa.queryPermission === 'function') {
      const state = await fsa.queryPermission({ mode: 'readwrite' })
      if (state === 'granted') return true
    }
    if (typeof fsa.requestPermission === 'function') {
      const requested = await fsa.requestPermission({ mode: 'readwrite' })
      return requested === 'granted'
    }
    // Older environments without permission APIs — try createWritable anyway.
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// saveWrdocToDisk
// ---------------------------------------------------------------------------

/**
 * Save the document to disk using FSA (overwrite) or downloadBlob fallback.
 *
 * Priority:
 *  1. Overwrite via retained handle (after verifying/requesting permission).
 *  2. showSaveFilePicker if FSA is available (never downloadBlob when FSA exists).
 *  3. downloadBlob only for browsers without showSaveFilePicker.
 *
 * @param doc     The document to save.
 * @param session Current file session (handle + suggestedName).
 * @param mode    'save' = overwrite if handle exists; 'saveAs' = always pick.
 */
export async function saveWrdocToDisk(
  doc: WriterDocument,
  session: WrdocFileSession,
  mode: 'save' | 'saveAs',
): Promise<FileSaveResult> {
  const content = serializeWriterFile(toWriterFile(doc))
  const fallbackFilename = doc.docName.endsWith('.wrdoc') ? doc.docName : `${doc.docName}.wrdoc`
  const win = getFsaWindow()

  // -- 1. FSA overwrite path --
  if (mode === 'save' && session.handle !== null) {
    const permitted = await ensureWritePermission(session.handle)
    if (permitted) {
      try {
        const writable = await session.handle.createWritable()
        await writable.write(content)
        await writable.close()
        // Use the handle's own name (the actual file on disk) as the canonical suggestedName.
        const savedName = session.handle.name.endsWith('.wrdoc')
          ? session.handle.name
          : `${session.handle.name}.wrdoc`
        return { ok: true, session: { ...session, suggestedName: savedName } }
      } catch (err) {
        console.warn('[fileHandle] Handle write failed, falling through to picker:', err)
        // fall through to picker — never to download
      }
    } else {
      console.warn('[fileHandle] Write permission denied, falling through to picker')
      // fall through to picker — never to download
    }
  }

  // -- 2. FSA picker path (Save As, first Save, or stale/denied handle) --
  if (win?.showSaveFilePicker) {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: session.handle?.name ?? fallbackFilename,
        types: WRDOC_TYPES,
        // startIn helps the picker open next to the existing file when available
        ...(session.handle ? { startIn: session.handle } : {}),
      })
      const writable = await handle.createWritable()
      await writable.write(content)
      await writable.close()
      // Adopt the picker's chosen name as the canonical session filename.
      const pickedName = handle.name.endsWith('.wrdoc') ? handle.name : `${handle.name}.wrdoc`
      return { ok: true, session: { handle, suggestedName: pickedName } }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: false, error: 'Cancelled', cancelled: true }
      }
      // Unexpected picker error while FSA is available — do not download.
      const msg = err instanceof Error ? err.message : 'Picker failed'
      console.warn('[fileHandle] showSaveFilePicker failed unexpectedly:', err)
      return { ok: false, error: msg }
    }
  }

  // -- 3. Last-resort fallback: browser download (no FSA support) --
  const blob = new Blob([content], { type: 'application/json' })
  downloadBlob(blob, fallbackFilename)
  return { ok: true, session: { handle: null, suggestedName: fallbackFilename } }
}

// ---------------------------------------------------------------------------
// openWrdocFromDisk
// ---------------------------------------------------------------------------

/**
 * Open a .wrdoc file using the FSA picker (retains a writable handle for Save)
 * or signals the caller to fall back to a hidden <input type="file">.
 *
 * Returns:
 *   ok: true  → text + session with handle (FSA) or null handle (input fallback)
 *   ok: false → caller should trigger its file input, unless cancelled: true
 */
export async function openWrdocFromDisk(): Promise<FileOpenResult> {
  const win = getFsaWindow()
  if (win?.showOpenFilePicker) {
    try {
      const [handle] = await win.showOpenFilePicker({
        types: WRDOC_TYPES,
        multiple: false,
      })
      const file = await handle.getFile()
      const text = await file.text()
      return { ok: true, text, session: { handle, suggestedName: file.name } }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: false, error: 'Cancelled', cancelled: true }
      }
      // FSA open failed — fall through to <input> picker.
      console.warn('[fileHandle] showOpenFilePicker failed, falling back to <input>:', err)
    }
  }

  // Signal the caller to trigger its hidden file input.
  // The caller's onChange handler must call setFileSession({ handle: null, … })
  // to clear any stale handle from the previous document.
  return { ok: false, error: 'Use file input', cancelled: false }
}

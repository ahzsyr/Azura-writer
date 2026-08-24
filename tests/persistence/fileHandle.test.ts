import { describe, expect, it, vi, beforeEach } from 'vitest'
import { saveWrdocToDisk, openWrdocFromDisk } from '@/lib/persistence/fileHandle'
import { createDefaultDocument } from '@/lib/document'

// Mock downloadBlob so we don't need a DOM anchor element in tests.
vi.mock('@/lib/export', () => ({
  downloadBlob: vi.fn(),
}))

const emptySession = () => ({ handle: null, suggestedName: 'test.wrdoc' })

describe('saveWrdocToDisk', () => {
  beforeEach(() => {
    // Remove any FSA globals so fallback path is exercised by default.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (globalThis as any).showSaveFilePicker
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (globalThis as any).showOpenFilePicker
  })

  it('falls back to downloadBlob when FSA is unavailable', async () => {
    const { downloadBlob } = await import('@/lib/export')
    const doc = createDefaultDocument()
    const result = await saveWrdocToDisk(doc, emptySession(), 'save')
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.session.handle).toBeNull()
    expect(downloadBlob).toHaveBeenCalledOnce()
  })

  it('returns the suggested filename from docName', async () => {
    const doc = { ...createDefaultDocument(), docName: 'MyCalligraphy' }
    const result = await saveWrdocToDisk(doc, emptySession(), 'save')
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.session.suggestedName).toBe('MyCalligraphy.wrdoc')
  })

  it('does not append .wrdoc if docName already has it', async () => {
    const doc = { ...createDefaultDocument(), docName: 'Doc.wrdoc' }
    const result = await saveWrdocToDisk(doc, emptySession(), 'save')
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.session.suggestedName).toBe('Doc.wrdoc')
  })

  it('overwrites via retained handle without calling downloadBlob', async () => {
    const { downloadBlob } = await import('@/lib/export')
    vi.mocked(downloadBlob).mockClear()

    const writeFn = vi.fn()
    const closeFn = vi.fn()
    const fakeHandle = makeFakeHandle({ writeFn, closeFn })

    const doc = createDefaultDocument()
    const session = { handle: fakeHandle, suggestedName: 'saved.wrdoc' }
    const result = await saveWrdocToDisk(doc, session, 'save')

    expect(result.ok).toBe(true)
    expect(writeFn).toHaveBeenCalledOnce()
    expect(closeFn).toHaveBeenCalledOnce()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('requests permission before writing when queryPermission is "prompt"', async () => {
    const writeFn = vi.fn()
    const closeFn = vi.fn()
    const requestPermission = vi.fn(async () => 'granted' as PermissionState)
    const fakeHandle = makeFakeHandle({
      writeFn,
      closeFn,
      queryPermission: async () => 'prompt' as PermissionState,
      requestPermission,
    })

    const doc = createDefaultDocument()
    const session = { handle: fakeHandle, suggestedName: 'saved.wrdoc' }
    const result = await saveWrdocToDisk(doc, session, 'save')

    expect(result.ok).toBe(true)
    expect(requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' })
    expect(writeFn).toHaveBeenCalledOnce()
  })

  it('falls through to FSA picker when permission is denied, not downloadBlob', async () => {
    const { downloadBlob } = await import('@/lib/export')
    vi.mocked(downloadBlob).mockClear()

    const fakeHandle = makeFakeHandle({
      queryPermission: async () => 'denied' as PermissionState,
      requestPermission: async () => 'denied' as PermissionState,
    })

    // Simulate FSA available but picker cancelled (so we can verify downloadBlob is NOT called).
    const pickerAbort = new DOMException('Cancelled', 'AbortError')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(globalThis as any).showSaveFilePicker = vi.fn().mockRejectedValue(pickerAbort)

    const doc = createDefaultDocument()
    const session = { handle: fakeHandle, suggestedName: 'saved.wrdoc' }
    const result = await saveWrdocToDisk(doc, session, 'save')

    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.cancelled).toBe(true)
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('falls through to FSA picker on createWritable error, not downloadBlob', async () => {
    const { downloadBlob } = await import('@/lib/export')
    vi.mocked(downloadBlob).mockClear()

    const fakeHandle = makeFakeHandle({
      createWritableFn: vi.fn().mockRejectedValue(new Error('disk error')),
    })

    const pickerAbort = new DOMException('Cancelled', 'AbortError')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(globalThis as any).showSaveFilePicker = vi.fn().mockRejectedValue(pickerAbort)

    const doc = createDefaultDocument()
    const session = { handle: fakeHandle, suggestedName: 'saved.wrdoc' }
    const result = await saveWrdocToDisk(doc, session, 'save')

    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.cancelled).toBe(true)
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('calls FSA picker with startIn handle on stale-handle retry', async () => {
    const fakeHandle = makeFakeHandle({
      createWritableFn: vi.fn().mockRejectedValue(new Error('stale')),
    })

    const pickerWriteFn = vi.fn()
    const pickerCloseFn = vi.fn()
    const newHandle = makeFakeHandle({ writeFn: pickerWriteFn, closeFn: pickerCloseFn })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pickerFn = vi.fn().mockResolvedValue(newHandle)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(globalThis as any).showSaveFilePicker = pickerFn

    const doc = createDefaultDocument()
    const session = { handle: fakeHandle, suggestedName: 'Ali-Book.wrdoc' }
    const result = await saveWrdocToDisk(doc, session, 'save')

    expect(result.ok).toBe(true)
    const opts = pickerFn.mock.calls[0]?.[0] as Record<string, unknown> | undefined
    expect(opts?.startIn).toBe(fakeHandle)
    expect(pickerWriteFn).toHaveBeenCalledOnce()
    expect(pickerCloseFn).toHaveBeenCalledOnce()
  })
})

describe('openWrdocFromDisk (no FSA)', () => {
  it('returns fallback "Use file input" error when FSA unavailable', async () => {
    const result = await openWrdocFromDisk()
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.cancelled).toBe(false)
  })
})

describe('saveWrdocToDisk — Save As', () => {
  beforeEach(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (globalThis as any).showSaveFilePicker
  })

  it('saveAs always opens picker even when a retained handle exists', async () => {
    const { downloadBlob } = await import('@/lib/export')
    vi.mocked(downloadBlob).mockClear()

    const existingHandle = makeFakeHandle()
    const newWriteFn = vi.fn()
    const newCloseFn = vi.fn()
    const newHandle = makeFakeHandle({ writeFn: newWriteFn, closeFn: newCloseFn, name: 'new-file.wrdoc' })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(globalThis as any).showSaveFilePicker = vi.fn().mockResolvedValue(newHandle)

    const doc = createDefaultDocument()
    const session = { handle: existingHandle, suggestedName: 'existing.wrdoc' }
    const result = await saveWrdocToDisk(doc, session, 'saveAs')

    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    // Must have written to the NEW handle, not the existing one.
    expect(newWriteFn).toHaveBeenCalledOnce()
    expect(newCloseFn).toHaveBeenCalledOnce()
    // Returned session must carry the new handle and its filename.
    expect(result.session.handle).toBe(newHandle)
    expect(result.session.suggestedName).toBe('new-file.wrdoc')
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('saveAs with no prior handle → opens picker (not download) when FSA available', async () => {
    const { downloadBlob } = await import('@/lib/export')
    vi.mocked(downloadBlob).mockClear()

    const writeFn = vi.fn()
    const closeFn = vi.fn()
    const pickedHandle = makeFakeHandle({ writeFn, closeFn, name: 'calligraphy.wrdoc' })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(globalThis as any).showSaveFilePicker = vi.fn().mockResolvedValue(pickedHandle)

    const doc = createDefaultDocument()
    const result = await saveWrdocToDisk(doc, { handle: null, suggestedName: 'doc.wrdoc' }, 'saveAs')

    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.session.handle).toBe(pickedHandle)
    expect(result.session.suggestedName).toBe('calligraphy.wrdoc')
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('picker success adopts handle.name as suggestedName, not the pre-save docName', async () => {
    const pickedHandle = makeFakeHandle({ name: 'user-chosen-name.wrdoc' })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(globalThis as any).showSaveFilePicker = vi.fn().mockResolvedValue(pickedHandle)

    const doc = { ...createDefaultDocument(), docName: 'OldName.wrdoc' }
    const result = await saveWrdocToDisk(doc, { handle: null, suggestedName: 'OldName.wrdoc' }, 'save')

    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.session.suggestedName).toBe('user-chosen-name.wrdoc')
  })

  it('non-abort picker failure with FSA present returns error and never downloads', async () => {
    const { downloadBlob } = await import('@/lib/export')
    vi.mocked(downloadBlob).mockClear()

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(globalThis as any).showSaveFilePicker = vi.fn().mockRejectedValue(new Error('disk full'))

    const doc = createDefaultDocument()
    const result = await saveWrdocToDisk(doc, { handle: null, suggestedName: 'doc.wrdoc' }, 'save')

    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.cancelled).toBeFalsy()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('overwrite path returns handle.name as suggestedName', async () => {
    const handle = makeFakeHandle({ name: 'on-disk-name.wrdoc' })
    const doc = { ...createDefaultDocument(), docName: 'InMemoryName.wrdoc' }
    const session = { handle, suggestedName: 'on-disk-name.wrdoc' }
    const result = await saveWrdocToDisk(doc, session, 'save')

    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.session.suggestedName).toBe('on-disk-name.wrdoc')
  })
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeFakeHandle(opts: {
  writeFn?: ReturnType<typeof vi.fn>
  closeFn?: ReturnType<typeof vi.fn>
  createWritableFn?: ReturnType<typeof vi.fn>
  queryPermission?: () => Promise<PermissionState>
  requestPermission?: () => Promise<PermissionState>
  name?: string
} = {}): FileSystemFileHandle {
  const writeFn = opts.writeFn ?? vi.fn()
  const closeFn = opts.closeFn ?? vi.fn()
  const createWritableFn =
    opts.createWritableFn ??
    vi.fn(async () => ({
      write: writeFn,
      close: closeFn,
      seek: vi.fn(),
      truncate: vi.fn(),
      getWriter: vi.fn(),
      abort: vi.fn(),
      locked: false,
      ready: Promise.resolve(undefined),
      closed: Promise.resolve(undefined),
      desiredSize: null,
    }))

  return {
    kind: 'file',
    name: opts.name ?? 'saved.wrdoc',
    isFile: true,
    isSameEntry: async () => false,
    queryPermission: opts.queryPermission ?? (async () => 'granted' as PermissionState),
    requestPermission: opts.requestPermission ?? (async () => 'granted' as PermissionState),
    createWritable: createWritableFn,
    getFile: vi.fn(),
    remove: vi.fn(),
  } as unknown as FileSystemFileHandle
}

/**
 * Serialization: WriterDocument ↔ .wrdoc JSON.
 *
 * toWriterFile: produces a v4 WriterFile with root projection fields stripped.
 * parseWriterFile: accepts v1–v4, runs migration pipeline, returns fully hydrated doc.
 * serializeWriterFile: JSON.stringify a WriterFile for disk/export.
 */
import { touchBookModified, createDefaultBookMeta } from './book'
import { migrateDocument, migrateV1ToV2, migrateV2ToV3, migrateV3ToV4 } from './migrate'
import type { WriterDocument, WriterFile } from './types'

// ---------------------------------------------------------------------------
// Projection fields stripped in v4 serialization
// ---------------------------------------------------------------------------

type V4SerializedDocument = Omit<
  WriterDocument,
  | 'text'
  | 'textDirection'
  | 'fontId'
  | 'penId'
  | 'penParamOverrides'
  | 'effects'
  | 'writingMotion'
  | 'blockTransform'
  | 'stylePresetId'
> & {
  layout: Omit<
    WriterDocument['layout'],
    | 'fontSize'
    | 'letterSpacing'
    | 'lineSpacing'
    | 'penPressure'
    | 'inkColor'
    | 'opacity'
    | 'arabicMarks'
    | 'seed'
    | 'randomness'
    | 'writingSpeed'
  >
}

function stripProjectionFields(doc: WriterDocument): V4SerializedDocument {
  const {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    text: _text,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    textDirection: _textDirection,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    fontId: _fontId,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    penId: _penId,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    penParamOverrides: _penParamOverrides,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    effects: _effects,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    writingMotion: _writingMotion,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    blockTransform: _blockTransform,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    stylePresetId: _stylePresetId,
    ...docRest
  } = doc

  const {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    fontSize: _fontSize,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    letterSpacing: _letterSpacing,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    lineSpacing: _lineSpacing,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    penPressure: _penPressure,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    inkColor: _inkColor,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    opacity: _opacity,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    arabicMarks: _arabicMarks,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    seed: _seed,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    randomness: _randomness,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    writingSpeed: _writingSpeed,
    ...layoutRest
  } = doc.layout

  return { ...docRest, layout: layoutRest as V4SerializedDocument['layout'] }
}

// ---------------------------------------------------------------------------
// toWriterFile — always writes v4
// ---------------------------------------------------------------------------

export function toWriterFile(document: WriterDocument): WriterFile {
  let touched: WriterDocument = {
    ...document,
    book: touchBookModified(
      document.book ?? createDefaultBookMeta({ title: document.docName }),
    ),
    docName: document.docName,
  }

  // Keep title in sync with docName for UX
  if (!touched.book.title || touched.book.title === 'Untitled') {
    touched = {
      ...touched,
      book: {
        ...touched.book,
        title: touched.docName.replace(/\.wrdoc$/i, '') || 'Untitled',
      },
    }
  }

  return {
    version: 4,
    kind: 'application/x-writer-document',
    document: stripProjectionFields(touched) as WriterDocument,
  }
}

// ---------------------------------------------------------------------------
// parseWriterFile — v1–v4 → fully hydrated v4 doc
// ---------------------------------------------------------------------------

export function parseWriterFile(json: string): WriterFile {
  const parsed = JSON.parse(json) as { version?: unknown; kind?: unknown; document?: unknown }
  if (
    parsed.kind !== 'application/x-writer-document' ||
    !parsed.document ||
    typeof parsed.document !== 'object'
  ) {
    throw new Error('Unsupported Writer document format')
  }

  const version = Number(parsed.version)
  if (version < 1 || version > 4 || !Number.isInteger(version)) {
    throw new Error(`Unsupported .wrdoc version: ${String(parsed.version)}`)
  }

  const raw = parsed as { version: 1 | 2 | 3 | 4; kind: 'application/x-writer-document'; document: WriterDocument }

  if (version === 4) {
    // v4: no projection fields — migration rehydrates them from blocks
    const doc = migrateDocument(raw.document)
    return { version: 4, kind: 'application/x-writer-document', document: doc }
  }

  // v1/v2/v3: run full migration pipeline → result is always v4
  return migrateV3ToV4(migrateV2ToV3(migrateV1ToV2({ ...raw, version: 1 })))
}

// ---------------------------------------------------------------------------
// serializeWriterFile
// ---------------------------------------------------------------------------

export function serializeWriterFile(file: WriterFile): string {
  return JSON.stringify(
    { ...file, version: 4, document: stripProjectionFields(file.document) },
    null,
    2,
  )
}

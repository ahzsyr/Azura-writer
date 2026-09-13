/**
 * Default document creator.
 * All "normalize" and "clone" utilities live in blocks.ts to avoid circular deps.
 */
import { color, opacity, pt } from '@/lib/units'
import { createDefaultBookMeta } from './book'
import { normalizeDocumentPage } from './pages'
import {
  cloneEffects,
  cloneMotion,
  cloneStyle,
  createDefaultArabicMarks,
  createNeutralWritingMotion,
  createTextBlockStyle,
} from './blocks'
import { defaultBlockFrameWidth } from './transform'
import type {
  BlockTransform,
  LayoutSettings,
  WriterDocument,
  WriterTextBlock,
  WritingMotionConfig,
} from './types'

export function createDefaultDocument(): WriterDocument {
  const pageId = 'page-1'
  const blockId = 'block-1'
  const sample =
    'مرحباً بكم في محاكي الخط اليدوي.\nاكتب نصاً عربياً هنا ليظهر بخط يشبه الكتابة اليدوية.'
  const style = createTextBlockStyle({
    fontId: 'amiri',
    fontSize: pt(18),
    penId: 'fountain',
    inkColor: color('#1a3a6b'),
    textDirection: 'rtl',
    writingAngleDeg: -2,
  })
  const writingMotion: WritingMotionConfig = createNeutralWritingMotion()
  // New documents start without effects — users opt in explicitly.
  const effects: WriterDocument['effects'] = []
  const layout: LayoutSettings = {
    fontSize: pt(18),
    letterSpacing: pt(0),
    lineSpacing: 1.6,
    margins: { top: pt(48), right: pt(48), bottom: pt(48), left: pt(48) },
    paperPadding: pt(12),
    rotationDeg: 0,
    opacity: opacity(1),
    inkColor: color('#1a3a6b'),
    arabicMarks: createDefaultArabicMarks(),
    randomness: 0.35,
    seed: 42,
    penPressure: 0.75,
    writingSpeed: 0.5,
    alignment: 'start',
  }
  const frameWidth = defaultBlockFrameWidth({
    pageSize: 'A4',
    orientation: 'portrait',
    margins: layout.margins,
  })
  const blockTransform: BlockTransform = {
    xPt: layout.margins.left as number,
    yPt: layout.margins.top as number,
    scale: 1,
    rotationDeg: -2,
    width: frameWidth,
  }
  const book = createDefaultBookMeta({
    title: 'Untitled',
    author: 'Writer',
    defaults: {
      pageSize: 'A4',
      orientation: 'portrait',
      fontId: 'amiri',
      penId: 'fountain',
      paperId: 'lined',
      writerName: 'Writer',
    },
  })
  const block: WriterTextBlock = {
    id: blockId,
    type: 'text',
    role: 'paragraph',
    text: sample,
    pageId,
    blockTransform: { ...blockTransform },
    style: cloneStyle(style),
    writingMotion: cloneMotion(writingMotion),
    effects: cloneEffects(effects),
    locked: false,
    visible: true,
    zIndex: 0,
    writer: book.defaults.writerName,
  }
  return {
    docName: 'Untitled.wrdoc',
    book,
    text: sample,
    textDirection: 'rtl',
    fontId: 'amiri',
    customFonts: [],
    penId: 'fountain',
    penParamOverrides: {},
    effects: cloneEffects(effects),
    paperId: 'lined',
    paperOverrides: {},
    uploadedPaperUrl: null,
    layout,
    blockTransform: { ...blockTransform },
    writingMotion: cloneMotion(writingMotion),
    stylePresetId: 'natural',
    pageSize: 'A4',
    orientation: 'portrait',
    customPage: { widthPt: 1080, heightPt: 1080 },
    blocks: [block],
    pages: [normalizeDocumentPage({ id: pageId, name: 'Page 1', pageNumber: 1 }, 0)],
    activePageId: pageId,
    activeBlockId: blockId,
    motionProfiles: [],
    stylePresets: [],
    writingOrder: 'document',
  }
}

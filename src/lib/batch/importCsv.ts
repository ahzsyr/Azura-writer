/**
 * CSV import — Phase E3.
 *
 * Appends CSV rows as new pages into the current WriterDocument.
 * Returns a new document (immutable update) — does not mutate the input.
 * This is the document mutation that the store will push to history.
 */

import type { WriterDocument } from '@/lib/document/types'
import { parseCsvToRows, type CsvNormalizedRow, type CsvParseResult } from './csvParse'
import { createPageFromRow } from './pageFactory'

/**
 * Parse CSV text and append one page per row to `doc`.
 * Returns the new document (immutable) and any parsing errors.
 */
export function importCsvTextIntoDocument(
  doc: WriterDocument,
  csvText: string,
): { document: WriterDocument; errors: CsvParseResult['errors'] } {
  const { rows, errors } = parseCsvToRows(csvText)
  return { document: importCsvIntoDocument(doc, rows), errors }
}

/**
 * Append pre-parsed rows as new pages into `doc`.
 * Returns a new WriterDocument (immutable).
 */
export function importCsvIntoDocument(
  doc: WriterDocument,
  rows: CsvNormalizedRow[],
): WriterDocument {
  if (rows.length === 0) return doc

  const idPrefix = `csv-${Date.now()}`
  const newPages = [...doc.pages]
  const newBlocks = [...doc.blocks]

  for (const row of rows) {
    const { page, block } = createPageFromRow(row, { templateDoc: doc, idPrefix })
    newPages.push(page)
    newBlocks.push(block)
  }

  return {
    ...doc,
    pages: newPages,
    blocks: newBlocks,
  }
}

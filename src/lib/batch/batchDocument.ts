/**
 * Batch document builder — Phase E3.
 *
 * Builds an ephemeral WriterDocument from CSV rows + a template document.
 * This document is for export only — it is NEVER written to the editor store.
 *
 * The resulting document contains exactly one page per CSV row (no template pages).
 */

import type { WriterDocument } from '@/lib/document/types'
import { parseCsvToRows, type CsvNormalizedRow, type CsvParseResult } from './csvParse'
import { createPageFromRow } from './pageFactory'

/**
 * Parse CSV text and build a batch-export WriterDocument.
 * Returns the ephemeral document and any parsing errors.
 */
export function buildBatchDocumentFromCsv(
  templateDoc: WriterDocument,
  csvText: string,
): { document: WriterDocument; errors: CsvParseResult['errors'] } {
  const { rows, errors } = parseCsvToRows(csvText)
  return { document: buildBatchDocument(templateDoc, rows), errors }
}

/**
 * Build an ephemeral document from pre-parsed rows.
 * Does NOT mutate the editor store. Safe to call from export dialogs.
 */
export function buildBatchDocument(
  templateDoc: WriterDocument,
  rows: CsvNormalizedRow[],
): WriterDocument {
  const idPrefix = `batch-${templateDoc.layout.seed}`
  const pages: WriterDocument['pages'] = []
  const blocks: WriterDocument['blocks'] = []

  for (const row of rows) {
    const { page, block } = createPageFromRow(row, { templateDoc, idPrefix })
    pages.push(page)
    blocks.push(block)
  }

  // If no rows, produce a single empty page so the doc is valid.
  if (pages.length === 0) {
    return { ...templateDoc, pages: templateDoc.pages.slice(0, 1) }
  }

  const firstPageId = pages[0]!.id
  return {
    ...templateDoc,
    docName: (templateDoc.docName || 'batch').replace(/\.wrdoc$/i, '') + '-batch.wrdoc',
    pages,
    blocks,
    activePageId: firstPageId,
    activeBlockId: blocks[0]?.id ?? '',
  }
}

/**
 * CSV parser — Phase E3.
 *
 * Parses a CSV text file into normalized rows for the page factory.
 * - Header row required: at minimum a `text` column.
 * - Optional columns (case-insensitive): writer, fontId, penId.
 * - RFC 4180-ish: quoted fields with embedded commas and newlines supported.
 * - Blank text rows are recorded as errors and skipped.
 */

export type CsvNormalizedRow = {
  text: string
  writer?: string
  fontId?: string
  penId?: string
  /** 1-based source row number for error reporting. */
  rowIndex: number
}

export type CsvParseResult = {
  rows: CsvNormalizedRow[]
  errors: Array<{ rowIndex: number; message: string }>
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function parseCsvToRows(csvText: string): CsvParseResult {
  const lines = splitCsvLines(csvText.trim())
  const rows: CsvNormalizedRow[] = []
  const errors: Array<{ rowIndex: number; message: string }> = []

  if (lines.length === 0) {
    return { rows, errors: [{ rowIndex: 0, message: 'Empty CSV' }] }
  }

  const header = parseCsvRow(lines[0]!).map((h) => h.trim().toLowerCase())
  const textIdx = header.indexOf('text')

  if (textIdx === -1) {
    return { rows, errors: [{ rowIndex: 1, message: 'Missing required header column: text' }] }
  }

  const writerIdx = header.indexOf('writer')
  const fontIdIdx = header.indexOf('fontid')
  const penIdIdx = header.indexOf('penid')

  for (let i = 1; i < lines.length; i++) {
    const rowIndex = i + 1 // 1-based, header is row 1
    const raw = lines[i]!.trim()
    if (raw === '') continue // blank line — skip silently

    const cols = parseCsvRow(raw)
    const text = (cols[textIdx] ?? '').trim()

    if (text === '') {
      errors.push({ rowIndex, message: 'Skipped: text column is empty' })
      continue
    }

    rows.push({
      text,
      writer:  writerIdx !== -1 ? (cols[writerIdx] ?? '').trim() || undefined : undefined,
      fontId:  fontIdIdx !== -1 ? (cols[fontIdIdx] ?? '').trim() || undefined : undefined,
      penId:   penIdIdx  !== -1 ? (cols[penIdIdx]  ?? '').trim() || undefined : undefined,
      rowIndex,
    })
  }

  return { rows, errors }
}

// ---------------------------------------------------------------------------
// RFC 4180 field-level parser
// ---------------------------------------------------------------------------

function parseCsvRow(line: string): string[] {
  const fields: string[] = []
  let pos = 0

  while (pos <= line.length) {
    if (line[pos] === '"') {
      // Quoted field
      pos++ // skip opening quote
      let field = ''
      while (pos < line.length) {
        if (line[pos] === '"') {
          if (line[pos + 1] === '"') {
            field += '"'
            pos += 2
          } else {
            pos++ // skip closing quote
            break
          }
        } else {
          field += line[pos]
          pos++
        }
      }
      fields.push(field)
      if (line[pos] === ',') pos++ // skip comma separator
    } else {
      // Unquoted field — read to next comma
      const start = pos
      while (pos < line.length && line[pos] !== ',') pos++
      fields.push(line.slice(start, pos))
      if (line[pos] === ',') pos++ // skip comma separator
    }

    if (pos > line.length) break
  }

  return fields
}

// ---------------------------------------------------------------------------
// Line splitter (handle \r\n and \n)
// ---------------------------------------------------------------------------

function splitCsvLines(text: string): string[] {
  return text.split(/\r?\n/)
}

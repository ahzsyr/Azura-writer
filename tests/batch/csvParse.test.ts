import { describe, expect, it } from 'vitest'
import { parseCsvToRows } from '@/lib/batch/csvParse'

describe('parseCsvToRows', () => {
  it('parses simple CSV with text column', () => {
    const csv = `text\nمرحبا\nبسم الله`
    const { rows, errors } = parseCsvToRows(csv)
    expect(errors).toHaveLength(0)
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text).toBe('مرحبا')
    expect(rows[1]!.text).toBe('بسم الله')
  })

  it('returns error when text header is missing', () => {
    const csv = `name,writer\nAli,Naseem`
    const { rows, errors } = parseCsvToRows(csv)
    expect(rows).toHaveLength(0)
    expect(errors[0]?.message).toMatch(/text/)
  })

  it('records errors for empty text rows', () => {
    const csv = `text\nمرحبا\n  \nبسم الله`
    const { rows, errors } = parseCsvToRows(csv)
    expect(rows).toHaveLength(2)
    expect(errors).toHaveLength(1)
    expect(errors[0]?.message).toMatch(/empty/)
  })

  it('parses optional columns case-insensitively', () => {
    const csv = `text,fontId,penId,Writer\nهلا,amiri,fountain,خطاط`
    const { rows } = parseCsvToRows(csv)
    expect(rows[0]!.fontId).toBe('amiri')
    expect(rows[0]!.penId).toBe('fountain')
    expect(rows[0]!.writer).toBe('خطاط')
  })

  it('handles quoted fields with commas', () => {
    const csv = `text,writer\n"مرحبا, يا صديق",Ali`
    const { rows } = parseCsvToRows(csv)
    expect(rows[0]!.text).toBe('مرحبا, يا صديق')
  })

  it('handles quoted fields with double-quote escaping', () => {
    const csv = `text\n"قال ""السلام عليكم"""`
    const { rows } = parseCsvToRows(csv)
    expect(rows[0]!.text).toBe('قال "السلام عليكم"')
  })

  it('assigns 1-based rowIndex from source file', () => {
    const csv = `text\nأ\nب\nج`
    const { rows } = parseCsvToRows(csv)
    expect(rows[0]!.rowIndex).toBe(2)
    expect(rows[1]!.rowIndex).toBe(3)
    expect(rows[2]!.rowIndex).toBe(4)
  })

  it('returns error for empty CSV', () => {
    const { rows, errors } = parseCsvToRows('')
    expect(rows).toHaveLength(0)
    expect(errors.length).toBeGreaterThan(0)
  })
})

/**
 * C2 — Bidi / mixed-script layout tests
 *
 * Covers bidiClassify, normalizeParagraph, and splitIntoScriptRuns.
 */

import { describe, it, expect } from 'vitest'
import { bidiClassify, normalizeParagraph, splitIntoScriptRuns, type ScriptRun } from '@/lib/typography/bidi'

// ---------------------------------------------------------------------------
// bidiClassify
// ---------------------------------------------------------------------------

describe('bidiClassify', () => {
  it('Arabic letters → rtl', () => {
    // ب U+0628, م U+0645, ع U+0639
    expect(bidiClassify(0x0628)).toBe('rtl')
    expect(bidiClassify(0x0645)).toBe('rtl')
    expect(bidiClassify(0x0639)).toBe('rtl')
  })

  it('Arabic Presentation Forms-A → rtl', () => {
    expect(bidiClassify(0xfb50)).toBe('rtl')
    expect(bidiClassify(0xfbff)).toBe('rtl')
  })

  it('Arabic Presentation Forms-B → rtl', () => {
    expect(bidiClassify(0xfe70)).toBe('rtl')
    expect(bidiClassify(0xfeff)).toBe('rtl')
  })

  it('Hebrew letters → rtl', () => {
    expect(bidiClassify(0x05d0)).toBe('rtl') // Alef
    expect(bidiClassify(0x05ea)).toBe('rtl') // Tav
  })

  it('ASCII letters → ltr', () => {
    expect(bidiClassify(0x0041)).toBe('ltr') // A
    expect(bidiClassify(0x007a)).toBe('ltr') // z
  })

  it('ASCII digits → ltr', () => {
    expect(bidiClassify(0x0030)).toBe('ltr') // 0
    expect(bidiClassify(0x0039)).toBe('ltr') // 9
  })

  it('space → neutral', () => {
    expect(bidiClassify(0x0020)).toBe('neutral')
  })

  it('common punctuation → neutral', () => {
    expect(bidiClassify(0x002c)).toBe('neutral') // comma
    expect(bidiClassify(0x002e)).toBe('neutral') // period
    expect(bidiClassify(0x0021)).toBe('neutral') // !
  })

  it('no-break space → neutral', () => {
    expect(bidiClassify(0x00a0)).toBe('neutral')
  })

  it('Arabic-Indic digits → neutral', () => {
    expect(bidiClassify(0x0660)).toBe('neutral') // ٠
    expect(bidiClassify(0x0669)).toBe('neutral') // ٩
  })
})

// ---------------------------------------------------------------------------
// normalizeParagraph
// ---------------------------------------------------------------------------

describe('normalizeParagraph', () => {
  it('returns the same string for already-NFC text', () => {
    expect(normalizeParagraph('Hello')).toBe('Hello')
  })

  it('normalizes Arabic text to NFC (already canonical)', () => {
    const arabic = 'مرحبا'
    expect(normalizeParagraph(arabic)).toBe(arabic.normalize('NFC'))
  })

  it('empty string → empty string', () => {
    expect(normalizeParagraph('')).toBe('')
  })

  it('NFD → NFC: precomposed vs decomposed é', () => {
    const nfd = 'e\u0301' // e + combining acute
    const nfc = '\u00e9' // é precomposed
    expect(normalizeParagraph(nfd)).toBe(nfc)
  })
})

// ---------------------------------------------------------------------------
// splitIntoScriptRuns
// ---------------------------------------------------------------------------

describe('splitIntoScriptRuns — pure script paragraphs', () => {
  it('Arabic-only paragraph → single RTL run', () => {
    const runs = splitIntoScriptRuns('مرحبا', 'rtl')
    expect(runs).toHaveLength(1)
    expect(runs[0].direction).toBe('rtl')
    expect(runs[0].text).toBe('مرحبا')
    expect(runs[0].byteOffset).toBe(0)
  })

  it('Latin-only paragraph → single LTR run', () => {
    const runs = splitIntoScriptRuns('Hello World', 'ltr')
    expect(runs).toHaveLength(1)
    expect(runs[0].direction).toBe('ltr')
    expect(runs[0].text).toBe('Hello World')
  })

  it('empty paragraph → []', () => {
    expect(splitIntoScriptRuns('', 'rtl')).toEqual([])
  })
})

describe('splitIntoScriptRuns — mixed scripts', () => {
  it('"Hello مرحبا World" → LTR + RTL + LTR', () => {
    const runs = splitIntoScriptRuns('Hello مرحبا World', 'ltr')
    expect(runs).toHaveLength(3)
    expect(runs[0].direction).toBe('ltr')
    expect(runs[1].direction).toBe('rtl')
    expect(runs[2].direction).toBe('ltr')
    // Reconstructed text equals original
    const reconstructed = runs.map((r) => r.text).join('')
    expect(reconstructed).toBe('Hello مرحبا World')
  })

  it('"مرحبا Hello مرحبا" → RTL + LTR + RTL', () => {
    const runs = splitIntoScriptRuns('مرحبا Hello مرحبا', 'rtl')
    expect(runs).toHaveLength(3)
    expect(runs[0].direction).toBe('rtl')
    expect(runs[1].direction).toBe('ltr')
    expect(runs[2].direction).toBe('rtl')
    const reconstructed = runs.map((r) => r.text).join('')
    expect(reconstructed).toBe('مرحبا Hello مرحبا')
  })

  it('byteOffset values correctly partition the paragraph', () => {
    const para = 'A مرحبا B'
    const runs = splitIntoScriptRuns(para, 'ltr')
    for (const run of runs) {
      expect(para.slice(run.byteOffset, run.byteOffset + run.text.length)).toBe(run.text)
    }
  })

  it('consecutive Arabic runs are merged into one RTL run', () => {
    // Two Arabic words separated by a space — should be one RTL run
    // because the space between them inherits RTL from both sides
    const runs = splitIntoScriptRuns('أهلا وسهلا', 'rtl')
    // Neutrals (space) between two RTL runs → inherit RTL → merges into one run
    expect(runs).toHaveLength(1)
    expect(runs[0].direction).toBe('rtl')
  })

  it('neutrals between LTR runs are merged into LTR', () => {
    const runs = splitIntoScriptRuns('Hello, World!', 'ltr')
    expect(runs).toHaveLength(1)
    expect(runs[0].direction).toBe('ltr')
  })
})

describe('splitIntoScriptRuns — byteOffset rebasing', () => {
  it('byteOffsets cover the full paragraph without gaps or overlaps', () => {
    const para = 'AB مرحبا CD'
    const runs = splitIntoScriptRuns(para, 'ltr')
    // Each run must start at the byte offset immediately after the previous one ends
    let expectedOffset = 0
    for (const run of runs) {
      expect(run.byteOffset).toBe(expectedOffset)
      expectedOffset += run.text.length
    }
    expect(expectedOffset).toBe(para.length)
  })

  it('byteOffset for a run starting mid-string is correct', () => {
    const para = 'Hello مرحبا'
    const runs = splitIntoScriptRuns(para, 'ltr')
    // Second run should start after "Hello " (6 bytes)
    const arabicRun = runs.find((r) => r.direction === 'rtl')
    expect(arabicRun).toBeDefined()
    expect(para.slice(arabicRun!.byteOffset, arabicRun!.byteOffset + arabicRun!.text.length)).toBe(arabicRun!.text)
  })
})

describe('splitIntoScriptRuns — neutral resolution', () => {
  it('leading space before Arabic inherits RTL (baseDir rtl)', () => {
    // " مرحبا" — leading space should be merged with the RTL run
    const runs = splitIntoScriptRuns(' مرحبا', 'rtl')
    expect(runs).toHaveLength(1)
    expect(runs[0].direction).toBe('rtl')
  })

  it('leading space before Latin with ltr baseDir produces single LTR run', () => {
    const runs = splitIntoScriptRuns(' Hello', 'ltr')
    expect(runs).toHaveLength(1)
    expect(runs[0].direction).toBe('ltr')
  })
})

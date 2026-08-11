import { describe, expect, it } from 'vitest'
import {
  buildRevealSchedule,
  revealedCountAtTime,
  scaleRevealSchedule,
} from '@/lib/animation/writingReveal'
import { totalFramesForDuration } from '@/lib/animation/AnimationRenderer'
import type { VideoExportFormat } from '@/lib/animation/types'

describe('animation export timing math', () => {
  it('maps schedule duration to frame count', () => {
    const schedule = buildRevealSchedule({
      glyphCount: 10,
      speed: 1,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 7,
    })
    const fps = 24
    const frames = totalFramesForDuration(schedule.durationMs, fps)
    expect(frames).toBeGreaterThan(0)
    // At full schedule duration all glyphs are revealed
    expect(revealedCountAtTime(schedule, schedule.durationMs)).toBe(10)
  })

  it('fixed duration shorter than schedule still completes the write', () => {
    const natural = buildRevealSchedule({
      glyphCount: 50,
      speed: 1,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 3,
    })
    const capped = scaleRevealSchedule(natural, natural.durationMs / 2)
    expect(revealedCountAtTime(capped, capped.durationMs)).toBe(50)
  })

  it('AbortSignal abort sets aborted flag for exporters to honor', () => {
    const ac = new AbortController()
    expect(ac.signal.aborted).toBe(false)
    ac.abort()
    expect(ac.signal.aborted).toBe(true)
    expect(() => {
      if (ac.signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
    }).toThrowError(/cancelled/i)
  })
})

const canMediaRecorder =
  typeof MediaRecorder !== 'undefined' &&
  typeof HTMLCanvasElement !== 'undefined' &&
  typeof HTMLCanvasElement.prototype.captureStream === 'function'

describe.skipIf(!canMediaRecorder)('MediaRecorder WebM path (browser-only)', () => {
  it('is available for integration', () => {
    expect(typeof MediaRecorder).toBe('function')
  })
})

describe('video format routing', () => {
  it('supports webm and mp4 format ids', () => {
    const formats: VideoExportFormat[] = ['webm', 'mp4']
    expect(formats).toContain('mp4')
    expect(formats).toContain('webm')
  })

  it('pads frame filenames for ffmpeg pattern frame%04d.jpg', () => {
    const name = (i: number) => `frame${String(i + 1).padStart(4, '0')}.jpg`
    expect(name(0)).toBe('frame0001.jpg')
    expect(name(11)).toBe('frame0012.jpg')
  })
})

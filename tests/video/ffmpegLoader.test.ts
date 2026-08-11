/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest'
import {
  FFMPEG_CORE_JS,
  FFMPEG_CORE_WASM,
  FFMPEG_WORKER_JS,
  absoluteVendorUrl,
} from '@/lib/video/ffmpegLoader'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('ffmpegLoader local vendor paths', () => {
  it('exposes same-origin vendor URLs (no jsDelivr, no blob:)', () => {
    expect(FFMPEG_CORE_JS).toBe('/vendor/ffmpeg/ffmpeg-core.js')
    expect(FFMPEG_CORE_WASM).toBe('/vendor/ffmpeg/ffmpeg-core.wasm')
    expect(FFMPEG_WORKER_JS).toBe('/vendor/ffmpeg/worker.js')
    expect(FFMPEG_CORE_JS).not.toMatch(/jsdelivr/i)
    expect(absoluteVendorUrl(FFMPEG_CORE_JS)).toMatch(/^https?:\/\//)
    expect(absoluteVendorUrl(FFMPEG_CORE_JS)).not.toMatch(/^blob:/)
    expect(absoluteVendorUrl(FFMPEG_WORKER_JS)).not.toMatch(/^blob:/)
  })

  it('vendored core + unbundled worker exist after vendor-ffmpeg script', () => {
    const root = join(process.cwd(), 'public', 'vendor', 'ffmpeg')
    for (const name of [
      'ffmpeg-core.js',
      'ffmpeg-core.wasm',
      'worker.js',
      'const.js',
      'errors.js',
    ]) {
      expect(existsSync(join(root, name))).toBe(true)
    }
    const worker = readFileSync(join(root, 'worker.js'), 'utf8')
    expect(worker).toContain('import(')
    expect(worker).toContain('./const.js')
  })
})

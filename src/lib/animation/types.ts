export type WritingAnimationExportOptions = {
  /** Frames per second, accepted range 1–60. */
  fps: number
  /** Optional hard cap in ms; otherwise derived from reveal schedule. */
  durationMs?: number
  speed: number
  pauseBetweenLines: boolean
  naturalPauses: boolean
  /** Fraction of baseDelayMs for diacritic (harakat) glyphs. 0–1. Default 0.3. */
  diacriticDelay?: number
  /**
   * Harakat reveal order.
   * - afterLetters (default): all base glyphs, then all diacritics
   * - withCharacter: each diacritic follows its base letter
   */
  diacriticMode?: 'afterLetters' | 'withCharacter'
  /** Extra pause after each completed letter unit. Default 0. */
  letterDelay?: number
  /** Multiplier for inter-word pauses. Default 1. */
  wordPause?: number
  /** Multiplier for inter-line pauses. Default 1. */
  linePause?: number
  /** Writing acceleration (0 = constant). Default 0. */
  acceleration?: number
  /** Natural speed variation (0 = none). Default 0.15. */
  naturalVariation?: number
  /** Hold full page with no reveal before writing (ms). Export default 1000. */
  pauseBeforeMs?: number
  /** Hold completed frame after writing (ms). Export default 1000. */
  pauseAfterMs?: number
  /** v1: writing reveal only */
  revealMode: 'writing'
  width: number
  height: number
  background: 'paper' | 'transparent'
  /** Custom paper photo; drawn on canvas (not nested in SVG-as-image). */
  paperTextureUrl?: string | null
  /** Paper base fill under the texture (matches SvgRenderer). */
  paperBaseColor?: string
  seed?: number
  /** Fallback write direction when SVG groups lack data-write-dir */
  writeDir?: 'rtl' | 'ltr'
  signal?: AbortSignal
  onProgress?: (p: AnimationProgress) => void
}

export type AnimationProgress = {
  ratio: number
  frame: number
  totalFrames: number
  /** frames = rasterizing; encode = FFmpeg / MediaRecorder finishing */
  phase?: 'frames' | 'encode'
}

export type VideoExportFormat = 'webm' | 'mp4' | 'gif'

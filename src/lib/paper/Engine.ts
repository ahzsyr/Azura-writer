import type { PaperLayer } from '@/types/SceneGraph'
import { color } from '@/lib/units'
import blankJson from '@/lib/paper/presets/blank.json'
import linedJson from '@/lib/paper/presets/lined.json'
import gridJson from '@/lib/paper/presets/grid.json'
import yellowJson from '@/lib/paper/presets/yellow.json'
import vintageJson from '@/lib/paper/presets/vintage.json'
import kraftJson from '@/lib/paper/presets/kraft.json'
import schoolJson from '@/lib/paper/presets/school.json'
import examJson from '@/lib/paper/presets/exam.json'

export type PaperPresetJson = {
  id: string
  label: string
  baseColor: string
  pattern: NonNullable<PaperLayer['pattern']>
  patternColor: string
  patternSpacingPt: number
  noise: number
  shadow: number
}

function asPreset(raw: {
  id: string
  label: string
  baseColor: string
  pattern: string
  patternColor: string
  patternSpacingPt: number
  noise: number
  shadow: number
}): PaperPresetJson {
  return {
    ...raw,
    pattern: raw.pattern as PaperPresetJson['pattern'],
  }
}

export const PAPER_PRESETS: PaperPresetJson[] = [
  asPreset(blankJson),
  asPreset(linedJson),
  asPreset(gridJson),
  asPreset(yellowJson),
  asPreset(vintageJson),
  asPreset(kraftJson),
  asPreset(schoolJson),
  asPreset(examJson),
]

export function getPaperPreset(id: string): PaperPresetJson {
  return PAPER_PRESETS.find((p) => p.id === id) ?? PAPER_PRESETS[1]
}

export type PaperEngineInput = {
  paperId: string
  overrides?: Partial<{
    baseColor: string
    noise: number
    shadow: number
    patternSpacingPt: number
  }>
  uploadedPaperUrl?: string | null
  rotationDeg?: number
}

/** Paper Engine: Base Color → Pattern → Noise → Shadow → Texture */
export function runPaperEngine(input: PaperEngineInput): PaperLayer {
  const preset = getPaperPreset(input.paperId)
  return {
    baseColor: color(input.overrides?.baseColor ?? preset.baseColor),
    pattern: preset.pattern,
    patternColor: color(preset.patternColor),
    patternSpacingPt: input.overrides?.patternSpacingPt ?? preset.patternSpacingPt,
    noise: input.overrides?.noise ?? preset.noise,
    shadow: input.overrides?.shadow ?? preset.shadow,
    textureUrl: input.uploadedPaperUrl ?? null,
    rotationDeg: input.rotationDeg ?? 0,
  }
}

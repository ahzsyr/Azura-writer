export type DiagnosticStage =
  | 'typography'
  | 'layout'
  | 'glyphs'
  | 'effects'
  | 'paper'
  | 'svg'
  | 'full'
  | 'export-svg'
  | 'export-pdf'
  | 'export-raster'

export const PERFORMANCE_BUDGETS_MS: Record<DiagnosticStage, number> = {
  typography: 10,
  layout: 8,
  glyphs: 15,
  effects: 12,
  paper: 8,
  svg: 10,
  full: 50,
  'export-svg': 80,
  'export-pdf': 200,
  'export-raster': 300,
}

export type StageTiming = {
  stage: DiagnosticStage
  ms: number
  overBudget: boolean
}

export type DiagnosticsSnapshot = {
  timings: StageTiming[]
  glyphCount: number
  nodeCount: number
  cacheHits: Record<string, { hits: number; misses: number; size: number }>
  memoryEstimateBytes: number
  lastExportBytes: number
  warnings: string[]
}

export type DiagnosticsSink = {
  record(stage: DiagnosticStage, ms: number): void
  setMetric(key: 'glyphCount' | 'nodeCount' | 'lastExportBytes' | 'memoryEstimateBytes', value: number): void
  setCacheSnapshot(snap: Record<string, { hits: number; misses: number; size: number }>): void
  snapshot(): DiagnosticsSnapshot
  reset(): void
}

export function createDiagnosticsService(): DiagnosticsSink {
  let timings: StageTiming[] = []
  let warnings: string[] = []
  let glyphCount = 0
  let nodeCount = 0
  let lastExportBytes = 0
  let memoryEstimateBytes = 0
  let cacheHits: Record<string, { hits: number; misses: number; size: number }> = {}

  return {
    record(stage, ms) {
      const budget = PERFORMANCE_BUDGETS_MS[stage]
      const overBudget = ms > budget
      timings = [...timings.filter((t) => t.stage !== stage), { stage, ms, overBudget }]
      if (overBudget && process.env.NODE_ENV !== 'production') {
        warnings = [
          ...warnings.filter((w) => !w.startsWith(`[${stage}]`)),
          `[${stage}] ${ms.toFixed(1)}ms exceeds budget ${budget}ms`,
        ]
      }
    },
    setMetric(key, value) {
      if (key === 'glyphCount') glyphCount = value
      if (key === 'nodeCount') nodeCount = value
      if (key === 'lastExportBytes') lastExportBytes = value
      if (key === 'memoryEstimateBytes') memoryEstimateBytes = value
    },
    setCacheSnapshot(snap) {
      cacheHits = snap
    },
    snapshot() {
      return {
        timings,
        glyphCount,
        nodeCount,
        cacheHits,
        memoryEstimateBytes,
        lastExportBytes,
        warnings,
      }
    },
    reset() {
      timings = []
      warnings = []
      glyphCount = 0
      nodeCount = 0
    },
  }
}

export function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

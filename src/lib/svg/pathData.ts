/**
 * Safe SVG path `d` serialization.
 *
 * opentype.js `Path.toPathData()` omits separators before negatives and before
 * command letters (e.g. `0-0.620Q`), which some SVG parsers reject with
 * "Expected number". Always emit explicit spaces between tokens.
 */

type PathCommand = {
  type: string
  x?: number
  y?: number
  x1?: number
  y1?: number
  x2?: number
  y2?: number
}

type PathLike = {
  commands: PathCommand[]
  toPathData?: (decimals: number) => string
}

function formatCoord(n: number, decimals: number): string {
  if (!Number.isFinite(n)) return '0'
  const f = decimals >= 0 ? Number(n.toFixed(decimals)) : n
  // Avoid "-0"
  return Object.is(f, -0) ? '0' : String(f)
}

function appendCoords(parts: string[], decimals: number, ...coords: number[]) {
  for (const c of coords) {
    parts.push(formatCoord(c, decimals))
  }
}

/** Serialize opentype.js Path.commands with explicit separators. */
export function serializePathCommands(
  commands: PathCommand[],
  decimals = 2,
): string {
  const parts: string[] = []
  for (const cmd of commands) {
    const t = cmd.type
    if (t === 'M' || t === 'L') {
      parts.push(t)
      appendCoords(parts, decimals, cmd.x ?? 0, cmd.y ?? 0)
    } else if (t === 'Q') {
      parts.push(t)
      appendCoords(
        parts,
        decimals,
        cmd.x1 ?? 0,
        cmd.y1 ?? 0,
        cmd.x ?? 0,
        cmd.y ?? 0,
      )
    } else if (t === 'C') {
      parts.push(t)
      appendCoords(
        parts,
        decimals,
        cmd.x1 ?? 0,
        cmd.y1 ?? 0,
        cmd.x2 ?? 0,
        cmd.y2 ?? 0,
        cmd.x ?? 0,
        cmd.y ?? 0,
      )
    } else if (t === 'Z' || t === 'z') {
      parts.push('Z')
    }
  }
  return parts.join(' ')
}

export function pathToSvgData(path: PathLike, decimals = 2): string {
  if (path.commands?.length) {
    return serializePathCommands(path.commands, decimals)
  }
  // Fallback: repair compact opentype output
  const raw = path.toPathData?.(decimals) ?? ''
  return normalizeSvgPathData(raw)
}

/**
 * Insert spaces so digits are never glued to command letters
 * (e.g. `0.620Q` → `0.620 Q`). Also separate number-minus joins.
 */
export function normalizeSvgPathData(d: string): string {
  if (!d) return d
  return d
    .replace(/([0-9.])([MmLlHhVvCcSsQqTtAaZz])/g, '$1 $2')
    .replace(/([0-9.])-/g, '$1 -')
    .replace(/\s+/g, ' ')
    .trim()
}

/** True when `d` has digit/command or digit-minus joins that confuse parsers. */
export function hasUnsafePathSeparators(d: string): boolean {
  return /[0-9.][MmLlHhVvCcSsQqTtAaZz]/.test(d)
}

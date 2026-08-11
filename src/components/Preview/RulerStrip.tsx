import { useMemo } from 'react'
import { ptToMm } from '@/lib/units'

type Orientation = 'horizontal' | 'vertical'

type Props = {
  /** Page dimension in pt (width for horizontal, height for vertical). */
  pagePt: number
  /** Current canvas zoom factor. */
  zoom: number
  /** Ruler thickness in px. */
  thickness?: number
  orientation: Orientation
  /** If provided, renders a cursor position crosshair at this pt coord. */
  cursorPt?: number | null
}

/** Choose a tick step so we have ~4–10 major ticks visible. */
function chooseMajorStep(pagePt: number, zoom: number, px: number): number {
  const ptPerPx = pagePt / (pagePt * zoom)
  // Target ~60px between labels
  const targetPt = 60 * ptPerPx
  const candidates = [6, 12, 18, 24, 36, 48, 72, 96, 144, 216, 288, 360, 432, 576]
  return candidates.find((c) => c >= targetPt) ?? 576
}

type Tick = { posPx: number; label?: string }

function buildTicks(pagePt: number, zoom: number, px: number): Tick[] {
  const major = chooseMajorStep(pagePt, zoom, px)
  const minor = major / 3

  const ticks: Tick[] = []
  for (let v = 0; v <= pagePt; v += minor) {
    const posPx = v * zoom
    const isMajor = Math.abs(v % major) < 0.001
    ticks.push({
      posPx,
      label: isMajor ? `${Math.round(ptToMm(v as any))}` : undefined,
    })
  }
  return ticks
}

export function RulerStrip({
  pagePt,
  zoom,
  thickness = 20,
  orientation,
  cursorPt = null,
}: Props) {
  const totalPx = pagePt * zoom

  const ticks = useMemo(
    () => buildTicks(pagePt, zoom, totalPx),
    [pagePt, zoom, totalPx],
  )

  const isH = orientation === 'horizontal'

  const svgW = isH ? totalPx : thickness
  const svgH = isH ? thickness : totalPx

  return (
    <svg
      width={svgW}
      height={svgH}
      className="pointer-events-none shrink-0 select-none"
      style={{ display: 'block', overflow: 'hidden' }}
      aria-hidden="true"
    >
      {/* Background */}
      <rect width={svgW} height={svgH} fill="rgba(28,25,23,0.85)" />

      {ticks.map((tick, i) => {
        const isMajor = tick.label != null
        const tickLen = isMajor ? thickness * 0.6 : thickness * 0.35

        if (isH) {
          return (
            <g key={i}>
              <line
                x1={tick.posPx}
                y1={svgH - tickLen}
                x2={tick.posPx}
                y2={svgH}
                stroke={isMajor ? '#a8a29e' : '#57534e'}
                strokeWidth={1}
              />
              {isMajor && (
                <text
                  x={tick.posPx + 2}
                  y={svgH - tickLen - 1}
                  fontSize={7}
                  fill="#a8a29e"
                  fontFamily="monospace"
                >
                  {tick.label}
                </text>
              )}
            </g>
          )
        } else {
          return (
            <g key={i}>
              <line
                x1={svgW - tickLen}
                y1={tick.posPx}
                x2={svgW}
                y2={tick.posPx}
                stroke={isMajor ? '#a8a29e' : '#57534e'}
                strokeWidth={1}
              />
              {isMajor && (
                <text
                  x={svgW - tickLen - 1}
                  y={tick.posPx - 2}
                  fontSize={7}
                  fill="#a8a29e"
                  fontFamily="monospace"
                  writingMode="tb"
                >
                  {tick.label}
                </text>
              )}
            </g>
          )
        }
      })}

      {/* Cursor readout */}
      {cursorPt != null && (
        isH ? (
          <line
            x1={cursorPt * zoom}
            y1={0}
            x2={cursorPt * zoom}
            y2={svgH}
            stroke="rgba(239,68,68,0.8)"
            strokeWidth={1}
          />
        ) : (
          <line
            x1={0}
            y1={cursorPt * zoom}
            x2={svgW}
            y2={cursorPt * zoom}
            stroke="rgba(239,68,68,0.8)"
            strokeWidth={1}
          />
        )
      )}
    </svg>
  )
}

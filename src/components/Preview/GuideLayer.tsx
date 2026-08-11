import { useMemo } from 'react'
import { computeSafeAreaRect } from '@/lib/guides/computeSafeAreaRect'
import type { GuideLine, GuidePrefs } from '@/lib/guides/types'

type Margins = { top: number; right: number; bottom: number; left: number }

type Props = {
  widthPt: number
  heightPt: number
  margins: Margins
  prefs: GuidePrefs
  /** Ephemeral snap feedback lines during drag. */
  activeSnapLines?: GuideLine[]
}

const KIND_COLORS: Record<string, string> = {
  center: 'rgba(14,165,233,0.55)',    // sky-500
  thirds: 'rgba(245,158,11,0.45)',     // amber-500
  safeArea: 'rgba(244,63,94,0.60)',    // rose-500
  margin: 'rgba(34,197,94,0.50)',      // green-500
  blockEdge: 'rgba(168,85,247,0.70)',  // purple-500
  blockCenter: 'rgba(236,72,153,0.60)',// pink-500
  equalSpacing: 'rgba(251,146,60,0.70)',
  grid: 'rgba(168,162,158,0.30)',
}

function snapLineStyle(line: GuideLine, widthPt: number, heightPt: number): React.CSSProperties {
  const color = KIND_COLORS[line.kind] ?? 'rgba(255,0,0,0.6)'
  if (line.axis === 'x') {
    const pct = (line.position / widthPt) * 100
    return {
      position: 'absolute',
      left: `${pct}%`,
      top: 0,
      bottom: 0,
      width: 1,
      background: color,
      pointerEvents: 'none',
    }
  } else {
    const pct = (line.position / heightPt) * 100
    return {
      position: 'absolute',
      top: `${pct}%`,
      left: 0,
      right: 0,
      height: 1,
      background: color,
      pointerEvents: 'none',
    }
  }
}

export function GuideLayer({ widthPt, heightPt, margins, prefs, activeSnapLines = [] }: Props) {
  const safe = useMemo(
    () => computeSafeAreaRect(widthPt, heightPt, prefs.safeArea),
    [widthPt, heightPt, prefs.safeArea],
  )

  const gridStep = prefs.gridStepPt > 0 ? prefs.gridStepPt : 12

  return (
    <div className="pointer-events-none absolute inset-0 z-[15]">
      {/* Grid */}
      {prefs.showGrid && (
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'linear-gradient(to right, #a8a29e 1px, transparent 1px), linear-gradient(to bottom, #a8a29e 1px, transparent 1px)',
            backgroundSize: `${gridStep}px ${gridStep}px`,
          }}
        />
      )}

      {/* Margin guides */}
      {prefs.showMargins && (
        <>
          <div
            className="absolute border border-dashed border-green-500/50"
            style={{
              left: margins.left,
              top: margins.top,
              right: margins.right,
              bottom: margins.bottom,
            }}
          />
        </>
      )}

      {/* Safe area */}
      {prefs.showSafeArea && (
        <div
          className="absolute border border-dashed border-rose-400/70"
          style={{
            left: safe.left,
            top: safe.top,
            right: safe.right,
            bottom: safe.bottom,
          }}
        />
      )}

      {/* Center guides */}
      {prefs.showCenterGuides && (
        <>
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-sky-500/50" />
          <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-sky-500/50" />
        </>
      )}

      {/* Rule of thirds */}
      {prefs.showThirds && (
        <>
          <div className="absolute left-1/3 top-0 h-full w-px bg-amber-500/40" />
          <div className="absolute left-2/3 top-0 h-full w-px bg-amber-500/40" />
          <div className="absolute left-0 top-1/3 h-px w-full bg-amber-500/40" />
          <div className="absolute left-0 top-2/3 h-px w-full bg-amber-500/40" />
        </>
      )}

      {/* Ephemeral smart-guide snap lines */}
      {activeSnapLines.map((line, i) => (
        <div key={i} style={snapLineStyle(line, widthPt, heightPt)} />
      ))}
    </div>
  )
}

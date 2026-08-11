'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { resolvePagePt } from '@/lib/units'
import { Button } from '@/components/ui/button'
import {
  Minus,
  Plus,
  Maximize2,
  Maximize,
} from 'lucide-react'
import { VisualEditorOverlay } from '@/components/Preview/VisualEditorOverlay'
import { GuideLayer } from '@/components/Preview/GuideLayer'
import { RulerStrip } from '@/components/Preview/RulerStrip'
import {
  applyReveal,
  buildRevealSchedule,
  collectGlyphs,
  glyphRevealMeta,
  revealedCountAtTime,
  getPenPosition,
} from '@/lib/animation/writingReveal'

const RULER_SIZE = 20

export function Preview() {
  const svgMarkup = useEditorStore((s) => s.svgMarkup)
  const isRendering = useEditorStore((s) => s.isRendering)
  const error = useEditorStore((s) => s.error)
  const doc = useEditorStore((s) => s.document)
  const glyphCount = useEditorStore((s) => s.glyphCount)
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)
  const setSelectedBlock = useEditorStore((s) => s.setSelectedBlock)
  const setCanvasFocused = useEditorStore((s) => s.setCanvasFocused)
  const addBlock = useEditorStore((s) => s.addBlock)
  const zoom = useEditorStore((s) => s.zoom)
  const setZoom = useEditorStore((s) => s.setZoom)
  const showRulers = useEditorStore((s) => s.showRulers)
  const guidePrefs = useEditorStore((s) => s.guidePrefs)
  const activeSnapLines = useEditorStore((s) => s.activeSnapLines)
  const canvasFullscreen = useEditorStore((s) => s.canvasFullscreen)
  const setCanvasFullscreen = useEditorStore((s) => s.setCanvasFullscreen)
  const playing = useEditorStore((s) => s.animation.playing)
  const speed = useEditorStore((s) => s.animation.speed)
  const pauseBetweenLines = useEditorStore((s) => s.animation.pauseBetweenLines)
  const naturalPauses = useEditorStore((s) => s.animation.naturalPauses)
  const diacriticDelay = useEditorStore((s) => s.animation.diacriticDelay)
  const letterDelay = useEditorStore((s) => s.animation.letterDelay)
  const wordPause = useEditorStore((s) => s.animation.wordPause)
  const linePause = useEditorStore((s) => s.animation.linePause)
  const acceleration = useEditorStore((s) => s.animation.acceleration)
  const naturalVariation = useEditorStore((s) => s.animation.naturalVariation)
  const setAnimation = useEditorStore((s) => s.setAnimation)

  const svgHostRef = useRef<HTMLDivElement>(null)
  const revealCountRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const runIdRef = useRef(0)

  // Cursor position within the page in pt, for ruler crosshairs
  const [cursorPt, setCursorPt] = useState<{ x: number; y: number } | null>(null)
  // Pen cursor position during write animation (pt)
  const [penPos, setPenPos] = useState<{ x: number; y: number } | null>(null)

  const { width, height } = useMemo(() => {
    const { widthPt, heightPt } = resolvePagePt(doc)
    return { width: widthPt as number, height: heightPt as number }
  }, [doc.pageSize, doc.orientation, doc.customPage])

  const margins = useMemo(
    () => doc.layout?.margins ?? { top: 0, right: 0, bottom: 0, left: 0 },
    [doc.layout?.margins],
  )

  const layoutW = width * zoom
  const layoutH = height * zoom
  const rulerOffset = showRulers ? RULER_SIZE : 0

  const handlePageMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
      setCursorPt({
        x: (e.clientX - rect.left) / zoom,
        y: (e.clientY - rect.top) / zoom,
      })
    },
    [zoom],
  )

  const handlePageMouseLeave = useCallback(() => {
    setCursorPt(null)
  }, [])

  /** Apply current reveal count onto whatever SVG is in the host. */
  const applyHostReveal = (count: number, animating: boolean) => {
    const host = svgHostRef.current
    if (!host) return 0
    const dir = (doc.textDirection ?? 'rtl') as 'rtl' | 'ltr'
    const glyphs = collectGlyphs(host, dir)
    applyReveal(glyphs, count, animating)
    // Update pen cursor position during animation
    if (animating && count < glyphs.length) {
      const pos = getPenPosition(glyphs, count)
      setPenPos(pos)
    } else {
      setPenPos(null)
    }
    return glyphs.length
  }

  // Keep reveal styles in sync after SVG markup swaps
  useLayoutEffect(() => {
    if (!playing) {
      applyHostReveal(Infinity, false)
      return
    }
    applyHostReveal(revealCountRef.current, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svgMarkup, playing, doc.textDirection])

  // Progressive write animation loop
  useEffect(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }

    if (!playing) {
      revealCountRef.current = 0
      applyHostReveal(Infinity, false)
      return
    }

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      applyHostReveal(Infinity, false)
      setAnimation({ playing: false, progress: 1 })
      return
    }

    const runId = ++runIdRef.current
    revealCountRef.current = 0

    let startTimer: ReturnType<typeof setTimeout> | null = null
    const kickoff = () => {
      if (runId !== runIdRef.current) return
      const total = applyHostReveal(0, true)
      if (!total) {
        setAnimation({ playing: false, progress: 1 })
        return
      }

      const host = svgHostRef.current
      const dir = (doc.textDirection ?? 'rtl') as 'rtl' | 'ltr'
      const ordered = host ? collectGlyphs(host, dir) : []
      const schedule = buildRevealSchedule({
        glyphCount: total,
        speed,
        pauseBetweenLines,
        naturalPauses,
        diacriticDelay,
        letterDelay,
        wordPause,
        linePause,
        acceleration,
        naturalVariation,
        seed: doc.writingMotion?.seed ?? doc.layout.seed ?? 42,
        glyphs: glyphRevealMeta(ordered, dir),
      })
      let last = performance.now()
      let elapsed = 0
      let lastProgressPush = 0

      const tick = (now: number) => {
        if (runId !== runIdRef.current) return
        elapsed += now - last
        last = now

        const nextCount = revealedCountAtTime(schedule, elapsed)
        revealCountRef.current = nextCount
        applyHostReveal(revealCountRef.current, true)
        if (now - lastProgressPush > 80) {
          lastProgressPush = now
          setAnimation({
            progress: Math.min(1, revealCountRef.current / total),
          })
        }

        if (revealCountRef.current >= total - 1e-6) {
          setAnimation({ playing: false, progress: 1 })
          applyHostReveal(Infinity, false)
          return
        }
        rafRef.current = requestAnimationFrame(tick)
      }

      rafRef.current = requestAnimationFrame(tick)
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        startTimer = setTimeout(kickoff, 16)
      })
    })

    return () => {
      runIdRef.current += 1
      if (startTimer) clearTimeout(startTimer)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, pauseBetweenLines, naturalPauses, diacriticDelay, letterDelay, wordPause, linePause, acceleration, naturalVariation, svgMarkup, setAnimation, doc.textDirection])

  return (
    <div
      className={`relative flex h-full min-h-0 flex-col ${
        canvasFullscreen ? 'fixed inset-0 z-50 ui-canvas-desk' : ''
      }`}
    >
      {/* Toolbar row */}
      {!canvasFullscreen && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b ui-border px-3 py-1.5">
          <div className="text-[11px] ui-muted">
            {isRendering ? 'Rendering…' : playing ? 'Writing…' : 'Canvas'}
          </div>
          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setZoom(zoom - 0.1)} aria-label="Zoom out">
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="w-9 text-center text-[11px] tabular-nums ui-muted">{Math.round(zoom * 100)}%</span>
            <Button type="button" size="sm" variant="ghost" onClick={() => setZoom(zoom + 0.1)} aria-label="Zoom in">
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <input
              type="range"
              min={0.35}
              max={1.6}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-20 accent-stone-800"
              aria-label="Zoom"
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setZoom(0.75)}
              aria-label="Fit page"
              title="Fit Page"
              className="hidden sm:inline-flex"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span className="ml-1 hidden lg:inline text-[11px]">Fit Page</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setZoom(1.0)}
              aria-label="Fit width"
              title="Fit Width"
              className="hidden sm:inline-flex"
            >
              <span className="text-[11px]">Fit Width</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setCanvasFullscreen(!canvasFullscreen)}
              aria-label={canvasFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              title="Fullscreen"
            >
              <Maximize className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Canvas scroll area */}
      <div
        className="relative flex min-h-0 flex-1 overflow-auto ui-desk-well"
        onClick={() => setSelectedBlock(false)}
        onFocus={() => setCanvasFocused(true)}
        onBlur={() => setCanvasFocused(false)}
        tabIndex={0}
      >
        {/* Add text box FAB */}
        <button
          type="button"
          className="absolute bottom-4 right-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border-2 border-stone-400/60 bg-white/90 text-xl text-stone-700 shadow-lg backdrop-blur-sm hover:bg-white hover:border-stone-600 transition-all"
          aria-label="Add Text Box"
          title="Add Text Box"
          onClick={(e) => {
            e.stopPropagation()
            addBlock()
          }}
        >
          +
        </button>

        {/* Centred page frame (rulers included in dimensions when on) */}
        <div
          className="m-auto shrink-0 p-6 sm:p-10"
          style={{ paddingTop: showRulers ? 0 : undefined, paddingLeft: showRulers ? 0 : undefined }}
        >
          <div
            className="relative shrink-0"
            style={{
              width: layoutW + rulerOffset,
              height: layoutH + rulerOffset,
            }}
          >
            {/* ── L-frame ruler corner ── */}
            {showRulers && (
              <div
                className="pointer-events-none absolute left-0 top-0 z-20"
                style={{
                  width: RULER_SIZE,
                  height: RULER_SIZE,
                  background: 'rgba(28,25,23,0.88)',
                }}
              />
            )}

            {/* ── Horizontal ruler (top of page) ── */}
            {showRulers && (
              <div
                className="pointer-events-none absolute z-20"
                style={{ left: RULER_SIZE, top: 0 }}
              >
                <RulerStrip
                  orientation="horizontal"
                  pagePt={width}
                  zoom={zoom}
                  thickness={RULER_SIZE}
                  cursorPt={cursorPt?.x ?? null}
                />
              </div>
            )}

            {/* ── Vertical ruler (left of page) ── */}
            {showRulers && (
              <div
                className="pointer-events-none absolute z-20"
                style={{ left: 0, top: RULER_SIZE }}
              >
                <RulerStrip
                  orientation="vertical"
                  pagePt={height}
                  zoom={zoom}
                  thickness={RULER_SIZE}
                  cursorPt={cursorPt?.y ?? null}
                />
              </div>
            )}

            {/* ── Page canvas ── */}
            <div
              className="absolute"
              style={{ left: rulerOffset, top: rulerOffset, width: layoutW, height: layoutH }}
            >
              <div
                className="absolute left-0 top-0 origin-top-left"
                data-page-root
                style={{
                  width,
                  height,
                  transform: `scale(${zoom})`,
                  background: '#fff',
                  boxShadow: '0 8px 48px 0 rgba(0,0,0,0.42), 0 2px 8px 0 rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.07)',
                }}
                onMouseMove={handlePageMouseMove}
                onMouseLeave={handlePageMouseLeave}
                onClick={(e) => e.stopPropagation()}
              >
                <GuideLayer
                  widthPt={width}
                  heightPt={height}
                  margins={margins}
                  prefs={guidePrefs}
                  activeSnapLines={activeSnapLines}
                />
                {error ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600">
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="max-w-xs text-center text-sm text-red-700">{error}</div>
                  </div>
                ) : svgMarkup ? (
                  <>
                    <div
                      ref={svgHostRef}
                      className="pointer-events-none h-full w-full [&_svg]:block [&_svg]:h-full [&_svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: svgMarkup.replace(/^<\?xml[^>]*>/, '') }}
                    />
                    <VisualEditorOverlay pageZoom={zoom} pageWidth={width} pageHeight={height} />
                    {/* Pen cursor — shows writing position during animation */}
                    {playing && penPos && (
                      <div
                        className="pointer-events-none absolute z-30"
                        style={{
                          left: penPos.x * zoom,
                          top: penPos.y * zoom,
                          transform: 'translate(-50%, -100%)',
                        }}
                        aria-hidden="true"
                      >
                        <svg width="14" height="22" viewBox="0 0 14 22" fill="none" xmlns="http://www.w3.org/2000/svg">
                          {/* Nib body */}
                          <path d="M5 0 L9 0 L12 8 L7 22 L2 8 Z" fill="rgba(20,10,5,0.85)" />
                          {/* Nib tip highlight */}
                          <path d="M7 22 L5 12 L9 12 Z" fill="rgba(80,60,20,0.9)" />
                          {/* Ink drop at tip */}
                          <circle cx="7" cy="20" r="1.2" fill="rgba(20,10,80,0.7)" />
                        </svg>
                      </div>
                    )}
                    {/* Empty-page guidance */}
                    {!isRendering && glyphCount === 0 && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 select-none">
                        <div className="rounded-xl border border-dashed border-stone-300 bg-white/80 px-8 py-6 text-center shadow-sm backdrop-blur-sm">
                          <p className="text-sm font-medium text-stone-500">This page is empty</p>
                          <p className="mt-1 text-xs text-stone-400">
                            Click <strong>+ Text Box</strong> in the toolbar to start writing,
                          </p>
                          <p className="text-xs text-stone-400">
                            or{' '}
                            <button
                              type="button"
                              className="pointer-events-auto underline text-stone-600 hover:text-stone-900 transition-colors"
                              onClick={() => setShowTemplatePicker(true)}
                            >
                              choose a template
                            </button>
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    aria-busy="true"
                    aria-label="Rendering handwriting"
                    className="flex h-full w-full items-center justify-center p-6"
                  >
                    <div className="skeleton h-3/4 w-full max-w-lg" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

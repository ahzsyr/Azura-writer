'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { resolvePagePt } from '@/lib/units'
import { blocksOnPage } from '@/lib/document'
import { groupTransformCss } from '@/lib/rendering/SvgRenderer'
import { Button } from '@/components/ui/button'
import {
  Minus,
  Plus,
  Maximize2,
  Maximize,
  Minimize,
} from 'lucide-react'
import { VisualEditorOverlay } from '@/components/Preview/VisualEditorOverlay'
import { GuideLayer } from '@/components/Preview/GuideLayer'
import { RulerStrip } from '@/components/Preview/RulerStrip'
import {
  applyIntroOutroPauses,
  applyReveal,
  buildRevealSchedule,
  collectGlyphs,
  glyphRevealMeta,
  revealedCountAtTime,
} from '@/lib/animation/writingReveal'

const RULER_SIZE = 20
/** Match ExportDialog defaults so preview scrubber and export share pause semantics. */
const PREVIEW_PAUSE_BEFORE_MS = 1000
const PREVIEW_PAUSE_AFTER_MS = 1000

export function Preview() {
  const svgMarkup = useEditorStore((s) => s.svgMarkup)
  const paperMarkup = useEditorStore((s) => s.paperMarkup)
  const svgDefsMarkup = useEditorStore((s) => s.svgDefsMarkup)
  const editingBlockId = useEditorStore((s) => s.editingBlockId)
  const inkLayers = useEditorStore((s) => s.inkLayers)
  const isRendering = useEditorStore((s) => s.isRendering)
  const error = useEditorStore((s) => s.error)
  const doc = useEditorStore((s) => s.document)
  const glyphCount = useEditorStore((s) => s.glyphCount)
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)
  const setSelectedBlock = useEditorStore((s) => s.setSelectedBlock)
  const setCanvasFocused = useEditorStore((s) => s.setCanvasFocused)
  const addBlock = useEditorStore((s) => s.addBlock)
  const setActiveSection = useEditorStore((s) => s.setActiveSection)
  const addSignatureBlock = useEditorStore((s) => s.addSignatureBlock)
  const addDateBlock = useEditorStore((s) => s.addDateBlock)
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
  const diacriticMode = useEditorStore((s) => s.animation.diacriticMode)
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
  const textDirRef = useRef(doc.textDirection ?? 'rtl')
  textDirRef.current = doc.textDirection ?? 'rtl'
  const motionSeedRef = useRef(doc.writingMotion?.seed ?? doc.layout.seed ?? 42)
  motionSeedRef.current = doc.writingMotion?.seed ?? doc.layout.seed ?? 42
  const diacriticModeRef = useRef(diacriticMode ?? 'afterLetters')
  diacriticModeRef.current = diacriticMode ?? 'afterLetters'

  const [cursorPt, setCursorPt] = useState<{ x: number; y: number } | null>(null)

  const { width, height } = useMemo(() => {
    const { widthPt, heightPt } = resolvePagePt(doc)
    return { width: widthPt as number, height: heightPt as number }
  }, [doc])

  const margins = useMemo(
    () => doc.layout?.margins ?? { top: 0, right: 0, bottom: 0, left: 0 },
    [doc.layout?.margins],
  )

  const layoutW = width * zoom
  const layoutH = height * zoom
  const rulerOffset = showRulers ? RULER_SIZE : 0
  const useLayers = inkLayers.length > 0 && !!paperMarkup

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
    const dir = (textDirRef.current ?? 'rtl') as 'rtl' | 'ltr'
    const glyphs = collectGlyphs(host, dir, diacriticModeRef.current)
    applyReveal(glyphs, count, animating)
    host.setAttribute('data-writing-anim', animating ? '1' : '0')
    return glyphs.length
  }

  // Keep reveal styles in sync after SVG markup swaps (do not restart the clock here)
  useLayoutEffect(() => {
    if (!playing) {
      applyHostReveal(Infinity, false)
      return
    }
    applyHostReveal(revealCountRef.current, true)
  }, [svgMarkup, inkLayers, paperMarkup, playing])

  // Progressive write animation loop — timing deps only; markup swaps must not restart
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

    type LiveSchedule = ReturnType<typeof buildRevealSchedule>
    let schedule: LiveSchedule | null = null
    let total = 0
    let glyphs: SVGElement[] = []
    let last = performance.now()
    let elapsed = 0
    let lastProgressPush = 0
    let emptyFrames = 0

    const rebuildFromDom = () => {
      const host = svgHostRef.current
      if (!host) {
        glyphs = []
        total = 0
        schedule = null
        return
      }
      const dir = (textDirRef.current ?? 'rtl') as 'rtl' | 'ltr'
      glyphs = collectGlyphs(host, dir, diacriticModeRef.current)
      total = glyphs.length
      if (!total) {
        schedule = null
        return
      }
      schedule = buildRevealSchedule({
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
        seed: motionSeedRef.current,
        glyphs: glyphRevealMeta(glyphs, dir),
      })
      schedule = applyIntroOutroPauses(
        schedule,
        PREVIEW_PAUSE_BEFORE_MS,
        PREVIEW_PAUSE_AFTER_MS,
      )
    }

    const tick = (now: number) => {
      if (runId !== runIdRef.current) return

      // DOM replaced by a React markup swap — rebind without resetting elapsed
      if (!glyphs.length || !glyphs[0]?.isConnected) {
        rebuildFromDom()
        if (!total || !schedule) {
          emptyFrames += 1
          if (emptyFrames > 90) {
            setAnimation({ playing: false, progress: 1 })
            applyHostReveal(Infinity, false)
            return
          }
          rafRef.current = requestAnimationFrame(tick)
          return
        }
        emptyFrames = 0
      }

      elapsed += now - last
      last = now

      const nextCount = revealedCountAtTime(schedule!, elapsed)
      revealCountRef.current = nextCount
      applyReveal(glyphs, nextCount, true)
      svgHostRef.current?.setAttribute('data-writing-anim', '1')

      if (now - lastProgressPush > 120) {
        lastProgressPush = now
        setAnimation({
          progress: Math.min(1, elapsed / Math.max(1, schedule!.durationMs)),
        })
      }

      if (elapsed >= schedule!.durationMs) {
        setAnimation({ playing: false, progress: 1 })
        applyHostReveal(Infinity, false)
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    rebuildFromDom()
    applyReveal(glyphs, 0, true)
    svgHostRef.current?.setAttribute('data-writing-anim', '1')
    rafRef.current = requestAnimationFrame(tick)

    return () => {
      runIdRef.current += 1
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [playing, speed, pauseBetweenLines, naturalPauses, diacriticDelay, diacriticMode, letterDelay, wordPause, linePause, acceleration, naturalVariation, setAnimation])

  return (
    <div
      className={`relative flex h-full min-h-0 flex-col ${
        canvasFullscreen ? 'fixed inset-0 z-50 ui-canvas-desk' : ''
      }`}
    >
      {/* Toolbar row — compact floating bar in fullscreen so exit stays reachable */}
      <div
        className={
          canvasFullscreen
            ? 'pointer-events-none absolute left-1/2 top-3 z-[70] flex -translate-x-1/2 items-center gap-1 rounded-lg border ui-border bg-[var(--panel-card)]/95 px-2 py-1 shadow-lg backdrop-blur-sm'
            : 'flex shrink-0 items-center justify-between gap-2 border-b ui-border px-3 py-1.5'
        }
      >
        {!canvasFullscreen && (
          <div className="text-[11px] ui-muted">
            {isRendering ? 'Rendering…' : playing ? 'Writing…' : 'Canvas'}
          </div>
        )}
        <div className={`flex items-center gap-1 ${canvasFullscreen ? 'pointer-events-auto' : ''}`}>
          <Button type="button" size="sm" variant="ghost" onClick={() => setZoom(zoom - 0.1)} aria-label="Zoom out">
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <span className="w-9 text-center text-[11px] tabular-nums ui-muted">{Math.round(zoom * 100)}%</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => setZoom(zoom + 0.1)} aria-label="Zoom in">
            <Plus className="h-3.5 w-3.5" />
          </Button>
          <input
            type="number"
            min={0.35}
            max={1.6}
            step={0.05}
            value={Number(zoom.toFixed(2))}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (!Number.isFinite(v)) return
              setZoom(Math.min(1.6, Math.max(0.35, v)))
            }}
            className="h-7 w-14 rounded border border-stone-300 bg-white px-1 text-right text-[11px] tabular-nums"
            aria-label="Zoom"
          />
          {!canvasFullscreen && (
            <>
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
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant={canvasFullscreen ? 'secondary' : 'ghost'}
            onClick={() => setCanvasFullscreen(!canvasFullscreen)}
            aria-label={canvasFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            title={canvasFullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen (F)'}
          >
            {canvasFullscreen ? (
              <>
                <Minimize className="h-3.5 w-3.5" />
                <span className="ml-1 text-[11px]">Exit</span>
              </>
            ) : (
              <Maximize className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Canvas scroll area */}
      <div
        className="relative flex min-h-0 flex-1 overflow-auto ui-desk-well"
        onClick={(e) => {
          // Only clear selection for true background clicks — not bubbled block hits.
          if (e.target === e.currentTarget) setSelectedBlock(false)
        }}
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
                onClick={(e) => {
                  e.stopPropagation()
                  // Empty paper (not a block hit target) clears selection.
                  if (e.target === e.currentTarget) setSelectedBlock(false)
                }}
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
                ) : svgMarkup || useLayers ? (
                  <>
                    {useLayers ? (
                      <>
                        <div
                          className="pointer-events-none absolute inset-0 [&_svg]:block [&_svg]:h-full [&_svg]:w-full"
                          dangerouslySetInnerHTML={{
                            __html: paperMarkup.replace(/^<\?xml[^>]*>/, ''),
                          }}
                        />
                        <div ref={svgHostRef} className="pointer-events-none absolute inset-0 overflow-visible">
                          {[...inkLayers]
                            .sort((a, b) => a.zIndex - b.zIndex)
                            .map((layer) => {
                              const block =
                                layer.blockId === doc.activeBlockId
                                  ? null
                                  : blocksOnPage(doc).find((b) => b.id === layer.blockId)
                              const bt =
                                layer.blockId === doc.activeBlockId
                                  ? doc.blockTransform
                                  : block?.blockTransform ?? {
                                      xPt: 0,
                                      yPt: 0,
                                      scale: 1,
                                      rotationDeg: 0,
                                    }
                              const bounds = layer.bounds
                              return (
                                <div
                                  key={layer.blockId}
                                  className="absolute overflow-visible"
                                  data-block-id={layer.blockId}
                                  data-z-index={layer.zIndex}
                                  style={{
                                    left: bounds.x,
                                    top: bounds.y,
                                    width: Math.max(24, bounds.width),
                                    height: Math.max(16, bounds.height),
                                    transform: groupTransformCss(bt, bounds),
                                    transformOrigin: '0 0',
                                    opacity: editingBlockId === layer.blockId ? 0 : 1,
                                    pointerEvents: 'none',
                                    zIndex: layer.zIndex,
                                  }}
                                >
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    width={Math.max(24, bounds.width)}
                                    height={Math.max(16, bounds.height)}
                                    viewBox={`${bounds.x} ${bounds.y} ${Math.max(24, bounds.width)} ${Math.max(16, bounds.height)}`}
                                    className="overflow-visible"
                                    style={{ overflow: 'visible', display: 'block' }}
                                    dangerouslySetInnerHTML={{
                                      __html:
                                        (svgDefsMarkup
                                          ? `<defs>${svgDefsMarkup}</defs>`
                                          : '') + layer.innerMarkup,
                                    }}
                                  />
                                </div>
                              )
                            })}
                        </div>
                      </>
                    ) : (
                      <div
                        ref={svgHostRef}
                        className="pointer-events-none h-full w-full [&_svg]:block [&_svg]:h-full [&_svg]:w-full"
                        dangerouslySetInnerHTML={{
                          __html: svgMarkup.replace(/^<\?xml[^>]*>/, ''),
                        }}
                      />
                    )}
                    <VisualEditorOverlay
                      pageZoom={zoom}
                      pageWidth={width}
                      pageHeight={height}
                      svgHostRef={svgHostRef}
                    />
                    {/* Empty-page guidance */}
                    {!isRendering && glyphCount === 0 && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 select-none p-6">
                        <div className="rounded-xl border border-dashed border-stone-300 bg-white/85 px-8 py-6 text-center shadow-sm backdrop-blur-sm">
                          <p className="text-sm font-medium text-stone-500">This page is empty</p>
                          <p className="mt-1 text-xs text-stone-400">
                            Start with the page size and paper you want, then add a block.
                          </p>
                          <div className="pointer-events-auto mt-3 flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              className="rounded-md border border-stone-800 bg-stone-800 px-2.5 py-1.5 text-xs text-white hover:bg-stone-700"
                              onClick={() => setActiveSection('book')}
                            >
                              Page size
                            </button>
                            <button
                              type="button"
                              className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                              onClick={() => setActiveSection('paper')}
                            >
                              Paper
                            </button>
                          </div>
                          <div className="pointer-events-auto mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <button
                              type="button"
                              className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                              onClick={addBlock}
                            >
                              Add text
                            </button>
                            <button
                              type="button"
                              className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                              onClick={() => addSignatureBlock('Signature', 'simple', { mode: 'text' })}
                            >
                              Text signature
                            </button>
                            <button
                              type="button"
                              className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                              onClick={() => {
                                void import('@/lib/signature/addImageSignatureWithPicker').then(
                                  ({ addImageSignatureWithPicker }) => addImageSignatureWithPicker(),
                                )
                              }}
                            >
                              Image signature
                            </button>
                            <button
                              type="button"
                              className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                              onClick={() => addDateBlock()}
                            >
                              Date
                            </button>
                          </div>
                          <button
                            type="button"
                            className="pointer-events-auto mt-3 text-xs text-stone-600 underline transition-colors hover:text-stone-900"
                            onClick={() => setShowTemplatePicker(true)}
                          >
                            Choose a template
                          </button>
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

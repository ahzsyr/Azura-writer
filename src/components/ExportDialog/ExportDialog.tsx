'use client'

import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ControlSlider } from '@/components/shell/ControlSlider'
import { useEditorStore } from '@/hooks/useEditorStore'
import { createRenderContext } from '@/lib/worker/RenderBridge'
import { buildDocumentScene } from '@/lib/rendering/RenderingEngine'
import { downloadBlob, exportScene, exportBookPdf, type ExportFormat } from '@/lib/export'
import { exportWritingAnimationVideo } from '@/lib/export/animation'
import type { VideoExportFormat } from '@/lib/animation/types'
import { runDiskSave } from '@/lib/persistence'
import {
  getPagePreset,
  listSocialExportResolutions,
  resolvePagePt,
} from '@/lib/units'
import {
  EXPORT_QUALITY_PROFILE_DPI,
  EXPORT_QUALITY_PROFILE_TIER,
  type ExportQualityProfile,
} from '@/lib/rendering/qualityProfile'

type ExportMode = 'static' | 'animated'
type DurationMode = 'auto' | 'fixed'
type FpsPreset = '24' | '30' | '60' | 'custom'

const SOCIAL_RES = listSocialExportResolutions()
const MAX_EXPORT_PIXELS = 16_777_216

export function ExportDialog() {
  const doc = useEditorStore((s) => s.document)
  const animation = useEditorStore((s) => s.animation)
  const fileSession = useEditorStore((s) => s.fileSession)
  const setFileSession = useEditorStore((s) => s.setFileSession)
  const setSaveStatus = useEditorStore((s) => s.setSaveStatus)
  const setDocName = useEditorStore((s) => s.setDocName)
  const [mode, setMode] = useState<ExportMode>('static')
  const [format, setFormat] = useState<ExportFormat>('png')
  const [videoFormat, setVideoFormat] = useState<VideoExportFormat>('mp4')
  const [dpi, setDpi] = useState(300)
  const [staticScale, setStaticScale] = useState(1)
  const [qualityProfile, setQualityProfile] = useState<ExportQualityProfile>('production')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{
    frame: number
    total: number
    ratio: number
    phase?: 'frames' | 'encode'
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isSocial = getPagePreset(doc.pageSize)?.category === 'social'
  const [resPreset, setResPreset] = useState<string>(isSocial ? 'page' : 'page')
  const [fps, setFps] = useState(24)
  const [fpsPreset, setFpsPreset] = useState<FpsPreset>('24')
  const [durationMode, setDurationMode] = useState<DurationMode>('auto')
  const [durationSec, setDurationSec] = useState(8)
  const [speed, setSpeed] = useState(animation.speed)
  const [pauseBetweenLines, setPauseBetweenLines] = useState(animation.pauseBetweenLines)
  const [naturalPauses, setNaturalPauses] = useState(animation.naturalPauses)
  const [diacriticDelay, setDiacriticDelay] = useState(animation.diacriticDelay ?? 0.3)
  const [diacriticMode, setDiacriticMode] = useState<'afterLetters' | 'withCharacter'>(
    animation.diacriticMode ?? 'afterLetters',
  )
  const [background, setBackground] = useState<'paper' | 'transparent'>('paper')
  const [pauseBeforeSec, setPauseBeforeSec] = useState(1)
  const [pauseAfterSec, setPauseAfterSec] = useState(1)
  const abortRef = useRef<AbortController | null>(null)

  const pageSize = useMemo(() => {
    const { widthPt, heightPt } = resolvePagePt(doc)
    return { w: Math.round(widthPt as number), h: Math.round(heightPt as number) }
  }, [doc])

  const effectiveFps = Math.max(1, Math.min(60, Math.round(fps)))
  const staticRasterSize = useMemo(() => {
    const scale = (dpi * staticScale) / 72
    return {
      width: Math.round(pageSize.w * scale),
      height: Math.round(pageSize.h * scale),
    }
  }, [dpi, pageSize.h, pageSize.w, staticScale])
  const staticPixelCount = staticRasterSize.width * staticRasterSize.height

  function assertPixelCap(width: number, height: number) {
    const pixels = width * height
    if (pixels > MAX_EXPORT_PIXELS) {
      throw new Error(
        `Export is ${width} × ${height} (${pixels.toLocaleString()} px), above the 16,777,216 px limit.`,
      )
    }
  }

  function resolveSize(): { width: number; height: number } {
    if (resPreset === 'page') {
      // Scale page points to the selected quality profile DPI; cap longest edge at 4096 for FFmpeg.wasm
      const profileDpi = EXPORT_QUALITY_PROFILE_DPI[qualityProfile]
      const scale = profileDpi / 72
      let w = Math.round(pageSize.w * scale)
      let h = Math.round(pageSize.h * scale)
      const maxEdge = 4096
      if (Math.max(w, h) > maxEdge) {
        const ratio = maxEdge / Math.max(w, h)
        w = Math.round(w * ratio)
        h = Math.round(h * ratio)
      }
      // Ensure even dimensions (required by libx264)
      w = w % 2 === 0 ? w : w - 1
      h = h % 2 === 0 ? h : h - 1
      return { width: w, height: h }
    }
    const hit = SOCIAL_RES.find((r) => r.id === resPreset)
    if (hit) return { width: hit.width, height: hit.height }
    return { width: pageSize.w, height: pageSize.h }
  }

  const [exportScope, setExportScope] = useState<'active' | 'all'>('all')

  async function onExportStatic() {
    setBusy(true)
    setError(null)
    try {
      const ext = format === 'jpg' ? 'jpg' : format
      const pages = exportScope === 'all' ? doc.pages : doc.pages.filter((p) => p.id === doc.activePageId)
      const renderQuality = EXPORT_QUALITY_PROFILE_TIER[qualityProfile]
      const rasterDpi = dpi * staticScale

      if (format === 'png' || format === 'jpg') {
        assertPixelCap(staticRasterSize.width, staticRasterSize.height)
      }

      if (format === 'pdf' && pages.length > 1) {
        const blob = await exportBookPdf(doc, {
          quality: renderQuality,
          pageIds: pages.map((p) => p.id),
        })
        downloadBlob(blob, doc.docName.replace(/\.wrdoc$/, '') + '.pdf')
      } else if (pages.length > 1) {
        // Multi-page raster/SVG: download each page as a numbered file
        for (let i = 0; i < pages.length; i++) {
          const page = pages[i]!
          const pageDoc = { ...doc, activePageId: page.id }
          const ctx = createRenderContext(pageDoc, { quality: renderQuality })
          const scene = await buildDocumentScene(ctx)
          const blob = await exportScene(ctx, scene, { format, dpi: rasterDpi })
          downloadBlob(blob, `page-${String(i + 1).padStart(2, '0')}.${ext}`)
          // Small delay between downloads to avoid browser blocking
          if (i < pages.length - 1) await new Promise((r) => setTimeout(r, 250))
        }
      } else {
        // Single page export
        const pageDoc = pages.length === 1 && pages[0]!.id !== doc.activePageId
          ? { ...doc, activePageId: pages[0]!.id }
          : doc
        const ctx = createRenderContext(pageDoc, { quality: renderQuality })
        const scene = await buildDocumentScene(ctx)
        const blob = await exportScene(ctx, scene, { format, dpi: rasterDpi })
        downloadBlob(blob, `handwriting.${ext}`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setBusy(false)
    }
  }

  async function onExportVideo() {
    setBusy(true)
    setError(null)
    setProgress({ frame: 0, total: 1, ratio: 0, phase: 'frames' })
    const ac = new AbortController()
    abortRef.current = ac
    try {
      const renderQuality = EXPORT_QUALITY_PROFILE_TIER[qualityProfile]
      // Fast preview: prefer lower FPS when still on the default 24fps.
      const exportFps =
        qualityProfile === 'preview' && fpsPreset === '24'
          ? Math.min(effectiveFps, 15)
          : effectiveFps
      const ctx = createRenderContext(doc, { quality: renderQuality })
      const scene = await buildDocumentScene(ctx)
      const { width, height } = resolveSize()
      assertPixelCap(width, height)
      const activeBlock =
        doc.blocks.find((b) => b.id === doc.activeBlockId) ?? doc.blocks[0]
      const writeDir =
        activeBlock?.style.textDirection === 'ltr'
          ? 'ltr'
          : activeBlock?.style.textDirection === 'rtl'
            ? 'rtl'
            : doc.textDirection === 'ltr'
              ? 'ltr'
              : 'rtl'
      const blob = await exportWritingAnimationVideo(ctx, scene, {
        format: videoFormat,
        fps: exportFps,
        speed,
        pauseBetweenLines,
        naturalPauses,
        diacriticDelay,
        diacriticMode,
        letterDelay: animation.letterDelay ?? 0,
        wordPause: animation.wordPause ?? 1,
        linePause: animation.linePause ?? 1,
        acceleration: animation.acceleration ?? 0,
        naturalVariation: animation.naturalVariation ?? 0.15,
        pauseBeforeMs: Math.max(0, pauseBeforeSec) * 1000,
        pauseAfterMs: Math.max(0, pauseAfterSec) * 1000,
        revealMode: 'writing',
        width,
        height,
        background,
        seed: doc.writingMotion?.seed ?? doc.layout.seed ?? 42,
        writeDir,
        durationMs: durationMode === 'fixed' ? durationSec * 1000 : undefined,
        signal: ac.signal,
        onProgress: (p) =>
          setProgress({
            frame: p.frame,
            total: p.totalFrames,
            ratio: p.ratio,
            phase: p.phase,
          }),
      })
      downloadBlob(blob, `handwriting.${videoFormat}`)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        setError('Export cancelled')
      } else {
        const msg =
          e instanceof Error
            ? e.message
            : typeof e === 'string'
              ? e
              : 'Video export failed'
        setError(msg || 'Video export failed')
      }
    } finally {
      abortRef.current = null
      setBusy(false)
      setProgress(null)
    }
  }

  function onCancel() {
    abortRef.current?.abort()
  }

  function onSaveWrdoc() {
    void runDiskSave('save', {
      doc,
      fileSession,
      setSaveStatus,
      setFileSession,
      setDocName,
      getLatestDoc: () => useEditorStore.getState().document,
    })
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label>Export mode</Label>
        <Select value={mode} onValueChange={(v) => setMode(v as ExportMode)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="static">Static</SelectItem>
            <SelectItem value="animated">Animated (Video)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label>Quality profile</Label>
        <Select
          value={qualityProfile}
          onValueChange={(v) => {
            const next = v as ExportQualityProfile
            setQualityProfile(next)
            if (mode === 'static') setDpi(EXPORT_QUALITY_PROFILE_DPI[next])
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="preview">Preview — lower fidelity (faster)</SelectItem>
            <SelectItem value="standard">Standard — matches canvas effects</SelectItem>
            <SelectItem value="production">Production — canvas effects + 300 DPI</SelectItem>
          </SelectContent>
        </Select>
        {qualityProfile === 'preview' && (
          <p className="text-[10px] text-amber-800/80">
            Preview uses reduced effect intensity and lower resolution. Choose Standard or
            Production for output that matches the editor canvas.
          </p>
        )}
      </div>

      {mode === 'static' ? (
        <>
          <Select value={format} onValueChange={(v) => setFormat(v as ExportFormat)}>
            <SelectTrigger>
              <SelectValue placeholder="Format" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="png">PNG image</SelectItem>
              <SelectItem value="jpg">JPG image</SelectItem>
              <SelectItem value="svg">SVG vector</SelectItem>
              <SelectItem value="pdf">PDF document</SelectItem>
            </SelectContent>
          </Select>
          {(format === 'png' || format === 'jpg') && (
            <>
              <Select value={String(dpi)} onValueChange={(v) => setDpi(Number(v))}>
                <SelectTrigger>
                  <SelectValue placeholder="DPI" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="96">96 DPI</SelectItem>
                  <SelectItem value="144">144 DPI</SelectItem>
                  <SelectItem value="300">300 DPI</SelectItem>
                  <SelectItem value="600">600 DPI</SelectItem>
                </SelectContent>
              </Select>
              <Select value={String(staticScale)} onValueChange={(v) => setStaticScale(Number(v))}>
                <SelectTrigger>
                  <SelectValue placeholder="Scale" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1x scale</SelectItem>
                  <SelectItem value="2">2x scale</SelectItem>
                  <SelectItem value="4">4x scale</SelectItem>
                </SelectContent>
              </Select>
              <p className={`text-[10px] ${staticPixelCount > MAX_EXPORT_PIXELS ? 'text-red-700' : 'text-stone-500'}`}>
                Output: {staticRasterSize.width} × {staticRasterSize.height}px (
                {staticPixelCount.toLocaleString()} px)
              </p>
            </>
          )}
          {doc.pages.length > 1 && (
            <Select value={exportScope} onValueChange={(v) => setExportScope(v as 'active' | 'all')}>
              <SelectTrigger>
                <SelectValue placeholder="Pages" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All pages ({doc.pages.length})</SelectItem>
                <SelectItem value="active">Active page only</SelectItem>
              </SelectContent>
            </Select>
          )}
          <div className="flex flex-col gap-2">
            <Button onClick={onExportStatic} disabled={busy} className="w-full">
              {busy ? 'Exporting…' : `Download ${format.toUpperCase()}`}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => window.open('/print', '_blank')}>
              Print (A4 / Letter)
            </Button>
            <Button variant="secondary" className="w-full" onClick={onSaveWrdoc}>
              Save .wrdoc
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1">
            <Label>Video format</Label>
            <Select
              value={videoFormat}
              onValueChange={(v) => setVideoFormat(v as VideoExportFormat)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mp4">MP4 (H.264) — best compatibility</SelectItem>
                <SelectItem value="webm">WebM — faster preview</SelectItem>
                <SelectItem value="gif">GIF — universal, no audio</SelectItem>
              </SelectContent>
            </Select>
            {videoFormat === 'mp4' && (
              <p className="text-[10px] text-stone-500">
                Encoded with FFmpeg.wasm in the browser from this site (no external CDN). First
                MP4 may take a moment to load the encoder. Transparent backgrounds flatten to
                white. If MP4 fails, try WebM.
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Label>Resolution</Label>
            <Select value={resPreset} onValueChange={(v) => setResPreset(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="page">
                  Page ({pageSize.w} × {pageSize.h})
                </SelectItem>
                {SOCIAL_RES.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(() => {
              const { width, height } = resolveSize()
              const pixels = width * height
              return (
                <p className={`text-[10px] ${pixels > MAX_EXPORT_PIXELS ? 'text-red-700' : 'text-stone-500'}`}>
                  Output: {width} × {height}px ({pixels.toLocaleString()} px)
                </p>
              )
            })()}
          </div>
          <div className="space-y-1">
            <Label>Frame rate</Label>
            <Select
              value={fpsPreset}
              onValueChange={(v) => {
                const next = v as FpsPreset
                setFpsPreset(next)
                if (next !== 'custom') setFps(Number(next))
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="24">24 FPS</SelectItem>
                <SelectItem value="30">30 FPS</SelectItem>
                <SelectItem value="60">60 FPS</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select>
            {fpsPreset === 'custom' && (
              <ControlSlider
                label="Custom FPS"
                value={fps}
                min={1}
                max={60}
                step={1}
                display={`${fps} fps`}
                onChange={(v) => setFps(Math.round(v))}
              />
            )}
            <p className="text-[10px] text-stone-500">Using {effectiveFps} FPS (max 60).</p>
          </div>
          <div className="space-y-1">
            <Label>Duration</Label>
            <Select
              value={durationMode}
              onValueChange={(v) => setDurationMode(v as DurationMode)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto (from writing speed)</SelectItem>
                <SelectItem value="fixed">Fixed length</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {durationMode === 'fixed' && (
            <ControlSlider
              label="Seconds"
              value={durationSec}
              min={2}
              max={30}
              step={1}
              display={`${durationSec}s`}
              onChange={setDurationSec}
            />
          )}
          <ControlSlider
            label="Speed"
            value={speed}
            min={0.25}
            max={3}
            step={0.05}
            display={`${speed.toFixed(2)}x`}
            onChange={setSpeed}
          />
          <div className="space-y-1">
            <ControlSlider
              label="Pause before"
              value={pauseBeforeSec}
              min={0}
              max={5}
              step={0.1}
              display={`${pauseBeforeSec.toFixed(1)}s`}
              onChange={setPauseBeforeSec}
            />
            <p className="text-[10px] text-stone-400">Full page visible before writing starts (preview + export).</p>
          </div>
          <div className="space-y-1">
            <ControlSlider
              label="Pause after"
              value={pauseAfterSec}
              min={0}
              max={5}
              step={0.1}
              display={`${pauseAfterSec.toFixed(1)}s`}
              onChange={setPauseAfterSec}
            />
            <p className="text-[10px] text-stone-400">Hold completed writing at the end (preview + export).</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label>Pause between lines</Label>
            <Switch checked={pauseBetweenLines} onCheckedChange={setPauseBetweenLines} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label>Natural pauses</Label>
            <Switch checked={naturalPauses} onCheckedChange={setNaturalPauses} />
          </div>
          <div className="space-y-1">
            <Label>Harakat order</Label>
            <Select
              value={diacriticMode}
              onValueChange={(v) => setDiacriticMode(v as 'afterLetters' | 'withCharacter')}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="afterLetters">Diacritic order (letters first)</SelectItem>
                <SelectItem value="withCharacter">Character order (with letters)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label>Harakat delay</Label>
              <input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={diacriticDelay}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (!Number.isFinite(v)) return
                  setDiacriticDelay(Math.min(1, Math.max(0, v)))
                }}
                className="h-7 w-20 rounded border border-stone-300 bg-white px-2 text-right text-[11px] tabular-nums"
                aria-label="Harakat delay"
              />
            </div>
            <p className="text-[10px] text-stone-400">0 = simultaneous · 1 = full letter gap</p>
          </div>
          <div className="space-y-1">
            <Label>Background</Label>
            <Select
              value={videoFormat === 'mp4' ? 'paper' : background}
              onValueChange={(v) => setBackground(v as 'paper' | 'transparent')}
              disabled={videoFormat === 'mp4'}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="paper">Current paper (white)</SelectItem>
                <SelectItem value="transparent" disabled={videoFormat === 'mp4'}>
                  Transparent{videoFormat === 'mp4' ? ' (WebM only)' : ''}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {progress && (
            <div className="space-y-1 rounded border border-stone-200 bg-stone-50 p-2">
              <div className="text-[11px] text-stone-600">
                {progress.phase === 'encode'
                  ? `Encoding ${videoFormat.toUpperCase()}…`
                  : `Rendering frames… ${progress.frame} / ${progress.total}`}
              </div>
              <div className="h-1.5 overflow-hidden rounded bg-stone-200">
                <div
                  className="h-full bg-stone-800 transition-[width]"
                  style={{ width: `${Math.round(progress.ratio * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Button onClick={onExportVideo} disabled={busy} className="w-full">
              {busy ? 'Exporting…' : `Export ${videoFormat.toUpperCase()}`}
            </Button>
            {busy && (
              <Button type="button" variant="outline" className="w-full" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button variant="secondary" className="w-full" onClick={onSaveWrdoc} disabled={busy}>
              Save .wrdoc
            </Button>
          </div>
        </>
      )}

      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  )
}

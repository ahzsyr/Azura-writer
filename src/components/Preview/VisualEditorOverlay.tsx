'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { blocksOnPage } from '@/lib/document'
import { groupTransformCss } from '@/lib/rendering/SvgRenderer'
import { BlockContextMenu } from '@/components/shell/BlockContextMenu'
import { FloatingFormatBar } from '@/components/Preview/FloatingFormatBar'
import {
  snapTransform,
  buildSnapLines,
  buildBlockSnapTargets,
  computeSafeAreaRect,
  type SelectionAabb,
} from '@/lib/guides'
import { isImageSignature, type WriterBlock } from '@/lib/document'
import { applySignatureImageFile, pickSignatureImageFile } from '@/lib/signature/loadSignatureImage'

type Props = {
  pageZoom: number
  pageWidth: number
  pageHeight: number
  /** @deprecated unused — kept for call-site compatibility */
  svgHostRef?: React.RefObject<HTMLDivElement | null>
}

type DragMode =
  | 'move'
  | 'scale-se'
  | 'scale-ne'
  | 'scale-sw'
  | 'scale-nw'
  | 'resize-e'
  | 'resize-w'
  | 'resize-n'
  | 'resize-s'
  | 'rotate'
  | 'marquee'
  | null

type Bounds = { x: number; y: number; width: number; height: number }
type BlockXf = {
  xPt: number
  yPt: number
  scale: number
  rotationDeg: number
  width?: number
  height?: number
}

function outlineStyle(type: string): string {
  if (type === 'signature') return '1px dashed #44403c'
  if (type === 'date') return '1px dotted #44403c'
  if (type === 'writer') return '1px dashed #78716c'
  return '1px solid #44403c'
}

function isEmptyImageSignatureSlot(b: WriterBlock): boolean {
  if (b.type !== 'signature') return false
  if (isImageSignature(b)) return false
  return b.templateSlot === 'signature-image' || !b.text.trim()
}

function syntheticSignatureFrame(b: WriterBlock): Bounds {
  const width = Math.max(
    80,
    b.blockTransform.width ??
      ('imageWidthPt' in b && typeof b.imageWidthPt === 'number' ? b.imageWidthPt : 160) ??
      160,
  )
  const height = Math.max(40, b.blockTransform.height ?? 64)
  return { x: 0, y: 0, width, height }
}

/** Visual center of transformed ink in page coordinates (scale/rotate invariant). */
function inkVisualCenter(bt: BlockXf, bounds: Bounds): { x: number; y: number } {
  return {
    x: bounds.x + bounds.width / 2 + bt.xPt,
    y: bounds.y + bounds.height / 2 + bt.yPt,
  }
}

export function VisualEditorOverlay({ pageZoom, pageWidth, pageHeight }: Props) {
  const selected = useEditorStore((s) => s.selectedBlock)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)
  const editingBlockId = useEditorStore((s) => s.editingBlockId)
  const setSelected = useEditorStore((s) => s.setSelectedBlock)
  const selectBlock = useEditorStore((s) => s.selectBlock)
  const clearSelection = useEditorStore((s) => s.clearSelection)
  const enterContentEdit = useEditorStore((s) => s.enterContentEdit)
  const exitContentEdit = useEditorStore((s) => s.exitContentEdit)
  const blockBoundsMap = useEditorStore((s) => s.blockBoundsMap)
  const inkLayers = useEditorStore((s) => s.inkLayers)
  const doc = useEditorStore((s) => s.document)
  const block = doc.blockTransform
  const beginBlockTransform = useEditorStore((s) => s.beginBlockTransform)
  const applyTransformDeltaToSelection = useEditorStore(
    (s) => s.applyTransformDeltaToSelection,
  )
  const commitBlockTransform = useEditorStore((s) => s.commitBlockTransform)
  const setText = useEditorStore((s) => s.setText)
  const updateDateBlock = useEditorStore((s) => s.updateDateBlock)
  const updateSignatureBlock = useEditorStore((s) => s.updateSignatureBlock)
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const groupSelected = useEditorStore((s) => s.groupSelected)
  const ungroupSelected = useEditorStore((s) => s.ungroupSelected)
  const alignSelected = useEditorStore((s) => s.alignSelected)
  const guidePrefs = useEditorStore((s) => s.guidePrefs)
  const setActiveSnapLines = useEditorStore((s) => s.setActiveSnapLines)
  const [hover, setHover] = useState(false)
  const [liveAngle, setLiveAngle] = useState<number | null>(null)
  const [marquee, setMarquee] = useState<{
    x0: number
    y0: number
    x1: number
    y1: number
  } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{
    mode: DragMode
    startX: number
    startY: number
    origX: number
    origY: number
    origScale: number
    origRotation: number
    origWidth: number
    origHeight: number
    centerClientX: number
    centerClientY: number
    baseAabb: SelectionAabb
    pageRectLeft: number
    pageRectTop: number
  } | null>(null)
  const lastClick = useRef<{ id: string; t: number } | null>(null)

  const pageBlocks = blocksOnPage(doc)
  const activeBlock = pageBlocks.find((b) => b.id === doc.activeBlockId)
  const activeType = activeBlock?.type ?? 'text'
  const layerBounds = doc.activeBlockId
    ? inkLayers.find((l) => l.blockId === doc.activeBlockId)?.bounds
    : undefined
  // Never fall back to global inkBounds — that is often another block's AABB and
  // steals pointer hits from older text boxes after adding a new one.
  const activeBounds: Bounds | undefined =
    layerBounds ??
    (doc.activeBlockId ? blockBoundsMap[doc.activeBlockId] : undefined) ??
    (activeBlock && isEmptyImageSignatureSlot(activeBlock)
      ? syntheticSignatureFrame(activeBlock)
      : undefined)

  const angle = block.rotationDeg ?? 0
  const chromeTransform = activeBounds
    ? groupTransformCss(block, activeBounds)
    : undefined

  const multi = selectedBlockIds.length > 1
  const canGroup = selectedBlockIds.length >= 2
  const canUngroup = selectedBlockIds.some((id) => {
    const b = doc.blocks.find((x) => x.id === id)
    return Boolean(b?.groupId)
  })

  let sharedLeft = Infinity
  let sharedTop = Infinity
  let sharedRight = -Infinity
  let sharedBottom = -Infinity
  if (multi) {
    for (const id of selectedBlockIds) {
      const b = doc.blocks.find((x) => x.id === id)
      if (!b) continue
      const ib =
        inkLayers.find((l) => l.blockId === id)?.bounds ?? blockBoundsMap[id]
      if (!ib) continue
      const c = inkVisualCenter(b.blockTransform, ib)
      const hw = (ib.width * b.blockTransform.scale) / 2
      const hh = (ib.height * b.blockTransform.scale) / 2
      sharedLeft = Math.min(sharedLeft, c.x - hw)
      sharedTop = Math.min(sharedTop, c.y - hh)
      sharedRight = Math.max(sharedRight, c.x + hw)
      sharedBottom = Math.max(sharedBottom, c.y + hh)
    }
  }

  const boundsFor = useCallback(
    (id: string): Bounds | undefined => {
      const ink =
        inkLayers.find((l) => l.blockId === id)?.bounds ?? blockBoundsMap[id]
      if (ink) return ink
      const b = pageBlocks.find((x) => x.id === id)
      if (b && isEmptyImageSignatureSlot(b)) return syntheticSignatureFrame(b)
      return undefined
    },
    [inkLayers, blockBoundsMap, pageBlocks],
  )

  const onPointerDown = useCallback(
    (mode: DragMode, e: React.PointerEvent, blockId?: string) => {
      if (editingBlockId) return
      const state = useEditorStore.getState()
      const id = blockId ?? state.document.activeBlockId
      const targetBlock = state.document.blocks.find((b) => b.id === id)
      if (!targetBlock || targetBlock.locked) return
      const bounds =
        state.inkLayers.find((l) => l.blockId === id)?.bounds ??
        state.blockBoundsMap[id] ??
        (targetBlock && isEmptyImageSignatureSlot(targetBlock)
          ? syntheticSignatureFrame(targetBlock)
          : undefined)
      if (!bounds) return

      const xf = targetBlock.blockTransform
      e.stopPropagation()
      e.preventDefault()
      setSelected(true)
      beginBlockTransform()
      const el = e.currentTarget as HTMLElement
      el.setPointerCapture(e.pointerId)
      const box = el.closest('[data-page-root]') as HTMLElement | null
      const rect = box?.getBoundingClientRect()
      const vis = inkVisualCenter(xf, bounds)
      const centerClientX = rect ? rect.left + vis.x * pageZoom : e.clientX
      const centerClientY = rect ? rect.top + vis.y * pageZoom : e.clientY

      const ids =
        state.selectedBlockIds.length > 0
          ? state.selectedBlockIds
          : id
            ? [id]
            : []
      const isMulti = ids.length > 1
      let baseAabb: SelectionAabb
      if (isMulti) {
        let left = Infinity
        let top = Infinity
        let right = -Infinity
        let bottom = -Infinity
        for (const sid of ids) {
          const sb = state.document.blocks.find((x) => x.id === sid)
          if (!sb) continue
          const ib =
            state.inkLayers.find((l) => l.blockId === sid)?.bounds ??
            state.blockBoundsMap[sid]
          if (!ib) continue
          const c = inkVisualCenter(sb.blockTransform, ib)
          const hw = (ib.width * sb.blockTransform.scale) / 2
          const hh = (ib.height * sb.blockTransform.scale) / 2
          left = Math.min(left, c.x - hw)
          top = Math.min(top, c.y - hh)
          right = Math.max(right, c.x + hw)
          bottom = Math.max(bottom, c.y + hh)
        }
        baseAabb = {
          left,
          top,
          right,
          bottom,
          cx: (left + right) / 2,
          cy: (top + bottom) / 2,
        }
      } else {
        const hw = (bounds.width * xf.scale) / 2
        const hh = (bounds.height * xf.scale) / 2
        const cx = bounds.x + bounds.width / 2 + xf.xPt
        const cy = bounds.y + bounds.height / 2 + xf.yPt
        baseAabb = {
          left: cx - hw,
          top: cy - hh,
          right: cx + hw,
          bottom: cy + hh,
          cx,
          cy,
        }
      }
      drag.current = {
        mode,
        startX: e.clientX,
        startY: e.clientY,
        origX: xf.xPt,
        origY: xf.yPt,
        origScale: xf.scale,
        origRotation: xf.rotationDeg ?? 0,
        origWidth: xf.width ?? Math.max(100, bounds.width),
        origHeight: xf.height ?? Math.max(40, bounds.height),
        centerClientX,
        centerClientY,
        baseAabb,
        pageRectLeft: rect?.left ?? 0,
        pageRectTop: rect?.top ?? 0,
      }
    },
    [editingBlockId, setSelected, beginBlockTransform, pageZoom],
  )

  const snapGuideLines = useMemo(() => {
    const safe = computeSafeAreaRect(pageWidth, pageHeight, guidePrefs.safeArea)
    const pageLines = buildSnapLines({
      widthPt: pageWidth,
      heightPt: pageHeight,
      margins: doc.layout?.margins ?? { top: 0, right: 0, bottom: 0, left: 0 },
      pageSize: doc.pageSize,
      prefs: guidePrefs,
      safe,
    })
    const selectedSet = new Set(
      selectedBlockIds.length ? selectedBlockIds : [doc.activeBlockId ?? ''],
    )
    const blockLines = buildBlockSnapTargets(
      pageBlocks.map((b) => {
        const ib = boundsFor(b.id) ?? { x: 0, y: 0, width: 24, height: 20 }
        return {
          id: b.id,
          inkX: ib.x,
          inkY: ib.y,
          inkW: ib.width,
          inkH: ib.height,
          xPt: b.blockTransform.xPt,
          yPt: b.blockTransform.yPt,
          scale: b.blockTransform.scale,
          locked: b.locked ?? false,
          visible: b.visible !== false,
        }
      }),
      selectedSet,
    )
    return [...pageLines, ...blockLines]
  }, [
    pageWidth,
    pageHeight,
    guidePrefs,
    doc.layout?.margins,
    doc.pageSize,
    pageBlocks,
    boundsFor,
    selectedBlockIds,
    doc.activeBlockId,
  ])

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!drag.current) return
      const rawDx = (e.clientX - drag.current.startX) / pageZoom
      const rawDy = (e.clientY - drag.current.startY) / pageZoom
      const mode = drag.current.mode
      if (mode === 'marquee') {
        const x1 = (e.clientX - drag.current.pageRectLeft) / pageZoom
        const y1 = (e.clientY - drag.current.pageRectTop) / pageZoom
        setMarquee({
          x0: drag.current.origX,
          y0: drag.current.origY,
          x1,
          y1,
        })
        return
      }
      if (mode === 'move') {
        const snapped = snapTransform({
          dx: rawDx,
          dy: rawDy,
          baseAabb: drag.current.baseAabb,
          guideLines: snapGuideLines,
          prefs: guidePrefs,
          skipSnap: e.altKey,
        })
        setActiveSnapLines(snapped.activeLines)
        applyTransformDeltaToSelection({ dx: snapped.xPt, dy: snapped.yPt })
      } else if (mode === 'rotate') {
        const a0 = Math.atan2(
          drag.current.startY - drag.current.centerClientY,
          drag.current.startX - drag.current.centerClientX,
        )
        const a1 = Math.atan2(
          e.clientY - drag.current.centerClientY,
          e.clientX - drag.current.centerClientX,
        )
        let deltaDeg = ((a1 - a0) * 180) / Math.PI
        let next = drag.current.origRotation + deltaDeg
        if (e.shiftKey) {
          next = Math.round(next / 15) * 15
          deltaDeg = next - drag.current.origRotation
        }
        setLiveAngle(next)
        applyTransformDeltaToSelection({ dRotation: deltaDeg })
      } else if (mode === 'resize-e') {
        applyTransformDeltaToSelection({ dWidth: rawDx / Math.max(0.01, drag.current.origScale) })
      } else if (mode === 'resize-w') {
        const dW = -rawDx / Math.max(0.01, drag.current.origScale)
        applyTransformDeltaToSelection({
          dWidth: dW,
          dx: rawDx,
        })
      } else if (mode === 'resize-s') {
        applyTransformDeltaToSelection({ dHeight: rawDy / Math.max(0.01, drag.current.origScale) })
      } else if (mode === 'resize-n') {
        const dH = -rawDy / Math.max(0.01, drag.current.origScale)
        applyTransformDeltaToSelection({
          dHeight: dH,
          dy: rawDy,
        })
      } else if (mode?.startsWith('scale')) {
        const delta = Math.max(rawDx, rawDy) * 0.004
        applyTransformDeltaToSelection({ dScale: delta })
      }
    },
    [
      pageZoom,
      applyTransformDeltaToSelection,
      snapGuideLines,
      guidePrefs,
      setActiveSnapLines,
    ],
  )

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!drag.current) return
      const mode = drag.current.mode
      ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
      if (mode === 'marquee' && marquee) {
        const left = Math.min(marquee.x0, marquee.x1)
        const right = Math.max(marquee.x0, marquee.x1)
        const top = Math.min(marquee.y0, marquee.y1)
        const bottom = Math.max(marquee.y0, marquee.y1)
        const state = useEditorStore.getState()
        const hits = blocksOnPage(state.document)
          .filter((b) => b.visible !== false && !b.locked)
          .filter((b) => {
            const ib =
              state.inkLayers.find((l) => l.blockId === b.id)?.bounds ??
              state.blockBoundsMap[b.id]
            if (!ib) return false
            const c = inkVisualCenter(b.blockTransform, ib)
            return c.x >= left && c.x <= right && c.y >= top && c.y <= bottom
          })
          .map((b) => b.id)
        if (hits.length) {
          for (let i = 0; i < hits.length; i++) {
            state.selectBlock(hits[i]!, { additive: i > 0 })
          }
        } else {
          state.clearSelection()
        }
        setMarquee(null)
        drag.current = null
        return
      }
      drag.current = null
      setLiveAngle(null)
      commitBlockTransform()
      setActiveSnapLines([])
    },
    [commitBlockTransform, setActiveSnapLines, marquee],
  )

  const handleBlockPointerDown = useCallback(
    (id: string, e: React.PointerEvent) => {
      e.stopPropagation()
      const now = Date.now()
      const prev = lastClick.current
      const isDouble = prev && prev.id === id && now - prev.t < 350
      lastClick.current = { id, t: now }

      if (isDouble) {
        enterContentEdit(id)
        return
      }

      selectBlock(id, {
        additive: e.shiftKey,
        toggle: e.metaKey || e.ctrlKey,
      })

      // Select + drag in one gesture (store update is sync).
      if (!e.shiftKey && !e.metaKey && !e.ctrlKey) {
        onPointerDown('move', e, id)
      }
    },
    [enterContentEdit, selectBlock, onPointerDown],
  )

  const editingBlock = editingBlockId
    ? doc.blocks.find((b) => b.id === editingBlockId)
    : null
  const editingBounds = editingBlockId ? boundsFor(editingBlockId) : undefined
  const editingText =
    editingBlock?.type === 'date'
      ? editingBlock.date
      : editingBlock && 'text' in editingBlock
        ? editingBlock.text
        : doc.text

  const showChrome = selected || hover
  const displayAngle = liveAngle ?? angle
  const distributeSelected = useEditorStore((s) => s.distributeSelected)

  return (
    <div
      className="pointer-events-none absolute left-0 top-0"
      style={{ width: pageWidth, height: pageHeight }}
    >
      {/* Full-page hit layer for marquee / deselect (keeps chrome pointer-events opt-in). */}
      <div
        className="pointer-events-auto absolute inset-0"
        style={{ zIndex: 0 }}
        onPointerDown={(e) => {
          if (editingBlockId) {
            exitContentEdit()
            return
          }
          const box = (e.currentTarget.parentElement as HTMLElement) ?? e.currentTarget
          const rect = box.getBoundingClientRect()
          const x0 = (e.clientX - rect.left) / pageZoom
          const y0 = (e.clientY - rect.top) / pageZoom
          clearSelection()
          drag.current = {
            mode: 'marquee',
            startX: e.clientX,
            startY: e.clientY,
            origX: x0,
            origY: y0,
            origScale: 1,
            origRotation: 0,
            origWidth: 0,
            origHeight: 0,
            centerClientX: 0,
            centerClientY: 0,
            baseAabb: { left: 0, top: 0, right: 0, bottom: 0, cx: 0, cy: 0 },
            pageRectLeft: rect.left,
            pageRectTop: rect.top,
          }
          setMarquee({ x0, y0, x1: x0, y1: y0 })
          ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      />

      <div className="pointer-events-none absolute inset-0" style={{ zIndex: 1 }}>
      <FloatingFormatBar />

      {/* Empty image-signature drop zones (dashed frames). */}
      {pageBlocks
        .filter((b) => b.visible !== false && isEmptyImageSignatureSlot(b))
        .map((b) => {
          const ib = boundsFor(b.id)
          if (!ib) return null
          return (
            <div
              key={`drop-${b.id}`}
              className="pointer-events-auto absolute flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-stone-400/80 bg-white/70 text-center shadow-sm backdrop-blur-[1px]"
              style={{
                left: ib.x,
                top: ib.y,
                width: Math.max(80, ib.width),
                height: Math.max(48, ib.height),
                transform: groupTransformCss(b.blockTransform, ib),
                transformOrigin: '0 0',
              }}
              onPointerDown={(e) => {
                e.stopPropagation()
                selectBlock(b.id)
              }}
              onClick={(e) => {
                e.stopPropagation()
                selectBlock(b.id)
                void pickSignatureImageFile().then((loaded) => {
                  if (loaded) updateSignatureBlock(b.id, loaded)
                })
              }}
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
                e.dataTransfer.dropEffect = 'copy'
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                const file = e.dataTransfer.files?.[0]
                if (!file) return
                void applySignatureImageFile(file, (loaded) => updateSignatureBlock(b.id, loaded))
              }}
              role="button"
              aria-label="Drop or click to upload signature image"
            >
              <span className="px-2 text-[10px] font-medium text-stone-600">Drop image</span>
              <span className="px-2 text-[9px] text-stone-400">or click to upload</span>
            </div>
          )
        })}

      {marquee && (
        <div
          className="pointer-events-none absolute border border-sky-500/80 bg-sky-400/10"
          style={{
            left: Math.min(marquee.x0, marquee.x1),
            top: Math.min(marquee.y0, marquee.y1),
            width: Math.abs(marquee.x1 - marquee.x0),
            height: Math.abs(marquee.y1 - marquee.y0),
          }}
        />
      )}

      {/* Hit targets for every visible block (select / multi-select / double-click edit). */}
      {[...pageBlocks]
        .filter((b) => b.visible !== false)
        .sort((a, b) => a.zIndex - b.zIndex)
        .map((b) => {
          const ib = boundsFor(b.id)
          if (!ib) return null
          const isActiveChrome =
            selected &&
            !editingBlockId &&
            b.id === doc.activeBlockId &&
            activeBounds &&
            chromeTransform
          // Active selection chrome owns pointer events for the primary block.
          if (isActiveChrome) return null
          const isSelected = selectedBlockIds.includes(b.id)
          return (
            <div
              key={`hit-${b.id}`}
              className="pointer-events-auto absolute cursor-pointer"
              style={{
                left: ib.x,
                top: ib.y,
                width: Math.max(24, ib.width),
                height: Math.max(20, ib.height),
                transform: groupTransformCss(b.blockTransform, ib),
                transformOrigin: '0 0',
                outline: isSelected ? outlineStyle(b.type) : undefined,
                outlineOffset: 3,
                opacity: isSelected ? 0.85 : 1,
                background: isSelected ? 'rgba(68, 64, 60, 0.03)' : undefined,
              }}
              onPointerDown={(e) => handleBlockPointerDown(b.id, e)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onClick={(e) => {
                e.stopPropagation()
                setSelected(true)
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                selectBlock(b.id)
                setMenu({ x: e.clientX, y: e.clientY })
              }}
              role="button"
              aria-label={`Select ${b.type} block`}
            />
          )
        })}

      {multi && selected && Number.isFinite(sharedLeft) && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: sharedLeft - 4,
            top: sharedTop - 4,
            width: sharedRight - sharedLeft + 8,
            height: sharedBottom - sharedTop + 8,
            outline: '1px solid #78716c',
            outlineOffset: 0,
          }}
        />
      )}

      {selected && !editingBlockId && activeBounds && chromeTransform && (
        <div
          className="pointer-events-auto absolute cursor-move"
          style={{
            left: activeBounds.x,
            top: activeBounds.y,
            width: Math.max(24, activeBounds.width),
            height: Math.max(20, activeBounds.height),
            transform: chromeTransform,
            transformOrigin: '0 0',
            outline: showChrome ? outlineStyle(activeType) : '1px dashed transparent',
            outlineOffset: 3,
            background: showChrome ? 'rgba(68, 64, 60, 0.03)' : undefined,
          }}
          onPointerDown={(e) => {
            e.stopPropagation()
            const now = Date.now()
            const prev = lastClick.current
            const id = doc.activeBlockId
            const isDouble = prev && prev.id === id && now - prev.t < 350
            lastClick.current = { id, t: now }
            if (isDouble && id) {
              enterContentEdit(id)
              return
            }
            if (e.shiftKey || e.metaKey || e.ctrlKey) {
              selectBlock(doc.activeBlockId, {
                additive: e.shiftKey,
                toggle: e.metaKey || e.ctrlKey,
              })
            }
            onPointerDown('move', e, id)
          }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          onClick={(e) => {
            e.stopPropagation()
            setSelected(true)
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setSelected(true)
            setMenu({ x: e.clientX, y: e.clientY })
          }}
          role="button"
          aria-label="Move handwriting block"
        >
          {showChrome && (
            <>
              {multi && (
              <div
                className="pointer-events-auto absolute left-1/2 top-0 z-10 flex -translate-x-1/2 -translate-y-[5.5rem] items-center gap-1 rounded-md border border-stone-300 bg-[#f7f3ea] px-1.5 py-1 shadow-sm"
                onPointerDown={(e) => e.stopPropagation()}
              >
                    <span className="px-1 text-[10px] text-stone-600">
                      {selectedBlockIds.length} selected
                    </span>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => alignSelected('left')}
                    >
                      Align L
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => alignSelected('center')}
                    >
                      Align C
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => alignSelected('right')}
                    >
                      Align R
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => alignSelected('top')}
                    >
                      Align T
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => alignSelected('middle')}
                    >
                      Align M
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => alignSelected('bottom')}
                    >
                      Align B
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => distributeSelected('horizontal')}
                    >
                      Dist H
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => distributeSelected('vertical')}
                    >
                      Dist V
                    </button>
                    {canGroup && (
                      <button
                        type="button"
                        className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                        onClick={() => groupSelected()}
                      >
                        Group
                      </button>
                    )}
                    {canUngroup && (
                      <button
                        type="button"
                        className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                        onClick={() => ungroupSelected()}
                      >
                        Ungroup
                      </button>
                    )}
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => duplicateSelected()}
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => deleteSelected()}
                    >
                      Delete
                    </button>
              </div>
              )}
              <span
                className="absolute left-1/2 top-0 flex -translate-x-1/2 -translate-y-7 flex-col items-center"
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => onPointerDown('rotate', e, doc.activeBlockId)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                aria-label="Rotate writing angle"
                title="Rotate (Shift = 15°)"
              >
                <span className="mb-0.5 h-4 w-px bg-stone-700" />
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-stone-700 bg-white text-[8px] shadow-sm">
                  ↻
                </span>
                {liveAngle != null && (
                  <span className="mt-0.5 rounded bg-stone-800 px-1 text-[9px] text-white">
                    {liveAngle.toFixed(0)}°
                  </span>
                )}
              </span>
              {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                const pos =
                  corner === 'nw'
                    ? { left: -4, top: -4 }
                    : corner === 'ne'
                      ? { right: -4, top: -4 }
                      : corner === 'sw'
                        ? { left: -4, bottom: -4 }
                        : { right: -4, bottom: -4 }
                return (
                  <span
                    key={corner}
                    className="absolute h-2.5 w-2.5 rounded-sm border border-stone-700 bg-white shadow-sm"
                    style={{ ...pos, cursor: `${corner}-resize` }}
                    onPointerDown={(e) =>
                      onPointerDown(`scale-${corner}` as DragMode, e, doc.activeBlockId)
                    }
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    aria-label={`Scale ${corner}`}
                  />
                )
              })}
              {(
                [
                  ['resize-n', { left: '50%', top: -4, marginLeft: -4, cursor: 'ns-resize' }],
                  ['resize-s', { left: '50%', bottom: -4, marginLeft: -4, cursor: 'ns-resize' }],
                  ['resize-w', { left: -4, top: '50%', marginTop: -4, cursor: 'ew-resize' }],
                  ['resize-e', { right: -4, top: '50%', marginTop: -4, cursor: 'ew-resize' }],
                ] as const
              ).map(([mode, style]) => (
                <span
                  key={mode}
                  className="absolute h-2 w-2 rounded-full border border-stone-700 bg-white shadow-sm"
                  style={style as React.CSSProperties}
                  onPointerDown={(e) => onPointerDown(mode, e, doc.activeBlockId)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  aria-label={mode}
                />
              ))}
            </>
          )}
        </div>
      )}

      {editingBlock && editingBounds && (
        <textarea
          autoFocus
          dir={
            (editingBlock.style?.textDirection ?? doc.textDirection) === 'ltr' ? 'ltr' : 'rtl'
          }
          className="pointer-events-auto absolute z-20 resize-none border border-sky-600/60 bg-transparent p-1 text-stone-900 outline-none caret-sky-700"
          style={{
            left: editingBounds.x,
            top: editingBounds.y,
            width: Math.max(
              100,
              editingBlock.blockTransform.width ?? editingBounds.width,
            ),
            height: Math.max(
              40,
              editingBlock.blockTransform.height ?? editingBounds.height,
            ),
            transform: groupTransformCss(editingBlock.blockTransform, editingBounds),
            transformOrigin: '0 0',
            fontFamily: '"Noto Naskh Arabic", "Amiri", "Scheherazade New", serif',
            fontSize: Math.max(
              12,
              (Number(editingBlock.style?.fontSize) || 18) *
                (editingBlock.blockTransform.scale || 1),
            ),
            lineHeight: String(editingBlock.style?.lineSpacing ?? 1.6),
            letterSpacing: `${Number(editingBlock.style?.letterSpacing) || 0}pt`,
          }}
          value={editingText ?? ''}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => {
            const value = e.target.value
            if (editingBlock.type === 'date') {
              updateDateBlock(editingBlock.id, { date: value, dateSource: 'fixed' })
            } else if (editingBlock.type === 'signature') {
              updateSignatureBlock(editingBlock.id, { text: value })
            } else {
              setText(value)
            }
          }}
          onBlur={() => exitContentEdit()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              exitContentEdit()
            }
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              exitContentEdit()
            }
          }}
          aria-label="Edit block content"
        />
      )}

      {menu && (
        <BlockContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} />
      )}
      </div>
    </div>
  )
}

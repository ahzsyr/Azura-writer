'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { color } from '@/lib/units'
import { blocksOnPage } from '@/lib/document'
import { BlockContextMenu } from '@/components/shell/BlockContextMenu'
import {
  snapTransform,
  buildSnapLines,
  buildBlockSnapTargets,
  computeSafeAreaRect,
  type SelectionAabb,
} from '@/lib/guides'

type Props = {
  pageZoom: number
  pageWidth: number
  pageHeight: number
}

type DragMode = 'move' | 'scale-se' | 'scale-ne' | 'scale-sw' | 'scale-nw' | 'rotate' | null

type Bounds = { x: number; y: number; width: number; height: number }
type BlockXf = { xPt: number; yPt: number; scale: number; rotationDeg: number }

function outlineStyle(type: string): string {
  if (type === 'signature') return '1px dashed #44403c'
  if (type === 'date') return '1px dotted #44403c'
  if (type === 'writer') return '1px dashed #78716c'
  return '1px solid #44403c'
}

/**
 * Match SvgRenderer.groupTransform exactly so the selection chrome
 * tracks ink under translate / rotate / scale.
 *
 * SVG: translate(x,y) translate(ox,oy) rotate scale translate(-ox,-oy)
 * where (ox,oy) is the untransformed ink AABB center in page space.
 */
function inkChromeTransform(bt: BlockXf, bounds: Bounds): string {
  const ox = bounds.width / 2
  const oy = bounds.height / 2
  const angle = bt.rotationDeg ?? 0
  return [
    `translate(${bt.xPt}px, ${bt.yPt}px)`,
    `translate(${ox}px, ${oy}px)`,
    `rotate(${angle}deg)`,
    `scale(${bt.scale})`,
    `translate(${-ox}px, ${-oy}px)`,
  ].join(' ')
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
  const setSelected = useEditorStore((s) => s.setSelectedBlock)
  const selectBlock = useEditorStore((s) => s.selectBlock)
  const clearSelection = useEditorStore((s) => s.clearSelection)
  const inkBounds = useEditorStore((s) => s.inkBounds)
  const blockBoundsMap = useEditorStore((s) => s.blockBoundsMap)
  const doc = useEditorStore((s) => s.document)
  const block = doc.blockTransform
  const beginBlockTransform = useEditorStore((s) => s.beginBlockTransform)
  const applyTransformDeltaToSelection = useEditorStore(
    (s) => s.applyTransformDeltaToSelection,
  )
  const commitBlockTransform = useEditorStore((s) => s.commitBlockTransform)
  const layout = doc.layout
  const setLayout = useEditorStore((s) => s.setLayout)
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const copyStyle = useEditorStore((s) => s.copyStyle)
  const pasteStyle = useEditorStore((s) => s.pasteStyle)
  const alignSelected = useEditorStore((s) => s.alignSelected)
  const guidePrefs = useEditorStore((s) => s.guidePrefs)
  const setActiveSnapLines = useEditorStore((s) => s.setActiveSnapLines)
  const [hover, setHover] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{
    mode: DragMode
    startX: number
    startY: number
    origX: number
    origY: number
    origScale: number
    origRotation: number
    centerClientX: number
    centerClientY: number
    /** Selection AABB at gesture start (for smart snap). */
    baseAabb: SelectionAabb
  } | null>(null)

  const pageBlocks = blocksOnPage(doc)
  const activeBlock = pageBlocks.find((b) => b.id === doc.activeBlockId)
  const activeType = activeBlock?.type ?? 'text'
  const activeBounds =
    (doc.activeBlockId && blockBoundsMap[doc.activeBlockId]) || inkBounds

  const center = inkVisualCenter(block, activeBounds)
  const angle = block.rotationDeg ?? 0
  const chromeTransform = inkChromeTransform(block, activeBounds)

  const multi = selectedBlockIds.length > 1
  let sharedLeft = Infinity
  let sharedTop = Infinity
  let sharedRight = -Infinity
  let sharedBottom = -Infinity
  if (multi) {
    for (const id of selectedBlockIds) {
      const b = doc.blocks.find((x) => x.id === id)
      if (!b) continue
      const ib = blockBoundsMap[id] ?? inkBounds
      // Axis-aligned envelope of the unrotated AABB after translate (approx for multi)
      const c = inkVisualCenter(b.blockTransform, ib)
      const hw = (ib.width * b.blockTransform.scale) / 2
      const hh = (ib.height * b.blockTransform.scale) / 2
      sharedLeft = Math.min(sharedLeft, c.x - hw)
      sharedTop = Math.min(sharedTop, c.y - hh)
      sharedRight = Math.max(sharedRight, c.x + hw)
      sharedBottom = Math.max(sharedBottom, c.y + hh)
    }
  }

  const onPointerDown = useCallback(
    (mode: DragMode, e: React.PointerEvent) => {
      e.stopPropagation()
      e.preventDefault()
      setSelected(true)
      beginBlockTransform()
      const el = e.currentTarget as HTMLElement
      el.setPointerCapture(e.pointerId)
      const box = el.closest('[data-page-root]') as HTMLElement | null
      const rect = box?.getBoundingClientRect()
      const centerClientX = rect ? rect.left + center.x * pageZoom : e.clientX
      const centerClientY = rect ? rect.top + center.y * pageZoom : e.clientY
      // Compute selection AABB at gesture start (use current multi-select envelope if multi)
      let baseAabb: SelectionAabb
      if (multi && Number.isFinite(sharedLeft)) {
        baseAabb = {
          left: sharedLeft, top: sharedTop, right: sharedRight, bottom: sharedBottom,
          cx: (sharedLeft + sharedRight) / 2, cy: (sharedTop + sharedBottom) / 2,
        }
      } else {
        const hw = (activeBounds.width * block.scale) / 2
        const hh = (activeBounds.height * block.scale) / 2
        const cx = activeBounds.x + activeBounds.width / 2 + block.xPt
        const cy = activeBounds.y + activeBounds.height / 2 + block.yPt
        baseAabb = { left: cx - hw, top: cy - hh, right: cx + hw, bottom: cy + hh, cx, cy }
      }
      drag.current = {
        mode,
        startX: e.clientX,
        startY: e.clientY,
        origX: block.xPt,
        origY: block.yPt,
        origScale: block.scale,
        origRotation: block.rotationDeg ?? 0,
        centerClientX,
        centerClientY,
        baseAabb,
      }
    },
    [
      block.xPt,
      block.yPt,
      block.scale,
      block.rotationDeg,
      setSelected,
      beginBlockTransform,
      center.x,
      center.y,
      pageZoom,
    ],
  )

  // Build combined snap guide lines once per render (static page guides + block targets)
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
    const selectedSet = new Set(selectedBlockIds.length ? selectedBlockIds : [doc.activeBlockId ?? ''])
    const blockLines = buildBlockSnapTargets(
      pageBlocks.map((b) => {
        const ib = blockBoundsMap[b.id] ?? inkBounds
        return {
          id: b.id,
          inkX: ib.x, inkY: ib.y, inkW: ib.width, inkH: ib.height,
          xPt: b.blockTransform.xPt, yPt: b.blockTransform.yPt,
          scale: b.blockTransform.scale,
          locked: b.locked ?? false,
          visible: b.visible !== false,
        }
      }),
      selectedSet,
    )
    return [...pageLines, ...blockLines]
  }, [pageWidth, pageHeight, guidePrefs, doc.layout?.margins, doc.pageSize, pageBlocks, blockBoundsMap, inkBounds, selectedBlockIds, doc.activeBlockId])

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!drag.current) return
      const rawDx = (e.clientX - drag.current.startX) / pageZoom
      const rawDy = (e.clientY - drag.current.startY) / pageZoom
      const mode = drag.current.mode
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
        const dx = snapped.xPt
        const dy = snapped.yPt
        applyTransformDeltaToSelection({ dx, dy })
      } else if (mode === 'rotate') {
        const a0 = Math.atan2(
          drag.current.startY - drag.current.centerClientY,
          drag.current.startX - drag.current.centerClientX,
        )
        const a1 = Math.atan2(
          e.clientY - drag.current.centerClientY,
          e.clientX - drag.current.centerClientX,
        )
        const deltaDeg = ((a1 - a0) * 180) / Math.PI
        applyTransformDeltaToSelection({ dRotation: deltaDeg })
      } else if (mode?.startsWith('scale')) {
        const delta = Math.max(rawDx, rawDy) * 0.004
        applyTransformDeltaToSelection({ dScale: delta })
      }
    },
    [pageZoom, applyTransformDeltaToSelection, snapGuideLines, guidePrefs, setActiveSnapLines],
  )

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!drag.current) return
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
      drag.current = null
      commitBlockTransform()
      setActiveSnapLines([])
    },
    [commitBlockTransform, setActiveSnapLines],
  )

  const showChrome = selected || hover

  return (
    <div
      className="pointer-events-none absolute left-0 top-0"
      style={{ width: pageWidth, height: pageHeight }}
      onPointerDown={() => clearSelection()}
    >
      {/* Inactive selected outlines */}
      {selected &&
        selectedBlockIds
          .filter((id) => id !== doc.activeBlockId)
          .map((id) => {
            const b = doc.blocks.find((x) => x.id === id)
            if (!b) return null
            const ib = blockBoundsMap[id] ?? inkBounds
            return (
              <div
                key={id}
                className="pointer-events-auto absolute"
                style={{
                  left: ib.x,
                  top: ib.y,
                  width: Math.max(24, ib.width),
                  height: Math.max(20, ib.height),
                  transform: inkChromeTransform(b.blockTransform, ib),
                  transformOrigin: '0 0',
                  outline: outlineStyle(b.type),
                  outlineOffset: 3,
                  opacity: 0.7,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  selectBlock(id, {
                    additive: e.shiftKey,
                    toggle: e.metaKey || e.ctrlKey,
                  })
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  selectBlock(id)
                  setMenu({ x: e.clientX, y: e.clientY })
                }}
              />
            )
          })}

      {multi && Number.isFinite(sharedLeft) && (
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
          if (e.shiftKey || e.metaKey || e.ctrlKey) {
            selectBlock(doc.activeBlockId, {
              additive: e.shiftKey,
              toggle: e.metaKey || e.ctrlKey,
            })
          }
          onPointerDown('move', e)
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
            <div
              className="pointer-events-auto absolute left-1/2 top-0 z-10 flex -translate-x-1/2 -translate-y-11 items-center gap-1 rounded-md border border-stone-300 bg-[#f7f3ea] px-1.5 py-1 shadow-sm"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {multi ? (
                <>
                  <span className="px-1 text-[10px] text-stone-600">
                    {selectedBlockIds.length} selected
                  </span>
                  <button
                    type="button"
                    className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                    onClick={() => alignSelected('left')}
                  >
                    Align
                  </button>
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
                </>
              ) : (
                <>
                  <span className="px-1 text-[10px] tabular-nums text-stone-600">
                    {Math.round(block.scale * 100)}%
                  </span>
                  <span className="px-1 text-[10px] tabular-nums text-stone-600">
                    {angle.toFixed(0)}°
                  </span>
                  <input
                    type="color"
                    value={layout.inkColor as string}
                    onChange={(e) => setLayout({ inkColor: color(e.target.value) })}
                    className="h-5 w-5 cursor-pointer rounded border border-stone-300"
                    title="Ink color"
                  />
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
                    onClick={() => copyStyle()}
                  >
                    Copy Style
                  </button>
                  <button
                    type="button"
                    className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                    onClick={() => pasteStyle()}
                  >
                    Paste Style
                  </button>
                </>
              )}
            </div>
            <span
              className="absolute left-1/2 top-0 flex -translate-x-1/2 -translate-y-7 flex-col items-center"
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => onPointerDown('rotate', e)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              aria-label="Rotate writing angle"
            >
              <span className="mb-0.5 h-4 w-px bg-stone-700" />
              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-stone-700 bg-white shadow-sm" />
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
                  className="absolute h-2 w-2 rounded-full border border-stone-700 bg-white shadow-sm"
                  style={{ ...pos, cursor: `${corner}-resize` }}
                  onPointerDown={(e) => onPointerDown(`scale-${corner}` as DragMode, e)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                />
              )
            })}
          </>
        )}
      </div>
      {menu && (
        <BlockContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} />
      )}
    </div>
  )
}

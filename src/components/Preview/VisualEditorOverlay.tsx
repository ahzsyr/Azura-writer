'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { color } from '@/lib/units'
import { blocksOnPage } from '@/lib/document'
import { groupTransformCss } from '@/lib/rendering/SvgRenderer'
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
  /** @deprecated unused — kept for call-site compatibility */
  svgHostRef?: React.RefObject<HTMLDivElement | null>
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
  const layout = doc.layout
  const setLayout = useEditorStore((s) => s.setLayout)
  const setText = useEditorStore((s) => s.setText)
  const updateDateBlock = useEditorStore((s) => s.updateDateBlock)
  const updateSignatureBlock = useEditorStore((s) => s.updateSignatureBlock)
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const copyStyle = useEditorStore((s) => s.copyStyle)
  const pasteStyle = useEditorStore((s) => s.pasteStyle)
  const copySelected = useEditorStore((s) => s.copySelected)
  const pasteBlocks = useEditorStore((s) => s.pasteBlocks)
  const groupSelected = useEditorStore((s) => s.groupSelected)
  const ungroupSelected = useEditorStore((s) => s.ungroupSelected)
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
    baseAabb: SelectionAabb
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
    (doc.activeBlockId ? blockBoundsMap[doc.activeBlockId] : undefined)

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
    (id: string): Bounds | undefined =>
      inkLayers.find((l) => l.blockId === id)?.bounds ?? blockBoundsMap[id],
    [inkLayers, blockBoundsMap],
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
        state.blockBoundsMap[id]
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
        centerClientX,
        centerClientY,
        baseAabb,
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
        const deltaDeg = ((a1 - a0) * 180) / Math.PI
        applyTransformDeltaToSelection({ dRotation: deltaDeg })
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
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
      drag.current = null
      commitBlockTransform()
      setActiveSnapLines([])
    },
    [commitBlockTransform, setActiveSnapLines],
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

  return (
    <div
      className="pointer-events-none absolute left-0 top-0"
      style={{ width: pageWidth, height: pageHeight }}
      onPointerDown={() => {
        if (editingBlockId) exitContentEdit()
        else clearSelection()
      }}
    >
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
                      value={(layout.inkColor as string) || '#1c1917'}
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
                      onClick={() => copySelected()}
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      className="rounded px-1 text-[10px] text-stone-700 hover:bg-stone-200"
                      onClick={() => pasteBlocks()}
                    >
                      Paste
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
                onPointerDown={(e) => onPointerDown('rotate', e, doc.activeBlockId)}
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
                    onPointerDown={(e) =>
                      onPointerDown(`scale-${corner}` as DragMode, e, doc.activeBlockId)
                    }
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                  />
                )
              })}
            </>
          )}
        </div>
      )}

      {editingBlock && editingBounds && (
        <textarea
          autoFocus
          dir={doc.textDirection === 'ltr' ? 'ltr' : 'rtl'}
          className="pointer-events-auto absolute z-20 resize-none rounded border border-stone-700 bg-[#f7f3ea]/95 p-2 text-sm text-stone-900 shadow-md outline-none"
          style={{
            left: editingBounds.x,
            top: editingBounds.y,
            width: Math.max(120, editingBounds.width),
            height: Math.max(40, editingBounds.height),
            transform: groupTransformCss(editingBlock.blockTransform, editingBounds),
            transformOrigin: '0 0',
            fontFamily: 'inherit',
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
          }}
          aria-label="Edit block content"
        />
      )}

      {menu && (
        <BlockContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} />
      )}
    </div>
  )
}

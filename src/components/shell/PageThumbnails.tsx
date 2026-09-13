'use client'

import { useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { PAPER_PRESETS } from '@/lib/paper/Engine'
import { blocksOnPage } from '@/lib/document'

function PageMiniPreview({
  paperColor,
  patternColor,
  pattern,
  blockCount,
  blockTypes,
}: {
  paperColor: string
  patternColor: string
  pattern?: string
  blockCount: number
  blockTypes: string[]
}) {
  const lineCount = 7
  const showLines = pattern === 'lined' || pattern === 'school' || pattern === 'exam'
  const showGrid = pattern === 'grid'

  return (
    <svg
      viewBox="0 0 48 64"
      width="48"
      height="64"
      className="block rounded-sm border border-stone-300/50 shadow-sm"
      aria-hidden="true"
    >
      {/* Paper background */}
      <rect width="48" height="64" fill={paperColor} />

      {/* Paper lines */}
      {showLines &&
        Array.from({ length: lineCount }, (_, i) => (
          <line
            key={i}
            x1="3"
            y1={10 + i * 8}
            x2="45"
            y2={10 + i * 8}
            stroke={patternColor}
            strokeWidth="0.6"
          />
        ))}

      {/* Grid */}
      {showGrid && (
        <>
          {Array.from({ length: 6 }, (_, i) => (
            <line key={`h${i}`} x1="0" y1={8 + i * 10} x2="48" y2={8 + i * 10} stroke={patternColor} strokeWidth="0.5" />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <line key={`v${i}`} x1={8 + i * 10} y1="0" x2={8 + i * 10} y2="64" stroke={patternColor} strokeWidth="0.5" />
          ))}
        </>
      )}

      {/* Content indicators — small lines for text blocks */}
      {blockTypes.slice(0, 5).map((type, i) => {
        const isText = type === 'text'
        const isSpecial = type === 'signature' || type === 'date' || type === 'writer'
        const color = isText ? 'rgba(30,30,30,0.4)' : 'rgba(37,99,235,0.45)'
        const y = 14 + i * 9
        const width = isText ? 28 + (i % 3) * 5 : 18
        if (isSpecial) {
          return (
            <rect key={i} x={28} y={y} width={width} height="3" rx="1" fill={color} />
          )
        }
        return (
          <rect key={i} x={3} y={y} width={width} height="2.5" rx="0.8" fill={color} />
        )
      })}

      {/* Block count badge */}
      {blockCount > 0 && (
        <g>
          <rect x="34" y="54" width="11" height="8" rx="1.5" fill="rgba(30,30,30,0.5)" />
          <text x="39.5" y="60" fontSize="5" fill="white" textAnchor="middle" fontFamily="monospace">{blockCount}</text>
        </g>
      )}
    </svg>
  )
}

export function PageThumbnails({
  orientation = 'horizontal',
}: {
  orientation?: 'horizontal' | 'vertical'
}) {
  const doc = useEditorStore((s) => s.document)
  const setActivePage = useEditorStore((s) => s.setActivePage)
  const setPageLocked = useEditorStore((s) => s.setPageLocked)
  const setPageVisible = useEditorStore((s) => s.setPageVisible)
  const addPage = useEditorStore((s) => s.addPage)
  const removePage = useEditorStore((s) => s.removePage)
  const movePageUp = useEditorStore((s) => s.movePageUp)
  const movePageDown = useEditorStore((s) => s.movePageDown)
  const duplicateActivePage = useEditorStore((s) => s.duplicateActivePage)
  const renamePage = useEditorStore((s) => s.renamePage)
  const reorderPages = useEditorStore((s) => s.reorderPages)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropId, setDropId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')

  const paper = PAPER_PRESETS.find((p) => p.id === doc.paperId)
  const paperColor = paper?.baseColor ?? '#f7f3ea'
  const patternColor = paper?.patternColor ?? 'rgba(100,120,200,0.18)'
  const pattern = paper?.pattern ?? undefined

  const isVertical = orientation === 'vertical'
  const listClass = view === 'list'
    ? 'flex flex-col gap-1.5 overflow-y-auto'
    : isVertical
      ? 'grid grid-cols-2 gap-1.5 overflow-y-auto'
      : 'flex gap-2 overflow-x-auto pb-1'

  function commitRename(pageId: string) {
    const name = draftName.trim()
    if (name) renamePage(pageId, name)
    setRenamingId(null)
  }

  function onDropPage(targetId: string) {
    if (!dragId || dragId === targetId) {
      setDragId(null)
      setDropId(null)
      return
    }
    const ordered = doc.pages.map((p) => p.id)
    const from = ordered.indexOf(dragId)
    const to = ordered.indexOf(targetId)
    if (from >= 0 && to >= 0) {
      ordered.splice(from, 1)
      ordered.splice(to, 0, dragId)
      reorderPages(ordered)
    }
    setDragId(null)
    setDropId(null)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] ui-muted">
          Page {doc.pages.findIndex((p) => p.id === doc.activePageId) + 1} / {doc.pages.length}
        </span>
        <div className="flex rounded-md border border-stone-200 p-0.5 text-[10px]">
          {(['grid', 'list'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`rounded px-1.5 py-0.5 capitalize ${
                view === mode ? 'bg-stone-800 text-white' : 'text-stone-500 hover:bg-stone-100'
              }`}
              onClick={() => setView(mode)}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>
      <div className={listClass}>
        {doc.pages.map((p) => {
          const active = p.id === doc.activePageId
          const isFirst = p.pageNumber === 1
          const isLast = p.pageNumber === doc.pages.length
          const pageBlocks = blocksOnPage(doc, p.id)
          const blockCount = pageBlocks.length
          const blockTypes = pageBlocks.map((b) => b.type)
          const list = view === 'list'

          return (
            <div
              key={p.id}
              draggable={renamingId !== p.id}
              onDragStart={() => setDragId(p.id)}
              onDragEnter={() => setDropId(p.id)}
              onDragOver={(e) => e.preventDefault()}
              onDragEnd={() => {
                setDragId(null)
                setDropId(null)
              }}
              onDrop={() => onDropPage(p.id)}
              className={`group relative shrink-0 rounded-md border p-1.5 transition-all cursor-pointer ${
                active
                  ? 'border-stone-700 ring-1 ring-stone-700 bg-stone-50/80 shadow-sm'
                  : 'border-stone-200 hover:border-stone-400 hover:shadow-sm'
              } ${dragId === p.id ? 'opacity-60' : ''}`}
            >
              {dropId === p.id && dragId !== p.id && (
                <div className="absolute -top-1 left-1 right-1 h-0.5 rounded-full bg-stone-800" />
              )}
              <div
                role="button"
                tabIndex={0}
                className={list ? 'flex w-full items-center gap-2 text-left' : 'block w-full text-left'}
                onClick={() => setActivePage(p.id)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter' || e.key === ' ') setActivePage(p.id)
                }}
                onDoubleClick={() => {
                  setRenamingId(p.id)
                  setDraftName(p.name)
                }}
                title={p.name}
              >
                <PageMiniPreview
                  paperColor={paperColor}
                  patternColor={patternColor}
                  pattern={pattern}
                  blockCount={blockCount}
                  blockTypes={blockTypes}
                />
                <div className={list ? 'min-w-0 flex-1' : ''}>
                  {renamingId === p.id ? (
                    <input
                      className="mt-1 w-full rounded border border-stone-300 bg-white px-1 py-0.5 text-[10px]"
                      value={draftName}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={() => commitRename(p.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(p.id)
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                    />
                  ) : (
                    <div className={`${list ? '' : 'mt-1 text-center'} truncate text-[10px] text-stone-500`}>
                      {p.locked ? '[Locked] ' : p.visible === false ? '[Hidden] ' : ''}
                      {p.name}
                    </div>
                  )}
                  {list && (
                    <div className="text-[9px] text-stone-400">
                      {blockCount} layer{blockCount === 1 ? '' : 's'}
                    </div>
                  )}
                </div>
              </div>
              {active && (
                <div className="mt-1.5 flex flex-wrap gap-0.5">
                  <button
                    type="button"
                    className="rounded px-1 py-0.5 text-[9px] text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                    onClick={() => movePageUp(p.id)}
                    disabled={isFirst}
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="rounded px-1 py-0.5 text-[9px] text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                    onClick={() => movePageDown(p.id)}
                    disabled={isLast}
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="rounded px-1 py-0.5 text-[9px] text-stone-500 hover:bg-stone-100"
                    onClick={() => setPageLocked(p.id, !p.locked)}
                    title={p.locked ? 'Unlock' : 'Lock'}
                  >
                    {p.locked ? '🔓' : '🔒'}
                  </button>
                  <button
                    type="button"
                    className="rounded px-1 py-0.5 text-[9px] text-stone-500 hover:bg-stone-100"
                    onClick={() => setPageVisible(p.id, p.visible === false)}
                    title={p.visible === false ? 'Show' : 'Hide'}
                  >
                    {p.visible === false ? 'Show' : 'Hide'}
                  </button>
                  <button
                    type="button"
                    className="rounded px-1 py-0.5 text-[9px] text-stone-500 hover:bg-stone-100"
                    onClick={() => duplicateActivePage()}
                    title="Duplicate"
                  >
                    Dup
                  </button>
                  {doc.pages.length > 1 && (
                    <button
                      type="button"
                      className="rounded px-1 py-0.5 text-[9px] text-red-500 hover:bg-red-50"
                      onClick={() => removePage(p.id)}
                      title="Delete page"
                    >
                      Del
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className="flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-stone-300 py-1.5 text-[11px] text-stone-500 hover:border-stone-500 hover:bg-stone-50/60 transition-colors"
        onClick={addPage}
        title="Add new page"
      >
        <span>+</span>
        <span>Add page</span>
      </button>
    </div>
  )
}

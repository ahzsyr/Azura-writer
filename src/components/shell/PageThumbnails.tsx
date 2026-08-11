'use client'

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

  const paper = PAPER_PRESETS.find((p) => p.id === doc.paperId)
  const paperColor = paper?.baseColor ?? '#f7f3ea'
  const patternColor = paper?.patternColor ?? 'rgba(100,120,200,0.18)'
  const pattern = paper?.pattern ?? undefined

  const isVertical = orientation === 'vertical'
  const listClass = isVertical
    ? 'flex flex-col gap-1.5 overflow-y-auto'
    : 'flex gap-2 overflow-x-auto pb-1'

  return (
    <div className="flex flex-col gap-1">
      <div className={listClass}>
        {doc.pages.map((p) => {
          const active = p.id === doc.activePageId
          const isFirst = p.pageNumber === 1
          const isLast = p.pageNumber === doc.pages.length
          const pageBlocks = blocksOnPage(doc, p.id)
          const blockCount = pageBlocks.length
          const blockTypes = pageBlocks.map((b) => b.type)

          return (
            <div
              key={p.id}
              className={`group shrink-0 rounded-md border p-1.5 transition-all cursor-pointer ${
                active
                  ? 'border-stone-700 ring-1 ring-stone-700 bg-stone-50/80 shadow-sm'
                  : 'border-stone-200 hover:border-stone-400 hover:shadow-sm'
              }`}
            >
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => setActivePage(p.id)}
                title={p.name}
              >
                <PageMiniPreview
                  paperColor={paperColor}
                  patternColor={patternColor}
                  pattern={pattern}
                  blockCount={blockCount}
                  blockTypes={blockTypes}
                />
                <div className="mt-1 max-w-[3.5rem] truncate text-[10px] text-stone-500 text-center">
                  {p.locked ? '🔒' : p.visible === false ? '🙈' : ''}
                  {p.name}
                </div>
              </button>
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

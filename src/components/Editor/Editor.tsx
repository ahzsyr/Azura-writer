'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Undo2, Redo2 } from 'lucide-react'

export function Editor() {
  const text = useEditorStore((s) => s.document.text)
  const dir = useEditorStore((s) => s.document.textDirection ?? 'rtl')
  const setText = useEditorStore((s) => s.setText)
  const setTextDirection = useEditorStore((s) => s.setTextDirection)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)

  return (
    <div className="flex shrink-0 flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label>Text</Label>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant={dir === 'rtl' ? 'secondary' : 'ghost'}
            onClick={() => setTextDirection('rtl')}
          >
            RTL
          </Button>
          <Button
            type="button"
            size="sm"
            variant={dir === 'ltr' ? 'secondary' : 'ghost'}
            onClick={() => setTextDirection('ltr')}
          >
            LTR
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={undo} aria-label="Undo">
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={redo} aria-label="Redo">
            <Redo2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <textarea
        dir={dir}
        lang={dir === 'rtl' ? 'ar' : 'en'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        spellCheck={false}
        className="h-36 w-full resize-y rounded-md border border-stone-300 bg-white p-3 text-base leading-relaxed text-stone-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-stone-400"
        style={{
          direction: dir,
          textAlign: dir === 'rtl' ? 'right' : 'left',
          unicodeBidi: 'isolate',
        }}
        placeholder={dir === 'rtl' ? 'اكتب نصاً عربياً...' : 'Type your text…'}
      />
    </div>
  )
}

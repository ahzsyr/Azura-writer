'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import {
  getBuiltinFonts,
  refreshBuiltinFontsFromServer,
  type FontAsset,
} from '@/lib/fonts/FontLoader'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { useEffect, useRef, useState } from 'react'

export function FontSelector() {
  const fontId = useEditorStore((s) => s.document.fontId)
  const customFonts = useEditorStore((s) => s.document.customFonts)
  const setFontId = useEditorStore((s) => s.setFontId)
  const addCustomFont = useEditorStore((s) => s.addCustomFont)
  const inputRef = useRef<HTMLInputElement>(null)
  const [fonts, setFonts] = useState<FontAsset[]>(() => getBuiltinFonts())

  useEffect(() => {
    let cancelled = false
    void refreshBuiltinFontsFromServer().then((list) => {
      if (!cancelled) setFonts(list)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-2">
      <Select value={fontId} onValueChange={setFontId}>
        <SelectTrigger>
          <SelectValue placeholder="Select Arabic font" />
        </SelectTrigger>
        <SelectContent>
          {fonts.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.label}
            </SelectItem>
          ))}
          {customFonts.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.name} (custom)
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <input
        ref={inputRef}
        type="file"
        accept=".ttf,.otf,font/ttf,font/otf"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          const buf = await file.arrayBuffer()
          const bytes = new Uint8Array(buf)
          let binary = ''
          for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
          const dataUrl = `data:font/ttf;base64,${btoa(binary)}`
          const id = `custom-${file.name.replace(/\W+/g, '-').toLowerCase()}`
          addCustomFont(id, file.name.replace(/\.(ttf|otf)$/i, ''), dataUrl)
        }}
      />
      <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => inputRef.current?.click()}>
        Upload TTF / OTF font
      </Button>
      <p className="text-[10px] text-stone-500">
        Or drop <code className="rounded bg-stone-100 px-0.5">.ttf</code> /{' '}
        <code className="rounded bg-stone-100 px-0.5">.otf</code> files into{' '}
        <code className="rounded bg-stone-100 px-0.5">public/fonts/</code> — they appear
        automatically.
      </p>
    </div>
  )
}

'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import {
  getBuiltinFonts,
  refreshBuiltinFontsFromServer,
  type FontAsset,
} from '@/lib/fonts/FontLoader'
import { FONT_FILE_METADATA, groupFontsByCategory } from '@/lib/fonts/fontFileMeta'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { useEffect, useMemo, useRef, useState } from 'react'

const DEFAULT_PREVIEW = 'بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيم'
const CATEGORY_LABELS: Record<string, string> = {
  Handwriting: 'Calligraphy / Handwriting',
}

export function FontSelector() {
  const fontId = useEditorStore((s) => s.document.fontId)
  const customFonts = useEditorStore((s) => s.document.customFonts)
  const setFontId = useEditorStore((s) => s.setFontId)
  const addCustomFont = useEditorStore((s) => s.addCustomFont)
  const inputRef = useRef<HTMLInputElement>(null)
  const [fonts, setFonts] = useState<FontAsset[]>(() => getBuiltinFonts())
  const groupedFonts = useMemo(
    () =>
      groupFontsByCategory(
        fonts.map((font) => ({
          ...font,
          ...(FONT_FILE_METADATA[font.id] ?? {}),
        })),
      ),
    [fonts],
  )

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
          {groupedFonts.map((group) => (
            <div key={group.category}>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-400">
                {CATEGORY_LABELS[group.category] ?? group.category}
              </div>
              {group.fonts.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  <span className="flex flex-col">
                    <span>{f.label}</span>
                    <span className="text-[11px] text-stone-500" dir="rtl" style={{ fontFamily: f.family }}>
                      {f.previewText ?? DEFAULT_PREVIEW}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </div>
          ))}
          {customFonts.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-400">
                Custom
              </div>
              {customFonts.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  <span className="flex flex-col">
                    <span>{f.name} (custom)</span>
                    <span className="text-[11px] text-stone-500" dir="rtl">
                      {DEFAULT_PREVIEW}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </div>
          )}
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
      <Button type="button" variant="default" size="sm" className="w-full" onClick={() => inputRef.current?.click()}>
        Import font file
      </Button>
      <p className="text-[10px] text-stone-500">
        Use calligraphy fonts, or import a <code className="rounded bg-stone-100 px-0.5">.ttf</code> /{' '}
        <code className="rounded bg-stone-100 px-0.5">.otf</code> file for this document.
      </p>
    </div>
  )
}

'use client'

import { useState, useEffect } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { BUILT_IN_TEMPLATES } from '@/lib/templates/registry'
import { listUserTemplates, deleteUserTemplate } from '@/lib/templates/userTemplates'
import { getTemplateThumbnailSvg } from '@/lib/templates/thumbnails'
import type { DocumentTemplate } from '@/lib/document/template'
import { Button } from '@/components/ui/button'
import { FileText, Trash2, X } from 'lucide-react'
import { openDocumentFromDisk } from '@/components/shell/FileMenu'

type Tab = 'builtin' | 'user'

const TAG_LABELS: Record<string, string> = {
  layout: 'Layout',
  poetry: 'Poetry',
  'formal-close': 'Formal close',
}

const CATEGORY_LABELS: Record<string, string> = {
  blank: 'Blank',
  letter: 'Letter',
  journal: 'Journal',
  certificate: 'Certificate',
  social: 'Social',
  custom: 'Custom',
}

function TemplateCard({
  tpl,
  onSelect,
  onDelete,
}: {
  tpl: DocumentTemplate
  onSelect: () => void
  onDelete?: () => void
}) {
  return (
    <button
      type="button"
      className="group relative flex flex-col items-start rounded-lg border ui-border ui-chrome hover:border-[var(--accent)] hover:shadow-md transition-all text-left focus-visible:ring-2 focus-visible:ring-[var(--accent)] overflow-hidden"
      onClick={onSelect}
    >
      {/* Thumbnail swatch */}
      <div
        className="w-full aspect-[3/4] overflow-hidden"
        style={{ background: tpl.thumbnailColor ?? '#f0ebe0' }}
      >
        {/* Inline SVG data URL — next/image is not useful here */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getTemplateThumbnailSvg(tpl.id)}
          alt={tpl.name}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
      {/* Card info */}
      <div className="w-full px-3 py-2.5">
        <p className="truncate text-sm font-medium">{tpl.name}</p>
        <p className="text-[11px] ui-muted mt-0.5 truncate">{tpl.description}</p>
        <span className="mt-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ui-muted border ui-border">
          {CATEGORY_LABELS[tpl.category] ?? tpl.category}
        </span>
      </div>
      {/* Delete button for user templates */}
      {onDelete && (
        <button
          type="button"
          className="absolute top-2 right-2 hidden group-hover:flex h-6 w-6 items-center justify-center rounded bg-black/40 text-white hover:bg-red-600 transition-colors"
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
          title="Delete template"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}
    </button>
  )
}

export function TemplatePickerModal() {
  const open = useEditorStore((s) => s.showTemplatePicker)
  const setOpen = useEditorStore((s) => s.setShowTemplatePicker)
  const newDocument = useEditorStore((s) => s.newDocument)
  const newDocumentFromTemplate = useEditorStore((s) => s.newDocumentFromTemplate)

  const [tab, setTab] = useState<Tab>('builtin')
  const [userTemplates, setUserTemplates] = useState<DocumentTemplate[]>([])
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setUserTemplates(listUserTemplates())
    }
  }, [open])

  if (!open) return null

  const tagOptions = Array.from(
    new Set(BUILT_IN_TEMPLATES.flatMap((tpl) => tpl.tags ?? [])),
  )
  const builtInTemplates = selectedTag
    ? BUILT_IN_TEMPLATES.filter((tpl) => tpl.tags?.includes(selectedTag))
    : BUILT_IN_TEMPLATES

  function handleSelect(id: string) {
    newDocumentFromTemplate(id)
  }

  function handleBlank() {
    newDocument()
    setOpen(false)
  }

  function handleOpenFile() {
    setOpen(false)
    void openDocumentFromDisk()
  }

  function handleDeleteUser(id: string) {
    deleteUserTemplate(id)
    setUserTemplates(listUserTemplates())
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Choose a template"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex h-[85vh] max-h-[640px] w-full max-w-2xl flex-col rounded-xl border ui-border ui-chrome shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b ui-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">New Document</h2>
            <p className="text-xs ui-muted mt-0.5">Choose a template or start from scratch.</p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Quick actions */}
        <div className="flex gap-2 border-b ui-border px-5 py-3">
          <Button type="button" size="sm" variant="secondary" onClick={handleBlank}>
            Blank document
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={handleOpenFile}>
            Open file…
          </Button>
        </div>

        {/* Tabs */}
        <div className="flex gap-0 border-b ui-border px-5">
          {(['builtin', 'user'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              className={`px-4 py-2.5 text-sm border-b-2 transition-colors ${
                tab === t
                  ? 'border-[var(--accent)] text-[var(--accent)]'
                  : 'border-transparent ui-muted hover:text-[var(--fg)]'
              }`}
              onClick={() => setTab(t)}
            >
              {t === 'builtin' ? 'Built-in' : `My Templates${userTemplates.length ? ` (${userTemplates.length})` : ''}`}
            </button>
          ))}
        </div>

        {/* Template grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'builtin' && (
            <>
              {tagOptions.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className={`rounded-full border px-2.5 py-1 text-xs ${
                      selectedTag === null
                        ? 'border-stone-800 bg-stone-800 text-white'
                        : 'ui-border bg-white ui-muted hover:text-[var(--fg)]'
                    }`}
                    onClick={() => setSelectedTag(null)}
                  >
                    All
                  </button>
                  {tagOptions.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className={`rounded-full border px-2.5 py-1 text-xs ${
                        selectedTag === tag
                          ? 'border-stone-800 bg-stone-800 text-white'
                          : 'ui-border bg-white ui-muted hover:text-[var(--fg)]'
                      }`}
                      onClick={() => setSelectedTag(tag)}
                    >
                      {TAG_LABELS[tag] ?? tag}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {builtInTemplates.map((tpl) => (
                  <TemplateCard key={tpl.id} tpl={tpl} onSelect={() => handleSelect(tpl.id)} />
                ))}
              </div>
            </>
          )}
          {tab === 'user' && (
            userTemplates.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center ui-muted">
                <FileText className="h-10 w-10 opacity-30" />
                <p className="text-sm">No saved templates yet.</p>
                <p className="text-xs">Save your current document as a template from the Templates panel.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {userTemplates.map((tpl) => (
                  <TemplateCard
                    key={tpl.id}
                    tpl={tpl}
                    onSelect={() => handleSelect(tpl.id)}
                    onDelete={() => handleDeleteUser(tpl.id)}
                  />
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}

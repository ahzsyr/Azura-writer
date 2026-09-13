'use client'

import { useState, useEffect } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { BUILT_IN_TEMPLATES } from '@/lib/templates/registry'
import { listUserTemplates, deleteUserTemplate } from '@/lib/templates/userTemplates'
import type { DocumentTemplate, TemplateCategory } from '@/lib/document/template'
import { Button } from '@/components/ui/button'
import { FileText, Trash2, Plus } from 'lucide-react'

const CATEGORY_OPTIONS: Array<{ value: TemplateCategory; label: string }> = [
  { value: 'blank', label: 'Blank' },
  { value: 'letter', label: 'Letter' },
  { value: 'journal', label: 'Journal' },
  { value: 'certificate', label: 'Certificate' },
  { value: 'social', label: 'Social' },
  { value: 'custom', label: 'Custom' },
]

const TAG_LABELS: Record<string, string> = {
  layout: 'Layout',
  poetry: 'Poetry',
  'formal-close': 'Formal close',
}

function MiniCard({
  tpl,
  onSelect,
  onDelete,
}: {
  tpl: DocumentTemplate
  onSelect: () => void
  onDelete?: () => void
}) {
  return (
    <div className="group flex items-center gap-2 rounded-md border ui-border p-2 hover:bg-[var(--panel-card)] transition-colors">
      <div
        className="h-10 w-8 shrink-0 rounded flex items-center justify-center"
        style={{ background: tpl.thumbnailColor ?? '#f0ebe0' }}
      >
        <FileText className="h-4 w-4 opacity-30" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{tpl.name}</p>
        <p className="truncate text-[10px] ui-muted">{tpl.description}</p>
      </div>
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          className="rounded px-2 py-1 text-[10px] border ui-border ui-chrome hover:bg-[var(--accent)] hover:text-white transition-colors"
          onClick={onSelect}
        >
          Use
        </button>
        {onDelete && (
          <button
            type="button"
            className="hidden group-hover:flex h-6 w-6 items-center justify-center rounded hover:bg-red-100 hover:text-red-600 transition-colors"
            onClick={onDelete}
            title="Delete template"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  )
}

export function TemplatesPanel() {
  const newDocumentFromTemplate = useEditorStore((s) => s.newDocumentFromTemplate)
  const saveCurrentAsTemplate = useEditorStore((s) => s.saveCurrentAsTemplate)
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)

  const [userTemplates, setUserTemplates] = useState<DocumentTemplate[]>([])
  const [saving, setSaving] = useState(false)
  const [saveName, setSaveName] = useState('')
  const [saveDescription, setSaveDescription] = useState('')
  const [saveCategory, setSaveCategory] = useState<TemplateCategory>('custom')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  useEffect(() => {
    setUserTemplates(listUserTemplates())
  }, [])

  function refreshUserTemplates() {
    setUserTemplates(listUserTemplates())
  }

  function handleDeleteUser(id: string) {
    deleteUserTemplate(id)
    refreshUserTemplates()
  }

  function handleSave() {
    if (!saveName.trim()) return
    saveCurrentAsTemplate(saveName.trim(), saveDescription.trim(), saveCategory)
    setSaving(false)
    setSaveName('')
    setSaveDescription('')
    setSaveCategory('custom')
    refreshUserTemplates()
  }

  const tagOptions = Array.from(
    new Set(BUILT_IN_TEMPLATES.flatMap((tpl) => tpl.tags ?? [])),
  )
  const builtInTemplates = selectedTag
    ? BUILT_IN_TEMPLATES.filter((tpl) => tpl.tags?.includes(selectedTag))
    : BUILT_IN_TEMPLATES

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] ui-muted">Templates</p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          onClick={() => setShowTemplatePicker(true)}
        >
          Browse
        </Button>
      </div>

      {/* Built-in templates */}
      <div className="space-y-1.5">
        <p className="text-[10px] uppercase tracking-[0.1em] ui-muted font-medium">Built-in</p>
        {tagOptions.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className={`rounded-full border px-2 py-0.5 text-[10px] ${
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
                className={`rounded-full border px-2 py-0.5 text-[10px] ${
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
        {builtInTemplates.map((tpl) => (
          <MiniCard
            key={tpl.id}
            tpl={tpl}
            onSelect={() => newDocumentFromTemplate(tpl.id)}
          />
        ))}
      </div>

      {/* User templates */}
      {userTemplates.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] uppercase tracking-[0.1em] ui-muted font-medium">My Templates</p>
          {userTemplates.map((tpl) => (
            <MiniCard
              key={tpl.id}
              tpl={tpl}
              onSelect={() => newDocumentFromTemplate(tpl.id)}
              onDelete={() => handleDeleteUser(tpl.id)}
            />
          ))}
        </div>
      )}

      {/* Save current doc as template */}
      <div className="border-t ui-border pt-3">
        {saving ? (
          <div className="space-y-2">
            <input
              type="text"
              className="w-full rounded border ui-border bg-transparent px-2 py-1 text-xs focus:outline-none"
              placeholder="Template name"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              autoFocus
            />
            <input
              type="text"
              className="w-full rounded border ui-border bg-transparent px-2 py-1 text-xs focus:outline-none"
              placeholder="Description (optional)"
              value={saveDescription}
              onChange={(e) => setSaveDescription(e.target.value)}
            />
            <select
              className="w-full rounded border ui-border bg-transparent px-2 py-1 text-xs focus:outline-none"
              value={saveCategory}
              onChange={(e) => setSaveCategory(e.target.value as TemplateCategory)}
            >
              {CATEGORY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <div className="flex gap-1.5">
              <Button
                type="button"
                size="sm"
                className="flex-1 h-7 text-xs"
                onClick={handleSave}
                disabled={!saveName.trim()}
              >
                Save
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => setSaving(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="w-full h-7 text-xs gap-1.5 justify-start"
            onClick={() => setSaving(true)}
          >
            <Plus className="h-3 w-3" />
            Save current as template
          </Button>
        )}
      </div>
    </div>
  )
}

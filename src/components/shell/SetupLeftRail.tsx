'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { PageSizeControls } from '@/components/shell/PageSizeControls'
import { PaperSelector } from '@/components/PaperSelector/PaperSelector'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AddElementMenu } from '@/components/shell/ComposeLeftRail'

/** Setup mode — guided page/paper then first elements. */
export function SetupLeftRail() {
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)
  const setWorkspaceLayout = useEditorStore((s) => s.setWorkspaceLayout)
  const blockCount = useEditorStore((s) => s.document.blocks.length)

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-stone-800">Set up your page</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
          Choose size and paper, then add text or a signature. You can switch layouts anytime.
        </p>
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] ui-muted">1 · Page size</Label>
        <PageSizeControls />
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] ui-muted">2 · Paper</Label>
        <PaperSelector />
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] ui-muted">3 · First elements</Label>
        <AddElementMenu />
      </div>

      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-full"
        onClick={() => setShowTemplatePicker(true)}
      >
        Or choose a template
      </Button>

      {blockCount > 0 && (
        <Button
          type="button"
          size="sm"
          className="w-full"
          onClick={() => setWorkspaceLayout('compose')}
        >
          Continue in Compose
        </Button>
      )}
    </div>
  )
}

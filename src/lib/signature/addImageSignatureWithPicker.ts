import { useEditorStore } from '@/hooks/useEditorStore'
import { pickSignatureImageFile } from '@/lib/signature/loadSignatureImage'

/** Create an empty image-signature block and immediately open the file picker. */
export async function addImageSignatureWithPicker(): Promise<string | null> {
  const store = useEditorStore.getState()
  store.addSignatureBlock('', 'simple', { mode: 'image' })
  const blockId = useEditorStore.getState().selectedBlockIds[0] ?? null
  if (!blockId) return null
  const loaded = await pickSignatureImageFile()
  if (loaded) {
    useEditorStore.getState().updateSignatureBlock(blockId, loaded)
  }
  return blockId
}

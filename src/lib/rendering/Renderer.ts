import type { RenderContext, RenderOutput, RendererCapabilities } from '@/lib/rendering/RenderContext'
import type { DocumentScene } from '@/types/SceneGraph'

export interface Renderer {
  readonly id: string
  readonly capabilities: RendererCapabilities
  render(ctx: RenderContext, scene: DocumentScene): RenderOutput
}

export const SVG_CAPABILITIES: RendererCapabilities = {
  supportsFilters: true,
  supportsGradients: true,
  supportsBlur: true,
  supportsVectorPDF: true,
  supportsGPU: false,
}

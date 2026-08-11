import type { EffectNode } from '@/lib/effects/EffectGraph'
import { registerEffectNode } from '@/lib/effects/EffectGraph'
import { registerEffectMeta, type EffectMeta } from '@/lib/effects/docEffects'

export type PluginKind = 'pen' | 'paper' | 'export' | 'assistant' | 'import' | 'filter' | 'effect'

export type PluginContext = {
  registerPen?: (id: string) => void
  registerPaper?: (id: string) => void
  registerEffect?: (node: EffectNode, meta?: EffectMeta) => void
}

export interface Plugin<TKind extends PluginKind = PluginKind> {
  kind: TKind
  id: string
  register(ctx: PluginContext): void
}

const plugins: Plugin[] = []

export function registerPlugin(plugin: Plugin) {
  if (plugins.some((p) => p.id === plugin.id)) {
    return
  }
  plugins.push(plugin)
  plugin.register({
    registerEffect(node, meta) {
      registerEffectNode(node)
      if (meta) registerEffectMeta(node.id, meta)
    },
  })
}

export function listPlugins(kind?: PluginKind): Plugin[] {
  return kind ? plugins.filter((p) => p.kind === kind) : [...plugins]
}

/** Test helper — clear registered plugins (does not remove EFFECT_REGISTRY nodes). */
export function resetPluginsForTests() {
  plugins.length = 0
}

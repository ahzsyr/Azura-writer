import { registerPlugin, listPlugins } from '@/lib/plugins/registry'
import { inkFadePlugin } from '@/lib/plugins/effects/inkFade'

let didBoot = false

/** Register bundled effect plugins once (idempotent). */
export function registerBuiltinPlugins() {
  if (didBoot) return
  didBoot = true
  registerPlugin(inkFadePlugin)
}

/** Test helper */
export function resetBuiltinPluginsBootForTests() {
  didBoot = false
}

export function builtinPluginCount(): number {
  return listPlugins('effect').filter((p) => p.id.startsWith('builtin-')).length
}

registerBuiltinPlugins()

/**
 * Per-mode workspace slot distribution and section order.
 * Every mode includes the full NavSection set — only order and slots differ.
 */

import { NAV_GROUPS, type NavGroup } from '@/components/shell/navGroups'
import type { NavSection } from '@/hooks/slices/types'
import type { WorkspaceLayoutId } from '@/lib/workspace/layout'

export type WorkspaceSlotId =
  | 'add'
  | 'pages'
  | 'layers'
  | 'inspector'
  | 'sectionPanel'
  | 'guidedSetup'
  | 'calligraphyFocus'
  | 'leftNav'

export type WorkspaceChromeKind = 'full' | 'compact' | 'present'

export type WorkspaceLayoutConfig = {
  chrome: WorkspaceChromeKind
  /** Full permutation of every NavSection — never a subset. */
  sectionOrder: NavSection[]
  defaultSection: NavSection
  left: WorkspaceSlotId[]
  right: WorkspaceSlotId[]
  leftTitle: string
  rightTitle: string
}

/** Canonical full set from navGroups (single source of truth). */
export const ALL_NAV_SECTIONS: NavSection[] = NAV_GROUPS.flatMap((g) =>
  g.items.map((i) => i.id),
)

function assertFullOrder(order: NavSection[], label: string): NavSection[] {
  const missing = ALL_NAV_SECTIONS.filter((id) => !order.includes(id))
  const extra = order.filter((id) => !ALL_NAV_SECTIONS.includes(id))
  if (missing.length || extra.length) {
    throw new Error(
      `[layoutConfig] ${label} sectionOrder incomplete: missing=${missing.join(',')} extra=${extra.join(',')}`,
    )
  }
  return order
}

function restAfter(priority: NavSection[]): NavSection[] {
  const seen = new Set(priority)
  return [...priority, ...ALL_NAV_SECTIONS.filter((id) => !seen.has(id))]
}

export const WORKSPACE_LAYOUT_CONFIG: Record<WorkspaceLayoutId, WorkspaceLayoutConfig> = {
  studio: {
    chrome: 'full',
    sectionOrder: assertFullOrder([...ALL_NAV_SECTIONS], 'studio'),
    defaultSection: 'text',
    left: ['sectionPanel'],
    right: ['pages', 'layers', 'inspector'],
    leftTitle: 'Tools',
    rightTitle: 'Pages · Layers · Inspector',
  },
  compose: {
    chrome: 'compact',
    sectionOrder: assertFullOrder(
      restAfter(['elements', 'text', 'layout', 'font', 'pen', 'paper', 'view', 'export']),
      'compose',
    ),
    defaultSection: 'elements',
    left: ['add', 'pages', 'layers', 'sectionPanel'],
    right: ['inspector'],
    leftTitle: 'Compose',
    rightTitle: 'Inspector',
  },
  calligraphy: {
    chrome: 'compact',
    sectionOrder: assertFullOrder(
      restAfter(['font', 'pen', 'motion', 'effects', 'text', 'layout', 'paper', 'view', 'export']),
      'calligraphy',
    ),
    defaultSection: 'font',
    left: ['calligraphyFocus', 'sectionPanel'],
    right: ['pages', 'layers', 'inspector'],
    leftTitle: 'Calligraphy',
    rightTitle: 'Pages · Layers · Inspector',
  },
  setup: {
    chrome: 'compact',
    sectionOrder: assertFullOrder(
      restAfter(['book', 'paper', 'layout', 'templates', 'elements', 'text', 'font', 'pen', 'view', 'export']),
      'setup',
    ),
    defaultSection: 'paper',
    left: ['guidedSetup', 'sectionPanel'],
    right: ['pages', 'layers', 'inspector'],
    leftTitle: 'Setup',
    rightTitle: 'Pages · Layers · Inspector',
  },
  present: {
    chrome: 'present',
    sectionOrder: assertFullOrder([...ALL_NAV_SECTIONS], 'present'),
    defaultSection: 'text',
    /** Peeks: full tools left, full structure+inspector right */
    left: ['leftNav', 'sectionPanel'],
    right: ['pages', 'layers', 'inspector'],
    leftTitle: 'Tools',
    rightTitle: 'Pages · Layers · Inspector',
  },
}

/** Reorder NAV_GROUPS items by sectionOrder without dropping any section. */
export function orderedNavGroups(sectionOrder: NavSection[]): NavGroup[] {
  const itemById = new Map(
    NAV_GROUPS.flatMap((g) => g.items.map((item) => [item.id, { group: g.label, item }] as const)),
  )
  const usedGroups = new Map<string, NavGroup>()

  for (const id of sectionOrder) {
    const hit = itemById.get(id)
    if (!hit) continue
    let g = usedGroups.get(hit.group)
    if (!g) {
      g = { label: hit.group, items: [] }
      usedGroups.set(hit.group, g)
    }
    g.items.push(hit.item)
  }

  // Preserve original group order, then any leftover groups
  const result: NavGroup[] = []
  for (const g of NAV_GROUPS) {
    const rebuilt = usedGroups.get(g.label)
    if (rebuilt && rebuilt.items.length) result.push(rebuilt)
  }
  return result
}

export function getLayoutConfig(id: WorkspaceLayoutId): WorkspaceLayoutConfig {
  return WORKSPACE_LAYOUT_CONFIG[id]
}

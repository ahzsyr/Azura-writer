import {
  BookOpen,
  FileStack,
  Type,
  Shapes,
  CaseSensitive,
  PenTool,
  Sheet,
  LayoutTemplate,
  Waves,
  Sparkles,
  Eye,
  Download,
  Printer,
  FolderKanban,
  Library,
} from 'lucide-react'
import type { ElementType } from 'react'
import type { NavSection } from '@/hooks/useEditorStore'

export interface NavItem {
  id: NavSection
  label: string
  icon: ElementType
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Document',
    items: [
      { id: 'book', label: 'Book', icon: BookOpen },
      { id: 'pages', label: 'Pages', icon: FileStack },
      { id: 'templates', label: 'Templates', icon: Library },
      { id: 'text', label: 'Text', icon: Type },
    ],
  },
  {
    label: 'Elements',
    items: [{ id: 'elements', label: 'Add', icon: Shapes }],
  },
  {
    label: 'Design',
    items: [
      { id: 'font', label: 'Font', icon: CaseSensitive },
      { id: 'pen', label: 'Pen', icon: PenTool },
      { id: 'paper', label: 'Paper', icon: Sheet },
      { id: 'layout', label: 'Layout', icon: LayoutTemplate },
    ],
  },
  {
    label: 'Realism',
    items: [
      { id: 'motion', label: 'Motion', icon: Waves },
      { id: 'effects', label: 'Effects', icon: Sparkles },
    ],
  },
  {
    label: 'View',
    items: [{ id: 'view', label: 'Guides', icon: Eye }],
  },
  {
    label: 'Output',
    items: [
      { id: 'export', label: 'Export', icon: Download },
      { id: 'print', label: 'Print', icon: Printer },
      { id: 'project', label: 'Project', icon: FolderKanban },
    ],
  },
]

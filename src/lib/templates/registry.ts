import type { DocumentTemplate, TemplateCategory } from '@/lib/document/template'
import blankJson from './presets/blank.json'
import letterJson from './presets/letter.json'
import journalJson from './presets/journal.json'
import certificateJson from './presets/certificate.json'
import socialStoryJson from './presets/social-story.json'
import schoolJson from './presets/school.json'
import examJson from './presets/exam.json'
import personalNotesJson from './presets/personal-notes.json'
import formalDocumentJson from './presets/formal-document.json'

/** All built-in templates in display order. */
export const BUILT_IN_TEMPLATES: DocumentTemplate[] = [
  blankJson as unknown as DocumentTemplate,
  letterJson as unknown as DocumentTemplate,
  formalDocumentJson as unknown as DocumentTemplate,
  schoolJson as unknown as DocumentTemplate,
  examJson as unknown as DocumentTemplate,
  personalNotesJson as unknown as DocumentTemplate,
  journalJson as unknown as DocumentTemplate,
  certificateJson as unknown as DocumentTemplate,
  socialStoryJson as unknown as DocumentTemplate,
]

export function getTemplate(id: string): DocumentTemplate | undefined {
  return BUILT_IN_TEMPLATES.find((t) => t.id === id)
}

export function listTemplates(category?: TemplateCategory): DocumentTemplate[] {
  if (!category) return BUILT_IN_TEMPLATES
  return BUILT_IN_TEMPLATES.filter((t) => t.category === category)
}

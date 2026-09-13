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
import layoutCenteredQuoteJson from './presets/layout-centered-quote.json'
import layoutPoemJson from './presets/layout-poem.json'
import layoutLetterCloseJson from './presets/layout-letter-close.json'
import layoutTitleBodyJson from './presets/layout-title-body.json'
import layoutVerseJson from './presets/layout-verse.json'
import layoutHeaderFooterJson from './presets/layout-header-footer.json'

/** All built-in templates in display order. */
export const BUILT_IN_TEMPLATES: DocumentTemplate[] = [
  blankJson as unknown as DocumentTemplate,
  letterJson as unknown as DocumentTemplate,
  formalDocumentJson as unknown as DocumentTemplate,
  layoutCenteredQuoteJson as unknown as DocumentTemplate,
  layoutPoemJson as unknown as DocumentTemplate,
  layoutVerseJson as unknown as DocumentTemplate,
  layoutHeaderFooterJson as unknown as DocumentTemplate,
  layoutLetterCloseJson as unknown as DocumentTemplate,
  layoutTitleBodyJson as unknown as DocumentTemplate,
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

import type { WriterDocument } from '@/lib/document'

export type AssistantContext = {
  document: WriterDocument
}

export type AssistantSuggestion = {
  kind: 'font' | 'pen' | 'paper' | 'layout'
  title: string
  reason: string
  apply: Partial<{
    fontId: string
    penId: string
    paperId: string
    layout: Partial<WriterDocument['layout']>
  }>
}

export type AssistantResult = {
  suggestions: AssistantSuggestion[]
}

export interface AssistantProvider {
  suggest(ctx: AssistantContext): Promise<AssistantResult>
}

export class RuleBasedAssistant implements AssistantProvider {
  async suggest(ctx: AssistantContext): Promise<AssistantResult> {
    const text = ctx.document.text.trim()
    const len = text.length
    const lines = text.split('\n').length
    const suggestions: AssistantSuggestion[] = []

    if (len < 80) {
      suggestions.push({
        kind: 'font',
        title: 'Use Aref Ruqaa',
        reason: 'Short notes look natural with a Ruqaa-style face.',
        apply: { fontId: 'aref-ruqaa' },
      })
      suggestions.push({
        kind: 'pen',
        title: 'Gel pen',
        reason: 'Smooth ink suits brief messages.',
        apply: { penId: 'gel' },
      })
    } else if (len > 400) {
      suggestions.push({
        kind: 'font',
        title: 'Use Noto Naskh',
        reason: 'Longer Arabic body text stays readable in Naskh.',
        apply: { fontId: 'noto-naskh' },
      })
      suggestions.push({
        kind: 'paper',
        title: 'Lined notebook',
        reason: 'Lined paper helps long essays stay aligned.',
        apply: { paperId: 'lined' },
      })
      suggestions.push({
        kind: 'layout',
        title: 'Tighten line spacing slightly',
        reason: 'Dense paragraphs fit better with 1.45 line spacing.',
        apply: { layout: { lineSpacing: 1.45 } },
      })
    } else {
      suggestions.push({
        kind: 'font',
        title: 'Use Amiri',
        reason: 'Balanced classic Naskh for medium-length writing.',
        apply: { fontId: 'amiri' },
      })
      suggestions.push({
        kind: 'pen',
        title: 'Fountain pen',
        reason: 'Variable stroke width adds handwriting realism.',
        apply: { penId: 'fountain' },
      })
    }

    if (lines >= 8) {
      suggestions.push({
        kind: 'paper',
        title: 'School notebook',
        reason: 'Multi-line homework-style pages fit school ruled paper.',
        apply: { paperId: 'school' },
      })
    }

    if (/\d{2,}/.test(text)) {
      suggestions.push({
        kind: 'paper',
        title: 'Exam paper',
        reason: 'Numeric content often matches exam sheet styling.',
        apply: { paperId: 'exam' },
      })
    }

    return { suggestions }
  }
}

class OpenAiAssistantStub implements AssistantProvider {
  async suggest(): Promise<AssistantResult> {
    throw new Error('OpenAI assistant provider is not configured')
  }
}

export function getAssistantProvider(): AssistantProvider {
  const mode = process.env.NEXT_PUBLIC_ASSISTANT_PROVIDER ?? 'rule'
  if (mode === 'openai') return new OpenAiAssistantStub()
  return new RuleBasedAssistant()
}

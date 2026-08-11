/**
 * Inline SVG thumbnail generators for each built-in template.
 * These produce small (~150×200px) previews showing paper style,
 * content areas, and visual character — no rendering pipeline needed.
 */

/** Returns a data-URI SVG thumbnail for a given template ID. */
export function getTemplateThumbnailSvg(templateId: string): string {
  const gen = THUMBNAIL_GENERATORS[templateId]
  if (!gen) return defaultThumbnail()
  return `data:image/svg+xml;utf8,${encodeURIComponent(gen())}`
}

function svgWrap(bg: string, content: string, lines = true): string {
  const lineMarkup = lines
    ? Array.from({ length: 10 }, (_, i) =>
        `<line x1="12" y1="${46 + i * 14}" x2="138" y2="${46 + i * 14}" stroke="rgba(100,120,200,0.18)" stroke-width="0.7"/>`,
      ).join('')
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 200" width="150" height="200">
  <rect width="150" height="200" fill="${bg}" rx="2"/>
  ${lineMarkup}
  ${content}
</svg>`
}

function handwritingLines(x: number, y: number, widths: number[], color: string, opacity = 0.7): string {
  return widths
    .map((w, i) => {
      const dy = i * 11
      const wiggle = (i % 2 === 0 ? 1 : -1) * 0.5
      return `<path d="M${x} ${y + dy} Q${x + w * 0.4} ${y + dy + wiggle} ${x + w} ${y + dy}" stroke="${color}" stroke-width="1.8" fill="none" opacity="${opacity}" stroke-linecap="round"/>`
    })
    .join('')
}

function signatureShape(x: number, y: number, color: string): string {
  return `<path d="M${x} ${y} C${x + 6} ${y - 4} ${x + 14} ${y - 6} ${x + 20} ${y - 2} C${x + 26} ${y + 2} ${x + 30} ${y - 1} ${x + 34} ${y + 4}" stroke="${color}" stroke-width="1.5" fill="none" stroke-linecap="round" opacity="0.8"/>`
}

function dateText(x: number, y: number, color: string): string {
  return `<rect x="${x}" y="${y}" width="34" height="4" rx="1" fill="${color}" opacity="0.45"/>`
}

function writerText(x: number, y: number, color: string): string {
  return `<rect x="${x}" y="${y}" width="28" height="3.5" rx="1" fill="${color}" opacity="0.5"/>`
}

function textBlock(x: number, y: number, lines: number[], color: string, opacity = 0.55): string {
  return lines
    .map((w, i) => `<rect x="${x}" y="${y + i * 8}" width="${w}" height="3.5" rx="1" fill="${color}" opacity="${opacity}"/>`)
    .join('')
}

const THUMBNAIL_GENERATORS: Record<string, () => string> = {
  blank: () =>
    svgWrap('#fafaf8', `
      <rect x="20" y="80" width="110" height="80" rx="3" fill="rgba(200,200,200,0.15)" stroke="rgba(180,180,180,0.4)" stroke-width="0.5" stroke-dasharray="4 3"/>
      <text x="75" y="125" font-size="9" fill="rgba(160,160,160,0.9)" font-family="serif" text-anchor="middle">Blank</text>
    `, false),

  letter: () =>
    svgWrap('#eef3fa', `
      ${writerText(92, 22, '#2563eb')}
      ${dateText(92, 30, '#2563eb')}
      <line x1="12" y1="42" x2="138" y2="42" stroke="rgba(37,99,235,0.25)" stroke-width="0.7"/>
      ${handwritingLines(14, 54, [88, 100, 75, 110, 92, 60], '#1e40af', 0.65)}
      ${signatureShape(90, 162, '#1e40af')}
    `),

  'formal-document': () =>
    svgWrap('#f8f8f5', `
      ${writerText(92, 18, '#374151')}
      ${dateText(92, 26, '#374151')}
      <rect x="30" y="34" width="90" height="6" rx="1.5" fill="rgba(55,65,81,0.35)"/>
      <line x1="20" y1="46" x2="130" y2="46" stroke="rgba(55,65,81,0.2)" stroke-width="0.5"/>
      ${textBlock(14, 52, [120, 110, 125, 100, 115, 105, 90], '#374151')}
      <line x1="20" y1="116" x2="130" y2="116" stroke="rgba(55,65,81,0.15)" stroke-width="0.5"/>
      ${textBlock(14, 122, [80, 95, 70], '#374151', 0.4)}
      ${signatureShape(90, 168, '#374151')}
    `, false),

  school: () =>
    svgWrap('#e8f0fe', `
      ${writerText(92, 16, '#2563eb')}
      ${dateText(92, 24, '#2563eb')}
      ${handwritingLines(14, 48, [110, 95, 120, 88, 105, 72, 115, 90], '#1d4ed8', 0.72)}
      <rect x="12" y="156" width="126" height="1" fill="rgba(37,99,235,0.35)"/>
    `),

  exam: () =>
    svgWrap('#f0f4ff', `
      <rect x="12" y="12" width="126" height="18" rx="2" fill="rgba(99,102,241,0.12)"/>
      <rect x="18" y="16" width="60" height="4" rx="1" fill="rgba(99,102,241,0.5)"/>
      ${writerText(96, 35, '#4338ca')}
      ${dateText(96, 43, '#4338ca')}
      <line x1="12" y1="55" x2="138" y2="55" stroke="rgba(99,102,241,0.25)" stroke-width="0.7"/>
      <rect x="12" y="60" width="126" height="22" rx="2" fill="rgba(99,102,241,0.06)" stroke="rgba(99,102,241,0.2)" stroke-width="0.5"/>
      <rect x="16" y="64" width="60" height="3" rx="1" fill="rgba(99,102,241,0.35)"/>
      <rect x="12" y="90" width="126" height="22" rx="2" fill="rgba(99,102,241,0.06)" stroke="rgba(99,102,241,0.2)" stroke-width="0.5"/>
      <rect x="16" y="94" width="55" height="3" rx="1" fill="rgba(99,102,241,0.35)"/>
      <rect x="12" y="120" width="126" height="40" rx="2" fill="rgba(99,102,241,0.06)" stroke="rgba(99,102,241,0.2)" stroke-width="0.5"/>
      ${handwritingLines(16, 132, [90, 80], '#3730a3', 0.5)}
    `, false),

  'personal-notes': () =>
    svgWrap('#fef9ec', `
      <rect x="12" y="12" width="126" height="12" rx="1.5" fill="rgba(180,130,40,0.12)"/>
      <rect x="16" y="14.5" width="70" height="5" rx="1" fill="rgba(180,130,40,0.55)"/>
      ${dateText(100, 15, '#92400e')}
      <line x1="12" y1="30" x2="138" y2="30" stroke="rgba(180,130,40,0.22)" stroke-width="0.6"/>
      ${handwritingLines(14, 40, [105, 118, 90, 100, 75, 112, 88, 96, 70], '#92400e', 0.6)}
      <line x1="26" y1="0" x2="26" y2="200" stroke="rgba(220,50,50,0.18)" stroke-width="0.8"/>
    `),

  journal: () =>
    svgWrap('#fdf6e3', `
      <rect x="12" y="10" width="126" height="14" rx="2" fill="rgba(120,80,20,0.08)"/>
      <path d="M18 17 Q40 14 60 17 Q80 20 100 17 Q120 14 132 17" stroke="rgba(120,80,20,0.5)" stroke-width="2" fill="none" stroke-linecap="round"/>
      ${dateText(94, 30, '#78350f')}
      ${handwritingLines(14, 44, [110, 98, 75, 115, 88, 102, 70, 90], '#92400e', 0.55)}
      <rect x="60" y="158" width="30" height="16" rx="2" fill="rgba(120,80,20,0.06)" stroke="rgba(120,80,20,0.2)" stroke-width="0.5"/>
    `),

  certificate: () =>
    svgWrap('#fffbf0', `
      <rect x="6" y="6" width="138" height="188" rx="3" fill="none" stroke="rgba(180,130,20,0.5)" stroke-width="1.5"/>
      <rect x="10" y="10" width="130" height="180" rx="2" fill="none" stroke="rgba(180,130,20,0.25)" stroke-width="0.5"/>
      <rect x="20" y="20" width="110" height="10" rx="2" fill="rgba(180,130,20,0.2)"/>
      <path d="M30 48 Q75 38 120 48" stroke="rgba(180,130,20,0.4)" stroke-width="2" fill="none" stroke-linecap="round"/>
      ${textBlock(25, 66, [100, 85, 100], '#92400e', 0.45)}
      <rect x="40" y="100" width="70" height="5" rx="1.5" fill="rgba(180,130,20,0.45)"/>
      ${textBlock(30, 114, [90, 75, 88], '#92400e', 0.35)}
      ${signatureShape(90, 162, '#92400e')}
      ${writerText(25, 168, '#92400e')}
      <circle cx="75" cy="183" r="8" fill="rgba(180,130,20,0.12)" stroke="rgba(180,130,20,0.4)" stroke-width="0.8"/>
    `, false),

  'social-story': () =>
    svgWrap('#fce7f3', `
      <rect x="6" y="6" width="138" height="188" rx="8" fill="rgba(236,72,153,0.08)"/>
      <rect x="15" y="60" width="120" height="80" rx="5" fill="rgba(236,72,153,0.1)" stroke="rgba(236,72,153,0.25)" stroke-width="0.8"/>
      <path d="M25 88 Q45 82 65 88 Q85 94 105 88 Q115 85 125 88" stroke="#be185d" stroke-width="2.5" fill="none" stroke-linecap="round" opacity="0.7"/>
      <path d="M25 100 Q50 96 70 100 Q90 104 110 100" stroke="#be185d" stroke-width="2.5" fill="none" stroke-linecap="round" opacity="0.6"/>
      <path d="M35 112 Q55 108 75 112 Q95 116 115 112" stroke="#be185d" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.5"/>
    `, false),
}

function defaultThumbnail(): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgWrap('#f5f5f0', '<rect x="30" y="70" width="90" height="60" rx="3" fill="rgba(200,200,200,0.2)" stroke="rgba(180,180,180,0.4)" stroke-width="0.5"/>', false))}`
}

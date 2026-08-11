import { readdir } from 'fs/promises'
import path from 'path'
import { NextResponse } from 'next/server'
import { fontsFromFilenames } from '@/lib/fonts/fontFileMeta'

/**
 * Lists .ttf / .otf files currently in public/fonts/.
 * Lets the Font picker pick up new files without a rebuild (Node runtime).
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const dir = path.join(process.cwd(), 'public', 'fonts')
    const entries = await readdir(dir)
    const fonts = fontsFromFilenames(entries)
    return NextResponse.json({
      fonts,
      generatedAt: new Date().toISOString(),
    })
  } catch (e) {
    return NextResponse.json(
      {
        fonts: [],
        error: e instanceof Error ? e.message : 'Failed to list fonts',
      },
      { status: 500 },
    )
  }
}

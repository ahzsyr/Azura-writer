import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/**
 * Hostinger / CDN often cache HTML shells for a long time. Stale HTML after
 * redeploy points at deleted `/_next/static/chunks/*` hashes → ChunkLoadError.
 * Never let document navigations be stored long-term.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const res = NextResponse.next()

  // Hashed Next build assets — cache forever.
  if (pathname.startsWith('/_next/static/')) {
    res.headers.set(
      'Cache-Control',
      'public, max-age=31536000, immutable',
    )
    return res
  }

  // Favicon / app icons — short cache so brand updates show after deploy.
  if (
    pathname === '/favicon.svg' ||
    pathname === '/favicon.ico' ||
    pathname === '/icon.svg' ||
    pathname.startsWith('/icon') ||
    pathname.startsWith('/apple-icon')
  ) {
    res.headers.set(
      'Cache-Control',
      'public, max-age=3600, must-revalidate',
    )
    return res
  }

  // Long-lived public assets (fonts, wasm, paper textures) — not HTML.
  if (
    pathname.startsWith('/fonts/') ||
    pathname.startsWith('/vendor/') ||
    pathname.startsWith('/papers/') ||
    /\.(?:woff2?|ttf|otf|wasm|png|jpe?g|gif|webp|mp4|webm)$/i.test(pathname)
  ) {
    res.headers.set(
      'Cache-Control',
      'public, max-age=604800, stale-while-revalidate=86400',
    )
    return res
  }

  // HTML / RSC / app navigations — never long-cache (prevents ChunkLoadError).
  // Hostinger hCDN honors CDN-Cache-Control; a prior static build left s-maxage=1y on `/`.
  res.headers.set(
    'Cache-Control',
    'private, no-cache, no-store, must-revalidate, max-age=0',
  )
  res.headers.set('Pragma', 'no-cache')
  res.headers.set('Expires', '0')
  res.headers.set('CDN-Cache-Control', 'no-store')
  res.headers.set('Cloudflare-CDN-Cache-Control', 'no-store')
  res.headers.set('Surrogate-Control', 'no-store')
  res.headers.set('X-Accel-Expires', '0')
  // Prevent shared caches from treating all query variants as one key incorrectly,
  // and stop Next from advertising a long s-maxage on documents.
  res.headers.set('Vary', 'Accept-Encoding, RSC, Next-Router-State-Tree, Next-Router-Prefetch')
  return res
}

export const config = {
  matcher: ['/((?!_next/image).*)'],
}

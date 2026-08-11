'use client'

import { useEffect } from 'react'

const RELOAD_KEY = 'azura-chunk-load-reload'
const MAX_TRIES = 3

/**
 * Recovers from Next.js ChunkLoadError after redeploys when the browser still
 * holds an old HTML/webpack runtime that points at deleted hashed chunks.
 * (Inline head script handles script/link 404s before React mounts.)
 */
export function ChunkLoadGuard() {
  useEffect(() => {
    try {
      sessionStorage.removeItem(RELOAD_KEY)
    } catch {
      /* ignore */
    }

    const freshUrl = () => {
      const q = location.search.replace(/[?&]_cb=\d+/g, '').replace(/^\?/, '')
      const base = q ? `${location.pathname}?${q}` : location.pathname
      const sep = base.includes('?') ? '&' : '?'
      return `${base}${sep}_cb=${Date.now()}${location.hash}`
    }

    const recover = () => {
      let n = 0
      try {
        n = parseInt(sessionStorage.getItem(RELOAD_KEY) || '0', 10) || 0
        if (n >= MAX_TRIES) return
        sessionStorage.setItem(RELOAD_KEY, String(n + 1))
      } catch {
        /* still try reload */
      }
      location.replace(freshUrl())
    }

    const onError = (event: ErrorEvent) => {
      const msg = String(event.message || '')
      const el = event.target as HTMLElement | null
      const targetSrc =
        el && 'src' in el
          ? String((el as HTMLScriptElement).src || '')
          : el && 'href' in el
            ? String((el as HTMLLinkElement).href || '')
            : ''
      const isChunk =
        msg.includes('ChunkLoadError') ||
        msg.includes('Loading chunk') ||
        /\/_next\/static\//.test(targetSrc)
      if (!isChunk) return
      recover()
    }

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      const msg =
        reason instanceof Error
          ? `${reason.name}: ${reason.message}`
          : String(reason ?? '')
      if (!msg.includes('ChunkLoadError') && !msg.includes('Loading chunk')) return
      recover()
    }

    window.addEventListener('error', onError, true)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError, true)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])

  return null
}

export type CacheStats = {
  hits: number
  misses: number
  evictions: number
}

/**
 * Bounded LRU cache. Insertion/access order is Map iteration order —
 * on overflow the oldest key is evicted. Caps are critical for Safari,
 * which reloads tabs under memory pressure when scene/glyph Maps grow
 * unbounded across keystrokes and page switches.
 */
export class StageCache<T> {
  private map = new Map<string, T>()
  private readonly maxEntries: number
  stats: CacheStats = { hits: 0, misses: 0, evictions: 0 }

  constructor(maxEntries = 64) {
    this.maxEntries = Math.max(1, maxEntries)
  }

  get(key: string): T | undefined {
    const v = this.map.get(key)
    if (v !== undefined) {
      this.stats.hits++
      // Refresh LRU order
      this.map.delete(key)
      this.map.set(key, v)
      return v
    }
    this.stats.misses++
    return undefined
  }

  set(key: string, value: T): T {
    if (this.map.has(key)) this.map.delete(key)
    this.map.set(key, value)
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value as string | undefined
      if (oldest === undefined) break
      this.map.delete(oldest)
      this.stats.evictions++
    }
    return value
  }

  has(key: string): boolean {
    return this.map.has(key)
  }

  clear() {
    this.map.clear()
    this.stats = { hits: 0, misses: 0, evictions: 0 }
  }

  get size() {
    return this.map.size
  }
}

export type CacheHub = {
  layout: StageCache<unknown>
  glyphs: StageCache<unknown>
  effects: StageCache<unknown>
  scene: StageCache<unknown>
  render: StageCache<unknown>
  clearAll(): void
  snapshot(): Record<string, CacheStats & { size: number }>
}

/** Per-stage caps tuned for Safari — scenes are the heaviest entries. */
export const CACHE_LIMITS = {
  layout: 48,
  glyphs: 48,
  effects: 24,
  scene: 6,
  render: 8,
} as const

export function createCacheHub(): CacheHub {
  const layout = new StageCache(CACHE_LIMITS.layout)
  const glyphs = new StageCache(CACHE_LIMITS.glyphs)
  const effects = new StageCache(CACHE_LIMITS.effects)
  const scene = new StageCache(CACHE_LIMITS.scene)
  const render = new StageCache(CACHE_LIMITS.render)
  return {
    layout,
    glyphs,
    effects,
    scene,
    render,
    clearAll() {
      layout.clear()
      glyphs.clear()
      effects.clear()
      scene.clear()
      render.clear()
    },
    snapshot() {
      return {
        layout: { ...layout.stats, size: layout.size },
        glyphs: { ...glyphs.stats, size: glyphs.size },
        effects: { ...effects.stats, size: effects.size },
        scene: { ...scene.stats, size: scene.size },
        render: { ...render.stats, size: render.size },
      }
    },
  }
}

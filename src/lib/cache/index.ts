export type CacheStats = {
  hits: number
  misses: number
}

export class StageCache<T> {
  private map = new Map<string, T>()
  stats: CacheStats = { hits: 0, misses: 0 }

  get(key: string): T | undefined {
    const v = this.map.get(key)
    if (v !== undefined) {
      this.stats.hits++
      return v
    }
    this.stats.misses++
    return undefined
  }

  set(key: string, value: T): T {
    this.map.set(key, value)
    return value
  }

  has(key: string): boolean {
    return this.map.has(key)
  }

  clear() {
    this.map.clear()
    this.stats = { hits: 0, misses: 0 }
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

export function createCacheHub(): CacheHub {
  const layout = new StageCache()
  const glyphs = new StageCache()
  const effects = new StageCache()
  const scene = new StageCache()
  const render = new StageCache()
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

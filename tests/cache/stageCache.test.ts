import { describe, expect, it } from 'vitest'
import { StageCache, createCacheHub, CACHE_LIMITS } from '@/lib/cache'

describe('StageCache LRU', () => {
  it('evicts oldest entries when over capacity', () => {
    const cache = new StageCache<string>(3)
    cache.set('a', 'A')
    cache.set('b', 'B')
    cache.set('c', 'C')
    expect(cache.size).toBe(3)

    cache.set('d', 'D')
    expect(cache.size).toBe(3)
    expect(cache.has('a')).toBe(false)
    expect(cache.get('b')).toBe('B')
    expect(cache.get('d')).toBe('D')
    expect(cache.stats.evictions).toBe(1)
  })

  it('refreshing a key via get postpones eviction', () => {
    const cache = new StageCache<string>(2)
    cache.set('a', 'A')
    cache.set('b', 'B')
    // Touch 'a' so 'b' becomes the oldest
    expect(cache.get('a')).toBe('A')
    cache.set('c', 'C')
    expect(cache.has('b')).toBe(false)
    expect(cache.has('a')).toBe(true)
    expect(cache.has('c')).toBe(true)
  })

  it('createCacheHub uses Safari-tuned scene limit', () => {
    const hub = createCacheHub()
    for (let i = 0; i < CACHE_LIMITS.scene + 5; i++) {
      hub.scene.set(`k${i}`, { i })
    }
    expect(hub.scene.size).toBe(CACHE_LIMITS.scene)
    expect(hub.scene.stats.evictions).toBe(5)
  })
})

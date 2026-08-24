/**
 * Serialized write queue: only one write runs at a time.
 * If a new write arrives while one is in progress, it replaces any pending write.
 * Stale overlapping writes are discarded — only the latest pending write lands after
 * the current write finishes.
 */
export class WriteQueue {
  private running = false
  private pending: (() => Promise<void>) | null = null
  private pendingResolvers: Array<() => void> = []
  private pendingRejecters: Array<(e: unknown) => void> = []

  /**
   * Enqueue a write operation.
   * Returns a promise that resolves when this write (or a superseding one) completes.
   * Multiple callers racing on the same queue share the same eventual completion.
   */
  enqueue(fn: () => Promise<void>): Promise<void> {
    if (!this.running) {
      this.running = true
      return this.run(fn)
    }

    // Replace any previously pending write with this newer one.
    // Notify all waiters of the previous pending when the new one resolves/rejects.
    this.pending = fn
    return new Promise<void>((resolve, reject) => {
      this.pendingResolvers.push(resolve)
      this.pendingRejecters.push(reject)
    })
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    try {
      await fn()
    } finally {
      if (this.pending) {
        const next = this.pending
        const resolvers = this.pendingResolvers
        const rejecters = this.pendingRejecters
        this.pending = null
        this.pendingResolvers = []
        this.pendingRejecters = []
        try {
          await next()
          resolvers.forEach((r) => r())
        } catch (e) {
          rejecters.forEach((r) => r(e))
        } finally {
          this.running = false
        }
      } else {
        this.running = false
      }
    }
  }
}

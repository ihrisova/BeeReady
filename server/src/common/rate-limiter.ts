/**
 * Tiny in-memory sliding-window rate limiter. Per-process only: fine for a
 * single instance, swap for Redis if the API is ever scaled horizontally.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Records a hit and returns true when the key is still within its limit. */
  take(key: string): boolean {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.sweep(cutoff);
    return true;
  }

  private sweep(cutoff: number) {
    for (const [k, times] of this.hits) {
      if (!times.some((t) => t > cutoff)) this.hits.delete(k);
    }
  }
}

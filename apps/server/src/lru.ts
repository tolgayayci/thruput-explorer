/** Small LRU with an optional time to live. */
export class Lru<K, V> {
  private m = new Map<K, { v: V; at: number }>();
  private max: number;
  private ttlMs: number;
  constructor(max: number, ttlMs = 0) {
    this.max = max;
    this.ttlMs = ttlMs;
  }
  get(k: K): V | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (this.ttlMs && Date.now() - e.at > this.ttlMs) {
      this.m.delete(k);
      return undefined;
    }
    this.m.delete(k);
    this.m.set(k, e);
    return e.v;
  }
  set(k: K, v: V) {
    this.m.delete(k);
    this.m.set(k, { v, at: Date.now() });
    if (this.m.size > this.max) this.m.delete(this.m.keys().next().value as K);
  }
  delete(k: K) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
  get size() {
    return this.m.size;
  }
}

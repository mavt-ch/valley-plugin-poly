/** One answer per key while it is fresh (`ttl` ms), at most `limit` of them; a failed answer is forgotten at once. */
export function createMemo(limit: number) {
  const memo = new Map<string, { at: number; ttl: number; value: Promise<unknown> }>()
  const remember = <T>(key: string, ttl: number, fresh: boolean, load: () => Promise<T>): Promise<T> => {
    const hit = memo.get(key)
    if (!fresh && hit && Date.now() - hit.at < hit.ttl) return hit.value as Promise<T>
    const value = load()
    memo.set(key, { at: Date.now(), ttl, value })
    value.catch(() => { if (memo.get(key)?.value === value) memo.delete(key) })
    if (memo.size > limit) memo.delete(memo.keys().next().value!)
    return value
  }
  return { memo, remember }
}

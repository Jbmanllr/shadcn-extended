export const MAX_FORMATTER_CACHE_SIZE = 64

export function setBoundedMapEntry<TKey, TValue>(
  cache: Map<TKey, TValue>,
  key: TKey,
  value: TValue,
  maxSize: number,
): void {
  if (cache.has(key)) {
    cache.delete(key)
  } else if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) {
      cache.delete(oldestKey)
    }
  }
  cache.set(key, value)
}

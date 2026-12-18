import type { StorageLike } from "../../../src/lib/preferences"

export function stubResizeObserver(): () => void {
  const original = globalThis.ResizeObserver
  if (typeof original === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
  return () => {
    if (typeof original === "undefined") {
      Reflect.deleteProperty(globalThis, "ResizeObserver")
    }
  }
}

export function createMemoryStorage(
  initial: Readonly<Record<string, string>> = {},
): StorageLike & {
  readonly map: Map<string, string>
  readonly dump: () => Record<string, string>
} {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    map,
    getItem(key: string) {
      return map.get(key) ?? null
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
    dump() {
      return Object.fromEntries(map.entries())
    },
  }
}

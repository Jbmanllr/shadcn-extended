import type { StorageLike } from "../../../src/lib/preferences"

export function stubMatchMedia(): () => void {
  const original = window.matchMedia
  if (typeof original !== "function") {
    Object.defineProperty(window, "matchMedia", {
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {
          return false
        },
      }),
      configurable: true,
      writable: true,
    })
  }
  return () => {
    if (typeof original !== "function") {
      Reflect.deleteProperty(window, "matchMedia")
    }
  }
}

export function stubGetAnimations(): () => void {
  const original = Element.prototype.getAnimations
  if (typeof original !== "function") {
    Object.defineProperty(Element.prototype, "getAnimations", {
      value: () => [],
      configurable: true,
      writable: true,
    })
  }
  return () => {
    if (typeof original !== "function") {
      Reflect.deleteProperty(Element.prototype, "getAnimations")
    }
  }
}

export function stubIntersectionObserver(): () => void {
  const original = globalThis.IntersectionObserver
  if (typeof original === "undefined") {
    globalThis.IntersectionObserver = class {
      readonly root = null
      readonly rootMargin = ""
      readonly thresholds: readonly number[] = []
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    } as unknown as typeof IntersectionObserver
  }
  return () => {
    if (typeof original === "undefined") {
      Reflect.deleteProperty(globalThis, "IntersectionObserver")
    }
  }
}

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

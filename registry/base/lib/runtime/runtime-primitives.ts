export type EdgeDirection = "bottom" | "top" | "left" | "right"

export type SurfaceKind = "native" | "drawer" | "sheet"

const DEFAULT_MAX_DEV_WARNINGS = 256

declare const process: { readonly env: { readonly NODE_ENV?: string } }

export function isEdgeDirection(value: unknown): value is EdgeDirection {
  return (
    value === "bottom" ||
    value === "top" ||
    value === "left" ||
    value === "right"
  )
}

export function normalizeSurfaceKind(surface: string): SurfaceKind {
  if (surface === "drawer") {
    return "drawer"
  }
  if (surface === "sheet") {
    return "sheet"
  }
  return "native"
}

// Must read `process.env.NODE_ENV` directly (not behind `typeof process`) so
// production bundlers (Vite/Next/Webpack) statically fold it to `false` without
// requiring a global `process` polyfill.
export function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

export function warnDevOnce(
  cache: Set<string>,
  key: string,
  message: string,
  maxEntries = DEFAULT_MAX_DEV_WARNINGS,
): void {
  if (!isDevEnvironment() || cache.has(key)) {
    return
  }
  if (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) {
      cache.delete(oldestKey)
    }
  }
  cache.add(key)
  console.warn(message)
}

export function NOOP(): void {}

export function subscribeNoop(): () => void {
  return NOOP
}

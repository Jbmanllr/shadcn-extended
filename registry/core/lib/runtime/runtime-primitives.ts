const DRAWER_SWIPE_DIRECTIONS = {
  bottom: "down",
  top: "up",
  left: "left",
  right: "right",
} as const

export type EdgeDirection = keyof typeof DRAWER_SWIPE_DIRECTIONS
export type DrawerSwipeDirection =
  (typeof DRAWER_SWIPE_DIRECTIONS)[EdgeDirection]

export type SurfaceKind = "native" | "drawer" | "sheet"

const DEFAULT_MAX_DEV_WARNINGS = 256

declare const process: { readonly env: { readonly NODE_ENV?: string } }

export function isEdgeDirection(value: unknown): value is EdgeDirection {
  return (
    typeof value === "string" && Object.hasOwn(DRAWER_SWIPE_DIRECTIONS, value)
  )
}

/** A drawer anchored to the top dismisses up. Sheets only use the anchor edge. */
export function edgeToDrawerSwipeDirection(
  edge: EdgeDirection | undefined,
): DrawerSwipeDirection {
  return DRAWER_SWIPE_DIRECTIONS[isEdgeDirection(edge) ? edge : "bottom"]
}

export function drawerSwipeDirectionToEdge(
  direction: DrawerSwipeDirection | undefined,
): EdgeDirection {
  for (const edge in DRAWER_SWIPE_DIRECTIONS) {
    if (isEdgeDirection(edge) && DRAWER_SWIPE_DIRECTIONS[edge] === direction) {
      return edge
    }
  }
  return "bottom"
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

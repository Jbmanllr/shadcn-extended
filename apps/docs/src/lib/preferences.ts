import { PACKAGE_MANAGERS } from "../shared/package-manager.ts"

export const THEME_PREFERENCES = ["light", "dark", "system"] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]

export const DEFAULT_THEME: ThemePreference = "system"
export const PM_STORAGE_KEY = "shadcn-extended:pm" as const
export const BOOKMARKS_STORAGE_KEY = "shadcn-extended:bookmarks" as const
export const THEME_STORAGE_KEY = "theme" as const

export function preferenceNormalizer<
  T extends string,
  F extends null | undefined,
>(choices: readonly T[], fallback: F) {
  return (raw: string | null | undefined): T | F => {
    if (typeof raw !== "string") return fallback
    const normalized = raw.trim().toLowerCase()
    return choices.find((choice) => choice === normalized) ?? fallback
  }
}

export const normalizeThemePreference = preferenceNormalizer(
  THEME_PREFERENCES,
  null,
)
export const normalizePackageManager = preferenceNormalizer(
  PACKAGE_MANAGERS,
  null,
)

export function isPreviewRoute(pathname: string): boolean {
  return pathname === "/preview" || pathname.startsWith("/preview/")
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem?(key: string, value: string): void
}

export function getSafeLocalStorage(): StorageLike | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function resolveRovingRadioIndex(
  currentIndex: number,
  count: number,
  key: string,
  isRtl = false,
): number | null {
  if (count <= 0) {
    return null
  }
  const safeIndex = currentIndex >= 0 && currentIndex < count ? currentIndex : 0
  switch (key) {
    case "ArrowRight":
      return (safeIndex + (isRtl ? -1 : 1) + count) % count
    case "ArrowLeft":
      return (safeIndex + (isRtl ? 1 : -1) + count) % count
    case "ArrowDown":
      return (safeIndex + 1) % count
    case "ArrowUp":
      return (safeIndex - 1 + count) % count
    case "Home":
      return 0
    case "End":
      return count - 1
    default:
      return null
  }
}

export function handleRovingRadioKeyDown<T>(
  event: {
    readonly key: string
    readonly currentTarget: HTMLElement
    preventDefault(): void
  },
  options: readonly T[],
  currentIndex: number,
  onSelect: (value: T) => void,
): void {
  const target = event.currentTarget
  const isRtl =
    typeof getComputedStyle === "function"
      ? getComputedStyle(target).direction === "rtl"
      : target.closest("[dir]")?.getAttribute("dir") === "rtl"
  const nextIndex = resolveRovingRadioIndex(
    currentIndex,
    options.length,
    event.key,
    isRtl,
  )
  if (nextIndex === null) {
    return
  }
  event.preventDefault()
  const nextValue = options[nextIndex]
  if (nextValue === undefined) {
    return
  }
  onSelect(nextValue)
  const group = target.closest('[role="radiogroup"]')
  const radios = group?.querySelectorAll<HTMLElement>('[role="radio"]')
  radios?.[nextIndex]?.focus()
}

export function resolveThemeQueryPreference(
  pathname: string,
  search: string,
  windowLocation?: LocationLike | undefined,
): ThemePreference | null {
  if (isPreviewRoute(pathname)) {
    return null
  }
  const routeParams = new URLSearchParams(search)
  if (!routeParams.has("theme")) {
    return null
  }
  if (windowLocation && windowLocation.pathname === pathname) {
    const windowParams = new URLSearchParams(windowLocation.search)
    if (windowParams.has("theme")) {
      return normalizeThemePreference(windowParams.get("theme"))
    }
  }
  return normalizeThemePreference(routeParams.get("theme"))
}

export function readPreference(
  storage: StorageLike | null | undefined,
  key: string,
) {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

// Blocked storage must not prevent the URL or current tab from updating.
export function persistPreference(
  storage: StorageLike | null,
  key: string,
  value: string,
) {
  try {
    storage?.setItem?.(key, value)
  } catch {
    return
  }
}

interface ResolvedPreferences {
  readonly theme: ThemePreference
  readonly themeFromQuery: boolean
}

export function resolveInitialPreferences(options: {
  readonly search?: string | undefined
  readonly storage?: StorageLike | null | undefined
}): ResolvedPreferences {
  const params = new URLSearchParams(options.search ?? "")
  const rawQueryTheme = params.get("theme")

  const queryTheme = normalizeThemePreference(rawQueryTheme)

  return {
    theme:
      queryTheme ??
      normalizeThemePreference(
        readPreference(options.storage, THEME_STORAGE_KEY),
      ) ??
      DEFAULT_THEME,
    themeFromQuery: queryTheme !== null,
  }
}

interface LocationLike {
  readonly pathname: string
  readonly search: string
  readonly hash?: string | undefined
}

interface HistoryLike {
  readonly state: unknown
  replaceState(data: unknown, unused: string, url?: string | URL | null): void
}

export function syncActiveQueryParams(options: {
  readonly theme?: ThemePreference | undefined
  readonly location?: LocationLike | undefined
  readonly history?: HistoryLike | undefined
}): boolean {
  const loc =
    options.location ??
    (typeof window !== "undefined" ? window.location : undefined)
  const hist =
    options.history ??
    (typeof window !== "undefined" ? window.history : undefined)
  if (!loc || !hist) {
    return false
  }
  if (isPreviewRoute(loc.pathname)) {
    return false
  }

  const params = new URLSearchParams(loc.search)
  if (
    !options.theme ||
    !params.has("theme") ||
    params.get("theme") === options.theme
  ) {
    return false
  }
  params.set("theme", options.theme)
  const nextSearch = params.toString()
  const nextUrl = `${loc.pathname}${nextSearch ? `?${nextSearch}` : ""}${loc.hash ?? ""}`
  hist.replaceState(hist.state, "", nextUrl)
  return true
}

export function initPreferences(): void {
  if (typeof window === "undefined" || isPreviewRoute(window.location.pathname))
    return
  const storage = getSafeLocalStorage()
  const resolved = resolveInitialPreferences({
    search: window.location.search,
    storage,
  })
  if (resolved.themeFromQuery) {
    persistPreference(storage, THEME_STORAGE_KEY, resolved.theme)
    syncActiveQueryParams({ theme: resolved.theme })
  }
}

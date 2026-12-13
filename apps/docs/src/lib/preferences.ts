export const SIDEBAR_VARIANTS = ["sidebar", "floating", "inset"] as const
export type SidebarVariant = (typeof SIDEBAR_VARIANTS)[number]
export const THEME_PREFERENCES = ["light", "dark", "system"] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]
export type PackageManagerName = "pnpm" | "npm" | "yarn" | "bun"

export const DEFAULT_SIDEBAR_VARIANT: SidebarVariant = "sidebar"
export const DEFAULT_THEME: ThemePreference = "system"
export const SIDEBAR_VARIANT_STORAGE_KEY = "systheme:sidebar-variant" as const
export const PM_STORAGE_KEY = "systheme:pm" as const
export const BOOKMARKS_STORAGE_KEY = "systheme:bookmarks" as const
export const THEME_STORAGE_KEY = "theme" as const

export interface SidebarVariantMeta {
  readonly name: SidebarVariant
  readonly label: string
  readonly shortSummary: string
}

export const SIDEBAR_VARIANT_META: Readonly<
  Record<SidebarVariant, SidebarVariantMeta>
> = {
  sidebar: {
    name: "sidebar",
    label: "Sidebar",
    shortSummary: "Docked edge",
  },
  floating: {
    name: "floating",
    label: "Floating",
    shortSummary: "Detached card",
  },
  inset: {
    name: "inset",
    label: "Inset",
    shortSummary: "Elevated canvas",
  },
}

const VALID_SIDEBAR_VARIANT_SET = new Set<string>(SIDEBAR_VARIANTS)
const VALID_THEME_SET = new Set<string>(THEME_PREFERENCES)
const VALID_PM_SET = new Set<string>(["pnpm", "npm", "yarn", "bun"])

export function normalizeSidebarVariant(
  raw: string | null | undefined,
): SidebarVariant | null {
  if (typeof raw !== "string") {
    return null
  }
  const normalized = raw.trim().toLowerCase()
  return VALID_SIDEBAR_VARIANT_SET.has(normalized)
    ? (normalized as SidebarVariant)
    : null
}

export function normalizeThemePreference(
  raw: string | null | undefined,
): ThemePreference | null {
  if (typeof raw !== "string") {
    return null
  }
  const normalized = raw.trim().toLowerCase()
  return VALID_THEME_SET.has(normalized)
    ? (normalized as ThemePreference)
    : null
}

export function normalizePackageManager(
  raw: string | null | undefined,
): PackageManagerName | null {
  if (typeof raw !== "string") {
    return null
  }
  const normalized = raw.trim().toLowerCase()
  return VALID_PM_SET.has(normalized)
    ? (normalized as PackageManagerName)
    : null
}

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

function readPreference(storage: StorageLike | null | undefined, key: string) {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

// Blocked storage must not prevent the URL or current tab from updating.
function persistPreference(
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
  readonly sidebarVariant: SidebarVariant
  readonly themeFromQuery: boolean
  readonly sidebarVariantFromQuery: boolean
}

export function resolveInitialPreferences(options: {
  readonly search?: string | undefined
  readonly storage?: StorageLike | null | undefined
}): ResolvedPreferences {
  const params = new URLSearchParams(options.search ?? "")
  const rawQueryTheme = params.get("theme")
  const rawQuerySidebarVariant = params.get("sidebar")

  const queryTheme = normalizeThemePreference(rawQueryTheme)
  const querySidebarVariant = normalizeSidebarVariant(rawQuerySidebarVariant)

  return {
    theme:
      queryTheme ??
      normalizeThemePreference(
        readPreference(options.storage, THEME_STORAGE_KEY),
      ) ??
      DEFAULT_THEME,
    sidebarVariant:
      querySidebarVariant ??
      normalizeSidebarVariant(
        readPreference(options.storage, SIDEBAR_VARIANT_STORAGE_KEY),
      ) ??
      DEFAULT_SIDEBAR_VARIANT,
    themeFromQuery: queryTheme !== null,
    sidebarVariantFromQuery: querySidebarVariant !== null,
  }
}

export interface LocationLike {
  readonly pathname: string
  readonly search: string
  readonly hash?: string | undefined
}

export interface HistoryLike {
  readonly state: unknown
  replaceState(data: unknown, unused: string, url?: string | URL | null): void
}

export function syncActiveQueryParams(options: {
  readonly theme?: ThemePreference | undefined
  readonly sidebarVariant?: SidebarVariant | undefined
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
  let changed = false

  if (options.theme !== undefined && params.has("theme")) {
    if (params.get("theme") !== options.theme) {
      params.set("theme", options.theme)
      changed = true
    }
  }

  if (options.sidebarVariant !== undefined && params.has("sidebar")) {
    if (params.get("sidebar") !== options.sidebarVariant) {
      params.set("sidebar", options.sidebarVariant)
      changed = true
    }
  }

  if (!changed) {
    return false
  }

  const nextSearch = params.toString()
  const nextUrl = `${loc.pathname}${nextSearch ? `?${nextSearch}` : ""}${loc.hash ?? ""}`
  hist.replaceState(hist.state, "", nextUrl)
  return true
}

type StoreListener = () => void

let activeSidebarVariant: SidebarVariant = DEFAULT_SIDEBAR_VARIANT
const sidebarVariantListeners = new Set<StoreListener>()

function notifySidebarVariantListeners() {
  for (const listener of sidebarVariantListeners) {
    listener()
  }
}

export function getActiveSidebarVariantSnapshot(): SidebarVariant {
  return activeSidebarVariant
}

export function getServerSidebarVariantSnapshot(): SidebarVariant {
  return DEFAULT_SIDEBAR_VARIANT
}

export function subscribeSidebarVariant(listener: StoreListener): () => void {
  sidebarVariantListeners.add(listener)
  return () => {
    sidebarVariantListeners.delete(listener)
  }
}

export function setSidebarVariantPreference(
  nextVariant: SidebarVariant,
  options: {
    readonly persist?: boolean | undefined
  } = {},
): void {
  const persist = options.persist ?? true

  if (activeSidebarVariant !== nextVariant) {
    activeSidebarVariant = nextVariant
    notifySidebarVariantListeners()
  }

  if (typeof window !== "undefined" && persist) {
    if (!isPreviewRoute(window.location.pathname)) {
      persistPreference(
        getSafeLocalStorage(),
        SIDEBAR_VARIANT_STORAGE_KEY,
        nextVariant,
      )
      syncActiveQueryParams({ sidebarVariant: nextVariant })
    }
  }

  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-sidebar-variant", nextVariant)
  }
}

export function initPreferences(): () => void {
  if (typeof window === "undefined") {
    return () => {}
  }

  const storage = getSafeLocalStorage()
  const resolved = resolveInitialPreferences({
    search: window.location.search,
    storage,
  })

  setSidebarVariantPreference(resolved.sidebarVariant, { persist: false })

  if (!isPreviewRoute(window.location.pathname)) {
    if (resolved.themeFromQuery) {
      persistPreference(storage, THEME_STORAGE_KEY, resolved.theme)
    }
    if (resolved.sidebarVariantFromQuery) {
      persistPreference(
        storage,
        SIDEBAR_VARIANT_STORAGE_KEY,
        resolved.sidebarVariant,
      )
    }
    syncActiveQueryParams({
      theme: resolved.themeFromQuery ? resolved.theme : undefined,
      sidebarVariant: resolved.sidebarVariantFromQuery
        ? resolved.sidebarVariant
        : undefined,
    })
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === SIDEBAR_VARIANT_STORAGE_KEY) {
      const nextVariant =
        normalizeSidebarVariant(event.newValue) ?? DEFAULT_SIDEBAR_VARIANT
      setSidebarVariantPreference(nextVariant, { persist: false })
    }
  }

  window.addEventListener("storage", handleStorage)
  return () => {
    window.removeEventListener("storage", handleStorage)
  }
}

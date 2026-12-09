export const STYLE_NAMES = ["nova", "vega", "maia", "lyra", "mira"] as const
export type StyleName = (typeof STYLE_NAMES)[number]
export type LazyStyleName = Exclude<StyleName, "nova">
export const SIDEBAR_VARIANTS = ["sidebar", "floating", "inset"] as const
export type SidebarVariant = (typeof SIDEBAR_VARIANTS)[number]
export type ThemePreference = "light" | "dark" | "system"
export type PackageManagerName = "pnpm" | "npm" | "yarn" | "bun"
export type DocsScope = "host" | "root"

export type LazyStyleStylesheetMap = Partial<Record<LazyStyleName, string>>

export const DEFAULT_STYLE: StyleName = "nova"
export const DEFAULT_SIDEBAR_VARIANT: SidebarVariant = "sidebar"
export const DEFAULT_THEME: ThemePreference = "system"
export const STYLE_STORAGE_KEY = "systheme:style" as const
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

export interface StylePresetMeta {
  readonly name: StyleName
  readonly label: string
  readonly fontLabel: string
  readonly fontFamily: string
  readonly radius: string
  readonly summary: string
  readonly swatchBg: string
  readonly swatchBorder: string
  readonly swatchRadius: string
  readonly swatchAccent: string
}

export const STYLE_PRESETS: Readonly<Record<StyleName, StylePresetMeta>> = {
  nova: {
    name: "nova",
    label: "Nova",
    fontLabel: "Geist",
    fontFamily: '"Geist Variable", sans-serif',
    radius: "0.625rem",
    summary: "Compact & crisp",
    swatchBg: "bg-zinc-900 dark:bg-zinc-100",
    swatchBorder: "border-zinc-700/40 dark:border-zinc-300/40",
    swatchRadius: "rounded-[5px]",
    swatchAccent: "bg-zinc-400 dark:bg-zinc-500",
  },
  vega: {
    name: "vega",
    label: "Vega",
    fontLabel: "Inter",
    fontFamily: '"Inter Variable", sans-serif',
    radius: "0.625rem",
    summary: "Classic & balanced",
    swatchBg: "bg-slate-800 dark:bg-slate-200",
    swatchBorder: "border-slate-500/40",
    swatchRadius: "rounded-[4px]",
    swatchAccent: "bg-sky-400 dark:bg-sky-500",
  },
  maia: {
    name: "maia",
    label: "Maia",
    fontLabel: "Figtree",
    fontFamily: '"Figtree Variable", sans-serif',
    radius: "0.625rem",
    summary: "Soft & rounded",
    swatchBg: "bg-stone-800 dark:bg-stone-200",
    swatchBorder: "border-stone-500/40",
    swatchRadius: "rounded-full",
    swatchAccent: "bg-emerald-400 dark:bg-emerald-500",
  },
  lyra: {
    name: "lyra",
    label: "Lyra",
    fontLabel: "JetBrains Mono",
    fontFamily: '"JetBrains Mono Variable", monospace',
    radius: "0rem",
    summary: "Sharp & mono",
    swatchBg: "bg-neutral-950 dark:bg-neutral-50",
    swatchBorder: "border-neutral-600/50",
    swatchRadius: "rounded-none",
    swatchAccent: "bg-amber-400 dark:bg-amber-500",
  },
  mira: {
    name: "mira",
    label: "Mira",
    fontLabel: "Inter",
    fontFamily: '"Inter Variable", sans-serif',
    radius: "0.625rem",
    summary: "Dense & compact",
    swatchBg: "bg-zinc-800 dark:bg-zinc-200",
    swatchBorder: "border-zinc-500/40",
    swatchRadius: "rounded-[4px]",
    swatchAccent: "bg-violet-400 dark:bg-violet-500",
  },
}

const VALID_STYLE_SET = new Set<string>(STYLE_NAMES)
const VALID_SIDEBAR_VARIANT_SET = new Set<string>(SIDEBAR_VARIANTS)
const VALID_THEME_SET = new Set<string>(["light", "dark", "system"])
const VALID_PM_SET = new Set<string>(["pnpm", "npm", "yarn", "bun"])

export function normalizeStyleName(
  raw: string | null | undefined,
): StyleName | null {
  if (typeof raw !== "string") {
    return null
  }
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/^base-/, "")
  return VALID_STYLE_SET.has(normalized) ? (normalized as StyleName) : null
}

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

export function resolveDocsScope(pathname: string): DocsScope {
  if (
    pathname === "/preview" ||
    pathname.startsWith("/preview/") ||
    pathname === "/playgrounds" ||
    pathname.startsWith("/playgrounds/")
  ) {
    return "root"
  }
  return "host"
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

export interface ResolvedPreferences {
  readonly style: StyleName
  readonly theme: ThemePreference
  readonly sidebarVariant: SidebarVariant
  readonly rawQueryStyle: string | null
  readonly rawQueryTheme: string | null
  readonly rawQuerySidebarVariant: string | null
  readonly styleFromQuery: boolean
  readonly themeFromQuery: boolean
  readonly sidebarVariantFromQuery: boolean
}

export function resolveInitialPreferences(options: {
  readonly search?: string | undefined
  readonly storage?: StorageLike | null | undefined
}): ResolvedPreferences {
  const params = new URLSearchParams(options.search ?? "")
  const rawQueryStyle = params.get("style")
  const rawQueryTheme = params.get("theme")
  const rawQuerySidebarVariant = params.get("sidebar")

  const queryStyle = normalizeStyleName(rawQueryStyle)
  const queryTheme = normalizeThemePreference(rawQueryTheme)
  const querySidebarVariant = normalizeSidebarVariant(rawQuerySidebarVariant)

  let storageStyle: StyleName | null = null
  let storageTheme: ThemePreference | null = null
  let storageSidebarVariant: SidebarVariant | null = null
  try {
    storageStyle = normalizeStyleName(
      options.storage?.getItem(STYLE_STORAGE_KEY),
    )
    storageTheme = normalizeThemePreference(
      options.storage?.getItem(THEME_STORAGE_KEY),
    )
    storageSidebarVariant = normalizeSidebarVariant(
      options.storage?.getItem(SIDEBAR_VARIANT_STORAGE_KEY),
    )
  } catch {
    // Ignore storage access failures in restricted environments.
  }

  return {
    style: queryStyle ?? storageStyle ?? DEFAULT_STYLE,
    theme: queryTheme ?? storageTheme ?? DEFAULT_THEME,
    sidebarVariant:
      querySidebarVariant ?? storageSidebarVariant ?? DEFAULT_SIDEBAR_VARIANT,
    rawQueryStyle,
    rawQueryTheme,
    rawQuerySidebarVariant,
    styleFromQuery: queryStyle !== null,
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
  readonly style?: StyleName | undefined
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

  if (options.style !== undefined && params.has("style")) {
    if (params.get("style") !== options.style) {
      params.set("style", options.style)
      changed = true
    }
  }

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

export function applyDocsScopeToDocument(
  pathname: string,
  options: {
    readonly doc?: Document | undefined
  } = {},
): void {
  const doc =
    options.doc ?? (typeof document !== "undefined" ? document : undefined)
  if (!doc) {
    return
  }
  doc.documentElement.setAttribute(
    "data-docs-scope",
    resolveDocsScope(pathname),
  )
}

export function applySidebarVariantToDocument(
  variant: SidebarVariant,
  options: {
    readonly doc?: Document | undefined
  } = {},
): void {
  const doc =
    options.doc ?? (typeof document !== "undefined" ? document : undefined)
  if (!doc) {
    return
  }
  doc.documentElement.setAttribute("data-sidebar-variant", variant)
}

export function applyStyleAttributesToDocument(
  style: StyleName,
  options: {
    readonly doc?: Document | undefined
    readonly scope?: DocsScope | undefined
  } = {},
): void {
  const doc =
    options.doc ?? (typeof document !== "undefined" ? document : undefined)
  if (!doc) {
    return
  }

  const root = doc.documentElement
  for (const candidate of STYLE_NAMES) {
    const className = `style-${candidate}`
    if (candidate !== style) {
      root.classList.remove(className)
    }
  }
  root.classList.add(`style-${style}`)
  root.setAttribute("data-style", style)

  const resolvedScope =
    options.scope ?? resolveDocsScope(doc.location?.pathname ?? "/")
  root.setAttribute("data-docs-scope", resolvedScope)

  const preset = STYLE_PRESETS[style]
  root.style.setProperty("--docs-style-font-sans", preset.fontFamily)
  root.style.setProperty("--docs-style-font-heading", preset.fontFamily)
  root.style.setProperty("--docs-style-radius", preset.radius)
}

const swapSequenceByDoc = new WeakMap<Document, number>()
const latestTargetStyleByDoc = new WeakMap<Document, StyleName>()
const pendingSwapPromisesByDoc = new WeakMap<
  Document,
  Map<StyleName, Promise<boolean>>
>()

function removeOtherStyleLinks(doc: Document, activeStyle: StyleName | null) {
  const links = doc.head.querySelectorAll("link[data-docs-style-sheet]")
  for (const node of links) {
    if (node.getAttribute("data-docs-style-sheet") !== activeStyle) {
      node.remove()
    }
  }
}

export function prefetchStyle(
  style: StyleName,
  stylesheetUrls: LazyStyleStylesheetMap,
  doc: Document | undefined = typeof document !== "undefined"
    ? document
    : undefined,
): void {
  if (!doc || style === "nova") {
    return
  }
  const href = stylesheetUrls[style]
  if (!href) {
    return
  }
  if (
    doc.head.querySelector(`link[data-docs-style-sheet="${style}"]`) ||
    doc.head.querySelector(`link[data-docs-style-prefetch="${style}"]`)
  ) {
    return
  }
  const link = doc.createElement("link")
  link.rel = "prefetch"
  link.as = "style"
  link.href = href
  link.setAttribute("data-docs-style-prefetch", style)
  doc.head.appendChild(link)
}

export function swapStyleSheet(
  style: StyleName,
  stylesheetUrls: LazyStyleStylesheetMap,
  options: {
    readonly doc?: Document | undefined
    readonly onBeforeRemovePrevious?: (() => void) | undefined
  } = {},
): Promise<void> {
  const doc =
    options.doc ?? (typeof document !== "undefined" ? document : undefined)
  if (!doc || !doc.head) {
    options.onBeforeRemovePrevious?.()
    return Promise.resolve()
  }

  const nextSeq = (swapSequenceByDoc.get(doc) ?? 0) + 1
  swapSequenceByDoc.set(doc, nextSeq)
  latestTargetStyleByDoc.set(doc, style)

  if (style === "nova") {
    options.onBeforeRemovePrevious?.()
    removeOtherStyleLinks(doc, null)
    return Promise.resolve()
  }

  const href = stylesheetUrls[style]
  if (!href) {
    options.onBeforeRemovePrevious?.()
    removeOtherStyleLinks(doc, null)
    return Promise.resolve()
  }

  let existing = doc.head.querySelector(
    `link[data-docs-style-sheet="${style}"]`,
  ) as HTMLLinkElement | null

  if (existing && existing.getAttribute("data-load-error") === "true") {
    existing.remove()
    existing = null
  }

  if (
    existing &&
    (existing.getAttribute("data-loaded") === "true" || existing.sheet !== null)
  ) {
    existing.setAttribute("data-loaded", "true")
    options.onBeforeRemovePrevious?.()
    removeOtherStyleLinks(doc, style)
    return Promise.resolve()
  }

  let docPending = pendingSwapPromisesByDoc.get(doc)
  if (!docPending) {
    docPending = new Map()
    pendingSwapPromisesByDoc.set(doc, docPending)
  }

  const inFlight = docPending.get(style)
  if (inFlight) {
    return inFlight.then((loaded) => {
      if (loaded && swapSequenceByDoc.get(doc) === nextSeq) {
        options.onBeforeRemovePrevious?.()
        removeOtherStyleLinks(doc, style)
      }
    })
  }

  const link = existing ?? doc.createElement("link")
  if (!existing) {
    link.rel = "stylesheet"
    link.href = href
    link.setAttribute("data-docs-style-sheet", style)
  }

  const loadPromise = new Promise<boolean>((resolve) => {
    const cleanupListeners = () => {
      link.removeEventListener("load", handleLoad)
      link.removeEventListener("error", handleError)
      docPending?.delete(style)
    }

    const handleLoad = () => {
      cleanupListeners()
      link.setAttribute("data-loaded", "true")
      if (swapSequenceByDoc.get(doc) === nextSeq) {
        options.onBeforeRemovePrevious?.()
        removeOtherStyleLinks(doc, style)
      } else {
        const activeStyle = doc.documentElement.getAttribute("data-style")
        const latestTarget = latestTargetStyleByDoc.get(doc)
        if (latestTarget !== style && activeStyle !== style) {
          link.remove()
        }
      }
      resolve(true)
    }

    const handleError = () => {
      cleanupListeners()
      link.setAttribute("data-load-error", "true")
      link.remove()
      resolve(false)
    }

    link.addEventListener("load", handleLoad)
    link.addEventListener("error", handleError)

    if (!existing) {
      doc.head.appendChild(link)
    }
  })

  docPending.set(style, loadPromise)
  return loadPromise.then(() => undefined)
}

type StoreListener = () => void

let activeStyle: StyleName = DEFAULT_STYLE
let activeSidebarVariant: SidebarVariant = DEFAULT_SIDEBAR_VARIANT
let activeStylesheetUrls: LazyStyleStylesheetMap = {}
let storeInitialized = false
const storeListeners = new Set<StoreListener>()
const sidebarVariantListeners = new Set<StoreListener>()

function notifyStyleListeners() {
  for (const listener of storeListeners) {
    listener()
  }
}

function notifySidebarVariantListeners() {
  for (const listener of sidebarVariantListeners) {
    listener()
  }
}

export function getActiveStyleSnapshot(): StyleName {
  return activeStyle
}

export function getServerStyleSnapshot(): StyleName {
  return DEFAULT_STYLE
}

export function subscribeStylePreference(listener: StoreListener): () => void {
  storeListeners.add(listener)
  return () => {
    storeListeners.delete(listener)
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
      const storage = getSafeLocalStorage()
      try {
        storage?.setItem?.(SIDEBAR_VARIANT_STORAGE_KEY, nextVariant)
      } catch {
        // Ignore storage write errors.
      }
      syncActiveQueryParams({ sidebarVariant: nextVariant })
    }
  }

  applySidebarVariantToDocument(nextVariant)
}

export async function setStylePreference(
  nextStyle: StyleName,
  options: {
    readonly persist?: boolean | undefined
    readonly stylesheetUrls?: LazyStyleStylesheetMap | undefined
  } = {},
): Promise<void> {
  const urls = options.stylesheetUrls ?? activeStylesheetUrls
  const persist = options.persist ?? true

  if (activeStyle !== nextStyle) {
    activeStyle = nextStyle
    notifyStyleListeners()
  }

  if (typeof window !== "undefined" && persist) {
    if (!isPreviewRoute(window.location.pathname)) {
      const storage = getSafeLocalStorage()
      try {
        storage?.setItem?.(STYLE_STORAGE_KEY, nextStyle)
      } catch {
        // Ignore storage write errors.
      }
      syncActiveQueryParams({ style: nextStyle })
    }
  }

  if (typeof document !== "undefined") {
    await swapStyleSheet(nextStyle, urls, {
      onBeforeRemovePrevious: () => {
        applyStyleAttributesToDocument(nextStyle)
      },
    })
  }
}

export function prefetchStylePreference(style: StyleName): void {
  prefetchStyle(style, activeStylesheetUrls)
}

export function initStylePreference(
  options: {
    readonly stylesheetUrls?: LazyStyleStylesheetMap | undefined
  } = {},
): () => void {
  if (options.stylesheetUrls) {
    activeStylesheetUrls = options.stylesheetUrls
  }

  if (typeof window === "undefined") {
    return () => {}
  }

  const storage = getSafeLocalStorage()
  const resolved = resolveInitialPreferences({
    search: window.location.search,
    storage,
  })

  if (activeStyle !== resolved.style) {
    activeStyle = resolved.style
    notifyStyleListeners()
  }

  if (activeSidebarVariant !== resolved.sidebarVariant) {
    activeSidebarVariant = resolved.sidebarVariant
    notifySidebarVariantListeners()
  }

  if (!isPreviewRoute(window.location.pathname)) {
    try {
      if (resolved.styleFromQuery) {
        storage?.setItem?.(STYLE_STORAGE_KEY, resolved.style)
      }
      if (resolved.themeFromQuery) {
        storage?.setItem?.(THEME_STORAGE_KEY, resolved.theme)
      }
      if (resolved.sidebarVariantFromQuery) {
        storage?.setItem?.(SIDEBAR_VARIANT_STORAGE_KEY, resolved.sidebarVariant)
      }
    } catch {
      // Ignore storage write errors.
    }
    syncActiveQueryParams({
      style: resolved.styleFromQuery ? resolved.style : undefined,
      theme: resolved.themeFromQuery ? resolved.theme : undefined,
      sidebarVariant: resolved.sidebarVariantFromQuery
        ? resolved.sidebarVariant
        : undefined,
    })
  }

  if (!storeInitialized) {
    storeInitialized = true
    applySidebarVariantToDocument(resolved.sidebarVariant)
    void swapStyleSheet(resolved.style, activeStylesheetUrls, {
      onBeforeRemovePrevious: () => {
        applyStyleAttributesToDocument(resolved.style)
      },
    })
  } else {
    if (resolved.sidebarVariantFromQuery) {
      applySidebarVariantToDocument(resolved.sidebarVariant)
    }
    if (resolved.styleFromQuery) {
      void swapStyleSheet(resolved.style, activeStylesheetUrls, {
        onBeforeRemovePrevious: () => {
          applyStyleAttributesToDocument(resolved.style)
        },
      })
    }
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STYLE_STORAGE_KEY) {
      const next = normalizeStyleName(event.newValue) ?? DEFAULT_STYLE
      void setStylePreference(next, { persist: false })
      return
    }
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

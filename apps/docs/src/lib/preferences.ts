import { useMemo, useSyncExternalStore } from "react"

import {
  DEFAULT_PACKAGE_MANAGER,
  PACKAGE_MANAGERS,
  type PackageManager,
} from "../shared/package-manager.ts"

export const THEME_PREFERENCES = ["light", "dark", "system"] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]

export const DEFAULT_THEME: ThemePreference = "system"
export const PM_STORAGE_KEY = "shadcn-extended:pm" as const
export const BOOKMARKS_STORAGE_KEY = "shadcn-extended:bookmarks" as const
export const THEME_STORAGE_KEY = "theme" as const

const PREVIEW_ROUTE_PREFIX = "/preview"
const PREVIEW_ROUTE_PREFIX_SLASH = `${PREVIEW_ROUTE_PREFIX}/`
const EMPTY_BOOKMARKS: readonly string[] = []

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
  return (
    pathname === PREVIEW_ROUTE_PREFIX ||
    pathname.startsWith(PREVIEW_ROUTE_PREFIX_SLASH)
  )
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem?(key: string, value: string): void
}

export interface StorageEventLike {
  readonly key: string | null
  readonly newValue?: string | null | undefined
}

export interface StorageEventTargetLike {
  addEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void
  removeEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void
}

export interface PreferenceStoreRuntime {
  readonly getStorage?: (() => StorageLike | null) | undefined
  readonly getEventTarget?: (() => StorageEventTargetLike | null) | undefined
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

export function readPreference(
  storage: StorageLike | null | undefined,
  key: string,
): string | null {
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
): boolean {
  if (!storage?.setItem) {
    return false
  }
  try {
    storage.setItem(key, value)
    return true
  } catch {
    return false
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

interface ResolvedPreferences {
  readonly theme: ThemePreference
  readonly themeFromQuery: boolean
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

// This runs synchronously before CSS or the React bundle can load.
export function buildAntiFoucBootScript(): string {
  const config = JSON.stringify({
    themes: THEME_PREFERENCES,
    defaultTheme: DEFAULT_THEME,
    themeKey: THEME_STORAGE_KEY,
    previewPrefix: PREVIEW_ROUTE_PREFIX,
  })

  return `(function () {
    var config = ${config};
    var root = document.documentElement;
    var location = window.location;
    var path = location.pathname;
    var preview = path === config.previewPrefix || path.startsWith(config.previewPrefix + "/");
    var params = new URLSearchParams(location.search);
    var changed = false;

    function normalize(value, choices) {
      var normalized = (value || "").trim().toLowerCase();
      return choices.includes(normalized) ? normalized : null;
    }

    function preference(name, key, choices, fallback) {
      var raw = params.get(name);
      var query = normalize(raw, choices);
      if (query && !preview) {
        if (raw !== query) {
          params.set(name, query);
          changed = true;
        }
        try { localStorage.setItem(key, query); } catch { return query; }
      }
      if (query) return query;
      try {
        return normalize(localStorage.getItem(key), choices) || fallback;
      } catch {
        return fallback;
      }
    }

    var theme = preference("theme", config.themeKey, config.themes, config.defaultTheme);
    var dir = normalize(params.get("dir"), ["ltr", "rtl"]);
    if (dir) root.setAttribute("dir", dir);
    if (theme === "system") {
      theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.style.colorScheme = theme;
    if (changed) {
      window.history.replaceState(window.history.state, "", path + "?" + params + (location.hash || ""));
    }
  })();`
}

interface PersistentStoreOptions<T> {
  readonly key: string
  readonly defaultValue: T
  readonly parse: (raw: string | null | undefined) => T
  readonly serialize: (value: T) => string
  readonly equals: (a: T, b: T) => boolean
  readonly runtime?: PreferenceStoreRuntime | undefined
}

interface PersistentStore<T> {
  readonly getSnapshot: () => T
  readonly getServerSnapshot: () => T
  readonly subscribe: (listener: () => void) => () => void
  readonly set: (next: T) => T
  readonly update: (updater: (current: T) => T) => T
}

function getDefaultEventTarget(): StorageEventTargetLike | null {
  return typeof window !== "undefined" ? window : null
}

function createPersistentStore<T>(
  options: PersistentStoreOptions<T>,
): PersistentStore<T> {
  const { key, defaultValue, parse, serialize, equals, runtime } = options
  const hasCustomStorage = runtime?.getStorage !== undefined
  const resolveStorage = () =>
    runtime?.getStorage ? runtime.getStorage() : getSafeLocalStorage()
  const resolveEventTarget = () =>
    runtime?.getEventTarget ? runtime.getEventTarget() : getDefaultEventTarget()

  const listeners = new Set<() => void>()
  let current: T = defaultValue
  let hydrated = false
  let storageDirty = false
  let detachStorageListener: (() => void) | null = null

  const readReadable = ():
    { readonly ok: true; readonly value: T } | { readonly ok: false } => {
    const storage = resolveStorage()
    if (!storage) {
      return { ok: false }
    }
    try {
      return { ok: true, value: parse(storage.getItem(key)) }
    } catch {
      return { ok: false }
    }
  }

  const notify = (): void => {
    for (const listener of listeners) {
      listener()
    }
  }

  const commit = (next: T, emit: boolean): void => {
    hydrated = true
    if (equals(current, next)) {
      return
    }
    current = next
    if (emit) {
      notify()
    }
  }

  const syncFromStorage = (emit: boolean): void => {
    if (!hasCustomStorage && typeof window === "undefined") {
      return
    }
    if (storageDirty) {
      hydrated = true
      return
    }
    const latest = readReadable()
    if (latest.ok) {
      commit(latest.value, emit)
    } else {
      hydrated = true
    }
  }

  const attachStorageListener = (): void => {
    if (detachStorageListener !== null) {
      return
    }
    const target = resolveEventTarget()
    if (!target) {
      return
    }
    const handleStorage = (event: StorageEventLike) => {
      if (event.key !== null && event.key !== key) {
        return
      }
      storageDirty = false
      const next =
        event.key === null
          ? defaultValue
          : event.newValue !== undefined
            ? parse(event.newValue)
            : (() => {
                const latest = readReadable()
                return latest.ok ? latest.value : defaultValue
              })()
      commit(next, true)
    }
    target.addEventListener("storage", handleStorage)
    detachStorageListener = () => {
      target.removeEventListener("storage", handleStorage)
      detachStorageListener = null
    }
  }

  const getSnapshot = (): T => {
    if (listeners.size === 0 || !hydrated) {
      syncFromStorage(false)
    }
    return current
  }

  const getServerSnapshot = (): T => defaultValue

  const subscribe = (listener: () => void): (() => void) => {
    const wasEmpty = listeners.size === 0
    const wasAlreadyHydrated = hydrated
    listeners.add(listener)
    if (wasEmpty) {
      syncFromStorage(wasAlreadyHydrated)
      attachStorageListener()
    }
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0 && detachStorageListener !== null) {
        detachStorageListener()
      }
    }
  }

  const persistAndCommit = (next: T): T => {
    const wrote = persistPreference(resolveStorage(), key, serialize(next))
    storageDirty = !wrote
    commit(next, true)
    return current
  }

  const set = (next: T): T => persistAndCommit(next)

  const update = (updater: (value: T) => T): T => {
    const base = !storageDirty
      ? (() => {
          const latest = readReadable()
          return latest.ok ? latest.value : current
        })()
      : current
    return persistAndCommit(updater(base))
  }

  return {
    getSnapshot,
    getServerSnapshot,
    subscribe,
    set,
    update,
  }
}

function normalizeBookmarkSlugs(input: readonly unknown[]): readonly string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of input) {
    if (typeof item !== "string") {
      continue
    }
    const trimmed = item.trim()
    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue
    }
    seen.add(trimmed)
    result.push(trimmed)
  }
  return result.length === 0 ? EMPTY_BOOKMARKS : result
}

function parseBookmarksJson(raw: string | null | undefined): readonly string[] {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return EMPTY_BOOKMARKS
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return EMPTY_BOOKMARKS
    }
    return normalizeBookmarkSlugs(parsed)
  } catch {
    return EMPTY_BOOKMARKS
  }
}

function areBookmarkListsEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a === b) {
    return true
  }
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

export interface BookmarksStore {
  readonly getSnapshot: () => readonly string[]
  readonly getServerSnapshot: () => readonly string[]
  readonly subscribe: (listener: () => void) => () => void
  readonly toggle: (slug: string) => boolean
  readonly clear: () => void
}

export function createBookmarksStore(
  runtime?: PreferenceStoreRuntime,
): BookmarksStore {
  const store = createPersistentStore<readonly string[]>({
    key: BOOKMARKS_STORAGE_KEY,
    defaultValue: EMPTY_BOOKMARKS,
    parse: parseBookmarksJson,
    serialize: (value) => JSON.stringify(value),
    equals: areBookmarkListsEqual,
    runtime,
  })

  return {
    getSnapshot: store.getSnapshot,
    getServerSnapshot: store.getServerSnapshot,
    subscribe: store.subscribe,
    toggle(slug: string): boolean {
      const cleanSlug = slug.trim()
      if (cleanSlug.length === 0) {
        return false
      }
      let bookmarked = false
      store.update((bookmarks) => {
        if (bookmarks.includes(cleanSlug)) {
          bookmarked = false
          return normalizeBookmarkSlugs(
            bookmarks.filter((item) => item !== cleanSlug),
          )
        }
        bookmarked = true
        return normalizeBookmarkSlugs([...bookmarks, cleanSlug])
      })
      return bookmarked
    },
    clear(): void {
      store.set(EMPTY_BOOKMARKS)
    },
  }
}

const defaultBookmarksStore = createBookmarksStore()

export interface BookmarksState {
  readonly bookmarkSet: ReadonlySet<string>
  readonly isBookmarked: (slug: string) => boolean
  readonly toggle: (slug: string) => boolean
}

export function useBookmarks(): BookmarksState {
  const bookmarks = useSyncExternalStore(
    defaultBookmarksStore.subscribe,
    defaultBookmarksStore.getSnapshot,
    defaultBookmarksStore.getServerSnapshot,
  )

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks])

  return useMemo(
    () => ({
      bookmarkSet,
      isBookmarked: (slug: string) => bookmarkSet.has(slug),
      toggle: (slug: string) => defaultBookmarksStore.toggle(slug),
    }),
    [bookmarkSet],
  )
}

export interface PackageManagerStore {
  readonly getSnapshot: () => PackageManager
  readonly getServerSnapshot: () => PackageManager
  readonly subscribe: (listener: () => void) => () => void
  readonly set: (nextPm: PackageManager) => PackageManager
}

export function createPackageManagerStore(
  runtime?: PreferenceStoreRuntime,
): PackageManagerStore {
  const store = createPersistentStore<PackageManager>({
    key: PM_STORAGE_KEY,
    defaultValue: DEFAULT_PACKAGE_MANAGER,
    parse: (raw) => normalizePackageManager(raw) ?? DEFAULT_PACKAGE_MANAGER,
    serialize: (value) => value,
    equals: Object.is,
    runtime,
  })

  return {
    getSnapshot: store.getSnapshot,
    getServerSnapshot: store.getServerSnapshot,
    subscribe: store.subscribe,
    set(nextPm: PackageManager): PackageManager {
      return store.set(
        normalizePackageManager(nextPm) ?? DEFAULT_PACKAGE_MANAGER,
      )
    },
  }
}

const defaultPackageManagerStore = createPackageManagerStore()

export function readStoredPackageManager(
  storage?: StorageLike | null,
): PackageManager {
  if (storage !== undefined) {
    return (
      normalizePackageManager(readPreference(storage, PM_STORAGE_KEY)) ??
      DEFAULT_PACKAGE_MANAGER
    )
  }
  return defaultPackageManagerStore.getSnapshot()
}

export function usePackageManager(): readonly [
  PackageManager,
  (pm: PackageManager) => void,
] {
  const pm = useSyncExternalStore(
    defaultPackageManagerStore.subscribe,
    defaultPackageManagerStore.getSnapshot,
    defaultPackageManagerStore.getServerSnapshot,
  )
  return [pm, defaultPackageManagerStore.set] as const
}

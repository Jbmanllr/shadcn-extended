import { useEffect, useMemo, useSyncExternalStore } from "react"

import {
  BOOKMARKS_STORAGE_KEY,
  getSafeLocalStorage,
  type StorageLike,
} from "./style-preference"

export const EMPTY_BOOKMARKS: readonly string[] = []

type BookmarkListener = () => void

const listeners = new Set<BookmarkListener>()
let currentBookmarks: readonly string[] = EMPTY_BOOKMARKS
let storeHydrated = false
let syncRefCount = 0
let detachStorageListener: (() => void) | null = null

function readReadableBookmarks(
  storage: StorageLike | null | undefined,
):
  | { readonly ok: true; readonly bookmarks: readonly string[] }
  | { readonly ok: false } {
  if (!storage) {
    return { ok: false }
  }
  try {
    return {
      ok: true,
      bookmarks: parseBookmarksJson(storage.getItem(BOOKMARKS_STORAGE_KEY)),
    }
  } catch {
    return { ok: false }
  }
}

export function normalizeBookmarkSlugs(
  input: readonly unknown[],
): readonly string[] {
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

export function parseBookmarksJson(
  raw: string | null | undefined,
): readonly string[] {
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

export function readBookmarks(
  storage: StorageLike | null | undefined = getSafeLocalStorage(),
): readonly string[] {
  const result = readReadableBookmarks(storage)
  return result.ok ? result.bookmarks : EMPTY_BOOKMARKS
}

export function writeBookmarks(
  slugs: readonly string[],
  storage: StorageLike | null | undefined = getSafeLocalStorage(),
): readonly string[] {
  const normalized = normalizeBookmarkSlugs(slugs)
  if (storage?.setItem) {
    try {
      storage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(normalized))
    } catch {
      // Ignore storage quota / restricted environment failures.
    }
  }
  return normalized
}

export function toggleBookmarkInList(
  bookmarks: readonly string[],
  slug: string,
): {
  readonly bookmarks: readonly string[]
  readonly bookmarked: boolean
} {
  const cleanSlug = slug.trim()
  if (cleanSlug.length === 0) {
    return { bookmarks, bookmarked: false }
  }
  if (bookmarks.includes(cleanSlug)) {
    const next = normalizeBookmarkSlugs(
      bookmarks.filter((item) => item !== cleanSlug),
    )
    return { bookmarks: next, bookmarked: false }
  }
  const next = normalizeBookmarkSlugs([...bookmarks, cleanSlug])
  return { bookmarks: next, bookmarked: true }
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

function notifyBookmarkListeners(): void {
  for (const listener of listeners) {
    listener()
  }
}

function ensureStoreHydrated(): void {
  if (storeHydrated || typeof window === "undefined") {
    return
  }
  storeHydrated = true
  currentBookmarks = readBookmarks(getSafeLocalStorage())
}

function commitBookmarksState(next: readonly string[]): void {
  storeHydrated = true
  if (areBookmarkListsEqual(currentBookmarks, next)) {
    return
  }
  currentBookmarks = next
  notifyBookmarkListeners()
}

export function getBookmarksSnapshot(): readonly string[] {
  ensureStoreHydrated()
  return currentBookmarks
}

export function getServerBookmarksSnapshot(): readonly string[] {
  return EMPTY_BOOKMARKS
}

export function subscribeBookmarks(listener: BookmarkListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function toggleBookmark(
  slug: string,
  storage: StorageLike | null | undefined = getSafeLocalStorage(),
): boolean {
  ensureStoreHydrated()
  const latest = readReadableBookmarks(storage)
  const base = latest.ok ? latest.bookmarks : currentBookmarks
  const result = toggleBookmarkInList(base, slug)
  const persisted = writeBookmarks(result.bookmarks, storage)
  commitBookmarksState(persisted)
  return result.bookmarked
}

export function clearBookmarks(
  storage: StorageLike | null | undefined = getSafeLocalStorage(),
): void {
  const persisted = writeBookmarks(EMPTY_BOOKMARKS, storage)
  commitBookmarksState(persisted)
}

export function applyBookmarksStorageEvent(event: {
  readonly key: string | null
  readonly newValue: string | null
}): boolean {
  if (event.key !== null && event.key !== BOOKMARKS_STORAGE_KEY) {
    return false
  }
  const next =
    event.key === null ? EMPTY_BOOKMARKS : parseBookmarksJson(event.newValue)
  commitBookmarksState(next)
  return true
}

export function initBookmarksSync(): () => void {
  if (typeof window === "undefined") {
    return () => {}
  }

  const wasDetached = syncRefCount === 0
  const wasAlreadyHydrated = storeHydrated
  ensureStoreHydrated()
  if (wasDetached && wasAlreadyHydrated) {
    const latest = readReadableBookmarks(getSafeLocalStorage())
    if (latest.ok) {
      commitBookmarksState(latest.bookmarks)
    }
  }
  syncRefCount += 1

  if (!detachStorageListener) {
    const handleStorage = (event: StorageEvent) => {
      applyBookmarksStorageEvent({
        key: event.key,
        newValue: event.newValue,
      })
    }
    window.addEventListener("storage", handleStorage)
    detachStorageListener = () => {
      window.removeEventListener("storage", handleStorage)
      detachStorageListener = null
    }
  }

  let released = false
  return () => {
    if (released) {
      return
    }
    released = true
    syncRefCount = Math.max(0, syncRefCount - 1)
    if (syncRefCount === 0 && detachStorageListener) {
      detachStorageListener()
    }
  }
}

export function resetBookmarksStoreForTest(): void {
  currentBookmarks = EMPTY_BOOKMARKS
  storeHydrated = false
  listeners.clear()
  if (detachStorageListener) {
    detachStorageListener()
  }
  syncRefCount = 0
}

export interface BookmarksState {
  readonly bookmarks: readonly string[]
  readonly bookmarkSet: ReadonlySet<string>
  readonly count: number
  readonly isBookmarked: (slug: string) => boolean
  readonly toggle: (slug: string) => boolean
  readonly clear: () => void
}

export function useBookmarks(): BookmarksState {
  const bookmarks = useSyncExternalStore(
    subscribeBookmarks,
    getBookmarksSnapshot,
    getServerBookmarksSnapshot,
  )

  useEffect(() => {
    return initBookmarksSync()
  }, [])

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks])

  return useMemo(
    () => ({
      bookmarks,
      bookmarkSet,
      count: bookmarks.length,
      isBookmarked: (slug: string) => bookmarkSet.has(slug),
      toggle: (slug: string) => toggleBookmark(slug),
      clear: () => clearBookmarks(),
    }),
    [bookmarks, bookmarkSet],
  )
}

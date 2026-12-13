import { useSyncExternalStore } from "react"

import {
  DEFAULT_PACKAGE_MANAGER,
  type PackageManager,
} from "../families/package-manager.ts"
import {
  getSafeLocalStorage,
  normalizePackageManager,
  PM_STORAGE_KEY,
  type StorageLike,
} from "./preferences.ts"

const pmListeners = new Set<() => void>()
let detachPmStorageListener: (() => void) | null = null

function notifyPackageManagerListeners(): void {
  for (const listener of pmListeners) {
    listener()
  }
}

export function readStoredPackageManager(
  storage: StorageLike | null = getSafeLocalStorage(),
): PackageManager {
  if (!storage) {
    return DEFAULT_PACKAGE_MANAGER
  }
  try {
    return (
      normalizePackageManager(storage.getItem(PM_STORAGE_KEY)) ??
      DEFAULT_PACKAGE_MANAGER
    )
  } catch {
    return DEFAULT_PACKAGE_MANAGER
  }
}

function getServerPackageManagerSnapshot(): PackageManager {
  return DEFAULT_PACKAGE_MANAGER
}

export function subscribePackageManager(listener: () => void): () => void {
  pmListeners.add(listener)
  if (typeof window !== "undefined" && detachPmStorageListener === null) {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PM_STORAGE_KEY) {
        notifyPackageManagerListeners()
      }
    }
    window.addEventListener("storage", handleStorage)
    detachPmStorageListener = () => {
      window.removeEventListener("storage", handleStorage)
      detachPmStorageListener = null
    }
  }
  return () => {
    pmListeners.delete(listener)
    if (pmListeners.size === 0 && detachPmStorageListener !== null) {
      detachPmStorageListener()
    }
  }
}

export function setPackageManagerPreference(
  nextPm: PackageManager,
  storage: StorageLike | null = getSafeLocalStorage(),
): void {
  if (storage?.setItem) {
    try {
      storage.setItem(PM_STORAGE_KEY, nextPm)
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
  notifyPackageManagerListeners()
}

export function usePackageManager(): readonly [
  PackageManager,
  (pm: PackageManager) => void,
] {
  const pm = useSyncExternalStore(
    subscribePackageManager,
    readStoredPackageManager,
    getServerPackageManagerSnapshot,
  )
  return [pm, setPackageManagerPreference] as const
}

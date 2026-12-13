import { useSyncExternalStore } from "react"

import {
  DEFAULT_PACKAGE_MANAGER,
  type PackageManager,
} from "../families/package-manager.ts"
import {
  getSafeLocalStorage,
  normalizePackageManager,
  persistPreference,
  PM_STORAGE_KEY,
  readPreference,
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
  return (
    normalizePackageManager(readPreference(storage, PM_STORAGE_KEY)) ??
    DEFAULT_PACKAGE_MANAGER
  )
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
  persistPreference(storage, PM_STORAGE_KEY, nextPm)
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

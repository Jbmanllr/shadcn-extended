import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { resolveSiteConfigFromEnv } from "../../../src/lib/site-config-core.mjs"
import {
  BOOKMARKS_STORAGE_KEY,
  PM_STORAGE_KEY,
  createBookmarksStore,
  createPackageManagerStore,
  initPreferences,
  readStoredPackageManager,
  resolveThemeQueryPreference,
  type StorageEventLike,
  type StorageEventTargetLike,
  usePackageManager,
} from "../../../src/lib/preferences"

function installFakeWindow(options: {
  readonly storage?: Storage | (() => never)
  readonly pathname?: string
  readonly search?: string
}) {
  const listeners = new Map<string, Set<(event: unknown) => void>>()
  const win: Record<string, unknown> = {
    location: {
      pathname: options.pathname ?? "/",
      search: options.search ?? "",
      hash: "",
    },
    history: {
      state: null,
      replaceState: vi.fn(),
    },
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      set.add(fn)
    },
    removeEventListener: (type: string, fn: (event: unknown) => void) => {
      listeners.get(type)?.delete(fn)
    },
  }

  if (typeof options.storage === "function") {
    Object.defineProperty(win, "localStorage", {
      configurable: true,
      get: options.storage,
    })
  } else if (options.storage) {
    win.localStorage = options.storage
  }

  vi.stubGlobal("window", win)
  return { win, listeners }
}

function createMapStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial))
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
    clear: () => {
      map.clear()
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size
    },
  } as Storage
  return { storage, map }
}

function createStorageEventTarget() {
  const listeners = new Set<(event: StorageEventLike) => void>()
  const target: StorageEventTargetLike = {
    addEventListener(_type, fn) {
      listeners.add(fn)
    },
    removeEventListener(_type, fn) {
      listeners.delete(fn)
    },
  }
  const emit = (event: StorageEventLike) => {
    for (const listener of listeners) {
      listener(event)
    }
  }
  return { target, listeners, emit }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("astra:F1 — bookmarks cross-tab sync across detach/reattach and toggle", () => {
  it("re-reads localStorage when subscribers reattach from 0 -> 1 and preserves cross-tab writes on toggle", () => {
    const { storage, map } = createMapStorage({
      [BOOKMARKS_STORAGE_KEY]: JSON.stringify(["adaptive-dialog"]),
    })
    const { target, listeners } = createStorageEventTarget()
    const store = createBookmarksStore({
      getStorage: () => storage,
      getEventTarget: () => target,
    })

    const listener1 = vi.fn()
    const unsub1 = store.subscribe(listener1)
    expect(listeners.size).toBe(1)
    expect(store.getSnapshot()).toEqual(["adaptive-dialog"])

    unsub1()
    expect(listeners.size).toBe(0)

    // Another tab updates localStorage while this tab was detached
    map.set(
      BOOKMARKS_STORAGE_KEY,
      JSON.stringify(["adaptive-dialog", "navbar", "action-bar"]),
    )

    const listener2 = vi.fn()
    const unsub2 = store.subscribe(listener2)
    expect(listeners.size).toBe(1)
    expect(store.getSnapshot()).toEqual([
      "adaptive-dialog",
      "navbar",
      "action-bar",
    ])
    expect(listener2).toHaveBeenCalledTimes(1)

    // Even if another tab writes before toggle runs, toggle merges against latest persisted list
    map.set(
      BOOKMARKS_STORAGE_KEY,
      JSON.stringify(["adaptive-dialog", "navbar", "action-bar", "sheet"]),
    )
    expect(store.toggle("adaptive-sheet")).toBe(true)
    expect(store.getSnapshot()).toEqual([
      "adaptive-dialog",
      "navbar",
      "action-bar",
      "sheet",
      "adaptive-sheet",
    ])
    expect(JSON.parse(map.get(BOOKMARKS_STORAGE_KEY) ?? "[]")).toEqual([
      "adaptive-dialog",
      "navbar",
      "action-bar",
      "sheet",
      "adaptive-sheet",
    ])

    unsub2()
    expect(listeners.size).toBe(0)
  })

  it("falls back to in-memory bookmarks when storage is unreadable or rejects writes", () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error("read denied")
      },
      setItem: () => {
        throw new Error("write denied")
      },
    }
    const store = createBookmarksStore({ getStorage: () => throwingStorage })
    expect(store.toggle("navbar")).toBe(true)
    expect(store.getSnapshot()).toEqual(["navbar"])
    expect(store.toggle("adaptive-dialog")).toBe(true)
    expect(store.getSnapshot()).toEqual(["navbar", "adaptive-dialog"])
    expect(store.toggle("navbar")).toBe(false)
    expect(store.getSnapshot()).toEqual(["adaptive-dialog"])

    const quotaStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("Quota exceeded", "QuotaExceededError")
      },
    }
    const quotaStore = createBookmarksStore({ getStorage: () => quotaStorage })
    expect(quotaStore.toggle("navbar")).toBe(true)
    expect(quotaStore.toggle("adaptive-dialog")).toBe(true)
    expect(quotaStore.getSnapshot()).toEqual(["navbar", "adaptive-dialog"])
  })
})

describe("package manager preference", () => {
  it("uses the default for server markup and the stored value in the browser", () => {
    const { storage } = createMapStorage({ [PM_STORAGE_KEY]: "yarn" })
    installFakeWindow({ storage })
    function Selection() {
      const [manager] = usePackageManager()
      return manager
    }
    expect(renderToStaticMarkup(createElement(Selection))).toBe("pnpm")
    expect(readStoredPackageManager()).toBe("yarn")
  })

  it("retains in-memory package manager selection when storage reads or writes are blocked", () => {
    const blockedStorage = {
      getItem() {
        throw new DOMException("blocked read", "SecurityError")
      },
      setItem() {
        throw new DOMException("blocked write", "SecurityError")
      },
    }
    const store = createPackageManagerStore({
      getStorage: () => blockedStorage,
    })
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    try {
      expect(store.getSnapshot()).toBe("pnpm")
      store.set("bun")
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot()).toBe("bun")
      store.set("bun")
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
    // Detaching and re-reading retains the in-memory selection instead of snapping back
    expect(store.getSnapshot()).toBe("bun")

    const quotaStorage = {
      getItem: () => "pnpm",
      setItem: () => {
        throw new DOMException("Quota exceeded", "QuotaExceededError")
      },
    }
    const quotaStore = createPackageManagerStore({
      getStorage: () => quotaStorage,
    })
    expect(quotaStore.getSnapshot()).toBe("pnpm")
    quotaStore.set("yarn")
    expect(quotaStore.getSnapshot()).toBe("yarn")
  })

  it("observes only package manager changes and clear events until unsubscribe", () => {
    const { listeners } = installFakeWindow({})
    const store = createPackageManagerStore()
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    const emit = (event: StorageEventLike) => {
      for (const handle of listeners.get("storage") ?? []) handle(event)
    }
    try {
      emit({ key: BOOKMARKS_STORAGE_KEY, newValue: '["navbar"]' })
      expect(listener).not.toHaveBeenCalled()
      emit({ key: PM_STORAGE_KEY, newValue: "bun" })
      expect(store.getSnapshot()).toBe("bun")
      expect(listener).toHaveBeenCalledTimes(1)
      emit({ key: PM_STORAGE_KEY, newValue: "bun" })
      expect(listener).toHaveBeenCalledTimes(1)
      emit({ key: null, newValue: null })
      expect(store.getSnapshot()).toBe("pnpm")
      expect(listener).toHaveBeenCalledTimes(2)
    } finally {
      unsubscribe()
    }
    expect(listeners.get("storage")?.size).toBe(0)
  })
})

describe("astra:F2 — guarded window.localStorage getter on SecurityError", () => {
  it("does not throw across initPreferences, the package manager store, and bookmarks when window.localStorage getter throws SecurityError", () => {
    vi.stubGlobal("document", { documentElement: { setAttribute: vi.fn() } })
    installFakeWindow({
      pathname: "/docs",
      storage: () => {
        throw new DOMException("Storage access denied", "SecurityError")
      },
    })

    const pmStore = createPackageManagerStore()
    const bookmarksStore = createBookmarksStore()

    expect(() => initPreferences()).not.toThrow()
    expect(pmStore.getSnapshot()).toBe("pnpm")
    expect(() => pmStore.set("npm")).not.toThrow()
    expect(pmStore.getSnapshot()).toBe("npm")
    expect(bookmarksStore.getSnapshot()).toEqual([])
    expect(() => bookmarksStore.toggle("navbar")).not.toThrow()
    expect(bookmarksStore.getSnapshot()).toEqual(["navbar"])
  })
})

describe("astra:F27 — strict REGISTRY_DEP_PREFIX validation", () => {
  it("rejects malformed http(s) URLs, query strings, fragments, whitespace, and invalid @ namespaces", () => {
    const invalidUrlPrefixes = [
      "https://bad host/r",
      "https://",
      "https://example.com/r bad",
      "https://example.com/r?build=one",
      "https://example.com/r?",
      "https://example.com/r#frag",
      "https://example.com/r#",
    ]
    for (const prefix of invalidUrlPrefixes) {
      expect(
        () =>
          resolveSiteConfigFromEnv({
            REGISTRY_CLI_ADDRESSING: "url",
            REGISTRY_DEP_PREFIX: prefix,
          }),
        `expected URL prefix "${prefix}" to throw`,
      ).toThrow()
    }

    const invalidNamespacePrefixes = [
      "@",
      "@-bad",
      "@team/sub",
      "@team name",
      "@team?x=1",
      "@team#frag",
    ]
    for (const prefix of invalidNamespacePrefixes) {
      expect(
        () =>
          resolveSiteConfigFromEnv({
            REGISTRY_CLI_ADDRESSING: "namespace",
            REGISTRY_DEP_PREFIX: prefix,
          }),
        `expected namespace prefix "${prefix}" to throw`,
      ).toThrow()
    }

    expect(
      resolveSiteConfigFromEnv({
        REGISTRY_CLI_ADDRESSING: "url",
        REGISTRY_DEP_PREFIX: "https://cdn.example.com/r/",
      }).registryDepPrefix,
    ).toBe("https://cdn.example.com/r")

    expect(
      resolveSiteConfigFromEnv({
        REGISTRY_CLI_ADDRESSING: "namespace",
        REGISTRY_DEP_PREFIX: "@team-2",
      }).registryDepPrefix,
    ).toBe("@team-2")
  })
})

describe("astra:F14 — history navigation ?theme= query sync", () => {
  it("resolves restored ?theme= query on non-preview routes, honors replaceState updates on the active entry, and skips /preview/*", () => {
    // History Back restoring /?theme=dark after selecting light on /components
    expect(
      resolveThemeQueryPreference("/", "?theme=dark", {
        pathname: "/",
        search: "?theme=dark",
      }),
    ).toBe("dark")

    // Active entry updated in place by ThemeToggle via history.replaceState
    expect(
      resolveThemeQueryPreference("/", "?theme=dark", {
        pathname: "/",
        search: "?theme=light",
      }),
    ).toBe("light")

    // Routes without ?theme= do not overwrite current next-themes state
    expect(
      resolveThemeQueryPreference("/components", "", {
        pathname: "/components",
        search: "",
      }),
    ).toBeNull()

    // Preview routes own their own isolated theme
    expect(
      resolveThemeQueryPreference(
        "/preview/adaptive-dialog-demo",
        "?theme=dark",
        {
          pathname: "/preview/adaptive-dialog-demo",
          search: "?theme=dark",
        },
      ),
    ).toBeNull()

    expect(resolveThemeQueryPreference("/", "?theme=midnight")).toBeNull()
  })
})

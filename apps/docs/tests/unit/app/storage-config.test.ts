import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getBookmarksSnapshot,
  initBookmarksSync,
  resetBookmarksStoreForTest,
  subscribeBookmarks,
  toggleBookmark,
} from "../../../src/lib/bookmarks"
import { formatRegistryAddCommand } from "../../../src/lib/cli-command"
import {
  readStoredPackageManager,
  setPackageManagerPreference,
  subscribePackageManager,
  usePackageManager,
} from "../../../src/lib/package-manager-store"
import { resolveSiteConfig } from "../../../src/lib/site-config"
import { resolveSiteConfigFromEnv } from "../../../src/lib/site-config-core.mjs"
import {
  BOOKMARKS_STORAGE_KEY,
  PM_STORAGE_KEY,
  initPreferences,
  resolveThemeQueryPreference,
} from "../../../src/lib/preferences"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(currentDir, "../../..")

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

afterEach(() => {
  resetBookmarksStoreForTest()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("astra:F1 — bookmarks cross-tab sync across detach/reattach and toggle", () => {
  it("re-reads localStorage when initBookmarksSync reattaches from 0 -> 1 and preserves cross-tab writes on toggle", () => {
    const { storage, map } = createMapStorage({
      [BOOKMARKS_STORAGE_KEY]: JSON.stringify(["adaptive-dialog"]),
    })
    installFakeWindow({ storage })

    const listener = vi.fn()
    const unsub = subscribeBookmarks(listener)

    const detach1 = initBookmarksSync()
    expect(getBookmarksSnapshot()).toEqual(["adaptive-dialog"])

    // Simulate navigating away to /docs -> syncRefCount drops to 0, storage listener detaches
    detach1()

    // Another tab updates localStorage while this tab was detached
    map.set(
      BOOKMARKS_STORAGE_KEY,
      JSON.stringify(["adaptive-dialog", "navbar", "action-bar"]),
    )

    // Returning to /components reattaches sync from 0 -> 1
    const detach2 = initBookmarksSync()
    expect(getBookmarksSnapshot()).toEqual([
      "adaptive-dialog",
      "navbar",
      "action-bar",
    ])
    expect(listener).toHaveBeenCalled()

    // Even if another tab writes before toggleBookmark runs, toggleBookmark merges against latest persisted list
    map.set(
      BOOKMARKS_STORAGE_KEY,
      JSON.stringify(["adaptive-dialog", "navbar", "action-bar", "sheet"]),
    )
    expect(toggleBookmark("adaptive-sheet")).toBe(true)
    expect(getBookmarksSnapshot()).toEqual([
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

    detach2()
    unsub()
  })

  it("falls back to in-memory bookmarks when storage is null or unreadable", () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error("read denied")
      },
      setItem: () => {
        throw new Error("write denied")
      },
    }
    expect(toggleBookmark("navbar", throwingStorage)).toBe(true)
    expect(getBookmarksSnapshot()).toEqual(["navbar"])
    expect(toggleBookmark("adaptive-dialog", throwingStorage)).toBe(true)
    expect(getBookmarksSnapshot()).toEqual(["navbar", "adaptive-dialog"])
    expect(toggleBookmark("navbar", throwingStorage)).toBe(false)
    expect(getBookmarksSnapshot()).toEqual(["adaptive-dialog"])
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

  it("falls back on denied reads and notifies the current tab even if a write fails", () => {
    const storage = {
      getItem() {
        throw new Error("blocked read")
      },
      setItem() {
        throw new Error("blocked write")
      },
    }
    const listener = vi.fn()
    const unsubscribe = subscribePackageManager(listener)
    try {
      setPackageManagerPreference("bun", storage)
      expect(listener).toHaveBeenCalledTimes(1)
      expect(readStoredPackageManager(storage)).toBe("pnpm")
    } finally {
      unsubscribe()
    }
  })

  it("observes only package manager changes and clear events until unsubscribe", () => {
    const { listeners } = installFakeWindow({})
    const listener = vi.fn()
    const unsubscribe = subscribePackageManager(listener)
    const emit = (key: string | null) => {
      for (const handle of listeners.get("storage") ?? []) handle({ key })
    }
    try {
      emit(BOOKMARKS_STORAGE_KEY)
      expect(listener).not.toHaveBeenCalled()
      emit(PM_STORAGE_KEY)
      emit(null)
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

    expect(() => initPreferences()).not.toThrow()
    expect(readStoredPackageManager()).toBe("pnpm")
    expect(() => setPackageManagerPreference("npm")).not.toThrow()
    expect(getBookmarksSnapshot()).toEqual([])
    expect(() => toggleBookmark("navbar")).not.toThrow()
  })
})

describe("astra:F7 — vite define parity for REGISTRY_DEP_PREFIX", () => {
  it("defines import.meta.env.REGISTRY_DEP_PREFIX in apps/docs/vite.config.ts and formats custom namespace commands", () => {
    const viteConfigSource = fs.readFileSync(
      path.join(docsRoot, "vite.config.ts"),
      "utf8",
    )
    expect(viteConfigSource).toContain('"import.meta.env.REGISTRY_DEP_PREFIX"')

    const cfg = resolveSiteConfig({
      SITE_ENV: "production",
      SITE_URL: "https://shadcn-extended.dev",
      REGISTRY_CLI_ADDRESSING: "namespace",
      REGISTRY_DEP_PREFIX: "@team",
    })
    expect(cfg.registryDepPrefix).toBe("@team")
    expect(formatRegistryAddCommand("adaptive-dialog", "pnpm", {}, cfg)).toBe(
      "pnpm dlx shadcn@latest add @team/adaptive-dialog",
    )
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

    // Valid prefixes still succeed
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

    // Invalid theme values are ignored
    expect(resolveThemeQueryPreference("/", "?theme=midnight")).toBeNull()
  })
})

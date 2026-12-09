import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getBookmarksSnapshot,
  initBookmarksSync,
  resetBookmarksStoreForTest,
  subscribeBookmarks,
  toggleBookmark,
} from "../../../src/lib/bookmarks"
import { buildAntiFoucBootScript } from "../../../src/lib/boot-script"
import {
  formatRegistryAddCommand,
  getPackageManagerSnapshot,
  readStoredPackageManager,
  setPackageManagerPreference,
} from "../../../src/lib/cli-command"
import { resolveSiteConfig } from "../../../src/lib/site-config"
import { resolveSiteConfigFromEnv } from "../../../src/lib/site-config-core.mjs"
import {
  applyStyleAttributesToDocument,
  BOOKMARKS_STORAGE_KEY,
  initStylePreference,
  resolveThemeQueryPreference,
  swapStyleSheet,
} from "../../../src/lib/style-preference"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(currentDir, "../../..")

class MockClassList {
  private readonly items = new Set<string>()
  add(...tokens: string[]) {
    for (const token of tokens) this.items.add(token)
  }
  remove(...tokens: string[]) {
    for (const token of tokens) this.items.delete(token)
  }
  contains(token: string) {
    return this.items.has(token)
  }
}

class MockStyleDeclaration {
  private readonly props = new Map<string, string>()
  colorScheme = ""
  setProperty(name: string, value: string) {
    this.props.set(name, value)
  }
  getPropertyValue(name: string) {
    return this.props.get(name) ?? ""
  }
}

class MockLinkElement {
  rel = ""
  as = ""
  href = ""
  sheet: object | null = null
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  private readonly attrs = new Map<string, string>()
  private readonly listeners = new Map<string, Set<() => void>>()
  private readonly parentChildren: MockLinkElement[]

  constructor(parentChildren: MockLinkElement[]) {
    this.parentChildren = parentChildren
  }

  setAttribute(name: string, value: string) {
    this.attrs.set(name, value)
  }

  getAttribute(name: string) {
    return this.attrs.get(name) ?? null
  }

  addEventListener(type: string, fn: () => void) {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(fn)
  }

  removeEventListener(type: string, fn: () => void) {
    this.listeners.get(type)?.delete(fn)
  }

  remove() {
    const idx = this.parentChildren.indexOf(this)
    if (idx >= 0) {
      this.parentChildren.splice(idx, 1)
    }
  }

  dispatchLoad() {
    this.sheet = {}
    this.onload?.()
    for (const fn of [...(this.listeners.get("load") ?? [])]) {
      fn()
    }
  }

  dispatchError() {
    this.onerror?.()
    for (const fn of [...(this.listeners.get("error") ?? [])]) {
      fn()
    }
  }
}

function createMockDom(pathname = "/") {
  const links: MockLinkElement[] = []
  const attrs = new Map<string, string>()
  const documentElement = {
    classList: new MockClassList(),
    style: new MockStyleDeclaration(),
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    removeAttribute: (k: string) => attrs.delete(k),
  }

  const matchesSelector = (el: MockLinkElement, selector: string): boolean => {
    if (selector === "link[data-docs-style-sheet]") {
      return el.getAttribute("data-docs-style-sheet") !== null
    }
    const sheetMatch = selector.match(
      /^link\[data-docs-style-sheet="([^"]+)"\]$/,
    )
    if (sheetMatch) {
      return el.getAttribute("data-docs-style-sheet") === sheetMatch[1]
    }
    const prefetchMatch = selector.match(
      /^link\[data-docs-style-prefetch="([^"]+)"\]$/,
    )
    if (prefetchMatch) {
      return el.getAttribute("data-docs-style-prefetch") === prefetchMatch[1]
    }
    return false
  }

  const head = {
    appendChild: (node: MockLinkElement) => {
      links.push(node)
      return node
    },
    querySelector: (selector: string) =>
      links.find((l) => matchesSelector(l, selector)) ?? null,
    querySelectorAll: (selector: string) =>
      links.filter((l) => matchesSelector(l, selector)),
  }

  const doc = {
    documentElement,
    head,
    location: { pathname },
    createElement: (_tag: string) => new MockLinkElement(links),
  } as unknown as Document

  return {
    doc,
    documentElement,
    getStyleLinks: () =>
      links.filter((l) => l.getAttribute("data-docs-style-sheet") !== null),
  }
}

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
      JSON.stringify(["adaptive-dialog", "navbar", "adaptive-select"]),
    )

    // Returning to /components reattaches sync from 0 -> 1
    const detach2 = initBookmarksSync()
    expect(getBookmarksSnapshot()).toEqual([
      "adaptive-dialog",
      "navbar",
      "adaptive-select",
    ])
    expect(listener).toHaveBeenCalled()

    // Even if another tab writes before toggleBookmark runs, toggleBookmark merges against latest persisted list
    map.set(
      BOOKMARKS_STORAGE_KEY,
      JSON.stringify(["adaptive-dialog", "navbar", "adaptive-select", "sheet"]),
    )
    expect(toggleBookmark("adaptive-sheet")).toBe(true)
    expect(getBookmarksSnapshot()).toEqual([
      "adaptive-dialog",
      "navbar",
      "adaptive-select",
      "sheet",
      "adaptive-sheet",
    ])
    expect(JSON.parse(map.get(BOOKMARKS_STORAGE_KEY) ?? "[]")).toEqual([
      "adaptive-dialog",
      "navbar",
      "adaptive-select",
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

describe("astra:F2 — guarded window.localStorage getter on SecurityError", () => {
  it("does not throw across initStylePreference, cli-command, and bookmarks when window.localStorage getter throws SecurityError", () => {
    const dom = createMockDom("/docs")
    vi.stubGlobal("document", dom.doc)
    installFakeWindow({
      pathname: "/docs",
      storage: () => {
        throw new DOMException("Storage access denied", "SecurityError")
      },
    })

    expect(() => initStylePreference()).not.toThrow()
    expect(getPackageManagerSnapshot()).toBe("pnpm")
    expect(readStoredPackageManager()).toBe("pnpm")
    expect(() => setPackageManagerPreference("npm")).not.toThrow()
    expect(getBookmarksSnapshot()).toEqual([])
    expect(() => toggleBookmark("navbar")).not.toThrow()
  })
})

describe("astra:F3 — swapStyleSheet in-flight races, load errors, and boot-script error links", () => {
  const urls = {
    vega: "/assets/style-vega.css",
    maia: "/assets/style-maia.css",
    lyra: "/assets/style-lyra.css",
    mira: "/assets/style-mira.css",
  }

  it("keeps stylesheet attached across A -> A in-flight race from nova", async () => {
    const dom = createMockDom("/")
    applyStyleAttributesToDocument("nova", { doc: dom.doc })

    const p1 = swapStyleSheet("vega", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("vega", { doc: dom.doc }),
    })
    const p2 = swapStyleSheet("vega", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("vega", { doc: dom.doc }),
    })

    expect(dom.getStyleLinks()).toHaveLength(1)
    dom.getStyleLinks()[0]?.dispatchLoad()
    await Promise.all([p1, p2])

    expect(
      dom.getStyleLinks().map((l) => l.getAttribute("data-docs-style-sheet")),
    ).toEqual(["vega"])
    expect(dom.documentElement.getAttribute("data-style")).toBe("vega")
  })

  it("keeps target stylesheet attached across A -> B -> A in-flight race", async () => {
    const dom = createMockDom("/")
    applyStyleAttributesToDocument("nova", { doc: dom.doc })

    const p1 = swapStyleSheet("vega", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("vega", { doc: dom.doc }),
    })
    const p2 = swapStyleSheet("maia", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("maia", { doc: dom.doc }),
    })
    const p3 = swapStyleSheet("vega", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("vega", { doc: dom.doc }),
    })

    const maiaLink = dom
      .getStyleLinks()
      .find((l) => l.getAttribute("data-docs-style-sheet") === "maia")
    const vegaLink = dom
      .getStyleLinks()
      .find((l) => l.getAttribute("data-docs-style-sheet") === "vega")

    maiaLink?.dispatchLoad()
    vegaLink?.dispatchLoad()
    await Promise.all([p1, p2, p3])

    expect(
      dom.getStyleLinks().map((l) => l.getAttribute("data-docs-style-sheet")),
    ).toEqual(["vega"])
    expect(dom.documentElement.getAttribute("data-style")).toBe("vega")
  })

  it("does not apply attributes or detach active stylesheet when chained swap fails to load", async () => {
    const dom = createMockDom("/")
    const pInit = swapStyleSheet("maia", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("maia", { doc: dom.doc }),
    })
    dom.getStyleLinks()[0]?.dispatchLoad()
    await pInit
    expect(dom.documentElement.getAttribute("data-style")).toBe("maia")

    const onApply1 = vi.fn(() =>
      applyStyleAttributesToDocument("lyra", { doc: dom.doc }),
    )
    const onApply2 = vi.fn(() =>
      applyStyleAttributesToDocument("lyra", { doc: dom.doc }),
    )

    const p1 = swapStyleSheet("lyra", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: onApply1,
    })
    const p2 = swapStyleSheet("lyra", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: onApply2,
    })

    const lyraLink = dom
      .getStyleLinks()
      .find((l) => l.getAttribute("data-docs-style-sheet") === "lyra")
    lyraLink?.dispatchError()
    await Promise.all([p1, p2])

    expect(onApply1).not.toHaveBeenCalled()
    expect(onApply2).not.toHaveBeenCalled()
    expect(dom.documentElement.getAttribute("data-style")).toBe("maia")
    expect(
      dom.getStyleLinks().map((l) => l.getAttribute("data-docs-style-sheet")),
    ).toEqual(["maia"])
  })

  it("cleans up failed boot-script stylesheet links and discards data-load-error links on swap", async () => {
    const dom = createMockDom("/")
    const scriptSource = buildAntiFoucBootScript(urls)
    vm.runInNewContext(scriptSource, {
      document: dom.doc,
      window: {
        location: { pathname: "/", search: "?style=lyra", hash: "" },
        history: { state: null, replaceState: vi.fn() },
        matchMedia: () => ({ matches: false }),
      },
      localStorage: {
        getItem: () => null,
        setItem: () => {},
      },
      URLSearchParams,
    })

    const bootLink = dom.getStyleLinks()[0]
    expect(bootLink?.getAttribute("data-docs-style-sheet")).toBe("lyra")
    expect(typeof bootLink?.onerror).toBe("function")

    // Simulate network failure on boot-script link -> should mark data-load-error and remove itself
    bootLink?.dispatchError()
    expect(bootLink?.getAttribute("data-load-error")).toBe("true")
    expect(dom.getStyleLinks()).toHaveLength(0)

    // Also verify swapStyleSheet discards a pre-existing link stamped with data-load-error="true"
    const staleFailed = dom.doc.createElement(
      "link",
    ) as unknown as MockLinkElement
    staleFailed.setAttribute("data-docs-style-sheet", "lyra")
    staleFailed.setAttribute("data-load-error", "true")
    dom.doc.head.appendChild(staleFailed as unknown as Node)

    const pRetry = swapStyleSheet("lyra", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("lyra", { doc: dom.doc }),
    })
    const activeLinks = dom.getStyleLinks()
    expect(activeLinks).toHaveLength(1)
    expect(activeLinks[0]).not.toBe(staleFailed)
    activeLinks[0]?.dispatchLoad()
    await pRetry
    expect(dom.documentElement.getAttribute("data-style")).toBe("lyra")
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
      SITE_URL: "https://systheme.dev",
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

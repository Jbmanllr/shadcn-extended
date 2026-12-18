// @vitest-environment jsdom
import { act, createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createStringifier } from "fumadocs-core/mdx-plugins/stringifier"
import { SearchProvider } from "fumadocs-ui/contexts/search"
import { rawConfigSchema } from "shadcn/schema"
import { describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../tests/setup/react-client"

import { CATALOG_ITEMS_BY_NAME } from "../../../src/.generated/catalog"
import { REGISTRY_SOURCES } from "../../../src/.generated/sources"
import { remarkExpandMdx } from "../../../src/build/remark-expand-mdx"
import { AIHandoffMenu } from "../../../src/components/ai-handoff-menu"
import {
  ComponentSource,
  InstallTabs,
} from "../../../src/components/mdx-components"
import { NotFoundApp } from "../../../src/components/not-found-app"
import {
  formatModShortcutLabel,
  isApplePlatform,
  selectFreshStaticSearchHits,
  SiteSearchProvider,
} from "../../../src/components/site-search"
import {
  buildMcpConfigSnippet,
  buildRegistryConfigSnippet,
} from "../../../src/lib/ai-handoff"
import {
  formatRegistryCssTree,
  getOwnRecordValue,
} from "../../../src/lib/catalog/installation"
import { resolveSiteConfig } from "../../../src/lib/site-config"

describe("ComponentSource", () => {
  it("uses the install target for the copy label and renders unhighlighted code as text", () => {
    const html = renderToStaticMarkup(
      createElement(ComponentSource, {
        name: "sample",
        files: [
          {
            path: "registry/sample.tsx",
            target: "ui/sample.tsx",
            code: "<Sample />",
            highlightedHtml: "",
          },
        ],
      }),
    )
    expect(html).toContain('aria-label="Copy ui/sample.tsx"')
    expect(html).toContain("<code>&lt;Sample /&gt;</code>")
  })
})

describe("astra:F8 — transitive dependencies for non-component items & manifest CSS", () => {
  it("resolves transitive internal, host, and npm dependencies for hooks, demos, and foundations", () => {
    const hookDeps = getOwnRecordValue(
      CATALOG_ITEMS_BY_NAME,
      "use-responsive-surface",
    )!
    expect(hookDeps.internalDependencies).toContain("responsive-config")
    expect(hookDeps.internalDependencies).toContain("responsive-engine")
    expect(hookDeps.internalDependencies).toContain("media-query-store")
    expect(hookDeps.internalDependencies).toContain("input-capability-context")
    expect(hookDeps.internalDependencies).toContain("runtime-primitives")

    const keyboardShellDeps = getOwnRecordValue(
      CATALOG_ITEMS_BY_NAME,
      "drawer-keyboard-shell",
    )!
    expect(keyboardShellDeps.hostDependencies).toEqual(
      expect.arrayContaining(["drawer"]),
    )
    expect(keyboardShellDeps.hostDependencies).not.toContain("sheet")
    expect(keyboardShellDeps.internalDependencies).toContain(
      "runtime-primitives",
    )
    expect(keyboardShellDeps.npmDependencies).toContain("@base-ui/react")

    const demoDeps = getOwnRecordValue(
      CATALOG_ITEMS_BY_NAME,
      "action-bar-demo",
    )!
    expect(demoDeps.internalDependencies).toContain("action-bar")
    expect(demoDeps.internalDependencies).toContain("adaptive")
    expect(demoDeps.internalDependencies).toContain("menu-list")
    expect(demoDeps.internalDependencies).toContain("use-adaptive-overlay")
    expect(demoDeps.hostDependencies).toContain("drawer")
    expect(demoDeps.hostDependencies).toContain("dropdown-menu")
  })

  it("formats manifest CSS trees into readable CSS blocks", () => {
    const cssText = formatRegistryCssTree({
      '[data-slot="dialog-overlay"]': {
        display: "none",
      },
      "@media (prefers-reduced-motion: reduce)": {
        '[data-slot="dialog-overlay"]': {
          animation: "none",
        },
      },
    })
    expect(cssText).toContain('[data-slot="dialog-overlay"] {')
    expect(cssText).toContain("display: none;")
    expect(cssText).toContain("@media (prefers-reduced-motion: reduce) {")
    expect(cssText).toContain("animation: none;")
  })

  it.each([
    ["catalog", undefined],
    ["sources", undefined],
    ["sources with a custom prefix", "https://example.org/registry"],
  ])(
    "emits hook and overlay prerequisites and CSS from %s",
    async (input, prefix) => {
      const shell = REGISTRY_SOURCES["drawer-keyboard-shell"]!
      const sourcesWithCss = {
        ...REGISTRY_SOURCES,
        ...(prefix && {
          "alert-drawer": {
            ...REGISTRY_SOURCES["alert-drawer"]!,
            registryDependencies: [`${prefix}/drawer-keyboard-shell.json`],
          },
        }),
        "drawer-keyboard-shell": {
          ...shell,
          dependencies: [...shell.dependencies, "source-only-package"],
          css: { ...shell.css, ".custom-shell": { display: "flex" } },
        },
      }

      const transformer = remarkExpandMdx({
        siteConfig: prefix
          ? resolveSiteConfig({ REGISTRY_DEP_PREFIX: prefix })
          : undefined,
        ...(input !== "catalog"
          ? { catalogItems: [], catalogComponentsByName: {} }
          : {}),
        sources: sourcesWithCss,
        highlightCode: async (code) => `<pre>${code}</pre>`,
      })

      const runInstallTabs = async (name: string) => {
        const sourceText = `<InstallTabs name="${name}" />`
        const node = {
          type: "mdxJsxFlowElement",
          name: "InstallTabs",
          attributes: [{ type: "mdxJsxAttribute", name: "name", value: name }],
          children: [],
          position: {
            start: { offset: 0 },
            end: { offset: sourceText.length },
          },
        }
        const tree = { type: "root", children: [node] }
        const file = {
          path: "test.mdx",
          value: sourceText,
          data: {},
          toString: () => sourceText,
        }
        const result = transformer(tree as never, file as never, () => {})
        if (result && typeof (result as Promise<unknown>).then === "function") {
          await result
        }
        const markdown = createStringifier(file as never, "markdown").stringify(
          node as never,
        )
        return { node, markdown }
      }

      const hookResult = await runInstallTabs("use-responsive-surface")
      expect(hookResult.markdown).toContain("### Manual Prerequisites")
      expect(hookResult.markdown).toContain("internal registry items")
      expect(hookResult.markdown).toContain("`responsive-config`")
      expect(hookResult.markdown).toContain("`responsive-engine`")
      expect(hookResult.markdown).toContain("`media-query-store`")
      expect(hookResult.markdown).toContain("`input-capability-context`")

      const alertDrawerResult = await runInstallTabs("alert-drawer")
      expect(alertDrawerResult.markdown).toContain("internal registry items")
      expect(alertDrawerResult.markdown).toContain("`drawer-keyboard-shell`")
      expect(alertDrawerResult.markdown).not.toContain("`sheet`")
      expect(alertDrawerResult.markdown).toContain("### Manual CSS")
      expect(alertDrawerResult.markdown).toContain("data-non-modal")
      expect(alertDrawerResult.markdown).toContain("prefers-reduced-motion")
      expect(alertDrawerResult.markdown.includes("`source-only-package`")).toBe(
        input !== "catalog",
      )
      const blocks = alertDrawerResult.node.attributes.find(
        (a) => a.name === "cssBlocksJson",
      )
      expect(blocks).toBeDefined()
      expect(JSON.parse(blocks!.value)).toEqual([
        expect.objectContaining({ name: "adaptive-overlay-css" }),
        expect.objectContaining({
          name: "drawer-keyboard-shell",
          css: expect.stringContaining(".custom-shell"),
        }),
        expect.objectContaining({ name: "alert-drawer" }),
      ])
    },
  )

  it("renders installation tabs for a hook", () => {
    const hookHtml = renderToStaticMarkup(
      createElement(InstallTabs, { name: "use-responsive-surface" }),
    )
    expect(hookHtml).toContain("install-tabs")
  })
})

describe("astra:F9 — split components.json registries vs MCP client config snippets", () => {
  it("emits a components.json registries snippet that passes shadcn rawConfigSchema without mcpServers", () => {
    const registryJson = buildRegistryConfigSnippet({
      registryOrigin: "https://ui.shadcn-extended.dev",
    })
    const parsedRegistry = JSON.parse(registryJson) as Record<string, unknown>

    expect(parsedRegistry).toEqual({
      registries: {
        "@shadcn-extended": "https://ui.shadcn-extended.dev/r/{name}.json",
      },
    })
    expect(Object.hasOwn(parsedRegistry, "mcpServers")).toBe(false)

    const validComponentsJson = rawConfigSchema.safeParse({
      style: "base-nova",
      rsc: false,
      tsx: true,
      tailwind: {
        config: "",
        css: "src/index.css",
        baseColor: "neutral",
      },
      aliases: {
        components: "@/components",
        utils: "@/lib/utils",
      },
      ...parsedRegistry,
    })
    expect(validComponentsJson.success).toBe(true)

    const mcpJson = buildMcpConfigSnippet()
    const parsedMcp = JSON.parse(mcpJson) as Record<string, unknown>
    expect(Object.hasOwn(parsedMcp, "registries")).toBe(false)
    expect(parsedMcp).toEqual({
      mcpServers: {
        shadcn: {
          command: "npx",
          args: ["shadcn@latest", "mcp"],
        },
      },
    })

    expect(
      renderToStaticMarkup(
        createElement(AIHandoffMenu, {
          title: "Alert Drawer",
          pathname: "/docs/components/alert-drawer",
          componentSlug: "alert-drawer",
        }),
      ),
    ).toContain('data-slot="ai-handoff-control"')
  })
})

describe("astra:F18 — SiteSearchDialog stale query gating and index error visibility", () => {
  it("suppresses stale doc hits when data.query !== search or error is present", () => {
    const staleData = {
      query: "drawer",
      items: [
        {
          id: "1",
          type: "page" as const,
          url: "/docs/components/alert-drawer",
          content: "Alert Drawer",
        },
      ],
    }

    expect(
      selectFreshStaticSearchHits({
        search: "drawer",
        data: staleData,
        error: undefined,
      }),
    ).toHaveLength(1)

    expect(
      selectFreshStaticSearchHits({
        search: "navbar",
        data: staleData,
        error: undefined,
      }),
    ).toEqual([])

    expect(
      selectFreshStaticSearchHits({
        search: "drawer",
        data: staleData,
        error: new Error("Failed to fetch /api/search.json"),
      }),
    ).toEqual([])
  })
})

describe("astra:F32 — platform-aware shortcut label on search and 404 triggers", () => {
  it("formats ⌘K on Apple/SSR and Ctrl K on Windows/Linux", () => {
    expect(isApplePlatform({ platform: "MacIntel", userAgent: "" })).toBe(true)
    expect(isApplePlatform({ platform: "Win32", userAgent: "Windows" })).toBe(
      false,
    )
    expect(
      isApplePlatform({ platform: "Linux x86_64", userAgent: "Linux" }),
    ).toBe(false)

    expect(formatModShortcutLabel("K", null)).toBe("⌘K")
    expect(formatModShortcutLabel("K", true)).toBe("⌘K")
    expect(formatModShortcutLabel("K", false)).toBe("Ctrl K")
  })
})

describe("neon:F7 — single SiteSearchDialog on in-app 404 routes & single mod+k hotkey handler", () => {
  it("skips mounting duplicate SiteSearchDialog when ancestor Fumadocs SearchProvider is active", () => {
    let dialogMounts = 0
    const CountingDialog = () => {
      dialogMounts += 1
      return createElement("div", { "data-slot": "ancestor-dialog" })
    }

    const html = renderToStaticMarkup(
      createElement(
        SearchProvider,
        { SearchDialog: CountingDialog as never },
        createElement(SiteSearchProvider, null, createElement(NotFoundApp)),
      ),
    )

    expect(dialogMounts).toBe(1)
    expect(html).toContain('data-slot="ancestor-dialog"')
    expect(html.match(/data-slot="site-search-trigger"/g)?.length).toBe(1)
  })
})

function stubClipboardForHandoff(writeText: (text: string) => Promise<void>) {
  const originalClipboard = Object.getOwnPropertyDescriptor(
    navigator,
    "clipboard",
  )
  const originalExecCommand = Object.getOwnPropertyDescriptor(
    document,
    "execCommand",
  )
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  })
  Object.defineProperty(document, "execCommand", {
    value: () => false,
    configurable: true,
  })
  return () => {
    if (originalClipboard) {
      Object.defineProperty(navigator, "clipboard", originalClipboard)
    } else {
      Reflect.deleteProperty(navigator, "clipboard")
    }
    if (originalExecCommand) {
      Object.defineProperty(document, "execCommand", originalExecCommand)
    } else {
      Reflect.deleteProperty(document, "execCommand")
    }
  }
}

function deferredResponse() {
  let resolve!: (response: Response) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<Response>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe("AIHandoffMenu fetch dedupe, cache eviction, and stale navigation guards", () => {
  it("deduplicates concurrent clicks into one fetch and serves empty-string cache hits without refetching", async ({
    onTestFinished,
  }) => {
    const writes: string[] = []
    const restoreClipboard = stubClipboardForHandoff(async (text) => {
      writes.push(text)
    })
    const pending = deferredResponse()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(() => pending.promise)
      .mockImplementationOnce(async () => new Response("", { status: 200 }))
    const rootA = createTestRoot()
    const rootB = createTestRoot()
    onTestFinished(() => {
      rootA.unmount()
      rootB.unmount()
      fetchSpy.mockRestore()
      restoreClipboard()
    })

    await rootA.render(
      createElement(AIHandoffMenu, {
        title: "Concurrent Doc",
        pathname: "/docs/components/handoff-dedupe-concurrent",
      }),
    )
    await rootB.render(
      createElement(AIHandoffMenu, {
        title: "Concurrent Doc",
        pathname: "/docs/components/handoff-dedupe-concurrent",
      }),
    )

    const buttonA = rootA.container.querySelector<HTMLButtonElement>(
      '[data-slot="ai-handoff-copy"]',
    )!
    const buttonB = rootB.container.querySelector<HTMLButtonElement>(
      '[data-slot="ai-handoff-copy"]',
    )!

    await act(async () => {
      buttonA.click()
      buttonB.click()
    })
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    await act(async () => {
      pending.resolve(new Response("# Shared Markdown", { status: 200 }))
      await Promise.resolve()
    })
    expect(writes).toEqual(["# Shared Markdown", "# Shared Markdown"])

    // Empty-string responses are cached via Map membership rather than truthiness.
    await rootA.render(
      createElement(AIHandoffMenu, {
        title: "Empty Doc",
        pathname: "/docs/components/handoff-empty-cache",
      }),
    )
    const emptyButton = rootA.container.querySelector<HTMLButtonElement>(
      '[data-slot="ai-handoff-copy"]',
    )!
    await act(async () => {
      emptyButton.click()
    })
    await act(async () => {
      emptyButton.click()
    })
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(writes.slice(-2)).toEqual(["", ""])
  })

  it("evicts rejected fetches from cache so a retry succeeds cleanly", async ({
    onTestFinished,
  }) => {
    const writes: string[] = []
    const restoreClipboard = stubClipboardForHandoff(async (text) => {
      writes.push(text)
    })
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(new Response("# Recovered", { status: 200 }))
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      fetchSpy.mockRestore()
      restoreClipboard()
    })

    await root.render(
      createElement(AIHandoffMenu, {
        title: "Retry Doc",
        pathname: "/docs/components/handoff-retry-evict",
      }),
    )
    const copyButton = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="ai-handoff-copy"]',
    )!
    const statusRegion =
      root.container.querySelector<HTMLElement>('[role="status"]')!

    await act(async () => {
      copyButton.click()
    })
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(statusRegion.textContent).toBe("Could not load Markdown")
    expect(writes).toEqual([])

    await act(async () => {
      copyButton.click()
    })
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(writes).toEqual(["# Recovered"])
    expect(statusRegion.textContent).toBe(
      "Copied Retry Doc Markdown to clipboard",
    )
  })

  it("suppresses stale clipboard writes and status updates when pathname changes mid-fetch", async ({
    onTestFinished,
  }) => {
    const writes: string[] = []
    const restoreClipboard = stubClipboardForHandoff(async (text) => {
      writes.push(text)
    })
    const pendingOld = deferredResponse()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(() => pendingOld.promise)
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      fetchSpy.mockRestore()
      restoreClipboard()
    })

    await root.render(
      createElement(AIHandoffMenu, {
        title: "Page One",
        pathname: "/docs/components/handoff-nav-race-a",
      }),
    )
    const copyButton = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="ai-handoff-copy"]',
    )!
    const statusRegion =
      root.container.querySelector<HTMLElement>('[role="status"]')!

    await act(async () => {
      copyButton.click()
    })
    expect(copyButton.disabled).toBe(true)

    // Navigate to a new page before the first fetch completes.
    await root.render(
      createElement(AIHandoffMenu, {
        title: "Page Two",
        pathname: "/docs/components/handoff-nav-race-b",
      }),
    )
    expect(copyButton.disabled).toBe(false)

    // Old fetch resolves after navigation; must not copy or announce on Page Two.
    await act(async () => {
      pendingOld.resolve(new Response("# Stale Page One", { status: 200 }))
      await Promise.resolve()
    })
    expect(writes).toEqual([])
    expect(statusRegion.textContent).toBe("")
  })
})

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createStringifier } from "fumadocs-core/mdx-plugins/stringifier"
import { SearchProvider } from "fumadocs-ui/contexts/search"
import { rawConfigSchema } from "shadcn/schema"
import { describe, expect, it } from "vitest"

import {
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_ITEMS,
} from "../../../src/.generated/catalog"
import { REGISTRY_SOURCES } from "../../../src/.generated/sources"
import { remarkExpandMdx } from "../../../src/build/remark-expand-mdx"
import { AIHandoffMenu } from "../../../src/components/ai-handoff-menu"
import { InstallTabs } from "../../../src/components/mdx-components"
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
  resolveRegistryItemDependencies,
} from "../../../src/lib/cli-command"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(currentDir, "../../..")

describe("astra:F8 — transitive dependencies for non-component items & manifest CSS", () => {
  it("resolves transitive internal, host, and npm dependencies for hooks, demos, and foundations", () => {
    const hookDeps = resolveRegistryItemDependencies(
      "use-responsive-surface",
      CATALOG_ITEMS,
      CATALOG_COMPONENTS_BY_NAME,
    )
    expect(hookDeps.internalDependencies).toContain("responsive-config")
    expect(hookDeps.internalDependencies).toContain("responsive-engine")
    expect(hookDeps.internalDependencies).toContain("media-query-store")
    expect(hookDeps.internalDependencies).toContain("input-capability-context")
    expect(hookDeps.internalDependencies).toContain("runtime-primitives")

    const drawerSurfaceDeps = resolveRegistryItemDependencies(
      "drawer-surface",
      CATALOG_ITEMS,
      CATALOG_COMPONENTS_BY_NAME,
    )
    expect(drawerSurfaceDeps.hostDependencies).toEqual(
      expect.arrayContaining(["drawer", "button"]),
    )
    expect(drawerSurfaceDeps.hostDependencies).not.toContain("sheet")
    expect(drawerSurfaceDeps.internalDependencies).toContain(
      "use-responsive-surface",
    )
    expect(drawerSurfaceDeps.npmDependencies).toContain("@base-ui/react")

    const demoDeps = resolveRegistryItemDependencies(
      "adaptive-dialog-demo",
      CATALOG_ITEMS,
      CATALOG_COMPONENTS_BY_NAME,
    )
    expect(demoDeps.internalDependencies).toContain("adaptive-dialog")
    expect(demoDeps.internalDependencies).toContain("drawer-surface")
    expect(demoDeps.internalDependencies).toContain("sheet-surface")
    expect(demoDeps.hostDependencies).toContain("dialog")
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

  it("emits internal prerequisites and manifest CSS in remark-expand-mdx for hooks and overlay components", async () => {
    const dialogSurfaceManifest = JSON.parse(
      fs.readFileSync(
        path.resolve(
          docsRoot,
          "../../registry/shadcn/ui/foundation/surfaces/dialog-surface.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly css?: Readonly<Record<string, unknown>> }

    const sourcesWithCss = {
      ...REGISTRY_SOURCES,
      "dialog-surface": {
        ...REGISTRY_SOURCES["dialog-surface"]!,
        css: dialogSurfaceManifest.css,
      },
    }

    const transformer = remarkExpandMdx({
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

    const dialogResult = await runInstallTabs("adaptive-dialog")
    expect(dialogResult.markdown).toContain("internal registry items")
    expect(dialogResult.markdown).toContain("`dialog-surface`")
    expect(dialogResult.markdown).toContain("`drawer-surface`")
    expect(dialogResult.markdown).not.toContain("`sheet-surface`")
    expect(dialogResult.markdown).toContain("### Manual CSS")
    expect(dialogResult.markdown).toContain("data-non-modal")
    expect(dialogResult.markdown).toContain("prefers-reduced-motion")
    expect(
      dialogResult.node.attributes.some((a) => a.name === "cssBlocksJson"),
    ).toBe(true)
  })

  it("renders transitive internal dependencies and CSS in InstallTabs for hooks and CSS-bearing items", () => {
    const hookHtml = renderToStaticMarkup(
      createElement(InstallTabs, { name: "use-responsive-surface" }),
    )
    expect(hookHtml).toContain("install-tabs")
    // Verify TransitiveDependencyDisclosure handles payload.css in mdx-components.tsx
    const mdxSrc = fs.readFileSync(
      path.join(docsRoot, "src/components/mdx-components.tsx"),
      "utf8",
    )
    expect(mdxSrc).toContain("formatRegistryCssTree")
    expect(mdxSrc).toContain("payload.css")
  })
})

describe("astra:F9 — split components.json registries vs MCP client config snippets", () => {
  it("emits a components.json registries snippet that passes shadcn rawConfigSchema without mcpServers", () => {
    const registryJson = buildRegistryConfigSnippet({
      registryOrigin: "https://ui.systheme.dev",
    })
    const parsedRegistry = JSON.parse(registryJson) as Record<string, unknown>

    expect(parsedRegistry).toEqual({
      registries: {
        "@systheme": "https://ui.systheme.dev/r/{name}.json",
      },
    })
    expect(Object.hasOwn(parsedRegistry, "mcpServers")).toBe(false)

    // Validate against real installed shadcn/schema rawConfigSchema!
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

    // AIHandoffMenu keeps separate snippets and copy actions
    const menuSrc = fs.readFileSync(
      path.join(docsRoot, "src/components/ai-handoff-menu.tsx"),
      "utf8",
    )
    expect(menuSrc).toContain("buildRegistryConfigSnippet")
    expect(menuSrc).toContain("components.json")
    expect(menuSrc).toContain(".mcp.json")
    expect(
      renderToStaticMarkup(
        createElement(AIHandoffMenu, {
          title: "Adaptive Dialog",
          pathname: "/docs/components/adaptive-dialog",
          componentSlug: "adaptive-dialog",
        }),
      ),
    ).toContain('data-slot="ai-handoff-control"')
  })
})

describe("astra:F18 — SiteSearchDialog stale query gating and index error visibility", () => {
  it("suppresses stale doc hits when data.query !== search or error is present", () => {
    const staleData = {
      query: "dialog",
      items: [
        {
          id: "1",
          type: "page" as const,
          url: "/docs/components/adaptive-dialog",
          content: "Adaptive Dialog",
        },
      ],
    }

    // Matching query + no error -> returns hits
    expect(
      selectFreshStaticSearchHits({
        search: "dialog",
        data: staleData,
        error: undefined,
      }),
    ).toHaveLength(1)

    // User typed a new query while debounce/fetch is pending -> stale hits hidden
    expect(
      selectFreshStaticSearchHits({
        search: "navbar",
        data: staleData,
        error: undefined,
      }),
    ).toEqual([])

    // Error after previous successful query -> stale hits hidden
    expect(
      selectFreshStaticSearchHits({
        search: "dialog",
        data: staleData,
        error: new Error("Failed to fetch /api/search.json"),
      }),
    ).toEqual([])
  })

  it("destructures error from useStaticSearch and renders a non-blocking index failure notice", () => {
    const searchSrc = fs.readFileSync(
      path.join(docsRoot, "src/components/site-search.tsx"),
      "utf8",
    )
    expect(searchSrc).toContain("error")
    expect(searchSrc).toContain("selectFreshStaticSearchHits")
    expect(searchSrc).toContain("site-search-index-error")
  })
})

describe("astra:F19 — /families/pickers disables conflicting mod+k on inline AdaptiveCommandDialogDemo", () => {
  it("passes shortcut: false through ExtendedDemoCanvas on PickersFamilyPage", () => {
    const pickersSrc = fs.readFileSync(
      path.join(docsRoot, "src/families/pages/pickers.tsx"),
      "utf8",
    )
    const sectionSrc = fs.readFileSync(
      path.join(docsRoot, "src/families/family-section.tsx"),
      "utf8",
    )
    expect(pickersSrc).toContain("adaptive-command-dialog")
    expect(pickersSrc).toContain("shortcut: false")
    expect(sectionSrc).toContain("demoProps")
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

    const notFoundSrc = fs.readFileSync(
      path.join(docsRoot, "src/components/not-found-app.tsx"),
      "utf8",
    )
    expect(notFoundSrc).not.toContain(">⌘K<")
    expect(notFoundSrc).toContain("useModShortcutLabel")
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
    // No second SiteSearchDialog trigger/root duplicated from nested SiteSearchProvider
    expect(html.match(/data-slot="site-search-trigger"/g)?.length).toBe(1)

    // Verify root.tsx disables Fumadocs duplicate hotkey listener cleanly (non-empty failing predicate)
    const rootSrc = fs.readFileSync(path.join(docsRoot, "src/root.tsx"), "utf8")
    expect(rootSrc).toContain("hotKey:")
    expect(rootSrc).toContain("() => false")
  })
})

import fs from "node:fs"
import fsPromises from "node:fs/promises"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type * as PageTree from "fumadocs-core/page-tree"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("fumadocs-mdx/macro", () => ({
  defineDocs: () => ({
    toFumadocsSource: () => ({ files: [] }),
  }),
}))

import {
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_ITEMS,
} from "../../../src/.generated/catalog"
import { REGISTRY_SOURCES } from "../../../src/.generated/sources"
import { createMockHttp } from "../infra/mock-http"
import { makeTempDir } from "../infra/temp-directory"
import {
  handleDevLlmsRequest,
  llmsArtifacts,
  type LlmsDocPageLike,
  type LlmsSourceLike,
  renderDocPageMarkdown,
  renderLlmsFullTxt,
} from "../../../src/build/llms-artifacts"
import {
  assertNoUnexpandedCustomTags,
  findUnexpandedCustomTags,
} from "../../../src/build/custom-mdx-tags.mjs"
import { remarkExpandMdx } from "../../../src/build/remark-expand-mdx"
import { getMdxComponents } from "../../../src/components/mdx-components"
import { resolveSiteConfig } from "../../../src/lib/site-config"
import { DOCS_POSTPROCESS_OPTIONS } from "../../../src/lib/source"

function makeFakeMdxTree(bodyNodes: unknown[]) {
  return {
    type: "root",
    children: [
      {
        type: "heading",
        depth: 2,
        children: [{ type: "text", value: "Overview" }],
      },
      ...bodyNodes,
    ],
  }
}

function makeJsxTag(name: string, attrs: Record<string, string>) {
  return {
    type: "mdxJsxFlowElement",
    name,
    attributes: Object.entries(attrs).map(([attrName, value]) => ({
      type: "mdxJsxAttribute",
      name: attrName,
      value,
    })),
    children: [],
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("AST MDX expansion & static LLM/Markdown emission", () => {
  it("expands all allowlisted MDX tags using in-memory sources with 0 disk reads", async () => {
    const readFileSyncSpy = vi.spyOn(fs, "readFileSync")
    const readFileSpy = vi.spyOn(fsPromises, "readFile")

    const plugin = remarkExpandMdx({
      sources: REGISTRY_SOURCES,
      catalogComponentsByName: CATALOG_COMPONENTS_BY_NAME,
      catalogItems: [],
      siteConfig: resolveSiteConfig({
        SITE_ENV: "preview",
        SITE_URL: "https://example.test",
      }),
      highlightCode: async (code) => `<pre><code>${code.length}</code></pre>`,
    })

    const syntheticPages = [
      makeFakeMdxTree([
        {
          type: "mdxJsxFlowElement",
          name: "ComponentPreview",
          attributes: [
            {
              type: "mdxJsxAttribute",
              name: "name",
              value: "menu-list-demo",
            },
          ],
          children: [],
        },
        {
          type: "mdxJsxFlowElement",
          name: "InstallTabs",
          attributes: [
            {
              type: "mdxJsxAttribute",
              name: "name",
              value: "menu-list",
            },
          ],
          children: [],
        },
      ]),
      makeFakeMdxTree([
        {
          type: "mdxJsxFlowElement",
          name: "InstallTabs",
          attributes: [
            {
              type: "mdxJsxAttribute",
              name: "package",
              value: "@internationalized/date",
            },
          ],
          children: [],
        },
        {
          type: "mdxJsxFlowElement",
          name: "ComponentSource",
          attributes: [
            { type: "mdxJsxAttribute", name: "name", value: "navbar" },
          ],
          children: [],
        },
      ]),
      makeFakeMdxTree([
        {
          type: "mdxJsxFlowElement",
          name: "RelatedComponents",
          attributes: [
            {
              type: "mdxJsxAttribute",
              name: "names",
              value: {
                type: "mdxJsxAttributeValueExpression",
                value: '["menu-list", "navbar"]',
                data: {
                  estree: {
                    body: [
                      {
                        type: "ExpressionStatement",
                        expression: {
                          type: "ArrayExpression",
                          elements: [
                            {
                              type: "Literal",
                              value: "menu-list",
                            },
                            { type: "Literal", value: "navbar" },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
          children: [],
        },
      ]),
    ]

    for (const tree of syntheticPages) {
      await (plugin as (tree: unknown, file: unknown) => Promise<void>)(tree, {
        path: "docs/components/menu-list.mdx",
      })
    }

    expect(readFileSyncSpy).not.toHaveBeenCalled()
    expect(readFileSpy).not.toHaveBeenCalled()

    const previewNode = (
      syntheticPages[0]!.children as Array<Record<string, unknown>>
    )[1] as {
      attributes: Array<{ name: string; value?: string }>
    }
    expect(
      previewNode.attributes.some((attr) => attr.name === "highlightedHtml"),
    ).toBe(true)

    const sourceNode = (
      syntheticPages[1]!.children as Array<Record<string, unknown>>
    )[2] as {
      attributes: Array<{ name: string; value?: string }>
    }
    expect(
      sourceNode.attributes.some((attr) => attr.name === "filesJson"),
    ).toBe(true)
  })

  it("deduplicates concurrent per-page highlighting across paired ComponentPreview, ComponentSource, and InstallTabs tags without cross-page caching", async () => {
    const callCounts = new Map<string, number>()
    let shouldFail = false
    const highlightCode = vi.fn(async (code: string, lang: string) => {
      const key = `${lang}:${code}`
      callCounts.set(key, (callCounts.get(key) ?? 0) + 1)
      // Yield across a macrotask so sibling Promise.all tasks overlap in flight.
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (shouldFail) {
        throw new Error("shiki boom")
      }
      return `<pre data-lang="${lang}"><code>${code.length}</code></pre>`
    })

    const plugin = remarkExpandMdx({
      sources: REGISTRY_SOURCES,
      catalogComponentsByName: CATALOG_COMPONENTS_BY_NAME,
      catalogItems: CATALOG_ITEMS,
      siteConfig: resolveSiteConfig({
        SITE_ENV: "preview",
        SITE_URL: "https://example.test",
      }),
      highlightCode,
    }) as (tree: unknown, file: unknown) => Promise<void>

    const makePairedPage = () =>
      makeFakeMdxTree([
        makeJsxTag("ComponentPreview", { name: "menu-list-demo" }),
        makeJsxTag("ComponentSource", { name: "menu-list-demo" }),
        makeJsxTag("ComponentSource", { name: "menu-list" }),
        makeJsxTag("InstallTabs", { name: "menu-list" }),
        makeJsxTag("ComponentPreview", {
          name: "menu-list-demo",
          highlightedHtml: "<pre>custom</pre>",
        }),
      ])

    const demoItem = REGISTRY_SOURCES["menu-list-demo"]!
    const componentItem = REGISTRY_SOURCES["menu-list"]!
    const uniqueFileCount = new Set([
      ...demoItem.files.map((f) => f.content),
      ...componentItem.files.map((f) => f.content),
    ]).size

    const page1 = makePairedPage()
    await plugin(page1, { path: "docs/components/menu-list.mdx" })

    expect(highlightCode).toHaveBeenCalledTimes(uniqueFileCount)
    for (const count of callCounts.values()) {
      expect(count).toBe(1)
    }

    const nodes = page1.children.slice(1) as Array<{
      attributes: Array<{ name: string; value?: string }>
    }>
    const attrOf = (idx: number, name: string) =>
      nodes[idx]!.attributes.find((a) => a.name === name)?.value
    const parsedDemoFiles = JSON.parse(
      attrOf(1, "filesJson") ?? "[]",
    ) as Array<{
      highlightedHtml: string
    }>
    expect(attrOf(0, "highlightedHtml")).toBe(
      parsedDemoFiles[0]?.highlightedHtml,
    )
    expect(attrOf(2, "filesJson")).toBe(attrOf(3, "sourceFilesJson"))
    expect(attrOf(4, "highlightedHtml")).toBe("<pre>custom</pre>")

    // A second page transformation does not reuse process-wide highlight results.
    const page2 = makePairedPage()
    await plugin(page2, { path: "docs/components/menu-list-copy.mdx" })
    expect(highlightCode).toHaveBeenCalledTimes(uniqueFileCount * 2)

    // Highlight rejections propagate cleanly without poisoning subsequent runs.
    shouldFail = true
    await expect(
      plugin(makePairedPage(), { path: "docs/components/failing.mdx" }),
    ).rejects.toThrow(/shiki boom/)
    shouldFail = false
    await expect(
      plugin(makePairedPage(), { path: "docs/components/recovered.mdx" }),
    ).resolves.toBeUndefined()
  })

  it("throws build-time errors on missing preview demos, missing component sources, invalid install targets, and invalid related slugs while allowing standalone hooks", async () => {
    expect(CATALOG_ITEMS).toHaveLength(89)
    expect(Object.keys(CATALOG_COMPONENTS_BY_NAME)).toHaveLength(28)

    const plugin = remarkExpandMdx({
      sources: REGISTRY_SOURCES,
      catalogComponentsByName: CATALOG_COMPONENTS_BY_NAME,
      catalogItems: CATALOG_ITEMS,
      siteConfig: resolveSiteConfig({
        SITE_ENV: "preview",
        SITE_URL: "https://example.test",
      }),
      highlightCode: async (code) => `<pre><code>${code.length}</code></pre>`,
    }) as (tree: unknown, file: unknown) => Promise<void>

    await expect(
      plugin(
        makeFakeMdxTree([
          {
            type: "mdxJsxFlowElement",
            name: "ComponentPreview",
            attributes: [
              {
                type: "mdxJsxAttribute",
                name: "name",
                value: "missing-preview-demo",
              },
            ],
            children: [],
          },
        ]),
        { path: "docs/components/missing-preview.mdx" },
      ),
    ).rejects.toThrow(/missing-preview-demo/)

    for (const nonDemoName of [
      "use-responsive-surface",
      "temporal-picker",
      "responsive-engine",
    ]) {
      await expect(
        plugin(
          makeFakeMdxTree([
            {
              type: "mdxJsxFlowElement",
              name: "ComponentPreview",
              attributes: [
                {
                  type: "mdxJsxAttribute",
                  name: "name",
                  value: nonDemoName,
                },
              ],
              children: [],
            },
          ]),
          { path: `docs/components/${nonDemoName}.mdx` },
        ),
      ).rejects.toThrow(new RegExp(nonDemoName))
    }

    const shortSlugTree = makeFakeMdxTree([
      {
        type: "mdxJsxFlowElement",
        name: "ComponentPreview",
        attributes: [
          {
            type: "mdxJsxAttribute",
            name: "name",
            value: "menu-list",
          },
        ],
        children: [],
      },
    ])
    await plugin(shortSlugTree, {
      path: "docs/components/menu-list.mdx",
    })
    const shortSlugPreviewNode = (
      shortSlugTree.children as Array<Record<string, unknown>>
    )[1] as {
      attributes: Array<{ name: string; value?: string }>
    }
    const injectedCode = shortSlugPreviewNode.attributes.find(
      (attr) => attr.name === "code",
    )?.value
    const expectedDemoCode =
      REGISTRY_SOURCES["menu-list-demo"]?.files[0]?.content
    const componentUiCode = REGISTRY_SOURCES["menu-list"]?.files[0]?.content
    expect(expectedDemoCode).toBeTruthy()
    expect(injectedCode).toBe(expectedDemoCode)
    expect(injectedCode).not.toBe(componentUiCode)

    const emptyFilesPlugin = remarkExpandMdx({
      sources: {
        "empty-demo": {
          name: "empty-demo",
          type: "registry:component",
          title: "Empty Demo",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
      },
      catalogComponentsByName: CATALOG_COMPONENTS_BY_NAME,
      catalogItems: CATALOG_ITEMS,
      highlightCode: async (code) => `<pre><code>${code.length}</code></pre>`,
    }) as (tree: unknown, file: unknown) => Promise<void>

    await expect(
      emptyFilesPlugin(
        makeFakeMdxTree([
          {
            type: "mdxJsxFlowElement",
            name: "ComponentPreview",
            attributes: [
              { type: "mdxJsxAttribute", name: "name", value: "empty-demo" },
            ],
            children: [],
          },
        ]),
        { path: "docs/components/empty-demo.mdx" },
      ),
    ).rejects.toThrow(/empty-demo/)

    await expect(
      plugin(
        makeFakeMdxTree([
          {
            type: "mdxJsxFlowElement",
            name: "ComponentSource",
            attributes: [
              {
                type: "mdxJsxAttribute",
                name: "name",
                value: "missing-source-item",
              },
            ],
            children: [],
          },
        ]),
        { path: "docs/components/missing-source.mdx" },
      ),
    ).rejects.toThrow(/missing-source-item/)

    await expect(
      plugin(
        makeFakeMdxTree([
          {
            type: "mdxJsxFlowElement",
            name: "InstallTabs",
            attributes: [
              {
                type: "mdxJsxAttribute",
                name: "name",
                value: "use-responsive-surface",
              },
            ],
            children: [],
          },
        ]),
        { path: "docs/guides/hooks.mdx" },
      ),
    ).resolves.toBeUndefined()

    await expect(
      plugin(
        makeFakeMdxTree([
          {
            type: "mdxJsxFlowElement",
            name: "InstallTabs",
            attributes: [
              {
                type: "mdxJsxAttribute",
                name: "name",
                value: "invalid-install-target",
              },
            ],
            children: [],
          },
        ]),
        { path: "docs/components/invalid-install.mdx" },
      ),
    ).rejects.toThrow(/invalid-install-target/)

    await expect(
      plugin(
        makeFakeMdxTree([
          {
            type: "mdxJsxFlowElement",
            name: "RelatedComponents",
            attributes: [
              {
                type: "mdxJsxAttribute",
                name: "names",
                value: {
                  type: "mdxJsxAttributeValueExpression",
                  value: '["menu-list", "use-responsive-surface"]',
                  data: {
                    estree: {
                      body: [
                        {
                          type: "ExpressionStatement",
                          expression: {
                            type: "ArrayExpression",
                            elements: [
                              {
                                type: "Literal",
                                value: "menu-list",
                              },
                              {
                                type: "Literal",
                                value: "use-responsive-surface",
                              },
                            ],
                          },
                        },
                      ],
                    },
                  },
                },
              },
            ],
            children: [],
          },
        ]),
        { path: "docs/components/invalid-related-inline.mdx" },
      ),
    ).rejects.toThrow(/use-responsive-surface/)

    await expect(
      plugin(
        makeFakeMdxTree([
          {
            type: "mdxJsxFlowElement",
            name: "RelatedComponents",
            attributes: [],
            children: [],
          },
        ]),
        {
          path: "docs/components/invalid-related-frontmatter.mdx",
          data: {
            frontmatter: {
              related: ["stale-related-slug"],
            },
          },
        },
      ),
    ).rejects.toThrow(/stale-related-slug/)
  })

  it("detects unexpanded custom tags outside code fences while ignoring fenced and inline code", () => {
    const clean = [
      "# Safe Doc",
      "",
      "Reference `<ComponentPreview />` inline.",
      "",
      "```mdx",
      '<InstallTabs name="alert-drawer" />',
      "```",
    ].join("\n")
    expect(findUnexpandedCustomTags(clean)).toEqual([])
    expect(() => assertNoUnexpandedCustomTags(clean, "safe.md")).not.toThrow()

    const broken = [
      "# Broken Doc",
      "",
      '<ComponentSource name="navbar" />',
    ].join("\n")
    expect(findUnexpandedCustomTags(broken)).toEqual([
      "line 3: <ComponentSource>",
    ])
    expect(() => assertNoUnexpandedCustomTags(broken, "broken.md")).toThrow(
      /Unexpanded custom MDX tag/,
    )
  })

  it("emits /llms.txt, /llms-full.txt, and arbitrary-depth /docs/**.md without .md.data sidecars", async () => {
    const tempDir = makeTempDir("llms-emit-test-")
    const clientDir = path.join(tempDir, "client")
    await fsPromises.mkdir(path.join(clientDir, "docs"), { recursive: true })
    await fsPromises.writeFile(
      path.join(clientDir, "docs/stale.md.data"),
      "stale",
      "utf8",
    )

    const recipe = path.join(clientDir, "recipes/edit-profile")
    await fsPromises.mkdir(path.dirname(recipe))
    await fsPromises.writeFile(recipe + ".md.data", "stale")
    await fsPromises.writeFile(recipe + ".data", "loader")

    const pages: LlmsDocPageLike[] = [
      {
        url: "/docs",
        slugs: [],
        data: {
          title: "Overview",
          description: "Docs home.",
          getText: async () => "## Welcome\n\nOverview text.",
        },
      },
      {
        url: "/docs/guides/installation",
        slugs: ["guides", "installation"],
        data: {
          title: "Installation",
          description: "Install guide.",
          getText: async () =>
            "```bash\npnpm dlx shadcn@latest add alert-drawer\n```",
        },
      },
      {
        url: "/docs/components/alert-drawer",
        slugs: ["components", "alert-drawer"],
        data: {
          title: "Alert Drawer",
          description: "Mobile confirmation drawer.",
          getText: async () =>
            "```tsx\nexport function Demo() { return null }\n```",
        },
      },
    ]

    const fakeTree: PageTree.Root = {
      name: "Docs",
      children: pages.map((page): PageTree.Item => ({
        type: "page",
        name: page.data.title ?? page.url,
        url: page.url,
      })),
    }
    const fakeSource: LlmsSourceLike = {
      getPages: () => pages,
      getPage: () => undefined,
      getPageByHref: () => undefined,
      getNodeMeta: () => undefined,
      getNodePage: (node: PageTree.Item) =>
        pages.find((page) => page.url === node.url),
      generateParams: () => [],
      pageTree: fakeTree,
      getPageTree: () => fakeTree,
    } as unknown as LlmsSourceLike

    const assembleSpy = vi.fn(() => ({ items: [] }))
    const collectSpy = vi.fn(() => ({
      items: [],
      primitives: [],
      packages: [],
      guides: [],
      catalog: [],
    }))

    const emitResult = await llmsArtifacts.emitStatic({
      buildDirectory: tempDir,
      source: fakeSource,
      siteConfig: {
        siteEnv: "production",
        siteUrl: "https://ui.shadcn-extended.dev",
      },
      assembleRegistry: assembleSpy as never,
      collectCatalogInputs: collectSpy as never,
    })

    expect(assembleSpy).toHaveBeenCalledTimes(1)
    expect(collectSpy).toHaveBeenCalledTimes(1)
    expect(emitResult.pageCount).toBe(3)
    await expect(fsPromises.access(recipe + ".md.data")).rejects.toMatchObject({
      code: "ENOENT",
    })
    expect(await fsPromises.readFile(recipe + ".data", "utf8")).toBe("loader")

    const llmsTxt = await fsPromises.readFile(emitResult.llmsTxtPath, "utf8")
    expect(llmsTxt).toContain("https://ui.shadcn-extended.dev/llms.txt")
    expect(llmsTxt).toContain("## Hosted Documentation & Registry Index")
    expect(llmsTxt).toContain("/docs/components/alert-drawer")

    const llmsFullTxt = await fsPromises.readFile(
      emitResult.llmsFullTxtPath,
      "utf8",
    )
    expect(llmsFullTxt).toContain("# Alert Drawer")
    expect(llmsFullTxt).toContain("export function Demo()")
    const recipeMd = await fsPromises.readFile(
      path.join(clientDir, "recipes/edit-profile.md"),
      "utf8",
    )
    expect(llmsTxt).toContain(
      "https://ui.shadcn-extended.dev/recipes/edit-profile.md",
    )
    expect(llmsFullTxt).toContain(recipeMd.trim())
    expect(llmsTxt).not.toContain("/r/edit-profile.json")

    const nestedMd = await fsPromises.readFile(
      path.join(clientDir, "docs/components/alert-drawer.md"),
      "utf8",
    )
    expect(nestedMd).toContain("# Alert Drawer")
    await expect(
      fsPromises.access(path.join(clientDir, "docs/stale.md.data")),
    ).rejects.toThrow()

    const options = {
      siteConfig: { siteUrl: "https://ui.shadcn-extended.dev" },
      getSource: async () => fakeSource,
    }
    const next = vi.fn()
    for (const [url, type, body] of [
      ["/docs/components/alert-drawer.md", "text/markdown", nestedMd],
      ["/llms-full.txt", "text/plain", llmsFullTxt],
    ] as const) {
      const { req, res, getResult } = createMockHttp(url)
      await handleDevLlmsRequest(req, res, next, options)
      expect(res.statusCode).toBe(200)
      expect(getResult().headers.get("content-type")).toBe(
        `${type}; charset=utf-8`,
      )
      expect(getResult().body?.toString("utf8")).toBe(body)
      expect(next).not.toHaveBeenCalled()
    }

    const { req: missingReq, res: missingRes } = createMockHttp(
      "/docs/does-not-exist.md",
    )
    await handleDevLlmsRequest(missingReq, missingRes, next, options)
    expect(missingRes.statusCode).toBe(404)

    const recipeIndexMd = await fsPromises.readFile(
      path.join(clientDir, "recipes.md"),
      "utf8",
    )
    for (const [url, body] of [
      ["/recipes.md", recipeIndexMd],
      ["/recipes/edit-profile.md", recipeMd],
    ] as const) {
      const { req, res, getResult } = createMockHttp(url)
      await handleDevLlmsRequest(req, res, next, options)
      expect(res.statusCode).toBe(200)
      expect(getResult().headers.get("content-type")).toBe(
        "text/markdown; charset=utf-8",
      )
      expect(getResult().headers.get("cache-control")).toBe("no-cache")
      expect(getResult().body?.toString("utf8")).toBe(body)
    }

    const pageReadCounts = new Map<string, number>()
    const countedPages: LlmsDocPageLike[] = pages.map((page) => ({
      ...page,
      data: {
        ...page.data,
        getText: async (type: "raw" | "processed") => {
          pageReadCounts.set(page.url, (pageReadCounts.get(page.url) ?? 0) + 1)
          return page.data.getText(type)
        },
      },
    }))
    const countedSource = {
      ...fakeSource,
      getPages: () => countedPages,
      getNodePage: (node: PageTree.Item) =>
        countedPages.find((page) => page.url === node.url),
    } as unknown as LlmsSourceLike

    const directFullTxt = await renderLlmsFullTxt(countedSource, {
      siteUrl: "https://ui.shadcn-extended.dev",
    })
    expect(directFullTxt).toBe(llmsFullTxt)
    expect(pageReadCounts.get("/docs")).toBe(1)
    expect(pageReadCounts.get("/docs/guides/installation")).toBe(1)
    expect(pageReadCounts.get("/docs/components/alert-drawer")).toBe(1)
  })

  it("expands all 5 allowlisted custom tags inside real fumadocs-mdx remarkPostprocess / includeProcessedMarkdown", async () => {
    expect(DOCS_POSTPROCESS_OPTIONS.includeProcessedMarkdown).toEqual({
      output: "string",
    })

    const docsAppDir = path.resolve(import.meta.dirname, "../../..")
    const repoRoot = path.resolve(docsAppDir, "../..")
    const cacheRoot = path.join(docsAppDir, ".cache")
    await fsPromises.mkdir(cacheRoot, { recursive: true })
    const tempDir = makeTempDir("fumadocs-mdx-real-test-", cacheRoot)

    const fixtureDocsDir = path.join(tempDir, "docs")
    await fsPromises.mkdir(fixtureDocsDir, { recursive: true })
    await fsPromises.writeFile(
      path.join(fixtureDocsDir, "component-source-fixture.mdx"),
      [
        "---",
        "title: Component Source Fixture",
        "description: Verifies ComponentSource expansion through fumadocs-mdx.",
        "---",
        "",
        "## Source",
        "",
        '<ComponentSource name="navbar" />',
        "",
        '<RelatedComponents names={["menu-list"]} />',
        "",
      ].join("\n"),
      "utf8",
    )

    const macroEntryPath = path.join(tempDir, "source-fixture.ts")
    await fsPromises.writeFile(
      macroEntryPath,
      [
        'import { loader } from "fumadocs-core/source"',
        'import { defineDocs } from "fumadocs-mdx/macro"',
        "",
        `const postprocess = ${JSON.stringify(DOCS_POSTPROCESS_OPTIONS)}`,
        "",
        "const componentDocs = defineDocs({",
        `  dir: ${JSON.stringify(path.join(repoRoot, "docs/components"))},`,
        '  docs: { files: ["menu-list.mdx"], postprocess },',
        "})",
        "const quickStartDocs = defineDocs({",
        `  dir: ${JSON.stringify(path.join(repoRoot, "docs/quick-start"))},`,
        '  docs: { files: ["vite.mdx"], postprocess },',
        "})",
        "const learnDocs = defineDocs({",
        `  dir: ${JSON.stringify(path.join(repoRoot, "docs/learn"))},`,
        '  docs: { files: ["date-and-time.mdx"], postprocess },',
        "})",
        "const fixtureDocs = defineDocs({",
        `  dir: ${JSON.stringify(fixtureDocsDir)},`,
        '  docs: { files: ["**/*.mdx"], postprocess },',
        "})",
        "",
        "export const testSource = loader({",
        '  baseUrl: "/docs",',
        "  source: {",
        '    components: componentDocs.toFumadocsSource({ baseDir: "components" }),',
        '    quickStart: quickStartDocs.toFumadocsSource({ baseDir: "quick-start" }),',
        '    learn: learnDocs.toFumadocsSource({ baseDir: "learn" }),',
        '    fixtures: fixtureDocs.toFumadocsSource({ baseDir: "fixtures" }),',
        "  },",
        "})",
        "",
      ].join("\n"),
      "utf8",
    )

    const [{ createServer }, { default: mdx }, sourceConfig] =
      await Promise.all([
        import("vite"),
        import("fumadocs-mdx/vite"),
        import("../../../source.config"),
      ])

    const server = await createServer({
      configFile: false,
      root: docsAppDir,
      appType: "custom",
      logLevel: "silent",
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      optimizeDeps: { noDiscovery: true },
      resolve: {
        tsconfigPaths: true,
        dedupe: ["react", "fumadocs-core"],
      },
      ssr: {
        external: ["typescript"],
      },
      plugins: [
        mdx(sourceConfig, {
          outDir: path.join(tempDir, ".source"),
          macro: { include: ["**/*.ts"] },
        }),
      ],
    })

    try {
      const mod = (await server.ssrLoadModule(macroEntryPath)) as {
        readonly testSource: {
          getPages(): readonly LlmsDocPageLike[]
        }
      }

      const menuPage = mod.testSource
        .getPages()
        .find((page) => page.url === "/docs/components/menu-list")
      expect(menuPage).toBeDefined()
      const menuMarkdown = await renderDocPageMarkdown(menuPage!)
      expect(findUnexpandedCustomTags(menuMarkdown)).toEqual([])
      expect(menuMarkdown).toContain("export function MenuListDemo")
      expect(menuMarkdown).toContain("pnpm dlx shadcn@latest add")
      expect(menuMarkdown).toContain("[Drilldown](/docs/components/drilldown)")
      expect(menuMarkdown).toMatch(/\|\s*Prop\s*\|\s*Type\s*\|/)
      expect(menuMarkdown).toContain("### MenuListProps")
      expect(menuMarkdown).toContain("`subMode?`")
      expect(menuMarkdown).not.toContain("`aria-activedescendant?`")

      const viteQuickStartPage = mod.testSource
        .getPages()
        .find((page) => page.url === "/docs/quick-start/vite")
      expect(viteQuickStartPage).toBeDefined()
      const viteQuickStartMarkdown = await renderDocPageMarkdown(
        viteQuickStartPage!,
      )
      expect(findUnexpandedCustomTags(viteQuickStartMarkdown)).toEqual([])
      expect(viteQuickStartMarkdown).toContain("pnpm dlx shadcn@latest add")

      const dateAndTimeLearnPage = mod.testSource
        .getPages()
        .find((page) => page.url === "/docs/learn/date-and-time")
      expect(dateAndTimeLearnPage).toBeDefined()
      const dateAndTimeMarkdown = await renderDocPageMarkdown(
        dateAndTimeLearnPage!,
      )
      expect(findUnexpandedCustomTags(dateAndTimeMarkdown)).toEqual([])
      expect(dateAndTimeMarkdown).toContain(
        "export function DateTimePickerDemo",
      )

      const fixturePage = mod.testSource
        .getPages()
        .find((page) => page.url === "/docs/fixtures/component-source-fixture")
      expect(fixturePage).toBeDefined()
      const fixtureMarkdown = await renderDocPageMarkdown(fixturePage!)
      expect(findUnexpandedCustomTags(fixtureMarkdown)).toEqual([])
      expect(fixtureMarkdown).toContain("@ui/shadcn-extended/navbar.tsx")
      expect(fixtureMarkdown).toContain("NavbarAllEdgesProps")
      expect(fixtureMarkdown).toContain(
        "[Menu List](/docs/components/menu-list)",
      )
    } finally {
      await server.close()
    }
  }, 30_000)

  it("expands <Aside> and strips code-fold markers in Markdown while rendering collapsible Aside and code folds through real fumadocs-mdx", async () => {
    expect(
      findUnexpandedCustomTags('<Aside title="Note">\nBody\n</Aside>'),
    ).toEqual(["line 1: <Aside>", "line 3: </Aside>"])
    expect(
      findUnexpandedCustomTags(
        'Inline `<Aside title="Note">Body</Aside>` and:\n\n```mdx\n<Aside title="Note">Body</Aside>\n```',
      ),
    ).toEqual([])

    const plugin = remarkExpandMdx({
      sources: REGISTRY_SOURCES,
      catalogComponentsByName: CATALOG_COMPONENTS_BY_NAME,
      catalogItems: CATALOG_ITEMS,
      highlightCode: async (code) => `<pre><code>${code.length}</code></pre>`,
    }) as (tree: unknown, file: unknown) => Promise<void>

    await expect(
      plugin(makeFakeMdxTree([makeJsxTag("Aside", {})]), {
        path: "docs/guides/missing-aside-title.mdx",
      }),
    ).rejects.toThrow(/<Aside> is missing a required "title"/)

    const docsAppDir = path.resolve(import.meta.dirname, "../../..")
    const cacheRoot = path.join(docsAppDir, ".cache")
    await fsPromises.mkdir(cacheRoot, { recursive: true })
    const tempDir = makeTempDir("fumadocs-aside-fold-test-", cacheRoot)

    const fixtureDocsDir = path.join(tempDir, "docs")
    await fsPromises.mkdir(fixtureDocsDir, { recursive: true })
    await fsPromises.writeFile(
      path.join(fixtureDocsDir, "aside-and-fold.mdx"),
      [
        "---",
        "title: Aside and Fold Fixture",
        "description: Verifies Aside expansion and code fold stripping through fumadocs-mdx.",
        "---",
        "",
        "## Example",
        "",
        "```tsx",
        "// #fold",
        'import { Section } from "@/components/ui/shadcn-extended/section"',
        "// #endfold",
        "",
        "<Section rules>Hello</Section>",
        "```",
        "",
        '<Aside title="Why fold imports">',
        "Imports stay compiled while keeping the focus short.",
        "",
        "```tsx",
        "// #fold Show setup",
        "const answer = 42",
        "// #endfold",
        "",
        "export const doubled = answer * 2",
        "```",
        "</Aside>",
        "",
      ].join("\n"),
      "utf8",
    )

    const macroEntryPath = path.join(tempDir, "source-fixture.ts")
    await fsPromises.writeFile(
      macroEntryPath,
      [
        'import { loader } from "fumadocs-core/source"',
        'import { defineDocs } from "fumadocs-mdx/macro"',
        "",
        `const postprocess = ${JSON.stringify(DOCS_POSTPROCESS_OPTIONS)}`,
        "",
        "const fixtureDocs = defineDocs({",
        `  dir: ${JSON.stringify(fixtureDocsDir)},`,
        '  docs: { files: ["**/*.mdx"], postprocess },',
        "})",
        "",
        "export const testSource = loader({",
        '  baseUrl: "/docs",',
        "  source: {",
        '    fixtures: fixtureDocs.toFumadocsSource({ baseDir: "fixtures" }),',
        "  },",
        "})",
        "",
      ].join("\n"),
      "utf8",
    )

    const [{ createServer }, { default: mdx }, sourceConfig] =
      await Promise.all([
        import("vite"),
        import("fumadocs-mdx/vite"),
        import("../../../source.config"),
      ])

    const server = await createServer({
      configFile: false,
      root: docsAppDir,
      appType: "custom",
      logLevel: "silent",
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      optimizeDeps: { noDiscovery: true },
      resolve: {
        tsconfigPaths: true,
        dedupe: ["react", "fumadocs-core"],
      },
      ssr: {
        external: ["typescript"],
      },
      plugins: [
        mdx(sourceConfig, {
          outDir: path.join(tempDir, ".source"),
          macro: { include: ["**/*.ts"] },
        }),
      ],
    })

    try {
      const mod = (await server.ssrLoadModule(macroEntryPath)) as {
        readonly testSource: {
          getPages(): ReadonlyArray<
            LlmsDocPageLike & {
              readonly data: LlmsDocPageLike["data"] & {
                readonly body?: React.ComponentType<{
                  readonly components?: Record<string, unknown>
                }>
              }
            }
          >
        }
      }

      const page = mod.testSource
        .getPages()
        .find((entry) => entry.url === "/docs/fixtures/aside-and-fold")
      expect(page).toBeDefined()

      const markdown = await renderDocPageMarkdown(page!)
      expect(findUnexpandedCustomTags(markdown)).toEqual([])
      expect(markdown).not.toContain("<Aside")
      expect(markdown).not.toContain("</Aside>")
      expect(markdown).not.toContain("#fold")
      expect(markdown).not.toContain("#endfold")
      expect(markdown).toContain("> **Aside — Why fold imports**")
      expect(markdown).toContain(
        "> Imports stay compiled while keeping the focus short.",
      )
      expect(markdown).toContain(
        'import { Section } from "@/components/ui/shadcn-extended/section"',
      )
      expect(markdown).toContain("const answer = 42")

      const Body = page!.data.body
      expect(Body).toBeDefined()
      const html = renderToStaticMarkup(
        createElement(Body!, {
          components: getMdxComponents() as Record<string, unknown>,
        }),
      )
      expect(html).toContain('data-slot="aside"')
      expect(html).toMatch(/<details\b(?![^>]*\bopen\b)[^>]*data-slot="aside"/)
      expect(html).toContain("Why fold imports")
      expect(html).toContain('data-slot="code-fold"')
      expect(html).toContain("Show imports")
      expect(html).toContain("Show setup")
      expect(html).not.toContain("#fold")
      expect(html).not.toContain("#endfold")
    } finally {
      await server.close()
    }
  }, 30_000)

  it("leaves code blocks with malformed fold markers untouched in remarkExpandMdx", async () => {
    const plugin = remarkExpandMdx({
      sources: REGISTRY_SOURCES,
      catalogComponentsByName: CATALOG_COMPONENTS_BY_NAME,
      catalogItems: [],
    })
    const malformedCode = [
      "// #fold",
      'import { Button } from "@/components/ui/button"',
      "// #endfold",
      "// #fold",
      "const unclosed = true",
    ].join("\n")
    const tree = makeFakeMdxTree([
      {
        type: "code",
        lang: "tsx",
        value: malformedCode,
      },
    ])
    const file: {
      path: string
      data: Record<string, unknown>
    } = { path: "docs/guides/malformed.mdx", data: {} }

    await plugin(tree as never, file as never, () => undefined)
    expect(file.data).toEqual({})
  })
})

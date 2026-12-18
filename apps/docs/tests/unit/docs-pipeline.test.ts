import { EventEmitter } from "node:events"
import fs from "node:fs"
import fsPromises from "node:fs/promises"
import path from "node:path"

import type * as PageTree from "fumadocs-core/page-tree"
import { RootProvider } from "fumadocs-ui/provider/react-router"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { rawConfigSchema } from "shadcn/schema"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("fumadocs-mdx/macro", () => ({
  defineDocs: () => ({
    toFumadocsSource: () => ({ files: [] }),
  }),
}))

import {
  CATALOG_COMPONENTS,
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_ITEMS,
} from "../../src/.generated/catalog"
import { REGISTRY_SOURCES } from "../../src/.generated/sources"
import { createMockHttp } from "./infra/mock-http"
import { makeTempDir } from "./infra/temp-directory"
import {
  handleDevLlmsRequest,
  llmsArtifacts,
  type LlmsDocPageLike,
  type LlmsSourceLike,
  renderDocPageMarkdown,
  renderLlmsFullTxt,
} from "../../src/build/llms-artifacts"
import {
  assertNoUnexpandedCustomTags,
  findUnexpandedCustomTags,
  remarkExpandMdx,
} from "../../src/build/remark-expand-mdx"
import { AIHandoffMenu } from "../../src/components/ai-handoff-menu"
import {
  getMdxComponents,
  InstallTabs,
  MdxPageContext,
  RelatedComponents,
} from "../../src/components/mdx-components"
import {
  buildAiHandoffLinks,
  buildMcpConfigSnippet,
  buildRegistryConfigSnippet,
  getMarkdownPath,
  getRegistryItemJsonUrl,
} from "../../src/lib/ai-handoff"
import {
  createPackageManagerStore,
  type StorageLike,
} from "../../src/lib/preferences"
import { createFilteredTypeTablePipeline } from "../../src/lib/filtered-type-table"
import { resolveSiteConfig } from "../../src/lib/site-config"
import {
  buildOrderedDocsPageTree,
  DOCS_POSTPROCESS_OPTIONS,
  docsFrontmatterSchema,
  source,
} from "../../src/lib/source"
import { runServerE2e, stopProcess } from "../../scripts/e2e-runner.mjs"
import {
  parseDocsPathnameSlugs,
  preloadInitialDocsChunk,
} from "../../src/entry.client"
import DocsRoute, {
  clientLoader as docsClientLoader,
  loader as docsLoader,
  meta as docsMeta,
  serializeToc,
} from "../../src/routes/docs"

describe("Fumadocs frontmatter", () => {
  const { validate } = docsFrontmatterSchema["~standard"]

  it("keeps component fields, filters related entries and validates the page title", async () => {
    const fields = {
      title: "Navbar",
      component: "navbar",
      related: ["menu-list", 3, null, "nav-list"],
      playground: "/playgrounds/navbar",
      status: "beta",
    }
    expect(await validate(fields)).toEqual({
      value: { ...fields, related: ["menu-list", "nav-list"] },
    })
    expect((await validate({ ...fields, title: 3 })).issues).toBeDefined()
  })

  it("distinguishes an empty related list from absent or malformed metadata", async () => {
    const page = { title: "Navbar" }
    for (const fields of [
      {},
      {
        component: false,
        related: "menu-list",
        playground: 0,
        status: "draft",
      },
    ]) {
      expect(await validate({ ...page, ...fields })).toStrictEqual({
        value: page,
      })
    }
    const empty = { ...page, component: "", related: [], playground: "" }
    expect(await validate(empty)).toStrictEqual({ value: empty })
  })
})

function createMemoryStorage(
  initial: Record<string, string> = {},
): StorageLike & {
  readonly dump: () => Record<string, string>
} {
  const store = new Map(Object.entries(initial))
  return {
    getItem(key) {
      return store.get(key) ?? null
    },
    setItem(key, value) {
      store.set(key, value)
    },
    dump() {
      return Object.fromEntries(store.entries())
    },
  }
}

const EXPECTED_CORE_HTML_PROPS = [
  "className",
  "style",
  "children",
  "id",
  "disabled",
  "required",
  "name",
  "readOnly",
  "placeholder",
  "autoFocus",
] as const

function makeFakeSymbol(fileName: string) {
  return {
    declarations: [
      {
        getSourceFile: () => ({ fileName }),
      },
    ],
  }
}

function createSyntheticDocEntries() {
  const reactHtmlPath = "/workspace/node_modules/@types/react/index.d.ts"
  const reactDomPath = "/workspace/node_modules/@types/react-dom/client.d.ts"
  const libDomPath = "/workspace/node_modules/typescript/lib/lib.dom.d.ts"
  const baseUiPath =
    "/workspace/node_modules/@base-ui/react/esm/dialog/DialogRoot.d.ts"
  const authoredPath = "/workspace/registry/shadcn/ui/overlays/alert-drawer.tsx"

  const domNoiseNames = Array.from({ length: 260 }, (_, idx) => {
    if (idx < 60) {
      return `aria-noise-${idx}`
    }
    if (idx < 120) {
      return `onMouseSynthetic${idx}`
    }
    return `domAttrSynthetic${idx}`
  })

  const buildEntry = (name: string) => ({
    name,
    entries: [
      // Authored registry props
      {
        name: "variant",
        type: '"dialog" | "drawer" | "sheet"',
        required: false,
        tags: {},
        description: "Surface override for testing.",
        symbol: makeFakeSymbol(authoredPath),
      },
      {
        name: "breakpoint",
        type: '"sm" | "md" | "lg"',
        required: false,
        tags: {},
        description: "Responsive threshold.",
        symbol: makeFakeSymbol(authoredPath),
      },
      // Semantic @base-ui/react/* props
      {
        name: "modal",
        type: "boolean",
        required: false,
        tags: {},
        description: "Whether interaction outside the overlay is disabled.",
        symbol: makeFakeSymbol(baseUiPath),
      },
      {
        name: "render",
        type: "ReactElement",
        required: false,
        tags: {},
        description: "Base UI render prop.",
        symbol: makeFakeSymbol(baseUiPath),
      },
      // Core HTML allowlist props coming from @types/react
      ...EXPECTED_CORE_HTML_PROPS.map((propName) => ({
        name: propName,
        type: propName === "disabled" ? "boolean" : "string",
        required: false,
        tags: {},
        description: `Allowlisted HTML prop ${propName}`,
        symbol: makeFakeSymbol(reactHtmlPath),
      })),
      // 260 noisy DOM/ARIA props declared inside @types/react, @types/react-dom, and lib.dom.d.ts
      ...domNoiseNames.map((propName, idx) => ({
        name: propName,
        type: "string",
        required: false,
        tags: {},
        description: `Noisy DOM prop ${propName}`,
        symbol: makeFakeSymbol(
          idx % 3 === 0
            ? reactHtmlPath
            : idx % 3 === 1
              ? libDomPath
              : reactDomPath,
        ),
      })),
    ],
  })

  return {
    domNoiseNames,
    entriesByName: {
      AlertDrawerProps: [buildEntry("AlertDrawerProps")],
      NavbarProps: [buildEntry("NavbarProps")],
      ActionBarProps: [buildEntry("ActionBarProps")],
    } as Record<string, ReturnType<typeof buildEntry>[]>,
  }
}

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

function runMockTransform(
  docs: ReadonlyArray<{ entries: ReadonlyArray<{ symbol?: unknown }> }>,
  transform?: (
    this: { program: never; typeChecker: never },
    entry: never,
    type: never,
    symbol: never,
  ) => void,
) {
  if (!transform) return
  for (const doc of docs) {
    for (const entry of doc.entries) {
      transform.call(
        { program: {} as never, typeChecker: {} as never },
        entry as never,
        {} as never,
        entry.symbol as never,
      )
    }
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Filtered TypeTable pipeline & O(1) invariants", () => {
  it("strips DOM noise across React, ReactDOM, lib.dom, and resolved declarations while retaining allowlisted, authored, Base UI, and undeclared props through the pipeline", async () => {
    const entries = [
      {
        name: "aria-activedescendant",
        symbol: makeFakeSymbol("/repo/node_modules/@types/react/index.d.ts"),
      },
      {
        name: "onPointerEnterCapture",
        symbol: makeFakeSymbol(
          "C:\\repo\\node_modules\\typescript\\lib\\lib.dom.d.ts",
        ),
      },
      {
        name: "reactDomNoise",
        symbol: {
          declarations: [
            {
              resolve: () => ({
                getSourceFile: () => ({
                  fileName: "/repo/node_modules/@types/react-dom/client.d.ts",
                }),
              }),
            },
          ],
        },
      },
      {
        name: "render",
        symbol: makeFakeSymbol(
          "/repo/node_modules/@base-ui/react/esm/dialog/Dialog.d.ts",
        ),
      },
      {
        name: "responsiveBreakpoint",
        symbol: makeFakeSymbol(
          "/repo/registry/shadcn/ui/navigation/navbar/navbar.tsx",
        ),
      },
      {
        name: "syntheticProp",
        symbol: { declarations: [] },
      },
      ...EXPECTED_CORE_HTML_PROPS.map((propName) => ({
        name: propName,
        symbol: makeFakeSymbol("/repo/node_modules/@types/react/index.d.ts"),
      })),
    ]

    const pipeline = createFilteredTypeTablePipeline({
      sourceFingerprint: "dom-origin-test",
      createCacheFn: () => ({ read: () => undefined, write: () => {} }),
      createGeneratorFn: () => ({
        generateDocumentation: vi.fn(async (_file, _name, opts) => {
          const docs = [{ name: "OriginProps", entries }]
          runMockTransform(docs, opts?.transform as never)
          return docs as never
        }),
        generateTypeTable: vi.fn(async () => []),
      }),
    })

    const docs = await pipeline
      .getGenerator()
      .generateDocumentation({ path: "navbar.tsx" }, "OriginProps")
    const keptNames = docs[0]!.entries.map((entry) => entry.name)

    expect(keptNames).not.toContain("aria-activedescendant")
    expect(keptNames).not.toContain("onPointerEnterCapture")
    expect(keptNames).not.toContain("reactDomNoise")
    expect(keptNames).toContain("render")
    expect(keptNames).toContain("responsiveBreakpoint")
    expect(keptNames).toContain("syntheticProp")
    for (const allowlisted of EXPECTED_CORE_HTML_PROPS) {
      expect(keptNames).toContain(allowlisted)
    }
    expect(keptNames).toHaveLength(3 + EXPECTED_CORE_HTML_PROPS.length)
  })

  it("initializes TypeScript generator and Shiki highlighter once across 3+ components while stripping >= 250 DOM props", async () => {
    const { domNoiseNames, entriesByName } = createSyntheticDocEntries()
    const cacheStore = new Map<string, unknown>()
    const createCacheFn = vi.fn(() => ({
      read: (key: string) => cacheStore.get(key) as never,
      write: (key: string, data: unknown) => {
        cacheStore.set(key, data)
      },
    }))

    const createGeneratorFn = vi.fn(
      (options?: {
        cache?: { write?: (hash: string, value: unknown) => void }
      }) => ({
        generateDocumentation: vi.fn(async (_file, name, opts) => {
          const rawDocs = entriesByName[name ?? "AlertDrawerProps"] ?? []
          runMockTransform(rawDocs, opts?.transform as never)
          options?.cache?.write?.(`${name ?? "doc"}`, rawDocs as never)
          return rawDocs as never
        }),
        generateTypeTable: vi.fn(async (props, opts) => {
          const key = props.name ?? "AlertDrawerProps"
          const rawDocs = entriesByName[key] ?? []
          runMockTransform(rawDocs, opts?.transform as never)
          options?.cache?.write?.(`${key}`, rawDocs as never)
          return rawDocs as never
        }),
      }),
    )

    const createHighlighterFn = vi.fn(() => ({
      loadLanguage: vi.fn(async () => {}),
      highlight: vi.fn(async () => []),
    }))

    const pipeline = createFilteredTypeTablePipeline({
      createGeneratorFn: createGeneratorFn as never,
      createCacheFn: createCacheFn as never,
      createHighlighterFn: createHighlighterFn as never,
    })

    const generatorA = pipeline.getGenerator()
    const generatorB = pipeline.getGenerator()
    expect(generatorA).toBe(generatorB)
    expect(createGeneratorFn).toHaveBeenCalledTimes(1)
    expect(createCacheFn).toHaveBeenCalledTimes(1)

    pipeline.getHighlighter()
    pipeline.getHighlighter()
    expect(createHighlighterFn).toHaveBeenCalledTimes(1)

    const targets = [
      {
        path: "registry/shadcn/ui/overlays/alert-drawer.tsx",
        name: "AlertDrawerProps",
      },
      {
        path: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
        name: "NavbarProps",
      },
      {
        path: "registry/shadcn/ui/navigation/action-bar.tsx",
        name: "ActionBarProps",
      },
    ]

    for (const target of targets) {
      const generated = await generatorA.generateTypeTable(target)
      expect(generated).toHaveLength(1)
      const propNames = generated[0]!.entries.map((entry) => entry.name)

      for (const noisy of domNoiseNames) {
        expect(propNames).not.toContain(noisy)
      }
      expect(propNames).toContain("variant")
      expect(propNames).toContain("breakpoint")
      expect(propNames).toContain("modal")
      expect(propNames).toContain("render")
      for (const allowlisted of EXPECTED_CORE_HTML_PROPS) {
        expect(propNames).toContain(allowlisted)
      }
    }

    expect(createGeneratorFn).toHaveBeenCalledTimes(1)
  })

  it("filters DOM noise inside cached entries cleanly without stale DOM leakage through the pipeline", async () => {
    const rawCache = new Map<string, unknown>()
    let injectedCache:
      | {
          read: (hash: string) => unknown
          write: (hash: string, data: unknown) => void
        }
      | undefined

    const { entriesByName } = createSyntheticDocEntries()
    const pipeline = createFilteredTypeTablePipeline({
      sourceFingerprint: "cache-write-test",
      createCacheFn: () => ({
        read: (key) => rawCache.get(key) as never,
        write: (key, data) => {
          rawCache.set(key, data)
        },
      }),
      createGeneratorFn: (options) => {
        injectedCache = options?.cache as typeof injectedCache
        return {
          generateDocumentation: vi.fn(
            async () => entriesByName.NavbarProps as never,
          ),
          generateTypeTable: vi.fn(async (_props, opts) => {
            const docs = entriesByName.NavbarProps ?? []
            runMockTransform(docs, opts?.transform as never)
            injectedCache?.write("navbar.tsx:NavbarProps", docs)
            return docs as never
          }),
        }
      },
    })

    const table = await pipeline.getGenerator().generateTypeTable({
      path: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
      name: "NavbarProps",
    })
    expect(table[0]!.entries.length).toBe(
      2 + 2 + EXPECTED_CORE_HTML_PROPS.length,
    )

    const cached = injectedCache?.read(
      "navbar.tsx:NavbarProps",
    ) as unknown as Array<{
      entries: Array<{ name: string }>
    }>
    expect(cached).toBeDefined()
    const names = cached[0]!.entries.map((entry) => entry.name)
    expect(names).not.toContain("aria-noise-0")
    expect(names).not.toContain("domAttrSynthetic250")
    expect(names).toContain("className")
    expect(names).toContain("modal")
    expect(names).toContain("variant")
  })

  it("isolates droppedDocEntries per pipeline instance and resolves repo-relative paths through createFilteredTypeTablePipeline", async () => {
    const sharedEntry = {
      name: "onPointerEnterCapture",
      type: "() => void",
      required: false,
      tags: {},
      description: "Shared entry object tested across independent pipelines.",
    }
    const makePipeline = (fileName: string, rootDir?: string) => {
      const symbol = makeFakeSymbol(fileName)
      const receivedBasePaths: Array<string | undefined> = []
      const pipeline = createFilteredTypeTablePipeline({
        rootDir,
        sourceFingerprint: "iso-test",
        createCacheFn: () => ({ read: () => undefined, write: () => {} }),
        createGeneratorFn: () => ({
          generateDocumentation: vi.fn(async () => []),
          generateTypeTable: vi.fn(async (_props, opts) => {
            receivedBasePaths.push(opts?.basePath)
            const entryRefDocs = [
              { name: "SharedProps", entries: [sharedEntry] },
            ]
            opts?.transform?.call(
              { program: {} as never, typeChecker: {} as never },
              sharedEntry as never,
              {} as never,
              symbol as never,
            )
            return entryRefDocs as never
          }),
        }),
      })
      return { pipeline, receivedBasePaths }
    }

    const tempRoot = makeTempDir("filtered-type-table-root-")
    const repoRelFile = path.join(tempRoot, "registry/shadcn/ui/sample.tsx")
    fs.mkdirSync(path.dirname(repoRelFile), { recursive: true })
    fs.writeFileSync(repoRelFile, "export interface SampleProps {}\n", "utf8")
    const emptyBaseDir = path.join(tempRoot, "docs/components")
    fs.mkdirSync(emptyBaseDir, { recursive: true })

    const { pipeline: pipelineA } = makePipeline(
      "/repo/node_modules/@types/react/index.d.ts",
    )
    const { pipeline: pipelineB, receivedBasePaths } = makePipeline(
      "/repo/registry/shadcn/ui/overlays/alert-drawer.tsx",
      tempRoot,
    )

    const resultA = await pipelineA.getGenerator().generateTypeTable({
      path: "registry/shadcn/ui/sample.tsx",
      name: "SharedProps",
    })
    expect(resultA[0]!.entries).toEqual([])

    const resultB = await pipelineB
      .getGenerator()
      .generateTypeTable(
        { path: "registry/shadcn/ui/sample.tsx", name: "SharedProps" },
        { basePath: emptyBaseDir },
      )
    expect(resultB[0]!.entries.map((entry) => entry.name)).toEqual([
      "onPointerEnterCapture",
    ])
    expect(receivedBasePaths).toEqual([tempRoot])
  })
})

describe("Multi-source pageTree programmatic ordering", () => {
  it("keeps the Studio link and every custom component in a compact docs sidebar", () => {
    const rawChildren: PageTree.Node[] = [
      { type: "page", name: "Documentation", url: "/docs" },
      { type: "page", name: "CLI & MCP", url: "/docs/guides/cli-and-mcp" },
      { type: "page", name: "Installation", url: "/docs/guides/installation" },
      {
        type: "page",
        name: "Date and time",
        url: "/docs/guides/date-and-time",
      },
      ...CATALOG_COMPONENTS.map((entry): PageTree.Item => ({
        type: "page",
        name: entry.title,
        url: `/docs/components/${entry.name}`,
      })),
    ]

    const rawTree: PageTree.Root = {
      name: "Docs",
      children: rawChildren,
    }

    const ordered = buildOrderedDocsPageTree(rawTree, CATALOG_COMPONENTS)
    expect(ordered.children.map((node) => node.name)).toEqual([
      "Overview",
      "Guides",
      "Adaptive",
      "Recipes",
      "Components",
    ])
    expect(ordered.children).toContainEqual(
      expect.objectContaining({
        type: "page",
        name: "Adaptive",
        url: "/playgrounds/adaptive",
      }),
    )
    for (const node of ordered.children) {
      if (node.type === "folder") expect(node.defaultOpen).not.toBe(true)
    }

    const recipesFolder = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Recipes",
    )
    expect(recipesFolder?.index?.url).toBe("/recipes")
    expect(recipesFolder?.children).toContainEqual(
      expect.objectContaining({ url: "/recipes/edit-profile" }),
    )

    const components = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Components",
    )
    expect(
      components?.children.map((node) =>
        node.type === "page" ? node.url : "",
      ),
    ).toEqual(
      [...CATALOG_COMPONENTS]
        .sort((a, b) => a.title.localeCompare(b.title, "en"))
        .map((entry) => "/docs/components/" + entry.name),
    )

    const guidesFolder = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Guides",
    )
    expect(
      guidesFolder?.children.map((node) =>
        node.type === "page" ? node.url : "",
      ),
    ).toEqual([
      "/docs/guides/installation",
      "/docs/guides/date-and-time",
      "/docs/guides/cli-and-mcp",
    ])
  })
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

    const docsAppDir = path.resolve(import.meta.dirname, "../..")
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
        "const guideDocs = defineDocs({",
        `  dir: ${JSON.stringify(path.join(repoRoot, "docs/guides"))},`,
        '  docs: { files: ["getting-started.mdx"], postprocess },',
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
        '    guides: guideDocs.toFumadocsSource({ baseDir: "guides" }),',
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
        import("../../source.config"),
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

      const gettingStartedPage = mod.testSource
        .getPages()
        .find((page) => page.url === "/docs/guides/getting-started")
      expect(gettingStartedPage).toBeDefined()
      const gettingStartedMarkdown = await renderDocPageMarkdown(
        gettingStartedPage!,
      )
      expect(findUnexpandedCustomTags(gettingStartedMarkdown)).toEqual([])
      expect(gettingStartedMarkdown).toContain("pnpm dlx shadcn@latest add")
      expect(gettingStartedMarkdown).toContain("export function MenuListDemo")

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
})

describe("AI handoff links, MDX interactive components SSR, & persistent PM tabs", () => {
  it("builds Claude/ChatGPT/Cursor/v0 URLs pointing to CORS-enabled /r/<slug>.json and renders AIHandoffMenu", () => {
    expect(getMarkdownPath("/docs")).toBe("/docs.md")
    expect(getMarkdownPath("/docs/components/alert-drawer/")).toBe(
      "/docs/components/alert-drawer.md",
    )
    expect(
      getRegistryItemJsonUrl("alert-drawer", "https://ui.shadcn-extended.dev/"),
    ).toBe("https://ui.shadcn-extended.dev/r/alert-drawer.json")

    const links = buildAiHandoffLinks({
      title: "Alert Drawer",
      pathname: "/docs/components/alert-drawer",
      componentSlug: "alert-drawer",
      siteConfig: {
        siteUrl: "https://ui.shadcn-extended.dev",
        registryOrigin: "https://ui.shadcn-extended.dev",
      },
    })
    expect(links.markdownPath).toBe("/docs/components/alert-drawer.md")
    expect(links.claudeUrl).toContain("https://claude.ai/new?q=")
    expect(links.chatgptUrl).toContain("https://chatgpt.com/?prompt=")
    expect(links.chatgptUrl).toContain("hints=search")
    expect(links.cursorUrl).toContain("https://cursor.com/link/prompt?text=")
    expect(links.v0Url).toContain(
      encodeURIComponent("https://ui.shadcn-extended.dev/r/alert-drawer.json"),
    )

    expect(
      typeof buildRegistryConfigSnippet,
      "ai-handoff.ts must export buildRegistryConfigSnippet separately from buildMcpConfigSnippet",
    ).toBe("function")

    const registrySnippet = JSON.parse(
      buildRegistryConfigSnippet({
        registryOrigin: "https://ui.shadcn-extended.dev",
      }),
    ) as Record<string, unknown>
    expect(registrySnippet).toEqual({
      registries: {
        "@shadcn-extended": "https://ui.shadcn-extended.dev/r/{name}.json",
      },
    })
    expect(Object.hasOwn(registrySnippet, "mcpServers")).toBe(false)

    const baseComponentsConfig = {
      style: "base-nova",
      rsc: false,
      tsx: true,
      tailwind: {
        config: "",
        css: "src/index.css",
        baseColor: "neutral",
        cssVariables: true,
      },
      aliases: {
        components: "@/components",
        utils: "@/lib/utils",
      },
    }
    expect(
      rawConfigSchema.safeParse({
        ...baseComponentsConfig,
        ...registrySnippet,
      }).success,
    ).toBe(true)

    const mcpSnippet = JSON.parse(buildMcpConfigSnippet()) as Record<
      string,
      unknown
    >
    expect(Object.hasOwn(mcpSnippet, "registries")).toBe(false)
    expect(
      (
        mcpSnippet.mcpServers as {
          readonly shadcn: { readonly command: string; readonly args: string[] }
        }
      ).shadcn.args,
    ).toContain("mcp")
    expect(
      rawConfigSchema.safeParse({
        ...baseComponentsConfig,
        ...mcpSnippet,
      }).success,
    ).toBe(false)

    const html = renderToStaticMarkup(
      createElement(AIHandoffMenu, {
        title: "Alert Drawer",
        pathname: "/docs/components/alert-drawer",
        componentSlug: "alert-drawer",
      }),
    )
    expect(html).toContain('data-slot="ai-handoff-control"')
    expect(html).toContain('data-slot="ai-handoff-copy"')
    expect(html).toContain("Copy Page")
    expect(html).toContain('data-slot="ai-handoff-dropdown"')
    expect(html).toContain("Open AI handoff options")
  })

  it("synchronizes package manager preference via shadcn-extended:pm and enforces InstallTabs name XOR package", () => {
    const storage = createMemoryStorage()
    const store = createPackageManagerStore({ getStorage: () => storage })
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    expect(store.getSnapshot()).toBe("pnpm")
    store.set("bun")
    expect(storage.dump()["shadcn-extended:pm"]).toBe("bun")
    expect(store.getSnapshot()).toBe("bun")
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()

    expect(() =>
      renderToStaticMarkup(
        createElement(
          InstallTabs as unknown as React.ComponentType<
            Record<string, unknown>
          >,
          {
            name: "alert-drawer",
            package: "@internationalized/date",
          },
        ),
      ),
    ).toThrow(/accepts "name" XOR "package"/i)

    const cliHtml = renderToStaticMarkup(
      createElement(InstallTabs, { name: "menu-list" }),
    )
    expect(cliHtml).toContain("shadcn@latest add")
    expect(cliHtml).toContain("menu-list")

    const pkgHtml = renderToStaticMarkup(
      createElement(InstallTabs, { package: "@internationalized/date" }),
    )
    expect(pkgHtml).toContain("pnpm add @internationalized/date")
  })

  it("renders RelatedComponents from page context and styles backticked keys inside Keyboard Interactions tables as <kbd>", () => {
    const relatedHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          MdxPageContext,
          { value: { related: ["navbar", "action-bar"] } },
          createElement(RelatedComponents),
        ),
      ),
    )
    expect(relatedHtml).toContain("Navbar")
    expect(relatedHtml).toContain("Action Bar")

    const mdxComponents = getMdxComponents()
    const TableComp = mdxComponents.table!
    const TrComp = mdxComponents.tr!
    const CodeComp = mdxComponents.code!

    const tableHtml = renderToStaticMarkup(
      createElement(
        TableComp,
        null,
        createElement(
          "thead",
          null,
          createElement(
            TrComp,
            null,
            createElement("th", null, "Key"),
            createElement("th", null, "Behavior"),
          ),
        ),
        createElement(
          "tbody",
          null,
          createElement(
            TrComp,
            null,
            createElement("td", null, createElement(CodeComp, null, "Escape")),
            createElement("td", null, "Closes the active overlay."),
          ),
        ),
      ),
    )
    expect(tableHtml).toContain('data-slot="kbd"')
    expect(tableHtml).toContain("Escape")
  })

  it("renders DocsRoute metadata, JSON-LD, markdown link, breadcrumbs, and badges synchronously, and returns 404 for unknown docs routes", async () => {
    await expect(
      docsLoader({
        params: { "*": "components/does-not-exist" },
      } as never),
    ).rejects.toMatchObject({ init: { status: 404 } })

    // Without a matching MDX page in source, even a known catalog slug returns 404 (no legacy fallback).
    await expect(
      docsLoader({
        params: { "*": "components/menu-list" },
      } as never),
    ).rejects.toMatchObject({ init: { status: 404 } })

    const stubPage = {
      url: "/docs/components/menu-list",
      slugs: ["components", "menu-list"],
      data: {
        title: "Menu List",
        description:
          "Overlay-agnostic polymorphic menu list across DropdownMenu, ContextMenu, Menubar, Drawer, Sheet, and Dialog.",
        component: "menu-list",
        related: ["adaptive", "drilldown"],
        info: { fullPath: "docs/components/menu-list.mdx" },
        preload: async () => {},
        load: async () => ({
          toc: [{ title: "Usage", url: "#usage", depth: 2 }],
        }),
        body: () => createElement("p", null, "Stub MDX body"),
      },
    }
    vi.spyOn(source, "getPage").mockImplementation(((slugs?: string[]) => {
      if (
        Array.isArray(slugs) &&
        slugs.length === 2 &&
        slugs[0] === "components" &&
        slugs[1] === "menu-list"
      ) {
        return stubPage as never
      }
      return undefined as never
    }) as typeof source.getPage)

    const loaderData = await docsLoader({
      params: { "*": "components/menu-list" },
    } as never)

    expect(loaderData.kind).toBe("mdx")
    expect(loaderData.pathname).toBe("/docs/components/menu-list")
    const metaTags = docsMeta({ loaderData } as never)
    expect(
      metaTags.some(
        (tag) =>
          "tagName" in tag &&
          tag.tagName === "link" &&
          tag.rel === "alternate" &&
          tag.type === "text/markdown" &&
          typeof tag.href === "string" &&
          tag.href.endsWith("/docs/components/menu-list.md"),
      ),
    ).toBe(true)

    const jsonLdScripts = metaTags.filter(
      (tag): tag is { "script:ld+json": Record<string, unknown> } =>
        "script:ld+json" in tag,
    )
    expect(
      jsonLdScripts.some(
        (entry) => entry["script:ld+json"]["@type"] === "TechArticle",
      ),
    ).toBe(true)
    expect(
      jsonLdScripts.some(
        (entry) => entry["script:ld+json"]["@type"] === "BreadcrumbList",
      ),
    ).toBe(true)

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [loaderData.pathname] },
        createElement(
          RootProvider,
          { search: { enabled: false } },
          createElement(DocsRoute, { loaderData } as never),
        ),
      ),
    )
    expect(html).toContain('data-slot="navbar"')
    expect(html).toContain('data-chrome="full"')
    expect(html).toContain('data-fill="solid"')
    expect(html).not.toContain('href="/families')
    expect(html).toContain('href="/playgrounds/adaptive"')
    expect(html).not.toContain("Sidebar Layout")
    expect(html).not.toContain("data-sidebar-variant")
    expect(html).toContain('data-slot="ai-handoff-copy"')
    expect(html).toContain('data-slot="docs-component-badges"')
    expect(html).toContain("Menu List")
  })

  it("extracts plain text from ReactNode TOC headings and preloads MDX without calling serializePageTree in clientLoader", async () => {
    const serialized = serializeToc([
      {
        title: [
          "The ",
          createElement("code", { key: "c1" }, "responsive"),
          " Prop & ",
          createElement("span", { key: "s1" }, [
            createElement("code", { key: "c2" }, "Navbar"),
          ]),
        ],
        url: "#responsive-prop",
        depth: 3,
      },
    ])
    expect(serialized).toEqual([
      {
        title: "The responsive Prop & Navbar",
        url: "#responsive-prop",
        depth: 3,
      },
    ])

    const preload = vi.fn(async () => {})
    const serializeTreeSpy = vi.spyOn(source, "serializePageTree")
    vi.spyOn(source, "getPage").mockReturnValue({
      data: { preload },
    } as never)

    const sentinel = { kind: "mdx", title: "Alert Drawer" }
    const serverLoader = vi.fn(async () => sentinel)

    expect(docsClientLoader.hydrate).toBe(true)
    const result = await docsClientLoader({
      params: { "*": "components/alert-drawer" },
      serverLoader,
    } as never)

    expect(preload).toHaveBeenCalledTimes(1)
    expect(serverLoader).toHaveBeenCalledTimes(1)
    expect(serializeTreeSpy).not.toHaveBeenCalled()
    expect(result).toBe(sentinel)
  })

  it("guards decodeURIComponent for malformed /docs/%ZZ paths in entry.client preload helpers", async () => {
    expect(parseDocsPathnameSlugs("/components")).toBeNull()
    expect(parseDocsPathnameSlugs("/docs")).toEqual([])
    expect(parseDocsPathnameSlugs("/docs/components/alert-drawer")).toEqual([
      "components",
      "alert-drawer",
    ])
    expect(parseDocsPathnameSlugs("/docs/%ZZ")).toBeNull()

    await expect(preloadInitialDocsChunk("/docs/%ZZ")).resolves.toBeUndefined()
  })

  it("fails fast on spawn error and falls back to child.kill in e2e-runner", async () => {
    await expect(
      runServerE2e({
        label: "missing-binary",
        logPrefix: "[test]",
        docsDir: process.cwd(),
        bin: "/nonexistent/docs-e2e-binary-does-not-exist",
        serverArgs: [],
        baseUrl: "http://127.0.0.1:1",
        env: process.env,
        defaultSpec: "tests/browser/dev-smoke.spec.ts",
        readyTimeoutMs: 2_000,
      }),
    ).rejects.toThrow(/missing-binary failed to spawn/i)

    const fakeChild = new EventEmitter() as EventEmitter & {
      pid: number
      exitCode: number | null
      signalCode: NodeJS.Signals | null
      kill: (signal?: NodeJS.Signals) => boolean
    }
    fakeChild.pid = 999_999_999
    fakeChild.exitCode = null
    fakeChild.signalCode = null
    const killedSignals: Array<NodeJS.Signals | undefined> = []
    fakeChild.kill = (signal) => {
      killedSignals.push(signal)
      fakeChild.signalCode = signal ?? "SIGTERM"
      queueMicrotask(() => {
        fakeChild.emit("close", null)
      })
      return true
    }

    const killSpy = vi.spyOn(process, "kill").mockImplementation(() => {
      throw new Error("ESRCH")
    })
    try {
      await stopProcess(fakeChild as never)
      expect(killedSignals).toEqual(["SIGTERM"])
    } finally {
      killSpy.mockRestore()
    }
  })
})

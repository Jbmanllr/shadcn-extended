import { EventEmitter } from "node:events"
import fs from "node:fs"
import path from "node:path"

import type * as PageTree from "fumadocs-core/page-tree"
import { RootProvider } from "fumadocs-ui/provider/react-router"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { rawConfigSchema } from "shadcn/schema"
import { createHighlighter } from "shiki"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("fumadocs-mdx/macro", () => ({
  defineDocs: () => ({
    toFumadocsSource: () => ({ files: [] }),
  }),
}))

import { CATALOG_COMPONENTS } from "../../../src/.generated/catalog"
import { makeTempDir } from "../infra/temp-directory"
import { AIHandoffMenu } from "../../../src/components/ai-handoff-menu"
import {
  Aside,
  getMdxComponents,
  InstallTabs,
  MdxPageContext,
  RelatedComponents,
} from "../../../src/components/mdx-components"
import { transformerCodeFolds } from "../../../src/build/shiki-fold-transformer"
import { parseCodeFolds } from "../../../src/shared/code-folds"
import {
  buildAiHandoffLinks,
  buildMcpConfigSnippet,
  buildRegistryConfigSnippet,
  getRegistryItemJsonUrl,
} from "../../../src/lib/ai-handoff"
import { getMarkdownPath } from "../../../src/lib/seo/seo"
import { createPackageManagerStore } from "../../../src/lib/preferences"
import { createMemoryStorage } from "../infra/dom-stubs"
import { createFilteredTypeTablePipeline } from "../../../src/lib/filtered-type-table"
import {
  buildOrderedDocsPageTree,
  docsFrontmatterSchema,
  GUIDE_ORDER,
  source,
} from "../../../src/lib/source"
import { deriveExpectedPublicRoutes } from "../../../scripts/lib/expected-routes.mjs"
import { readPublishedUrlsManifest } from "../../../src/build/published-urls"
import { highlightFoldedCode } from "../../../src/lib/shiki-highlight"
import { runServerE2e, stopProcess } from "../../../scripts/e2e-runner.mjs"
import {
  parseDocsPathnameSlugs,
  preloadInitialDocsChunk,
} from "../../../src/entry.client"
import DocsRoute, {
  clientLoader as docsClientLoader,
  loader as docsLoader,
  meta as docsMeta,
  serializeToc,
} from "../../../src/routes/docs"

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
  it("builds the top-level Quick Starts, Learn, Guides (with Recipes), Adaptive, and Reference (with Components) hierarchy", () => {
    const rawChildren: PageTree.Node[] = [
      { type: "page", name: "Documentation", url: "/docs" },
      {
        type: "page",
        name: "Coding Agents & MCP",
        url: "/docs/quick-start/agents-mcp",
      },
      {
        type: "page",
        name: "React & Vite (CLI)",
        url: "/docs/quick-start/vite",
      },
      {
        type: "page",
        name: "Next.js App Router (RSC)",
        url: "/docs/quick-start/nextjs",
      },
      { type: "page", name: "Styling", url: "/docs/learn/styling" },
      { type: "page", name: "Date and time", url: "/docs/learn/date-and-time" },
      {
        type: "page",
        name: "Choosing a Surface",
        url: "/docs/learn/choosing-a-surface",
      },
      { type: "page", name: "Guides & Recipes", url: "/docs/guides" },
      {
        type: "page",
        name: "Configuration",
        url: "/docs/reference/configuration",
      },
      { type: "page", name: "Standalone Hooks", url: "/docs/reference/hooks" },
      {
        type: "page",
        name: "Styles & CSS Contracts",
        url: "/docs/reference/styles",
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
      "Quick Starts",
      "Learn",
      "Guides",
      "Adaptive",
      "Reference",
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

    const quickStartFolder = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Quick Starts",
    )
    expect(
      quickStartFolder?.children.map((node) =>
        node.type === "page" ? node.url : "",
      ),
    ).toEqual([
      "/docs/quick-start/vite",
      "/docs/quick-start/nextjs",
      "/docs/quick-start/agents-mcp",
    ])

    const guidesFolder = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Guides",
    )
    expect(guidesFolder?.index?.url).toBe("/docs/guides")
    const recipesFolder = guidesFolder?.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Recipes",
    )
    expect(recipesFolder?.index?.url).toBe("/recipes")
    expect(recipesFolder?.children).toContainEqual(
      expect.objectContaining({ url: "/recipes/edit-profile" }),
    )

    const referenceFolder = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Reference",
    )
    expect(
      referenceFolder?.children
        .filter((node): node is PageTree.Item => node.type === "page")
        .map((node) => node.url),
    ).toEqual([
      "/docs/reference/hooks",
      "/docs/reference/styles",
      "/docs/reference/configuration",
    ])

    const components = referenceFolder?.children.find(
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
  })

  it("orders all 9 Learn chapters in strict acyclic learning-graph order ahead of later concepts", () => {
    const rawTree: PageTree.Root = {
      name: "Docs",
      children: [
        { type: "page", name: "Styling", url: "/docs/learn/styling" },
        {
          type: "page",
          name: "Layout & Grids",
          url: "/docs/learn/layout-and-grids",
        },
        {
          type: "page",
          name: "Bars & Scroll",
          url: "/docs/learn/bars-and-scroll",
        },
        {
          type: "page",
          name: "Menus & Navigation",
          url: "/docs/learn/menus-and-navigation",
        },
        {
          type: "page",
          name: "Date and time",
          url: "/docs/learn/date-and-time",
        },
        {
          type: "page",
          name: "Selection Commit",
          url: "/docs/learn/selection-commit",
        },
        {
          type: "page",
          name: "Overlay Sessions",
          url: "/docs/learn/overlay-sessions",
        },
        {
          type: "page",
          name: "Resolution Cascade",
          url: "/docs/learn/resolution-cascade",
        },
        {
          type: "page",
          name: "Choosing a Surface",
          url: "/docs/learn/choosing-a-surface",
        },
      ],
    }

    const ordered = buildOrderedDocsPageTree(rawTree, CATALOG_COMPONENTS)
    const learnFolder = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Learn",
    )
    expect(
      learnFolder?.children.map((node) =>
        node.type === "page" ? node.url : "",
      ),
    ).toEqual([
      "/docs/learn/choosing-a-surface",
      "/docs/learn/resolution-cascade",
      "/docs/learn/overlay-sessions",
      "/docs/learn/selection-commit",
      "/docs/learn/date-and-time",
      "/docs/learn/menus-and-navigation",
      "/docs/learn/bars-and-scroll",
      "/docs/learn/layout-and-grids",
      "/docs/learn/styling",
    ])
  })

  it("orders all 6 standalone task Guides deterministically ahead of the Recipes subfolder and publishes them in expectedRoutes and published-urls.json", () => {
    const rawTree: PageTree.Root = {
      name: "Docs",
      children: [
        { type: "page", name: "Guides & Recipes", url: "/docs/guides" },
        ...[...GUIDE_ORDER].reverse().map((slug): PageTree.Item => ({
          type: "page",
          name: slug,
          url: `/docs/guides/${slug}`,
        })),
      ],
    }

    const ordered = buildOrderedDocsPageTree(rawTree, CATALOG_COMPONENTS)
    const guidesFolder = ordered.children.find(
      (node): node is PageTree.Folder =>
        node.type === "folder" && node.name === "Guides",
    )
    expect(guidesFolder?.index?.url).toBe("/docs/guides")

    const expectedGuideUrls = GUIDE_ORDER.map((slug) => `/docs/guides/${slug}`)
    const pageChildren = guidesFolder?.children.filter(
      (node): node is PageTree.Item => node.type === "page",
    )
    expect(pageChildren?.map((node) => node.url)).toEqual(expectedGuideUrls)
    expect(guidesFolder?.children.at(-1)).toMatchObject({
      type: "folder",
      name: "Recipes",
    })

    const repoRoot = path.resolve(import.meta.dirname, "../../../../..")
    const expectedRoutes = deriveExpectedPublicRoutes(repoRoot)
    const publishedManifest = readPublishedUrlsManifest(
      path.join(repoRoot, "apps/docs/published-urls.json"),
    )
    for (const url of expectedGuideUrls) {
      expect(expectedRoutes).toContain(url)
      expect(Object.hasOwn(publishedManifest.routes, url)).toBe(true)
      expect(publishedManifest.routes[url]?.length ?? 0).toBeGreaterThan(0)
    }
  })

  it("highlights folded recipe TSX into clean copy source and interactive segments", async () => {
    const sample = [
      "// #fold",
      '"use client"',
      'import { Button } from "@/components/ui/button"',
      "// #endfold",
      "",
      "export function Demo() {",
      "  return <Button>Save</Button>",
      "}",
    ].join("\n")

    const result = await highlightFoldedCode(sample, "tsx")

    expect(result.cleanCode).not.toContain("#fold")
    expect(result.cleanCode).not.toContain("#endfold")
    expect(result.cleanHighlightedHtml).toMatch(/^<pre\b[^>]*><code\b/)
    expect(result.cleanHighlightedHtml).not.toContain("data-code-raw")
    expect(result.cleanHighlightedHtml).not.toContain("#fold")
    expect(result.segments).toHaveLength(2)
    expect(result.segments[0]).toMatchObject({
      kind: "fold",
      fold: { id: 0, label: "Show imports", lineCount: 2 },
    })
    expect(result.segments[1]).toMatchObject({ kind: "visible" })
    expect(result.segments[1]?.html).toContain("Demo")
  })

  it("applies non-fold custom Shiki transformers to cleanCode and preserves raw code consistently on malformed folds", async () => {
    const validSample = [
      "// #fold",
      'import { Button } from "@/components/ui/button"',
      "// #endfold",
      "",
      "export function Demo() {",
      "  return <Button>Save</Button>",
      "}",
    ].join("\n")

    const withCustomTransformer = await highlightFoldedCode(
      validSample,
      "tsx",
      {
        transformers: [
          {
            name: "test:custom-marker",
            pre(node) {
              node.properties["data-custom-pre"] = "yes"
            },
            line(node, lineNumber) {
              node.properties["data-line-number"] = String(lineNumber)
            },
          },
        ],
      },
    )

    expect(withCustomTransformer.cleanCode).not.toContain("#fold")
    expect(withCustomTransformer.cleanHighlightedHtml).toContain(
      'data-custom-pre="yes"',
    )
    expect(withCustomTransformer.cleanHighlightedHtml).toContain(
      'data-line-number="1"',
    )
    expect(withCustomTransformer.cleanHighlightedHtml).not.toContain("#fold")
    expect(withCustomTransformer.segments).toHaveLength(2)
    expect(withCustomTransformer.segments[0]).toMatchObject({
      kind: "fold",
      fold: { id: 0, label: "Show imports", lineCount: 1 },
    })
    expect(withCustomTransformer.segments[0]?.html).toContain(
      'data-custom-pre="yes"',
    )
    expect(withCustomTransformer.segments[0]?.html).toContain(
      'data-line-number="1"',
    )
    expect(withCustomTransformer.segments[0]?.html).not.toContain("#fold")
    expect(withCustomTransformer.segments[1]).toMatchObject({
      kind: "visible",
    })
    expect(withCustomTransformer.segments[1]?.html).toContain("Demo")

    const malformedSample = [
      "// #fold",
      'import { Button } from "@/components/ui/button"',
      "export const broken = 1",
    ].join("\n")

    const malformed = await highlightFoldedCode(malformedSample, "tsx")
    expect(malformed.cleanCode).toBe(malformedSample)
    expect(malformed.cleanHighlightedHtml).toContain("#fold")
    expect(malformed.segments).toHaveLength(1)
    expect(malformed.segments[0]).toEqual({
      kind: "visible",
      html: malformed.cleanHighlightedHtml,
    })
  })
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

  it("parses code folds, tags folded Shiki lines, and renders closed-by-default collapsible folds without leaking markers", async () => {
    const sample = [
      "// #fold",
      'import { Container } from "@/components/ui/shadcn-extended/container"',
      "// #endfold",
      "",
      "<Container rails>Hello</Container>",
    ].join("\n")

    const parsed = parseCodeFolds(sample)
    expect(parsed.errors).toEqual([])
    expect(parsed.folds).toEqual([
      { id: 0, label: "Show imports", startLine: 0, endLine: 0, lineCount: 1 },
    ])
    expect(parsed.cleanCode).toBe(
      [
        'import { Container } from "@/components/ui/shadcn-extended/container"',
        "",
        "<Container rails>Hello</Container>",
      ].join("\n"),
    )

    const customLabel = parseCodeFolds(
      [
        "// #fold Show helper component",
        "function Cards() { return null }",
        "// #endfold",
        "<Cards />",
      ].join("\n"),
    )
    expect(customLabel.errors).toEqual([])
    expect(customLabel.folds[0]?.label).toBe("Show helper component")

    expect(parseCodeFolds("// #fold\nconst a = 1\n").errors).toHaveLength(1)
    expect(parseCodeFolds("const a = 1\n// #endfold\n").errors).toHaveLength(1)
    expect(
      parseCodeFolds(
        "// #fold\n// #fold\nconst a = 1\n// #endfold\n// #endfold",
      ).errors.length,
    ).toBeGreaterThan(0)
    expect(
      parseCodeFolds("// #fold\n// #endfold\nconst a = 1").errors,
    ).toHaveLength(1)

    const highlighter = await createHighlighter({
      themes: ["github-light"],
      langs: ["tsx"],
    })
    let hast: ReturnType<typeof highlighter.codeToHast>
    try {
      hast = highlighter.codeToHast(sample, {
        lang: "tsx",
        theme: "github-light",
        transformers: [transformerCodeFolds()],
      })
    } finally {
      highlighter.dispose()
    }
    const preNode = hast.children[0] as {
      readonly tagName: string
      readonly properties: Record<string, unknown>
      readonly children: ReadonlyArray<{
        readonly tagName: string
        readonly children: ReadonlyArray<{
          readonly type: string
          readonly tagName?: string
          readonly properties?: Record<string, unknown>
        }>
      }>
    }
    expect(preNode.tagName).toBe("pre")
    expect(preNode.properties["data-code-folds"]).toBe(
      JSON.stringify([{ id: 0, label: "Show imports", lineCount: 1 }]),
    )
    expect(preNode.properties["data-code-raw"]).toBe(parsed.cleanCode)

    const lineElements = preNode.children[0]!.children.filter(
      (child) => child.type === "element",
    )
    expect(lineElements).toHaveLength(3)
    expect(lineElements[0]!.properties?.["data-code-fold"]).toBe("0")
    expect(lineElements[1]!.properties?.["data-code-fold"]).toBeUndefined()
    expect(lineElements[2]!.properties?.["data-code-fold"]).toBeUndefined()

    const mdxComponents = getMdxComponents()
    const PreComp = mdxComponents.pre!
    const foldedHtml = renderToStaticMarkup(
      createElement(
        PreComp as unknown as React.ComponentType<Record<string, unknown>>,
        {
          "data-code-folds": preNode.properties["data-code-folds"],
          "data-code-raw": preNode.properties["data-code-raw"],
          children: createElement(
            "code",
            null,
            createElement(
              "span",
              { className: "line", "data-code-fold": "0" },
              'import { Container } from "@/components/ui/shadcn-extended/container"',
            ),
            "\n",
            createElement("span", { className: "line" }),
            "\n",
            createElement(
              "span",
              { className: "line" },
              "<Container rails>Hello</Container>",
            ),
          ),
        },
      ),
    )

    expect(foldedHtml).toContain('data-slot="code-fold"')
    expect(foldedHtml).toMatch(
      /<details\b(?![^>]*\bopen\b)[^>]*data-slot="code-fold"/,
    )
    expect(foldedHtml).toContain("Show imports")
    expect(foldedHtml).toContain("(1 line)")
    expect(foldedHtml).toContain('data-slot="code-fold-copy"')
    expect(foldedHtml).toContain("Container")
    expect(foldedHtml).not.toContain("#fold")
    expect(foldedHtml).not.toContain("#endfold")
    expect(foldedHtml).not.toContain("data-code-raw")

    const plainHtml = renderToStaticMarkup(
      createElement(
        PreComp as unknown as React.ComponentType<Record<string, unknown>>,
        {
          children: createElement(
            "code",
            null,
            createElement("span", { className: "line" }, "const x = 1"),
          ),
        },
      ),
    )
    expect(plainHtml).not.toContain('data-slot="code-fold"')
    expect(plainHtml).toContain("const x = 1")
  })

  it("registers Aside in getMdxComponents and renders a closed-by-default native <details> disclosure", () => {
    const mdxComponents = getMdxComponents()
    expect(mdxComponents.Aside).toBe(Aside)

    const html = renderToStaticMarkup(
      createElement(
        Aside,
        { title: "Why this stays closed" },
        createElement("p", null, "Optional depth for returning readers."),
      ),
    )

    expect(html).toContain('data-slot="aside"')
    expect(html).toMatch(/<details\b(?![^>]*\bopen\b)[^>]*data-slot="aside"/)
    expect(html).toContain("<summary")
    expect(html).toContain("Why this stays closed")
    expect(html).toContain("Optional depth for returning readers.")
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

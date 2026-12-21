import { registerDocsSource } from "./docs-source"
import type * as PageTree from "fumadocs-core/page-tree"
import { loader, type PageData } from "fumadocs-core/source"
import { pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"

import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import {
  readComponentFrontmatter,
  type ComponentFrontmatter,
} from "./catalog/metadata"
import { recipeHref, recipeGroups } from "./catalog/recipes"

export interface DocsFrontmatter extends PageData, ComponentFrontmatter {
  readonly title: string
  readonly description?: string | undefined
}

type DocsStandardSchema<Output> = {
  readonly "~standard": {
    readonly version: 1
    readonly vendor: string
    readonly validate: (
      value: unknown,
    ) => Promise<
      | { readonly value: Output; readonly issues?: undefined }
      | { readonly issues: readonly { readonly message: string }[] }
    >
    readonly types?: { readonly input: unknown; readonly output: Output }
  }
}

export const docsFrontmatterSchema: DocsStandardSchema<DocsFrontmatter> = {
  "~standard": {
    version: 1,
    vendor: "shadcn-extended",
    async validate(value: unknown) {
      const baseResult = await pageSchema["~standard"].validate(value)
      if (baseResult.issues) {
        return { issues: baseResult.issues }
      }
      return {
        value: { ...baseResult.value, ...readComponentFrontmatter(value) },
      }
    },
  },
}

export const DOCS_POSTPROCESS_OPTIONS = {
  includeProcessedMarkdown: {
    output: "string" as const,
  },
} as const

// Filter strictly to `.mdx` so ADR/agent markdown files under `docs/adr/` and `docs/agents/` are excluded cleanly.
const siteDocs = defineDocs({
  dir: "../../docs",
  docs: {
    files: ["index.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

const quickStartDocs = defineDocs({
  dir: "../../docs/quick-start",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

const learnDocs = defineDocs({
  dir: "../../docs/learn",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

const guidesDocs = defineDocs({
  dir: "../../docs/guides",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

const referenceDocs = defineDocs({
  dir: "../../docs/reference",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

const componentsDocs = defineDocs({
  dir: "../../docs/components",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

export const QUICK_START_ORDER = ["vite", "nextjs", "agents-mcp"] as const

export const LEARN_ORDER = [
  "choosing-a-surface",
  "resolution-cascade",
  "overlay-sessions",
  "selection-commit",
  "date-and-time",
  "menus-and-navigation",
  "bars-and-scroll",
  "layout-and-grids",
  "styling",
] as const

export const GUIDE_ORDER = [
  "tailwind-v4-breakpoints",
  "nextjs-rsc-patterns",
  "navbar-with-sidebar",
  "async-virtualized-faceted-filter",
  "section-container-grid-bands",
  "experimental-session-portal",
] as const

export const REFERENCE_ORDER = ["hooks", "styles", "configuration"] as const

function collectPageItems(
  nodes: readonly PageTree.Node[],
  byUrl: Map<string, PageTree.Item>,
): void {
  for (const node of nodes) {
    if (node.type === "page") {
      if (!byUrl.has(node.url)) {
        byUrl.set(node.url, node)
      }
    } else if (node.type === "folder") {
      if (node.index && !byUrl.has(node.index.url)) {
        byUrl.set(node.index.url, node.index)
      }
      collectPageItems(node.children, byUrl)
    }
  }
}

function lastSlug(url: string): string {
  const trimmed = url.replace(/\/+$/, "")
  const idx = trimmed.lastIndexOf("/")
  return idx >= 0 ? trimmed.slice(idx + 1) : trimmed
}

function compareWithOrder(
  aUrl: string,
  bUrl: string,
  orderList: readonly string[],
): number {
  const aSlug = lastSlug(aUrl)
  const bSlug = lastSlug(bUrl)
  const aIdx = orderList.indexOf(aSlug)
  const bIdx = orderList.indexOf(bSlug)
  if (aIdx >= 0 && bIdx >= 0) {
    return aIdx - bIdx
  }
  if (aIdx >= 0) {
    return -1
  }
  if (bIdx >= 0) {
    return 1
  }
  return aSlug.localeCompare(bSlug, "en")
}

export function buildOrderedDocsPageTree(
  rawTree: PageTree.Root,
  catalogComponents: readonly CatalogComponentEntry[] = CATALOG_COMPONENTS,
): PageTree.Root {
  const itemsByUrl = new Map<string, PageTree.Item>()
  collectPageItems(rawTree.children, itemsByUrl)

  let overviewItem: PageTree.Item | undefined
  let guidesIndexItem: PageTree.Item | undefined
  const quickStartItems: PageTree.Item[] = []
  const learnItems: PageTree.Item[] = []
  const guideItems: PageTree.Item[] = []
  const referenceItems: PageTree.Item[] = []
  const componentItemsBySlug = new Map<string, PageTree.Item>()
  const extraItems: PageTree.Item[] = []

  for (const [url, item] of itemsByUrl.entries()) {
    if (url === "/docs") {
      overviewItem = { ...item, name: "Overview" }
      continue
    }
    if (url.startsWith("/docs/quick-start/")) {
      quickStartItems.push(item)
      continue
    }
    if (url.startsWith("/docs/learn/")) {
      learnItems.push(item)
      continue
    }
    if (url === "/docs/guides") {
      guidesIndexItem = { ...item, name: "Guides" }
      continue
    }
    if (url.startsWith("/docs/guides/")) {
      guideItems.push(item)
      continue
    }
    if (url.startsWith("/docs/reference/")) {
      referenceItems.push(item)
      continue
    }
    if (url.startsWith("/docs/components/")) {
      componentItemsBySlug.set(lastSlug(url), item)
      continue
    }
    extraItems.push(item)
  }

  overviewItem ??= {
    $id: "docs-overview",
    type: "page",
    name: "Overview",
    url: "/docs",
  }

  guidesIndexItem ??= {
    $id: "guides-index",
    type: "page",
    name: "Guides",
    url: "/docs/guides",
  }

  quickStartItems.sort((a, b) =>
    compareWithOrder(a.url, b.url, QUICK_START_ORDER),
  )
  learnItems.sort((a, b) => compareWithOrder(a.url, b.url, LEARN_ORDER))
  guideItems.sort((a, b) => compareWithOrder(a.url, b.url, GUIDE_ORDER))
  referenceItems.sort((a, b) => compareWithOrder(a.url, b.url, REFERENCE_ORDER))

  const recipesSubfolder: PageTree.Folder = {
    $id: "section-recipes",
    type: "folder",
    name: "Recipes",
    index: {
      $id: "recipe-index",
      type: "page",
      name: "Recipes",
      url: "/recipes",
    },
    children: recipeGroups.flatMap(({ surface, entries }) =>
      entries.map((recipe) => ({
        $id: "recipe-" + recipe.slug,
        type: "page" as const,
        name: surface + " · " + recipe.title,
        url: recipeHref(recipe),
      })),
    ),
  }

  const componentsSubfolder: PageTree.Folder = {
    $id: "section-components",
    type: "folder",
    name: "Components",
    children: [...catalogComponents]
      .sort((a, b) => a.title.localeCompare(b.title, "en"))
      .flatMap(({ name }) => componentItemsBySlug.get(name) ?? []),
  }

  const orderedChildren: PageTree.Node[] = [
    overviewItem,
    {
      $id: "section-quick-start",
      type: "folder",
      name: "Quick Starts",
      children: quickStartItems,
    },
    {
      $id: "section-learn",
      type: "folder",
      name: "Learn",
      children: learnItems,
    },
    {
      $id: "section-guides",
      type: "folder",
      name: "Guides",
      index: guidesIndexItem,
      children: [...guideItems, recipesSubfolder],
    },
    {
      $id: "adaptive-studio",
      type: "page",
      name: "Adaptive",
      url: "/playgrounds/adaptive",
    },
    {
      $id: "section-reference",
      type: "folder",
      name: "Reference",
      children: [...referenceItems, componentsSubfolder],
    },
  ]

  if (extraItems.length > 0) {
    orderedChildren.push(...extraItems)
  }

  return {
    ...rawTree,
    name: "Documentation",
    children: orderedChildren,
  }
}

export const source = loader({
  baseUrl: "/docs",
  source: {
    site: siteDocs.toFumadocsSource(),
    quickStart: quickStartDocs.toFumadocsSource({ baseDir: "quick-start" }),
    learn: learnDocs.toFumadocsSource({ baseDir: "learn" }),
    guides: guidesDocs.toFumadocsSource({ baseDir: "guides" }),
    reference: referenceDocs.toFumadocsSource({ baseDir: "reference" }),
    components: componentsDocs.toFumadocsSource({ baseDir: "components" }),
  },
  pageTree: {
    transformers: [
      {
        root(node) {
          return buildOrderedDocsPageTree(node, CATALOG_COMPONENTS)
        },
      },
    ],
  },
})

registerDocsSource(source)

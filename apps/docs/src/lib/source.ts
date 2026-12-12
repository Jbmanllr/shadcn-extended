import type * as PageTree from "fumadocs-core/page-tree"
import { loader, type PageData } from "fumadocs-core/source"
import { pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"

import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
  type ComponentDocStatus,
  type PrimaryCategory,
} from "../.generated/catalog"
import {
  EXTENDED_CATEGORY_LABELS,
  EXTENDED_CATEGORY_ORDER,
  FAMILY_META,
  FAMILY_ORDER,
} from "../families/taxonomy"

import { recipeHref, recipeGroups } from "../recipes/catalog"

export interface DocsFrontmatter extends PageData {
  readonly title: string
  readonly description?: string | undefined
  readonly component?: string | undefined
  readonly related?: readonly string[] | undefined
  readonly playground?: string | undefined
  readonly status?: ComponentDocStatus | undefined
}

const VALID_STATUS_SET = new Set<string>([
  "stable",
  "new",
  "beta",
  "experimental",
])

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

const docsFrontmatterSchema: DocsStandardSchema<DocsFrontmatter> = {
  "~standard": {
    version: 1,
    vendor: "systheme",
    async validate(value: unknown) {
      const baseResult = await pageSchema["~standard"].validate(value)
      if (baseResult.issues) {
        return { issues: baseResult.issues }
      }
      const record =
        typeof value === "object" && value !== null
          ? (value as Record<string, unknown>)
          : {}
      const out: DocsFrontmatter = {
        ...baseResult.value,
        ...(typeof record.component === "string"
          ? { component: record.component }
          : {}),
        ...(Array.isArray(record.related)
          ? {
              related: record.related.filter(
                (item): item is string => typeof item === "string",
              ),
            }
          : {}),
        ...(typeof record.playground === "string"
          ? { playground: record.playground }
          : {}),
        ...(typeof record.status === "string" &&
        VALID_STATUS_SET.has(record.status)
          ? { status: record.status as ComponentDocStatus }
          : {}),
      }
      return { value: out }
    },
  },
}

export const DOCS_POSTPROCESS_OPTIONS = {
  includeProcessedMarkdown: {
    output: "string" as const,
  },
} as const

// Filter strictly to `.mdx` so ADR/agent markdown files under `docs/adr/` and `docs/agents/` are excluded cleanly.
export const siteDocs = defineDocs({
  dir: "../../docs",
  docs: {
    files: ["index.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

export const guidesDocs = defineDocs({
  dir: "../../docs/guides",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

export const packagesDocs = defineDocs({
  dir: "../../docs/packages",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

export const componentsDocs = defineDocs({
  dir: "../../docs/components",
  docs: {
    files: ["**/*.mdx"],
    schema: docsFrontmatterSchema,
    postprocess: DOCS_POSTPROCESS_OPTIONS,
  },
})

const GUIDE_ORDER = [
  "installation",
  "resolution-cascade",
  "selection-commit",
  "styling",
  "hooks",
  "cli-and-mcp",
] as const

const TIME_PACKAGE_ORDER = ["index", "grid", "range", "format", "dst"] as const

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

  const gettingStartedItems: PageTree.Item[] = []
  const guideItems: PageTree.Item[] = []
  const timePackageItems: PageTree.Item[] = []
  const otherPackageItems: PageTree.Item[] = []
  const componentItemsBySlug = new Map<string, PageTree.Item>()
  const extraItems: PageTree.Item[] = []

  for (const [url, item] of itemsByUrl.entries()) {
    if (
      url === "/docs" ||
      url === "/docs/getting-started" ||
      url === "/docs/guides/getting-started"
    ) {
      gettingStartedItems.push(item)
      continue
    }
    if (url.startsWith("/docs/guides/")) {
      guideItems.push(item)
      continue
    }
    if (
      url === "/docs/packages/time" ||
      url.startsWith("/docs/packages/time/")
    ) {
      timePackageItems.push(item)
      continue
    }
    if (url.startsWith("/docs/packages/")) {
      otherPackageItems.push(item)
      continue
    }
    if (url.startsWith("/docs/components/")) {
      componentItemsBySlug.set(lastSlug(url), item)
      continue
    }
    extraItems.push(item)
  }

  if (!itemsByUrl.has("/docs")) {
    gettingStartedItems.unshift({
      $id: "docs-overview",
      type: "page",
      name: "Overview",
      url: "/docs",
    })
  }

  gettingStartedItems.sort((a, b) => a.url.localeCompare(b.url, "en"))
  guideItems.sort((a, b) => compareWithOrder(a.url, b.url, GUIDE_ORDER))
  timePackageItems.sort((a, b) =>
    compareWithOrder(
      a.url === "/docs/packages/time" ? "/docs/packages/time/index" : a.url,
      b.url === "/docs/packages/time" ? "/docs/packages/time/index" : b.url,
      TIME_PACKAGE_ORDER,
    ),
  )
  otherPackageItems.sort((a, b) => a.url.localeCompare(b.url, "en"))

  const orderedChildren: PageTree.Node[] = []

  orderedChildren.push({
    $id: "section-getting-started",
    type: "folder",
    name: "Getting Started",
    defaultOpen: true,
    children: gettingStartedItems,
  })

  orderedChildren.push({
    $id: "section-guides",
    type: "folder",
    name: "Guides",
    defaultOpen: true,
    children: guideItems,
  })

  const packageChildren: PageTree.Node[] = []
  if (timePackageItems.length > 0) {
    const timeIndex = timePackageItems.find(
      (item) => item.url === "/docs/packages/time",
    )
    const timeSubpages = timePackageItems.filter(
      (item) => item.url !== "/docs/packages/time",
    )
    packageChildren.push({
      $id: "package-time",
      type: "folder",
      name: "@systheme/time",
      defaultOpen: true,
      ...(timeIndex ? { index: timeIndex } : {}),
      children: timeSubpages,
    })
  }
  packageChildren.push(...otherPackageItems)

  orderedChildren.push({
    $id: "section-packages",
    type: "folder",
    name: "Packages",
    defaultOpen: true,
    children: packageChildren,
  })

  orderedChildren.push({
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
  })

  orderedChildren.push({
    $id: "section-families",
    type: "folder",
    name: "Families",
    defaultOpen: true,
    index: {
      $id: "families-overview",
      type: "page",
      name: "Families",
      url: "/families",
    },
    children: FAMILY_ORDER.map((slug) => ({
      $id: `family-${slug}`,
      type: "page",
      name: FAMILY_META[slug].label,
      url: `/families/${slug}`,
    })),
  })

  const catalogByCategory = new Map<PrimaryCategory, CatalogComponentEntry[]>(
    EXTENDED_CATEGORY_ORDER.map((category) => [category, []]),
  )
  for (const entry of catalogComponents) {
    catalogByCategory.get(entry.primaryCategory)?.push(entry)
  }

  for (const category of EXTENDED_CATEGORY_ORDER) {
    const entries = [...(catalogByCategory.get(category) ?? [])].sort((a, b) =>
      a.title.localeCompare(b.title, "en"),
    )
    const categoryChildren: PageTree.Item[] = []
    for (const entry of entries) {
      const existingItem = componentItemsBySlug.get(entry.name)
      if (existingItem) {
        categoryChildren.push(existingItem)
      }
    }

    orderedChildren.push({
      $id: `category-${category}`,
      type: "folder",
      name: `${EXTENDED_CATEGORY_LABELS[category]} ${entries.length}`,
      defaultOpen: true,
      children: categoryChildren,
    })
  }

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
    guides: guidesDocs.toFumadocsSource({ baseDir: "guides" }),
    packages: packagesDocs.toFumadocsSource({ baseDir: "packages" }),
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

export type DocsSource = typeof source
export type DocsPageRecord = ReturnType<DocsSource["getPages"]>[number]

const REGISTERED_SOURCE_KEY = Symbol.for("systheme:docs-source")
;(globalThis as Record<symbol, unknown>)[REGISTERED_SOURCE_KEY] = source

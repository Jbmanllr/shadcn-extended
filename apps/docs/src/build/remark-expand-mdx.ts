import { formatFencedCodeBlock } from "./markdown.ts"
import { replaceSource } from "fumadocs-core/mdx-plugins/stringifier"
import type { remarkAutoTypeTable } from "fumadocs-typescript"

import {
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_ITEMS_BY_NAME,
  type CatalogComponentEntry,
  type CatalogItemSummary,
} from "../.generated/catalog.ts"
import {
  REGISTRY_SOURCES,
  type RegistryItemSource,
} from "../.generated/sources.ts"
import { formatRegistryAddCommand } from "../lib/cli-command.ts"
import {
  getOwnRecordValue,
  manualCssBlocks,
  type HighlightedSourceFilePayload,
} from "../lib/catalog/installation.ts"
import { resolveTransitiveRegistryGraph } from "../../../../scripts/lib/registry-scan.mjs"
import {
  formatPackageInstallCommand,
  PACKAGE_MANAGERS,
} from "../shared/package-manager.ts"
import { highlightCodeToHtml } from "../lib/shiki-highlight.ts"
import { SITE_CONFIG, type SiteConfig } from "../lib/site-config.ts"
import {
  ALLOWLISTED_CUSTOM_TAGS,
  assertNoUnexpandedCustomTags,
  findUnexpandedCustomTags,
} from "./custom-mdx-tags.mjs"

export {
  ALLOWLISTED_CUSTOM_TAGS,
  assertNoUnexpandedCustomTags,
  findUnexpandedCustomTags,
}

type VFileLike = Parameters<typeof replaceSource>[0]
type MdastNode = Parameters<typeof replaceSource>[1]
type RemarkTransformer = ReturnType<typeof remarkAutoTypeTable>

interface EstreeLiteralNode {
  readonly type?: string | undefined
  readonly value?: unknown
}

interface EstreeExpressionNode extends EstreeLiteralNode {
  readonly elements?: readonly (EstreeLiteralNode | null)[] | undefined
}

interface MdxJsxAttributeExpressionValue {
  readonly type: "mdxJsxAttributeValueExpression"
  readonly value: string
  readonly data?: {
    readonly estree?: {
      readonly body?: ReadonlyArray<{
        readonly type?: string | undefined
        readonly expression?: EstreeExpressionNode | undefined
      }>
    }
  }
}

interface MdxJsxAttributeNode {
  type: "mdxJsxAttribute"
  name: string
  value?: string | MdxJsxAttributeExpressionValue | null | undefined
}

interface MdxJsxElementNode {
  type: "mdxJsxFlowElement" | "mdxJsxTextElement"
  name?: string | null | undefined
  attributes?: MdxJsxAttributeNode[] | undefined
  children?: MdastNode[] | undefined
}

interface WalkableContainer {
  children?: MdastNode[] | undefined
}

export interface RemarkExpandMdxOptions {
  readonly sources?: Readonly<Record<string, RegistryItemSource>> | undefined
  readonly catalogComponentsByName?:
    Readonly<Record<string, CatalogComponentEntry>> | undefined
  readonly catalogItems?: readonly CatalogItemSummary[] | undefined
  readonly siteConfig?: SiteConfig | undefined
  readonly highlightCode?:
    ((code: string, lang: string) => Promise<string>) | undefined
}

function findAttribute(node: MdxJsxElementNode, name: string) {
  return node.attributes?.find(
    (entry) => entry.type === "mdxJsxAttribute" && entry.name === name,
  )
}

function attributeExpression(
  node: MdxJsxElementNode,
  name: string,
): EstreeExpressionNode | undefined {
  const value = findAttribute(node, name)?.value
  if (typeof value === "string") return { type: "Literal", value }
  return value?.data?.estree?.body?.[0]?.expression
}

function getStringAttribute(node: MdxJsxElementNode, name: string) {
  const expr = attributeExpression(node, name)
  return expr?.type === "Literal" && typeof expr.value === "string"
    ? expr.value
    : undefined
}

function getStringArrayAttribute(
  node: MdxJsxElementNode,
  name: string,
): readonly string[] | undefined {
  const expr = attributeExpression(node, name)
  if (expr?.type === "ArrayExpression" && Array.isArray(expr.elements)) {
    const out: string[] = []
    for (const element of expr.elements) {
      if (element?.type === "Literal" && typeof element.value === "string") {
        out.push(element.value)
      }
    }
    return out
  }
  return undefined
}

function upsertStringAttribute(
  node: MdxJsxElementNode,
  name: string,
  value: string,
): void {
  const attrs = (node.attributes ??= [])
  const existing = findAttribute(node, name)
  if (existing) {
    existing.value = value
    return
  }
  attrs.push({
    type: "mdxJsxAttribute",
    name,
    value,
  })
}

function inferCodeLang(filePath: string): string {
  if (filePath.endsWith(".tsx")) {
    return "tsx"
  }
  if (filePath.endsWith(".ts") || filePath.endsWith(".mts")) {
    return "ts"
  }
  if (filePath.endsWith(".css")) {
    return "css"
  }
  if (filePath.endsWith(".json") || filePath.endsWith(".jsonc")) {
    return "json"
  }
  return "tsx"
}

function resolvePrimarySourceFile(item: RegistryItemSource) {
  const preferredSuffix = `/${item.name}.tsx`
  return (
    item.files.find((file) => file.path.endsWith(preferredSuffix)) ??
    item.files[0]
  )
}

function readFrontmatterRelated(file: VFileLike): readonly string[] {
  const data = file.data as
    { readonly frontmatter?: { readonly related?: unknown } } | undefined
  const raw = data?.frontmatter?.related
  if (!Array.isArray(raw)) {
    return []
  }
  return raw.filter((item): item is string => typeof item === "string")
}

function collectNodes(root: MdastNode): MdxJsxElementNode[] {
  const collected: MdxJsxElementNode[] = []
  const visit = (node: MdastNode) => {
    const asAny = node as unknown as MdxJsxElementNode & WalkableContainer
    if (
      (asAny.type === "mdxJsxFlowElement" ||
        asAny.type === "mdxJsxTextElement") &&
      typeof asAny.name === "string"
    ) {
      collected.push(asAny)
    }
    if (Array.isArray(asAny.children)) {
      for (const child of asAny.children) {
        visit(child)
      }
    }
  }
  visit(root)
  return collected
}

interface PageSourcePreparer {
  readonly highlight: (code: string, lang: string) => Promise<string>
  readonly highlightItemFilesJson: (item: RegistryItemSource) => Promise<string>
  readonly formatFencedBlock: (code: string, lang: string) => string
  readonly renderFilesMarkdown: (item: RegistryItemSource) => string
}

function createPageSourcePreparer(
  highlightCode: (code: string, lang: string) => Promise<string>,
): PageSourcePreparer {
  const highlightPromises = new Map<string, Promise<string>>()
  const itemFilesJsonPromises = new Map<RegistryItemSource, Promise<string>>()
  const fencedBlocks = new Map<string, string>()
  const itemMarkdowns = new Map<RegistryItemSource, string>()

  const highlight = (code: string, lang: string): Promise<string> => {
    const key = `${lang}\0${code}`
    const existing = highlightPromises.get(key)
    if (existing) {
      return existing
    }
    let pending: Promise<string>
    try {
      pending = Promise.resolve(highlightCode(code, lang))
    } catch (error) {
      return Promise.reject(error)
    }
    const tracked = pending.catch((error: unknown) => {
      if (highlightPromises.get(key) === tracked) {
        highlightPromises.delete(key)
      }
      throw error
    })
    highlightPromises.set(key, tracked)
    return tracked
  }

  const highlightItemFilesJson = (
    item: RegistryItemSource,
  ): Promise<string> => {
    const existing = itemFilesJsonPromises.get(item)
    if (existing) {
      return existing
    }
    const pending = Promise.all(
      item.files.map(async (file): Promise<HighlightedSourceFilePayload> => {
        const lang = inferCodeLang(file.path)
        const highlightedHtml = await highlight(file.content, lang)
        return {
          path: file.path,
          ...(file.target ? { target: file.target } : {}),
          code: file.content,
          highlightedHtml,
        }
      }),
    ).then((files) => JSON.stringify(files))

    const tracked = pending.catch((error: unknown) => {
      if (itemFilesJsonPromises.get(item) === tracked) {
        itemFilesJsonPromises.delete(item)
      }
      throw error
    })
    itemFilesJsonPromises.set(item, tracked)
    return tracked
  }

  const formatFencedBlock = (code: string, lang: string): string => {
    const key = `${lang}\0${code}`
    const existing = fencedBlocks.get(key)
    if (existing !== undefined) {
      return existing
    }
    const formatted = formatFencedCodeBlock(code, lang)
    fencedBlocks.set(key, formatted)
    return formatted
  }

  const renderFilesMarkdown = (item: RegistryItemSource): string => {
    const existing = itemMarkdowns.get(item)
    if (existing !== undefined) {
      return existing
    }
    const markdown = item.files
      .map((file) => {
        const label = file.target ?? file.path
        const lang = inferCodeLang(file.path)
        return `**\`${label}\`**\n\n${formatFencedBlock(file.content, lang)}`
      })
      .join("\n\n")
    itemMarkdowns.set(item, markdown)
    return markdown
  }

  return {
    highlight,
    highlightItemFilesJson,
    formatFencedBlock,
    renderFilesMarkdown,
  }
}

function resolvePreviewDemoSource(
  sources: Readonly<Record<string, RegistryItemSource>>,
  rawName: string,
): {
  readonly demoSlug: string
  readonly item: RegistryItemSource | undefined
} {
  const demoSlug = rawName.endsWith("-demo") ? rawName : `${rawName}-demo`
  const byDemoSlug = getOwnRecordValue(sources, demoSlug)
  if (byDemoSlug?.type === "registry:component") {
    return { demoSlug, item: byDemoSlug }
  }
  if (demoSlug !== rawName) {
    const byRawName = getOwnRecordValue(sources, rawName)
    if (byRawName?.type === "registry:component") {
      return { demoSlug, item: byRawName }
    }
  }
  return { demoSlug, item: undefined }
}

function getFileLabel(file: VFileLike): string {
  const candidate = (file as { readonly path?: unknown } | undefined)?.path
  return typeof candidate === "string" && candidate.length > 0
    ? candidate
    : "<unknown MDX file>"
}

export function remarkExpandMdx(
  options: RemarkExpandMdxOptions = {},
): RemarkTransformer {
  const sources = options.sources ?? REGISTRY_SOURCES
  const componentsByName =
    options.catalogComponentsByName ?? CATALOG_COMPONENTS_BY_NAME
  const itemsByName = options.catalogItems
    ? Object.fromEntries(options.catalogItems.map((item) => [item.name, item]))
    : CATALOG_ITEMS_BY_NAME
  const siteConfig = options.siteConfig ?? SITE_CONFIG
  const highlightCode = options.highlightCode ?? highlightCodeToHtml

  // Only callers supplying incomplete catalogs need to traverse raw sources.
  let sourceGraph:
    Map<string, CatalogItemSummary | RegistryItemSource> | undefined
  function sourceDependencies(itemName: string) {
    sourceGraph ??= new Map<string, CatalogItemSummary | RegistryItemSource>([
      ...Object.entries(sources),
      ...Object.entries(itemsByName),
    ])
    return resolveTransitiveRegistryGraph(itemName, sourceGraph, {
      publishedSite: siteConfig,
      includeSourceSpecifiers: false,
    })
  }

  return async (tree, file) => {
    const fileLabel = getFileLabel(file)
    const preparer = createPageSourcePreparer(highlightCode)
    const jsxNodes = collectNodes(tree as unknown as MdastNode)
    const tasks: Promise<void>[] = []

    for (const node of jsxNodes) {
      const tagName = node.name
      if (tagName === "ComponentPreview") {
        tasks.push(
          (async () => {
            const rawName = getStringAttribute(node, "name")
            if (!rawName) {
              throw new Error(
                `[remark-expand-mdx] <ComponentPreview> is missing a required "name" attribute in ${fileLabel}.`,
              )
            }
            const { demoSlug, item } = resolvePreviewDemoSource(
              sources,
              rawName,
            )
            if (!item) {
              throw new Error(
                `[remark-expand-mdx] Missing preview demo "${rawName}" (resolved "${demoSlug}") in ${fileLabel}.`,
              )
            }
            const primaryFile = resolvePrimarySourceFile(item)
            if (!primaryFile) {
              throw new Error(
                `[remark-expand-mdx] Preview demo "${item.name}" has no source files in ${fileLabel}.`,
              )
            }
            const lang = inferCodeLang(primaryFile.path)
            if (getStringAttribute(node, "code") === undefined) {
              upsertStringAttribute(node, "code", primaryFile.content)
            }
            if (getStringAttribute(node, "highlightedHtml") === undefined) {
              const html = await preparer.highlight(primaryFile.content, lang)
              upsertStringAttribute(node, "highlightedHtml", html)
            }
            replaceSource(
              file,
              node as unknown as MdastNode,
              preparer.formatFencedBlock(primaryFile.content, lang),
            )
          })(),
        )
        continue
      }

      if (tagName === "ComponentSource") {
        tasks.push(
          (async () => {
            const itemName = getStringAttribute(node, "name")
            if (!itemName) {
              throw new Error(
                `[remark-expand-mdx] <ComponentSource> is missing a required "name" attribute in ${fileLabel}.`,
              )
            }
            const item = getOwnRecordValue(sources, itemName)
            if (!item) {
              throw new Error(
                `[remark-expand-mdx] Missing component source "${itemName}" in ${fileLabel}.`,
              )
            }
            if (item.files.length === 0) {
              throw new Error(
                `[remark-expand-mdx] Component source "${itemName}" has no source files in ${fileLabel}.`,
              )
            }
            if (getStringAttribute(node, "filesJson") === undefined) {
              const filesJson = await preparer.highlightItemFilesJson(item)
              upsertStringAttribute(node, "filesJson", filesJson)
            }
            replaceSource(
              file,
              node as unknown as MdastNode,
              preparer.renderFilesMarkdown(item),
            )
          })(),
        )
        continue
      }

      if (tagName === "InstallTabs") {
        tasks.push(
          (async () => {
            const pkgName = getStringAttribute(node, "package")
            const itemName = getStringAttribute(node, "name")

            if (pkgName) {
              const cmds = PACKAGE_MANAGERS.map((pm) =>
                formatPackageInstallCommand(pkgName, pm),
              ).join("\n")
              replaceSource(
                file,
                node as unknown as MdastNode,
                preparer.formatFencedBlock(cmds, "bash"),
              )
              return
            }

            if (!itemName) {
              throw new Error(
                `[remark-expand-mdx] <InstallTabs> requires either a "name" or "package" attribute in ${fileLabel}.`,
              )
            }
            const item = getOwnRecordValue(sources, itemName)
            const catalogSummary = getOwnRecordValue(itemsByName, itemName)

            if (!item && !catalogSummary) {
              throw new Error(
                `[remark-expand-mdx] Invalid InstallTabs target "${itemName}" in ${fileLabel}: not found in registry sources or catalog items.`,
              )
            }

            if (
              item &&
              getStringAttribute(node, "sourceFilesJson") === undefined
            ) {
              const sourceFilesJson =
                await preparer.highlightItemFilesJson(item)
              upsertStringAttribute(node, "sourceFilesJson", sourceFilesJson)
            }

            const sections: string[] = [
              preparer.formatFencedBlock(
                formatRegistryAddCommand(itemName, "pnpm", {}, siteConfig),
                "bash",
              ),
            ]

            const resolvedDeps =
              getOwnRecordValue(componentsByName, itemName) ??
              catalogSummary ??
              sourceDependencies(itemName)
            const npmDeps = resolvedDeps.npmDependencies
            const hostDeps = resolvedDeps.hostDependencies
            const internalDeps = resolvedDeps.internalDependencies

            if (
              npmDeps.length > 0 ||
              hostDeps.length > 0 ||
              internalDeps.length > 0
            ) {
              const prereqLines: string[] = ["### Manual Prerequisites", ""]
              if (npmDeps.length > 0) {
                prereqLines.push(
                  `- npm dependencies: ${npmDeps.map((dep) => `\`${dep}\``).join(", ")}`,
                )
              }
              if (hostDeps.length > 0) {
                prereqLines.push(
                  `- host shadcn/ui primitives: ${hostDeps.map((dep) => `\`${dep}\``).join(", ")}`,
                )
              }
              if (internalDeps.length > 0) {
                prereqLines.push(
                  `- internal registry items: ${internalDeps.map((dep) => `\`${dep}\``).join(", ")}`,
                )
              }
              sections.push(prereqLines.join("\n"))
            }

            const cssBlocks = manualCssBlocks(
              itemName,
              internalDeps,
              itemsByName,
              sources,
            )

            if (
              cssBlocks.length > 0 &&
              getStringAttribute(node, "cssBlocksJson") === undefined
            ) {
              upsertStringAttribute(
                node,
                "cssBlocksJson",
                JSON.stringify(cssBlocks),
              )
            }

            if (cssBlocks.length > 0) {
              const cssMarkdown = cssBlocks
                .map(
                  (block) =>
                    `**\`${block.name}\` (global CSS)**\n\n${preparer.formatFencedBlock(block.css, "css")}`,
                )
                .join("\n\n")
              sections.push("### Manual CSS", cssMarkdown)
            }

            if (item && item.files.length > 0) {
              sections.push(
                "### Manual Source",
                "",
                preparer.renderFilesMarkdown(item),
              )
            }

            replaceSource(
              file,
              node as unknown as MdastNode,
              sections.join("\n\n"),
            )
          })(),
        )
        continue
      }

      if (tagName === "RelatedComponents") {
        tasks.push(
          (async () => {
            const explicitNames = getStringArrayAttribute(node, "names")
            const resolvedNames =
              explicitNames && explicitNames.length > 0
                ? explicitNames
                : readFrontmatterRelated(file)

            const lines = resolvedNames.map((slug) => {
              const entry = getOwnRecordValue(componentsByName, slug)
              if (!entry) {
                throw new Error(
                  `[remark-expand-mdx] Invalid RelatedComponents slug "${slug}" in ${fileLabel}: not found in extended UI catalog.`,
                )
              }
              const desc = entry.description ? ` — ${entry.description}` : ""
              return `- [${entry.title}](/docs/components/${slug})${desc}`
            })

            if (
              resolvedNames.length > 0 &&
              getStringAttribute(node, "namesJson") === undefined
            ) {
              upsertStringAttribute(
                node,
                "namesJson",
                JSON.stringify(resolvedNames),
              )
            }

            replaceSource(file, node as unknown as MdastNode, lines.join("\n"))
          })(),
        )
      }
    }

    await Promise.all(tasks)
  }
}

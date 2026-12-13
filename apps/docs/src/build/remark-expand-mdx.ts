import { replaceSource } from "fumadocs-core/mdx-plugins/stringifier"
import type { remarkAutoTypeTable } from "fumadocs-typescript"

import {
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_ITEMS,
  type CatalogComponentEntry,
  type CatalogItemSummary,
} from "../.generated/catalog.ts"
import {
  REGISTRY_SOURCES,
  type RegistryItemSource,
} from "../.generated/sources.ts"
import {
  formatRegistryAddCommand,
  formatRegistryCssTree,
  type RegistryCssTree,
  type RegistryGraphItemLike,
  resolveRegistryItemDependencies,
} from "../lib/cli-command.ts"
import {
  formatPackageInstallCommand,
  PACKAGE_MANAGERS,
} from "../families/package-manager.ts"
import { highlightCodeToHtml } from "../lib/filtered-type-table.ts"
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

interface EstreeExpressionNode {
  readonly type?: string | undefined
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

export interface HighlightedSourceFilePayload {
  readonly path: string
  readonly target?: string | undefined
  readonly code: string
  readonly highlightedHtml: string
}

export interface ManualCssBlockPayload {
  readonly name: string
  readonly css: string
}

export type RegistryItemSourceWithCss = RegistryItemSource & {
  readonly css?: RegistryCssTree | undefined
}

export interface RemarkExpandMdxOptions {
  readonly sources?:
    Readonly<Record<string, RegistryItemSourceWithCss>> | undefined
  readonly catalogComponentsByName?:
    Readonly<Record<string, CatalogComponentEntry>> | undefined
  readonly catalogItems?: readonly CatalogItemSummary[] | undefined
  readonly siteConfig?: SiteConfig | undefined
  readonly highlightCode?:
    ((code: string, lang: string) => Promise<string>) | undefined
}

function getStringAttribute(
  node: MdxJsxElementNode,
  attrName: string,
): string | undefined {
  const attr = node.attributes?.find(
    (entry) => entry.type === "mdxJsxAttribute" && entry.name === attrName,
  )
  if (!attr) {
    return undefined
  }
  if (typeof attr.value === "string") {
    return attr.value
  }
  if (
    attr.value &&
    typeof attr.value === "object" &&
    attr.value.type === "mdxJsxAttributeValueExpression"
  ) {
    const stmt = attr.value.data?.estree?.body?.[0]
    const expr = stmt?.expression as EstreeLiteralNode | undefined
    if (expr?.type === "Literal" && typeof expr.value === "string") {
      return expr.value
    }
  }
  return undefined
}

function getStringArrayAttribute(
  node: MdxJsxElementNode,
  attrName: string,
): readonly string[] | undefined {
  const attr = node.attributes?.find(
    (entry) => entry.type === "mdxJsxAttribute" && entry.name === attrName,
  )
  if (!attr || !attr.value || typeof attr.value !== "object") {
    return undefined
  }
  const stmt = attr.value.data?.estree?.body?.[0]
  const expr = stmt?.expression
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
  const existing = attrs.find(
    (attr) => attr.type === "mdxJsxAttribute" && attr.name === name,
  )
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

function formatFencedCodeBlock(code: string, lang: string): string {
  const trimmed = code.replace(/\s+$/, "")
  let fence = "```"
  while (trimmed.includes(fence)) {
    fence += "`"
  }
  return `${fence}${lang}\n${trimmed}\n${fence}`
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

async function highlightItemFiles(
  item: RegistryItemSource,
  highlightCode: (code: string, lang: string) => Promise<string>,
): Promise<readonly HighlightedSourceFilePayload[]> {
  return Promise.all(
    item.files.map(async (file) => {
      const lang = inferCodeLang(file.path)
      const highlightedHtml = await highlightCode(file.content, lang)
      return {
        path: file.path,
        ...(file.target ? { target: file.target } : {}),
        code: file.content,
        highlightedHtml,
      }
    }),
  )
}

function renderFilesMarkdown(item: RegistryItemSource): string {
  return item.files
    .map((file) => {
      const label = file.target ?? file.path
      const lang = inferCodeLang(file.path)
      return `**\`${label}\`**\n\n${formatFencedCodeBlock(file.content, lang)}`
    })
    .join("\n\n")
}

function getOwnRecordValue<T>(
  record: Readonly<Record<string, T>>,
  key: string,
): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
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
  const catalogItems = options.catalogItems ?? CATALOG_ITEMS
  const siteConfig = options.siteConfig ?? SITE_CONFIG
  const highlightCode = options.highlightCode ?? highlightCodeToHtml

  const itemsByName = new Map(catalogItems.map((item) => [item.name, item]))

  return async (tree, file) => {
    const fileLabel = getFileLabel(file)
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
              const html = await highlightCode(primaryFile.content, lang)
              upsertStringAttribute(node, "highlightedHtml", html)
            }
            replaceSource(
              file,
              node as unknown as MdastNode,
              formatFencedCodeBlock(primaryFile.content, lang),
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
              const highlighted = await highlightItemFiles(item, highlightCode)
              upsertStringAttribute(
                node,
                "filesJson",
                JSON.stringify(highlighted),
              )
            }
            replaceSource(
              file,
              node as unknown as MdastNode,
              renderFilesMarkdown(item),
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
                formatFencedCodeBlock(cmds, "bash"),
              )
              return
            }

            if (!itemName) {
              throw new Error(
                `[remark-expand-mdx] <InstallTabs> requires either a "name" or "package" attribute in ${fileLabel}.`,
              )
            }
            const item = getOwnRecordValue(sources, itemName)
            const catalogSummary = itemsByName.get(itemName)

            if (!item && !catalogSummary) {
              throw new Error(
                `[remark-expand-mdx] Invalid InstallTabs target "${itemName}" in ${fileLabel}: not found in registry sources or catalog items.`,
              )
            }

            if (
              item &&
              getStringAttribute(node, "sourceFilesJson") === undefined
            ) {
              const highlighted = await highlightItemFiles(item, highlightCode)
              upsertStringAttribute(
                node,
                "sourceFilesJson",
                JSON.stringify(highlighted),
              )
            }

            const sections: string[] = [
              formatFencedCodeBlock(
                formatRegistryAddCommand(itemName, "pnpm", {}, siteConfig),
                "bash",
              ),
            ]

            const resolvedDeps = resolveRegistryItemDependencies(
              itemName,
              catalogItems as readonly RegistryGraphItemLike[],
              componentsByName,
              sources as Readonly<Record<string, RegistryGraphItemLike>>,
            )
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

            const cssBlocks: ManualCssBlockPayload[] = []
            for (const depOrSelf of [...internalDeps, itemName]) {
              const depSource = getOwnRecordValue(sources, depOrSelf) as
                | (RegistryItemSource & {
                    readonly css?: Readonly<Record<string, unknown>> | undefined
                  })
                | undefined
              const depSummary = itemsByName.get(depOrSelf) as
                RegistryGraphItemLike | undefined
              const cssText = formatRegistryCssTree(
                depSource?.css ?? depSummary?.css,
              )
              if (cssText.length > 0) {
                cssBlocks.push({ name: depOrSelf, css: cssText })
              }
            }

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
                    `**\`${block.name}\` (global CSS)**\n\n${formatFencedCodeBlock(block.css, "css")}`,
                )
                .join("\n\n")
              sections.push("### Manual CSS", cssMarkdown)
            }

            if (item && item.files.length > 0) {
              sections.push("### Manual Source", "", renderFilesMarkdown(item))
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

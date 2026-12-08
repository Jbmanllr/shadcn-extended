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
  formatPackageInstallCommand,
  formatRegistryAddCommand,
  PACKAGE_MANAGERS,
} from "../lib/cli-command.ts"
import { highlightCodeToHtml } from "../lib/filtered-type-table.ts"
import { SITE_CONFIG, type SiteConfig } from "../lib/site-config.ts"

type VFileLike = Parameters<typeof replaceSource>[0]
type MdastNode = Parameters<typeof replaceSource>[1]
type RemarkTransformer = ReturnType<typeof remarkAutoTypeTable>

export const ALLOWLISTED_CUSTOM_TAGS = [
  "ComponentPreview",
  "InstallTabs",
  "ComponentSource",
  "auto-type-table",
  "RelatedComponents",
] as const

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

export interface RemarkExpandMdxOptions {
  readonly sources?: Readonly<Record<string, RegistryItemSource>> | undefined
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
    const jsxNodes = collectNodes(tree as unknown as MdastNode)
    const tasks: Promise<void>[] = []

    for (const node of jsxNodes) {
      const tagName = node.name
      if (tagName === "ComponentPreview") {
        tasks.push(
          (async () => {
            const rawName = getStringAttribute(node, "name")
            if (!rawName) {
              return
            }
            const item =
              sources[rawName] ??
              sources[rawName.endsWith("-demo") ? rawName : `${rawName}-demo`]
            if (!item) {
              replaceSource(
                file,
                node as unknown as MdastNode,
                `<!-- Missing demo source: ${rawName} -->`,
              )
              return
            }
            const primaryFile = resolvePrimarySourceFile(item)
            if (!primaryFile) {
              replaceSource(file, node as unknown as MdastNode, "")
              return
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
              return
            }
            const item = sources[itemName]
            if (!item) {
              replaceSource(
                file,
                node as unknown as MdastNode,
                `<!-- Missing source item: ${itemName} -->`,
              )
              return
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
              return
            }
            const item = sources[itemName]
            const catalogEntry = componentsByName[itemName]
            const catalogSummary = itemsByName.get(itemName)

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

            const npmDeps =
              catalogEntry?.npmDependencies ??
              catalogSummary?.dependencies ??
              item?.dependencies ??
              []
            const hostDeps = catalogEntry?.hostDependencies ?? []

            if (npmDeps.length > 0 || hostDeps.length > 0) {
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
              sections.push(prereqLines.join("\n"))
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
        const explicitNames = getStringArrayAttribute(node, "names")
        const resolvedNames =
          explicitNames && explicitNames.length > 0
            ? explicitNames
            : readFrontmatterRelated(file)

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

        const lines = resolvedNames.map((slug) => {
          const entry = componentsByName[slug]
          const title = entry?.title ?? slug
          const desc = entry?.description ? ` — ${entry.description}` : ""
          return `- [${title}](/docs/components/${slug})${desc}`
        })

        replaceSource(file, node as unknown as MdastNode, lines.join("\n"))
      }
    }

    await Promise.all(tasks)
  }
}

export function findUnexpandedCustomTags(markdown: string): readonly string[] {
  const found: string[] = []
  const lines = markdown.split("\n")
  let inFence = false
  let fenceChar = ""
  let fenceLength = 0

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const rawLine = lines[lineIdx] ?? ""
    const trimmedStart = rawLine.trimStart()

    if (trimmedStart.startsWith("```") || trimmedStart.startsWith("~~~")) {
      const markerChar = trimmedStart[0] ?? "`"
      let count = 0
      while (trimmedStart[count] === markerChar) {
        count += 1
      }
      const rest = trimmedStart.slice(count).trim()
      if (!inFence) {
        if (markerChar !== "`" || !rest.includes("`")) {
          inFence = true
          fenceChar = markerChar
          fenceLength = count
          continue
        }
      } else if (
        markerChar === fenceChar &&
        count >= fenceLength &&
        rest.length === 0
      ) {
        inFence = false
        fenceChar = ""
        fenceLength = 0
        continue
      }
    }

    if (inFence) {
      continue
    }

    // Strip inline backtick spans before checking for unexpanded JSX tags.
    let outsideInlineCode = ""
    let i = 0
    while (i < rawLine.length) {
      if (rawLine[i] === "`") {
        let ticks = 1
        while (rawLine[i + ticks] === "`") {
          ticks += 1
        }
        const closeIdx = rawLine.indexOf("`".repeat(ticks), i + ticks)
        if (closeIdx >= 0) {
          i = closeIdx + ticks
          continue
        }
      }
      outsideInlineCode += rawLine[i]
      i += 1
    }

    for (const tagName of ALLOWLISTED_CUSTOM_TAGS) {
      const needle = `<${tagName}`
      let pos = outsideInlineCode.indexOf(needle)
      while (pos >= 0) {
        const nextChar = outsideInlineCode[pos + needle.length] ?? ""
        if (
          nextChar === "" ||
          nextChar === " " ||
          nextChar === "\t" ||
          nextChar === "/" ||
          nextChar === ">"
        ) {
          found.push(`line ${lineIdx + 1}: <${tagName}>`)
        }
        pos = outsideInlineCode.indexOf(needle, pos + needle.length)
      }
    }
  }

  return found
}

export function assertNoUnexpandedCustomTags(
  markdown: string,
  contextLabel: string,
): void {
  const unexpanded = findUnexpandedCustomTags(markdown)
  if (unexpanded.length > 0) {
    throw new Error(
      `Unexpanded custom MDX tag(s) detected in ${contextLabel}: ${unexpanded.join(", ")}`,
    )
  }
}

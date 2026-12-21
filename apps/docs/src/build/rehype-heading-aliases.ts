import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import type { rehypeHeading } from "fumadocs-core/mdx-plugins"

import { normalizeRoutePath } from "./redirects-audit.ts"

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_DOCS_APP_DIR = path.resolve(BUILD_DIR, "../..")
export const DEFAULT_REPO_ROOT_DIR = path.resolve(DEFAULT_DOCS_APP_DIR, "../..")
export const DEFAULT_DOCS_CONTENT_DIR = path.join(DEFAULT_REPO_ROOT_DIR, "docs")
export const DEFAULT_HEADING_ALIASES_PATH = path.join(
  DEFAULT_DOCS_APP_DIR,
  "heading-aliases.json",
)

const HEADING_TAGS: ReadonlySet<string> = new Set([
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
])

export type RouteHeadingAliases = Readonly<Record<string, string | null>>
export type HeadingAliasesRegistry = Readonly<
  Record<string, RouteHeadingAliases>
>

export interface ValidateHeadingAliasesOptions {
  readonly checkCollisions?: boolean | undefined
}

export interface ValidateHeadingAliasesResult {
  readonly ok: boolean
  readonly errors: readonly string[]
}

export interface RehypeHeadingAliasesOptions {
  readonly aliases?: HeadingAliasesRegistry | undefined
  readonly aliasesPath?: string | undefined
  readonly docsDir?: string | undefined
}

type RehypeTransformer = ReturnType<typeof rehypeHeading>

interface HastSpanElement {
  type: "element"
  tagName: "span"
  properties: {
    id: string
    ariaHidden: "true"
    className: string[]
  }
  children: never[]
}

interface HastLikeNode {
  type?: unknown
  tagName?: unknown
  properties?: Record<string, unknown> | undefined
  attributes?: readonly unknown[] | undefined
  children?: unknown[] | undefined
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function isValidAnchorId(value: string): boolean {
  return (
    value.length > 0 &&
    value === value.trim() &&
    !value.startsWith("#") &&
    !/\s/.test(value)
  )
}

export function mdxFilePathToDocRoute(
  docsDir: string,
  filePath: string | undefined,
  cwd?: string,
): string | null {
  if (!filePath || filePath.trim().length === 0) {
    return null
  }
  const absDocsDir = path.resolve(docsDir)
  const absFilePath = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(cwd ?? process.cwd(), filePath)
  const rel = path.relative(absDocsDir, absFilePath)
  if (
    rel.length === 0 ||
    rel === ".." ||
    rel.startsWith(`..${path.sep}`) ||
    path.isAbsolute(rel)
  ) {
    return null
  }

  const relPosix = rel.split(path.sep).join("/")
  if (!relPosix.endsWith(".mdx")) {
    return null
  }

  const withoutExt = relPosix.slice(0, -".mdx".length)
  if (withoutExt === "index") {
    return "/docs"
  }
  if (withoutExt.endsWith("/index")) {
    return normalizeRoutePath(`/docs/${withoutExt.slice(0, -"/index".length)}`)
  }
  return normalizeRoutePath(`/docs/${withoutExt}`)
}

export function readHeadingAliases(
  filePath: string = DEFAULT_HEADING_ALIASES_PATH,
): HeadingAliasesRegistry {
  const raw = fs.readFileSync(filePath, "utf8")
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (cause) {
    throw new Error(`Invalid JSON in heading aliases file ${filePath}`, {
      cause,
    })
  }
  if (!isPlainObject(parsed)) {
    throw new Error(
      `Heading aliases file ${filePath} must contain a JSON object mapping routes to anchor alias maps`,
    )
  }

  const registry: Record<string, Record<string, string | null>> = {}
  for (const [rawRoute, rawRouteMap] of Object.entries(parsed)) {
    if (!rawRoute.startsWith("/")) {
      throw new Error(
        `Heading aliases file ${filePath}: route key "${rawRoute}" must start with "/"`,
      )
    }
    if (!isPlainObject(rawRouteMap)) {
      throw new Error(
        `Heading aliases file ${filePath}: entry for "${rawRoute}" must be an object`,
      )
    }
    const route = normalizeRoutePath(rawRoute)
    const normalizedMap: Record<string, string | null> = {}
    for (const [aliasId, targetId] of Object.entries(rawRouteMap)) {
      if (targetId !== null && typeof targetId !== "string") {
        throw new Error(
          `Heading aliases file ${filePath}: target for "${route}#${aliasId}" must be a heading ID string or null`,
        )
      }
      normalizedMap[aliasId] = targetId
    }
    registry[route] = normalizedMap
  }
  return registry
}

export function validateHeadingAliases(
  aliases: HeadingAliasesRegistry,
  authoredAnchorsByRoute: Readonly<Record<string, readonly string[]>>,
  options: ValidateHeadingAliasesOptions = {},
): ValidateHeadingAliasesResult {
  const checkCollisions = options.checkCollisions ?? true
  const errors: string[] = []

  for (const [rawRoute, routeAliases] of Object.entries(aliases)) {
    const route = normalizeRoutePath(rawRoute)
    if (!Object.hasOwn(authoredAnchorsByRoute, route)) {
      errors.push(
        `Heading alias route "${route}" does not exist in current published routes`,
      )
      continue
    }

    const authoredAnchors = new Set(authoredAnchorsByRoute[route] ?? [])
    const aliasKeys = new Set(Object.keys(routeAliases))

    for (const [aliasId, targetId] of Object.entries(routeAliases)) {
      if (!isValidAnchorId(aliasId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" has invalid anchor ID "${aliasId}"`,
        )
        continue
      }

      if (checkCollisions && authoredAnchors.has(aliasId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" collides with an existing authored heading ID`,
        )
      }

      if (targetId === null) {
        continue
      }

      if (!isValidAnchorId(targetId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" has invalid target ID "${targetId}"`,
        )
        continue
      }

      if (targetId === aliasId) {
        errors.push(
          `Heading alias "${route}#${aliasId}" cannot alias to itself`,
        )
        continue
      }

      if (aliasKeys.has(targetId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" targets another alias "${targetId}" instead of a canonical heading`,
        )
        continue
      }

      if (!authoredAnchors.has(targetId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" targets missing heading "${route}#${targetId}"`,
        )
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  }
}

function createAliasSpanNode(aliasId: string): HastSpanElement {
  return {
    type: "element",
    tagName: "span",
    properties: {
      id: aliasId,
      ariaHidden: "true",
      className: ["sr-only", "scroll-m-28"],
    },
    children: [],
  }
}

function readJsxStringId(attributes: readonly unknown[]): string | null {
  for (const attr of attributes) {
    if (
      isPlainObject(attr) &&
      attr.type === "mdxJsxAttribute" &&
      attr.name === "id" &&
      typeof attr.value === "string" &&
      attr.value.length > 0
    ) {
      return attr.value
    }
  }
  return null
}

function collectExistingIds(root: unknown): Set<string> {
  const ids = new Set<string>()
  const visit = (node: unknown) => {
    if (!isPlainObject(node)) {
      return
    }
    const hastNode = node as HastLikeNode
    if (
      hastNode.type === "element" &&
      isPlainObject(hastNode.properties) &&
      typeof hastNode.properties.id === "string" &&
      hastNode.properties.id.length > 0
    ) {
      ids.add(hastNode.properties.id)
    } else if (
      (hastNode.type === "mdxJsxFlowElement" ||
        hastNode.type === "mdxJsxTextElement") &&
      Array.isArray(hastNode.attributes)
    ) {
      const jsxId = readJsxStringId(hastNode.attributes)
      if (jsxId !== null) {
        ids.add(jsxId)
      }
    }

    if (Array.isArray(hastNode.children)) {
      for (const child of hastNode.children) {
        visit(child)
      }
    }
  }
  visit(root)
  return ids
}

function injectAliasesIntoHeadings(
  root: unknown,
  aliasesByTargetId: ReadonlyMap<string, readonly string[]>,
  existingIds: Set<string>,
): void {
  const visit = (node: unknown) => {
    if (!isPlainObject(node)) {
      return
    }
    const hastNode = node as HastLikeNode
    if (
      hastNode.type === "element" &&
      typeof hastNode.tagName === "string" &&
      HEADING_TAGS.has(hastNode.tagName) &&
      isPlainObject(hastNode.properties) &&
      typeof hastNode.properties.id === "string"
    ) {
      const aliasIds = aliasesByTargetId.get(hastNode.properties.id)
      if (aliasIds && aliasIds.length > 0) {
        const spansToPrepend: HastSpanElement[] = []
        for (const aliasId of aliasIds) {
          if (!existingIds.has(aliasId)) {
            spansToPrepend.push(createAliasSpanNode(aliasId))
            existingIds.add(aliasId)
          }
        }
        if (spansToPrepend.length > 0) {
          hastNode.children = [...spansToPrepend, ...(hastNode.children ?? [])]
        }
      }
      return
    }

    if (Array.isArray(hastNode.children)) {
      for (const child of hastNode.children) {
        visit(child)
      }
    }
  }
  visit(root)
}

export function rehypeHeadingAliases(
  options: RehypeHeadingAliasesOptions = {},
): RehypeTransformer {
  const docsDir = options.docsDir ?? DEFAULT_DOCS_CONTENT_DIR
  const aliases =
    options.aliases ??
    readHeadingAliases(options.aliasesPath ?? DEFAULT_HEADING_ALIASES_PATH)

  return (tree, file) => {
    const filePath = typeof file?.path === "string" ? file.path : undefined
    const fileCwd = typeof file?.cwd === "string" ? file.cwd : undefined
    const route = mdxFilePathToDocRoute(docsDir, filePath, fileCwd)
    if (!route || !Object.hasOwn(aliases, route)) {
      return
    }

    const routeAliases = aliases[route]
    if (!routeAliases) {
      return
    }

    const aliasesByTargetId = new Map<string, string[]>()
    const rootAliases: string[] = []

    for (const [aliasId, targetId] of Object.entries(routeAliases)) {
      if (!isValidAnchorId(aliasId)) {
        continue
      }
      if (targetId === null) {
        rootAliases.push(aliasId)
      } else if (isValidAnchorId(targetId)) {
        const list = aliasesByTargetId.get(targetId) ?? []
        list.push(aliasId)
        aliasesByTargetId.set(targetId, list)
      }
    }

    if (aliasesByTargetId.size === 0 && rootAliases.length === 0) {
      return
    }

    for (const list of aliasesByTargetId.values()) {
      list.sort((a, b) => a.localeCompare(b, "en"))
    }
    rootAliases.sort((a, b) => a.localeCompare(b, "en"))

    const existingIds = collectExistingIds(tree)

    if (aliasesByTargetId.size > 0) {
      injectAliasesIntoHeadings(tree, aliasesByTargetId, existingIds)
    }

    if (rootAliases.length > 0 && Array.isArray(tree.children)) {
      const rootSpans: HastSpanElement[] = []
      for (const aliasId of rootAliases) {
        if (!existingIds.has(aliasId)) {
          rootSpans.push(createAliasSpanNode(aliasId))
          existingIds.add(aliasId)
        }
      }
      if (rootSpans.length > 0) {
        let insertIndex = 0
        while (
          insertIndex < tree.children.length &&
          isPlainObject(tree.children[insertIndex]) &&
          (tree.children[insertIndex] as HastLikeNode).type === "mdxjsEsm"
        ) {
          insertIndex += 1
        }
        tree.children.splice(insertIndex, 0, ...(rootSpans as never[]))
      }
    }
  }
}

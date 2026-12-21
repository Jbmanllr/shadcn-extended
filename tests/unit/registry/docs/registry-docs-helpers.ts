import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { parse as parseYaml } from "yaml"

import {
  extractImportSpecifiers,
  ROOT_DIR,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"
import {
  buildCanonicalMdxLinkInventory,
  mdxFilePathToDocRoute,
  validateMdxLinks,
  type MdxLinkDocEntry,
} from "./mdx-links"
export function collectSmokeFixtureImportedDemos(
  entryFilePath: string,
): ReadonlySet<string> {
  const visitedFiles = new Set<string>()
  const importedDemos = new Set<string>()
  const queue = [path.resolve(entryFilePath)]

  while (queue.length > 0) {
    const currentFile = queue.shift()
    if (
      currentFile === undefined ||
      visitedFiles.has(currentFile) ||
      !fs.existsSync(currentFile)
    ) {
      continue
    }
    visitedFiles.add(currentFile)

    const content = fs.readFileSync(currentFile, "utf8")
    for (const spec of extractImportSpecifiers(content, currentFile)) {
      if (!spec.startsWith("./") && !spec.startsWith("../")) {
        continue
      }
      const resolvedBase = path.resolve(path.dirname(currentFile), spec)
      const candidates = [
        resolvedBase,
        `${resolvedBase}.tsx`,
        `${resolvedBase}.ts`,
      ]
      const resolvedFile = candidates.find(
        (candidate) =>
          fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
      )
      if (resolvedFile === undefined) {
        continue
      }
      const relPosix = path
        .relative(ROOT_DIR, resolvedFile)
        .split(path.sep)
        .join("/")
      if (relPosix.startsWith("registry/shadcn/examples/")) {
        importedDemos.add(path.basename(relPosix).replace(/\.(ts|tsx)$/, ""))
      } else if (relPosix.startsWith("apps/docs/src/playgrounds/")) {
        queue.push(resolvedFile)
      }
    }
  }

  return importedDemos
}

const IMPLICIT_LANDMARK_ROLE_BY_TAG = new Map<string, string>([
  ["nav", "navigation"],
  ["NavbarNav", "navigation"],
  ["aside", "complementary"],
  ["main", "main"],
  ["section", "region"],
])

const LANDMARK_ROLES = new Set([
  "navigation",
  "region",
  "complementary",
  "main",
])

type VitestCallRoot = "describe" | "it" | "test"

function unwrapExpression(expr: ts.Expression): ts.Expression {
  let current = expr
  while (true) {
    if (ts.isParenthesizedExpression(current)) {
      current = current.expression
      continue
    }
    if (
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isNonNullExpression(current) ||
      ts.isTypeAssertionExpression(current)
    ) {
      current = current.expression
      continue
    }
    return current
  }
}

function extractStaticString(expr: ts.Expression): string | null {
  const unwrapped = unwrapExpression(expr)
  if (
    ts.isStringLiteral(unwrapped) ||
    ts.isNoSubstitutionTemplateLiteral(unwrapped)
  ) {
    return unwrapped.text
  }
  return null
}

function getStaticAttrString(
  attrs: ts.JsxAttributes,
  attrName: string,
  sf: ts.SourceFile,
): string | null {
  for (const prop of attrs.properties) {
    if (
      !ts.isJsxAttribute(prop) ||
      prop.name.getText(sf) !== attrName ||
      !prop.initializer
    ) {
      continue
    }
    if (ts.isStringLiteral(prop.initializer)) {
      return prop.initializer.text.trim()
    }
    if (ts.isJsxExpression(prop.initializer) && prop.initializer.expression) {
      const value = extractStaticString(prop.initializer.expression)
      if (value !== null) {
        return value.trim()
      }
    }
  }
  return null
}

export function collectLandmarkCollisions(
  sources: ReadonlyArray<{ readonly rel: string; readonly src: string }>,
): string[] {
  const locationsByRoleAndLabel = new Map<string, string[]>()

  for (const { rel, src } of sources) {
    const sf = ts.createSourceFile(
      rel,
      src,
      ts.ScriptTarget.Latest,
      true,
      rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    )
    const visit = (node: ts.Node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(sf)
        const explicitRole = getStaticAttrString(node.attributes, "role", sf)
        const effectiveRole =
          explicitRole !== null
            ? LANDMARK_ROLES.has(explicitRole)
              ? explicitRole
              : null
            : (IMPLICIT_LANDMARK_ROLE_BY_TAG.get(tag) ?? null)
        if (effectiveRole !== null) {
          const label = getStaticAttrString(node.attributes, "aria-label", sf)
          if (label && label.length > 0) {
            const key = `${effectiveRole}:${label.toLowerCase()}`
            const line =
              sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
            const locations = locationsByRoleAndLabel.get(key) ?? []
            locations.push(`${rel}:${line}`)
            locationsByRoleAndLabel.set(key, locations)
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }

  return [...locationsByRoleAndLabel.entries()]
    .filter(([, locations]) => locations.length > 1)
    .map(([key, locations]) => `"${key}" at ${locations.join(", ")}`)
}

function resolveVitestCallRoot(expr: ts.Expression): VitestCallRoot | null {
  let current = unwrapExpression(expr)
  // Ignore the inner currying call (`test.each(rows)` / `describe.for(rows)`),
  // which receives test data rather than a test title.
  if (
    ts.isPropertyAccessExpression(current) &&
    (current.name.text === "each" || current.name.text === "for")
  ) {
    return null
  }

  while (true) {
    current = unwrapExpression(current)
    if (ts.isPropertyAccessExpression(current)) {
      current = current.expression
      continue
    }
    if (ts.isCallExpression(current)) {
      const innerCallee = unwrapExpression(current.expression)
      if (
        ts.isPropertyAccessExpression(innerCallee) &&
        (innerCallee.name.text === "each" || innerCallee.name.text === "for")
      ) {
        current = innerCallee.expression
        continue
      }
      return null
    }
    if (ts.isTaggedTemplateExpression(current)) {
      const tag = unwrapExpression(current.tag)
      if (ts.isPropertyAccessExpression(tag) && tag.name.text === "each") {
        current = tag.expression
        continue
      }
      return null
    }
    if (ts.isIdentifier(current)) {
      if (
        current.text === "describe" ||
        current.text === "it" ||
        current.text === "test"
      ) {
        return current.text
      }
      return null
    }
    return null
  }
}

export function getBrowserScreenshotPrefix(rel: string): string {
  return /^navigation\/(?:navbar\/)?navbar-.*\.test\.tsx?$/.test(rel) ||
    /^pickers\/(?:.+\/)?[^/]+-webkit\.test\.tsx?$/.test(rel)
    ? "browser-webkit--webkit--"
    : "browser--chromium--"
}

export function findOversizedScreenshotTitles(
  rel: string,
  src: string,
  prefix: string,
  maxScreenshotBytes = 240,
): string[] {
  const violations: string[] = []
  const sf = ts.createSourceFile(
    rel,
    src,
    ts.ScriptTarget.Latest,
    true,
    rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )

  const visit = (node: ts.Node, suiteStack: readonly string[]) => {
    if (ts.isCallExpression(node) && node.arguments.length >= 2) {
      const calleeName = resolveVitestCallRoot(node.expression)
      const first = node.arguments[0]
      const title = first ? extractStaticString(first) : null
      if (calleeName !== null && first && title !== null) {
        if (calleeName === "describe") {
          const nextStack = [...suiteStack, title]
          for (const arg of node.arguments.slice(1)) {
            visit(arg, nextStack)
          }
          return
        }
        const full = [...suiteStack, title].join(" > ")
        const sanitized = full.replace(/[^a-zA-Z0-9_-]/g, "-")
        const bytes = Buffer.byteLength(`${prefix}${sanitized}.png`, "utf8")
        if (bytes > maxScreenshotBytes) {
          const line =
            sf.getLineAndCharacterOfPosition(first.getStart(sf)).line + 1
          violations.push(
            `${rel}:${line} (${bytes}B > ${maxScreenshotBytes}B): ${title}`,
          )
        }
        for (const arg of node.arguments.slice(1)) {
          visit(arg, suiteStack)
        }
        return
      }
    }
    ts.forEachChild(node, (child) => visit(child, suiteStack))
  }
  visit(sf, [])

  return violations
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

const ALLOWED_MDX_FRONTMATTER_KEYS = new Set([
  "title",
  "description",
  "component",
  "related",
  "playground",
  "status",
])

export const FORBIDDEN_REGISTRY_METADATA_KEYS = new Set([
  "categories",
  "tier",
  "adaptation",
  "usesInputCapability",
  "dependencies",
  "registryDependencies",
  "files",
  "demoName",
])

const VALID_MDX_STATUSES = new Set(["stable", "new", "beta", "experimental"])

const PLAYGROUND_ROUTE_RE = /^\/playgrounds\/[a-z0-9-]+$/

const ALLOWLISTED_SELF_CLOSING_MDX_TAGS = new Set([
  "ComponentPreview",
  "InstallTabs",
  "ComponentSource",
  "auto-type-table",
  "RelatedComponents",
])

const ALLOWLISTED_PAIRED_MDX_TAGS = new Set(["Aside"])

const ALLOWLISTED_MDX_TAGS = new Set([
  ...ALLOWLISTED_SELF_CLOSING_MDX_TAGS,
  ...ALLOWLISTED_PAIRED_MDX_TAGS,
])

type MdxDocKind = "component" | "guide" | "package" | "doc"

interface MdxValidationOptions {
  readonly filePath: string
  readonly content: string
  readonly kind: MdxDocKind
  readonly publicUiSlugs: ReadonlySet<string>
  readonly demoSlugs?: ReadonlySet<string> | undefined
}

function parseYamlFrontmatter(rawYaml: string): {
  readonly data: Record<string, unknown>
  readonly errors: string[]
} {
  try {
    const fields: unknown = parseYaml(rawYaml, {
      stringKeys: true,
      mapAsMap: true,
    })
    if (!(fields instanceof Map)) {
      return { data: {}, errors: ["Expected a YAML frontmatter mapping"] }
    }
    return { data: Object.fromEntries(fields), errors: [] }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { data: {}, errors: [`Malformed YAML frontmatter: ${message}`] }
  }
}

interface ParsedTagAttr {
  readonly name: string
  readonly kind: "string" | "expr" | "boolean"
  readonly value: string
}

function parseTagAttributes(rawAttrs: string): readonly ParsedTagAttr[] {
  const attrs: ParsedTagAttr[] = []
  let i = 0
  const len = rawAttrs.length
  while (i < len) {
    while (i < len && /\s/.test(rawAttrs[i] ?? "")) i += 1
    if (i >= len) break
    const nameMatch = /^([A-Za-z_][A-Za-z0-9_:-]*)/.exec(rawAttrs.slice(i))
    if (!nameMatch) {
      i += 1
      continue
    }
    const attrName = nameMatch[1] ?? ""
    i += attrName.length
    while (i < len && /\s/.test(rawAttrs[i] ?? "")) i += 1
    if (rawAttrs[i] !== "=") {
      attrs.push({ name: attrName, kind: "boolean", value: "" })
      continue
    }
    i += 1
    while (i < len && /\s/.test(rawAttrs[i] ?? "")) i += 1
    const quote = rawAttrs[i]
    if (quote === '"' || quote === "'") {
      i += 1
      const start = i
      while (i < len && rawAttrs[i] !== quote) {
        i += rawAttrs[i] === "\\" && i + 1 < len ? 2 : 1
      }
      attrs.push({
        name: attrName,
        kind: "string",
        value: rawAttrs.slice(start, i),
      })
      i += 1
      continue
    }
    if (quote === "{") {
      i += 1
      const start = i
      let depth = 1
      let activeQuote: string | null = null
      while (i < len && depth > 0) {
        const ch = rawAttrs[i] ?? ""
        if (activeQuote !== null) {
          if (ch === "\\" && i + 1 < len) {
            i += 2
            continue
          }
          if (ch === activeQuote) activeQuote = null
          i += 1
          continue
        }
        if (ch === '"' || ch === "'" || ch === "`") activeQuote = ch
        else if (ch === "{") depth += 1
        else if (ch === "}") {
          depth -= 1
          if (depth === 0) break
        }
        i += 1
      }
      const exprValue = rawAttrs.slice(start, i).trim()
      i += 1
      const strExpr = /^(["'])([\s\S]*)\1$/.exec(exprValue)
      attrs.push(
        strExpr
          ? { name: attrName, kind: "string", value: strExpr[2] ?? "" }
          : { name: attrName, kind: "expr", value: exprValue },
      )
      continue
    }
    const bareStart = i
    while (i < len && !/\s/.test(rawAttrs[i] ?? "")) i += 1
    attrs.push({
      name: attrName,
      kind: "string",
      value: rawAttrs.slice(bareStart, i),
    })
  }
  return attrs
}

function hasNonEmptyStringAttr(attr: ParsedTagAttr | undefined): boolean {
  return (
    attr !== undefined && attr.kind === "string" && attr.value.trim().length > 0
  )
}

function validateAllowlistedTagAttributes(
  tagName: string,
  rawAttrs: string,
  line: number,
  options: MdxValidationOptions,
): string[] {
  const errors: string[] = []
  const attrs = parseTagAttributes(rawAttrs)
  const attrMap = new Map(attrs.map((attr) => [attr.name, attr]))
  const loc = `${options.filePath}:${line}`

  if (tagName === "ComponentPreview") {
    const nameAttr = attrMap.get("name")
    if (!hasNonEmptyStringAttr(nameAttr)) {
      errors.push(
        `${loc}: <ComponentPreview /> requires a non-empty string "name" prop`,
      )
    } else if (
      options.demoSlugs &&
      options.demoSlugs.size > 0 &&
      !options.demoSlugs.has(nameAttr!.value.trim())
    ) {
      errors.push(
        `${loc}: <ComponentPreview name="${nameAttr!.value}" /> references unknown demo slug`,
      )
    }
  } else if (tagName === "InstallTabs") {
    if (
      hasNonEmptyStringAttr(attrMap.get("name")) ===
      hasNonEmptyStringAttr(attrMap.get("package"))
    ) {
      errors.push(
        `${loc}: <InstallTabs /> requires non-empty "name" XOR "package"`,
      )
    }
  } else if (tagName === "ComponentSource") {
    if (!hasNonEmptyStringAttr(attrMap.get("name"))) {
      errors.push(
        `${loc}: <ComponentSource /> requires a non-empty string "name" prop`,
      )
    }
  } else if (tagName === "auto-type-table") {
    if (!hasNonEmptyStringAttr(attrMap.get("path"))) {
      errors.push(
        `${loc}: <auto-type-table /> requires a non-empty string "path" prop`,
      )
    }
    if (
      !hasNonEmptyStringAttr(attrMap.get("name")) &&
      !hasNonEmptyStringAttr(attrMap.get("type"))
    ) {
      errors.push(
        `${loc}: <auto-type-table /> requires a non-empty string "name" or "type" prop`,
      )
    }
  } else if (tagName === "RelatedComponents") {
    if (options.kind === "component" && attrs.length > 0) {
      errors.push(
        `${loc}: <RelatedComponents /> must be zero-arg on component docs`,
      )
    } else if (options.kind !== "component") {
      const namesAttr = attrMap.get("names")
      if (namesAttr && namesAttr.value.trim().length === 0) {
        errors.push(
          `${loc}: <RelatedComponents names={...} /> must not be empty`,
        )
      }
    }
  } else if (tagName === "Aside") {
    if (!hasNonEmptyStringAttr(attrMap.get("title"))) {
      errors.push(`${loc}: <Aside> requires a non-empty string "title" prop`)
    }
    if (attrMap.has("open")) {
      errors.push(
        `${loc}: <Aside> must stay closed by default (omit "open" prop)`,
      )
    }
  }
  return errors
}

function findTagEndIndex(
  body: string,
  startIdx: number,
  initialLine: number,
): {
  readonly endIdx: number
  readonly endLine: number
  readonly closed: boolean
} {
  const len = body.length
  let i = startIdx
  let line = initialLine
  let activeQuote: string | null = null
  let braceDepth = 0

  while (i < len) {
    const ch = body[i] ?? ""
    if (ch === "\n") {
      line += 1
    }
    if (activeQuote !== null) {
      if (ch === "\\" && i + 1 < len) {
        if (body[i + 1] === "\n") {
          line += 1
        }
        i += 2
        continue
      }
      if (ch === activeQuote) {
        activeQuote = null
      }
      i += 1
      continue
    }
    if (ch === '"' || ch === "'" || (braceDepth > 0 && ch === "`")) {
      activeQuote = ch
      i += 1
      continue
    }
    if (ch === "{") {
      braceDepth += 1
      i += 1
      continue
    }
    if (ch === "}" && braceDepth > 0) {
      braceDepth -= 1
      i += 1
      continue
    }
    if (braceDepth === 0 && ch === ">") {
      return { endIdx: i, endLine: line, closed: true }
    }
    i += 1
  }

  return { endIdx: len, endLine: line, closed: false }
}

function validateMdxBody(
  body: string,
  bodyStartLine: number,
  options: MdxValidationOptions,
): string[] {
  const errors: string[] = []
  const len = body.length
  let i = 0
  let line = bodyStartLine
  let inFence = false
  let fenceChar = ""
  let fenceLen = 0
  let prevLineWasSetextCandidate = false
  const openPairedTags: Array<{
    readonly tagName: string
    readonly line: number
  }> = []

  while (i < len) {
    // Line-level checks at start of every line
    const lineEnd = body.indexOf("\n", i)
    const rawLine =
      lineEnd >= 0 ? body.slice(i, lineEnd).replace(/\r$/, "") : body.slice(i)

    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(rawLine)
    if (fenceMatch) {
      const marker = fenceMatch[1] ?? ""
      const info = fenceMatch[2] ?? ""
      if (!inFence) {
        if (marker[0] !== "`" || !info.includes("`")) {
          inFence = true
          fenceChar = marker[0] ?? "`"
          fenceLen = marker.length
          prevLineWasSetextCandidate = false
          i = lineEnd >= 0 ? lineEnd + 1 : len
          line += 1
          continue
        }
      } else if (
        marker[0] === fenceChar &&
        marker.length >= fenceLen &&
        info.trim().length === 0
      ) {
        inFence = false
        fenceChar = ""
        fenceLen = 0
        prevLineWasSetextCandidate = false
        i = lineEnd >= 0 ? lineEnd + 1 : len
        line += 1
        continue
      }
    }

    if (inFence) {
      i = lineEnd >= 0 ? lineEnd + 1 : len
      line += 1
      continue
    }

    if (/^ {0,3}#(?:\s|$)/.test(rawLine)) {
      errors.push(
        `${options.filePath}:${line}: Body ATX "# Title" (<h1>) is forbidden; frontmatter.title is the sole <h1>`,
      )
    } else if (prevLineWasSetextCandidate && /^ {0,3}=+\s*$/.test(rawLine)) {
      errors.push(
        `${options.filePath}:${line}: Body Setext <h1> heading is forbidden; frontmatter.title is the sole <h1>`,
      )
    }

    const trimmedLine = rawLine.trim()
    prevLineWasSetextCandidate =
      trimmedLine.length > 0 &&
      !/^ {0,3}(?:#|>|[-*+]\s|\d+\.\s|[-*_]{3,}\s*$|```|~~~|<)/.test(rawLine)

    // Inline scan for JSX / HTML tags on the current line (spanning multi-line tags/code spans)
    const currentLineLimit = lineEnd >= 0 ? lineEnd : len
    while (i < currentLineLimit) {
      const ch = body[i] ?? ""

      if (ch === "`") {
        let tickCount = 1
        while (body[i + tickCount] === "`") {
          tickCount += 1
        }
        const closeNeedle = "`".repeat(tickCount)
        let scan = i + tickCount
        let foundClose = false
        while (scan < len) {
          if (body[scan] === "\n") {
            if (
              body[scan + 1] === "\n" ||
              body.slice(scan + 1, scan + 3) === "\r\n"
            ) {
              break
            }
          }
          if (
            body.startsWith(closeNeedle, scan) &&
            body[scan + tickCount] !== "`"
          ) {
            foundClose = true
            for (let k = i + tickCount; k < scan + tickCount; k += 1) {
              if (body[k] === "\n") {
                line += 1
              }
            }
            i = scan + tickCount
            break
          }
          scan += 1
        }
        if (!foundClose) {
          i += tickCount
        }
        continue
      }

      if (body.startsWith("{/*", i)) {
        const closeIdx = body.indexOf("*/}", i + 3)
        if (closeIdx >= 0) {
          for (let k = i; k < closeIdx + 3; k += 1) {
            if (body[k] === "\n") {
              line += 1
            }
          }
          i = closeIdx + 3
          continue
        }
      }

      if (ch === "<") {
        const slice = body.slice(i)
        const autolinkMatch =
          /^<(?:https?:\/\/[^\s>]+|mailto:[^\s>]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})>/i.exec(
            slice,
          )
        if (autolinkMatch) {
          i += autolinkMatch[0].length
          continue
        }

        if (slice.startsWith("<>") || slice.startsWith("</>")) {
          errors.push(
            `${options.filePath}:${line}: Disallowed JSX fragment "<>" / "</>"; only the 5 self-closing allowlisted tags are permitted`,
          )
          i += slice.startsWith("</>") ? 3 : 2
          continue
        }

        const closeMatch = /^<\/([A-Za-z_][A-Za-z0-9_.-]*)\s*>/.exec(slice)
        if (closeMatch) {
          const closeTag = closeMatch[1] ?? ""
          if (ALLOWLISTED_PAIRED_MDX_TAGS.has(closeTag)) {
            const lastOpen = openPairedTags[openPairedTags.length - 1]
            if (lastOpen && lastOpen.tagName === closeTag) {
              openPairedTags.pop()
            } else {
              errors.push(
                `${options.filePath}:${line}: Unexpected closing tag "</${closeTag}>" with no matching opening tag`,
              )
            }
          } else {
            errors.push(
              `${options.filePath}:${line}: Closing tag "</${closeTag}>" is forbidden; JSX wrappers and wrapped prose are disallowed`,
            )
          }
          i += closeMatch[0].length
          continue
        }

        const openMatch = /^<([A-Za-z_][A-Za-z0-9_.-]*)(?=[\s/>])/.exec(slice)
        if (openMatch) {
          const tagName = openMatch[1] ?? ""
          const tagLine = line
          const attrStart = i + 1 + tagName.length
          const tagEnd = findTagEndIndex(body, attrStart, line)
          if (!tagEnd.closed) {
            errors.push(
              `${options.filePath}:${tagLine}: Unclosed JSX/HTML tag "<${tagName}>"`,
            )
            i = len
            break
          }

          const rawInner = body.slice(attrStart, tagEnd.endIdx)
          const trimmedInner = rawInner.trimEnd()
          const isSelfClosing = trimmedInner.endsWith("/")
          const rawAttrs = isSelfClosing ? trimmedInner.slice(0, -1) : rawInner

          if (tagName.toLowerCase() === "h1") {
            errors.push(
              `${options.filePath}:${tagLine}: Body <h1> tag is forbidden; frontmatter.title is the sole <h1>`,
            )
          } else if (!ALLOWLISTED_MDX_TAGS.has(tagName)) {
            errors.push(
              `${options.filePath}:${tagLine}: Disallowed JSX/HTML tag "<${tagName}>"; only ${[...ALLOWLISTED_MDX_TAGS].join(", ")} are allowed`,
            )
          } else if (ALLOWLISTED_PAIRED_MDX_TAGS.has(tagName)) {
            if (isSelfClosing) {
              errors.push(
                `${options.filePath}:${tagLine}: Tag "<${tagName}>" must wrap content and be closed with </${tagName}>`,
              )
            } else {
              if (openPairedTags.some((entry) => entry.tagName === tagName)) {
                errors.push(
                  `${options.filePath}:${tagLine}: Nested "<${tagName}>" is not allowed`,
                )
              }
              openPairedTags.push({ tagName, line: tagLine })
            }
            errors.push(
              ...validateAllowlistedTagAttributes(
                tagName,
                rawAttrs,
                tagLine,
                options,
              ),
            )
          } else {
            if (!isSelfClosing) {
              errors.push(
                `${options.filePath}:${tagLine}: Tag "<${tagName}>" must be self-closing (/>) with zero wrapped prose`,
              )
            }
            errors.push(
              ...validateAllowlistedTagAttributes(
                tagName,
                rawAttrs,
                tagLine,
                options,
              ),
            )
          }

          line = tagEnd.endLine
          i = tagEnd.endIdx + 1
          if (i > currentLineLimit) {
            prevLineWasSetextCandidate = false
            if (body[i] === "\r" && body[i + 1] === "\n") {
              i += 2
              line += 1
            } else if (body[i] === "\n") {
              i += 1
              line += 1
            }
            break
          }
          continue
        }
      }

      i += 1
    }

    if (i === currentLineLimit && lineEnd >= 0) {
      i = lineEnd + 1
      line += 1
    }
  }

  for (const unclosed of openPairedTags) {
    errors.push(
      `${options.filePath}:${unclosed.line}: Unclosed tag "<${unclosed.tagName}>"; expected matching "</${unclosed.tagName}>"`,
    )
  }

  return errors
}

export function validateMdxDocument(options: MdxValidationOptions): string[] {
  const { filePath, content, kind, publicUiSlugs } = options
  const errors: string[] = []

  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content)
  if (!fmMatch) {
    return [
      `${filePath}: Missing YAML frontmatter block delimited by leading "---"`,
    ]
  }

  const rawYaml = fmMatch[1] ?? ""
  const { data, errors: yamlErrors } = parseYamlFrontmatter(rawYaml)
  for (const err of yamlErrors) {
    errors.push(`${filePath}: ${err}`)
  }

  for (const key of Object.keys(data)) {
    if (FORBIDDEN_REGISTRY_METADATA_KEYS.has(key)) {
      errors.push(
        `${filePath}: Frontmatter key "${key}" duplicates registry.json metadata and is forbidden`,
      )
    } else if (!ALLOWED_MDX_FRONTMATTER_KEYS.has(key)) {
      errors.push(`${filePath}: Unknown frontmatter key "${key}"`)
    }
  }

  if (typeof data.title !== "string" || data.title.trim().length === 0) {
    errors.push(`${filePath}: Frontmatter requires non-empty string "title"`)
  }

  if (
    typeof data.description !== "string" ||
    data.description.trim().length === 0
  ) {
    errors.push(
      `${filePath}: Frontmatter requires non-empty string "description"`,
    )
  } else {
    const desc = data.description.trim()
    if (desc.length > 160) {
      errors.push(
        `${filePath}: Frontmatter "description" exceeds 160 chars (${desc.length})`,
      )
    }
    if (
      /\[[^\]]+\]\([^)]+\)/.test(desc) ||
      /<[A-Za-z]/.test(desc) ||
      /^#\s/.test(desc)
    ) {
      errors.push(
        `${filePath}: Frontmatter "description" must be plain text without markdown links or HTML`,
      )
    }
  }

  const fileSlug = path.basename(filePath, ".mdx")
  let componentSlug: string | null = null
  if (kind === "component") {
    if (
      typeof data.component !== "string" ||
      data.component.trim().length === 0
    ) {
      errors.push(
        `${filePath}: Component MDX requires frontmatter "component" slug`,
      )
    } else {
      componentSlug = data.component.trim()
      if (!publicUiSlugs.has(componentSlug)) {
        errors.push(
          `${filePath}: Frontmatter "component" "${componentSlug}" is not a public UI registry slug`,
        )
      } else if (componentSlug !== fileSlug) {
        errors.push(
          `${filePath}: Frontmatter "component" "${componentSlug}" does not match filename slug "${fileSlug}"`,
        )
      }
    }
  } else if (data.component !== undefined) {
    if (
      typeof data.component !== "string" ||
      !publicUiSlugs.has(data.component.trim())
    ) {
      errors.push(
        `${filePath}: Optional frontmatter "component" must be a valid public UI slug`,
      )
    } else {
      componentSlug = data.component.trim()
    }
  }

  const validateRelatedList = (rawRelated: unknown) => {
    if (
      !Array.isArray(rawRelated) ||
      rawRelated.some((item) => typeof item !== "string" || item.trim() === "")
    ) {
      errors.push(
        `${filePath}: Frontmatter "related" must be an array of 2-5 unique public UI slugs`,
      )
      return
    }
    const slugs = rawRelated.map((item) => String(item).trim())
    if (slugs.length < 2 || slugs.length > 5) {
      errors.push(
        `${filePath}: Frontmatter "related" must contain 2-5 slugs (got ${slugs.length})`,
      )
    }
    const seen = new Set<string>()
    for (const relSlug of slugs) {
      if (!publicUiSlugs.has(relSlug)) {
        errors.push(
          `${filePath}: Frontmatter "related" includes unknown public UI slug "${relSlug}"`,
        )
      }
      if (
        (componentSlug !== null && relSlug === componentSlug) ||
        (kind === "component" && relSlug === fileSlug)
      ) {
        errors.push(
          `${filePath}: Frontmatter "related" must not reference self ("${relSlug}")`,
        )
      }
      if (seen.has(relSlug)) {
        errors.push(
          `${filePath}: Frontmatter "related" contains duplicate slug "${relSlug}"`,
        )
      }
      seen.add(relSlug)
    }
  }

  if (kind === "component") {
    validateRelatedList(data.related)
  } else if (data.related !== undefined) {
    validateRelatedList(data.related)
  }

  if (data.playground !== undefined) {
    if (
      typeof data.playground !== "string" ||
      !PLAYGROUND_ROUTE_RE.test(data.playground.trim())
    ) {
      errors.push(
        `${filePath}: Frontmatter "playground" must match ^/playgrounds/[a-z0-9-]+$`,
      )
    }
  }

  if (data.status !== undefined) {
    if (
      typeof data.status !== "string" ||
      !VALID_MDX_STATUSES.has(data.status.trim())
    ) {
      errors.push(
        `${filePath}: Frontmatter "status" must be one of stable, new, beta, experimental`,
      )
    }
  }

  const fmLineCount = fmMatch[0].split(/\r?\n/).length - 1
  const body = content.slice(fmMatch[0].length)
  errors.push(...validateMdxBody(body, fmLineCount + 1, options))

  return errors
}

export function collectStrictMdxComponentDocs(docsComponentsDir: string): {
  readonly slugs: string[]
  readonly errors: string[]
} {
  const slugs: string[] = []
  const errors: string[] = []
  if (!fs.existsSync(docsComponentsDir)) {
    return {
      slugs,
      errors: [`Missing directory: ${docsComponentsDir}`],
    }
  }

  const entries = fs
    .readdirSync(docsComponentsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  for (const entry of entries) {
    if (entry.name.endsWith(".mdx")) {
      slugs.push(entry.name.slice(0, -".mdx".length))
    } else if (entry.name.endsWith(".md")) {
      errors.push(
        `Legacy .md component documentation is forbidden (strict .mdx-only required): ${entry.name}`,
      )
    }
  }

  return { slugs, errors }
}

export interface ValidateSiteMdxTreeOptions {
  readonly headingAliases?: ReadonlyMap<string, ReadonlySet<string>> | undefined
}

export function validateSiteMdxTree(
  rootDir: string,
  publicUiSlugs: ReadonlySet<string>,
  demoSlugs: ReadonlySet<string>,
  options: ValidateSiteMdxTreeOptions = {},
): string[] {
  const collections: ReadonlyArray<{
    readonly dir: string
    readonly kind: MdxDocKind
  }> = [
    { dir: path.join(rootDir, "docs", "components"), kind: "component" },
    { dir: path.join(rootDir, "docs", "guides"), kind: "guide" },
    { dir: path.join(rootDir, "docs", "quick-start"), kind: "doc" },
    { dir: path.join(rootDir, "docs", "learn"), kind: "doc" },
    { dir: path.join(rootDir, "docs", "reference"), kind: "doc" },
    { dir: path.join(rootDir, "docs", "packages"), kind: "package" },
  ]

  const errors: string[] = []
  const loadedDocs: MdxLinkDocEntry[] = []

  const processMdxFile = (filePath: string, kind: MdxDocKind) => {
    const relPath = path.relative(rootDir, filePath).split(path.sep).join("/")
    const content = fs.readFileSync(filePath, "utf8")
    loadedDocs.push({
      filePath: relPath,
      route: mdxFilePathToDocRoute(relPath),
      content,
    })
    errors.push(
      ...validateMdxDocument({
        filePath: relPath,
        content,
        kind,
        publicUiSlugs,
        demoSlugs,
      }),
    )
  }

  const rootOverviewPath = path.join(rootDir, "docs", "index.mdx")
  if (fs.existsSync(rootOverviewPath)) {
    processMdxFile(rootOverviewPath, "doc")
  }

  for (const collection of collections) {
    if (!fs.existsSync(collection.dir)) {
      continue
    }
    const mdxFiles = walkFiles(collection.dir)
      .filter((filePath) => filePath.endsWith(".mdx"))
      .sort((a, b) => a.localeCompare(b, "en"))

    for (const filePath of mdxFiles) {
      processMdxFile(filePath, collection.kind)
    }
  }

  const { validRoutes, validStaticEndpoints } = buildCanonicalMdxLinkInventory({
    rootDir,
    docs: loadedDocs,
    publicUiSlugs,
    demoSlugs,
  })
  errors.push(
    ...validateMdxLinks({
      docs: loadedDocs,
      validRoutes,
      validStaticEndpoints,
      headingAliases: options.headingAliases,
    }),
  )

  return errors
}

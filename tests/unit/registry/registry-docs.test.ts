import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { vi, describe, expect, it } from "vitest"

import {
  assembleRegistryObject,
  syncRootLlmsTxt,
} from "../../../scripts/build-registry.mjs"
import { validateManifestItemMetadata } from "../../../scripts/check-registry-invariants.mjs"
import {
  discoverComponentDocExtensions,
  extractAdrTitle,
  parseGlossaryTerms,
  renderLlmsCatalogAppendix,
  renderRootLlmsTxt,
} from "../../../scripts/lib/llms-catalog.mjs"
import {
  extractImportSpecifiers,
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
  walkFiles,
} from "../../../scripts/lib/registry-scan.mjs"
import { withTempDir } from "../../setup/registry-test-helpers"

function collectSmokeFixtureImportedDemos(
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
  ["ResponsiveNavigationMenu", "navigation"],
  ["ResponsiveNavigationMenuDrilldown", "navigation"],
  ["ResponsiveBreadcrumb", "navigation"],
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

function collectLandmarkCollisions(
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

function getBrowserScreenshotPrefix(rel: string): string {
  return /^navigation\/(?:navbar\/)?navbar-.*\.test\.tsx?$/.test(rel) ||
    /^pickers\/(?:.+\/)?[^/]+-webkit\.test\.tsx?$/.test(rel)
    ? "browser-webkit--webkit--"
    : "browser--chromium--"
}

function findOversizedScreenshotTitles(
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

function escapeRegExp(value: string): string {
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

const FORBIDDEN_REGISTRY_METADATA_KEYS = new Set([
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

const ALLOWLISTED_MDX_TAGS = new Set([
  "ComponentPreview",
  "InstallTabs",
  "ComponentSource",
  "auto-type-table",
  "RelatedComponents",
])

type MdxDocKind = "component" | "guide" | "package"

interface MdxValidationOptions {
  readonly filePath: string
  readonly content: string
  readonly kind: MdxDocKind
  readonly publicUiSlugs: ReadonlySet<string>
  readonly demoSlugs?: ReadonlySet<string> | undefined
}

function unquoteYamlScalar(raw: string): {
  readonly value: string | null
  readonly error?: string
} {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return { value: "" }
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const quote = trimmed[0]
    let out = ""
    for (let i = 1; i < trimmed.length; i += 1) {
      const ch = trimmed[i]
      if (quote === '"' && ch === "\\" && i + 1 < trimmed.length) {
        const next = trimmed[i + 1]
        out += next === "n" ? "\n" : next === "t" ? "\t" : next
        i += 1
        continue
      }
      if (quote === "'" && ch === "'" && trimmed[i + 1] === "'") {
        out += "'"
        i += 1
        continue
      }
      if (ch === quote) {
        const rest = trimmed.slice(i + 1).trim()
        if (rest.length > 0 && !rest.startsWith("#")) {
          return { value: null, error: `Unexpected trailing chars: ${rest}` }
        }
        return { value: out }
      }
      out += ch
    }
    return { value: null, error: "Unterminated quoted YAML string" }
  }
  const commentIdx = trimmed.indexOf(" #")
  return {
    value: commentIdx >= 0 ? trimmed.slice(0, commentIdx).trim() : trimmed,
  }
}

function parseYamlFrontmatter(rawYaml: string): {
  readonly data: Record<string, unknown>
  readonly errors: string[]
} {
  const data: Record<string, unknown> = {}
  const errors: string[] = []
  let currentListKey: string | null = null

  for (const [idx, line] of rawYaml.split(/\r?\n/).entries()) {
    if (/^\t/.test(line)) {
      errors.push(`Frontmatter line ${idx + 1} uses tabs for indentation`)
      continue
    }
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue

    const listMatch = /^ {2,}-\s*(.*)$/.exec(line)
    if (listMatch) {
      if (currentListKey === null || !Array.isArray(data[currentListKey])) {
        errors.push(`Frontmatter line ${idx + 1} unexpected list item`)
        continue
      }
      const parsed = unquoteYamlScalar(listMatch[1] ?? "")
      if (parsed.error !== undefined || parsed.value === null) {
        errors.push(`Frontmatter line ${idx + 1}: ${parsed.error ?? "Invalid"}`)
      } else {
        ;(data[currentListKey] as string[]).push(parsed.value)
      }
      continue
    }

    const kvMatch = /^([A-Za-z_][A-Za-z0-9_-]*):(?:\s*(.*))?$/.exec(line)
    if (!kvMatch) {
      errors.push(`Malformed YAML frontmatter line ${idx + 1}: "${trimmed}"`)
      currentListKey = null
      continue
    }
    const key = kvMatch[1] ?? ""
    if (Object.hasOwn(data, key)) {
      errors.push(`Duplicate YAML frontmatter key "${key}"`)
      currentListKey = null
      continue
    }
    const rawVal = (kvMatch[2] ?? "").trim()
    const val = rawVal.startsWith("#") || rawVal.length === 0 ? "" : rawVal
    if (val.length === 0) {
      data[key] = []
      currentListKey = key
      continue
    }
    currentListKey = null
    if (val.startsWith("[") && val.endsWith("]")) {
      const inner = val.slice(1, -1).trim()
      const items: string[] = []
      if (inner.length > 0) {
        for (const part of inner.split(",")) {
          const parsed = unquoteYamlScalar(part)
          if (parsed.error !== undefined || parsed.value === null) {
            errors.push(`Frontmatter "${key}": ${parsed.error ?? "Invalid"}`)
          } else {
            items.push(parsed.value)
          }
        }
      }
      data[key] = items
      continue
    }
    const scalar = unquoteYamlScalar(val)
    if (scalar.error !== undefined || scalar.value === null) {
      errors.push(`Frontmatter "${key}": ${scalar.error ?? "Invalid scalar"}`)
    } else {
      data[key] = scalar.value
    }
  }
  return { data, errors }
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
          errors.push(
            `${options.filePath}:${line}: Closing tag "</${closeTag}>" is forbidden; JSX wrappers and wrapped prose are disallowed`,
          )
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

  return errors
}

function validateMdxDocument(options: MdxValidationOptions): string[] {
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

function collectStrictMdxComponentDocs(docsComponentsDir: string): {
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

function validateSiteMdxTree(
  rootDir: string,
  publicUiSlugs: ReadonlySet<string>,
  demoSlugs: ReadonlySet<string>,
): string[] {
  const collections: ReadonlyArray<{
    readonly dir: string
    readonly kind: MdxDocKind
  }> = [
    { dir: path.join(rootDir, "docs", "components"), kind: "component" },
    { dir: path.join(rootDir, "docs", "guides"), kind: "guide" },
    { dir: path.join(rootDir, "docs", "packages"), kind: "package" },
  ]

  const errors: string[] = []
  for (const collection of collections) {
    if (!fs.existsSync(collection.dir)) {
      continue
    }
    const mdxFiles = walkFiles(collection.dir)
      .filter((filePath) => filePath.endsWith(".mdx"))
      .sort((a, b) => a.localeCompare(b, "en"))

    for (const filePath of mdxFiles) {
      const content = fs.readFileSync(filePath, "utf8")
      errors.push(
        ...validateMdxDocument({
          filePath: path.relative(rootDir, filePath).split(path.sep).join("/"),
          content,
          kind: collection.kind,
          publicUiSlugs,
          demoSlugs,
        }),
      )
    }
  }
  return errors
}

describe("Registry documentation & metadata coverage", () => {
  it("validates complete metadata across every assembled registry item", () => {
    const registry = assembleRegistryObject()
    expect(registry.items.length).toBeGreaterThan(0)

    for (const item of registry.items) {
      expect(
        validateManifestItemMetadata(
          item,
          `${String(item.name)}.manifest.json`,
        ),
      ).toEqual([])
    }
  })

  it("rejects manifests missing Base UI base-* docs or containing :root/.dark cssVars", () => {
    const violations = validateManifestItemMetadata(
      {
        name: "bad-item",
        type: "registry:ui",
        title: "Bad Item",
        description: "Missing Base UI docs and polluting theme cssVars.",
        docs: "Install and use.",
        cssVars: {
          light: { background: "white" },
          dark: { background: "black" },
        },
        categories: ["responsive"],
      },
      "bad-item.manifest.json",
    )
    expect(violations.some((msg) => /base-\*/i.test(msg))).toBe(true)
    expect(violations.some((msg) => /cssVars/i.test(msg))).toBe(true)
  })

  it("keeps docs/components (.mdx-only 30/30), public/llms.txt, README.md, demos, and the 30-demo root smoke fixture bidirectionally aligned with the assembled catalog", () => {
    const registry = assembleRegistryObject()
    const totalCount = registry.items.length
    expect(totalCount).toBeGreaterThan(0)

    const llmsPath = path.join(ROOT_DIR, "public", "llms.txt")
    expect(fs.existsSync(llmsPath), "Missing public/llms.txt").toBe(true)

    const llmsContent = fs.readFileSync(llmsPath, "utf8")
    const readmeContent = fs.readFileSync(
      path.join(ROOT_DIR, "README.md"),
      "utf8",
    )

    for (const item of registry.items) {
      const name = String(item.name)
      expect(llmsContent, `public/llms.txt missing item ${name}`).toContain(
        name,
      )
    }

    const publicUiNames = registry.items
      .filter(
        (item) =>
          item.type === "registry:ui" &&
          typeof item.name === "string" &&
          !INTERNAL_UI_ITEMS.has(item.name),
      )
      .map((item) => String(item.name))
      .sort((a, b) => a.localeCompare(b, "en"))
    const publicHookNames = registry.items
      .filter((item) => item.type === "registry:hook")
      .map((item) => String(item.name))
      .sort((a, b) => a.localeCompare(b, "en"))
    const demoNames = registry.items
      .filter((item) => item.type === "registry:component")
      .map((item) => String(item.name))
      .sort((a, b) => a.localeCompare(b, "en"))

    expect(publicUiNames.length).toBeGreaterThan(0)
    expect(publicHookNames.length).toBeGreaterThan(0)
    expect(demoNames.length).toBeGreaterThan(0)

    // Dynamic catalog counts in README.md and public/llms.txt
    expect(readmeContent).toContain(`${totalCount} registry items`)
    expect(readmeContent).toContain(
      `${publicUiNames.length} public UI components`,
    )
    expect(readmeContent).toContain(`${publicHookNames.length} public hooks`)
    expect(readmeContent).toContain(`${demoNames.length} runnable demos`)

    expect(llmsContent).toContain(`${totalCount} Registry Items`)
    expect(llmsContent).toContain(
      `${publicUiNames.length} Public UI Components`,
    )
    expect(llmsContent).toContain(`${publicHookNames.length} Public Hooks`)
    expect(llmsContent).toContain(`${demoNames.length} Runnable Demos`)
    expect(llmsContent).toContain("Bar Item Display")
    expect(llmsContent).toContain("Navigation Rail")
    expect(llmsContent).toContain("DST Disambiguation")
    expect(llmsContent).toContain("`tabs`")

    const glossaryContent = fs.readFileSync(
      path.join(ROOT_DIR, "GLOSSARY.md"),
      "utf8",
    )
    const pickerGlossaryTerms = [
      "Wall Time",
      "Time View",
      "Time Granularity",
      "Hour Cycle",
      "Time Slot",
      "Time Range",
      "Sticky Duration",
      "Overnight Window",
      "Partial Selection",
      "DST Disambiguation",
    ] as const
    for (const term of pickerGlossaryTerms) {
      expect(
        glossaryContent,
        `GLOSSARY.md missing picker glossary term "${term}"`,
      ).toContain(`**${term}**:`)
      expect(
        llmsContent,
        `public/llms.txt missing picker glossary term "${term}"`,
      ).toContain(term)
    }
    expect(glossaryContent).not.toContain("**TimeGrid**:")
    expect(glossaryContent).not.toContain("**ColumnGoal**:")

    // Strict docs/components/*.mdx check (30 === 30, zero .md component docs permitted, zero orphans)
    const docsComponentsDir = path.join(ROOT_DIR, "docs", "components")
    const { slugs: docSlugs, errors: componentDocErrors } =
      collectStrictMdxComponentDocs(docsComponentsDir)
    expect(componentDocErrors).toEqual([])
    expect(docSlugs).toHaveLength(30)
    expect(publicUiNames).toHaveLength(30)

    const docNames = [...docSlugs].sort((a, b) => a.localeCompare(b, "en"))
    expect(docNames).toEqual(publicUiNames)

    for (const name of publicUiNames) {
      const docRelPath = `docs/components/${name}.mdx`
      const docBoundaryRe = new RegExp(`${escapeRegExp(docRelPath)}(?![a-z])`)
      expect(llmsContent, `public/llms.txt missing ${docRelPath}`).toMatch(
        docBoundaryRe,
      )
      expect(readmeContent, `README.md missing ${docRelPath}`).toMatch(
        docBoundaryRe,
      )
    }

    expect(
      llmsContent,
      "public/llms.txt must reference .mdx component docs exclusively",
    ).not.toMatch(/docs\/components\/[a-z0-9-]+\.md(?![a-z])/i)
    expect(
      readmeContent,
      "README.md must reference .mdx component docs exclusively",
    ).not.toMatch(/docs\/components\/[a-z0-9-]+\.md(?![a-z])/i)

    // Single-pass MDX schema validation across all existing docs/{components,guides,packages}/**/*.mdx
    const mdxErrors = validateSiteMdxTree(
      ROOT_DIR,
      new Set(publicUiNames),
      new Set(demoNames),
    )
    expect(mdxErrors).toEqual([])

    // Every public registry:hook is indexed in README.md
    for (const hookName of publicHookNames) {
      expect(readmeContent, `README.md missing hook ${hookName}`).toContain(
        hookName,
      )
    }

    // Bidirectional public UI <-> <name>-demo manifest 1:1 correspondence
    expect(demoNames).toEqual(
      publicUiNames
        .map((name) => `${name}-demo`)
        .sort((a, b) => a.localeCompare(b, "en")),
    )

    // Root 30-demo smoke fixture mounts every *-demo
    const importedDemos = collectSmokeFixtureImportedDemos(
      path.join(
        ROOT_DIR,
        "tests",
        "components",
        "foundation",
        "showcase-smoke.test.tsx",
      ),
    )
    for (const demoName of demoNames) {
      expect(
        importedDemos.has(demoName),
        `showcase-smoke.test.tsx missing import for demo "${demoName}"`,
      ).toBe(true)
    }

    const adrDir = path.join(ROOT_DIR, "docs", "adr")
    const adrFiles = fs
      .readdirSync(adrDir)
      .filter((entry) => entry.endsWith(".md"))
      .sort()
    expect(adrFiles.length).toBeGreaterThan(0)
    for (const adrFile of adrFiles) {
      const adrRelPath = `docs/adr/${adrFile}`
      expect(llmsContent, `public/llms.txt missing ${adrRelPath}`).toContain(
        adrRelPath,
      )
    }
    const latestAdrRelPath = `docs/adr/${adrFiles[adrFiles.length - 1]}`
    expect(
      readmeContent,
      `README.md missing latest ADR ${latestAdrRelPath}`,
    ).toContain(latestAdrRelPath)
  })

  it("keeps literal ARIA landmark aria-labels globally unique per role across shipped demos, pure playgrounds, and the root smoke fixture", () => {
    const examplesDir = path.join(ROOT_DIR, "registry", "shadcn", "examples")
    const playgroundsDir = path.join(
      ROOT_DIR,
      "apps",
      "docs",
      "src",
      "playgrounds",
    )
    const smokeFixturePath = path.join(
      ROOT_DIR,
      "tests",
      "components",
      "foundation",
      "showcase-smoke.test.tsx",
    )
    const scannedFiles = [
      ...walkFiles(examplesDir).filter((filePath) => /\.tsx?$/.test(filePath)),
      ...walkFiles(playgroundsDir).filter(
        (filePath) =>
          /\.tsx?$/.test(filePath) &&
          !path.basename(filePath).startsWith("navbar-playground"),
      ),
      smokeFixturePath,
    ]

    const sources = scannedFiles.map((filePath) => ({
      rel: path.relative(ROOT_DIR, filePath).split(path.sep).join("/"),
      src: fs.readFileSync(filePath, "utf8"),
    }))
    const scannedRelSet = new Set(sources.map((entry) => entry.rel))
    expect(
      scannedRelSet.has("tests/components/foundation/showcase-smoke.test.tsx"),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/faceted-filter-showcase.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/time-pickers-playground.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/time-pickers-playground-time.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has(
        "apps/docs/src/playgrounds/time-pickers-playground-datetime.tsx",
      ),
    ).toBe(true)
    expect(
      scannedRelSet.has("apps/docs/src/playgrounds/navbar-playground.tsx"),
    ).toBe(false)

    const collisions = collectLandmarkCollisions(sources)

    expect(
      collisions,
      `Duplicate landmark role+aria-label across demos, playgrounds, and showcase smoke fixture causes axe landmark-unique failure: ${collisions.join("; ")}`,
    ).toEqual([])
  })

  it("catches duplicate landmark labels across relocated playgrounds and examples while allowing distinct roles", () => {
    const collisions = collectLandmarkCollisions([
      {
        rel: "tests/components/foundation/showcase-smoke.test.tsx",
        src: `export function App() { return <nav aria-label={"Workspace" as const} /> }`,
      },
      {
        rel: "apps/docs/src/playgrounds/faceted-filter-showcase.tsx",
        src: `export function S() { return (<><section aria-label="Workspace" /><div role={"navigation" satisfies string} aria-label="Workspace" /></>) }`,
      },
      {
        rel: "registry/shadcn/examples/navigation/sample-demo.tsx",
        src: `export function D() { return (<><aside aria-label="Filters" /><aside aria-label="Filters" /></>) }`,
      },
    ])

    expect(collisions).toEqual([
      '"navigation:workspace" at tests/components/foundation/showcase-smoke.test.tsx:1, apps/docs/src/playgrounds/faceted-filter-showcase.tsx:1',
      '"complementary:filters" at registry/shadcn/examples/navigation/sample-demo.tsx:1, registry/shadcn/examples/navigation/sample-demo.tsx:1',
    ])
  })

  it("keeps browser test screenshot basenames <= 240 bytes (below POSIX 255-byte NAME_MAX)", () => {
    const componentsTestsDir = path.join(ROOT_DIR, "tests", "components")
    const violations: string[] = []

    for (const filePath of walkFiles(componentsTestsDir)) {
      if (!/\.test\.tsx?$/.test(filePath)) {
        continue
      }
      const rel = path
        .relative(componentsTestsDir, filePath)
        .split(path.sep)
        .join("/")
      const prefix = getBrowserScreenshotPrefix(rel)
      const src = fs.readFileSync(filePath, "utf8")
      violations.push(...findOversizedScreenshotTitles(rel, src, prefix))
    }

    expect(
      violations,
      `Oversized browser test titles trigger ENAMETOOLONG on Playwright failure screenshots:\n${violations.join("\n")}`,
    ).toEqual([])
  })

  it("applies the 24-byte WebKit screenshot prefix to nested navbar WebKit and picker *-webkit suites and fails oversized titles", () => {
    expect(
      Buffer.byteLength(
        getBrowserScreenshotPrefix("navigation/navbar/navbar-core.test.tsx"),
        "utf8",
      ),
    ).toBe(24)
    expect(
      Buffer.byteLength(
        getBrowserScreenshotPrefix("pickers/time/time-picker-webkit.test.tsx"),
        "utf8",
      ),
    ).toBe(24)
    expect(
      Buffer.byteLength(
        getBrowserScreenshotPrefix("pickers/time/time-picker-views.test.tsx"),
        "utf8",
      ),
    ).toBe(19)

    // 217-byte title fits Chromium (19 + 217 + 4 = 240B) but exceeds WebKit (24 + 217 + 4 = 245B > 240B).
    const boundaryTitle = "a".repeat(217)
    const sampleSource = `it(${JSON.stringify(boundaryTitle)}, () => {})`

    const navbarRel = "navigation/navbar/navbar-layout-scroll.test.tsx"
    const pickerWebkitRel = "pickers/time/time-picker-webkit.test.tsx"
    const pickerChromiumRel = "pickers/time/time-picker-views.test.tsx"

    expect(
      findOversizedScreenshotTitles(
        navbarRel,
        sampleSource,
        getBrowserScreenshotPrefix(navbarRel),
      ),
    ).toHaveLength(1)
    expect(
      findOversizedScreenshotTitles(
        pickerWebkitRel,
        sampleSource,
        getBrowserScreenshotPrefix(pickerWebkitRel),
      ),
    ).toHaveLength(1)
    expect(
      findOversizedScreenshotTitles(
        pickerChromiumRel,
        sampleSource,
        getBrowserScreenshotPrefix(pickerChromiumRel),
      ),
    ).toEqual([])
  })

  it("unwraps chained Vitest modifiers and .each/.for calls in the screenshot basename guard", () => {
    const longSuite = "suite ".repeat(20).trim()
    const longTitle = "title ".repeat(22).trim()
    const violations = findOversizedScreenshotTitles(
      "sample.test.tsx",
      `
        describe.concurrent.skip(${JSON.stringify(longSuite)}, () => {
          it.skip(${JSON.stringify(longTitle)}, () => {})
          it.only(${JSON.stringify(longTitle)}, () => {})
          test.each(["a", "b"])(${JSON.stringify(`${longTitle} %s`)}, () => {})
          test.for([1, 2])(${JSON.stringify(`${longTitle} %i`)}, () => {})
          test.each\`a | b\`(${JSON.stringify(`${longTitle} $a`)}, () => {})
          it("short title", () => {})
        })
        describe.skip.each(["x"])(${JSON.stringify(longSuite)}, () => {
          it(${JSON.stringify(longTitle)}, () => {})
        })
      `,
      "browser--chromium--",
    )

    expect(violations).toHaveLength(6)
    expect(
      violations.every((entry) => entry.startsWith("sample.test.tsx:")),
    ).toBe(true)
  })
})

describe("Shared llms catalog renderer & registry:sync integration", () => {
  it("renders extension-aware .md/.mdx links, optional SITE_URL pointer, and reusable catalog appendix deterministically", () => {
    const registry = assembleRegistryObject()
    const glossaryTerms = parseGlossaryTerms(
      fs.readFileSync(path.join(ROOT_DIR, "GLOSSARY.md"), "utf8"),
    )
    const adrDir = path.join(ROOT_DIR, "docs", "adr")
    const adrs = fs
      .readdirSync(adrDir)
      .filter((entry) => entry.endsWith(".md"))
      .sort((a, b) => a.localeCompare(b, "en"))
      .map((fileName) => ({
        fileName,
        title: extractAdrTitle(
          fs.readFileSync(path.join(adrDir, fileName), "utf8"),
          fileName,
        ),
      }))

    const mixedExtensions = new Map<string, ".md" | ".mdx">([
      ["responsive-dialog", ".mdx"],
      ["navbar", ".mdx"],
      ["responsive-sheet", ".md"],
    ])

    const withoutSiteUrl = renderRootLlmsTxt({
      registry,
      componentDocExtensions: mixedExtensions,
      glossaryTerms,
      adrs,
    })
    expect(withoutSiteUrl).toContain("docs/components/responsive-dialog.mdx")
    expect(withoutSiteUrl).toContain("docs/components/navbar.mdx")
    expect(withoutSiteUrl).toContain("docs/components/responsive-sheet.md")
    expect(withoutSiteUrl).not.toContain(
      "docs/components/responsive-dialog.md)",
    )
    expect(withoutSiteUrl).not.toContain("/llms.txt)")

    const withSiteUrl = renderRootLlmsTxt({
      registry,
      componentDocExtensions: mixedExtensions,
      glossaryTerms,
      adrs,
      siteUrl: "https://shadcn-extended.dev/",
    })
    expect(withSiteUrl).toContain("https://shadcn-extended.dev/llms.txt")

    const appendix = renderLlmsCatalogAppendix({
      registry,
      glossaryTerms,
      adrs,
    })
    expect(appendix).toContain(`${registry.items.length} Registry Items`)
    expect(appendix).toContain("30 Public UI Components")
    expect(appendix).toContain("7 Public Hooks")
    expect(appendix).toContain("30 Runnable Demos")
    expect(appendix).toContain("DST Disambiguation")
    expect(appendix).toContain("docs/adr/0015-")
  })

  it("rejects duplicate .md and .mdx files for the same component slug in discoverComponentDocExtensions", () => {
    withTempDir("shadcn-extended-llms-dup-", (tmpDir) => {
      fs.writeFileSync(path.join(tmpDir, "responsive-dialog.md"), "# MD\n")
      fs.writeFileSync(path.join(tmpDir, "responsive-dialog.mdx"), "---\n---\n")

      expect(() => discoverComponentDocExtensions(tmpDir)).toThrow(
        /responsive-dialog/,
      )
    })
  })

  it("syncs custom output llms.txt deterministically using the provided single assembled registry", () => {
    withTempDir("shadcn-extended-llms-sync-", (tmpDir) => {
      const registry = assembleRegistryObject()
      const targetPath = path.join(tmpDir, "llms.txt")

      const first = syncRootLlmsTxt(registry, {
        outputPath: targetPath,
        siteUrl: "https://docs.example.com",
      })
      expect(first.changed).toBe(true)
      expect(fs.readFileSync(targetPath, "utf8")).toContain(
        "https://docs.example.com/llms.txt",
      )

      const second = syncRootLlmsTxt(registry, {
        outputPath: targetPath,
        siteUrl: "https://docs.example.com",
      })
      expect(second.changed).toBe(false)
      expect(second.content).toBe(first.content)
    })
  })
})

describe("Strict .mdx-only component docs parity and single-pass MDX schema validator", () => {
  const publicUiSlugs = new Set([
    "responsive-dialog",
    "responsive-alert-dialog",
    "responsive-sheet",
    "responsive-popover",
    "navbar",
  ])
  const demoSlugs = new Set([
    "responsive-dialog-demo",
    "responsive-sheet-demo",
    "navbar-demo",
  ])

  const VALID_COMPONENT_MDX = `---
title: Responsive Dialog
description: 3-way responsive dialog adapting across Dialog, Drawer, and Sheet by Breakpoint.
component: responsive-dialog
related:
  - responsive-alert-dialog
  - responsive-sheet
  - responsive-popover
playground: /playgrounds/navbar
status: new
---

<ComponentPreview name="responsive-dialog-demo" />

## Installation

<InstallTabs name="responsive-dialog" />

## Usage

\`\`\`tsx
# Comment inside code block is allowed
export function Example() {
  return <ResponsiveDialog><Button>Open</Button></ResponsiveDialog>
}
\`\`\`

Inline code like \`<Callout />\` and \`# Heading\` and links like <https://base-ui.com> are allowed.

## API Reference

<auto-type-table
  path="registry/shadcn/ui/overlays/responsive-dialog.tsx"
  name="ResponsiveDialogProps"
/>

## Source

<ComponentSource name="responsive-dialog" />

## Related

<RelatedComponents />
`

  it("accepts a valid component MDX with all 5 self-closing allowlisted tags and reads each .mdx file once", () => {
    expect(
      validateMdxDocument({
        filePath: "docs/components/responsive-dialog.mdx",
        content: VALID_COMPONENT_MDX,
        kind: "component",
        publicUiSlugs,
        demoSlugs,
      }),
    ).toEqual([])

    withTempDir("shadcn-extended-mdx-single-read-", (tmpRoot) => {
      const compDir = path.join(tmpRoot, "docs", "components")
      const guidesDir = path.join(tmpRoot, "docs", "guides")
      fs.mkdirSync(compDir, { recursive: true })
      fs.mkdirSync(guidesDir, { recursive: true })
      fs.writeFileSync(
        path.join(compDir, "responsive-dialog.mdx"),
        VALID_COMPONENT_MDX,
        "utf8",
      )
      fs.writeFileSync(
        path.join(compDir, "responsive-sheet.mdx"),
        VALID_COMPONENT_MDX.replaceAll("responsive-dialog", "responsive-sheet")
          .replace("Responsive Dialog", "Responsive Sheet")
          .replace("- responsive-sheet", "- responsive-dialog"),
        "utf8",
      )
      fs.writeFileSync(
        path.join(guidesDir, "getting-started.mdx"),
        `---
title: Getting Started
description: Install and configure shadcn-extended in a Base UI project.
---

## Install

<InstallTabs package="@shadcn-extended/time" />

<RelatedComponents names={["responsive-dialog", "responsive-sheet"]} />
`,
        "utf8",
      )

      const { slugs, errors: dirErrors } =
        collectStrictMdxComponentDocs(compDir)
      expect(dirErrors).toEqual([])
      expect(slugs).toEqual(["responsive-dialog", "responsive-sheet"])

      const readSpy = vi.spyOn(fs, "readFileSync")
      try {
        const treeErrors = validateSiteMdxTree(
          tmpRoot,
          publicUiSlugs,
          demoSlugs,
        )
        expect(treeErrors).toEqual([])
        const mdxReads = readSpy.mock.calls.filter(([filePath]) =>
          String(filePath).endsWith(".mdx"),
        )
        expect(mdxReads).toHaveLength(3)
      } finally {
        readSpy.mockRestore()
      }
    })
  })

  it("rejects any .md component docs (standalone or alongside .mdx)", () => {
    withTempDir("shadcn-extended-mdx-only-check-", (tmpDir) => {
      fs.writeFileSync(path.join(tmpDir, "responsive-dialog.md"), "# MD\n")
      fs.writeFileSync(
        path.join(tmpDir, "responsive-dialog.mdx"),
        VALID_COMPONENT_MDX,
      )
      fs.writeFileSync(path.join(tmpDir, "responsive-sheet.md"), "# Legacy\n")
      const { slugs, errors } = collectStrictMdxComponentDocs(tmpDir)
      expect(slugs).toEqual(["responsive-dialog"])
      expect(errors).toHaveLength(2)
      expect(errors[0]).toMatch(/\.md component documentation is forbidden/i)
      expect(errors[0]).toContain("responsive-dialog.md")
      expect(errors[1]).toContain("responsive-sheet.md")
    })
  })

  it("rejects invalid frontmatter, self/duplicate/out-of-range related slugs, and duplicated registry.json metadata", () => {
    const missingFrontmatter = validateMdxDocument({
      filePath: "docs/components/responsive-dialog.mdx",
      content: "## Overview\n",
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(missingFrontmatter[0]).toMatch(/frontmatter/i)

    const badSchema = validateMdxDocument({
      filePath: "docs/components/responsive-dialog.mdx",
      content: `---
title: ""
description: "[link](https://example.com) ${"x".repeat(160)}"
component: responsive-sheet
related:
  - responsive-dialog
  - responsive-alert-dialog
  - responsive-alert-dialog
  - unknown-slug
playground: /not-a-playground
status: deprecated
categories:
  - overlay
tier: "1"
adaptation: breakpoint
usesInputCapability: "false"
dependencies:
  - react
registryDependencies:
  - dialog
files:
  - foo.tsx
demoName: responsive-dialog-demo
---

## Overview
`,
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })

    const joined = badSchema.join("\n")
    expect(joined).toContain('"title"')
    expect(joined).toContain("exceeds 160 chars")
    expect(joined).toContain("plain text")
    expect(joined).toContain("does not match filename slug")
    expect(joined).toContain("must not reference self")
    expect(joined).toContain("duplicate slug")
    expect(joined).toContain("unknown public UI slug")
    expect(joined).toContain("playground")
    expect(joined).toContain("status")
    for (const forbiddenKey of FORBIDDEN_REGISTRY_METADATA_KEYS) {
      expect(joined).toContain(`"${forbiddenKey}"`)
    }
  })

  it("rejects body # Title (ATX, Setext, and HTML <h1>) while permitting ## headings", () => {
    const atxErrors = validateMdxDocument({
      filePath: "docs/components/responsive-dialog.mdx",
      content: VALID_COMPONENT_MDX.replace(
        "## Installation",
        "# Responsive Dialog",
      ),
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(atxErrors.some((msg) => /ATX "# Title"/i.test(msg))).toBe(true)

    const setextErrors = validateMdxDocument({
      filePath: "docs/components/responsive-dialog.mdx",
      content: VALID_COMPONENT_MDX.replace(
        "## Installation",
        "Responsive Dialog\n=================",
      ),
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(setextErrors.some((msg) => /Setext <h1>/i.test(msg))).toBe(true)

    const htmlH1Errors = validateMdxDocument({
      filePath: "docs/components/responsive-dialog.mdx",
      content: `${VALID_COMPONENT_MDX}\n<h1 className="x">Heading</h1>\n`,
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })
    expect(htmlH1Errors.some((msg) => /<h1>/i.test(msg))).toBe(true)
  })

  it("rejects disallowed JSX/HTML tags, non-self-closing allowlisted tags, wrapped prose, and invalid tag props", () => {
    const badJsxErrors = validateMdxDocument({
      filePath: "docs/components/responsive-dialog.mdx",
      content: `---
title: Responsive Dialog
description: 3-way responsive dialog adapting across Dialog, Drawer, and Sheet by Breakpoint.
component: responsive-dialog
related:
  - responsive-alert-dialog
  - responsive-sheet
---

<Callout title="Note" />

<div>Wrapped prose inside HTML</div>

<ComponentPreview name="responsive-dialog-demo">
  Wrapped prose inside allowlisted tag
</ComponentPreview>

<InstallTabs name="responsive-dialog" package="foo" />

<RelatedComponents names={["responsive-sheet"]} />
`,
      kind: "component",
      publicUiSlugs,
      demoSlugs,
    })

    const joined = badJsxErrors.join("\n")
    expect(joined).toContain('Disallowed JSX/HTML tag "<Callout>"')
    expect(joined).toContain('Disallowed JSX/HTML tag "<div>"')
    expect(joined).toContain('Closing tag "</div>" is forbidden')
    expect(joined).toContain('Tag "<ComponentPreview>" must be self-closing')
    expect(joined).toContain('Closing tag "</ComponentPreview>" is forbidden')
    expect(joined).toContain(
      '<InstallTabs /> requires non-empty "name" XOR "package"',
    )
    expect(joined).toContain(
      "<RelatedComponents /> must be zero-arg on component docs",
    )
  })
})

import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { validateManifestItemMetadata } from "../../../scripts/check-registry-invariants.mjs"
import {
  extractImportSpecifiers,
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
  walkFiles,
} from "../../../scripts/lib/registry-scan.mjs"

function collectDevAppImportedDemos(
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
      if (relPosix.startsWith("registry/base/examples/")) {
        importedDemos.add(path.basename(relPosix).replace(/\.(ts|tsx)$/, ""))
      } else if (relPosix.startsWith("dev/")) {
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

  it("keeps docs/components, public/llms.txt, README.md, demos, and dev/App.tsx bidirectionally aligned with the assembled catalog", () => {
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

    // Bidirectional docs/components/*.md check (every public UI has a doc, zero orphan docs)
    const docsComponentsDir = path.join(ROOT_DIR, "docs", "components")
    const docNames = fs
      .readdirSync(docsComponentsDir)
      .filter((entry) => entry.endsWith(".md"))
      .map((entry) => entry.slice(0, -".md".length))
      .sort((a, b) => a.localeCompare(b, "en"))
    expect(docNames).toEqual(publicUiNames)

    for (const name of publicUiNames) {
      const docRelPath = `docs/components/${name}.md`
      expect(llmsContent, `public/llms.txt missing ${docRelPath}`).toContain(
        docRelPath,
      )
      expect(readmeContent, `README.md missing ${docRelPath}`).toContain(
        docRelPath,
      )
    }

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

    // dev/App.tsx (and its local showcase modules) mounts every *-demo
    const importedDemos = collectDevAppImportedDemos(
      path.join(ROOT_DIR, "dev", "App.tsx"),
    )
    for (const demoName of demoNames) {
      expect(
        importedDemos.has(demoName),
        `dev/App.tsx missing import for demo "${demoName}"`,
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

  it("keeps literal ARIA landmark aria-labels globally unique per role across shipped demos and shared showcase modules in dev/App.tsx", () => {
    const examplesDir = path.join(ROOT_DIR, "registry", "base", "examples")
    const devDir = path.join(ROOT_DIR, "dev")
    const scannedFiles = [
      ...walkFiles(examplesDir).filter((filePath) => /\.tsx?$/.test(filePath)),
      ...walkFiles(devDir).filter(
        (filePath) =>
          /\.tsx?$/.test(filePath) &&
          !path.basename(filePath).startsWith("navbar-playground"),
      ),
    ]

    const sources = scannedFiles.map((filePath) => ({
      rel: path.relative(ROOT_DIR, filePath).split(path.sep).join("/"),
      src: fs.readFileSync(filePath, "utf8"),
    }))
    const scannedRelSet = new Set(sources.map((entry) => entry.rel))
    expect(scannedRelSet.has("dev/App.tsx")).toBe(true)
    expect(scannedRelSet.has("dev/faceted-filter-showcase.tsx")).toBe(true)
    expect(scannedRelSet.has("dev/time-pickers-playground.tsx")).toBe(true)
    expect(scannedRelSet.has("dev/time-pickers-playground-time.tsx")).toBe(true)
    expect(scannedRelSet.has("dev/time-pickers-playground-datetime.tsx")).toBe(
      true,
    )
    expect(scannedRelSet.has("dev/navbar-playground.tsx")).toBe(false)

    const collisions = collectLandmarkCollisions(sources)

    expect(
      collisions,
      `Duplicate landmark role+aria-label across demos and dev/App.tsx showcase causes axe landmark-unique failure: ${collisions.join("; ")}`,
    ).toEqual([])
  })

  it("catches duplicate landmark labels across dev/ showcase and examples while allowing distinct roles", () => {
    const collisions = collectLandmarkCollisions([
      {
        rel: "dev/App.tsx",
        src: `export function App() { return <nav aria-label={"Workspace" as const} /> }`,
      },
      {
        rel: "dev/faceted-filter-showcase.tsx",
        src: `export function S() { return (<><section aria-label="Workspace" /><div role={"navigation" satisfies string} aria-label="Workspace" /></>) }`,
      },
      {
        rel: "registry/base/examples/navigation/sample-demo.tsx",
        src: `export function D() { return (<><aside aria-label="Filters" /><aside aria-label="Filters" /></>) }`,
      },
    ])

    expect(collisions).toEqual([
      '"navigation:workspace" at dev/App.tsx:1, dev/faceted-filter-showcase.tsx:1',
      '"complementary:filters" at registry/base/examples/navigation/sample-demo.tsx:1, registry/base/examples/navigation/sample-demo.tsx:1',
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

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

  it("keeps literal ARIA landmark aria-labels globally unique per role across shipped demos mounted together in dev/App.tsx", () => {
    const examplesDir = path.join(ROOT_DIR, "registry", "base", "examples")
    const implicitLandmarkRoleByTag = new Map<string, string>([
      ["nav", "navigation"],
      ["NavbarNav", "navigation"],
      ["ResponsiveNavigationMenu", "navigation"],
      ["ResponsiveNavigationMenuDrilldown", "navigation"],
      ["ResponsiveBreadcrumb", "navigation"],
      ["aside", "complementary"],
      ["main", "main"],
      ["section", "region"],
    ])
    const landmarkRoles = new Set([
      "navigation",
      "region",
      "complementary",
      "main",
    ])
    const locationsByRoleAndLabel = new Map<string, string[]>()

    const getStaticAttrString = (
      attrs: ts.JsxAttributes,
      attrName: string,
      sf: ts.SourceFile,
    ): string | null => {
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
        if (
          ts.isJsxExpression(prop.initializer) &&
          prop.initializer.expression &&
          (ts.isStringLiteral(prop.initializer.expression) ||
            ts.isNoSubstitutionTemplateLiteral(prop.initializer.expression))
        ) {
          return prop.initializer.expression.text.trim()
        }
      }
      return null
    }

    for (const filePath of walkFiles(examplesDir)) {
      if (!/\.tsx?$/.test(filePath)) {
        continue
      }
      const rel = path.relative(ROOT_DIR, filePath).split(path.sep).join("/")
      const src = fs.readFileSync(filePath, "utf8")
      const sf = ts.createSourceFile(
        filePath,
        src,
        ts.ScriptTarget.Latest,
        true,
      )
      const visit = (node: ts.Node) => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const tag = node.tagName.getText(sf)
          const explicitRole = getStaticAttrString(node.attributes, "role", sf)
          const effectiveRole =
            explicitRole !== null
              ? landmarkRoles.has(explicitRole)
                ? explicitRole
                : null
              : (implicitLandmarkRoleByTag.get(tag) ?? null)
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

    const collisions = [...locationsByRoleAndLabel.entries()]
      .filter(([, locations]) => locations.length > 1)
      .map(([key, locations]) => `"${key}" at ${locations.join(", ")}`)

    expect(
      collisions,
      `Duplicate landmark role+aria-label across demos causes axe landmark-unique failure in dev/App.tsx: ${collisions.join("; ")}`,
    ).toEqual([])
  })

  it("keeps browser test screenshot basenames <= 240 bytes (below POSIX 255-byte NAME_MAX)", () => {
    const componentsTestsDir = path.join(ROOT_DIR, "tests", "components")
    const maxScreenshotBytes = 240
    const violations: string[] = []

    for (const filePath of walkFiles(componentsTestsDir)) {
      if (!/\.test\.tsx?$/.test(filePath)) {
        continue
      }
      const rel = path
        .relative(componentsTestsDir, filePath)
        .split(path.sep)
        .join("/")
      const prefix = /^navigation\/navbar-.*\.test\.tsx?$/.test(rel)
        ? "browser-webkit--webkit--"
        : "browser--chromium--"
      const src = fs.readFileSync(filePath, "utf8")
      const sf = ts.createSourceFile(
        filePath,
        src,
        ts.ScriptTarget.Latest,
        true,
      )

      const visit = (node: ts.Node, suiteStack: readonly string[]) => {
        if (ts.isCallExpression(node) && node.arguments.length >= 2) {
          const expr = node.expression
          const calleeName = ts.isIdentifier(expr)
            ? expr.text
            : ts.isPropertyAccessExpression(expr)
              ? expr.expression.getText(sf)
              : ""
          const first = node.arguments[0]
          if (
            (calleeName === "describe" ||
              calleeName === "it" ||
              calleeName === "test") &&
            first &&
            (ts.isStringLiteral(first) ||
              ts.isNoSubstitutionTemplateLiteral(first))
          ) {
            if (calleeName === "describe") {
              const nextStack = [...suiteStack, first.text]
              for (const arg of node.arguments.slice(1)) {
                visit(arg, nextStack)
              }
              return
            }
            const full = [...suiteStack, first.text].join(" > ")
            const sanitized = full.replace(/[^a-zA-Z0-9_-]/g, "-")
            const bytes = Buffer.byteLength(`${prefix}${sanitized}.png`, "utf8")
            if (bytes > maxScreenshotBytes) {
              const line =
                sf.getLineAndCharacterOfPosition(first.getStart(sf)).line + 1
              violations.push(
                `${rel}:${line} (${bytes}B > ${maxScreenshotBytes}B): ${first.text}`,
              )
            }
          }
        }
        ts.forEachChild(node, (child) => visit(child, suiteStack))
      }
      visit(sf, [])
    }

    expect(
      violations,
      `Oversized browser test titles trigger ENAMETOOLONG on Playwright failure screenshots:\n${violations.join("\n")}`,
    ).toEqual([])
  })
})

import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { withTempDir } from "../../setup/registry-test-helpers"

interface PackageJsonShape {
  readonly exports?: Readonly<Record<string, unknown>> | undefined
}

interface ExportedModuleSymbols {
  readonly functions: readonly string[]
  readonly types: readonly string[]
  readonly constants: readonly string[]
}

function extractSubpathSlugs(pkgJson: PackageJsonShape): {
  readonly slugs: readonly string[]
  readonly errors: readonly string[]
} {
  const errors: string[] = []
  const exportsMap = pkgJson.exports ?? {}
  const slugs: string[] = []

  for (const key of Object.keys(exportsMap)) {
    if (key === "." || key === "./index") {
      errors.push(
        `Root barrel export "${key}" is forbidden in @shadcn-extended/time package.json`,
      )
      continue
    }
    if (!key.startsWith("./") || key.slice(2).includes("/")) {
      errors.push(`Unsupported subpath export key "${key}"`)
      continue
    }
    slugs.push(key.slice(2))
  }

  return {
    slugs: slugs.sort((a, b) => a.localeCompare(b, "en")),
    errors,
  }
}

function collectTimeDocSlugs(docsTimeDir: string): {
  readonly hasIndex: boolean
  readonly subpathSlugs: readonly string[]
  readonly errors: readonly string[]
} {
  if (!fs.existsSync(docsTimeDir)) {
    return {
      hasIndex: false,
      subpathSlugs: [],
      errors: [`Missing directory: ${docsTimeDir}`],
    }
  }

  const entries = fs
    .readdirSync(docsTimeDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  const errors: string[] = []
  const subpathSlugs: string[] = []
  let hasIndex = false

  for (const entry of entries) {
    if (entry.name.endsWith(".md")) {
      errors.push(
        `Plain .md file "${entry.name}" is forbidden in docs/packages/time; use .mdx`,
      )
      continue
    }
    if (!entry.name.endsWith(".mdx")) {
      continue
    }
    const slug = entry.name.slice(0, -".mdx".length)
    if (slug === "index") {
      hasIndex = true
      continue
    }
    subpathSlugs.push(slug)
  }

  return {
    hasIndex,
    subpathSlugs: subpathSlugs.sort((a, b) => a.localeCompare(b, "en")),
    errors,
  }
}

function validateTimePackageDocParity(
  pkgJson: PackageJsonShape,
  docsTimeDir: string,
): readonly string[] {
  const { slugs: exportSlugs, errors: exportErrors } =
    extractSubpathSlugs(pkgJson)
  const {
    hasIndex,
    subpathSlugs: docSlugs,
    errors: docErrors,
  } = collectTimeDocSlugs(docsTimeDir)

  const errors = [...exportErrors, ...docErrors]

  if (!hasIndex) {
    errors.push("Missing docs/packages/time/index.mdx overview page")
  }

  const exportSet = new Set(exportSlugs)
  const docSet = new Set(docSlugs)

  for (const slug of exportSlugs) {
    if (!docSet.has(slug)) {
      errors.push(
        `Missing docs/packages/time/${slug}.mdx for package subpath "./${slug}"`,
      )
    }
  }

  for (const slug of docSlugs) {
    if (!exportSet.has(slug)) {
      errors.push(
        `Orphan docs/packages/time/${slug}.mdx has no matching export in packages/time/package.json`,
      )
    }
  }

  return errors
}

function extractExportedSymbols(filePath: string): ExportedModuleSymbols {
  const sourceText = fs.readFileSync(filePath, "utf8")
  const sf = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  )

  const functions = new Set<string>()
  const types = new Set<string>()
  const constants = new Set<string>()

  for (const stmt of sf.statements) {
    const modifiers = ts.canHaveModifiers(stmt)
      ? ts.getModifiers(stmt)
      : undefined
    const isExported = modifiers?.some(
      (mod) => mod.kind === ts.SyntaxKind.ExportKeyword,
    )
    if (isExported) {
      if (ts.isFunctionDeclaration(stmt) && stmt.name) {
        functions.add(stmt.name.text)
      } else if (
        (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt)) &&
        stmt.name
      ) {
        types.add(stmt.name.text)
      } else if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name)) {
            constants.add(decl.name.text)
          }
        }
      }
      continue
    }

    if (
      ts.isExportDeclaration(stmt) &&
      stmt.exportClause &&
      ts.isNamedExports(stmt.exportClause)
    ) {
      for (const el of stmt.exportClause.elements) {
        constants.add(el.name.text)
      }
    }
  }

  return {
    functions: [...functions].sort((a, b) => a.localeCompare(b, "en")),
    types: [...types].sort((a, b) => a.localeCompare(b, "en")),
    constants: [...constants].sort((a, b) => a.localeCompare(b, "en")),
  }
}

function validateSubpathReferenceCoverage(
  slug: string,
  mdxContent: string,
  symbols: ExportedModuleSymbols,
): readonly string[] {
  const errors: string[] = []
  const expectedModulePath = `packages/time/src/${slug}.ts`

  if (!mdxContent.includes(`<auto-type-table`)) {
    errors.push(
      `docs/packages/time/${slug}.mdx must include <auto-type-table />`,
    )
  }
  if (!mdxContent.includes(expectedModulePath)) {
    errors.push(
      `docs/packages/time/${slug}.mdx must target ${expectedModulePath} in <auto-type-table />`,
    )
  }

  for (const symbol of [
    ...symbols.functions,
    ...symbols.types,
    ...symbols.constants,
  ]) {
    const symbolRe = new RegExp(`\\b${symbol}\\b`)
    if (!symbolRe.test(mdxContent)) {
      errors.push(
        `docs/packages/time/${slug}.mdx is missing exported symbol "${symbol}" from ${expectedModulePath}`,
      )
    }
  }

  return errors
}

describe("@shadcn-extended/time package docs parity & coverage", () => {
  const timePkgPath = path.join(ROOT_DIR, "packages", "time", "package.json")
  const docsTimeDir = path.join(ROOT_DIR, "docs", "packages", "time")
  const timeSrcDir = path.join(ROOT_DIR, "packages", "time", "src")
  const timeReadmePath = path.join(ROOT_DIR, "packages", "time", "README.md")

  it("maintains 1:1 parity between packages/time/package.json subpath exports and docs/packages/time/*.mdx", () => {
    const pkgJson = JSON.parse(
      fs.readFileSync(timePkgPath, "utf8"),
    ) as PackageJsonShape

    expect(validateTimePackageDocParity(pkgJson, docsTimeDir)).toEqual([])
  })

  it("documents overview install tabs, no-root-barrel warning, and all exported functions, types, and constants per subpath", () => {
    const pkgJson = JSON.parse(
      fs.readFileSync(timePkgPath, "utf8"),
    ) as PackageJsonShape
    const { slugs } = extractSubpathSlugs(pkgJson)
    expect(slugs).toEqual(["dst", "format", "grid", "range"])

    const indexPath = path.join(docsTimeDir, "index.mdx")
    const indexContent = fs.readFileSync(indexPath, "utf8")
    expect(indexContent).toContain(
      '<InstallTabs package="@shadcn-extended/time" />',
    )
    expect(indexContent.toLowerCase()).toContain("no root barrel")
    for (const slug of slugs) {
      expect(indexContent).toContain(`/docs/packages/time/${slug}`)
    }

    const totalFunctions = new Set<string>()
    const totalTypes = new Set<string>()
    const totalConstants = new Set<string>()

    for (const slug of slugs) {
      const mdxPath = path.join(docsTimeDir, `${slug}.mdx`)
      const tsPath = path.join(timeSrcDir, `${slug}.ts`)
      const mdxContent = fs.readFileSync(mdxPath, "utf8")
      const symbols = extractExportedSymbols(tsPath)

      for (const fn of symbols.functions) totalFunctions.add(fn)
      for (const t of symbols.types) totalTypes.add(t)
      for (const c of symbols.constants) totalConstants.add(c)

      expect(
        validateSubpathReferenceCoverage(slug, mdxContent, symbols),
      ).toEqual([])
    }

    expect(totalFunctions.size).toBeGreaterThanOrEqual(72)
    expect(totalTypes.size).toBeGreaterThanOrEqual(62)
    expect(totalConstants.size).toBe(10)
  })

  it("keeps packages/time/README.md concise and linked to /docs/packages/time", () => {
    const readme = fs.readFileSync(timeReadmePath, "utf8")
    const lineCount = readme.trimEnd().split(/\r?\n/).length

    expect(lineCount).toBeLessThanOrEqual(45)
    expect(readme).toContain("/docs/packages/time")
    expect(readme.toLowerCase()).toContain("no root barrel")
  })

  it("detects missing subpath docs, orphan docs, root barrel exports, and undocumented symbols", () => {
    withTempDir("time-docs-parity-", (tmpDir) => {
      fs.writeFileSync(
        path.join(tmpDir, "index.mdx"),
        "---\ntitle: Time\n---\n",
      )
      fs.writeFileSync(path.join(tmpDir, "grid.mdx"), "---\ntitle: Grid\n---\n")
      fs.writeFileSync(
        path.join(tmpDir, "orphan.mdx"),
        "---\ntitle: Orphan\n---\n",
      )

      const errors = validateTimePackageDocParity(
        {
          exports: {
            ".": { import: "./dist/index.js" },
            "./grid": { import: "./dist/grid.js" },
            "./dst": { import: "./dist/dst.js" },
          },
        },
        tmpDir,
      )

      expect(errors).toContain(
        'Root barrel export "." is forbidden in @shadcn-extended/time package.json',
      )
      expect(errors).toContain(
        'Missing docs/packages/time/dst.mdx for package subpath "./dst"',
      )
      expect(errors).toContain(
        "Orphan docs/packages/time/orphan.mdx has no matching export in packages/time/package.json",
      )
    })

    const coverageErrors = validateSubpathReferenceCoverage(
      "grid",
      "No auto type table or symbols here.",
      {
        functions: ["createTimeGrid"],
        types: ["TimeGridOptions"],
        constants: [],
      },
    )
    expect(coverageErrors).toContain(
      "docs/packages/time/grid.mdx must include <auto-type-table />",
    )
    expect(coverageErrors).toContain(
      "docs/packages/time/grid.mdx must target packages/time/src/grid.ts in <auto-type-table />",
    )
    expect(coverageErrors).toContain(
      'docs/packages/time/grid.mdx is missing exported symbol "createTimeGrid" from packages/time/src/grid.ts',
    )
    expect(coverageErrors).toContain(
      'docs/packages/time/grid.mdx is missing exported symbol "TimeGridOptions" from packages/time/src/grid.ts',
    )
  })
})

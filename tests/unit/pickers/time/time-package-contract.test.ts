import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  BARREL_FILENAMES,
  REGISTRY_BASE_DIR,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  extractImportSpecifiers,
  toPosixPath,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"

const TIME_PKG_DIR = path.join(ROOT_DIR, "packages", "time")
const TIME_SRC_DIR = path.join(TIME_PKG_DIR, "src")
const TIME_DIST_DIR = path.join(TIME_PKG_DIR, "dist")
const EXPECTED_SUBPATHS = ["./dst", "./format", "./grid", "./range"] as const
const ALLOWED_PACKAGE_SPECIFIERS = new Set(
  EXPECTED_SUBPATHS.map((sub) => `@shadcn-extended/time/${sub.slice(2)}`),
)

function runNodeEsmSnippet(code: string) {
  return spawnSync(process.execPath, ["--input-type=module", "-e", code], {
    cwd: ROOT_DIR,
    encoding: "utf8",
  })
}

describe("@shadcn-extended/time package contract", () => {
  it("declares zero runtime/peer dependencies, sideEffects: false, and exactly 4 strict subpath exports with no root barrel", () => {
    const pkgPath = path.join(TIME_PKG_DIR, "package.json")
    expect(fs.existsSync(pkgPath)).toBe(true)

    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      readonly name?: string
      readonly version?: string
      readonly type?: string
      readonly license?: string
      readonly author?: string
      readonly sideEffects?: boolean
      readonly dependencies?: Record<string, string>
      readonly peerDependencies?: Record<string, string>
      readonly files?: readonly string[]
      readonly scripts?: Record<string, string>
      readonly exports?: Record<
        string,
        { readonly types?: string; readonly import?: string }
      >
    }

    expect(pkg.name).toBe("@shadcn-extended/time")
    expect(pkg.version).toBe("0.1.0")
    expect(pkg.type).toBe("module")
    expect(pkg.license).toBe("MIT")
    expect(pkg.author).toBe("Jean-Baptiste Manillier")
    expect(pkg.sideEffects).toBe(false)
    expect(pkg.dependencies).toEqual({})
    expect(pkg.peerDependencies).toEqual({})
    expect(pkg.files).toEqual(["dist", "README.md", "LICENSE"])
    expect(pkg.scripts?.build).toBe("tsc -p tsconfig.json")
    expect(pkg.scripts?.prepack).toBe("pnpm build")

    expect(fs.existsSync(path.join(TIME_PKG_DIR, "README.md"))).toBe(true)
    expect(fs.existsSync(path.join(TIME_PKG_DIR, "LICENSE"))).toBe(true)

    expect(Object.keys(pkg.exports ?? {}).sort()).toEqual([
      ...EXPECTED_SUBPATHS,
    ])
    expect(pkg.exports?.["."]).toBeUndefined()

    for (const subpath of EXPECTED_SUBPATHS) {
      const name = subpath.slice(2)
      expect(pkg.exports?.[subpath]).toEqual({
        types: `./dist/${name}.d.ts`,
        import: `./dist/${name}.js`,
      })
      expect(fs.existsSync(path.join(TIME_DIST_DIR, `${name}.js`))).toBe(true)
      expect(fs.existsSync(path.join(TIME_DIST_DIR, `${name}.d.ts`))).toBe(true)
    }
  })

  it("keeps src/ and built dist/ free of barrels, use client directives, external imports, and files over 2,000 LOC", () => {
    const srcFiles = walkFiles(TIME_SRC_DIR).filter((file) =>
      SOURCE_EXTENSIONS_RE.test(file),
    )
    const distFiles = walkFiles(TIME_DIST_DIR).filter(
      (file) => file.endsWith(".js") || file.endsWith(".d.ts"),
    )

    expect(srcFiles.length).toBeGreaterThanOrEqual(4)
    expect(distFiles.length).toBeGreaterThanOrEqual(8)

    for (const filePath of srcFiles) {
      const base = path.basename(filePath)
      expect(BARREL_FILENAMES.has(base), `Barrel forbidden: ${filePath}`).toBe(
        false,
      )
      const content = fs.readFileSync(filePath, "utf8")
      const lineCount = content.split(/\r?\n/).length
      expect(
        lineCount,
        `${path.relative(ROOT_DIR, filePath)} exceeds 2,000 LOC (${lineCount})`,
      ).toBeLessThanOrEqual(2_000)
    }

    for (const filePath of [...srcFiles, ...distFiles]) {
      const base = path.basename(filePath)
      expect(BARREL_FILENAMES.has(base), `Barrel forbidden: ${filePath}`).toBe(
        false,
      )
      const content = fs.readFileSync(filePath, "utf8")
      expect(
        content,
        `"use client" forbidden in ${path.relative(ROOT_DIR, filePath)}`,
      ).not.toMatch(/["']use client["']/)

      for (const spec of extractImportSpecifiers(content, filePath)) {
        expect(
          spec.startsWith("./") || spec.startsWith("../"),
          `External import "${spec}" forbidden in ${path.relative(ROOT_DIR, filePath)}`,
        ).toBe(true)
        expect(spec).not.toMatch(
          /react|react-dom|@base-ui\/react|date-fns|react-day-picker/,
        )
      }
    }
  })

  it("rejects bare root and internal subpath imports in native Node ESM and isolates range exports to /range", () => {
    const bareResult = runNodeEsmSnippet(
      `import("@shadcn-extended/time").then(() => { process.exit(2) }, (err) => { console.log(err.code ?? err.message) })`,
    )
    expect(bareResult.status).toBe(0)
    expect(bareResult.stdout.trim()).toBe("ERR_PACKAGE_PATH_NOT_EXPORTED")

    const internalResult = runNodeEsmSnippet(
      `import("@shadcn-extended/time/_internal/cache").then(() => { process.exit(2) }, (err) => { console.log(err.code ?? err.message) })`,
    )
    expect(internalResult.status).toBe(0)
    expect(internalResult.stdout.trim()).toBe("ERR_PACKAGE_PATH_NOT_EXPORTED")

    const subpathsResult = runNodeEsmSnippet(
      [
        'const dst = await import("@shadcn-extended/time/dst")',
        'const format = await import("@shadcn-extended/time/format")',
        'const grid = await import("@shadcn-extended/time/grid")',
        'const range = await import("@shadcn-extended/time/range")',
        "console.log(JSON.stringify({",
        "  dst: Object.keys(dst).sort(),",
        "  format: Object.keys(format).sort(),",
        "  grid: Object.keys(grid).sort(),",
        "  range: Object.keys(range).sort(),",
        "}))",
      ].join("\n"),
    )
    expect(subpathsResult.status, subpathsResult.stderr).toBe(0)

    const loaded = JSON.parse(subpathsResult.stdout) as Record<
      "dst" | "format" | "grid" | "range",
      string[]
    >

    expect(loaded.dst).toContain("resolveWallDateTime")
    expect(loaded.dst).toContain("getDstGapsForDay")
    expect(loaded.dst).toContain("getDstFoldsForDay")
    expect(loaded.dst).toContain("wallPartsToUtcMs")
    expect(loaded.dst).toContain("EMPTY_DST_GAPS")
    expect(loaded.dst).toContain("EMPTY_DST_FOLDS")
    expect(loaded.format).toContain("pad2")

    const movedFormatRangeSymbols = [
      "DEFAULT_TIME_RANGE_PICKER_LABELS",
      "resolveTimeRangePickerLabels",
      "formatDuration",
    ]
    for (const sym of movedFormatRangeSymbols) {
      expect(loaded.format).not.toContain(sym)
      expect(loaded.range).toContain(sym)
    }

    const movedGridRangeSymbols = [
      "isOvernightTimeRange",
      "computeTimeRangeDurationSeconds",
      "shiftTimeBySeconds",
      "isStickyDurationWithinWindow",
      "normalizeTimeRangeValue",
      "areTimeRangesEqual",
    ]
    for (const sym of movedGridRangeSymbols) {
      expect(loaded.grid).not.toContain(sym)
      expect(loaded.range).toContain(sym)
    }

    // /grid must not re-export /format symbols as a barrel
    expect(loaded.grid).not.toContain("formatDisplayTime")
    expect(loaded.grid).not.toContain("parseTimeInput")
    // Single-time overnight window helpers remain in /grid
    expect(loaded.grid).toContain("isOvernightWindow")
    expect(loaded.grid).toContain("getWindowLengthSeconds")
    expect(loaded.grid).toContain("offsetInWindow")
  })

  it("restricts @shadcn-extended/time/range imports in registry/base/ exclusively to time-range-picker* modules and forbids bare package imports", () => {
    const registryFiles = walkFiles(REGISTRY_BASE_DIR).filter((file) =>
      SOURCE_EXTENSIONS_RE.test(file),
    )

    for (const filePath of registryFiles) {
      const relPosix = toPosixPath(path.relative(ROOT_DIR, filePath))
      const base = path.basename(filePath)
      const content = fs.readFileSync(filePath, "utf8")
      for (const spec of extractImportSpecifiers(content, filePath)) {
        if (
          spec === "@shadcn-extended/time" ||
          spec.startsWith("@shadcn-extended/time/")
        ) {
          expect(
            ALLOWED_PACKAGE_SPECIFIERS.has(spec),
            `Disallowed @shadcn-extended/time import "${spec}" in ${relPosix}`,
          ).toBe(true)

          if (spec === "@shadcn-extended/time/range") {
            expect(
              base.startsWith("time-range-picker") ||
                base.startsWith("responsive-time-range-picker"),
              `Only time-range-picker* modules may import "@shadcn-extended/time/range" (found in ${relPosix})`,
            ).toBe(true)
          }
        }
      }
    }
  })
})

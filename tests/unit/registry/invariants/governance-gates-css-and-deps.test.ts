import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import {
  loadOverlayManifests,
  withTempDir,
} from "../../../setup/registry-test-helpers"
import {
  assembleRegistryObject,
  discoverManifestPaths,
} from "../../../../scripts/build-registry.mjs"
import {
  collectFoundationUiNames,
  discoverWorkspacePackageJsonPaths,
  runRegistryInvariants,
  validateCrossTargetIsolation,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
} from "../../../../scripts/check-registry-invariants.mjs"
import {
  TIME_WORKSPACE_PACKAGE,
  runDeslopPlease,
  stageWorkspaceFreeRootTree,
} from "../../../../scripts/deslop-please.mjs"
import {
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { parseWithParents } from "../../../../scripts/lib/css-invariants-ast.mjs"
import { validateSplitSurfaceCssGovernance } from "../../../../scripts/lib/css-invariants-surfaces.mjs"
import {
  validateManifestCssMirrorSync,
  validateManifestDepSpecifierConsistency,
  validateTimePackageSubpathIsolation,
} from "../../../../scripts/lib/governance-invariants.mjs"
import {
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  toPosixPath,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"

describe("Gate 4 — [non-modal-has-css-sync] & manifest CSS mirror", () => {
  it("verifies real overlay manifests and navbar.manifest.json css entries are mirrored in src/index.css", () => {
    const { entries } = loadOverlayManifests()
    const relPath = "registry/shadcn/ui/navigation/navbar/navbar.manifest.json"
    const item = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8"),
    ) as Record<string, unknown>
    const manifestEntries = [...entries, { relPath, item }]
    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )

    expect(validateManifestCssMirrorSync(manifestEntries, indexCss)).toEqual([])
  })

  it("matches an escaped quote in a selector and a quoted semicolon in its value", () => {
    const css = { ".target": { content: '"abc;def"' } }
    const entries = [
      { relPath: "sample.manifest.json", item: { name: "sample", css } },
    ]
    expect(
      validateManifestCssMirrorSync(
        entries,
        String.raw`.foo\',.target {content:"abc;def"}`,
      ),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(
        entries,
        String.raw`.foo\',.target {content:"abc"}`,
      ),
    ).toHaveLength(1)
  })

  it("rejects missing, commented-out, at-rule-mismatched, or declaration-drifted manifest css rules in src/index.css", () => {
    const overlayManifest = {
      name: "responsive-overlay",
      css: {
        '[data-slot="drawer-popup"][data-ending-style]': {
          "transition-property": "transform, opacity, filter",
        },
        "@media (any-pointer: coarse)": {
          ':where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after':
            {
              content: '""',
              "min-width": "2.75rem",
            },
        },
      },
    }
    const entries = [
      {
        relPath:
          "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
        item: overlayManifest,
      },
    ]

    // Commented out drawer ending-style rule
    const commentedOut = `
      /* [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter; } */
      @media (any-pointer: coarse) {
        :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {
          content: "";
          min-width: 2.75rem;
        }
      }
    `
    const commentedErrors = validateManifestCssMirrorSync(entries, commentedOut)
    expect(commentedErrors).toHaveLength(1)
    expect(commentedErrors[0]).toContain("[non-modal-has-css-sync]")
    expect(commentedErrors[0]).toContain("drawer-popup")

    // Wrong at-rule wrapper (missing @media (any-pointer: coarse))
    const missingMedia = `
      [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter; }
      :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {
        content: "";
        min-width: 2.75rem;
      }
    `
    const mediaErrors = validateManifestCssMirrorSync(entries, missingMedia)
    expect(mediaErrors).toHaveLength(1)
    expect(mediaErrors[0]).toContain("any-pointer: coarse")

    // Drifted declaration value
    const driftedDecl = `
      [data-slot="drawer-popup"][data-ending-style] { transition-property: transform; }
      @media (any-pointer: coarse) {
        :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {
          content: "";
          min-width: 2.75rem;
        }
      }
    `
    const declErrors = validateManifestCssMirrorSync(entries, driftedDecl)
    expect(declErrors).toHaveLength(1)
    expect(declErrors[0]).toContain("transition-property")
  })

  it("preserves @layer context so wrapping unlayered manifest rules in @layer base fails both sync gates while matching explicit @layer rules pass", () => {
    const unlayeredManifest = {
      name: "responsive-overlay",
      css: {
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])':
          { display: "none" },
      },
    }
    const layeredIndexCss = `
      @layer base {
        [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]),
        [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) {
          display: none;
        }
      }
    `
    const syncErrors = validateSplitSurfaceCssGovernance({
      ...loadOverlayManifests(),
      indexCssSource: layeredIndexCss,
    })
    expect(syncErrors).toHaveLength(1)
    expect(syncErrors[0]).toContain("[non-modal-has-css-sync]")

    const mirrorErrors = validateManifestCssMirrorSync(
      [
        {
          relPath:
            "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
          item: unlayeredManifest,
        },
      ],
      layeredIndexCss,
    )
    expect(mirrorErrors).toHaveLength(2)
    expect(
      mirrorErrors.every((e) => e.includes("[non-modal-has-css-sync]")),
    ).toBe(true)

    const explicitLayerManifest = {
      name: "sample-layered",
      css: {
        "@layer utilities": {
          "[data-sample-layer]": { display: "none" },
        },
      },
    }
    const explicitEntries = [
      {
        relPath: "registry/shadcn/ui/foundation/sample-layered.manifest.json",
        item: explicitLayerManifest,
      },
    ]
    expect(
      validateManifestCssMirrorSync(
        explicitEntries,
        `@layer utilities { [data-sample-layer] { display: none; } }`,
      ),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(
        explicitEntries,
        `[data-sample-layer] { display: none; }`,
      ),
    ).toHaveLength(1)
    expect(
      validateManifestCssMirrorSync(
        explicitEntries,
        `@layer base { [data-sample-layer] { display: none; } }`,
      ),
    ).toHaveLength(1)
  })

  it("rejects :root, .dark, and compound .dark theme selectors solely in validateManifestCssMirrorSync while allowing .dark-mode, .dark_theme, and --my:root", () => {
    const manifestWithThemeSelectors = {
      name: "responsive-overlay",
      css: {
        ":root": { "--custom": "1" },
        "@media (prefers-color-scheme: dark)": {
          ".dark": { "--custom": "2" },
        },
        "html.dark": { "--custom": "3" },
        "body.dark": { "--custom": "4" },
        "div.dark[data-x]": { "--custom": "5" },
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])':
          { display: "none" },
      },
    }
    const mirrorErrors = validateManifestCssMirrorSync(
      [
        {
          relPath:
            "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
          item: manifestWithThemeSelectors,
        },
      ],
      `
        :root { --custom: 1; }
        @media (prefers-color-scheme: dark) { .dark { --custom: 2; } }
        html.dark { --custom: 3; }
        body.dark { --custom: 4; }
        div.dark[data-x] { --custom: 5; }
        [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]),
        [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }
      `,
    )
    expect(mirrorErrors).toHaveLength(5)
    expect(
      mirrorErrors.every((e) => e.includes("[non-modal-has-css-sync]")),
    ).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('":root"'))).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('"html.dark"'))).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('"body.dark"'))).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('"div.dark[data-x]"'))).toBe(
      true,
    )

    // Non-theme lookalikes (.dark-mode, .dark_theme, --my:root) must remain allowed.
    const allowedManifest = {
      name: "lookalike-selectors",
      css: {
        ".dark-mode": { display: "block" },
        ".dark_theme": { display: "block" },
        "[data-token='--my:root']": { display: "block" },
        "--my:root": { display: "block" },
      },
    }
    expect(
      validateManifestCssMirrorSync(
        [
          {
            relPath: "registry/shadcn/ui/foundation/lookalike.manifest.json",
            item: allowedManifest,
          },
        ],
        `
          .dark-mode { display: block; }
          .dark_theme { display: block; }
          [data-token='--my:root'] { display: block; }
          --my:root { display: block; }
        `,
      ),
    ).toEqual([])

    // validateSplitSurfaceCssGovernance owns non-modal :has(~) sync only (no duplicate :root/.dark errors).
    const overlayManifests = loadOverlayManifests()
    expect(
      validateSplitSurfaceCssGovernance({
        ...overlayManifests,
        drawerKeyboardShellManifest: {
          ...overlayManifests.drawerKeyboardShellManifest,
          css: {
            ":root": { "--custom": "1" },
            ...(overlayManifests.drawerKeyboardShellManifest.css as Record<
              string,
              unknown
            >),
          },
        },
        indexCssSource: `[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }`,
      }),
    ).toEqual([])
  })
})

describe("Gate 5 — [time-package-subpath-isolation] & [manifest-dep-specifier-consistency]", () => {
  it("bans bare root and unknown @shadcn-extended/time imports across registry/, apps/docs/src/playgrounds/, and tests/ while exempting ERR_PACKAGE_PATH_NOT_EXPORTED dynamic test checks", () => {
    const badAll = `
      import { x } from "@shadcn-extended/time"
      import type { Y } from "@shadcn-extended/time"
      export { z } from "@shadcn-extended/time/_internal/cache"
      export type T = import("@shadcn-extended/time").Foo
      export const load = () => import("@shadcn-extended/time")
    `
    for (const relPath of [
      "registry/shadcn/ui/pickers/time/time-picker.tsx",
      "apps/docs/src/playgrounds/time-playground.tsx",
      "tests/unit/pickers/time/bad.test.ts",
    ]) {
      const errors = validateTimePackageSubpathIsolation(badAll, relPath)
      expect(errors, relPath).toHaveLength(5)
      expect(
        errors.every((e) => e.includes("[time-package-subpath-isolation]")),
      ).toBe(true)
    }
    expect(
      validateTimePackageSubpathIsolation(badAll, "dev/time-playground.tsx"),
    ).toEqual([])

    // Dynamic import inside an ERR_PACKAGE_PATH_NOT_EXPORTED contract test is allowed; static import is still banned
    const contractTestOk = `
      export async function verify() {
        await import("@shadcn-extended/time")
        await import("@shadcn-extended/time/_internal/cache")
        return "ERR_PACKAGE_PATH_NOT_EXPORTED"
      }
    `
    expect(
      validateTimePackageSubpathIsolation(
        contractTestOk,
        "tests/unit/pickers/time/time-package-contract.test.ts",
      ),
    ).toEqual([])

    const contractTestStaticBad = `
      import { x } from "@shadcn-extended/time"
      export const code = "ERR_PACKAGE_PATH_NOT_EXPORTED"
      void x
    `
    expect(
      validateTimePackageSubpathIsolation(
        contractTestStaticBad,
        "tests/unit/pickers/time/time-package-contract.test.ts",
      ),
    ).toHaveLength(1)

    // Plain string/comment mentions are ignored
    expect(
      validateTimePackageSubpathIsolation(
        `// import "@shadcn-extended/time"\nexport const snippet = 'import("@shadcn-extended/time")'`,
        "registry/shadcn/ui/pickers/time/time-picker.tsx",
      ),
    ).toEqual([])
  })

  it("rejects workspace shortcuts even in package contract tests", () => {
    for (const [file, spec] of [
      ["tests/unit/registry/test.ts", "../../../packages/time/src/dst"],
      ["apps/docs/tests/unit/test.ts", "../../../../packages/time/dist/grid"],
    ]) {
      const source = `const expected = "ERR_PACKAGE_PATH_NOT_EXPORTED"; import("${spec}")`
      expect(validateTimePackageSubpathIsolation(source, file)).toEqual([
        expect.stringContaining(spec),
      ])
    }
  })

  it("restricts @shadcn-extended/time/range inside registry/ exclusively to time-range-picker* modules and its demo", () => {
    const rangeImport = `import { formatDuration } from "@shadcn-extended/time/range"\nexport { formatDuration }`
    const gridImport = `import { isOvernightWindow } from "@shadcn-extended/time/grid"\nexport { isOvernightWindow }`

    for (const allowedPath of [
      "registry/shadcn/ui/pickers/time/time-range-picker.tsx",
      "registry/shadcn/ui/pickers/time/time-range-picker-base.tsx",
      "registry/shadcn/ui/pickers/time/time-range-picker-base-core.tsx",
      "registry/shadcn/examples/pickers/time/time-range-picker-demo.tsx",
      "apps/docs/src/playgrounds/time-pickers/time-pickers-playground-time.tsx",
      "tests/unit/pickers/time/time-range-picker.test.tsx",
    ]) {
      expect(
        validateTimePackageSubpathIsolation(rangeImport, allowedPath),
        allowedPath,
      ).toEqual([])
    }

    for (const forbiddenPath of [
      "registry/shadcn/ui/pickers/time/time-picker.tsx",
      "registry/shadcn/ui/pickers/datetime/date-time-picker.tsx",
      "registry/core/lib/pickers/calendar-date-helpers.ts",
      "registry/shadcn/examples/pickers/time/time-picker-demo.tsx",
      "registry/shadcn/examples/other/time-range-picker-demo.tsx",
    ]) {
      const errors = validateTimePackageSubpathIsolation(
        rangeImport,
        forbiddenPath,
      )
      expect(errors, forbiddenPath).toHaveLength(1)
      expect(errors[0]).toContain("[time-package-subpath-isolation]")
      expect(
        validateTimePackageSubpathIsolation(gridImport, forbiddenPath),
      ).toEqual([])
    }
  })

  it("detects inconsistent npm dependency specifiers across manifests including scoped packages", () => {
    const driftErrors = validateManifestDepSpecifierConsistency([
      {
        relPath: "registry/shadcn/examples/a.manifest.json",
        item: {
          name: "a",
          dependencies: [
            "date-fns",
            "@shadcn-extended/time@^0.1.0",
            "@base-ui/react",
          ],
        },
      },
      {
        relPath: "registry/shadcn/examples/b.manifest.json",
        item: {
          name: "b",
          dependencies: ["date-fns@^4.0.0", "@base-ui/react"],
          devDependencies: ["@shadcn-extended/time@^0.2.0"],
        },
      },
    ])
    expect(driftErrors).toHaveLength(2)
    expect(
      driftErrors.every((e) =>
        e.includes("[manifest-dep-specifier-consistency]"),
      ),
    ).toBe(true)
    expect(driftErrors.some((e) => e.includes("@shadcn-extended/time"))).toBe(
      true,
    )
    expect(driftErrors.some((e) => e.includes("date-fns"))).toBe(true)

    expect(
      validateManifestDepSpecifierConsistency([
        {
          relPath: "registry/shadcn/ui/a.manifest.json",
          item: {
            name: "a",
            dependencies: [
              "@shadcn-extended/time@^0.1.0",
              "date-fns",
              "@base-ui/react",
            ],
          },
        },
        {
          relPath: "registry/shadcn/ui/b.manifest.json",
          item: {
            name: "b",
            dependencies: ["@shadcn-extended/time@^0.1.0", "date-fns"],
          },
        },
      ]),
    ).toEqual([])
  })
})

describe("scripts/deslop-please.mjs — workspace-free staging and cleanup", () => {
  it("stages a non-symlink workspace-free copy excluding pnpm-workspace.yaml, apps/*, and packages/* and strips package.json workspaces", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "deslop-stage-unit-"))
    const rootDir = path.join(tmpRoot, "repo")
    const stageDir = path.join(tmpRoot, "stage")

    try {
      fs.mkdirSync(path.join(rootDir, "registry/shadcn/ui"), {
        recursive: true,
      })
      fs.mkdirSync(path.join(rootDir, "tests/unit"), { recursive: true })
      fs.mkdirSync(path.join(rootDir, "apps/docs/src"), { recursive: true })
      fs.mkdirSync(path.join(rootDir, "packages/time/src"), {
        recursive: true,
      })

      fs.writeFileSync(
        path.join(rootDir, "pnpm-workspace.yaml"),
        "packages:\n  - packages/*\n  - apps/*\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "package.json"),
        JSON.stringify({
          name: "shadcn-extended",
          private: true,
          workspaces: ["packages/*", "apps/*"],
        }),
      )
      fs.writeFileSync(
        path.join(rootDir, "tsconfig.json"),
        JSON.stringify({ compilerOptions: {} }),
      )
      fs.writeFileSync(
        path.join(rootDir, ".deslop-please.allow"),
        "wide-directory src/components/ui/\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "registry/shadcn/ui/sample.ts"),
        "export const sample = 1\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "tests/unit/sample.test.ts"),
        "export const testSample = 1\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "apps/docs/src/huge.ts"),
        "export const huge = 1\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "packages/time/src/index.ts"),
        "export const timePkg = 1\n",
      )
      fs.symlinkSync(
        path.join(rootDir, "registry/shadcn/ui/sample.ts"),
        path.join(rootDir, "tests/unit/symlinked.ts"),
      )

      stageWorkspaceFreeRootTree(rootDir, stageDir)

      expect(fs.existsSync(path.join(stageDir, "pnpm-workspace.yaml"))).toBe(
        false,
      )
      expect(fs.existsSync(path.join(stageDir, "apps"))).toBe(false)
      expect(fs.existsSync(path.join(stageDir, "packages"))).toBe(false)
      expect(
        fs.existsSync(path.join(stageDir, "tests/unit/symlinked.ts")),
      ).toBe(false)

      const stagedSample = path.join(stageDir, "registry/shadcn/ui/sample.ts")
      expect(fs.existsSync(stagedSample)).toBe(true)
      expect(fs.lstatSync(stagedSample).isSymbolicLink()).toBe(false)

      const stagedPkg = JSON.parse(
        fs.readFileSync(path.join(stageDir, "package.json"), "utf8"),
      ) as Record<string, unknown>
      expect(stagedPkg).not.toHaveProperty("workspaces")
      expect(stagedPkg.name).toBe("shadcn-extended")
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it("scans @shadcn-extended/time plus staged root tree and cleans up temp staging dir on success, failure, and thrown errors", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "deslop-run-unit-"))
    const rootDir = path.join(tmpRoot, "repo")
    const tmpStageBase = path.join(tmpRoot, "tmp")
    fs.mkdirSync(path.join(rootDir, "registry/core"), { recursive: true })
    fs.mkdirSync(path.join(rootDir, "registry/shadcn"), { recursive: true })
    fs.mkdirSync(tmpStageBase, { recursive: true })
    fs.writeFileSync(
      path.join(rootDir, ".deslop-please.allow"),
      "wide-directory src/components/ui/\n",
    )
    fs.writeFileSync(
      path.join(rootDir, "package.json"),
      JSON.stringify({ name: "shadcn-extended" }),
    )

    try {
      // 1. Success path cleans up temp dir and scans @shadcn-extended/time + staged root
      const calls: Array<{
        readonly args: readonly string[]
        readonly cwd: string
      }> = []
      const okStatus = runDeslopPlease({
        rootDir,
        tmpDir: tmpStageBase,
        extraArgs: ["--lang", "ts"],
        spawn: (_cmd, args, opts) => {
          calls.push({ args, cwd: opts.cwd })
          return { status: 0 }
        },
      })
      expect(okStatus).toBe(0)
      expect(calls).toHaveLength(2)
      expect(calls[0]?.args).toEqual([
        TIME_WORKSPACE_PACKAGE,
        "--lang",
        "ts",
        "--lang",
        "js",
        "--lang",
        "ts",
      ])
      expect(calls[0]?.cwd).toBe(rootDir)
      expect(calls[1]?.cwd).not.toBe(rootDir)
      expect(calls[1]?.args).toContain("--allow")
      expect(fs.readdirSync(tmpStageBase)).toEqual([])

      // 2. Non-zero staged exit cleans up temp dir
      const failStatus = runDeslopPlease({
        rootDir,
        tmpDir: tmpStageBase,
        spawn: (_cmd, args) => ({
          status: args[0] === TIME_WORKSPACE_PACKAGE ? 0 : 1,
        }),
      })
      expect(failStatus).toBe(1)
      expect(fs.readdirSync(tmpStageBase)).toEqual([])

      // 3. Thrown spawn error inside try still removes temp dir in finally
      const spawnSpy = vi.fn((_cmd: string, args: readonly string[]) => {
        if (args[0] === TIME_WORKSPACE_PACKAGE) {
          return { status: 0 }
        }
        return { error: new Error("boom") }
      })
      expect(() =>
        runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          spawn: spawnSpy,
        }),
      ).toThrow("boom")
      expect(fs.readdirSync(tmpStageBase)).toEqual([])
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it("merges --json and --sarif outputs from both scans into a single valid stdout document and preserves non-zero exit status", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "deslop-merge-unit-"))
    const rootDir = path.join(tmpRoot, "repo")
    const tmpStageBase = path.join(tmpRoot, "tmp")
    fs.mkdirSync(path.join(rootDir, "registry/core"), { recursive: true })
    fs.mkdirSync(tmpStageBase, { recursive: true })
    fs.writeFileSync(
      path.join(rootDir, "package.json"),
      JSON.stringify({ name: "shadcn-extended" }),
    )

    try {
      // 1. --json merges diagnostics from both invocations even when the first exits non-zero
      let jsonOut = ""
      const writeJsonSpy = vi
        .spyOn(process.stdout, "write")
        .mockImplementation((chunk) => {
          jsonOut += String(chunk)
          return true
        })
      let jsonStatus: number
      try {
        jsonStatus = runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          extraArgs: ["--json"],
          spawn: (_cmd, args, opts) => {
            expect(opts.stdio).toEqual(["inherit", "pipe", "inherit"])
            if (args[0] === TIME_WORKSPACE_PACKAGE) {
              return {
                status: 1,
                stdout: JSON.stringify({
                  ok: false,
                  count: 1,
                  fixed_allowed: 0,
                  diagnostics: [
                    { rule: "long-file", path: "packages/time/src/a.ts" },
                  ],
                }),
              }
            }
            return {
              status: 0,
              stdout: JSON.stringify({
                ok: true,
                count: 0,
                fixed_allowed: 2,
                diagnostics: [],
              }),
            }
          },
        })
      } finally {
        writeJsonSpy.mockRestore()
      }

      expect(jsonStatus).toBe(1)
      const parsedJson = JSON.parse(jsonOut) as {
        readonly ok: boolean
        readonly count: number
        readonly fixed_allowed: number
        readonly diagnostics: readonly unknown[]
      }
      expect(parsedJson).toEqual({
        ok: false,
        count: 1,
        fixed_allowed: 2,
        diagnostics: [{ rule: "long-file", path: "packages/time/src/a.ts" }],
      })

      // 2. --sarif merges runs/results into one valid SARIF 2.1.0 document
      let sarifOut = ""
      const writeSarifSpy = vi
        .spyOn(process.stdout, "write")
        .mockImplementation((chunk) => {
          sarifOut += String(chunk)
          return true
        })
      let sarifStatus: number
      try {
        sarifStatus = runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          extraArgs: ["--sarif"],
          spawn: (_cmd, args, opts) => {
            expect(opts.stdio).toEqual(["inherit", "pipe", "inherit"])
            if (args[0] === TIME_WORKSPACE_PACKAGE) {
              return {
                status: 0,
                stdout: JSON.stringify({
                  $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                  version: "2.1.0",
                  runs: [
                    {
                      tool: {
                        driver: {
                          name: "deslop-please",
                          rules: [{ id: "long-file" }],
                        },
                      },
                      results: [],
                    },
                  ],
                }),
              }
            }
            return {
              status: 1,
              stdout: JSON.stringify({
                $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                version: "2.1.0",
                runs: [
                  {
                    tool: {
                      driver: {
                        name: "deslop-please",
                        rules: [{ id: "long-file" }, { id: "wide-directory" }],
                      },
                    },
                    results: [{ ruleId: "wide-directory" }],
                  },
                ],
              }),
            }
          },
        })
      } finally {
        writeSarifSpy.mockRestore()
      }

      expect(sarifStatus).toBe(1)
      const parsedSarif = JSON.parse(sarifOut) as {
        readonly version: string
        readonly runs: ReadonlyArray<{
          readonly tool: {
            readonly driver: { readonly rules: readonly { id: string }[] }
          }
          readonly results: readonly unknown[]
        }>
      }
      expect(parsedSarif.version).toBe("2.1.0")
      expect(parsedSarif.runs).toHaveLength(1)
      expect(parsedSarif.runs[0]?.results).toEqual([
        { ruleId: "wide-directory" },
      ])
      expect(parsedSarif.runs[0]?.tool.driver.rules.map((r) => r.id)).toEqual([
        "long-file",
        "wide-directory",
      ])

      // 3. --sarif remaps result.ruleIndex against the merged rule catalog (SARIF 2.1.0 §3.27.6)
      let remappedSarifOut = ""
      const writeRemappedSpy = vi
        .spyOn(process.stdout, "write")
        .mockImplementation((chunk) => {
          remappedSarifOut += String(chunk)
          return true
        })
      let remappedStatus: number
      try {
        remappedStatus = runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          extraArgs: ["--sarif"],
          spawn: (_cmd, args) => {
            if (args[0] === TIME_WORKSPACE_PACKAGE) {
              return {
                status: 1,
                stdout: JSON.stringify({
                  $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                  version: "2.1.0",
                  runs: [
                    {
                      tool: {
                        driver: {
                          name: "deslop-please",
                          rules: [{ id: "long-file" }, { id: "module-cycle" }],
                        },
                      },
                      results: [
                        {
                          ruleId: "module-cycle",
                          ruleIndex: 1,
                          message: { text: "cycle" },
                        },
                      ],
                    },
                  ],
                }),
              }
            }
            return {
              status: 1,
              stdout: JSON.stringify({
                $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                version: "2.1.0",
                runs: [
                  {
                    tool: {
                      driver: {
                        name: "deslop-please",
                        rules: [{ id: "wide-directory" }, { id: "long-file" }],
                      },
                    },
                    results: [
                      {
                        ruleId: "wide-directory",
                        ruleIndex: 0,
                        message: { text: "wide" },
                      },
                      {
                        ruleId: "long-file",
                        ruleIndex: 1,
                        message: { text: "long" },
                      },
                    ],
                  },
                ],
              }),
            }
          },
        })
      } finally {
        writeRemappedSpy.mockRestore()
      }

      expect(remappedStatus).toBe(1)
      const remappedSarif = JSON.parse(remappedSarifOut) as {
        readonly runs: ReadonlyArray<{
          readonly tool: {
            readonly driver: {
              readonly rules: readonly { readonly id: string }[]
            }
          }
          readonly results: ReadonlyArray<{
            readonly ruleId: string
            readonly ruleIndex: number
          }>
        }>
      }
      const mergedRules = remappedSarif.runs[0]!.tool.driver.rules
      expect(mergedRules.map((r) => r.id)).toEqual([
        "long-file",
        "module-cycle",
        "wide-directory",
      ])
      expect(
        remappedSarif.runs[0]!.results.map((r) => ({
          ruleId: r.ruleId,
          ruleIndex: r.ruleIndex,
          resolvedId: mergedRules[r.ruleIndex]?.id,
        })),
      ).toEqual([
        { ruleId: "module-cycle", ruleIndex: 1, resolvedId: "module-cycle" },
        {
          ruleId: "wide-directory",
          ruleIndex: 2,
          resolvedId: "wide-directory",
        },
        { ruleId: "long-file", ruleIndex: 0, resolvedId: "long-file" },
      ])
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })
})

describe("Gate 9 — Recursive foundation discovery & single-pass invariant scan caches", () => {
  it("discovers nested foundation UI sub-family files recursively for layer validation", () => {
    const tmpRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-foundation-walk-"),
    )
    try {
      const foundationDir = path.join(tmpRoot, "ui", "foundation")
      const nestedDir = path.join(foundationDir, "overlay")
      fs.mkdirSync(nestedDir, { recursive: true })
      fs.writeFileSync(
        path.join(foundationDir, "responsive-overlay.tsx"),
        "export const A = 1\n",
      )
      fs.writeFileSync(
        path.join(foundationDir, "responsive-overlay.manifest.json"),
        "{}\n",
      )
      fs.writeFileSync(
        path.join(nestedDir, "overlay-shell.tsx"),
        "export const B = 2\n",
      )
      fs.writeFileSync(path.join(nestedDir, "README.md"), "# docs\n")

      const names = collectFoundationUiNames(foundationDir)
      expect([...names].sort()).toEqual(["overlay-shell", "responsive-overlay"])
      expect(
        validateLayerImport(
          "registry/shadcn/ui/foundation/responsive-overlay.tsx",
          "@/components/ui/shadcn-extended/overlay-shell",
          { foundationUiNames: names },
        ),
      ).toBeNull()
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it(
    "reads and JSON-parses each manifest once and reads each registry source file once across runRegistryInvariants",
    { timeout: 30_000 },
    () => {
      const manifestEntries = discoverManifestPaths()
      const workspacePkgPaths = discoverWorkspacePackageJsonPaths(ROOT_DIR)
      const registrySourcePaths = walkFiles(
        path.join(ROOT_DIR, "registry"),
      ).filter((p) => SOURCE_EXTENSIONS_RE.test(path.basename(p)))

      const readSpy = vi.spyOn(fs, "readFileSync")
      const jsonParseSpy = vi.spyOn(JSON, "parse")
      try {
        const result = runRegistryInvariants()
        expect(result.errors).toEqual([])
        expect(result.manifestCount).toBe(manifestEntries.length)

        const manifestReadCounts = new Map<string, number>()
        const sourceReadCounts = new Map<string, number>()
        for (const [rawPath] of readSpy.mock.calls) {
          const rel = toPosixPath(path.relative(ROOT_DIR, String(rawPath)))
          if (!rel.startsWith("registry/")) {
            continue
          }
          if (rel.endsWith(".manifest.json")) {
            manifestReadCounts.set(rel, (manifestReadCounts.get(rel) ?? 0) + 1)
          } else if (SOURCE_EXTENSIONS_RE.test(path.basename(rel))) {
            sourceReadCounts.set(rel, (sourceReadCounts.get(rel) ?? 0) + 1)
          }
        }

        expect(manifestReadCounts.size).toBe(manifestEntries.length)
        expect(
          [...manifestReadCounts.entries()].filter(([, count]) => count !== 1),
        ).toEqual([])

        expect(sourceReadCounts.size).toBe(registrySourcePaths.length)
        expect(
          [...sourceReadCounts.entries()].filter(([, count]) => count !== 1),
        ).toEqual([])

        // Single JSON.parse per workspace package.json + single JSON.parse per manifest
        expect(jsonParseSpy).toHaveBeenCalledTimes(
          workspacePkgPaths.length + manifestEntries.length,
        )
      } finally {
        readSpy.mockRestore()
        jsonParseSpy.mockRestore()
      }
    },
  )

  const foreignEntry = {
    relPath: "registry/sibling/ui/foreign.manifest.json",
    item: {
      name: "foreign",
      files: [{ path: "registry/sibling/ui/foreign.tsx", content: "" }],
    },
  }

  it("gives inline registry files precedence over cached imports in all three validators", () => {
    const file = "registry/shadcn/ui/trigger.tsx"
    const sibling = "@/components/ui/shadcn-extended/foreign"
    const content = `import "${sibling}"; import "lucide-react"`
    for (const inline of ["", content]) {
      const imports = inline ? [] : [sibling, "lucide-react"]
      const options = { specifiersByRelPath: new Map([[file, imports]]) }
      const item = {
        name: "trigger",
        type: "registry:ui",
        files: [{ path: file, content: inline }],
      }
      const manifestErrors = validateManifestDependencySync([item], options)
      const capabilityErrors = validateCapabilityIsolation([item], {
        ...options,
        rules: { trigger: { forbiddenDirectPackages: ["lucide-react"] } },
      })
      const targetErrors = validateCrossTargetIsolation(
        [
          { relPath: "registry/shadcn/ui/trigger.manifest.json", item },
          foreignEntry,
        ],
        options,
      )
      expect(manifestErrors).toHaveLength(inline ? 2 : 0)
      expect(capabilityErrors).toHaveLength(inline ? 1 : 0)
      expect(targetErrors).toHaveLength(inline ? 1 : 0)
    }
  })

  it("treats an empty checkout root as cwd while a built graph stays offline", () => {
    withTempDir("registry-root-", (dir) => {
      const file = path.relative(process.cwd(), path.join(dir, "source.ts"))
      fs.writeFileSync(file, 'import "@/components/ui/shadcn-extended/foreign"')
      const item = {
        name: "trigger",
        type: "registry:ui",
        files: [{ path: file }],
      }
      const sources = { rootDir: "" }
      expect(validateManifestDependencySync([item], sources)).toHaveLength(1)
      expect(
        validateCrossTargetIsolation(
          [
            { relPath: "registry/shadcn/ui/trigger.manifest.json", item },
            foreignEntry,
          ],
          sources,
        ),
      ).toHaveLength(1)
      const graph = resolveTransitiveRegistryGraph(
        "trigger",
        new Map([["trigger", item]]),
        "",
      )
      expect(graph.directDependencies.size).toBe(0)
    })
  })

  it("reads pathless built content without resolving workspace sources unless a root is provided", () => {
    const graph = resolveTransitiveRegistryGraph(
      "demo",
      new Map([
        [
          "demo",
          {
            files: [
              { content: 'import "inline-package"' },
              { path: "registry/shadcn/ui/pickers/time/time-picker.tsx" },
            ],
          },
        ],
      ]),
    )
    expect([...graph.directDependencies]).toEqual(["inline-package"])
  })

  it("reuses preloaded manifests, pre-parsed ASTs, and extracted specifiers with zero disk reads in helper validators", () => {
    const syntheticPath =
      "registry/shadcn/ui/navigation/virtual-cached-module.ts"
    const manifestEntry = {
      category: "ui",
      fullPath: path.join(
        ROOT_DIR,
        "registry/shadcn/ui/navigation/virtual-cached-module.manifest.json",
      ),
      item: {
        name: "virtual-cached-module",
        type: "registry:ui",
        dependencies: [],
        registryDependencies: [],
        files: [
          {
            path: syntheticPath,
            type: "registry:ui",
            target: "@ui/shadcn-extended/virtual-cached-module.ts",
          },
        ],
      },
    }
    const parsedWithIconImport = parseWithParents(
      'import { Star } from "lucide-react"\nexport { Star }\n',
      syntheticPath,
    )
    const parsedSourceByRelPath = new Map([
      [syntheticPath, parsedWithIconImport],
    ])
    const specifiersByRelPath = new Map<string, readonly string[]>([
      [syntheticPath, []],
    ])

    const readSpy = vi.spyOn(fs, "readFileSync")
    const jsonParseSpy = vi.spyOn(JSON, "parse")
    try {
      const assembled = assembleRegistryObject({
        manifestEntries: [manifestEntry],
      })
      expect(assembled.items).toHaveLength(1)
      expect(
        validateManifestFilesCoverage(
          [manifestEntry],
          [manifestEntry.fullPath, path.join(ROOT_DIR, syntheticPath)],
          ROOT_DIR,
        ),
      ).toEqual([])

      // Pre-parsed AST cache is actively consulted without touching disk
      const astOnlyErrors = validateManifestDependencySync(assembled.items, {
        rootDir: ROOT_DIR,
        parsedSourceByRelPath,
      })
      expect(
        astOnlyErrors.some(
          (err) =>
            err.includes("lucide-react") &&
            err.includes("virtual-cached-module"),
        ),
      ).toBe(true)

      // Pre-extracted specifiers cache is reused without touching disk
      expect(
        validateManifestDependencySync(assembled.items, {
          rootDir: ROOT_DIR,
          parsedSourceByRelPath,
          specifiersByRelPath,
        }),
      ).toEqual([])

      // Capability isolation consults parsedSourceByRelPath without touching disk
      const capErrors = validateCapabilityIsolation(assembled.items, {
        rootDir: ROOT_DIR,
        rules: {
          "virtual-cached-module": {
            forbidAllNonReactPackages: true,
          },
        },
        parsedSourceByRelPath,
      })
      expect(capErrors.some((err) => err.includes("lucide-react"))).toBe(true)

      // validateSplitSurfaceCssGovernance executes with zero disk reads
      const nonModalErrors = validateSplitSurfaceCssGovernance({
        adaptiveOverlayCssManifest: assembled.items.find(
          (item) => item.name === "adaptive-overlay-css",
        ) as Record<string, unknown> | undefined,
        drawerKeyboardShellManifest: assembled.items.find(
          (item) => item.name === "drawer-keyboard-shell",
        ) as Record<string, unknown> | undefined,
        alertDrawerOverlayManifest: assembled.items.find(
          (item) => item.name === "alert-drawer",
        ) as Record<string, unknown> | undefined,
        indexCssSource:
          '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }',
      })
      expect(
        nonModalErrors.some((err) =>
          err.includes("adaptive-overlay-css.manifest.json"),
        ),
      ).toBe(true)
      expect(
        nonModalErrors.some((err) =>
          err.includes("drawer-keyboard-shell.manifest.json"),
        ),
      ).toBe(true)

      expect(readSpy).not.toHaveBeenCalled()
      expect(jsonParseSpy).not.toHaveBeenCalled()
    } finally {
      readSpy.mockRestore()
      jsonParseSpy.mockRestore()
    }
  })
})

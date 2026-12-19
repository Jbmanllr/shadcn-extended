import fs from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import {
  createMinimalCheckout,
  loadOverlayManifests,
  syncTempCheckoutRegistry,
  withTempDir,
  writeFixtureFile,
} from "../../../setup/registry-test-helpers"
import {
  assembleRegistryObject,
  discoverManifestPaths,
} from "../../../../scripts/build-registry.mjs"
import {
  runRegistryInvariants,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
} from "../../../../scripts/check-registry-invariants.mjs"
import {
  runDeslopPlease,
  stageWorkspaceFreeRootTree,
} from "../../../../scripts/deslop-please.mjs"
import { validateCapabilityIsolation } from "../../../../scripts/lib/capability-isolation.mjs"
import { flattenManifestCss } from "../../../../scripts/lib/css-syntax.mjs"
import { validateCrossTargetIsolation } from "../../../../scripts/lib/invariants/core-purity-invariants.mjs"
import { validateManifestDepSpecifierConsistency } from "../../../../scripts/lib/invariants/governance-invariants.mjs"
import {
  validateManifestCssMirrorSync,
  validateSplitSurfaceCssGovernance,
} from "../../../../scripts/lib/invariants/manifest-css-governance.mjs"
import {
  inspectPlaygroundSourceFile,
  inspectRegistrySourceFile,
} from "../../../../scripts/lib/invariants/source-inspection.mjs"
import {
  parseWithParents,
  resolveTransitiveRegistryGraph,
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

    const navbarRules = flattenManifestCss(item.css)
    const minimizedRule = navbarRules.find(
      (rule) =>
        rule.atRules.length === 0 &&
        rule.normalizedSelector.includes(
          ':nth-child(1 of [data-slot="navbar-item"][data-minimize-behavior="auto"])',
        ),
    )
    expect(minimizedRule?.declarations.get("display")).toBe("none")

    const fallbackRule = navbarRules.find(
      (rule) =>
        rule.atRules.includes(
          "@supports not (interpolate-size: allow-keywords)",
        ) &&
        rule.normalizedSelector.includes(
          ':nth-child(1 of [data-slot="navbar-item"][data-minimize-behavior="auto"])',
        ),
    )
    expect(fallbackRule?.declarations.get("max-width")).toBe("0px")
    expect(fallbackRule?.declarations.get("visibility")).toBe("hidden")
    expect(fallbackRule?.declarations.get("pointer-events")).toBe("none")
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

    // Duplicate rule copy in target stylesheet
    const duplicateRule = `
      [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter; }
      [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter; }
      @media (any-pointer: coarse) {
        :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {
          content: "";
          min-width: 2.75rem;
        }
      }
    `
    const duplicateErrors = validateManifestCssMirrorSync(
      entries,
      duplicateRule,
    )
    expect(duplicateErrors).toHaveLength(1)
    expect(duplicateErrors[0]).toMatch(/duplicate/i)
    expect(duplicateErrors[0]).toContain("drawer-popup")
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

describe("Gate 5 — [temporal-imports] & [manifest-dep-specifier-consistency]", () => {
  it("restricts the Adobe UI exception to temporal pickers and rejects retired imports", () => {
    const source = 'import { TimeField } from "react-aria-components/TimeField"'
    expect(
      inspectRegistrySourceFile(
        source,
        "registry/shadcn/ui/pickers/time/time-field.tsx",
      ).errors,
    ).toEqual([])
    expect(
      inspectRegistrySourceFile(
        source,
        "registry/shadcn/ui/controls/checkbox.tsx",
      ).errors,
    ).toHaveLength(1)
    expect(
      inspectRegistrySourceFile(
        source,
        "registry/core/lib/runtime/test.ts",
      ).errors.filter((e) => e.includes("[temporal-imports]")),
    ).toHaveLength(1)
    const intlDateSource =
      'import { CalendarDate } from "@internationalized/date"'
    expect(
      inspectRegistrySourceFile(
        intlDateSource,
        "registry/shadcn/ui/pickers/datetime/date-picker.tsx",
      ).errors,
    ).toEqual([])
    expect(
      inspectRegistrySourceFile(
        intlDateSource,
        "registry/shadcn/ui/pickers/command-panel.tsx",
      ).errors.filter((e) => e.includes("[temporal-imports]")),
    ).toHaveLength(1)
    expect(
      inspectRegistrySourceFile(
        intlDateSource,
        "registry/core/lib/runtime/test.ts",
      ).errors.filter((e) => e.includes("[temporal-imports]")),
    ).toHaveLength(1)
    for (const specifier of [
      "@shadcn-extended/time",
      "@shadcn-extended/time/grid",
      "../../../packages/time/src/dst",
    ]) {
      expect(
        inspectPlaygroundSourceFile(
          `export * from "${specifier}"`,
          "tests/unit/registry/test.ts",
        ).errors,
      ).toHaveLength(1)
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
            "@internationalized/date@^0.1.0",
            "@base-ui/react",
          ],
        },
      },
      {
        relPath: "registry/shadcn/examples/b.manifest.json",
        item: {
          name: "b",
          dependencies: ["date-fns@^4.0.0", "@base-ui/react"],
          devDependencies: ["@internationalized/date@^0.2.0"],
        },
      },
    ])
    expect(driftErrors).toHaveLength(2)
    expect(
      driftErrors.every((e) =>
        e.includes("[manifest-dep-specifier-consistency]"),
      ),
    ).toBe(true)
    expect(driftErrors.some((e) => e.includes("@internationalized/date"))).toBe(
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
              "@internationalized/date@^0.1.0",
              "date-fns",
              "@base-ui/react",
            ],
          },
        },
        {
          relPath: "registry/shadcn/ui/b.manifest.json",
          item: {
            name: "b",
            dependencies: ["@internationalized/date@^0.1.0", "date-fns"],
          },
        },
      ]),
    ).toEqual([])
  })
})

describe("scripts/deslop-please.mjs — workspace-free staging and cleanup", () => {
  it("stages a non-symlink workspace-free copy excluding pnpm-workspace.yaml, apps/*, and packages/* and strips package.json workspaces", () => {
    withTempDir("deslop-stage-unit-", (tmpRoot) => {
      const rootDir = path.join(tmpRoot, "repo")
      const stageDir = path.join(tmpRoot, "stage")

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
    })
  })

  it("scans the staged root tree and cleans up temp staging dir on success, failure, and thrown errors", () => {
    withTempDir("deslop-run-unit-", (tmpRoot) => {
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

      // 1. Success path cleans up temp dir and scans the staged root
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
      expect(calls).toHaveLength(1)
      expect(calls[0]?.cwd).not.toBe(rootDir)
      expect(calls[0]?.args).toContain("--allow")
      expect(fs.readdirSync(tmpStageBase)).toEqual([])

      // 2. Non-zero staged exit cleans up temp dir
      const failStatus = runDeslopPlease({
        rootDir,
        tmpDir: tmpStageBase,
        spawn: () => ({
          status: 1,
        }),
      })
      expect(failStatus).toBe(1)
      expect(fs.readdirSync(tmpStageBase)).toEqual([])

      // 3. Thrown spawn error inside try still removes temp dir in finally
      const spawnSpy = vi.fn(() => {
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
    })
  })

  it.each(["--json", "--sarif"])(
    "passes through a single %s report and the exit status",
    (mode) => {
      const write = vi.spyOn(process.stdout, "write").mockReturnValue(true)
      try {
        expect(
          runDeslopPlease({
            extraArgs: [mode],
            spawn: () => ({ status: 1, stdout: '{"runs":[]}' }),
          }),
        ).toBe(1)
        expect(JSON.parse(String(write.mock.calls[0]?.[0]))).toEqual({
          runs: [],
        })
      } finally {
        write.mockRestore()
      }
    },
  )
})

describe("Gate 9 — Recursive UI sub-family discovery & single-pass invariant scan caches", () => {
  it("discovers nested UI sub-family files recursively for layer validation and enforces registry UI import boundaries", () => {
    withTempDir("shadcn-ui-subfamily-walk-", (tmpRoot) => {
      createMinimalCheckout(tmpRoot)
      writeFixtureFile(
        tmpRoot,
        "registry/shadcn/ui/overlays/custom-overlay.tsx",
        'import { B } from "@/components/ui/shadcn-extended/overlay-shell"\nexport const A = B\n',
      )
      writeFixtureFile(
        tmpRoot,
        "registry/shadcn/ui/overlays/sub/overlay-shell.tsx",
        "export const B = 2\n",
      )
      writeFixtureFile(
        tmpRoot,
        "registry/shadcn/ui/overlays/sub/README.md",
        "# docs\n",
      )
      writeFixtureFile(
        tmpRoot,
        "registry/shadcn/ui/overlays/custom-overlay.manifest.json",
        `${JSON.stringify(
          {
            name: "custom-overlay",
            type: "registry:ui",
            title: "Custom Overlay",
            description: "Nested UI overlay helper.",
            files: [
              {
                path: "registry/shadcn/ui/overlays/custom-overlay.tsx",
                type: "registry:ui",
                target: "@ui/shadcn-extended/custom-overlay.tsx",
              },
              {
                path: "registry/shadcn/ui/overlays/sub/overlay-shell.tsx",
                type: "registry:ui",
                target: "@ui/shadcn-extended/overlay-shell.tsx",
              },
            ],
            categories: ["overlays"],
            docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
            meta: { base: "base", tier: 1 },
          },
          null,
          2,
        )}\n`,
      )
      syncTempCheckoutRegistry(tmpRoot)

      const okResult = runRegistryInvariants({
        rootDir: tmpRoot,
        strictRuleKeys: false,
      })
      expect(okResult.errors).toEqual([])
      expect(okResult.manifestCount).toBe(4)

      // Importing a higher-layer example from registry UI must fail layer validation
      writeFixtureFile(
        tmpRoot,
        "registry/shadcn/ui/overlays/sub/overlay-shell.tsx",
        'import { Demo } from "@/components/alert-drawer-demo"\nexport { Demo }\n',
      )
      const badResult = runRegistryInvariants({
        rootDir: tmpRoot,
        strictRuleKeys: false,
      })
      expect(
        badResult.errors.some(
          (e) =>
            e.includes("Layer violation: registry UI") &&
            e.includes("alert-drawer-demo"),
        ),
      ).toBe(true)
    })
  })

  it(
    "reads and JSON-parses each manifest once and reads each registry source file once across runRegistryInvariants",
    { timeout: 30_000 },
    () => {
      const manifestEntries = discoverManifestPaths()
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
        const pkgReadCounts = new Map<string, number>()
        for (const [rawPath] of readSpy.mock.calls) {
          const rel = toPosixPath(path.relative(ROOT_DIR, String(rawPath)))
          if (path.basename(rel) === "package.json") {
            pkgReadCounts.set(rel, (pkgReadCounts.get(rel) ?? 0) + 1)
            continue
          }
          if (!rel.startsWith("registry/")) {
            continue
          }
          if (rel.endsWith(".manifest.json")) {
            manifestReadCounts.set(rel, (manifestReadCounts.get(rel) ?? 0) + 1)
          } else if (SOURCE_EXTENSIONS_RE.test(path.basename(rel))) {
            sourceReadCounts.set(rel, (sourceReadCounts.get(rel) ?? 0) + 1)
          }
        }

        expect(pkgReadCounts.size).toBeGreaterThanOrEqual(2)
        expect(
          [...pkgReadCounts.entries()].filter(([, count]) => count !== 1),
        ).toEqual([])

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
          pkgReadCounts.size + manifestEntries.length,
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

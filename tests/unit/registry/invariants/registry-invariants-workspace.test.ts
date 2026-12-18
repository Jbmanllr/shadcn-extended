import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { validateRegistryJsonFreshness } from "../../../../scripts/build-registry.mjs"
import {
  runRegistryInvariants,
  validateLayerImport,
  validateManifestDependencySync,
  validateWorkspaceConsumers,
} from "../../../../scripts/check-registry-invariants.mjs"
import {
  analyzeInstallationGraph,
  analyzeWorkspaceGraph,
} from "../../../../scripts/dependency-graph.mjs"
import {
  REGISTRY_DIR,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  toPosixPath,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"
import {
  ALIAS_ROOTS,
  ROLLDOWN_CODE_SPLITTING_GROUPS,
  registryAliasPlugin,
} from "../../../../scripts/lib/vite-aliases.mjs"
import {
  createMinimalCheckout,
  syncTempCheckoutRegistry,
  withTempDir,
  writeFixtureFile,
} from "../../../setup/registry-test-helpers"

import { initTempGitRepo } from "../tooling/tooling-test-helpers"

describe("workspace manifests, lockfile, and vite alias seam invariants", () => {
  it("keeps the workspace import graph acyclic across package boundaries and re-exports", () => {
    const {
      report: { imports },
      errors,
    } = analyzeWorkspaceGraph({ rootDir: ROOT_DIR })
    expect(errors).toEqual([])
    expect(imports["registry/core/providers/adaptive.tsx"]).toContain(
      "registry/core/hooks/use-responsive-surface.ts",
    )
    expect(
      imports["registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts"],
    ).toContain("@internationalized/date")
    // Build-time commands and shared package-manager helpers must not pull in
    // React subscriptions, even indirectly through another helper.
    const pureModules = [
      "apps/docs/src/lib/cli-command.ts",
      "apps/docs/src/shared/package-manager.ts",
    ]
    const reachable = new Set(pureModules)
    for (const name of reachable) {
      const dependencies = imports[name] ?? []
      for (const dependency of dependencies) reachable.add(dependency)
    }
    for (const name of pureModules) {
      expect(imports[name]).not.toContain("apps/docs/src/.generated/catalog.ts")
    }
    expect(reachable).not.toContain("react")
    expect(reachable).not.toContain("apps/docs/src/lib/preferences.ts")
  }, 15_000)

  it("reports cycles through configured aliases, re-exports, lazy recipes and generated demos", () => {
    withTempDir("workspace-cycle-", (root) => {
      initTempGitRepo(root)
      const docs = path.join(root, "apps/docs")
      const src = path.join(docs, "src")
      fs.mkdirSync(path.join(src, ".generated"), { recursive: true })
      fs.mkdirSync(path.join(src, "recipes"))
      fs.writeFileSync(path.join(root, ".gitignore"), ".generated/")
      fs.writeFileSync(path.join(root, "tsconfig.json"), "{}")
      fs.writeFileSync(
        path.join(docs, "tsconfig.json"),
        JSON.stringify({ compilerOptions: { paths: { "~/*": ["./src/*"] } } }),
      )
      fs.writeFileSync(path.join(src, "model.ts"), 'export * from "~/preview"')
      fs.writeFileSync(
        path.join(src, "preview.ts"),
        'export const entries = import.meta.glob("./recipes/*.ts")',
      )
      fs.writeFileSync(
        path.join(src, "recipes/recipe.ts"),
        'import "../.generated/demos"',
      )
      fs.writeFileSync(
        path.join(src, ".generated/demos.ts"),
        'export const demo = () => import("../model")',
      )

      fs.writeFileSync(
        path.join(src, "eager.ts"),
        'export const entries = import.meta.glob("./eager-*.ts", { eager: true, import: "default" })',
      )
      fs.writeFileSync(path.join(src, "eager-entry.ts"), 'import "./eager"')
      fs.writeFileSync(
        path.join(src, "viewer.ts"),
        'export const sources = import.meta.glob("./eager-*.ts", { query: "?raw", import: "default" })',
      )

      fs.writeFileSync(
        path.join(src, "recipes/index.ts"),
        'export const entries = import.meta.glob(["./eager*.ts", "!./eager.ts"], { base: "../", import: "default" })',
      )

      fs.writeFileSync(
        path.join(src, "custom.ts"),
        'export const entries = import.meta.glob("/src/{custom,eager}.ts", { query: "?raw-source" })',
      )

      const globCases = {
        asserted:
          'import.meta.glob("./eager-*.ts" as const, { eager: true } satisfies object)',
        array:
          'import.meta.glob(["./eager*.ts" as const, "!./eager.ts"] as const)',
        raw: 'import.meta.glob("./eager-*.ts", { query: "?raw" } as const)',
        url: 'import.meta.glob("./eager-*.ts", { ["query" as const]: { url: "" } })',
        keys: 'Object.keys(import.meta.glob("./eager-*.ts", { eager: true }))',
        qualifiedKeys:
          'globalThis.Object.keys(import.meta.glob("./eager-*.ts", { eager: true }))',
        keysWithFallback:
          'Object.keys(import.meta.glob("./eager-*.ts", { eager: true }) ?? {})',
        assertedKeys:
          'Object.keys((import.meta.glob("./eager-*.ts") as object) ?? {})',
        groupedKeys:
          'Object.keys((import.meta.glob("./eager-*.ts") ?? history.state) || {})',
        fallbackGlob:
          'Object.keys(history.state ?? import.meta.glob("./eager-*.ts", { eager: true }))',
        optionalKeys:
          'globalThis.Object?.keys(import.meta.glob("./eager-*.ts"))',
        values:
          'Object.values(import.meta.glob("./eager-*.ts", { eager: true }))',
        sensitive: 'import.meta.glob("./EAGER-*.ts")',
        insensitive:
          'import.meta.glob("./EAGER-*.ts", { caseSensitive: false })',
        visible: 'import.meta.glob("./**/demos.ts")',
        exhaustive: 'import.meta.glob("./**/demos.ts", { exhaustive: true })',
      }
      for (const [name, expression] of Object.entries(globCases)) {
        fs.writeFileSync(
          path.join(src, name + ".ts"),
          "export const entries = " + expression,
        )
      }

      const {
        report: { imports },
        errors,
      } = analyzeWorkspaceGraph({ rootDir: root })
      expect(errors.length).toBeGreaterThan(0)
      expect(imports["apps/docs/src/eager.ts"]).toEqual([
        "apps/docs/src/eager-entry.ts",
      ])
      expect(imports["apps/docs/src/viewer.ts"]).toEqual([])
      expect(imports["apps/docs/src/custom.ts"]).toEqual([
        "apps/docs/src/eager.ts",
      ])
      expect(imports["apps/docs/src/recipes/index.ts"]).toEqual([
        "apps/docs/src/eager-entry.ts",
      ])
      expect(imports).toMatchObject({
        "apps/docs/src/asserted.ts": ["apps/docs/src/eager-entry.ts"],
        "apps/docs/src/array.ts": ["apps/docs/src/eager-entry.ts"],
        "apps/docs/src/raw.ts": [],
        "apps/docs/src/url.ts": [],
        "apps/docs/src/keys.ts": [],
        "apps/docs/src/qualifiedKeys.ts": [],
        "apps/docs/src/keysWithFallback.ts": [],
        "apps/docs/src/assertedKeys.ts": [],
        "apps/docs/src/groupedKeys.ts": ["apps/docs/src/eager-entry.ts"],
        "apps/docs/src/fallbackGlob.ts": ["apps/docs/src/eager-entry.ts"],
        "apps/docs/src/optionalKeys.ts": ["apps/docs/src/eager-entry.ts"],
        "apps/docs/src/values.ts": ["apps/docs/src/eager-entry.ts"],
        "apps/docs/src/sensitive.ts": [],
        "apps/docs/src/insensitive.ts": ["apps/docs/src/eager-entry.ts"],
        "apps/docs/src/visible.ts": [],
        "apps/docs/src/exhaustive.ts": ["apps/docs/src/.generated/demos.ts"],
      })
      const joinedErrors = errors.join("\n")
      expect(joinedErrors).toContain("Cycle detected in workspace imports")
      for (const file of [
        "eager.ts",
        "eager-entry.ts",
        "model.ts",
        "preview.ts",
        "recipes/recipe.ts",
        ".generated/demos.ts",
      ]) {
        expect(joinedErrors).toContain("apps/docs/src/" + file)
      }
    })
  })

  it("reports direct installation edges separately for styles, stock primitives and npm packages", () => {
    const {
      report: { items },
      errors,
    } = analyzeInstallationGraph({ rootDir: ROOT_DIR })
    expect(errors).toEqual([])
    expect(items["drawer-keyboard-shell"]).toEqual({
      internal: ["adaptive-overlay-css", "runtime-primitives"],
      host: ["drawer"],
      packages: ["@base-ui/react", "cn"],
    })
    expect(items["extended-checkbox"].host).toEqual(["checkbox"])
    expect(items["grid"].internal).toContain("patterns")
    expect(items["patterns"]).toEqual({ internal: [], host: [], packages: [] })
  })

  it("rejects installation cycles and invalid checked-in addresses without requiring workspace sources", () => {
    withTempDir("installation-cycle-", (root) => {
      const ui = path.join(root, "src/components/ui")
      fs.mkdirSync(ui, { recursive: true })
      fs.writeFileSync(path.join(ui, "button.tsx"), "export {}")
      const items = [
        {
          name: "panel",
          registryDependencies: ["Jbmanllr/shadcn-extended/base", "button"],
          dependencies: ["@scope/pkg@1"],
          devDependencies: ["util@2"],
        },
        {
          name: "base",
          registryDependencies: ["Jbmanllr/shadcn-extended/panel"],
        },
        {
          name: "broken",
          registryDependencies: [
            "base",
            "drawer",
            "Jbmanllr/shadcn-extended/missing",
            "https://example.com/r/base.json",
          ],
        },
        { name: "repeated" },
        { name: "repeated" },
      ]
      fs.writeFileSync(
        path.join(root, "registry.json"),
        JSON.stringify({ items }),
      )
      const { report, errors } = analyzeInstallationGraph({ rootDir: root })
      expect(report.items.panel).toEqual({
        internal: ["base"],
        host: ["button"],
        packages: ["@scope/pkg", "util"],
      })
      const joinedErrors = errors.join("\n")
      expect(joinedErrors).toContain(
        "Cycle detected in internal registryDependencies: panel -> base -> panel",
      )
      expect(joinedErrors).toContain(
        'internal item "base" without "Jbmanllr/shadcn-extended/" prefix',
      )
      expect(joinedErrors).toContain('unknown host registryDependency "drawer"')
      expect(joinedErrors).toContain(
        'unknown internal registryDependency "Jbmanllr/shadcn-extended/missing"',
      )
      expect(joinedErrors).toContain(
        'external URL registryDependency "https://example.com/r/base.json"',
      )
      expect(joinedErrors).toContain('Duplicate registry item name "repeated"')
    })
  })

  it("formats JSON stdout, stderr diagnostics, and exit codes in the dependency-graph CLI adapter", () => {
    withTempDir("dependency-graph-cli-", (root) => {
      const ui = path.join(root, "src/components/ui")
      fs.mkdirSync(ui, { recursive: true })
      fs.writeFileSync(path.join(ui, "button.tsx"), "export {}")
      fs.writeFileSync(
        path.join(root, "registry.json"),
        JSON.stringify({
          items: [
            {
              name: "sample",
              registryDependencies: ["button"],
              dependencies: ["cn@1"],
            },
          ],
        }),
      )

      const okReport = spawnSync(
        process.execPath,
        [path.join(ROOT_DIR, "scripts/dependency-graph.mjs"), "--installation"],
        { cwd: root, encoding: "utf8" },
      )
      expect(okReport.status, okReport.stderr).toBe(0)
      expect(JSON.parse(okReport.stdout)).toEqual({
        items: {
          sample: { internal: [], host: ["button"], packages: ["cn"] },
        },
      })

      const badFlag = spawnSync(
        process.execPath,
        [path.join(ROOT_DIR, "scripts/dependency-graph.mjs"), "--bad-flag"],
        { cwd: root, encoding: "utf8" },
      )
      expect(badFlag.status).toBe(1)
      expect(badFlag.stderr).toContain("Usage:")
    })
  })

  it("keeps tsconfig.json and scripts/lib/vite-aliases.mjs alias resolution precedence and picker chunking aligned", () => {
    const tsconfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "tsconfig.json"), "utf8"),
    ) as { compilerOptions: { paths: Record<string, readonly string[]> } }

    const uiPaths = tsconfig.compilerOptions.paths["@/components/ui/*"] ?? []
    expect(uiPaths).toEqual(["./src/components/ui/*"])
    const extendedPaths =
      tsconfig.compilerOptions.paths["@/components/ui/shadcn-extended/*"]
    expect(extendedPaths).toEqual([
      "./registry/core/providers/*",
      "./registry/shadcn/ui/controls/*",
      "./registry/shadcn/ui/layout/*",
      "./registry/shadcn/ui/layout/grid/*",
      "./registry/shadcn/ui/layout/grid-intersections/*",
      "./registry/shadcn/ui/overlays/*",
      "./registry/shadcn/ui/menus/*",
      "./registry/shadcn/ui/pickers/*",
      "./registry/shadcn/ui/pickers/facets/*",
      "./registry/shadcn/ui/pickers/shared/*",
      "./registry/shadcn/ui/pickers/time/*",
      "./registry/shadcn/ui/pickers/datetime/*",
      "./registry/shadcn/ui/navigation/*",
      "./registry/shadcn/ui/navigation/navbar/*",
    ])

    const uiAlias = ALIAS_ROOTS.find(
      (entry) => entry.prefix === "@/components/ui/",
    )
    expect(uiAlias?.directories).toEqual(
      uiPaths.map((target) =>
        path.resolve(ROOT_DIR, target.replace(/\/\*$/, "")),
      ),
    )

    expect(
      ALIAS_ROOTS.find(
        (entry) => entry.prefix === "@/components/ui/shadcn-extended/",
      )?.directories,
    ).toEqual(
      extendedPaths.map((target) =>
        path.resolve(ROOT_DIR, target.replace(/\/\*$/, "")),
      ),
    )
    const libPaths = tsconfig.compilerOptions.paths["@/lib/*"] ?? []
    expect(libPaths).toEqual([
      "./src/lib/*",
      "./registry/core/lib/*",
      "./registry/core/lib/navigation/*",
      "./registry/core/lib/overlay/*",
      "./registry/core/lib/runtime/*",
    ])

    const libAlias = ALIAS_ROOTS.find((entry) => entry.prefix === "@/lib/")
    expect(libAlias?.directories).toEqual([
      path.resolve(ROOT_DIR, "src/lib"),
      path.resolve(ROOT_DIR, "registry/core/lib"),
      path.resolve(ROOT_DIR, "registry/core/lib/navigation"),
      path.resolve(ROOT_DIR, "registry/core/lib/overlay"),
      path.resolve(ROOT_DIR, "registry/core/lib/runtime"),
    ])

    const hooksPaths = tsconfig.compilerOptions.paths["@/hooks/*"] ?? []
    expect(hooksPaths).toEqual([
      "./src/hooks/*",
      "./registry/core/hooks/*",
      "./registry/core/hooks/navigation/*",
    ])

    const resolveChunk = (moduleId: string) =>
      ROLLDOWN_CODE_SPLITTING_GROUPS.find((group) => group.test.test(moduleId))
        ?.name

    expect(
      resolveChunk("registry/shadcn/ui/pickers/command-panel-core.tsx"),
    ).toBe("registry-pickers")
    expect(
      resolveChunk("registry/shadcn/ui/pickers/time/time-picker.tsx"),
    ).toBe("registry-pickers")
    expect(
      resolveChunk("registry/core/providers/responsive-provider.tsx"),
    ).toBe("registry-foundation")
    expect(resolveChunk("registry/core/hooks/use-responsive-surface.ts")).toBe(
      "registry-foundation",
    )
    expect(resolveChunk("registry/core/hooks/use-staged-value.ts")).toBe(
      "registry-foundation",
    )
    expect(resolveChunk("registry/core/lib/runtime/react-utils.ts")).toBe(
      "registry-foundation",
    )
    expect(
      resolveChunk(
        "registry/shadcn/ui/pickers/shared/temporal-picker-core.tsx",
      ),
    ).toBe("registry-pickers")
    expect(resolveChunk("registry/shadcn/ui/overlays/alert-drawer.tsx")).toBe(
      "registry-overlays-menus",
    )
    expect(resolveChunk("registry/shadcn/ui/menus/menu-list.tsx")).toBe(
      "registry-overlays-menus",
    )
    expect(
      resolveChunk("registry/core/lib/navigation/bar-axis-engine.ts"),
    ).toBe("registry-navigation")
    expect(resolveChunk("registry/shadcn/ui/navigation/action-bar.tsx")).toBe(
      "registry-navigation",
    )
    expect(resolveChunk("registry/shadcn/ui/navigation/nav-list.tsx")).toBe(
      "registry-navigation",
    )
    expect(
      resolveChunk("registry/shadcn/ui/navigation/navbar/navbar-content.tsx"),
    ).toBe("registry-navigation")
    expect(
      resolveChunk("registry/shadcn/examples/layout/adaptive-demo.tsx"),
    ).toBe("registry-foundation")
    expect(
      resolveChunk("registry/shadcn/examples/layout/by-input-demo.tsx"),
    ).toBe("registry-foundation")
    expect(resolveChunk("registry/shadcn/ui/layout/container.tsx")).toBe(
      "registry-foundation",
    )
    expect(
      resolveChunk("registry/shadcn/examples/layout/container-demo.tsx"),
    ).toBe("registry-foundation")
    expect(resolveChunk("registry/shadcn/ui/layout/corner-marks.tsx")).toBe(
      "registry-foundation",
    )
    expect(
      resolveChunk("registry/shadcn/examples/layout/corner-marks-demo.tsx"),
    ).toBe("registry-foundation")
    expect(resolveChunk("registry/shadcn/ui/layout/section.tsx")).toBe(
      "registry-foundation",
    )
    expect(
      resolveChunk("registry/shadcn/examples/layout/section-demo.tsx"),
    ).toBe("registry-foundation")
    expect(resolveChunk("registry/shadcn/ui/layout/grid/grid.tsx")).toBe(
      "registry-foundation",
    )
    expect(resolveChunk("registry/shadcn/examples/layout/grid-demo.tsx")).toBe(
      "registry-foundation",
    )
    expect(
      resolveChunk(
        "registry/shadcn/ui/layout/grid-intersections/grid-intersections.tsx",
      ),
    ).toBe("registry-foundation")
    expect(
      resolveChunk(
        "registry/shadcn/examples/layout/grid-intersections-demo.tsx",
      ),
    ).toBe("registry-foundation")
    expect(
      resolveChunk("node_modules/react-aria-components/dist/Calendar.mjs"),
    ).toBe("vendor-date")
    expect(
      resolveChunk("node_modules/@internationalized/date/dist/module.js"),
    ).toBe("vendor-date")
    expect(
      resolveChunk("node_modules/react-day-picker/dist/esm/index.js"),
    ).toBe("vendor-date")
    expect(resolveChunk("node_modules/date-fns/format.js")).toBeUndefined()
    expect(
      resolveChunk("registry/shadcn/ui/foundation/retired.tsx"),
    ).toBeUndefined()
  })

  it("matches every source file under registry/ to a ROLLDOWN_CODE_SPLITTING_GROUPS chunk", () => {
    const registryFiles = walkFiles(REGISTRY_DIR).filter((filePath) =>
      SOURCE_EXTENSIONS_RE.test(filePath),
    )
    expect(registryFiles.length).toBeGreaterThan(0)

    const unmatched: string[] = []
    for (const absPath of registryFiles) {
      const relPosix = toPosixPath(path.relative(ROOT_DIR, absPath))
      const matched = ROLLDOWN_CODE_SPLITTING_GROUPS.some((group) =>
        group.test.test(relPosix),
      )
      if (!matched) {
        unmatched.push(relPosix)
      }
    }

    expect(
      unmatched,
      `Unmatched registry files in ROLLDOWN_CODE_SPLITTING_GROUPS: ${unmatched.join(", ")}`,
    ).toEqual([])
  })

  it("resolves shadcn-extended UI only within its namespace, independently of stock primitives", () => {
    const resolve = registryAliasPlugin().resolveId as (
      id: string,
    ) => string | null
    expect(resolve("@/components/ui/dialog")).toBe(
      path.join(ROOT_DIR, "src/components/ui/dialog.tsx"),
    )
    expect(resolve("@/components/ui/button")).toBe(
      path.join(ROOT_DIR, "src/components/ui/button.tsx"),
    )
    expect(resolve("@/components/ui/checkbox")).toBe(
      path.join(ROOT_DIR, "src/components/ui/checkbox.tsx"),
    )
    expect(resolve("@/components/ui/shadcn-extended/checkbox")).toBe(
      path.join(ROOT_DIR, "registry/shadcn/ui/controls/checkbox.tsx"),
    )
    expect(resolve("@/components/ui/alert-drawer")).toBeNull()
    expect(resolve("@/components/ui/shadcn-extended/button")).toBeNull()
    expect(resolve("@/components/ui/shadcn-extended/alert-drawer")).toBe(
      path.join(ROOT_DIR, "registry/shadcn/ui/overlays/alert-drawer.tsx"),
    )
    expect(resolve("@/components/ui/unknown")).toBeNull()
  })

  it("rejects forbidden packages across workspace manifests and pnpm-lock.yaml", () => {
    withTempDir("shadcn-ws-lock-real-", (realTmp) => {
      createMinimalCheckout(realTmp)
      for (const rel of [
        "pnpm-workspace.yaml",
        "package.json",
        "apps/docs/package.json",
        "pnpm-lock.yaml",
      ]) {
        writeFixtureFile(
          realTmp,
          rel,
          fs.readFileSync(path.join(ROOT_DIR, rel), "utf8"),
        )
      }
      expect(
        runRegistryInvariants({ rootDir: realTmp, strictRuleKeys: false })
          .errors,
      ).toEqual([])
    })

    withTempDir("shadcn-ws-lock-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(
        tmp,
        "pnpm-workspace.yaml",
        'packages:\n  - "packages/*"\n  - "apps/*"\n',
      )
      writeFixtureFile(
        tmp,
        "package.json",
        '{"dependencies":{"@base-ui/react":"1.9.0"}}',
      )
      writeFixtureFile(
        tmp,
        "packages/time/package.json",
        '{"devDependencies":{"framer-motion":"11.0.0"}}',
      )
      writeFixtureFile(
        tmp,
        "apps/docs/package.json",
        '{"dependencies":{"@radix-ui/react-dialog":"1.0.0","a":"npm:vaul@^1.0.0"}}',
      )
      writeFixtureFile(
        tmp,
        "pnpm-lock.yaml",
        [
          "lockfileVersion: '9.0'",
          "packages:",
          "  '@radix-ui/react-dialog@1.0.0': {}",
          "  'vaul@1.1.2': {}",
          "  'motion-dom@12.0.0': {}",
          "snapshots:",
          "  'motion@12.0.0': {}",
          "  'framer-motion@11.0.0': {}",
          "  'cmdk@1.0.0(react@19.3.1)': {}",
          "  'my-pkg@npm:@radix-ui/react-slot@1.0.0': {}",
        ].join("\n"),
      )

      const { errors } = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      const wsErrs = errors.filter((e) => e.includes("package.json"))
      expect(wsErrs).toHaveLength(3)
      expect(wsErrs.join("\n")).toContain("packages/time/package.json")
      expect(wsErrs.join("\n")).toContain("apps/docs/package.json")

      const lockErrs = errors.filter((e) => e.includes("pnpm-lock.yaml"))
      expect(lockErrs).toHaveLength(6)
      expect(lockErrs.join("\n")).not.toContain("motion-dom")
    })
  })

  it("checks resolved keys once across flow and indented lockfile mappings in file order", () => {
    withTempDir("lockfile-yaml-", (root) => {
      createMinimalCheckout(root)
      writeFixtureFile(
        root,
        "pnpm-lock.yaml",
        [
          "importers: {'.': {dependencies: {cmdk: 1}}}",
          "'snapshots': { 'vaul@1': {}, 'safe@1': { dependencies: { 'motion@1': 1 } } }",
          '"packages":',
          "    vaul@1: {}",
          "    alias@npm:@radix-ui/react-slot@1: {}",
          '    "/\\u0063mdk@1": {}',
        ].join("\n"),
      )
      expect(
        runRegistryInvariants({ rootDir: root, strictRuleKeys: false }).errors,
      ).toEqual([
        'Forbidden resolved package "vaul@1" in pnpm-lock.yaml (snapshots)',
        'Forbidden resolved package "alias@npm:@radix-ui/react-slot@1" in pnpm-lock.yaml (packages)',
        'Forbidden resolved package "/cmdk@1" in pnpm-lock.yaml (packages)',
      ])
    })
  })

  it("reports invalid lockfile syntax and section types instead of silently passing", () => {
    withTempDir("lockfile-invalid-", (root) => {
      createMinimalCheckout(root)
      const file = path.join(root, "pnpm-lock.yaml")
      fs.unlinkSync(file)
      expect(
        runRegistryInvariants({ rootDir: root, strictRuleKeys: false }).errors,
      ).toEqual([`Missing pnpm-lock.yaml at ${file}`])
      for (const invalid of ["packages: {", "snapshots: [vaul@1]", "[]"]) {
        fs.writeFileSync(file, invalid)
        expect(
          runRegistryInvariants({ rootDir: root, strictRuleKeys: false })
            .errors,
        ).toEqual([expect.stringContaining(file)])
      }
    })
  })

  it("honors quoted workspace keys, YAML aliases and exclusions when scanning manifests", () => {
    withTempDir("workspace-yaml-", (root) => {
      createMinimalCheckout(root)
      for (const dir of ["visible", "excluded"]) {
        writeFixtureFile(
          root,
          `${dir}/package.json`,
          '{"dependencies":{"alias":"npm:vaul@1"}}',
        )
      }
      writeFixtureFile(
        root,
        "pnpm-workspace.yaml",
        ["patterns: &members ['*', '!excluded']", '"packages": *members'].join(
          "\n",
        ),
      )
      expect(
        runRegistryInvariants({ rootDir: root, strictRuleKeys: false }).errors,
      ).toEqual([
        'Forbidden aliased dependency "alias" -> "npm:vaul@1" in visible/package.json (dependencies)',
      ])
    })
  })

  it("rejects malformed workspace patterns even alongside a valid member", () => {
    withTempDir("workspace-invalid-", (root) => {
      createMinimalCheckout(root)
      const file = path.join(root, "pnpm-workspace.yaml")
      for (const entry of ["[unfinished", "{unexpected: mapping}"]) {
        fs.writeFileSync(file, `packages:\n  - "."\n  - ${entry}\n`)
        expect(() =>
          runRegistryInvariants({ rootDir: root, strictRuleKeys: false }),
        ).toThrow(file)
      }
    })
  })

  it("parses pnpm-workspace.yaml inline flow sequences, quoted trailing comments, and multi-segment globs, and fails loudly on zero discovered workspace packages", () => {
    // 1. Inline flow sequence + multi-segment globs
    withTempDir("shadcn-ws-flow-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(
        tmp,
        "pnpm-workspace.yaml",
        'packages: ["packages/*/sub/*", "apps/docs-*"] # inline flow\n',
      )
      writeFixtureFile(
        tmp,
        "packages/core/sub/alpha/package.json",
        '{"dependencies":{"vaul":"1.0.0"}}',
      )
      writeFixtureFile(
        tmp,
        "apps/docs-site/package.json",
        '{"dependencies":{"cmdk":"1.0.0"}}',
      )

      const { errors } = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(errors).toHaveLength(2)
      expect(errors.join("\n")).toContain("apps/docs-site/package.json")
      expect(errors.join("\n")).toContain(
        "packages/core/sub/alpha/package.json",
      )
    })

    // 2. Trailing comments on quoted list items
    withTempDir("shadcn-ws-comments-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(
        tmp,
        "pnpm-workspace.yaml",
        [
          "packages:",
          '  - "packages/*" # double-quoted trailing comment',
          "  - 'apps/*' # single-quoted trailing comment",
          "",
        ].join("\n"),
      )
      writeFixtureFile(tmp, "packages/time/package.json", "{}")
      writeFixtureFile(tmp, "apps/docs/package.json", "{}")
      expect(
        runRegistryInvariants({ rootDir: tmp, strictRuleKeys: false }).errors,
      ).toEqual([])

      writeFixtureFile(
        tmp,
        "packages/time/package.json",
        '{"dependencies":{"vaul":"1.0.0"}}',
      )
      writeFixtureFile(
        tmp,
        "apps/docs/package.json",
        '{"dependencies":{"cmdk":"1.0.0"}}',
      )
      const { errors } = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(errors).toHaveLength(2)
      expect(errors.join("\n")).toContain("packages/time/package.json")
      expect(errors.join("\n")).toContain("apps/docs/package.json")
    })

    // 3. Fail loudly when pnpm-workspace.yaml yields zero workspace packages
    withTempDir("shadcn-ws-empty-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(
        tmp,
        "pnpm-workspace.yaml",
        'packages:\n  - "missing/*"\n',
      )
      expect(() =>
        runRegistryInvariants({ rootDir: tmp, strictRuleKeys: false }),
      ).toThrow(/zero workspace packages/i)
    })
  })

  it("validates root and temp-checkout registry.json freshness end-to-end without stubs and supports --freshness-only CLI mode", () => {
    expect(validateRegistryJsonFreshness(ROOT_DIR)).toEqual([])

    withTempDir("shadcn-freshness-", (tmp) => {
      createMinimalCheckout(tmp)
      // End-to-end assembly directly from scanRootDir (not live ROOT_DIR) matches synced temp registry.json
      expect(validateRegistryJsonFreshness(tmp)).toEqual([])

      // Missing registry.json fails closed
      fs.unlinkSync(path.join(tmp, "registry.json"))
      const missingErrors = validateRegistryJsonFreshness(tmp)
      expect(missingErrors).toHaveLength(1)
      expect(missingErrors[0]).toMatch(/missing root registry\.json/i)

      // Stale registry.json fails closed
      fs.writeFileSync(
        path.join(tmp, "registry.json"),
        '{"stale":true}\n',
        "utf8",
      )
      const staleErrors = validateRegistryJsonFreshness(tmp)
      expect(staleErrors).toHaveLength(1)
      expect(staleErrors[0]).toMatch(/out of sync/i)

      // Resync passes, then mutating a temp manifest makes validateRegistryJsonFreshness(tmp) detect drift
      syncTempCheckoutRegistry(tmp)
      expect(validateRegistryJsonFreshness(tmp)).toEqual([])
      const alertManifestPath = path.join(
        tmp,
        "registry/shadcn/ui/overlays/alert-drawer.manifest.json",
      )
      const parsed = JSON.parse(fs.readFileSync(alertManifestPath, "utf8")) as {
        description: string
      }
      parsed.description = "Changed description without re-sync."
      fs.writeFileSync(
        alertManifestPath,
        `${JSON.stringify(parsed, null, 2)}\n`,
        "utf8",
      )
      const driftErrors = validateRegistryJsonFreshness(tmp)
      expect(driftErrors).toHaveLength(1)
      expect(driftErrors[0]).toMatch(/out of sync/i)
    })

    const cliOk = spawnSync(
      process.execPath,
      ["scripts/check-registry-invariants.mjs", "--freshness-only"],
      { cwd: ROOT_DIR, encoding: "utf8" },
    )
    expect(cliOk.status, cliOk.stderr).toBe(0)

    const cliBadFlag = spawnSync(
      process.execPath,
      ["scripts/check-registry-invariants.mjs", "--unknown-flag"],
      { cwd: ROOT_DIR, encoding: "utf8" },
    )
    expect(cliBadFlag.status).not.toBe(0)
  })

  it("enforces runner-only invariants on temp checkouts: strictRuleKeys, retired registry/base/, barrels, stock hook/reserved collisions, stockClientAliases RSC, missing files, forbidden TS types, single registry:example error, and missing src/index.css", () => {
    // 1. Clean baseline + default strictRuleKeys fails closed when capability-isolation targets are absent
    withTempDir("shadcn-runner-baseline-", (tmp) => {
      createMinimalCheckout(tmp)
      const relaxed = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(relaxed).toEqual({ errors: [], manifestCount: 3 })

      const strict = runRegistryInvariants({ rootDir: tmp })
      expect(strict.errors.length).toBeGreaterThan(0)
      expect(
        strict.errors.some((e) =>
          e.includes("Capability isolation configuration error"),
        ),
      ).toBe(true)
    })

    // 2. Retired registry/base/ directory and barrel files (on disk & in manifest item.files)
    withTempDir("shadcn-runner-base-barrels-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(tmp, "registry/base/legacy.ts", "export const a = 1\n")
      writeFixtureFile(
        tmp,
        "registry/core/lib/index.ts",
        "export const b = 2\n",
      )
      writeFixtureFile(
        tmp,
        "registry/core/lib/barrel-lib.manifest.json",
        `${JSON.stringify(
          {
            name: "barrel-lib",
            type: "registry:lib",
            title: "Barrel Lib",
            description: "Tests barrel rejection.",
            files: [
              { path: "registry/core/lib/index.ts", type: "registry:lib" },
            ],
            categories: ["core"],
            docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
            meta: { base: "base", tier: 1 },
          },
          null,
          2,
        )}\n`,
      )
      syncTempCheckoutRegistry(tmp)

      const { errors } = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(
        errors.some(
          (e) =>
            e.includes('Legacy "registry/base/" directory is retired') &&
            e.includes("registry/base/legacy.ts"),
        ),
      ).toBe(true)
      expect(
        errors.some((e) =>
          e.includes(
            "Barrel file forbidden under registry/: registry/core/lib/index.ts",
          ),
        ),
      ).toBe(true)
      expect(
        errors.some((e) =>
          e.includes("emits forbidden barrel file: registry/core/lib/index.ts"),
        ),
      ).toBe(true)
    })

    // 3. src/hooks/ & RESERVED_STOCK_FILENAMES collisions vs allowed @ui/shadcn-extended/ UI carve-out
    withTempDir("shadcn-runner-collisions-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(
        tmp,
        "src/hooks/use-mobile.ts",
        "export function useMobile() {\n  return false\n}\n",
      )
      writeFixtureFile(
        tmp,
        "registry/core/hooks/use-mobile.ts",
        "export function useMobile() {\n  return true\n}\n",
      )
      writeFixtureFile(
        tmp,
        "registry/core/hooks/use-mobile.manifest.json",
        `${JSON.stringify(
          {
            name: "use-mobile",
            type: "registry:hook",
            title: "Use Mobile",
            description: "Collides with stock hook.",
            files: [
              {
                path: "registry/core/hooks/use-mobile.ts",
                type: "registry:hook",
              },
            ],
            categories: ["hooks"],
            docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
            meta: { base: "base", tier: 1 },
          },
          null,
          2,
        )}\n`,
      )
      writeFixtureFile(
        tmp,
        "registry/core/lib/utils.ts",
        "export const helper = 1\n",
      )
      writeFixtureFile(
        tmp,
        "registry/core/lib/utils.manifest.json",
        `${JSON.stringify(
          {
            name: "utils",
            type: "registry:lib",
            title: "Utils",
            description: "Collides with reserved stock filename.",
            files: [
              { path: "registry/core/lib/utils.ts", type: "registry:lib" },
            ],
            categories: ["core"],
            docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
            meta: { base: "base", tier: 1 },
          },
          null,
          2,
        )}\n`,
      )
      // Allowed UI carve-out: registry/shadcn/ui/... targeting @ui/shadcn-extended/drawer.tsx collides with stock src/components/ui/drawer.tsx cleanly
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/drawer.tsx",
        "export function CustomDrawer() {\n  return null\n}\n",
      )
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/drawer.manifest.json",
        `${JSON.stringify(
          {
            name: "drawer",
            type: "registry:ui",
            title: "Drawer",
            description: "Allowed under @ui/shadcn-extended/.",
            files: [
              {
                path: "registry/shadcn/ui/overlays/drawer.tsx",
                type: "registry:ui",
                target: "@ui/shadcn-extended/drawer.tsx",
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
      syncTempCheckoutRegistry(tmp)

      const { errors } = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(
        errors.some(
          (e) =>
            e.includes(
              'collides with stock shadcn/ui filename "use-mobile.ts"',
            ) && e.includes("registry/core/hooks/use-mobile.ts"),
        ),
      ).toBe(true)
      expect(
        errors.some((e) =>
          e.includes('collides with stock primitive filename "use-mobile.ts"'),
        ),
      ).toBe(true)
      expect(
        errors.some(
          (e) =>
            e.includes('collides with stock shadcn/ui filename "utils.ts"') &&
            e.includes("registry/core/lib/utils.ts"),
        ),
      ).toBe(true)
      expect(
        errors.some((e) =>
          e.includes('collides with stock primitive filename "utils.ts"'),
        ),
      ).toBe(true)
      expect(errors.some((e) => e.includes('"drawer.tsx"'))).toBe(false)
    })

    // 4. stockClientAliases "use client" RSC enforcement
    withTempDir("shadcn-runner-stock-rsc-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(
        tmp,
        "src/components/ui/client-host.tsx",
        '"use client"\nexport interface ClientHostProps { open?: boolean }\nexport function ClientHost(_props: ClientHostProps) {\n  return null\n}\n',
      )
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/rsc-probe.manifest.json",
        `${JSON.stringify(
          {
            name: "rsc-probe",
            type: "registry:ui",
            title: "RSC Probe",
            description: "Tests stockClientAliases RSC enforcement.",
            registryDependencies: ["client-host"],
            files: [
              {
                path: "registry/shadcn/ui/overlays/rsc-probe.tsx",
                type: "registry:ui",
                target: "@ui/shadcn-extended/rsc-probe.tsx",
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

      // Value import from "use client" stock primitive without "use client" fails [rsc-boundary-purity]
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/rsc-probe.tsx",
        'import { ClientHost } from "@/components/ui/client-host"\nexport function RscProbe() {\n  return ClientHost({})\n}\n',
      )
      syncTempCheckoutRegistry(tmp)
      const badRsc = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(badRsc.errors).toHaveLength(1)
      expect(badRsc.errors[0]).toContain("[rsc-boundary-purity]")
      expect(badRsc.errors[0]).toContain("@/components/ui/client-host")

      // Adding "use client" directive passes cleanly
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/rsc-probe.tsx",
        '"use client"\nimport { ClientHost } from "@/components/ui/client-host"\nexport function RscProbe() {\n  return ClientHost({})\n}\n',
      )
      syncTempCheckoutRegistry(tmp)
      expect(
        runRegistryInvariants({ rootDir: tmp, strictRuleKeys: false }).errors,
      ).toEqual([])

      // Type-only import without "use client" also passes cleanly
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/rsc-probe.tsx",
        'import type { ClientHostProps } from "@/components/ui/client-host"\nexport function RscProbe(_props: ClientHostProps) {\n  return null\n}\n',
      )
      syncTempCheckoutRegistry(tmp)
      expect(
        runRegistryInvariants({ rootDir: tmp, strictRuleKeys: false }).errors,
      ).toEqual([])
    })

    // 5. Missing manifest files, forbidden registry:file/registry:item on TS/TSX, single registry:example error, and missing src/index.css
    withTempDir("shadcn-runner-manifest-and-css-", (tmp) => {
      createMinimalCheckout(tmp)
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/bad-types.tsx",
        "export const BadTypes = () => null\n",
      )
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/bad-types-b.ts",
        "export const badB = 1\n",
      )
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/overlays/bad-types.manifest.json",
        `${JSON.stringify(
          {
            name: "bad-types",
            type: "registry:ui",
            title: "Bad Types",
            description: "Tests forbidden file types and missing file.",
            files: [
              {
                path: "registry/shadcn/ui/overlays/bad-types.tsx",
                type: "registry:file",
                target: "@ui/shadcn-extended/bad-types.tsx",
              },
              {
                path: "registry/shadcn/ui/overlays/bad-types-b.ts",
                type: "registry:item",
                target: "@ui/shadcn-extended/bad-types-b.ts",
              },
              {
                path: "registry/shadcn/ui/overlays/does-not-exist.tsx",
                type: "registry:ui",
                target: "@ui/shadcn-extended/does-not-exist.tsx",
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
      writeFixtureFile(
        tmp,
        "registry/shadcn/examples/bad-demo.tsx",
        "export function BadDemo() {\n  return null\n}\n",
      )
      writeFixtureFile(
        tmp,
        "registry/shadcn/examples/bad-demo.manifest.json",
        `${JSON.stringify(
          {
            name: "bad-demo",
            type: "registry:example",
            title: "Bad Demo",
            description: "Tests single error on registry:example.",
            files: [
              {
                path: "registry/shadcn/examples/bad-demo.tsx",
                type: "registry:component",
                target: "@components/bad-demo.tsx",
              },
            ],
            categories: ["demo"],
            docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
            meta: { base: "base", tier: 1 },
          },
          null,
          2,
        )}\n`,
      )
      fs.unlinkSync(path.join(tmp, "src/index.css"))
      syncTempCheckoutRegistry(tmp)

      const { errors } = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(
        errors.some((e) =>
          e.includes(
            "references missing file: registry/shadcn/ui/overlays/does-not-exist.tsx",
          ),
        ),
      ).toBe(true)
      expect(
        errors.some((e) =>
          e.includes(
            'Forbidden type "registry:file" on TypeScript/React file "registry/shadcn/ui/overlays/bad-types.tsx"',
          ),
        ),
      ).toBe(true)
      expect(
        errors.some((e) =>
          e.includes(
            'Forbidden type "registry:item" on TypeScript/React file "registry/shadcn/ui/overlays/bad-types-b.ts"',
          ),
        ),
      ).toBe(true)
      expect(errors.filter((e) => e.includes("registry:example"))).toHaveLength(
        1,
      )
      expect(
        errors.some((e) =>
          e.includes(
            "[non-modal-has-css-sync] Missing required stylesheet src/index.css",
          ),
        ),
      ).toBe(true)
    })
  })

  it("keeps internal UI items available to components but out of demos and authored docs", () => {
    const internal = "@/components/ui/shadcn-extended/temporal-picker"
    const demo = "registry/shadcn/examples/pickers/time/time-picker-demo.tsx"
    expect(
      validateLayerImport(
        "registry/shadcn/ui/pickers/time/time-picker-base.tsx",
        internal,
      ),
    ).toBeNull()
    expect(
      validateLayerImport(demo, "@/components/ui/shadcn-extended/time-picker"),
    ).toBeNull()
    expect(validateLayerImport(demo, internal)).toContain("temporal-picker")

    withTempDir("docs-entry-", (root) => {
      const dir = path.join(root, "apps/docs/src")
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(
        path.join(dir, "page.ts"),
        [
          'import "@/components/ui/dialog"',
          'import "@/components/ui/shadcn-extended/responsive-provider"',
          'export * from "@/components/ui/shadcn-extended/time-picker"',
          'export type T = import("@/components/ui/shadcn-extended/temporal-picker.tsx").Props',
          'const load = () => import("../../../registry/shadcn/ui/navigation/overflow-list")',
        ].join("\n"),
      )
      expect(validateWorkspaceConsumers(root)).toEqual([
        expect.stringContaining("temporal-picker"),
        expect.stringContaining("overflow-list"),
      ])
    })
  })

  it("rejects parent traversal through consumer aliases resolved by Vite", () => {
    withTempDir("alias-escape-", (root) => {
      const dir = path.join(root, "apps/docs/src")
      fs.mkdirSync(dir, { recursive: true })
      const targets = [
        "@/../packages/time/src/dst",
        "@/../registry/shadcn/ui/navigation/overflow-list",
      ]
      fs.writeFileSync(
        path.join(dir, "root.ts"),
        targets.map((target) => `import "${target}"`).join("\n"),
      )
      expect(validateWorkspaceConsumers(root)).toEqual(
        targets.map((target) => expect.stringContaining(target)),
      )
    })
  })

  it("blocks alias escapes in both test trees while allowing private UI fixtures", () => {
    withTempDir("test-alias-", (root) => {
      const shortcut = "@/../packages/time/src/dst"
      const dirs = ["tests/unit", "apps/docs/tests/unit"]
      for (const dir of dirs) {
        fs.mkdirSync(path.join(root, dir), { recursive: true })
        fs.writeFileSync(
          path.join(root, dir, "fixture.ts"),
          [
            'import "@/components/ui/shadcn-extended/temporal-picker"',
            'import "@internationalized/date"',
            `import("${shortcut}")`,
          ].join("\n"),
        )
      }
      const errors = validateWorkspaceConsumers(root)
      expect(errors).toHaveLength(2)
      for (const dir of dirs) {
        const error = errors.find((message) =>
          message.endsWith(`in ${dir}/fixture.ts`),
        )
        expect(error).toContain(shortcut)
      }
    })
  })

  it("applies package boundaries to recipes and limits the router ban to playgrounds", () => {
    withTempDir("docs-packages-", (root) => {
      const dir = path.join(root, "apps/docs/src")
      for (const name of ["playgrounds", "recipes", "routes", ".generated"]) {
        fs.mkdirSync(path.join(dir, name), { recursive: true })
      }
      fs.writeFileSync(
        path.join(dir, "playgrounds/demo.ts"),
        'import "react-router/dom"\nexport * from "fumadocs-typescript"\nimport("@fumadocs/base-ui")',
      )
      fs.writeFileSync(
        path.join(dir, "routes/page.ts"),
        'import "react-router"\nimport "@internationalized/date"',
      )
      fs.writeFileSync(
        path.join(dir, ".generated/index.ts"),
        'import "@shadcn-extended/time"',
      )
      fs.writeFileSync(
        path.join(dir, "recipes/page.ts"),
        [
          'import type T = require("@shadcn-extended/time/_internal/cache")',
          'export * from "../../../../packages/time/src/dst"',
          'import("cmdk")',
        ].join("\n"),
      )
      const errors = validateWorkspaceConsumers(root)
      expect(errors).toHaveLength(6)
      expect(errors).toEqual(
        expect.arrayContaining([
          expect.stringContaining("react-router/dom"),
          expect.stringContaining("fumadocs-typescript"),
          expect.stringContaining("@fumadocs/base-ui"),
          expect.stringContaining("@shadcn-extended/time/_internal/cache"),
          expect.stringContaining("packages/time/src/dst"),
          expect.stringContaining("cmdk"),
        ]),
      )
    })
  })

  it("blocks non-entry internal UI module imports across all authored apps/docs/src subdirectories while skipping .generated", () => {
    const sampleItems = [
      {
        name: "navbar",
        type: "registry:ui",
        files: [
          { path: "registry/shadcn/ui/navigation/navbar/navbar.tsx" },
          { path: "registry/shadcn/ui/navigation/navbar/navbar-core.tsx" },
          { path: "registry/shadcn/ui/navigation/navbar/navbar-parts.tsx" },
        ],
      },
      {
        name: "faceted-filter",
        type: "registry:ui",
        files: [
          { path: "registry/shadcn/ui/pickers/facets/faceted-filter.tsx" },
          {
            path: "registry/shadcn/ui/pickers/facets/faceted-filter-core.tsx",
          },
        ],
      },
    ]

    withTempDir("shadcn-docs-non-entry-", (tmp) => {
      const write = (rel: string, data: string) => {
        fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true })
        fs.writeFileSync(path.join(tmp, rel), data, "utf8")
      }

      write(
        "apps/docs/src/shared/good-helper.tsx",
        'import { Navbar } from "@/components/ui/shadcn-extended/navbar"\nimport { FacetedFilter } from "@/components/ui/shadcn-extended/faceted-filter"\nexport { Navbar, FacetedFilter }\n',
      )

      write(
        "apps/docs/src/.generated/index.ts",
        'import { x } from "@/components/ui/shadcn-extended/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/lib/.generated/registry-index.ts",
        'import { x } from "@/components/ui/shadcn-extended/navbar-core"\nexport { x }\n',
      )

      expect(validateWorkspaceConsumers(tmp, sampleItems)).toEqual([])

      write(
        "apps/docs/src/playgrounds/bad-playground.tsx",
        'import { x } from "@/components/ui/shadcn-extended/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/shared/bad-helper.tsx",
        'import { x } from "@/components/ui/shadcn-extended/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/components/bad-component.tsx",
        'import { x } from "@/components/ui/shadcn-extended/navbar-parts"\nexport { x }\n',
      )
      write(
        "apps/docs/src/routes/bad-route.tsx",
        'import { x } from "@/components/ui/shadcn-extended/faceted-filter-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/lib/bad-lib.ts",
        'import { x } from "@/components/ui/shadcn-extended/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/build/bad-build.ts",
        'import { x } from "@/components/ui/shadcn-extended/faceted-filter-core"\nexport { x }\n',
      )

      write(
        "apps/docs/src/recipes/examples/bad-recipe.tsx",
        'export { x } from "@/components/ui/shadcn-extended/navbar-parts.tsx"',
      )
      write(
        "apps/docs/src/root.tsx",
        'export const load = () => import("@/components/ui/shadcn-extended/navbar-core")',
      )

      write(
        "apps/docs/src/recipes/nested.tsx",
        'import "@/components/ui/shadcn-extended/navbar/navbar-core"',
      )
      write(
        "apps/docs/src/recipes/relative.tsx",
        'import "../../../../registry/shadcn/ui/navigation/navbar/navbar-parts.tsx"',
      )
      write(
        "apps/docs/src/recipes/navbar-parts.tsx",
        'export const section = "details"',
      )
      write("apps/docs/src/recipes/local.tsx", 'import "./navbar-parts"')

      const errors = validateWorkspaceConsumers(tmp, sampleItems)
      expect(errors).toHaveLength(10)
      for (const expectedPath of [
        "apps/docs/src/playgrounds/bad-playground.tsx",
        "apps/docs/src/shared/bad-helper.tsx",
        "apps/docs/src/components/bad-component.tsx",
        "apps/docs/src/routes/bad-route.tsx",
        "apps/docs/src/lib/bad-lib.ts",
        "apps/docs/src/build/bad-build.ts",
        "apps/docs/src/recipes/examples/bad-recipe.tsx",
        "apps/docs/src/root.tsx",
        "apps/docs/src/recipes/nested.tsx",
        "apps/docs/src/recipes/relative.tsx",
      ]) {
        expect(
          errors.some(
            (e) =>
              e.includes(expectedPath) &&
              e.includes("non-entry internal UI module"),
          ),
          `Expected non-entry UI violation for ${expectedPath}, got: ${errors.join("; ")}`,
        ).toBe(true)
      }
      expect(errors.some((e) => e.includes(".generated"))).toBe(false)
      expect(errors.some((e) => e.includes("good-helper.tsx"))).toBe(false)
    })
  })

  it("catches executable import.meta.glob imports of internal UI foundations and split modules in authored docs while ignoring ?raw, ?url, and keys-only globs without requiring git", () => {
    const sampleItems = [
      {
        name: "overflow-list",
        type: "registry:ui",
        files: [{ path: "registry/shadcn/ui/navigation/overflow-list.tsx" }],
      },
      {
        name: "navbar",
        type: "registry:ui",
        files: [
          { path: "registry/shadcn/ui/navigation/navbar/navbar.tsx" },
          { path: "registry/shadcn/ui/navigation/navbar/navbar-core.tsx" },
        ],
      },
    ]

    withTempDir("docs-glob-bypass-", (tmp) => {
      const write = (rel: string, data: string) => {
        fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true })
        fs.writeFileSync(path.join(tmp, rel), data, "utf8")
      }

      // Create registry files on disk (no git repo initialized in tmp!)
      write(
        "registry/shadcn/ui/navigation/overflow-list.tsx",
        "export const OverflowList = () => null\n",
      )
      write(
        "registry/shadcn/ui/navigation/navbar/navbar.tsx",
        "export const Navbar = () => null\n",
      )
      write(
        "registry/shadcn/ui/navigation/navbar/navbar-core.tsx",
        "export const NavbarCore = () => null\n",
      )

      // Allowed non-executable globs + public entry glob
      write(
        "apps/docs/src/recipes/allowed-globs.ts",
        [
          'export const rawInternal = import.meta.glob("../../../../registry/shadcn/ui/navigation/overflow-list.tsx", { query: "?raw", import: "default" })',
          'export const urlInternal = import.meta.glob("../../../../registry/shadcn/ui/navigation/overflow-list.tsx", { query: { url: "" } })',
          'export const asRaw = import.meta.glob("../../../../registry/shadcn/ui/navigation/navbar/navbar-*.tsx", { as: "raw" })',
          'export const keysOnly = Object.keys(import.meta.glob("../../../../registry/shadcn/ui/navigation/overflow-list.tsx", { eager: true }))',
          'export const publicOnly = import.meta.glob("../../../../registry/shadcn/ui/navigation/navbar/navbar.tsx", { eager: true })',
        ].join("\n"),
      )

      expect(validateWorkspaceConsumers(tmp, sampleItems)).toEqual([])

      // Disallowed executable globs: eager internal foundation, wildcard split file, and alias glob
      write(
        "apps/docs/src/recipes/eager-foundation.ts",
        'export const mods = import.meta.glob("../../../../registry/shadcn/ui/navigation/overflow-*.tsx", { eager: true })\n',
      )
      write(
        "apps/docs/src/routes/split-glob.ts",
        'export const parts = import.meta.glob(["../../../../registry/shadcn/ui/navigation/navbar/navbar-*.tsx"])\n',
      )
      write(
        "apps/docs/src/shared/alias-glob.ts",
        'export const byAlias = import.meta.glob("@/components/ui/shadcn-extended/navbar-*.tsx", { eager: true })\n',
      )

      const errors = validateWorkspaceConsumers(tmp, sampleItems)
      expect(errors).toHaveLength(3)
      expect(
        errors.some(
          (e) =>
            e.includes("apps/docs/src/recipes/eager-foundation.ts") &&
            e.includes("overflow-list"),
        ),
      ).toBe(true)
      expect(
        errors.some(
          (e) =>
            e.includes("apps/docs/src/routes/split-glob.ts") &&
            e.includes("navbar-core"),
        ),
      ).toBe(true)
      expect(
        errors.some(
          (e) =>
            e.includes("apps/docs/src/shared/alias-glob.ts") &&
            e.includes("navbar-core"),
        ),
      ).toBe(true)
      expect(errors.some((e) => e.includes("allowed-globs.ts"))).toBe(false)
    })
  })

  it("loads manifests from scanRootDir in validateWorkspaceConsumers instead of silently reading the live checkout", () => {
    withTempDir("consumers-custom-root-", (tmp) => {
      writeFixtureFile(
        tmp,
        "registry/shadcn/ui/layout/custom-box.manifest.json",
        JSON.stringify({
          name: "custom-box",
          type: "registry:ui",
          files: [
            { path: "registry/shadcn/ui/layout/custom-box.tsx" },
            { path: "registry/shadcn/ui/layout/custom-box-parts.tsx" },
          ],
        }),
      )
      writeFixtureFile(
        tmp,
        "apps/docs/src/routes/custom.tsx",
        [
          'import { Parts } from "@/components/ui/shadcn-extended/custom-box-parts"',
          'import { NavbarCore } from "@/components/ui/shadcn-extended/navbar-core"',
          "export { Parts, NavbarCore }",
        ].join("\n"),
      )

      const errors = validateWorkspaceConsumers(tmp)
      expect(errors).toHaveLength(1)
      expect(errors[0]).toContain("custom-box-parts")
      expect(errors[0]).not.toContain("navbar-core")
    })
  })

  it("enforces manifest CSS mirror sync against apps/docs/src/app.css when present", () => {
    withTempDir("docs-app-css-sync-", (tmp) => {
      createMinimalCheckout(tmp)
      const indexCss = fs.readFileSync(path.join(tmp, "src/index.css"), "utf8")
      writeFixtureFile(tmp, "apps/docs/src/app.css", indexCss)
      syncTempCheckoutRegistry(tmp)

      expect(
        runRegistryInvariants({ rootDir: tmp, strictRuleKeys: false }).errors,
      ).toEqual([])

      // Drop a manifest CSS rule from apps/docs/src/app.css while keeping src/index.css intact
      const driftedDocsCss = indexCss.replace(
        /\[data-slot="dialog-overlay"\]:has\([\s\S]*?\}/,
        "",
      )
      expect(driftedDocsCss).not.toBe(indexCss)
      writeFixtureFile(tmp, "apps/docs/src/app.css", driftedDocsCss)

      const { errors } = runRegistryInvariants({
        rootDir: tmp,
        strictRuleKeys: false,
      })
      expect(
        errors.some(
          (e) =>
            e.includes("[non-modal-has-css-sync]") &&
            e.includes("apps/docs/src/app.css"),
        ),
      ).toBe(true)
    })
  })

  it("encapsulates multi-file items' internal non-entry core lib/hook modules while allowing same-owner and public entries", () => {
    const items = [
      {
        name: "use-adaptive-overlay",
        type: "registry:hook",
        files: [
          {
            path: "registry/core/lib/overlay/overlay-session.ts",
            content: "export const session = 1",
          },
          {
            path: "registry/core/lib/overlay/overlay-branch.ts",
            content: "export const branch = 1",
          },
          {
            path: "registry/core/lib/overlay/overlay-transfer.ts",
            content: "export const transfer = 1",
          },
          {
            path: "registry/core/hooks/use-adaptive-overlay.ts",
            content: [
              'import { session } from "@/lib/overlay-session"',
              'import { branch } from "@/lib/overlay-branch"',
              'import { transfer } from "@/lib/overlay-transfer"',
              "export const useAdaptiveOverlay = () => ({ session, branch, transfer })",
            ].join("\n"),
          },
        ],
      },
      {
        name: "use-scroll-state",
        type: "registry:hook",
        files: [
          {
            path: "registry/core/lib/navigation/scroll-state-runtime.ts",
            content: "export const runtime = 1",
          },
          {
            path: "registry/core/lib/navigation/scroll-state-store.ts",
            content:
              'import { runtime } from "@/lib/scroll-state-runtime"\nexport type ScrollDirection = "up" | "down"\nexport const store = runtime',
          },
          {
            path: "registry/core/hooks/navigation/use-scroll-state.ts",
            content:
              'import { store } from "@/lib/scroll-state-store"\nexport const useScrollState = () => store',
          },
        ],
      },
      {
        name: "navbar",
        type: "registry:ui",
        registryDependencies: ["Jbmanllr/shadcn-extended/use-scroll-state"],
        files: [
          {
            path: "registry/core/lib/navigation/bar-axis-engine.ts",
            content:
              'import type { ScrollDirection } from "@/lib/scroll-state-store"\nexport type AxisDir = ScrollDirection',
          },
          {
            path: "registry/core/hooks/navigation/use-bar-runtime.ts",
            content:
              'import type { AxisDir } from "@/lib/bar-axis-engine"\nexport const useBarRuntime = (): AxisDir => "up"',
          },
          {
            path: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
            content:
              'import { useBarRuntime } from "@/hooks/use-bar-runtime"\nexport const Navbar = () => useBarRuntime()',
          },
        ],
      },
      {
        name: "good-consumer",
        type: "registry:ui",
        registryDependencies: [
          "Jbmanllr/shadcn-extended/use-adaptive-overlay",
          "Jbmanllr/shadcn-extended/use-scroll-state",
        ],
        files: [
          {
            path: "registry/shadcn/ui/overlays/good-consumer.tsx",
            content: [
              'import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"',
              'import { useScrollState } from "@/hooks/use-scroll-state"',
              "export const Good = () => ({ useAdaptiveOverlay, useScrollState })",
            ].join("\n"),
          },
        ],
      },
      {
        name: "bad-consumer",
        type: "registry:ui",
        registryDependencies: [
          "Jbmanllr/shadcn-extended/use-adaptive-overlay",
          "Jbmanllr/shadcn-extended/use-scroll-state",
          "Jbmanllr/shadcn-extended/navbar",
        ],
        files: [
          {
            path: "registry/shadcn/ui/overlays/bad-consumer.tsx",
            content: [
              'import { session } from "@/lib/overlay-session"',
              'import { runtime } from "@/lib/scroll-state-runtime"',
              'import { useBarRuntime } from "@/hooks/use-bar-runtime"',
              "export const Bad = () => ({ session, runtime, useBarRuntime })",
            ].join("\n"),
          },
        ],
      },
    ]

    const depErrors = validateManifestDependencySync(items, {
      stockUiNames: new Set(),
    })
    expect(depErrors.filter((e) => e.includes("good-consumer"))).toEqual([])
    expect(depErrors.filter((e) => e.startsWith('Manifest "navbar"'))).toEqual(
      [],
    )
    expect(
      depErrors.some(
        (e) =>
          e.includes("bad-consumer") &&
          e.includes("@/lib/overlay-session") &&
          e.includes("non-entry internal core module"),
      ),
    ).toBe(true)
    expect(
      depErrors.some(
        (e) =>
          e.includes("bad-consumer") &&
          e.includes("@/lib/scroll-state-runtime") &&
          e.includes("non-entry internal core module"),
      ),
    ).toBe(true)
    expect(
      depErrors.some(
        (e) =>
          e.includes("bad-consumer") &&
          e.includes("@/hooks/use-bar-runtime") &&
          e.includes("non-entry internal core module"),
      ),
    ).toBe(true)

    withTempDir("core-non-entry-docs-", (tmp) => {
      writeFixtureFile(
        tmp,
        "apps/docs/src/routes/leak.tsx",
        [
          'import { session } from "@/lib/overlay-session"',
          'import { useBarRuntime } from "@/hooks/use-bar-runtime"',
          'import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"',
          "export { session, useBarRuntime, useAdaptiveOverlay }",
        ].join("\n"),
      )
      const docsErrors = validateWorkspaceConsumers(tmp, items)
      expect(docsErrors).toHaveLength(2)
      expect(
        docsErrors.some((e) =>
          e.includes('non-entry internal core module "@/lib/overlay-session"'),
        ),
      ).toBe(true)
      expect(
        docsErrors.some((e) =>
          e.includes(
            'non-entry internal core module "@/hooks/use-bar-runtime"',
          ),
        ),
      ).toBe(true)
    })
  })
})

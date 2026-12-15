import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  discoverWorkspacePackageJsonPaths,
  validateWorkspaceConsumers,
  validateLayerImport,
  validateLockfileForbiddenPackages,
  validateRegistryJsonFreshness,
  validateWorkspaceManifests,
} from "../../../../scripts/check-registry-invariants.mjs"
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
import { withTempDir } from "../../../setup/registry-test-helpers"

import {
  createCleanGitEnv,
  initTempGitRepo,
} from "../tooling/tooling-test-helpers"

describe("workspace manifests, lockfile, and vite alias seam invariants", () => {
  it("keeps the workspace import graph acyclic across package boundaries and re-exports", () => {
    const report = spawnSync(
      process.execPath,
      ["scripts/dependency-graph.mjs"],
      {
        cwd: ROOT_DIR,
        encoding: "utf8",
      },
    )
    expect(report.status, report.stderr).toBe(0)
    const { imports } = JSON.parse(report.stdout)
    expect(imports["registry/core/providers/adaptive.tsx"]).toContain(
      "registry/core/hooks/use-responsive-surface.ts",
    )
    expect(
      imports["registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts"],
    ).toContain("@internationalized/date")
    // Build-time commands and preference parsing must not pull in React
    // subscriptions, even indirectly through another helper.
    const pureModules = [
      "apps/docs/src/lib/cli-command.ts",
      "apps/docs/src/lib/preferences.ts",
      "apps/docs/src/shared/package-manager.ts",
    ]
    const reachable = new Set(pureModules)
    for (const name of reachable) {
      const dependencies: string[] = imports[name] ?? []
      for (const dependency of dependencies) reachable.add(dependency)
    }
    for (const name of pureModules) {
      expect(imports[name]).not.toContain("apps/docs/src/.generated/catalog.ts")
    }
    expect(reachable).not.toContain("react")
    expect(reachable).not.toContain(
      "apps/docs/src/lib/package-manager-store.ts",
    )
  })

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

      const report = spawnSync(
        process.execPath,
        [path.join(ROOT_DIR, "scripts/dependency-graph.mjs")],
        {
          cwd: root,
          env: createCleanGitEnv(),
          encoding: "utf8",
        },
      )
      expect(report.status).toBe(1)
      const { imports } = JSON.parse(report.stdout)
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
      expect(report.stderr).toContain("Cycle detected in workspace imports")
      for (const file of [
        "eager.ts",
        "eager-entry.ts",
        "model.ts",
        "preview.ts",
        "recipes/recipe.ts",
        ".generated/demos.ts",
      ]) {
        expect(report.stderr).toContain("apps/docs/src/" + file)
      }
    })
  })

  it("reports direct installation edges separately for styles, stock primitives and npm packages", () => {
    const report = spawnSync(
      process.execPath,
      ["scripts/dependency-graph.mjs", "--installation"],
      { cwd: ROOT_DIR, encoding: "utf8" },
    )
    expect(report.status, report.stderr).toBe(0)
    const { items } = JSON.parse(report.stdout)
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
      const report = spawnSync(
        process.execPath,
        [path.join(ROOT_DIR, "scripts/dependency-graph.mjs"), "--installation"],
        { cwd: root, encoding: "utf8" },
      )
      expect(report.status).toBe(1)
      expect(JSON.parse(report.stdout).items.panel).toEqual({
        internal: ["base"],
        host: ["button"],
        packages: ["@scope/pkg", "util"],
      })
      expect(report.stderr).toContain(
        "Cycle detected in internal registryDependencies: panel -> base -> panel",
      )
      expect(report.stderr).toContain(
        'internal item "base" without "Jbmanllr/shadcn-extended/" prefix',
      )
      expect(report.stderr).toContain(
        'unknown host registryDependency "drawer"',
      )
      expect(report.stderr).toContain(
        'unknown internal registryDependency "Jbmanllr/shadcn-extended/missing"',
      )
      expect(report.stderr).toContain(
        'external URL registryDependency "https://example.com/r/base.json"',
      )
      expect(report.stderr).toContain('Duplicate registry item name "repeated"')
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
      "./registry/shadcn/ui/foundation/*",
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
      "./registry/core/lib/pickers/*",
      "./registry/core/lib/runtime/*",
    ])

    const libAlias = ALIAS_ROOTS.find((entry) => entry.prefix === "@/lib/")
    expect(libAlias?.directories).toEqual([
      path.resolve(ROOT_DIR, "src/lib"),
      path.resolve(ROOT_DIR, "registry/core/lib"),
      path.resolve(ROOT_DIR, "registry/core/lib/navigation"),
      path.resolve(ROOT_DIR, "registry/core/lib/overlay"),
      path.resolve(ROOT_DIR, "registry/core/lib/pickers"),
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
      resolveChunk("registry/core/lib/pickers/picker-value-utils.ts"),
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
      resolveChunk("registry/shadcn/ui/foundation/selection-commit.tsx"),
    ).toBe("registry-foundation")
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
      resolveChunk("registry/shadcn/ui/navigation/navbar/navbar-backdrop.ts"),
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
    expect(validateWorkspaceManifests(ROOT_DIR)).toEqual([])
    expect(
      validateLockfileForbiddenPackages(path.join(ROOT_DIR, "pnpm-lock.yaml")),
    ).toEqual([])

    withTempDir("shadcn-ws-lock-", (tmp) => {
      const write = (rel: string, data: string) => {
        fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true })
        fs.writeFileSync(path.join(tmp, rel), data)
      }
      write(
        "pnpm-workspace.yaml",
        'packages:\n  - "packages/*"\n  - "apps/*"\n',
      )
      write("package.json", '{"dependencies":{"@base-ui/react":"1.9.0"}}')
      write(
        "packages/time/package.json",
        '{"devDependencies":{"framer-motion":"11.0.0"}}',
      )
      write(
        "apps/docs/package.json",
        '{"dependencies":{"@radix-ui/react-dialog":"1.0.0","a":"npm:vaul@^1.0.0"}}',
      )

      const wsErrs = validateWorkspaceManifests(tmp)
      expect(wsErrs).toHaveLength(3)
      expect(wsErrs.join("\n")).toContain("packages/time/package.json")
      expect(wsErrs.join("\n")).toContain("apps/docs/package.json")

      const lock = path.join(tmp, "pnpm-lock.yaml")
      write(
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

      const lockErrs = validateLockfileForbiddenPackages(lock)
      expect(lockErrs).toHaveLength(6)
      expect(lockErrs.join("\n")).not.toContain("motion-dom")
    })
  })

  it("checks resolved keys once across flow and indented lockfile mappings in file order", () => {
    withTempDir("lockfile-yaml-", (root) => {
      const file = path.join(root, "pnpm-lock.yaml")
      fs.writeFileSync(
        file,
        [
          "importers: {'.': {dependencies: {cmdk: 1}}}",
          "'snapshots': { 'vaul@1': {}, 'safe@1': { dependencies: { 'motion@1': 1 } } }",
          '"packages":',
          "    vaul@1: {}",
          "    alias@npm:@radix-ui/react-slot@1: {}",
          '    "/\\u0063mdk@1": {}',
        ].join("\n"),
      )
      expect(validateLockfileForbiddenPackages(file)).toEqual([
        'Forbidden resolved package "vaul@1" in pnpm-lock.yaml (snapshots)',
        'Forbidden resolved package "alias@npm:@radix-ui/react-slot@1" in pnpm-lock.yaml (packages)',
        'Forbidden resolved package "/cmdk@1" in pnpm-lock.yaml (packages)',
      ])
    })
  })

  it("reports invalid lockfile syntax and section types instead of silently passing", () => {
    withTempDir("lockfile-invalid-", (root) => {
      const file = path.join(root, "pnpm-lock.yaml")
      expect(validateLockfileForbiddenPackages(file)).toEqual([
        `Missing pnpm-lock.yaml at ${file}`,
      ])
      for (const invalid of ["packages: {", "snapshots: [vaul@1]", "[]"]) {
        fs.writeFileSync(file, invalid)
        expect(validateLockfileForbiddenPackages(file)).toEqual([
          expect.stringContaining(file),
        ])
      }
    })
  })

  it("honors quoted workspace keys, YAML aliases and exclusions when scanning manifests", () => {
    withTempDir("workspace-yaml-", (root) => {
      for (const dir of ["visible", "excluded"]) {
        fs.mkdirSync(path.join(root, dir))
        fs.writeFileSync(
          path.join(root, dir, "package.json"),
          '{"dependencies":{"alias":"npm:vaul@1"}}',
        )
      }
      fs.writeFileSync(
        path.join(root, "pnpm-workspace.yaml"),
        ["patterns: &members ['*', '!excluded']", '"packages": *members'].join(
          "\n",
        ),
      )
      expect(validateWorkspaceManifests(root)).toEqual([
        'Forbidden aliased dependency "alias" -> "npm:vaul@1" in visible/package.json (dependencies)',
      ])
    })
  })

  it("rejects malformed workspace patterns even alongside a valid member", () => {
    withTempDir("workspace-invalid-", (root) => {
      fs.writeFileSync(path.join(root, "package.json"), "{}")
      const file = path.join(root, "pnpm-workspace.yaml")
      for (const entry of ["[unfinished", "{unexpected: mapping}"]) {
        fs.writeFileSync(file, `packages:\n  - "."\n  - ${entry}\n`)
        expect(() => discoverWorkspacePackageJsonPaths(root)).toThrow(file)
      }
    })
  })

  it("parses pnpm-workspace.yaml inline flow sequences, quoted trailing comments, and multi-segment globs, and fails loudly on zero discovered workspace packages", () => {
    // 1. Inline flow sequence + multi-segment globs
    withTempDir("shadcn-ws-flow-", (tmp) => {
      const write = (rel: string, data: string) => {
        fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true })
        fs.writeFileSync(path.join(tmp, rel), data)
      }
      write(
        "pnpm-workspace.yaml",
        'packages: ["packages/*/sub/*", "apps/docs-*"] # inline flow\n',
      )
      write("package.json", "{}")
      write(
        "packages/core/sub/alpha/package.json",
        '{"dependencies":{"vaul":"1.0.0"}}',
      )
      write("apps/docs-site/package.json", '{"dependencies":{"cmdk":"1.0.0"}}')

      const discovered = discoverWorkspacePackageJsonPaths(tmp).map((p) =>
        path.relative(tmp, p).split(path.sep).join("/"),
      )
      expect(discovered).toEqual([
        "apps/docs-site/package.json",
        "package.json",
        "packages/core/sub/alpha/package.json",
      ])
      expect(validateWorkspaceManifests(tmp)).toHaveLength(2)
    })

    // 2. Trailing comments on quoted list items
    withTempDir("shadcn-ws-comments-", (tmp) => {
      const write = (rel: string, data: string) => {
        fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true })
        fs.writeFileSync(path.join(tmp, rel), data)
      }
      write(
        "pnpm-workspace.yaml",
        [
          "packages:",
          '  - "packages/*" # double-quoted trailing comment',
          "  - 'apps/*' # single-quoted trailing comment",
          "",
        ].join("\n"),
      )
      write("package.json", "{}")
      write("packages/time/package.json", "{}")
      write("apps/docs/package.json", "{}")

      const discovered = discoverWorkspacePackageJsonPaths(tmp).map((p) =>
        path.relative(tmp, p).split(path.sep).join("/"),
      )
      expect(discovered).toEqual([
        "apps/docs/package.json",
        "package.json",
        "packages/time/package.json",
      ])
    })

    // 3. Fail loudly when pnpm-workspace.yaml yields zero workspace packages
    withTempDir("shadcn-ws-empty-", (tmp) => {
      fs.writeFileSync(path.join(tmp, "package.json"), "{}")
      fs.writeFileSync(
        path.join(tmp, "pnpm-workspace.yaml"),
        'packages:\n  - "missing/*"\n',
      )
      expect(() => discoverWorkspacePackageJsonPaths(tmp)).toThrow(
        /zero workspace packages/i,
      )
    })
  })

  it("validates root registry.json freshness via validateRegistryJsonFreshness and --freshness-only CLI mode", () => {
    expect(validateRegistryJsonFreshness(ROOT_DIR)).toEqual([])

    withTempDir("shadcn-freshness-", (tmp) => {
      const syntheticRegistry = {
        $schema: "https://ui.shadcn.com/schema/registry.json",
        name: "shadcn-extended",
        homepage: "https://github.com/Jbmanllr/shadcn-extended",
        items: [],
      }
      expect(
        validateRegistryJsonFreshness(tmp, {
          assembledRegistry: syntheticRegistry,
        }),
      ).toHaveLength(1)

      fs.writeFileSync(
        path.join(tmp, "registry.json"),
        '{"stale":true}\n',
        "utf8",
      )
      const staleErrors = validateRegistryJsonFreshness(tmp, {
        assembledRegistry: syntheticRegistry,
      })
      expect(staleErrors).toHaveLength(1)
      expect(staleErrors[0]).toMatch(/out of sync/i)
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

  it("keeps internal UI items available to components but out of demos and authored docs", () => {
    const internal = "@/components/ui/shadcn-extended/picker-shell"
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
    expect(validateLayerImport(demo, internal)).toContain("picker-shell")

    withTempDir("docs-entry-", (root) => {
      const dir = path.join(root, "apps/docs/src")
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(
        path.join(dir, "page.ts"),
        [
          'import "@/components/ui/dialog"',
          'import "@/components/ui/shadcn-extended/responsive-provider"',
          'export * from "@/components/ui/shadcn-extended/time-picker"',
          'export type T = import("@/components/ui/shadcn-extended/picker-shell.tsx").Props',
          'const load = () => import("../../../registry/shadcn/ui/navigation/overflow-list")',
        ].join("\n"),
      )
      expect(validateWorkspaceConsumers(root)).toEqual([
        expect.stringContaining("picker-shell"),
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
            'import "@/components/ui/shadcn-extended/picker-shell"',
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
    expect(validateWorkspaceConsumers(ROOT_DIR)).toEqual([])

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

      // Authored directories that MUST be rejected on non-entry UI imports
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

      // Public entry imports MUST pass
      write(
        "apps/docs/src/shared/good-helper.tsx",
        'import { Navbar } from "@/components/ui/shadcn-extended/navbar"\nimport { FacetedFilter } from "@/components/ui/shadcn-extended/faceted-filter"\nexport { Navbar, FacetedFilter }\n',
      )

      // Generated directories MUST be skipped
      write(
        "apps/docs/src/.generated/index.ts",
        'import { x } from "@/components/ui/shadcn-extended/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/lib/.generated/registry-index.ts",
        'import { x } from "@/components/ui/shadcn-extended/navbar-core"\nexport { x }\n',
      )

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
})

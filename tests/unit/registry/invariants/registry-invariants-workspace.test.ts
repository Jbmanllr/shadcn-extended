import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  discoverWorkspacePackageJsonPaths,
  validateDocsNonEntryUiImports,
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

describe("workspace manifests, lockfile, and vite alias seam invariants", () => {
  it("keeps tsconfig.json and scripts/lib/vite-aliases.mjs alias resolution precedence and picker chunking aligned", () => {
    const tsconfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "tsconfig.json"), "utf8"),
    ) as { compilerOptions: { paths: Record<string, readonly string[]> } }

    const uiPaths = tsconfig.compilerOptions.paths["@/components/ui/*"] ?? []
    expect(uiPaths[0]).toBe("./src/components/ui/*")
    expect(uiPaths).toEqual([
      "./src/components/ui/*",
      "./registry/core/providers/*",
      "./registry/shadcn/ui/foundation/*",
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
      resolveChunk("registry/core/lib/pickers/calendar-date-helpers.ts"),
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

  it("prepends override directories in registryAliasPlugin without mutating ALIAS_ROOTS", () => {
    const uiBefore = [
      ...(ALIAS_ROOTS.find((e) => e.prefix === "@/components/ui/")
        ?.directories ?? []),
    ]
    withTempDir("shadcn-alias-prepend-", (tmpDir) => {
      const overrideDir = path.join(tmpDir, "styled-ui")
      fs.mkdirSync(overrideDir, { recursive: true })
      const overrideDialog = path.join(overrideDir, "dialog.tsx")
      fs.writeFileSync(overrideDialog, "export const Dialog = () => null\n")

      const custom = registryAliasPlugin({
        prependDirectories: { "@/components/ui/": [overrideDir] },
      }).resolveId as (id: string) => string | null
      const stock = registryAliasPlugin().resolveId as (
        id: string,
      ) => string | null

      expect(custom("@/components/ui/dialog")).toBe(overrideDialog)
      expect(custom("@/components/ui/button")).toBe(
        path.join(ROOT_DIR, "src/components/ui/button.tsx"),
      )
      expect(stock("@/components/ui/dialog")).toBe(
        path.join(ROOT_DIR, "src/components/ui/dialog.tsx"),
      )
    })
    expect(
      ALIAS_ROOTS.find((e) => e.prefix === "@/components/ui/")?.directories,
    ).toEqual(uiBefore)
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
        name: "systheme",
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

  it("blocks non-entry internal UI module imports across all authored apps/docs/src subdirectories while skipping styled-ui and .generated", () => {
    expect(validateDocsNonEntryUiImports(ROOT_DIR)).toEqual([])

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
        'import { x } from "@/components/ui/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/families/pages/bad-family.tsx",
        'import { x } from "@/components/ui/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/components/bad-component.tsx",
        'import { x } from "@/components/ui/navbar-parts"\nexport { x }\n',
      )
      write(
        "apps/docs/src/routes/bad-route.tsx",
        'import { x } from "@/components/ui/faceted-filter-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/lib/bad-lib.ts",
        'import { x } from "@/components/ui/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/build/bad-build.ts",
        'import { x } from "@/components/ui/faceted-filter-core"\nexport { x }\n',
      )

      // Public entry imports MUST pass
      write(
        "apps/docs/src/families/pages/good-family.tsx",
        'import { Navbar } from "@/components/ui/navbar"\nimport { FacetedFilter } from "@/components/ui/faceted-filter"\nexport { Navbar, FacetedFilter }\n',
      )

      // Read-only / generated directories MUST be skipped
      write(
        "apps/docs/src/styled-ui/nova/navbar-core.tsx",
        'import { x } from "@/components/ui/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/.generated/index.ts",
        'import { x } from "@/components/ui/navbar-core"\nexport { x }\n',
      )
      write(
        "apps/docs/src/lib/.generated/registry-index.ts",
        'import { x } from "@/components/ui/navbar-core"\nexport { x }\n',
      )

      const errors = validateDocsNonEntryUiImports(tmp, { items: sampleItems })
      expect(errors).toHaveLength(6)
      for (const expectedPath of [
        "apps/docs/src/playgrounds/bad-playground.tsx",
        "apps/docs/src/families/pages/bad-family.tsx",
        "apps/docs/src/components/bad-component.tsx",
        "apps/docs/src/routes/bad-route.tsx",
        "apps/docs/src/lib/bad-lib.ts",
        "apps/docs/src/build/bad-build.ts",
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
      expect(errors.some((e) => e.includes("styled-ui"))).toBe(false)
      expect(errors.some((e) => e.includes(".generated"))).toBe(false)
      expect(errors.some((e) => e.includes("good-family.tsx"))).toBe(false)
    })
  })
})

import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import viteConfig, { ALIAS_ROOTS } from "../../../vite.config"
import {
  validateLockfileForbiddenPackages,
  validateWorkspaceManifests,
} from "../../../scripts/check-registry-invariants.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import {
  ALIAS_ROOTS as SHARED_ALIAS_ROOTS,
  registryAliasPlugin,
} from "../../../scripts/lib/vite-aliases.mjs"
import { withTempDir } from "../../setup/registry-test-helpers"

describe("workspace manifests, lockfile, and vite alias seam invariants", () => {
  it("keeps tsconfig.json and vite.config.ts alias resolution precedence and picker chunking aligned", () => {
    const tsconfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "tsconfig.json"), "utf8"),
    ) as { compilerOptions: { paths: Record<string, readonly string[]> } }

    const uiPaths = tsconfig.compilerOptions.paths["@/components/ui/*"] ?? []
    expect(uiPaths[0]).toBe("./src/components/ui/*")
    expect(uiPaths).toEqual([
      "./src/components/ui/*",
      "./registry/base/ui/foundation/*",
      "./registry/base/ui/overlays/*",
      "./registry/base/ui/menus/*",
      "./registry/base/ui/pickers/*",
      "./registry/base/ui/pickers/date/*",
      "./registry/base/ui/pickers/facets/*",
      "./registry/base/ui/pickers/shared/*",
      "./registry/base/ui/pickers/time/*",
      "./registry/base/ui/pickers/datetime/*",
      "./registry/base/ui/navigation/*",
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
      "./registry/base/lib/*",
      "./registry/base/lib/navigation/*",
      "./registry/base/lib/pickers/*",
      "./registry/base/lib/runtime/*",
    ])

    const libAlias = ALIAS_ROOTS.find((entry) => entry.prefix === "@/lib/")
    expect(libAlias?.directories).toEqual([
      path.resolve(ROOT_DIR, "src/lib"),
      path.resolve(ROOT_DIR, "registry/base/lib"),
      path.resolve(ROOT_DIR, "registry/base/lib/navigation"),
      path.resolve(ROOT_DIR, "registry/base/lib/pickers"),
      path.resolve(ROOT_DIR, "registry/base/lib/runtime"),
    ])

    const rolldownOutput = viteConfig.build?.rolldownOptions?.output
    const singleOutput = Array.isArray(rolldownOutput)
      ? rolldownOutput[0]
      : rolldownOutput
    const codeSplitting =
      singleOutput && typeof singleOutput.codeSplitting === "object"
        ? singleOutput.codeSplitting
        : undefined
    const groups = codeSplitting?.groups ?? []
    const resolveChunk = (moduleId: string) =>
      groups.find((group) =>
        group.test instanceof RegExp ? group.test.test(moduleId) : false,
      )?.name

    expect(
      resolveChunk("registry/base/lib/pickers/calendar-date-helpers.ts"),
    ).toBe("registry-pickers")
    expect(resolveChunk("registry/base/ui/pickers/time/time-picker.tsx")).toBe(
      "registry-pickers",
    )
    expect(resolveChunk("registry/base/lib/runtime/react-utils.ts")).toBe(
      "registry-foundation",
    )
    expect(
      resolveChunk("registry/base/lib/navigation/bar-axis-engine.ts"),
    ).toBe("registry-navigation")
  })

  it("prepends override directories in registryAliasPlugin without mutating ALIAS_ROOTS", () => {
    const uiBefore = [
      ...(SHARED_ALIAS_ROOTS.find((e) => e.prefix === "@/components/ui/")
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
      SHARED_ALIAS_ROOTS.find((e) => e.prefix === "@/components/ui/")
        ?.directories,
    ).toEqual(uiBefore)
    expect(ALIAS_ROOTS).toEqual(SHARED_ALIAS_ROOTS)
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
})

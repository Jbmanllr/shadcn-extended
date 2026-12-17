import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  assembleRegistryObject,
  serializeRegistry,
} from "../../scripts/build-registry.mjs"
import { readOverlayManifests } from "../../scripts/lib/invariants/manifest-css-governance.mjs"
import { ROOT_DIR } from "../../scripts/lib/registry-scan.mjs"

let cachedRegistryMap: ReadonlyMap<string, Record<string, unknown>> | null =
  null

export function getAssembledRegistryMap(): ReadonlyMap<
  string,
  Record<string, unknown>
> {
  if (cachedRegistryMap === null) {
    const registry = assembleRegistryObject()
    const map = new Map<string, Record<string, unknown>>()
    for (const item of registry.items) {
      if (typeof item.name === "string") {
        map.set(item.name, item)
      }
    }
    cachedRegistryMap = map
  }
  return cachedRegistryMap
}

export function loadOverlayManifests() {
  const entries: { relPath: string; item: Record<string, unknown> }[] = []
  const manifests = readOverlayManifests((relPath) => {
    const item = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8"),
    ) as Record<string, unknown>
    entries.push({ relPath, item })
    return item
  })
  return { ...manifests, entries }
}

export function withTempDir<T>(
  prefix: string,
  fn: (dir: string) => Promise<T>,
): Promise<T>
export function withTempDir<T>(prefix: string, fn: (dir: string) => T): T
export function withTempDir<T>(
  prefix: string,
  fn: (dir: string) => T | Promise<T>,
): T | Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  const cleanup = () => {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  try {
    const result = fn(dir)
    if (result instanceof Promise) {
      return result.finally(cleanup)
    }
    cleanup()
    return result
  } catch (error) {
    cleanup()
    throw error
  }
}

export function writeFixtureFile(
  rootDir: string,
  relPath: string,
  content: string,
): string {
  const fullPath = path.join(rootDir, relPath)
  fs.mkdirSync(path.dirname(fullPath), { recursive: true })
  fs.writeFileSync(fullPath, content, "utf8")
  return fullPath
}

export function syncTempCheckoutRegistry(rootDir: string): void {
  const assembled = assembleRegistryObject({ rootDir })
  fs.writeFileSync(
    path.join(rootDir, "registry.json"),
    serializeRegistry(assembled),
    "utf8",
  )
}

export function createMinimalCheckout(rootDir: string): void {
  writeFixtureFile(
    rootDir,
    "package.json",
    `${JSON.stringify({ name: "minimal-fixture", private: true }, null, 2)}\n`,
  )
  writeFixtureFile(
    rootDir,
    "pnpm-lock.yaml",
    "lockfileVersion: '9.0'\npackages: {}\nsnapshots: {}\n",
  )
  writeFixtureFile(
    rootDir,
    "src/components/ui/drawer.tsx",
    "export function Drawer() {\n  return null\n}\n",
  )
  writeFixtureFile(
    rootDir,
    "src/index.css",
    [
      '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]),',
      '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]) {',
      "  display: none;",
      "}",
      "@media (any-pointer: coarse) {",
      '  :where([data-slot="dialog-content"] > [data-slot="dialog-close"])::after,',
      '  :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {',
      '    content: "";',
      "    min-width: 2.75rem;",
      "    min-height: 2.75rem;",
      "  }",
      "}",
      "@media (prefers-reduced-motion: reduce) {",
      '  [data-slot="dialog-overlay"],',
      '  [data-slot="alert-dialog-overlay"] {',
      "    animation: none;",
      "    animation-duration: 0s;",
      "    transition: none;",
      "    transition-duration: 0s;",
      "  }",
      "}",
      "[data-adaptive-swapped][data-open],",
      "[data-adaptive-swapped][data-starting-style] {",
      "  animation: none;",
      "  animation-duration: 0s;",
      "  transition-duration: 0s;",
      "}",
      '[data-slot="drawer-popup"][data-ending-style] {',
      "  transition-property: transform, opacity, filter;",
      "}",
      "",
    ].join("\n"),
  )

  const adaptiveOverlayCss = {
    name: "adaptive-overlay-css",
    type: "registry:style",
    title: "Adaptive Overlay CSS",
    description: "Minimal functional overlay CSS.",
    css: {
      '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]), [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal])':
        { display: "none" },
      "@media (any-pointer: coarse)": {
        ':where([data-slot="dialog-content"] > [data-slot="dialog-close"])::after, :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after':
          {
            content: '""',
            "min-width": "2.75rem",
            "min-height": "2.75rem",
          },
      },
      "@media (prefers-reduced-motion: reduce)": {
        '[data-slot="dialog-overlay"]': {
          animation: "none",
          "animation-duration": "0s",
          transition: "none",
          "transition-duration": "0s",
        },
      },
      "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style]":
        {
          animation: "none",
          "animation-duration": "0s",
          "transition-duration": "0s",
        },
    },
    categories: ["overlays"],
    docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
    meta: { base: "base", tier: 1 },
  }
  const drawerKeyboardShell = {
    name: "drawer-keyboard-shell",
    type: "registry:ui",
    title: "Drawer Keyboard Shell",
    description: "Minimal drawer shell.",
    registryDependencies: [
      "Jbmanllr/shadcn-extended/adaptive-overlay-css",
      "drawer",
    ],
    files: [
      {
        path: "registry/shadcn/ui/overlays/drawer-keyboard-shell.tsx",
        type: "registry:ui",
        target: "@ui/shadcn-extended/drawer-keyboard-shell.tsx",
      },
    ],
    css: {
      '[data-slot="drawer-popup"][data-ending-style]': {
        "transition-property": "transform, opacity, filter",
      },
    },
    categories: ["overlays"],
    docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
    meta: { base: "base", tier: 1 },
  }
  const alertDrawer = {
    name: "alert-drawer",
    type: "registry:ui",
    title: "Alert Drawer",
    description: "Minimal alert drawer.",
    files: [
      {
        path: "registry/shadcn/ui/overlays/alert-drawer.tsx",
        type: "registry:ui",
        target: "@ui/shadcn-extended/alert-drawer.tsx",
      },
    ],
    css: {
      "@media (prefers-reduced-motion: reduce)": {
        '[data-slot="alert-dialog-overlay"]': {
          animation: "none",
          "animation-duration": "0s",
          transition: "none",
          "transition-duration": "0s",
        },
      },
      "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style]":
        {
          animation: "none",
          "animation-duration": "0s",
          "transition-duration": "0s",
        },
    },
    categories: ["overlays"],
    docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
    meta: { base: "base", tier: 1 },
  }

  writeFixtureFile(
    rootDir,
    "registry/shadcn/styles/adaptive-overlay-css.manifest.json",
    `${JSON.stringify(adaptiveOverlayCss, null, 2)}\n`,
  )
  writeFixtureFile(
    rootDir,
    "registry/shadcn/ui/overlays/drawer-keyboard-shell.manifest.json",
    `${JSON.stringify(drawerKeyboardShell, null, 2)}\n`,
  )
  writeFixtureFile(
    rootDir,
    "registry/shadcn/ui/overlays/drawer-keyboard-shell.tsx",
    'import { Drawer } from "@/components/ui/drawer"\nexport { Drawer }\n',
  )
  writeFixtureFile(
    rootDir,
    "registry/shadcn/ui/overlays/alert-drawer.manifest.json",
    `${JSON.stringify(alertDrawer, null, 2)}\n`,
  )
  writeFixtureFile(
    rootDir,
    "registry/shadcn/ui/overlays/alert-drawer.tsx",
    "export function AlertDrawer() {\n  return null\n}\n",
  )

  syncTempCheckoutRegistry(rootDir)
}

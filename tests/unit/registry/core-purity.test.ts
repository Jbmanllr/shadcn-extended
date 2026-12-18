import fs from "node:fs"
import path from "node:path"
import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

import {
  validateCoreManifestPurity,
  validateCrossTargetIsolation,
} from "../../../scripts/lib/invariants/core-purity-invariants.mjs"
import { inspectRegistrySourceFile } from "../../../scripts/lib/invariants/source-inspection.mjs"
import { validateCapabilityIsolation } from "../../../scripts/lib/capability-isolation.mjs"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  extractImportSpecifiers,
  REGISTRY_CORE_DIR,
  registryPathToConsumerAlias,
  resolveTransitiveRegistryGraph,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  toPosixPath,
  walkFiles,
} from "../../../scripts/lib/registry-scan.mjs"
import {
  validateLayerImport,
  validateManifestFilesCoverage,
} from "../../../scripts/check-registry-invariants.mjs"

describe("Gate 10 — [core-purity] Rules C1-C3 target-agnostic core invariants", () => {
  const forbiddenImports = [
    'import type Styles = require("theme.css")',
    'import { cn } from "cn"',
    'import { cn as hostCn } from "@/lib/utils"',
    'import { cn as nestedHostCn } from "@/lib/utils/cn"',
    'import clsx from "clsx"',
    'import { twMerge } from "tailwind-merge"',
    'import { cva } from "class-variance-authority"',
    'import { Star } from "lucide-react"',
    'import { SearchIcon } from "@hugeicons/core-free-icons"',
    'import { RiSearchLine } from "@remixicon/react"',
    'import { BeakerIcon } from "@heroicons/react"',
    'import { CheckIcon } from "@heroicons/react/24/outline"',
    'import "./styles.css"',
    'import type { Sheet } from "@base-ui/react/dialog.css"',
    'export type { Styles } from "@base-ui/react/dialog.SCSS?inline"',
    'import { Button } from "@/components/ui/button"',
    'import { Dialog } from "@base-ui/react/dialog"',
    'export { Popover } from "@base-ui/react/popover"',
    'import { format } from "date-fns"',
    'import { DateField } from "react-aria-components/DateField"',
    'import type { Menu } from "@base-ui/react"',
  ]

  const cleanCore = [
    'import type DialogModule = require("@base-ui/react/dialog")',
    'import type Typography = require("text-sm")',
    'import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"',
    'export type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"',
    'import { startOfMonth } from "date-fns/startOfMonth"',
    'import { mergeRefs } from "@/lib/react-utils"',
    'import { helper } from "@/lib/utils-extra"',
    'import { useEffect } from "react"',
    "export type D = DialogPrimitive.Root.Props",
    "export { startOfMonth, mergeRefs, helper, useEffect }",
  ].join("\n")

  it("sees the same dependencies through wrapped lazy imports and type aliases", () => {
    const source = [
      'import type Typography = require("text-sm")',
      'const font = () => import(("text-sm" as const) satisfies string)',
      'const open = () => import(("@base-ui/react/drawer" as const) satisfies string)',
      'const another = () => import(("@base-ui/react/drawer"))',
      'function unrelated(require: (name: string) => void) { require("local") }',
    ].join("\n")
    expect(extractImportSpecifiers(source, "sample.ts")).toEqual([
      "text-sm",
      "text-sm",
      "@base-ui/react/drawer",
      "@base-ui/react/drawer",
    ])
    const errors = inspectRegistrySourceFile(
      source,
      "registry/core/lib/sample.ts",
    ).errors
    expect(errors).toEqual([
      expect.stringContaining("sample.ts:3"),
      expect.stringContaining("sample.ts:4"),
    ])

    // Dynamic import templates wrapped in as/satisfies/angle-bracket/non-null assertions
    // must classify as dynamic-import (not Tailwind value strings), while value templates still fail.
    const wrappedTemplateSource = [
      "const lazyAs = (id: string) => import(`bg-red-500 ${id}` as const)",
      "const lazySat = (id: string) => import(`bg-red-500 ${id}` satisfies string)",
      "const lazyCast = (id: string) => import((<string>`bg-red-500 ${id}`)!)",
      "const realValue = (id: string) => `bg-red-500 ${id}` as const",
      "export { lazyAs, lazySat, lazyCast, realValue }",
    ].join("\n")
    expect(
      inspectRegistrySourceFile(
        wrappedTemplateSource,
        "registry/core/lib/wrapped-import-template.ts",
      ).errors,
    ).toEqual([expect.stringContaining("wrapped-import-template.ts:4")])
  })

  it("enforces Rule C1: bans style helpers, icons, UI aliases, CSS, root barrels, .tsx in lib/hooks, and runtime @base-ui/react/* while allowing type-only Base UI subpaths", () => {
    expect(
      inspectRegistrySourceFile(
        "export const x = 1\n",
        "registry/core/lib/bad.tsx",
      ).errors.some((e) => e.includes("[core-purity-c1]") && e.includes(".ts")),
    ).toBe(true)

    expect(
      inspectRegistrySourceFile(
        "export const x = 1\n",
        "registry/core/hooks/bad.tsx",
      ).errors.some((e) => e.includes("[core-purity-c1]") && e.includes(".ts")),
    ).toBe(true)

    expect(
      inspectRegistrySourceFile(
        "export const x = 1\n",
        "registry/core/providers/bad.jsx",
      ).errors.some((e) => e.includes("[core-purity-c1]")),
    ).toBe(true)

    const badImports = [
      ...forbiddenImports,
      'const lazy = () => import("@base-ui/react/drawer")',
      "export { cn, hostCn, nestedHostCn, clsx, twMerge, cva, Star, SearchIcon, RiSearchLine, BeakerIcon, CheckIcon, Button, Dialog, format, x, lazy }",
    ].join("\n")
    const allImportErrors = inspectRegistrySourceFile(
      badImports,
      "registry/core/hooks/bad-hook.ts",
    ).errors
    const importErrors = allImportErrors.filter((e) =>
      e.includes("[core-purity-c1]"),
    )
    expect(importErrors).toHaveLength(forbiddenImports.length + 1)
    expect(importErrors.every((e) => e.includes("[core-purity-c1]"))).toBe(true)

    expect(
      inspectRegistrySourceFile(cleanCore, "registry/core/lib/clean-helper.ts")
        .errors,
    ).toEqual([])

    // Non-core Style Target files are ignored by core purity checks
    expect(
      inspectRegistrySourceFile(
        'import { cn } from "cn"\nexport const X = "hover:bg-accent"\n',
        "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
      ).errors,
    ).toEqual([])

    // Capability isolation also rejects the 3 canonical icon libraries on icon-free items
    const iconIsolationErrors = validateCapabilityIsolation([
      {
        name: "drawer-keyboard-shell",
        type: "registry:ui",
        dependencies: [
          "@hugeicons/core-free-icons",
          "@remixicon/react",
          "@heroicons/react",
        ],
        registryDependencies: [],
        files: [
          {
            path: "registry/shadcn/ui/overlays/drawer-keyboard-shell.tsx",
            content: [
              'import { SearchIcon } from "@hugeicons/core-free-icons"',
              'import { RiSearchLine } from "@remixicon/react"',
              'import { BeakerIcon } from "@heroicons/react/24/outline"',
              "export { SearchIcon, RiSearchLine, BeakerIcon }",
            ].join("\n"),
          },
        ],
      },
    ])
    for (const pkg of [
      "@hugeicons/core-free-icons",
      "@remixicon/react",
      "@heroicons/react",
    ]) {
      expect(
        iconIsolationErrors.some((e) => e.includes(pkg)),
        `Expected capability isolation error for "${pkg}"`,
      ).toBe(true)
    }
  })

  it(
    "enforces Rule C1 & Rule C2 via live ESLint config on registry/core/**",
    { timeout: 15_000 },
    async () => {
      const eslint = new ESLint({ cwd: ROOT_DIR })

      const [cleanLib] = await eslint.lintText(cleanCore, {
        filePath: path.join(ROOT_DIR, "registry/core/lib/clean-sample.ts"),
      })
      expect(cleanLib?.fatalErrorCount).toBe(0)
      expect(
        cleanLib?.messages.filter((m) => m.ruleId === "no-restricted-imports"),
      ).toEqual([])

      const [badLib] = await eslint.lintText(forbiddenImports.join("\n"), {
        filePath: path.join(ROOT_DIR, "registry/core/lib/bad-sample.ts"),
      })
      const restrictedHits = (badLib?.messages ?? []).filter(
        (m) => m.ruleId === "no-restricted-imports",
      )
      expect(restrictedHits.map((hit) => hit.line)).toEqual(
        forbiddenImports.map((_, index) => index + 1),
      )
      expect(
        restrictedHits.every((m) => m.message.includes("[core-purity-c1]")),
      ).toBe(true)

      const [badProvider] = await eslint.lintText(
        [
          'import { createContext, type ReactNode } from "react"',
          "const Ctx = createContext(0)",
          "export function BadProvider({ children }: { readonly children: ReactNode }) {",
          '  return <Ctx value={1}><div className="p-2">{children}</div></Ctx>',
          "}",
          "",
        ].join("\n"),
        {
          filePath: path.join(
            ROOT_DIR,
            "registry/core/providers/bad-provider.tsx",
          ),
        },
      )
      const providerSyntaxHits = (badProvider?.messages ?? []).filter(
        (m) => m.ruleId === "no-restricted-syntax",
      )
      expect(providerSyntaxHits.length).toBeGreaterThanOrEqual(2)
      expect(
        providerSyntaxHits.some((m) => m.message.includes("[core-purity-c2]")),
      ).toBe(true)

      const [cleanProvider] = await eslint.lintText(
        [
          'import { createContext, type ReactNode } from "react"',
          "const Ctx = createContext(0)",
          "export function CleanProvider({ children }: { readonly children: ReactNode }) {",
          "  return <Ctx value={1}>{children}</Ctx>",
          "}",
          "",
        ].join("\n"),
        {
          filePath: path.join(
            ROOT_DIR,
            "registry/core/providers/clean-provider.tsx",
          ),
        },
      )
      expect(
        (cleanProvider?.messages ?? []).filter(
          (m) =>
            m.ruleId === "no-restricted-syntax" ||
            m.ruleId === "no-restricted-imports",
        ),
      ).toEqual([])
    },
  )

  it("enforces Rule C2: bans Tailwind utilities and provider intrinsic JSX/className/style while allowing CSS media queries such as (hover: hover)", () => {
    const badStrings = [
      'export const A = "before:bg-muted data-[open]:opacity-100"',
      'export const B = "pointer-events-none absolute inset-0"',
      'export const C = "[transform:translate3d(0,0,0)]"',
      'export const D = "shadow-sm"',
      'export const E = "hover:bg-accent"',
      'export const F = "flex items-center justify-between gap-2"',
      'export const G = "grid grid-cols-2 p-4 text-sm font-medium"',
      'export const H = "relative overflow-hidden min-w-0 h-4"',
      'export const I = "gap-2"',
      'export const J = "inset-0"',
      'export const K = "overflow-hidden"',
      'export const L = "items-center"',
    ].join("\n")
    const stringErrors = inspectRegistrySourceFile(
      badStrings,
      "registry/core/lib/navigation/bad-style.ts",
    ).errors
    expect(stringErrors).toHaveLength(12)
    expect(stringErrors.every((e) => e.includes("[core-purity-c2]"))).toBe(true)

    // Media queries, selectors, single CSS keywords, and dev warnings must NOT false-positive
    const safeStrings = [
      'const Q1 = "(hover: hover) and (pointer: fine)"',
      'const Q2 = "(any-hover: hover)"',
      'const SEL = \'[data-slot="navbar-link"]:not([aria-disabled="true"])\'',
      'const CSS_KW = ["flex", "relative", "absolute", "hidden", "grid"]',
      'const DOMAIN = "nav-indicator-active"',
      'warnDevOnce(set, "k", "Do not pass hover:bg-accent here")',
      "export { Q1, Q2, SEL, CSS_KW, DOMAIN }",
    ].join("\n")
    expect(
      inspectRegistrySourceFile(
        safeStrings,
        "registry/core/hooks/use-input-capability.ts",
      ).errors,
    ).toEqual([])

    // Member-expression lowercase providers (<ctx.Provider>) are component references, not intrinsic DOM tags
    const memberProviderSource = [
      'import { createContext, type ReactNode } from "react"',
      "const ctx = createContext(0)",
      "export function P({ children }: { readonly children: ReactNode }) {",
      "  return <ctx.Provider value={1}>{children}</ctx.Provider>",
      "}",
    ].join("\n")
    expect(
      inspectRegistrySourceFile(
        memberProviderSource,
        "registry/core/providers/member-provider.tsx",
      ).errors,
    ).toEqual([])

    // Namespaced intrinsic SVG/XML tags (<svg:path />) are still rejected
    const namespacedErrors = inspectRegistrySourceFile(
      "export function BadSvg() { return <svg:path /> }\n",
      "registry/core/providers/bad-svg.tsx",
    ).errors
    expect(namespacedErrors).toHaveLength(1)
    expect(namespacedErrors[0]).toContain("[core-purity-c2]")

    // Headless core provider JSX checks: hoisted intrinsic JSX, direct + spread className/style, computed keys, shadowing, cross-function, duplicates
    const providerSource = [
      'const CLASS_KEY = "className" as const',
      'const BAD_SPREAD = ({ [CLASS_KEY]: "foo", style: { color: "red" } }) satisfies Record<string, unknown>',
      "const HOISTED = <div />",
      "function badProvider() {",
      '  const a = <Ctx className="x" />',
      "  const b = <Ctx {...BAD_SPREAD} />",
      "  return <Ctx>{HOISTED}{a}{b}</Ctx>",
      "}",
      "function shadowedSafe(BAD_SPREAD: Record<string, unknown>) {",
      "  return <Ctx {...BAD_SPREAD} />",
      "}",
      "function isolatedFn() {",
      '  const LOCAL_OBJ = { value: "ok" }',
      "  return <Ctx {...LOCAL_OBJ} />",
      "}",
      "export { badProvider, shadowedSafe, isolatedFn }",
    ].join("\n")
    const providerErrors = inspectRegistrySourceFile(
      providerSource,
      "registry/core/providers/responsive-provider.tsx",
    ).errors
    // Expect: HOISTED <div />, direct className="x", spread className, spread style (shadowedSafe + isolatedFn clean)
    expect(providerErrors).toHaveLength(4)
    expect(providerErrors.every((e) => e.includes("[core-purity-c2]"))).toBe(
      true,
    )

    // 2+-level member chains in headless core provider JSX spreads & destructuring
    const nestedProviderSource = [
      'const KEYS = { nested: { cls: "className", sty: "style" } } as const',
      'const CFG = { nested: { props: { [KEYS.nested.cls]: "foo", [KEYS.nested.sty]: { opacity: 1 } } } } as const',
      "const { props } = CFG.nested",
      "const HOISTED = <Ctx {...CFG.nested.props} />",
      "export function Bad() {",
      "  return <Ctx>{HOISTED}<Ctx {...props} /></Ctx>",
      "}",
      "export function Shadowed(CFG: Record<string, any>, props: Record<string, unknown>) {",
      "  return <Ctx><Ctx {...CFG.nested.props} /><Ctx {...props} /></Ctx>",
      "}",
    ].join("\n")
    const nestedProviderErrors = inspectRegistrySourceFile(
      nestedProviderSource,
      "registry/core/providers/nested-provider.tsx",
    ).errors
    // Expect: HOISTED (className + style) + <Ctx {...props} /> (className + style) = 4
    expect(nestedProviderErrors).toHaveLength(4)
    expect(
      nestedProviderErrors.every((e) => e.includes("[core-purity-c2]")),
    ).toBe(true)
  })

  it("enforces Rule C3: bans all nine Google Stitch @theme/:root prefixes and bare var(--spacing) while allowing fallback spacing and domain CSS vars", () => {
    const allNinePrefixes = [
      "--color-primary",
      "--font-sans",
      "--text-sm",
      "--leading-tight",
      "--tracking-wide",
      "--font-weight-bold",
      "--radius-md",
      "--spacing-4",
      "--rounded-lg",
    ]
    const nineSource = allNinePrefixes
      .map((prefix, idx) => `export const P${idx} = "${prefix}"`)
      .join("\n")
    const nineErrors = inspectRegistrySourceFile(
      nineSource,
      "registry/core/lib/bad-stitch-nine.ts",
    ).errors
    expect(nineErrors).toHaveLength(9)
    expect(nineErrors.every((e) => e.includes("[core-purity-c3]"))).toBe(true)

    const badVars = [
      'const TOKEN = ("--color-primary" as string) satisfies string',
      'const RAD = "--radius-md"',
      "function writeBad(el: HTMLElement) {",
      '  el.style.setProperty(TOKEN, "#000")',
      '  el.style["setProperty"](RAD, "4px")',
      '  el.style.setProperty("--spacing-4", "1rem")',
      "}",
      "function writeShadowed(el: HTMLElement, TOKEN: string) {",
      '  el.style.setProperty(TOKEN, "1px")',
      "}",
      "function otherFn(el: HTMLElement) {",
      '  const LOCAL = "--nav-indicator-x"',
      '  el.style.setProperty(LOCAL, "12px")',
      "}",
      'export const RAW_ROOT = ":root { --spacing: 0.25rem; }"',
      "export const S1 = `calc(var(--spacing) * ${14})`",
      'export const S2 = "calc(var(--spacing) * 2)"',
      "export { writeBad, writeShadowed, otherFn }",
    ].join("\n")
    const c3Errors = inspectRegistrySourceFile(
      badVars,
      "registry/core/lib/navigation/bad-tokens.ts",
    ).errors
    // 3 setProperty Stitch violations + 1 raw :root --spacing decl + 2 bare var(--spacing) violations
    expect(c3Errors).toHaveLength(6)
    expect(c3Errors.every((e) => e.includes("[core-purity-c3]"))).toBe(true)

    const cleanVars = [
      'const X = "--nav-indicator-x"',
      'const O = "--responsive-overlay-bottom-inset"',
      "const W = `calc(var(--spacing, 0.25rem) * ${14})`",
      'const BP = getComputedStyle(document.documentElement).getPropertyValue("--breakpoint-md")',
      'el.style.setProperty(X, "10px")',
      "export { X, O, W, BP }",
    ].join("\n")
    expect(
      inspectRegistrySourceFile(
        cleanVars,
        "registry/core/lib/navigation/clean-tokens.ts",
      ).errors,
    ).toEqual([])
  })

  it("enforces Rule C3 manifest purity and cross-target isolation across core and style targets", () => {
    // Core manifest claiming a target file or declaring css / cssVars is rejected
    const badCoreManifestErrors = validateCoreManifestPurity(
      {
        name: "bad-core",
        type: "registry:hook",
        files: [
          { path: "registry/core/hooks/bad-core.ts", type: "registry:hook" },
          {
            path: "registry/shadcn/ui/overlays/alert-drawer.tsx",
            type: "registry:ui",
          },
        ],
        css: { "[data-x]": { display: "none" } },
        cssVars: { theme: { "--foo": "1" } },
      },
      "registry/core/hooks/bad-core.manifest.json",
    )
    expect(badCoreManifestErrors).toHaveLength(3)
    expect(
      badCoreManifestErrors.every((e) => e.includes("[core-purity-c3]")),
    ).toBe(true)

    // Clean core manifest claiming core/lib + core/hooks + core/providers passes
    expect(
      validateCoreManifestPurity(
        {
          name: "use-responsive-surface",
          type: "registry:hook",
          files: [
            {
              path: "registry/core/lib/runtime/responsive-config-context.ts",
              type: "registry:lib",
              target: "@lib/responsive-config-context.ts",
            },
            {
              path: "registry/core/hooks/use-responsive-surface.ts",
              type: "registry:hook",
            },
            {
              path: "registry/core/providers/responsive-provider.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/responsive-provider.tsx",
            },
          ],
        },
        "registry/core/hooks/use-responsive-surface.manifest.json",
      ),
    ).toEqual([])

    // Style target manifest may claim core files and its own target files, but NOT sibling target files
    expect(
      validateCoreManifestPurity(
        {
          name: "responsive-overlay",
          type: "registry:ui",
          files: [
            {
              path: "registry/core/lib/responsive-overlay-helpers.ts",
              type: "registry:lib",
            },
            {
              path: "registry/shadcn/ui/foundation/responsive-overlay.tsx",
              type: "registry:ui",
            },
          ],
          css: { "[data-slot]": { display: "none" } },
        },
        "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
      ),
    ).toEqual([])

    const crossTargetClaimErrors = validateCoreManifestPurity(
      {
        name: "cross-claim",
        type: "registry:ui",
        files: [
          {
            path: "registry/tailwind/ui/overlays/tw-dialog.tsx",
            type: "registry:ui",
          },
        ],
      },
      "registry/shadcn/ui/overlays/cross-claim.manifest.json",
    )
    expect(crossTargetClaimErrors).toHaveLength(1)
    expect(crossTargetClaimErrors[0]).toContain("[core-purity-c3]")

    // Cross-target dependency and source-import isolation
    const isolationErrors = validateCrossTargetIsolation([
      {
        relPath: "registry/core/hooks/core-hook.manifest.json",
        item: {
          name: "core-hook",
          type: "registry:hook",
          registryDependencies: [
            "dialog",
            "Jbmanllr/shadcn-extended/shadcn-comp",
          ],
          files: [
            {
              path: "registry/core/hooks/core-hook.ts",
              content: "export const h = 1\n",
            },
          ],
        },
      },
      {
        relPath: "registry/shadcn/ui/overlays/shadcn-comp.manifest.json",
        item: {
          name: "shadcn-comp",
          type: "registry:ui",
          registryDependencies: [
            "Jbmanllr/shadcn-extended/core-hook",
            "Jbmanllr/shadcn-extended/tw-comp",
          ],
          files: [
            {
              path: "registry/shadcn/ui/overlays/shadcn-comp.tsx",
              content:
                'import { TwComp } from "@/components/ui/shadcn-extended/tw-comp"\nexport { TwComp }\n',
            },
          ],
        },
      },
      {
        relPath: "registry/tailwind/ui/overlays/tw-comp.manifest.json",
        item: {
          name: "tw-comp",
          type: "registry:ui",
          registryDependencies: ["Jbmanllr/shadcn-extended/core-hook"],
          files: [
            {
              path: "registry/tailwind/ui/overlays/tw-comp.tsx",
              content: "export const TwComp = () => null\n",
            },
          ],
        },
      },
    ])
    // Expect: core->host ("dialog"), core->shadcn ("shadcn-comp"), shadcn->tailwind regDep ("tw-comp"), shadcn->tailwind source import ("@/components/ui/shadcn-extended/tw-comp")
    expect(isolationErrors).toHaveLength(4)
    expect(isolationErrors.every((e) => e.includes("[core-purity-c3]"))).toBe(
      true,
    )

    // Shared consumer alias across sibling Style Targets: intra-target imports pass,
    // while a third target importing the shared alias fails deterministically.
    const sharedAliasEntries = [
      {
        relPath: "registry/shadcn/ui/foundation/shared-overlay.manifest.json",
        item: {
          name: "shadcn-shared-overlay",
          type: "registry:ui",
          files: [
            {
              path: "registry/shadcn/ui/foundation/shared-overlay.tsx",
              content: "export const SharedOverlay = () => null\n",
            },
          ],
        },
      },
      {
        relPath: "registry/tailwind/ui/foundation/shared-overlay.manifest.json",
        item: {
          name: "tw-shared-overlay",
          type: "registry:ui",
          files: [
            {
              path: "registry/tailwind/ui/foundation/shared-overlay.tsx",
              content: "export const SharedOverlay = () => null\n",
            },
          ],
        },
      },
      {
        relPath: "registry/shadcn/ui/overlays/shadcn-dialog.manifest.json",
        item: {
          name: "shadcn-dialog",
          type: "registry:ui",
          files: [
            {
              path: "registry/shadcn/ui/overlays/shadcn-dialog.tsx",
              content:
                'import { SharedOverlay } from "@/components/ui/shadcn-extended/shared-overlay"\nexport { SharedOverlay }\n',
            },
          ],
        },
      },
      {
        relPath: "registry/tailwind/ui/overlays/tw-dialog.manifest.json",
        item: {
          name: "tw-dialog",
          type: "registry:ui",
          files: [
            {
              path: "registry/tailwind/ui/overlays/tw-dialog.tsx",
              content:
                'import { SharedOverlay } from "@/components/ui/shadcn-extended/shared-overlay"\nexport { SharedOverlay }\n',
            },
          ],
        },
      },
    ]
    expect(validateCrossTargetIsolation(sharedAliasEntries)).toEqual([])

    const thirdTargetCrossErrors = validateCrossTargetIsolation([
      ...[...sharedAliasEntries].reverse(),
      {
        relPath: "registry/css/ui/overlays/css-dialog.manifest.json",
        item: {
          name: "css-dialog",
          type: "registry:ui",
          files: [
            {
              path: "registry/css/ui/overlays/css-dialog.tsx",
              content:
                'import { SharedOverlay } from "@/components/ui/shadcn-extended/shared-overlay"\nexport { SharedOverlay }\n',
            },
          ],
        },
      },
    ])
    expect(thirdTargetCrossErrors).toHaveLength(1)
    expect(thirdTargetCrossErrors[0]).toContain("[core-purity-c3]")
    expect(thirdTargetCrossErrors[0]).toContain('"css"')
    expect(thirdTargetCrossErrors[0]).toContain(
      '"@/components/ui/shadcn-extended/shared-overlay"',
    )
    expect(thirdTargetCrossErrors[0]).toContain('"shadcn", "tailwind"')

    // External HTTP(S) URLs in checked-in manifests are forbidden in both Core and Style Targets
    const externalUrlErrors = validateCrossTargetIsolation([
      {
        relPath: "registry/core/hooks/url-core.manifest.json",
        item: {
          name: "url-core",
          type: "registry:hook",
          registryDependencies: [
            "https://evil.example/r/responsive-engine.json",
          ],
          files: [],
        },
      },
      {
        relPath: "registry/shadcn/ui/overlays/url-ui.manifest.json",
        item: {
          name: "url-ui",
          type: "registry:ui",
          registryDependencies: ["http://evil.example/r/dialog.json"],
          files: [],
        },
      },
    ])
    expect(externalUrlErrors).toHaveLength(2)
    expect(externalUrlErrors.every((e) => e.includes("[core-purity-c3]"))).toBe(
      true,
    )
  })

  it("maps core provider consumer aliases, requires @ui target in manifest coverage, and enforces core/providers layer rules", () => {
    expect(
      registryPathToConsumerAlias(
        "registry/core/providers/responsive-provider.tsx",
      ),
    ).toBe("@/components/ui/shadcn-extended/responsive-provider")
    expect(
      registryPathToConsumerAlias("registry/core/lib/responsive-engine.ts"),
    ).toBe("@/lib/responsive-engine")
    expect(
      registryPathToConsumerAlias(
        "registry/core/hooks/use-responsive-surface.ts",
      ),
    ).toBe("@/hooks/use-responsive-surface")
    expect(
      registryPathToConsumerAlias(
        "registry/shadcn/ui/overlays/alert-drawer.tsx",
      ),
    ).toBe("@/components/ui/shadcn-extended/alert-drawer")
    expect(
      registryPathToConsumerAlias(
        "registry/shadcn/examples/overlays/alert-drawer-demo.tsx",
      ),
    ).toBe("@/components/alert-drawer-demo")
    expect(
      registryPathToConsumerAlias("registry/base/lib/responsive-engine.ts"),
    ).toBeNull()

    // Layer rules for core/providers and shadcn/ui importing core providers
    expect(
      validateLayerImport(
        "registry/core/providers/responsive-provider.tsx",
        "@/lib/responsive-engine",
      ),
    ).toBeNull()
    expect(
      validateLayerImport(
        "registry/core/providers/responsive-provider.tsx",
        "@/hooks/use-input-capability",
      ),
    ).toBeNull()
    expect(
      validateLayerImport(
        "registry/core/providers/responsive-provider.tsx",
        "@/components/ui/dialog",
      ),
    ).toContain("Layer violation")
    expect(
      validateLayerImport(
        "registry/shadcn/ui/overlays/alert-drawer.tsx",
        "@/components/ui/shadcn-extended/responsive-provider",
      ),
    ).toBeNull()

    // Manifest files coverage requires @ui/shadcn-extended/<basename> target for registry/core/providers/*
    const providerFile = path.join(
      ROOT_DIR,
      "registry/core/providers/responsive-provider.tsx",
    )
    const hookManifest = path.join(
      ROOT_DIR,
      "registry/core/hooks/use-responsive-surface.manifest.json",
    )
    const missingTargetErrors = validateManifestFilesCoverage(
      [
        {
          category: "hooks",
          fullPath: hookManifest,
          item: {
            name: "use-responsive-surface",
            files: [
              {
                path: "registry/core/providers/responsive-provider.tsx",
                type: "registry:ui",
              },
            ],
          },
        },
      ],
      [hookManifest, providerFile],
      ROOT_DIR,
    )
    expect(
      missingTargetErrors.some((e) =>
        e.includes("@ui/shadcn-extended/responsive-provider.tsx"),
      ),
    ).toBe(true)

    const validTargetErrors = validateManifestFilesCoverage(
      [
        {
          category: "hooks",
          fullPath: hookManifest,
          item: {
            name: "use-responsive-surface",
            files: [
              {
                path: "registry/core/providers/responsive-provider.tsx",
                type: "registry:ui",
                target: "@ui/shadcn-extended/responsive-provider.tsx",
              },
            ],
          },
        },
      ],
      [hookManifest, providerFile],
      ROOT_DIR,
    )
    expect(validTargetErrors).toEqual([])
  })

  it("passes cleanly across every real core module in registry/core/{lib,hooks,providers}/", () => {
    const corePaths = [
      ...walkFiles(path.join(REGISTRY_CORE_DIR, "lib")),
      ...walkFiles(path.join(REGISTRY_CORE_DIR, "hooks")),
      ...walkFiles(path.join(REGISTRY_CORE_DIR, "providers")),
    ].filter((p) => SOURCE_EXTENSIONS_RE.test(path.basename(p)))

    expect(corePaths.length).toBeGreaterThanOrEqual(40)
    const allErrors: string[] = []
    for (const fullPath of corePaths) {
      const rel = toPosixPath(path.relative(ROOT_DIR, fullPath))
      const src = fs.readFileSync(fullPath, "utf8")
      allErrors.push(...inspectRegistrySourceFile(src, rel).errors)
    }
    expect(allErrors).toEqual([])
  })

  it("enforces Brick 1 capability isolation: adaptive has 0 Input Capability / UI deps and by-input has 0 responsive-engine / Breakpoint / UI deps", () => {
    const assembled = assembleRegistryObject()
    const itemsByName = new Map(
      assembled.items.map((item) => [String(item.name), item] as const),
    )

    expect(
      validateCapabilityIsolation(itemsByName, {
        rootDir: ROOT_DIR,
        strictRuleKeys: true,
      }),
    ).toEqual([])

    const adaptiveGraph = resolveTransitiveRegistryGraph(
      "adaptive",
      itemsByName,
      ROOT_DIR,
    )
    expect(adaptiveGraph.found).toBe(true)
    expect(
      adaptiveGraph.registryDependencies.has("use-responsive-surface"),
    ).toBe(true)
    for (const forbidden of [
      "use-input-capability",
      "responsive-overlay",
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ]) {
      expect(adaptiveGraph.registryDependencies.has(forbidden)).toBe(false)
    }

    const byInputGraph = resolveTransitiveRegistryGraph(
      "by-input",
      itemsByName,
      ROOT_DIR,
    )
    expect(byInputGraph.found).toBe(true)
    expect(byInputGraph.registryDependencies.has("use-input-capability")).toBe(
      true,
    )
    for (const forbidden of [
      "responsive-engine",
      "use-responsive-surface",
      "responsive-overlay",
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ]) {
      expect(byInputGraph.registryDependencies.has(forbidden)).toBe(false)
    }

    const stagedValueGraph = resolveTransitiveRegistryGraph(
      "use-staged-value",
      itemsByName,
      ROOT_DIR,
    )
    expect(stagedValueGraph.found).toBe(true)
    expect(Array.from(stagedValueGraph.registryDependencies)).toEqual([])
    expect(Array.from(stagedValueGraph.transitiveDependencies)).toEqual([
      "react",
    ])

    // Negative controls: poisoned adaptive / by-input / use-staged-value graphs must fail loud
    const poisoned = [
      {
        name: "adaptive",
        type: "registry:ui",
        dependencies: ["cn"],
        registryDependencies: [
          "Jbmanllr/shadcn-extended/use-input-capability",
          "dialog",
          "drawer",
        ],
        files: [],
      },
      {
        name: "by-input",
        type: "registry:ui",
        dependencies: ["@base-ui/react"],
        registryDependencies: [
          "Jbmanllr/shadcn-extended/responsive-engine",
          "Jbmanllr/shadcn-extended/use-responsive-surface",
          "sheet",
        ],
        files: [],
      },
      {
        name: "use-staged-value",
        type: "registry:hook",
        dependencies: ["cn", "@base-ui/react"],
        registryDependencies: [
          "drawer",
          "Jbmanllr/shadcn-extended/react-utils",
        ],
        files: [],
      },
    ]
    const errors = validateCapabilityIsolation(poisoned)
    for (const token of ["use-input-capability", "dialog", "drawer", "cn"]) {
      expect(
        errors.some((e) => e.includes('"adaptive"') && e.includes(token)),
        `Expected adaptive isolation violation for ${token}`,
      ).toBe(true)
    }
    for (const token of [
      "responsive-engine",
      "use-responsive-surface",
      "sheet",
      "@base-ui/react",
    ]) {
      expect(
        errors.some((e) => e.includes('"by-input"') && e.includes(token)),
        `Expected by-input isolation violation for ${token}`,
      ).toBe(true)
    }
    for (const token of ["cn", "@base-ui/react", "drawer", "react-utils"]) {
      expect(
        errors.some(
          (e) => e.includes('"use-staged-value"') && e.includes(token),
        ),
        `Expected use-staged-value isolation violation for ${token}`,
      ).toBe(true)
    }
  })

  it("bans react-dom imports in registry/core/** except the explicit use-bar-hiding.ts allowlist", () => {
    const flushSyncSource =
      'import { flushSync } from "react-dom"\nexport const run = flushSync\n'
    const clientSource =
      'import { createRoot } from "react-dom/client"\nexport const root = createRoot\n'

    expect(
      inspectRegistrySourceFile(
        flushSyncSource,
        "registry/core/hooks/navigation/use-bar-hiding.ts",
      ).errors.filter((e) => e.includes("[core-purity-c1]")),
    ).toEqual([])

    for (const disallowedPath of [
      "registry/core/lib/overlay/overlay-session.ts",
      "registry/core/hooks/use-adaptive-overlay.ts",
      "registry/core/providers/adaptive.tsx",
    ]) {
      const flushErrors = inspectRegistrySourceFile(
        flushSyncSource,
        disallowedPath,
      ).errors.filter((e) => e.includes("[core-purity-c1]"))
      expect(
        flushErrors.some((e) => e.includes("react-dom")),
        `Expected react-dom core-purity error in ${disallowedPath}`,
      ).toBe(true)

      const clientErrors = inspectRegistrySourceFile(
        clientSource,
        disallowedPath,
      ).errors.filter((e) => e.includes("[core-purity-c1]"))
      expect(
        clientErrors.some((e) => e.includes("react-dom/client")),
        `Expected react-dom/client core-purity error in ${disallowedPath}`,
      ).toBe(true)
    }
  })
})

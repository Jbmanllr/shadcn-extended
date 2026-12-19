import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { loadOverlayManifests } from "../../../setup/registry-test-helpers"

import {
  assembleRegistryObject,
  discoverManifestPaths,
} from "../../../../scripts/build-registry.mjs"
import {
  validateManifestDependencySync,
  validateManifestItemMetadata,
} from "../../../../scripts/check-registry-invariants.mjs"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  TIER1_CAPABILITY_ISOLATION_RULES,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { validateCoreManifestPurity } from "../../../../scripts/lib/invariants/core-purity-invariants.mjs"
import {
  validateManifestCssMirrorSync,
  validateSplitSurfaceCssGovernance,
} from "../../../../scripts/lib/invariants/manifest-css-governance.mjs"
import { renderRootLlmsTxt } from "../../../../scripts/lib/llms-catalog.mjs"
import {
  resolveTransitiveRegistryGraph,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"

const ADAPTIVE_OVERLAY_CSS_REL =
  "registry/shadcn/styles/adaptive-overlay-css.manifest.json"
describe("registry:style manifests & adaptive-overlay-css governance (#370)", () => {
  it("installs the adaptive rules with the multi-surface Drilldown demo only", () => {
    const items = new Map(
      assembleRegistryObject().items.map((item) => [String(item.name), item]),
    )
    const dependencies = (entry: string) =>
      resolveTransitiveRegistryGraph(entry, items, ROOT_DIR)
        .registryDependencies
    expect(dependencies("drilldown")).not.toContain("adaptive-overlay-css")
    expect(dependencies("drilldown-demo")).toContain("adaptive-overlay-css")
  })

  it("accepts zero-file functional-CSS registry:style manifests under registry/shadcn/ and rejects invalid shapes, core placement, theme selectors, and theme tokens", () => {
    const validStyleManifest = {
      name: "adaptive-overlay-css",
      type: "registry:style",
      title: "Adaptive Overlay CSS",
      description: "Functional CSS-only overlay rules.",
      css: {
        "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style]":
          {
            animation: "none",
            "animation-duration": "0s",
            "transition-duration": "0s",
          },
      },
      categories: ["overlay", "css"],
      docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
      meta: { base: "base", tier: 1 },
    }

    expect(
      validateManifestItemMetadata(
        validStyleManifest,
        ADAPTIVE_OVERLAY_CSS_REL,
      ),
    ).toEqual([])
    expect(
      validateManifestItemMetadata(
        { ...validStyleManifest, files: [] },
        ADAPTIVE_OVERLAY_CSS_REL,
      ),
    ).toEqual([])
    expect(
      validateCoreManifestPurity(validStyleManifest, ADAPTIVE_OVERLAY_CSS_REL),
    ).toEqual([])

    // Reject registry:style in registry/core/
    const coreStyleErrors = validateCoreManifestPurity(
      validStyleManifest,
      "registry/core/lib/adaptive-overlay-css.manifest.json",
    )
    expect(
      coreStyleErrors.some((err) => err.includes('type "registry:style"')),
    ).toBe(true)

    // Reject non-empty files on registry:style
    const withFilesErrors = validateManifestItemMetadata(
      {
        ...validStyleManifest,
        files: [
          {
            path: "registry/shadcn/ui/overlays/drawer-keyboard-shell.tsx",
            type: "registry:ui",
          },
        ],
      },
      ADAPTIVE_OVERLAY_CSS_REL,
    )
    expect(
      withFilesErrors.some((err) => /registry:style.*files/i.test(err)),
    ).toBe(true)

    // Reject missing or empty css on registry:style
    const emptyCssErrors = validateManifestItemMetadata(
      { ...validStyleManifest, css: {} },
      ADAPTIVE_OVERLAY_CSS_REL,
    )
    expect(emptyCssErrors.some((err) => /registry:style.*css/i.test(err))).toBe(
      true,
    )

    // Reject npm dependencies on registry:style once in validateManifestDependencySync (not duplicated in metadata validation)
    expect(
      validateManifestItemMetadata(
        { ...validStyleManifest, dependencies: ["@base-ui/react"] },
        ADAPTIVE_OVERLAY_CSS_REL,
      ),
    ).toEqual([])
    const npmDepErrors = validateManifestDependencySync([
      {
        ...validStyleManifest,
        dependencies: ["@base-ui/react"],
        devDependencies: ["tailwindcss"],
      },
    ])
    expect(npmDepErrors).toHaveLength(2)
    expect(
      npmDepErrors.some(
        (err) =>
          /registry:style.*npm dependency/i.test(err) &&
          err.includes("@base-ui/react"),
      ),
    ).toBe(true)
    expect(
      npmDepErrors.some(
        (err) =>
          /registry:style.*npm dependency/i.test(err) &&
          err.includes("tailwindcss"),
      ),
    ).toBe(true)

    // Reject theme selectors (:root, .dark) and non-functional palette/radius/@theme tokens
    const themePollutionErrors = validateManifestItemMetadata(
      {
        ...validStyleManifest,
        css: {
          ":root": { "--radius": "0.5rem" },
          ".dark": { "--background": "oklch(0.145 0 0)" },
          "@theme inline": { "--color-primary": "var(--primary)" },
          "[data-slot='dialog-content']": {
            "--primary": "oklch(0.2 0 0)",
            "--radius-lg": "1rem",
          },
        },
      },
      ADAPTIVE_OVERLAY_CSS_REL,
    )
    expect(themePollutionErrors.some((err) => err.includes(":root"))).toBe(true)
    expect(themePollutionErrors.some((err) => err.includes(".dark"))).toBe(true)
    expect(themePollutionErrors.some((err) => err.includes("@theme"))).toBe(
      true,
    )
    expect(themePollutionErrors.some((err) => err.includes("--radius"))).toBe(
      true,
    )
    expect(themePollutionErrors.some((err) => err.includes("--primary"))).toBe(
      true,
    )

    // Also ensure validateManifestCssMirrorSync rejects @theme and palette/radius tokens
    const mirrorThemeErrors = validateManifestCssMirrorSync(
      [
        {
          relPath: ADAPTIVE_OVERLAY_CSS_REL,
          item: {
            ...validStyleManifest,
            css: {
              "@theme inline": { "--color-primary": "var(--primary)" },
              '[data-slot="dialog-overlay"]': {
                "--radius-md": "0.5rem",
                "--background": "#fff",
              },
            },
          },
        },
      ],
      `@theme inline { --color-primary: var(--primary); } [data-slot="dialog-overlay"] { --radius-md: 0.5rem; --background: #fff; }`,
    )
    expect(mirrorThemeErrors.some((err) => err.includes("@theme"))).toBe(true)
    expect(mirrorThemeErrors.some((err) => err.includes("--radius-md"))).toBe(
      true,
    )
    expect(mirrorThemeErrors.some((err) => err.includes("--background"))).toBe(
      true,
    )
  })

  it("enforces registry:style dependency direction in validateManifestDependencySync while allowing UI items to depend on registry:style without TS imports", () => {
    const styleItem = {
      name: "adaptive-overlay-css",
      type: "registry:style",
      css: {
        "[data-adaptive-swapped][data-open]": { animation: "none" },
      },
    }
    const uiItem = {
      name: "sample-shell",
      type: "registry:ui",
      registryDependencies: ["Jbmanllr/shadcn-extended/adaptive-overlay-css"],
      files: [
        {
          path: "registry/shadcn/ui/overlays/sample-shell.tsx",
          type: "registry:ui",
          content: "export function SampleShell() { return null }",
        },
      ],
    }

    // Valid: UI item depends on registry:style without TS import
    expect(
      validateManifestDependencySync([styleItem, uiItem], {
        stockUiNames: new Set(["drawer", "dialog", "sheet"]),
      }),
    ).toEqual([])

    // Invalid: registry:lib or registry:hook depends on registry:style
    const coreDepErrors = validateManifestDependencySync(
      [
        styleItem,
        {
          name: "bad-lib",
          type: "registry:lib",
          registryDependencies: [
            "Jbmanllr/shadcn-extended/adaptive-overlay-css",
          ],
          files: [
            {
              path: "registry/core/lib/bad-lib.ts",
              content: "export const x = 1",
            },
          ],
        },
        {
          name: "bad-hook",
          type: "registry:hook",
          registryDependencies: [
            "Jbmanllr/shadcn-extended/adaptive-overlay-css",
          ],
          files: [
            {
              path: "registry/core/hooks/bad-hook.ts",
              content: "export function useBad() { return 1 }",
            },
          ],
        },
      ],
      { stockUiNames: new Set(["drawer", "dialog", "sheet"]) },
    )
    expect(
      coreDepErrors.some(
        (err) => err.includes("bad-lib") && err.includes("registry:style"),
      ),
    ).toBe(true)
    expect(
      coreDepErrors.some(
        (err) => err.includes("bad-hook") && err.includes("registry:style"),
      ),
    ).toBe(true)

    // Invalid: registry:style depends on host UI, internal UI/hook/lib, or npm packages
    const badStyleDeps = validateManifestDependencySync(
      [
        {
          name: "bad-style",
          type: "registry:style",
          dependencies: ["react"],
          registryDependencies: [
            "drawer",
            "Jbmanllr/shadcn-extended/sample-shell",
          ],
          css: { "[data-x]": { display: "none" } },
        },
        uiItem,
        styleItem,
      ],
      { stockUiNames: new Set(["drawer", "dialog", "sheet"]) },
    )
    expect(
      badStyleDeps.some(
        (err) => err.includes("bad-style") && err.includes("drawer"),
      ),
    ).toBe(true)
    expect(
      badStyleDeps.some(
        (err) => err.includes("bad-style") && err.includes("sample-shell"),
      ),
    ).toBe(true)
    expect(
      badStyleDeps.some(
        (err) => err.includes("bad-style") && err.includes("react"),
      ),
    ).toBe(true)
  })

  it("discovers adaptive-overlay-css, owns all 4 shared functional CSS rule groups, deduplicates drawer-keyboard-shell, and mirrors src/index.css & apps/docs/src/app.css", () => {
    const discovered = discoverManifestPaths()
    expect(
      discovered.some(
        (entry) =>
          entry.category === "styles" &&
          entry.fullPath.endsWith("adaptive-overlay-css.manifest.json"),
      ),
    ).toBe(true)

    const {
      adaptiveOverlayCssManifest,
      drawerKeyboardShellManifest,
      alertDrawerOverlayManifest,
      entries: overlayManifestEntries,
    } = loadOverlayManifests()
    const indexCssSource = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const docsAppCssSource = fs.readFileSync(
      path.join(ROOT_DIR, "apps/docs/src/app.css"),
      "utf8",
    )

    // adaptive-overlay-css manifest shape
    expect(adaptiveOverlayCssManifest.name).toBe("adaptive-overlay-css")
    expect(adaptiveOverlayCssManifest.type).toBe("registry:style")
    expect(adaptiveOverlayCssManifest.files ?? []).toEqual([])
    expect(adaptiveOverlayCssManifest.dependencies ?? []).toEqual([])
    expect(adaptiveOverlayCssManifest.registryDependencies ?? []).toEqual([])

    // drawer-keyboard-shell depends on adaptive-overlay-css and keeps ONLY Drawer ending-style CSS
    expect(drawerKeyboardShellManifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/adaptive-overlay-css",
    )
    expect(
      Object.keys(
        (drawerKeyboardShellManifest.css ?? {}) as Record<string, unknown>,
      ),
    ).toEqual(['[data-slot="drawer-popup"][data-ending-style]'])

    // alert-drawer depends on drawer-keyboard-shell and owns ONLY alert-dialog-overlay reduced-motion CSS
    expect(alertDrawerOverlayManifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/drawer-keyboard-shell",
    )
    expect(
      Object.keys(
        (alertDrawerOverlayManifest.css ?? {}) as Record<string, unknown>,
      ),
    ).toEqual(["@media (prefers-reduced-motion: reduce)"])

    // Positive governance + mirror parity
    const inputs = {
      adaptiveOverlayCssManifest,
      drawerKeyboardShellManifest,
      alertDrawerOverlayManifest,
      indexCssSource,
    }
    expect(validateSplitSurfaceCssGovernance(inputs)).toEqual([])
    expect(
      validateManifestCssMirrorSync(overlayManifestEntries, indexCssSource),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(
        [
          {
            relPath: ADAPTIVE_OVERLAY_CSS_REL,
            item: adaptiveOverlayCssManifest,
          },
        ],
        docsAppCssSource,
        { indexCssPath: "apps/docs/src/app.css" },
      ),
    ).toEqual([])

    // Negative controls on adaptive-overlay-css
    const emptyStyleErrors = validateSplitSurfaceCssGovernance({
      ...inputs,
      adaptiveOverlayCssManifest: {
        ...adaptiveOverlayCssManifest,
        css: {},
      },
    })
    expect(emptyStyleErrors.some((e) => e.includes("dialog-overlay"))).toBe(
      true,
    )
    expect(emptyStyleErrors.some((e) => e.includes("sheet-overlay"))).toBe(true)
    expect(emptyStyleErrors.some((e) => e.includes("dialog-close"))).toBe(true)
    expect(emptyStyleErrors.some((e) => e.includes("sheet-close"))).toBe(true)
    expect(
      emptyStyleErrors.some((e) =>
        e.includes("prefers-reduced-motion: reduce"),
      ),
    ).toBe(true)
    expect(
      emptyStyleErrors.some((e) => e.includes("[data-adaptive-swapped]")),
    ).toBe(true)

    // Negative control: adjacent '+' combinator on adaptive-overlay-css
    const adjacentErrors = validateSplitSurfaceCssGovernance({
      ...inputs,
      adaptiveOverlayCssManifest: {
        ...adaptiveOverlayCssManifest,
        css: {
          '[data-slot="dialog-overlay"]:has(+ [data-slot="dialog-content"][data-non-modal])':
            { display: "none" },
        },
      },
    })
    expect(adjacentErrors.some((e) => e.includes("adjacent sibling '+'"))).toBe(
      true,
    )

    // Negative control: missing adaptive-overlay-css manifest
    const missingStyleErrors = validateSplitSurfaceCssGovernance({
      ...inputs,
      adaptiveOverlayCssManifest: undefined,
    })
    expect(
      missingStyleErrors.some((e) =>
        e.includes("adaptive-overlay-css.manifest.json"),
      ),
    ).toBe(true)

    // Negative control: drawer-keyboard-shell missing dependency on adaptive-overlay-css
    const missingDepErrors = validateSplitSurfaceCssGovernance({
      ...inputs,
      drawerKeyboardShellManifest: {
        ...drawerKeyboardShellManifest,
        registryDependencies: [
          "drawer",
          "Jbmanllr/shadcn-extended/runtime-primitives",
        ],
      },
    })
    expect(
      missingDepErrors.some((e) => e.includes("adaptive-overlay-css")),
    ).toBe(true)

    // Negative control: drawer-keyboard-shell duplicating Dialog/Sheet/[data-adaptive-swapped] rules
    const duplicateCssErrors = validateSplitSurfaceCssGovernance({
      ...inputs,
      drawerKeyboardShellManifest: {
        ...drawerKeyboardShellManifest,
        css: {
          ...(drawerKeyboardShellManifest.css as Record<string, unknown>),
          "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style]":
            {
              animation: "none",
              "animation-duration": "0s",
              "transition-duration": "0s",
            },
        },
      },
    })
    expect(duplicateCssErrors.some((e) => /duplicate/i.test(e))).toBe(true)

    // Negative control: alert-drawer missing drawer-keyboard-shell or duplicating [data-adaptive-swapped]
    const alertMissingDepErrors = validateSplitSurfaceCssGovernance({
      ...inputs,
      alertDrawerOverlayManifest: {
        ...alertDrawerOverlayManifest,
        registryDependencies: ["button", "drawer"],
      },
    })
    expect(
      alertMissingDepErrors.some((e) => e.includes("drawer-keyboard-shell")),
    ).toBe(true)

    const alertDuplicateCssErrors = validateSplitSurfaceCssGovernance({
      ...inputs,
      alertDrawerOverlayManifest: {
        ...alertDrawerOverlayManifest,
        css: {
          ...(alertDrawerOverlayManifest.css as Record<string, unknown>),
          "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style]":
            {
              animation: "none",
              "animation-duration": "0s",
              "transition-duration": "0s",
            },
        },
      },
    })
    expect(alertDuplicateCssErrors.some((e) => /duplicate/i.test(e))).toBe(true)
  })

  it("enforces strict zero-Drawer, zero-React, zero-UI capability isolation on adaptive-overlay-css and indexes it in llms.txt", () => {
    expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty(
      "adaptive-overlay-css",
    )
    expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(
      "adaptive-overlay-css",
    )

    const assembled = assembleRegistryObject()
    const itemsByName = new Map(
      assembled.items.map((item) => [String(item.name), item]),
    )

    const graph = resolveTransitiveRegistryGraph(
      "adaptive-overlay-css",
      itemsByName,
      ROOT_DIR,
    )
    expect(graph.found).toBe(true)
    expect([...graph.registryDependencies]).toEqual([])
    expect([...graph.transitiveDependencies]).toEqual([])

    expect(
      validateCapabilityIsolation(itemsByName, {
        rootDir: ROOT_DIR,
        rules: {
          "adaptive-overlay-css":
            TIER1_CAPABILITY_ISOLATION_RULES["adaptive-overlay-css"],
          "drawer-keyboard-shell":
            TIER1_CAPABILITY_ISOLATION_RULES["drawer-keyboard-shell"],
          "alert-drawer": TIER1_CAPABILITY_ISOLATION_RULES["alert-drawer"],
        },
      }),
    ).toEqual([])

    // Negative control: adding drawer, react, or a UI dep to adaptive-overlay-css fails capability isolation
    const pollutedMap = new Map(itemsByName)
    pollutedMap.set("adaptive-overlay-css", {
      ...(itemsByName.get("adaptive-overlay-css") as Record<string, unknown>),
      dependencies: ["react", "@base-ui/react"],
      registryDependencies: ["drawer", "Jbmanllr/shadcn-extended/drilldown"],
    })
    const capErrors = validateCapabilityIsolation(pollutedMap, {
      rootDir: ROOT_DIR,
      rules: {
        "adaptive-overlay-css":
          TIER1_CAPABILITY_ISOLATION_RULES["adaptive-overlay-css"],
      },
    })
    expect(capErrors.some((err) => err.includes("drawer"))).toBe(true)
    expect(capErrors.some((err) => err.includes("react"))).toBe(true)
    expect(capErrors.some((err) => err.includes("drilldown"))).toBe(true)

    // llms.txt indexes adaptive-overlay-css under Tier 1
    const renderedLlms = renderRootLlmsTxt({ registry: assembled })
    expect(renderedLlms).toContain("`adaptive-overlay-css`")
    expect(renderedLlms).toContain("`registry:style`")
  })
})

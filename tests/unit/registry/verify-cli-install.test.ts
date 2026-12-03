import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  PRECUSTOMIZED_HOST_PRIMITIVES,
  buildIsolatedCapabilityFixtures,
  buildResponsiveHeaderNavigationMenuSmokeSource,
  buildResponsiveHeaderSmokeSource,
  collectTargetRegistryItems,
  createFixtureConfig,
  findUnrewrittenAliasImports,
  parseVerifyCliArgs,
  scaffoldPrecustomizedHostPrimitives,
  startLoopbackRegistryServer,
  verifyBuiltCapabilityIsolation,
} from "../../../scripts/verify-cli-install.mjs"

describe("verify-cli-install helpers", () => {
  it("discovers public overlays, standalone hooks, and runnable demos deterministically while excluding internal shared modules", () => {
    const registry = assembleRegistryObject()
    const targets = collectTargetRegistryItems(registry)

    expect(targets.overlays).toEqual(
      [...targets.overlays].sort((a, b) => a.localeCompare(b, "en")),
    )
    expect(targets.overlays).toEqual(
      expect.arrayContaining([
        "responsive-dialog",
        "responsive-dropdown-menu",
        "responsive-popover",
        "responsive-sheet",
        "faceted-filter",
        "responsive-combobox",
        "responsive-command",
        "responsive-context-menu",
        "responsive-date-picker",
        "responsive-date-range-picker",
        "responsive-faceted-filter",
        "responsive-filters",
        "responsive-select",
        "hybrid-tooltip",
        "responsive-action-bar",
        "responsive-alert-dialog",
        "responsive-breadcrumb",
        "responsive-header",
        "responsive-hover-card",
        "responsive-inspector",
        "responsive-menubar",
        "responsive-navigation-menu",
      ]),
    )
    expect(targets.overlays).toHaveLength(22)
    expect(targets.overlays).not.toContain("responsive-overlay")
    expect(targets.overlays).not.toContain("responsive-action-sheet")
    expect(targets.overlays).not.toContain("responsive-picker-frame")
    expect(targets.overlays).not.toContain("selection-commit")
    expect(targets.overlays).not.toContain("date-picker-base")

    expect(targets.hooks).toEqual([
      "use-async-facet-items",
      "use-input-capability",
      "use-nav-indicator",
      "use-responsive-surface",
      "use-scroll-state",
      "use-virtual-facet-list",
    ])
    expect(targets.demos).toEqual(
      [...targets.demos].sort((a, b) => a.localeCompare(b, "en")),
    )
    expect(targets.demos).toEqual(
      expect.arrayContaining([
        "responsive-dialog-demo",
        "responsive-dropdown-menu-demo",
        "responsive-popover-demo",
        "responsive-sheet-demo",
        "faceted-filter-demo",
        "responsive-combobox-demo",
        "responsive-command-demo",
        "responsive-context-menu-demo",
        "responsive-date-picker-demo",
        "responsive-date-range-picker-demo",
        "responsive-faceted-filter-demo",
        "responsive-filters-demo",
        "responsive-select-demo",
        "hybrid-tooltip-demo",
        "responsive-action-bar-demo",
        "responsive-alert-dialog-demo",
        "responsive-breadcrumb-demo",
        "responsive-header-demo",
        "responsive-hover-card-demo",
        "responsive-inspector-demo",
        "responsive-menubar-demo",
        "responsive-navigation-menu-demo",
      ]),
    )
    expect(targets.demos).toHaveLength(22)

    expect(targets.allTargetNames).toEqual([
      ...targets.overlays,
      ...targets.hooks,
      ...targets.demos,
    ])
    expect(targets.allTargetNames).toHaveLength(50)
  })

  it("supports optional --tier filtering and pre-customizes all host primitives wrapped by UI items across Tiers 1, 2, and 3", () => {
    const registry = assembleRegistryObject()
    const tier3Targets = collectTargetRegistryItems(registry, { tier: 3 })

    expect(tier3Targets.overlays).toEqual([
      "hybrid-tooltip",
      "responsive-action-bar",
      "responsive-alert-dialog",
      "responsive-breadcrumb",
      "responsive-header",
      "responsive-hover-card",
      "responsive-inspector",
      "responsive-menubar",
      "responsive-navigation-menu",
    ])
    expect(tier3Targets.hooks).toEqual([
      "use-nav-indicator",
      "use-scroll-state",
    ])
    expect(tier3Targets.demos).toEqual([
      "hybrid-tooltip-demo",
      "responsive-action-bar-demo",
      "responsive-alert-dialog-demo",
      "responsive-breadcrumb-demo",
      "responsive-header-demo",
      "responsive-hover-card-demo",
      "responsive-inspector-demo",
      "responsive-menubar-demo",
      "responsive-navigation-menu-demo",
    ])
    expect(tier3Targets.allTargetNames).toHaveLength(20)

    expect(parseVerifyCliArgs([])).toEqual({ mode: "t2", tier: undefined })
    expect(parseVerifyCliArgs(["--multi-style", "--tier", "3"])).toEqual({
      mode: "multi-style",
      tier: 3,
    })
    expect(parseVerifyCliArgs(["--tier=3"])).toEqual({
      mode: "t2",
      tier: 3,
    })

    expect(PRECUSTOMIZED_HOST_PRIMITIVES).toEqual([
      "accordion",
      "alert-dialog",
      "badge",
      "breadcrumb",
      "button",
      "calendar",
      "command",
      "context-menu",
      "dialog",
      "drawer",
      "dropdown-menu",
      "hover-card",
      "input",
      "input-group",
      "kbd",
      "menubar",
      "navigation-menu",
      "popover",
      "select",
      "separator",
      "sheet",
      "tooltip",
    ])
    expect(PRECUSTOMIZED_HOST_PRIMITIVES).toHaveLength(22)
  })

  it("loads built flat JSON artifacts and enforces capability isolation across loopback-rewritten URLs", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-built-isolation-"),
    )
    try {
      fs.writeFileSync(
        path.join(tmpDir, "hybrid-tooltip.json"),
        JSON.stringify({
          name: "hybrid-tooltip",
          dependencies: ["@base-ui/react", "cn"],
          registryDependencies: [
            "tooltip",
            "popover",
            "http://127.0.0.1:4321/r/use-input-capability.json",
          ],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "use-input-capability.json"),
        JSON.stringify({
          name: "use-input-capability",
          dependencies: [],
          registryDependencies: [
            "http://127.0.0.1:4321/r/input-capability-context.json",
          ],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "input-capability-context.json"),
        JSON.stringify({
          name: "input-capability-context",
          dependencies: [],
          registryDependencies: [],
          files: [],
        }),
        "utf8",
      )

      const builtMap = loadBuiltRegistryItemsMap(tmpDir)
      expect(validateCapabilityIsolation(builtMap)).toEqual([])
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("builds standard @/ and custom ~/ fixture configs without leaking @/ into ~/ tsconfig", () => {
    const standard = createFixtureConfig({
      style: "base-nova",
      aliasMode: "standard",
    })
    expect(standard.componentsJson.style).toBe("base-nova")
    expect(standard.componentsJson.aliases.ui).toBe("@/components/ui")
    expect(standard.tsconfigJson.compilerOptions.paths).toHaveProperty("@/*")

    const custom = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    })
    expect(custom.componentsJson.style).toBe("base-vega")
    expect(custom.componentsJson.aliases.ui).toBe("~/ui-kit/primitives")
    expect(custom.componentsJson.aliases.lib).toBe("~/shared")
    expect(custom.componentsJson.aliases.hooks).toBe("~/composables")
    expect(custom.tsconfigJson.compilerOptions.paths).toHaveProperty("~/*")
    expect(custom.tsconfigJson.compilerOptions.paths).not.toHaveProperty("@/*")
  })

  it("detects unrewritten @/ imports in custom-alias fixtures", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-alias-scan-"),
    )
    try {
      const srcDir = path.join(tmpDir, "src")
      fs.mkdirSync(srcDir, { recursive: true })
      fs.writeFileSync(
        path.join(srcDir, "good.tsx"),
        `import { Button } from "~/ui-kit/primitives/button"\nexport const x = Button\n`,
        "utf8",
      )
      fs.writeFileSync(
        path.join(srcDir, "bad.tsx"),
        `import { Drawer } from "@/components/ui/drawer"\nexport const y = Drawer\n`,
        "utf8",
      )

      const violations = findUnrewrittenAliasImports(srcDir, "@/")
      expect(violations).toEqual([
        { file: "bad.tsx", specifier: "@/components/ui/drawer" },
      ])
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("serves built flat registry JSON on an ephemeral 127.0.0.1 loopback server and returns 404 for unknown paths", async () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-loopback-"),
    )
    const server = await startLoopbackRegistryServer(tmpDir)
    try {
      expect(server.urlPrefix).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/r$/)

      fs.writeFileSync(
        path.join(tmpDir, "sample.json"),
        JSON.stringify({ name: "sample", ok: true }),
        "utf8",
      )

      const okRes = await fetch(`${server.urlPrefix}/sample.json`)
      expect(okRes.status).toBe(200)
      expect(await okRes.json()).toEqual({ name: "sample", ok: true })

      const missingRes = await fetch(`${server.urlPrefix}/missing.json`)
      expect(missingRes.status).toBe(404)
    } finally {
      await server.close()
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("scaffolds sentinels for all pre-customized host primitives including calendar, select, context-menu, drawer, badge, and pre-existing command", () => {
    expect(PRECUSTOMIZED_HOST_PRIMITIVES).toEqual(
      expect.arrayContaining([
        "badge",
        "calendar",
        "command",
        "context-menu",
        "drawer",
        "select",
      ]),
    )

    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-precustom-"),
    )
    try {
      const uiDir = path.join(tmpDir, "ui")
      const sentinels = scaffoldPrecustomizedHostPrimitives(uiDir)

      for (const primitive of PRECUSTOMIZED_HOST_PRIMITIVES) {
        const filePath = path.join(uiDir, `${primitive}.tsx`)
        expect(fs.existsSync(filePath), `Missing ${primitive}.tsx`).toBe(true)
        const expected = sentinels.get(filePath)
        expect(expected).toContain(
          `CUSTOM_HOST_${primitive.toUpperCase().replaceAll("-", "_")}_SENTINEL`,
        )
        expect(fs.readFileSync(filePath, "utf8")).toBe(expected)
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("verifies Tier 2 capability isolation on built flat registry JSONs and rejects transitive leaks", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-built-isolation-"),
    )
    try {
      fs.writeFileSync(
        path.join(tmpDir, "responsive-faceted-filter.json"),
        JSON.stringify({
          name: "responsive-faceted-filter",
          dependencies: ["@base-ui/react"],
          registryDependencies: [
            "badge",
            "http://127.0.0.1:4321/r/responsive-popover.json",
          ],
          files: [{ path: "ui/responsive-faceted-filter.tsx", content: "" }],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "responsive-command.json"),
        JSON.stringify({
          name: "responsive-command",
          dependencies: ["@base-ui/react"],
          registryDependencies: [
            "http://127.0.0.1:4321/r/responsive-dialog.json",
          ],
          files: [
            {
              path: "ui/responsive-command.tsx",
              content: `import { Autocomplete } from "@base-ui/react/autocomplete"\n`,
            },
          ],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "responsive-context-menu.json"),
        JSON.stringify({
          name: "responsive-context-menu",
          dependencies: ["@base-ui/react"],
          registryDependencies: ["context-menu"],
          files: [{ path: "ui/responsive-context-menu.tsx", content: "" }],
        }),
        "utf8",
      )

      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).not.toThrow()

      // Inject a transitive leak via loopback URL and embedded import.
      fs.writeFileSync(
        path.join(tmpDir, "responsive-popover.json"),
        JSON.stringify({
          name: "responsive-popover",
          dependencies: [],
          registryDependencies: [
            "http://127.0.0.1:4321/r/responsive-action-sheet.json",
          ],
          files: [],
        }),
        "utf8",
      )

      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /responsive-faceted-filter.*responsive-action-sheet/,
      )
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("enforces built-artifact capability isolation for standalone faceted-filter and opt-in facet hooks", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-built-faceted-isolation-"),
    )
    try {
      fs.writeFileSync(
        path.join(tmpDir, "facet-items.json"),
        JSON.stringify({
          name: "facet-items",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: [],
          files: [{ path: "lib/facet-items.ts", content: "" }],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "faceted-filter.json"),
        JSON.stringify({
          name: "faceted-filter",
          type: "registry:ui",
          dependencies: ["@base-ui/react", "cn", "lucide-react"],
          registryDependencies: [
            "popover",
            "badge",
            "button",
            "input-group",
            "separator",
            "http://127.0.0.1:4321/r/facet-items.json",
          ],
          files: [{ path: "ui/faceted-filter.tsx", content: "" }],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "use-async-facet-items.json"),
        JSON.stringify({
          name: "use-async-facet-items",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: ["http://127.0.0.1:4321/r/facet-items.json"],
          files: [{ path: "hooks/use-async-facet-items.ts", content: "" }],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "use-virtual-facet-list.json"),
        JSON.stringify({
          name: "use-virtual-facet-list",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: ["http://127.0.0.1:4321/r/facet-items.json"],
          files: [{ path: "hooks/use-virtual-facet-list.ts", content: "" }],
        }),
        "utf8",
      )

      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).not.toThrow()

      // Poison faceted-filter with an opt-in hook leak.
      fs.writeFileSync(
        path.join(tmpDir, "faceted-filter.json"),
        JSON.stringify({
          name: "faceted-filter",
          type: "registry:ui",
          dependencies: ["@base-ui/react", "cn", "lucide-react"],
          registryDependencies: [
            "popover",
            "http://127.0.0.1:4321/r/use-async-facet-items.json",
          ],
          files: [{ path: "ui/faceted-filter.tsx", content: "" }],
        }),
        "utf8",
      )
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /faceted-filter.*use-async-facet-items/,
      )

      // Restore faceted-filter and poison use-virtual-facet-list with a UI dependency.
      fs.writeFileSync(
        path.join(tmpDir, "faceted-filter.json"),
        JSON.stringify({
          name: "faceted-filter",
          type: "registry:ui",
          dependencies: ["@base-ui/react", "cn", "lucide-react"],
          registryDependencies: [
            "popover",
            "http://127.0.0.1:4321/r/facet-items.json",
          ],
          files: [{ path: "ui/faceted-filter.tsx", content: "" }],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "use-virtual-facet-list.json"),
        JSON.stringify({
          name: "use-virtual-facet-list",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: ["http://127.0.0.1:4321/r/faceted-filter.json"],
          files: [{ path: "hooks/use-virtual-facet-list.ts", content: "" }],
        }),
        "utf8",
      )
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /use-virtual-facet-list.*faceted-filter/,
      )
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("enforces built-artifact capability isolation for use-scroll-state, use-nav-indicator, responsive-header, and tightened responsive-navigation-menu", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-built-header-isolation-"),
    )
    try {
      const writeItem = (name: string, payload: Record<string, unknown>) => {
        fs.writeFileSync(
          path.join(tmpDir, `${name}.json`),
          JSON.stringify(payload),
          "utf8",
        )
      }

      writeItem("header-retraction-lock-context", {
        name: "header-retraction-lock-context",
        type: "registry:lib",
        dependencies: [],
        registryDependencies: [],
        files: [
          {
            path: "lib/header-retraction-lock-context.ts",
            content: 'import { createContext } from "react"\n',
          },
        ],
      })
      writeItem("use-scroll-state", {
        name: "use-scroll-state",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: [],
        files: [
          {
            path: "hooks/use-scroll-state.ts",
            content: 'import { useSyncExternalStore } from "react"\n',
          },
        ],
      })
      writeItem("use-nav-indicator", {
        name: "use-nav-indicator",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: [],
        files: [
          {
            path: "hooks/use-nav-indicator.ts",
            content: 'import { useEffect } from "react"\n',
          },
        ],
      })
      writeItem("responsive-engine", {
        name: "responsive-engine",
        type: "registry:lib",
        dependencies: [],
        registryDependencies: [],
        files: [],
      })
      writeItem("use-responsive-surface", {
        name: "use-responsive-surface",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: [
          "http://127.0.0.1:4321/r/responsive-engine.json",
        ],
        files: [],
      })
      writeItem("responsive-header", {
        name: "responsive-header",
        type: "registry:ui",
        dependencies: ["@base-ui/react", "cn"],
        registryDependencies: [
          "http://127.0.0.1:4321/r/responsive-engine.json",
          "http://127.0.0.1:4321/r/use-responsive-surface.json",
          "http://127.0.0.1:4321/r/use-scroll-state.json",
          "http://127.0.0.1:4321/r/header-retraction-lock-context.json",
          "http://127.0.0.1:4321/r/use-nav-indicator.json",
        ],
        files: [
          {
            path: "ui/responsive-header.tsx",
            content:
              'import { useRender } from "@base-ui/react/use-render"\nimport { cn } from "cn"\n',
          },
        ],
      })
      writeItem("responsive-navigation-menu", {
        name: "responsive-navigation-menu",
        type: "registry:ui",
        dependencies: ["@base-ui/react", "cn", "lucide-react"],
        registryDependencies: [
          "navigation-menu",
          "accordion",
          "drawer",
          "sheet",
          "http://127.0.0.1:4321/r/responsive-engine.json",
          "http://127.0.0.1:4321/r/header-retraction-lock-context.json",
          "http://127.0.0.1:4321/r/use-nav-indicator.json",
        ],
        files: [],
      })

      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).not.toThrow()

      // Poison use-scroll-state with a registry dependency.
      writeItem("use-scroll-state", {
        name: "use-scroll-state",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: [
          "http://127.0.0.1:4321/r/responsive-header.json",
        ],
        files: [],
      })
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /use-scroll-state.*responsive-header/,
      )

      // Restore use-scroll-state and poison use-nav-indicator with @base-ui/react.
      writeItem("use-scroll-state", {
        name: "use-scroll-state",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: [],
        files: [],
      })
      writeItem("use-nav-indicator", {
        name: "use-nav-indicator",
        type: "registry:hook",
        dependencies: ["@base-ui/react"],
        registryDependencies: [],
        files: [],
      })
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /use-nav-indicator.*@base-ui\/react/,
      )

      // Restore use-nav-indicator and poison responsive-header with drawer + icon package.
      writeItem("use-nav-indicator", {
        name: "use-nav-indicator",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: [],
        files: [],
      })
      writeItem("responsive-header", {
        name: "responsive-header",
        type: "registry:ui",
        dependencies: ["@base-ui/react", "cn", "lucide-react"],
        registryDependencies: ["drawer"],
        files: [],
      })
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /responsive-header.*drawer/,
      )

      // Restore responsive-header and poison responsive-navigation-menu with use-scroll-state.
      writeItem("responsive-header", {
        name: "responsive-header",
        type: "registry:ui",
        dependencies: ["@base-ui/react", "cn"],
        registryDependencies: [
          "http://127.0.0.1:4321/r/use-scroll-state.json",
          "http://127.0.0.1:4321/r/header-retraction-lock-context.json",
          "http://127.0.0.1:4321/r/use-nav-indicator.json",
        ],
        files: [],
      })
      writeItem("responsive-navigation-menu", {
        name: "responsive-navigation-menu",
        type: "registry:ui",
        dependencies: ["@base-ui/react", "cn", "lucide-react"],
        registryDependencies: ["http://127.0.0.1:4321/r/use-scroll-state.json"],
        files: [],
      })
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /responsive-navigation-menu.*use-scroll-state/,
      )
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("plans isolated and combined header/scroll/nav-indicator capability fixtures across @/, ~/, and base-nova/base-vega", () => {
    const targets = {
      overlays: ["responsive-header", "responsive-navigation-menu"],
      hooks: ["use-nav-indicator", "use-scroll-state"],
      demos: ["responsive-header-demo", "responsive-navigation-menu-demo"],
      allTargetNames: [
        "responsive-header",
        "responsive-navigation-menu",
        "use-nav-indicator",
        "use-scroll-state",
        "responsive-header-demo",
        "responsive-navigation-menu-demo",
      ],
    }

    const t2Fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
    })
    const t2ByName = new Map(
      t2Fixtures.map((fixture) => [fixture.name, fixture]),
    )

    for (const hookName of ["use-scroll-state", "use-nav-indicator"] as const) {
      for (const aliasMode of ["standard", "tilde"] as const) {
        const spec = t2ByName.get(`${hookName}-${aliasMode}`)
        expect(spec, `Missing ${hookName}-${aliasMode} fixture`).toBeDefined()
        expect(spec?.itemName).toBe(hookName)
        expect(spec?.itemKind).toBe("hook")
        expect(spec?.aliasMode).toBe(aliasMode)
        expect(spec?.includeBaseShadcnDeps).toBe(false)
        expect(spec?.forbiddenBasenames).toContain("utils.ts")
        expect(spec?.forbiddenBasenames).toContain("responsive-header.tsx")
        expect(spec?.forbidPackageJsonDeps).toEqual(
          expect.arrayContaining(["@base-ui/react", "cn", "lucide-react"]),
        )
      }
    }

    for (const aliasMode of ["standard", "tilde"] as const) {
      const headerSpec = t2ByName.get(`responsive-header-${aliasMode}`)
      expect(headerSpec).toBeDefined()
      expect(headerSpec?.itemName).toBe("responsive-header")
      expect(headerSpec?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "drawer.tsx",
          "sheet.tsx",
          "navigation-menu.tsx",
          "responsive-overlay.tsx",
          "responsive-action-sheet.tsx",
          "responsive-navigation-menu.tsx",
          "use-input-capability.ts",
        ]),
      )
      expect(headerSpec?.forbidPackageJsonDeps).toEqual(
        expect.arrayContaining(["lucide-react", "motion", "framer-motion"]),
      )
      expect(headerSpec?.smokeSourceFactory).toBe(
        buildResponsiveHeaderSmokeSource,
      )
    }

    expect(
      t2ByName.get("responsive-header-nav-menu-base-nova-standard")?.itemNames,
    ).toEqual(["responsive-header", "responsive-navigation-menu"])
    expect(
      t2ByName.get("responsive-header-nav-menu-base-nova-tilde")?.aliasMode,
    ).toBe("tilde")
    expect(
      t2ByName.get("responsive-header-nav-menu-base-vega-standard")?.style,
    ).toBe("base-vega")

    const multiStyleFixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "multi-style",
    })
    expect(multiStyleFixtures.map((f) => [f.name, f.style])).toEqual([
      ["responsive-header-nav-menu-multi-style-base-nova", "base-nova"],
      ["responsive-header-nav-menu-multi-style-base-vega", "base-vega"],
    ])
    for (const fixture of multiStyleFixtures) {
      expect(fixture.itemNames).toEqual([
        "responsive-header",
        "responsive-navigation-menu",
      ])
      expect(fixture.smokeSourceFactory).toBe(
        buildResponsiveHeaderNavigationMenuSmokeSource,
      )
    }

    // Smoke JSX fixtures use only canonical spec #117 exports and honor ~/ aliases with zero @/ leaks.
    const tildeConfig = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    }).componentsJson
    const headerSmoke = buildResponsiveHeaderSmokeSource(tildeConfig)
    expect(headerSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-header"`,
    )
    expect(headerSmoke).not.toContain("@/")
    for (const exportName of [
      "ResponsiveHeaderProvider",
      "ResponsiveHeader",
      "ResponsiveHeaderBar",
      "ResponsiveHeaderBrand",
      "ResponsiveHeaderNav",
      "ResponsiveHeaderNavList",
      "ResponsiveHeaderNavItem",
      "ResponsiveHeaderNavLink",
      "ResponsiveHeaderActions",
      "ResponsiveHeaderInset",
    ]) {
      expect(headerSmoke).toContain(exportName)
    }

    const combinedSmoke =
      buildResponsiveHeaderNavigationMenuSmokeSource(tildeConfig)
    expect(combinedSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-header"`,
    )
    expect(combinedSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-navigation-menu"`,
    )
    expect(combinedSmoke).toContain("<ResponsiveNavigationMenuList indicator>")
    expect(combinedSmoke).not.toContain("@/")
  })
})

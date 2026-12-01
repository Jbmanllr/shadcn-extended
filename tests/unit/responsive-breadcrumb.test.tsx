import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveBreadcrumbDemo } from "../../registry/base/examples/responsive-breadcrumb-demo"
import { assembleRegistryObject } from "../../scripts/build-registry.mjs"
import { extractImportSpecifiers } from "../../scripts/lib/registry-scan.mjs"

import {
  ResponsiveBreadcrumb,
  ResponsiveBreadcrumbEllipsis,
  ResponsiveBreadcrumbEllipsisTrigger,
  ResponsiveBreadcrumbItem,
  ResponsiveBreadcrumbItems,
  ResponsiveBreadcrumbLink,
  ResponsiveBreadcrumbList,
  ResponsiveBreadcrumbMenu,
  ResponsiveBreadcrumbMenuClose,
  ResponsiveBreadcrumbMenuContent,
  ResponsiveBreadcrumbMenuDescription,
  ResponsiveBreadcrumbMenuFooter,
  ResponsiveBreadcrumbMenuGroup,
  ResponsiveBreadcrumbMenuHeader,
  ResponsiveBreadcrumbMenuItem,
  ResponsiveBreadcrumbMenuLabel,
  ResponsiveBreadcrumbMenuSeparator,
  ResponsiveBreadcrumbMenuTitle,
  ResponsiveBreadcrumbMenuTrigger,
  ResponsiveBreadcrumbPage,
  ResponsiveBreadcrumbSeparator,
  type ResponsiveBreadcrumbSegment,
} from "@/components/ui/responsive-breadcrumb"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  compileBreadcrumbCollapseTable,
  sliceBreadcrumbItems,
  useResponsiveBreadcrumbCollapse,
} from "@/hooks/use-responsive-breadcrumb-collapse"
import * as mediaQueryStore from "@/lib/media-query-store"
import {
  responsiveConfig,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

describe("compileBreadcrumbCollapseTable", () => {
  it("applies mobile-first Resolution Cascade with lower unconfigured tiers defaulting to Infinity", () => {
    const compiled = compileBreadcrumbCollapseTable({
      sm: 2,
      lg: { maxItems: 4, itemsBeforeCollapse: 1, itemsAfterCollapse: 2 },
      xl: Infinity,
    })

    expect(compiled.table.base).toEqual({
      maxItems: Infinity,
      itemsBeforeCollapse: 0,
      itemsAfterCollapse: 0,
    })
    expect(compiled.table.sm).toEqual({
      maxItems: 2,
      itemsBeforeCollapse: 1,
      itemsAfterCollapse: 1,
    })
    expect(compiled.table.md).toBe(compiled.table.sm)
    expect(compiled.table.lg).toEqual({
      maxItems: 4,
      itemsBeforeCollapse: 1,
      itemsAfterCollapse: 2,
    })
    expect(compiled.table.xl).toEqual({
      maxItems: Infinity,
      itemsBeforeCollapse: 0,
      itemsAfterCollapse: 0,
    })
    expect(compiled.table["2xl"]).toBe(compiled.table.xl)
    expect(compiled.transitions).toEqual(["sm", "lg", "xl"])
    expect(compiled.minMaxItems).toBe(2)
  })

  it("compiles shorthand numbers uniformly with empty transitions and caches inline objects per config", () => {
    const staticRule = compileBreadcrumbCollapseTable(3)
    expect(staticRule.transitions).toEqual([])
    expect(staticRule.minMaxItems).toBe(3)
    expect(staticRule.table.base).toEqual({
      maxItems: 3,
      itemsBeforeCollapse: 1,
      itemsAfterCollapse: 2,
    })
    expect(staticRule.table.lg).toBe(staticRule.table.base)

    const singleRule = compileBreadcrumbCollapseTable(1)
    expect(singleRule.table.base).toEqual({
      maxItems: 1,
      itemsBeforeCollapse: 0,
      itemsAfterCollapse: 1,
    })

    const infiniteRule = compileBreadcrumbCollapseTable(Infinity)
    expect(infiniteRule.transitions).toEqual([])
    expect(infiniteRule.minMaxItems).toBe(Infinity)

    const first = compileBreadcrumbCollapseTable({
      base: 2,
      sm: 3,
      lg: Infinity,
    })
    const second = compileBreadcrumbCollapseTable({
      base: 2,
      sm: 3,
      lg: Infinity,
    })
    expect(first).toBe(second)
    expect(first.transitions).toEqual(["sm", "lg"])
    expect(first.minMaxItems).toBe(2)

    const customConfig: ResponsiveConfig<{
      readonly xs: string
      readonly md: string
    }> = {
      ...responsiveConfig,
      breakpoints: { xs: "30rem", md: "48rem" },
      defaultResponsive: "md",
      ssrBreakpoint: "xs",
    }
    const customCompiled = compileBreadcrumbCollapseTable(
      { base: 2, xs: 3, md: Infinity },
      customConfig,
    )
    expect(customCompiled.transitions).toEqual(["xs", "md"])
    expect(customCompiled.table.xs.maxItems).toBe(3)
    expect(customCompiled.table.md.maxItems).toBe(Infinity)
  })
})

describe("sliceBreadcrumbItems", () => {
  const five = ["Home", "Workspace", "Engineering", "Frontend", "Components"]

  it("keeps items uncollapsed when maxItems is Infinity or items.length <= maxItems", () => {
    expect(sliceBreadcrumbItems(five, Infinity)).toEqual({
      head: five,
      collapsed: [],
      tail: [],
      isCollapsed: false,
    })
    expect(sliceBreadcrumbItems(five, 5)).toEqual({
      head: five,
      collapsed: [],
      tail: [],
      isCollapsed: false,
    })
  })

  it("supports threshold-above-visible rules and prevents overlapping segments or empty ellipses", () => {
    const rule = {
      maxItems: 4,
      itemsBeforeCollapse: 1,
      itemsAfterCollapse: 2,
    } as const

    expect(sliceBreadcrumbItems(five.slice(0, 4), rule)).toEqual({
      head: five.slice(0, 4),
      collapsed: [],
      tail: [],
      isCollapsed: false,
    })

    expect(sliceBreadcrumbItems(five, rule)).toEqual({
      head: ["Home"],
      collapsed: ["Workspace", "Engineering"],
      tail: ["Frontend", "Components"],
      isCollapsed: true,
    })

    // itemsBeforeCollapse + itemsAfterCollapse >= items.length -> uncollapsed
    expect(
      sliceBreadcrumbItems(["A", "B", "C", "D"], {
        maxItems: 2,
        itemsBeforeCollapse: 2,
        itemsAfterCollapse: 2,
      }),
    ).toEqual({
      head: ["A", "B", "C", "D"],
      collapsed: [],
      tail: [],
      isCollapsed: false,
    })

    // Zero tail or zero head never triggers JS slice(-0) bug
    expect(
      sliceBreadcrumbItems(five, {
        maxItems: 1,
        itemsBeforeCollapse: 0,
        itemsAfterCollapse: 1,
      }),
    ).toEqual({
      head: [],
      collapsed: ["Home", "Workspace", "Engineering", "Frontend"],
      tail: ["Components"],
      isCollapsed: true,
    })

    expect(
      sliceBreadcrumbItems(five, {
        maxItems: 1,
        itemsBeforeCollapse: 1,
        itemsAfterCollapse: 0,
      }),
    ).toEqual({
      head: ["Home"],
      collapsed: ["Workspace", "Engineering", "Frontend", "Components"],
      tail: [],
      isCollapsed: true,
    })
  })
})

function CollapseProbe({
  items,
  collapse,
}: {
  readonly items: readonly string[]
  readonly collapse: Parameters<typeof useResponsiveBreadcrumbCollapse>[1]
}) {
  const result = useResponsiveBreadcrumbCollapse(items, collapse)
  return (
    <output
      data-collapsed={String(result.isCollapsed)}
      data-head={result.head.join(",")}
      data-hidden={result.collapsed.join(",")}
      data-tail={result.tail.join(",")}
    />
  )
}

const FIVE_SEGMENTS: readonly ResponsiveBreadcrumbSegment[] = [
  { key: "home", label: "Home", href: "#home" },
  { key: "workspace", label: "Workspace", href: "#workspace" },
  { key: "engineering", label: "Engineering", href: "#engineering" },
  { key: "frontend", label: "Frontend", href: "#frontend" },
  { key: "components", label: "Components", href: "#components" },
]

describe("ResponsiveBreadcrumb SSR & zero-listener invariants", () => {
  it("renders manual ResponsiveBreadcrumb and all compound parts deterministically on the server across Breakpoints", () => {
    const manualNoMenuHtml = renderToString(
      <ResponsiveBreadcrumb>
        <ResponsiveBreadcrumbList>
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbLink href="#home">
              Home
            </ResponsiveBreadcrumbLink>
          </ResponsiveBreadcrumbItem>
          <ResponsiveBreadcrumbSeparator />
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbEllipsis />
          </ResponsiveBreadcrumbItem>
          <ResponsiveBreadcrumbSeparator />
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbPage>Settings</ResponsiveBreadcrumbPage>
          </ResponsiveBreadcrumbItem>
        </ResponsiveBreadcrumbList>
      </ResponsiveBreadcrumb>,
    )

    expect(manualNoMenuHtml).toContain('data-slot="breadcrumb"')
    expect(manualNoMenuHtml).toContain('data-slot="breadcrumb-list"')
    expect(manualNoMenuHtml).toContain('data-slot="breadcrumb-ellipsis"')
    expect(manualNoMenuHtml).toContain('aria-current="page"')
    expect(manualNoMenuHtml).toContain("Settings")

    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      md: "dropdown",
    } as const

    const renderMenu = () => (
      <ResponsiveBreadcrumb responsive={responsive}>
        <ResponsiveBreadcrumbList>
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbMenu>
              <ResponsiveBreadcrumbEllipsisTrigger />
              <ResponsiveBreadcrumbMenuContent>
                <ResponsiveBreadcrumbMenuHeader>
                  <ResponsiveBreadcrumbMenuTitle>
                    Path
                  </ResponsiveBreadcrumbMenuTitle>
                  <ResponsiveBreadcrumbMenuDescription>
                    Select a parent segment.
                  </ResponsiveBreadcrumbMenuDescription>
                </ResponsiveBreadcrumbMenuHeader>
                <ResponsiveBreadcrumbMenuGroup>
                  <ResponsiveBreadcrumbMenuLabel>
                    Parents
                  </ResponsiveBreadcrumbMenuLabel>
                  <ResponsiveBreadcrumbMenuItem render={<a href="#docs" />}>
                    Docs
                  </ResponsiveBreadcrumbMenuItem>
                </ResponsiveBreadcrumbMenuGroup>
                <ResponsiveBreadcrumbMenuSeparator />
                <ResponsiveBreadcrumbMenuFooter>
                  <ResponsiveBreadcrumbMenuClose>
                    Close
                  </ResponsiveBreadcrumbMenuClose>
                </ResponsiveBreadcrumbMenuFooter>
              </ResponsiveBreadcrumbMenuContent>
            </ResponsiveBreadcrumbMenu>
          </ResponsiveBreadcrumbItem>
          <ResponsiveBreadcrumbSeparator />
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbMenu responsive="base">
              <ResponsiveBreadcrumbMenuTrigger>
                Components
              </ResponsiveBreadcrumbMenuTrigger>
              <ResponsiveBreadcrumbMenuContent>
                <ResponsiveBreadcrumbMenuItem>
                  Breadcrumb
                </ResponsiveBreadcrumbMenuItem>
              </ResponsiveBreadcrumbMenuContent>
            </ResponsiveBreadcrumbMenu>
          </ResponsiveBreadcrumbItem>
        </ResponsiveBreadcrumbList>
      </ResponsiveBreadcrumb>
    )

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        {renderMenu()}
      </ResponsiveProvider>,
    )
    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('aria-label="Toggle breadcrumb menu"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        {renderMenu()}
      </ResponsiveProvider>,
    )
    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const dropdownHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        {renderMenu()}
      </ResponsiveProvider>,
    )
    expect(dropdownHtml).toContain('data-slot="dropdown-menu-trigger"')
    expect(dropdownHtml).toContain('data-surface="dropdown"')
  })

  it("renders ResponsiveBreadcrumbItems deterministically across ssrBreakpoint and enforces aria-current='page' on final segment even with href", () => {
    // Default collapse = { base: 2, sm: 3, lg: Infinity }
    // Default ssrBreakpoint = "md" -> inherits sm: 3 -> head=[Home], collapsed=[Workspace, Engineering], tail=[Frontend, Components]
    const mdHtml = renderToString(
      <ResponsiveBreadcrumb>
        <ResponsiveBreadcrumbList>
          <ResponsiveBreadcrumbItems items={FIVE_SEGMENTS} />
        </ResponsiveBreadcrumbList>
      </ResponsiveBreadcrumb>,
    )

    expect(mdHtml).toContain('href="#home"')
    expect(mdHtml).toContain('aria-label="Toggle breadcrumb menu"')
    expect(mdHtml).toContain('href="#frontend"')
    // Final segment must be rendered as BreadcrumbPage (aria-current="page") rather than a link even though href="#components" was supplied
    expect(mdHtml).toContain('data-slot="breadcrumb-page"')
    expect(mdHtml).toContain('aria-current="page"')
    expect(mdHtml).not.toContain('href="#components"')
    expect(mdHtml).not.toContain('href="#workspace"')

    // At ssrBreakpoint="lg" -> Infinity -> all 5 items expanded, zero ellipsis
    const lgHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveBreadcrumb>
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems items={FIVE_SEGMENTS} />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </ResponsiveProvider>,
    )

    expect(lgHtml).toContain('href="#workspace"')
    expect(lgHtml).toContain('href="#engineering"')
    expect(lgHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    // Opting out of final current page with current: false renders a link
    const optedOutHtml = renderToString(
      <ResponsiveBreadcrumb>
        <ResponsiveBreadcrumbList>
          <ResponsiveBreadcrumbItems
            collapse={Infinity}
            items={[
              { key: "home", label: "Home", href: "#home" },
              {
                key: "tail",
                label: "Tail Link",
                href: "#tail",
                current: false,
              },
            ]}
          />
        </ResponsiveBreadcrumbList>
      </ResponsiveBreadcrumb>,
    )

    expect(optedOutHtml).toContain('href="#tail"')
    expect(optedOutHtml).not.toContain('aria-current="page"')
  })

  it("allocates zero media-query-store listeners for manual, static, and short (items.length <= minMaxItems) breadcrumbs", () => {
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const snapshotSpy = vi.spyOn(mediaQueryStore, "getMediaQuerySnapshot")

    // 1. Manual breadcrumb with zero menus
    renderToString(
      <ResponsiveBreadcrumb>
        <ResponsiveBreadcrumbList>
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbLink href="#home">
              Home
            </ResponsiveBreadcrumbLink>
          </ResponsiveBreadcrumbItem>
          <ResponsiveBreadcrumbSeparator />
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbPage>Docs</ResponsiveBreadcrumbPage>
          </ResponsiveBreadcrumbItem>
        </ResponsiveBreadcrumbList>
      </ResponsiveBreadcrumb>,
    )

    // 2. Short path (items.length <= minMaxItems)
    const shortHtml = renderToString(
      <CollapseProbe
        items={["Home", "Docs"]}
        collapse={{ base: 2, sm: 3, lg: Infinity }}
      />,
    )
    expect(shortHtml).toContain('data-collapsed="false"')

    // 3. Static collapse rule (bare number)
    const staticHtml = renderToString(
      <CollapseProbe items={["A", "B", "C", "D"]} collapse={3} />,
    )
    expect(staticHtml).toContain('data-collapsed="true"')
    expect(staticHtml).toContain('data-hidden="B"')

    expect(subscribeSpy).not.toHaveBeenCalled()
    expect(snapshotSpy).not.toHaveBeenCalled()
  })
})

interface RegistryItemShape {
  readonly name: string
  readonly type: string
  readonly dependencies?: readonly string[]
  readonly registryDependencies?: readonly string[]
  readonly files?: ReadonlyArray<{
    readonly path: string
    readonly type: string
  }>
  readonly meta?: {
    readonly base?: string
    readonly tier?: number
  }
}

function collectTransitiveRegistryDeps(
  startName: string,
  itemsByName: ReadonlyMap<string, RegistryItemShape>,
): Set<string> {
  const visited = new Set<string>()
  const queue: string[] = [startName]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current || visited.has(current)) {
      continue
    }
    visited.add(current)

    const item = itemsByName.get(current)
    for (const dep of item?.registryDependencies ?? []) {
      const normalized = dep.startsWith("Jbmanllr/shadcn-extended/")
        ? dep.slice("Jbmanllr/shadcn-extended/".length)
        : dep
      if (!visited.has(normalized)) {
        queue.push(normalized)
      }
    }
  }

  visited.delete(startName)
  return visited
}

describe("responsive-breadcrumb manifest, capability isolation & demo SSR", () => {
  it("declares exact dependencies, co-packages use-responsive-breadcrumb-collapse, and excludes use-input-capability and direct icon libraries", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/ui/responsive-breadcrumb.manifest.json",
    )
    const manifest = JSON.parse(
      fs.readFileSync(manifestPath, "utf8"),
    ) as RegistryItemShape

    expect(manifest.name).toBe("responsive-breadcrumb")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 3 })
    expect(manifest.dependencies).toEqual(["cn"])
    expect(manifest.registryDependencies).toEqual([
      "breadcrumb",
      "button",
      "Jbmanllr/shadcn-extended/responsive-dropdown-menu",
      "Jbmanllr/shadcn-extended/responsive-engine",
      "Jbmanllr/shadcn-extended/media-query-store",
      "Jbmanllr/shadcn-extended/use-responsive-surface",
    ])
    expect(manifest.files).toEqual([
      {
        path: "registry/base/ui/responsive-breadcrumb.tsx",
        type: "registry:ui",
      },
      {
        path: "registry/base/hooks/use-responsive-breadcrumb-collapse.ts",
        type: "registry:hook",
      },
    ])

    const registry = assembleRegistryObject()
    const itemsByName = new Map<string, RegistryItemShape>()
    for (const rawItem of registry.items) {
      if (
        typeof rawItem.name === "string" &&
        typeof rawItem.type === "string"
      ) {
        itemsByName.set(rawItem.name, rawItem as unknown as RegistryItemShape)
      }
    }

    const transitiveDeps = collectTransitiveRegistryDeps(
      "responsive-breadcrumb",
      itemsByName,
    )
    expect(transitiveDeps.has("use-input-capability")).toBe(false)
    expect(manifest.dependencies?.join(",")).not.toContain("lucide-react")

    const componentImports = extractImportSpecifiers(
      fs.readFileSync(
        path.resolve(
          process.cwd(),
          "registry/base/ui/responsive-breadcrumb.tsx",
        ),
        "utf8",
      ),
    )
    const hookImports = extractImportSpecifiers(
      fs.readFileSync(
        path.resolve(
          process.cwd(),
          "registry/base/hooks/use-responsive-breadcrumb-collapse.ts",
        ),
        "utf8",
      ),
    )
    for (const spec of [...componentImports, ...hookImports]) {
      expect(spec).not.toContain("lucide-react")
      expect(spec).not.toContain("use-input-capability")
    }
  })

  it("declares responsive-breadcrumb-demo as a tier 3 registry:component and renders cleanly on the server", () => {
    const demoManifestPath = path.resolve(
      process.cwd(),
      "registry/base/examples/responsive-breadcrumb-demo.manifest.json",
    )
    const demoManifest = JSON.parse(
      fs.readFileSync(demoManifestPath, "utf8"),
    ) as RegistryItemShape

    expect(demoManifest.name).toBe("responsive-breadcrumb-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(demoManifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-breadcrumb",
    )

    const html = renderToString(<ResponsiveBreadcrumbDemo />)
    expect(html).toContain('data-slot="breadcrumb"')
    expect(html).toContain("Home")
    expect(html).toContain("Components")
    expect(html).toContain('aria-current="page"')
  })
})

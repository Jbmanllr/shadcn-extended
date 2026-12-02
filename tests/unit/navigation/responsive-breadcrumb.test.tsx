import fs from "node:fs"
import path from "node:path"
import type { ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ResponsiveBreadcrumbDemo } from "../../../registry/base/examples/navigation/responsive-breadcrumb-demo"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { extractImportSpecifiers } from "../../../scripts/lib/registry-scan.mjs"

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

afterEach(() => {
  vi.resetModules()
  vi.doUnmock("react")
  vi.doUnmock("@/components/ui/responsive-dropdown-menu")
})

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
    expect(mdHtml).toContain('data-slot="breadcrumb-page"')
    expect(mdHtml).toContain('aria-current="page"')
    expect(mdHtml).not.toContain('href="#components"')
    expect(mdHtml).not.toContain('href="#workspace"')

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

  it("renders onClick-only visible segments as keyboard-focusable <button type='button'> elements", () => {
    const onClick = vi.fn()
    const html = renderToString(
      <ResponsiveBreadcrumb>
        <ResponsiveBreadcrumbList>
          <ResponsiveBreadcrumbItems
            collapse={Infinity}
            items={[
              { key: "action", label: "Jump Back", onClick },
              { key: "current", label: "Current Page" },
            ]}
          />
        </ResponsiveBreadcrumbList>
      </ResponsiveBreadcrumb>,
    )

    expect(html).toMatch(
      /<button[^>]*type="button"[^>]*data-slot="breadcrumb-link"[^>]*>Jump Back<\/button>/,
    )
    expect(html).not.toMatch(/<a[^>]*>Jump Back<\/a>/)
  })

  it("allocates zero media-query-store listeners for manual, static, and short (items.length <= minMaxItems) breadcrumbs", () => {
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const snapshotSpy = vi.spyOn(mediaQueryStore, "getMediaQuerySnapshot")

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

    const shortHtml = renderToString(
      <CollapseProbe
        items={["Home", "Docs"]}
        collapse={{ base: 2, sm: 3, lg: Infinity }}
      />,
    )
    expect(shortHtml).toContain('data-collapsed="false"')

    const staticHtml = renderToString(
      <CollapseProbe items={["A", "B", "C", "D"]} collapse={3} />,
    )
    expect(staticHtml).toContain('data-collapsed="true"')
    expect(staticHtml).toContain('data-hidden="B"')

    expect(subscribeSpy).not.toHaveBeenCalled()
    expect(snapshotSpy).not.toHaveBeenCalled()
  })
})

describe("ResponsiveBreadcrumb menu content & hook audit contracts", () => {
  it("passes w-auto on dropdown surface, suppresses render on disabled collapsed segments, and preserves aria-current='page' when itemsAfterCollapse is 0", async () => {
    vi.resetModules()

    const capturedContentProps: Array<{
      readonly className?: string | undefined
      readonly ariaLabel?: string | undefined
    }> = []
    const capturedItems: Array<{
      readonly disabled?: boolean | undefined
      readonly render?: unknown
      readonly ariaCurrent?: string | undefined
      readonly children?: ReactNode
    }> = []

    const actualDropdown = await vi.importActual<
      typeof import("@/components/ui/responsive-dropdown-menu")
    >("@/components/ui/responsive-dropdown-menu")

    vi.doMock("@/components/ui/responsive-dropdown-menu", () => ({
      ...actualDropdown,
      ResponsiveDropdownMenuContent: ({
        className,
        "aria-label": ariaLabel,
        children,
      }: {
        readonly className?: string
        readonly "aria-label"?: string
        readonly children?: ReactNode
      }) => {
        capturedContentProps.push({ className, ariaLabel })
        return <div data-mock-menu-content="">{children}</div>
      },
      ResponsiveDropdownMenuGroup: ({
        children,
      }: {
        readonly children?: ReactNode
      }) => <div>{children}</div>,
      ResponsiveDropdownMenuItem: ({
        disabled,
        render,
        "aria-current": ariaCurrent,
        children,
      }: {
        readonly disabled?: boolean
        readonly render?: unknown
        readonly "aria-current"?: string
        readonly children?: ReactNode
      }) => {
        capturedItems.push({ disabled, render, ariaCurrent, children })
        return <div data-mock-menu-item="">{children}</div>
      },
    }))

    const breadcrumbMod = await import("@/components/ui/responsive-breadcrumb")
    const providerMod = await import("@/components/ui/responsive-provider")

    renderToString(
      <providerMod.ResponsiveProvider ssrBreakpoint="md">
        <breadcrumbMod.ResponsiveBreadcrumb responsive="md">
          <breadcrumbMod.ResponsiveBreadcrumbList>
            <breadcrumbMod.ResponsiveBreadcrumbItems
              collapse={{
                base: {
                  maxItems: 1,
                  itemsBeforeCollapse: 1,
                  itemsAfterCollapse: 0,
                },
              }}
              items={[
                { key: "home", label: "Home", href: "#home" },
                {
                  key: "locked",
                  label: "Locked",
                  disabled: true,
                  render: <a href="/should-not-mount" />,
                },
                {
                  key: "active",
                  label: "Active Route",
                  href: "#active",
                },
              ]}
            />
          </breadcrumbMod.ResponsiveBreadcrumbList>
        </breadcrumbMod.ResponsiveBreadcrumb>
      </providerMod.ResponsiveProvider>,
    )

    // Desktop dropdown applies w-auto (overriding stock w-(--anchor-width))
    expect(capturedContentProps[0]?.className).toContain("w-auto")

    // Disabled collapsed segment suppresses segment.render so router <Link> is never mounted
    const lockedItem = capturedItems.find((item) => item.children === "Locked")
    expect(lockedItem?.disabled).toBe(true)
    expect(lockedItem?.render).toBeUndefined()

    // Current-page segment moved into collapsed preserves aria-current="page"
    const activeItem = capturedItems.find(
      (item) => item.children === "Active Route",
    )
    expect(activeItem?.ariaCurrent).toBe("page")
  })

  it("returns identical UNCOLLAPSED_RULE from getSnapshot and getServerSnapshot for short breadcrumbs and memoizes sliceBreadcrumbItems", async () => {
    vi.resetModules()

    let capturedGetSnapshot: (() => unknown) | undefined
    let capturedGetServerSnapshot: (() => unknown) | undefined
    const memoDepsList: Array<readonly unknown[]> = []
    const memoResults: Array<unknown> = []

    const actualReact = await vi.importActual<typeof import("react")>("react")

    vi.doMock("react", () => ({
      ...actualReact,
      useSyncExternalStore: <T,>(
        subscribe: (onStoreChange: () => void) => () => void,
        getSnapshot: () => T,
        getServerSnapshot?: () => T,
      ): T => {
        capturedGetSnapshot = getSnapshot
        capturedGetServerSnapshot = getServerSnapshot
        return actualReact.useSyncExternalStore(
          subscribe,
          getSnapshot,
          getServerSnapshot,
        )
      },
      useMemo: <T,>(factory: () => T, deps: readonly unknown[]): T => {
        const result = actualReact.useMemo(factory, deps)
        memoDepsList.push(deps)
        memoResults.push(result)
        return result
      },
    }))

    const hookMod = await import("@/hooks/use-responsive-breadcrumb-collapse")
    const providerMod = await import("@/components/ui/responsive-provider")

    const shortItems = ["Home", "Docs"] as const
    const collapse = { base: 2, sm: 3, lg: Infinity } as const

    function Probe() {
      const sliced = hookMod.useResponsiveBreadcrumbCollapse(
        shortItems,
        collapse,
      )
      return <output data-collapsed={String(sliced.isCollapsed)} />
    }

    renderToString(
      <providerMod.ResponsiveProvider ssrBreakpoint="md">
        <Probe />
      </providerMod.ResponsiveProvider>,
    )

    expect(capturedGetSnapshot).toBeDefined()
    expect(capturedGetServerSnapshot).toBeDefined()

    // Both client getSnapshot and server getServerSnapshot return the exact same frozen UNCOLLAPSED_RULE
    const clientRule = capturedGetSnapshot?.()
    const serverRule = capturedGetServerSnapshot?.()
    expect(Object.is(clientRule, serverRule)).toBe(true)
    expect(clientRule).toEqual({
      maxItems: Infinity,
      itemsBeforeCollapse: 0,
      itemsAfterCollapse: 0,
    })

    // sliceBreadcrumbItems is wrapped in useMemo keyed on [activeRule, items]
    const lastDeps = memoDepsList[memoDepsList.length - 1]
    expect(lastDeps).toEqual([serverRule, shortItems])
    expect(memoResults[memoResults.length - 1]).toEqual({
      head: shortItems,
      collapsed: [],
      tail: [],
      isCollapsed: false,
    })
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
      "registry/base/ui/navigation/responsive-breadcrumb.manifest.json",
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
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-engine",
      "Jbmanllr/shadcn-extended/media-query-store",
      "Jbmanllr/shadcn-extended/use-responsive-surface",
    ])
    expect(manifest.files).toEqual([
      {
        path: "registry/base/ui/navigation/responsive-breadcrumb.tsx",
        type: "registry:ui",
        target: "@ui/responsive-breadcrumb.tsx",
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
          "registry/base/ui/navigation/responsive-breadcrumb.tsx",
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
      "registry/base/examples/navigation/responsive-breadcrumb-demo.manifest.json",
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

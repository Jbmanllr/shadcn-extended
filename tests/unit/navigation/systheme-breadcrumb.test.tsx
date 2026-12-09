import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeBreadcrumbDemo } from "../../../registry/shadcn/examples/navigation/systheme-breadcrumb-demo"

import {
  SysthemeBreadcrumb,
  SysthemeBreadcrumbEllipsis,
  SysthemeBreadcrumbEllipsisTrigger,
  SysthemeBreadcrumbItem,
  SysthemeBreadcrumbItems,
  SysthemeBreadcrumbLink,
  SysthemeBreadcrumbList,
  SysthemeBreadcrumbMenu,
  SysthemeBreadcrumbMenuClose,
  SysthemeBreadcrumbMenuContent,
  SysthemeBreadcrumbMenuDescription,
  SysthemeBreadcrumbMenuFooter,
  SysthemeBreadcrumbMenuGroup,
  SysthemeBreadcrumbMenuHeader,
  SysthemeBreadcrumbMenuItem,
  SysthemeBreadcrumbMenuLabel,
  SysthemeBreadcrumbMenuSeparator,
  SysthemeBreadcrumbMenuTitle,
  SysthemeBreadcrumbMenuTrigger,
  SysthemeBreadcrumbPage,
  SysthemeBreadcrumbSeparator,
  type SysthemeBreadcrumbSegment,
} from "@/components/ui/systheme-breadcrumb"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  compileBreadcrumbCollapseTable,
  sliceBreadcrumbItems,
  useResponsiveBreadcrumbCollapse,
} from "@/hooks/use-responsive-breadcrumb-collapse"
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

const FIVE_SEGMENTS: readonly SysthemeBreadcrumbSegment[] = [
  { key: "home", label: "Home", href: "#home" },
  { key: "workspace", label: "Workspace", href: "#workspace" },
  { key: "engineering", label: "Engineering", href: "#engineering" },
  { key: "frontend", label: "Frontend", href: "#frontend" },
  { key: "components", label: "Components", href: "#components" },
]

describe("SysthemeBreadcrumb SSR & zero-listener invariants", () => {
  it("renders manual SysthemeBreadcrumb and all compound parts deterministically on the server across Breakpoints", () => {
    const manualNoMenuHtml = renderToString(
      <SysthemeBreadcrumb>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbLink href="#home">Home</SysthemeBreadcrumbLink>
          </SysthemeBreadcrumbItem>
          <SysthemeBreadcrumbSeparator />
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbEllipsis />
          </SysthemeBreadcrumbItem>
          <SysthemeBreadcrumbSeparator />
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbPage>Settings</SysthemeBreadcrumbPage>
          </SysthemeBreadcrumbItem>
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>,
    )

    expect(manualNoMenuHtml).toContain('data-slot="breadcrumb"')
    expect(manualNoMenuHtml).toContain('data-slot="breadcrumb-list"')
    expect(manualNoMenuHtml).toContain('data-slot="breadcrumb-ellipsis"')
    expect(manualNoMenuHtml).toContain('aria-current="page"')
    expect(manualNoMenuHtml).toContain("Settings")

    const responsive = {
      base: "drawer",
      sm: "sheet-left",
      md: "dropdown",
    } as const

    const renderMenu = () => (
      <SysthemeBreadcrumb responsive={responsive}>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbMenu>
              <SysthemeBreadcrumbEllipsisTrigger />
              <SysthemeBreadcrumbMenuContent>
                <SysthemeBreadcrumbMenuHeader>
                  <SysthemeBreadcrumbMenuTitle>
                    Path
                  </SysthemeBreadcrumbMenuTitle>
                  <SysthemeBreadcrumbMenuDescription>
                    Select a parent segment.
                  </SysthemeBreadcrumbMenuDescription>
                </SysthemeBreadcrumbMenuHeader>
                <SysthemeBreadcrumbMenuGroup>
                  <SysthemeBreadcrumbMenuLabel>
                    Parents
                  </SysthemeBreadcrumbMenuLabel>
                  <SysthemeBreadcrumbMenuItem render={<a href="#docs" />}>
                    Docs
                  </SysthemeBreadcrumbMenuItem>
                </SysthemeBreadcrumbMenuGroup>
                <SysthemeBreadcrumbMenuSeparator />
                <SysthemeBreadcrumbMenuFooter>
                  <SysthemeBreadcrumbMenuClose>
                    Close
                  </SysthemeBreadcrumbMenuClose>
                </SysthemeBreadcrumbMenuFooter>
              </SysthemeBreadcrumbMenuContent>
            </SysthemeBreadcrumbMenu>
          </SysthemeBreadcrumbItem>
          <SysthemeBreadcrumbSeparator />
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbMenu responsive="base">
              <SysthemeBreadcrumbMenuTrigger>
                Components
              </SysthemeBreadcrumbMenuTrigger>
              <SysthemeBreadcrumbMenuContent>
                <SysthemeBreadcrumbMenuItem>
                  Breadcrumb
                </SysthemeBreadcrumbMenuItem>
              </SysthemeBreadcrumbMenuContent>
            </SysthemeBreadcrumbMenu>
          </SysthemeBreadcrumbItem>
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>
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

  it("renders SysthemeBreadcrumbItems deterministically across ssrBreakpoint and enforces aria-current='page' on final segment even with href", () => {
    const mdHtml = renderToString(
      <SysthemeBreadcrumb>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItems items={FIVE_SEGMENTS} />
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>,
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
        <SysthemeBreadcrumb>
          <SysthemeBreadcrumbList>
            <SysthemeBreadcrumbItems items={FIVE_SEGMENTS} />
          </SysthemeBreadcrumbList>
        </SysthemeBreadcrumb>
      </ResponsiveProvider>,
    )

    expect(lgHtml).toContain('href="#workspace"')
    expect(lgHtml).toContain('href="#engineering"')
    expect(lgHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    const optedOutHtml = renderToString(
      <SysthemeBreadcrumb>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItems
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
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>,
    )

    expect(optedOutHtml).toContain('href="#tail"')
    expect(optedOutHtml).not.toContain('aria-current="page"')
  })

  it("renders onClick-only visible segments through Base UI ButtonPrimitive with focus-visible ring", () => {
    const onClick = vi.fn()
    const html = renderToString(
      <SysthemeBreadcrumb>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItems
            collapse={Infinity}
            items={[
              { key: "action", label: "Jump Back", onClick },
              { key: "current", label: "Current Page" },
            ]}
          />
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>,
    )

    const buttonMatch =
      /<button[^>]*data-slot="breadcrumb-link"[^>]*>Jump Back<\/button>/.exec(
        html,
      )?.[0]
    expect(buttonMatch).toBeDefined()
    expect(buttonMatch).toContain('type="button"')
    expect(buttonMatch).toContain("focus-visible:ring-3")
    expect(buttonMatch).toContain("focus-visible:ring-ring/50")
    expect(buttonMatch).toContain("outline-hidden")
    expect(buttonMatch).toContain("rounded-sm")
    expect(html).not.toMatch(/<a[^>]*>Jump Back<\/a>/)
  })

  it("renders disabled visible segments through host BreadcrumbLink with role='link' and aria-disabled='true'", () => {
    const html = renderToString(
      <SysthemeBreadcrumb>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItems
            collapse={Infinity}
            items={[
              { key: "home", label: "Home", href: "#home" },
              {
                key: "locked",
                label: "Restricted",
                href: "#restricted",
                disabled: true,
              },
              { key: "current", label: "Current Page" },
            ]}
          />
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>,
    )

    expect(html).toMatch(
      /<span[^>]*data-slot="breadcrumb-link"[^>]*role="link"[^>]*aria-disabled="true"[^>]*>Restricted<\/span>|<span[^>]*role="link"[^>]*aria-disabled="true"[^>]*data-slot="breadcrumb-link"[^>]*>Restricted<\/span>/,
    )
    expect(html).not.toContain('href="#restricted"')
  })

  it("renders short and static collapse probes deterministically on the server", () => {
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
  })

  it("renders SysthemeBreadcrumbDemo cleanly on the server", () => {
    const html = renderToString(<SysthemeBreadcrumbDemo />)
    expect(html).toContain('data-slot="breadcrumb"')
    expect(html).toContain("Home")
    expect(html).toContain("Components")
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain("Custom separator")
    expect(html).toContain("Direct hook")
  })

  it("enforces SysthemeBreadcrumbEllipsisTrigger accessible-name precedence across nested text elements, icon-only children, aria-label, and aria-labelledby", () => {
    const renderTrigger = (trigger: React.ReactNode) =>
      renderToString(
        <SysthemeBreadcrumb>
          <SysthemeBreadcrumbList>
            <SysthemeBreadcrumbItem>
              <SysthemeBreadcrumbMenu>{trigger}</SysthemeBreadcrumbMenu>
            </SysthemeBreadcrumbItem>
          </SysthemeBreadcrumbList>
        </SysthemeBreadcrumb>,
      )

    // Omitted children -> default aria-label
    const implicitIconHtml = renderTrigger(
      <SysthemeBreadcrumbEllipsisTrigger />,
    )
    expect(implicitIconHtml).toContain('aria-label="Toggle breadcrumb menu"')

    // Explicit aria-hidden icon-only child -> default aria-label
    const ariaHiddenOnlyHtml = renderTrigger(
      <SysthemeBreadcrumbEllipsisTrigger>
        <span aria-hidden="true">...</span>
      </SysthemeBreadcrumbEllipsisTrigger>,
    )
    expect(ariaHiddenOnlyHtml).toContain('aria-label="Toggle breadcrumb menu"')

    // Whitespace-only nested element -> default aria-label
    const whitespaceNestedHtml = renderTrigger(
      <SysthemeBreadcrumbEllipsisTrigger>
        <span> </span>
      </SysthemeBreadcrumbEllipsisTrigger>,
    )
    expect(whitespaceNestedHtml).toContain(
      'aria-label="Toggle breadcrumb menu"',
    )

    // Nested visible JSX text element -> omits default aria-label (WCAG 2.5.3)
    const nestedTextHtml = renderTrigger(
      <SysthemeBreadcrumbEllipsisTrigger>
        <span>More</span>
      </SysthemeBreadcrumbEllipsisTrigger>,
    )
    expect(nestedTextHtml).toContain("<span>More</span>")
    expect(nestedTextHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    // Mixed aria-hidden icon + visible nested span -> omits default aria-label
    const mixedIconAndTextHtml = renderTrigger(
      <SysthemeBreadcrumbEllipsisTrigger>
        <svg aria-hidden="true" />
        <span>More</span>
      </SysthemeBreadcrumbEllipsisTrigger>,
    )
    expect(mixedIconAndTextHtml).not.toContain(
      'aria-label="Toggle breadcrumb menu"',
    )

    // Explicit aria-labelledby -> forwards aria-labelledby and omits default aria-label
    const labelledByHtml = renderTrigger(
      <SysthemeBreadcrumbEllipsisTrigger aria-labelledby="custom-crumb-label" />,
    )
    expect(labelledByHtml).toContain('aria-labelledby="custom-crumb-label"')
    expect(labelledByHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    // Explicit aria-label -> preserved even when visible text children exist
    const explicitLabelHtml = renderTrigger(
      <SysthemeBreadcrumbEllipsisTrigger aria-label="More path segments">
        <span>More</span>
      </SysthemeBreadcrumbEllipsisTrigger>,
    )
    expect(explicitLabelHtml).toContain('aria-label="More path segments"')
  })

  it("does not stamp type='button' onto custom component link render elements in adapted Sheet/Drawer breadcrumb menus", () => {
    function RouterLink(props: React.ComponentPropsWithoutRef<"a">) {
      return <a {...props} />
    }

    const sheetOverlayCtx: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "right" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const html = renderToString(
      <ResponsiveOverlayProvider value={sheetOverlayCtx}>
        <SysthemeBreadcrumbMenuItem
          data-testid="sheet-router-link"
          render={<RouterLink href="/docs" />}
        >
          Documentation
        </SysthemeBreadcrumbMenuItem>
      </ResponsiveOverlayProvider>,
    )

    const anchorTag =
      /<a [^>]*data-testid="sheet-router-link"[^>]*>/.exec(html)?.[0] ?? ""
    expect(anchorTag).toContain('href="/docs"')
    expect(anchorTag).toContain('role="menuitem"')
    expect(anchorTag).not.toContain('type="button"')
    expect(anchorTag).not.toContain(" type=")
  })

  it("flips default chevron SysthemeBreadcrumbSeparator in RTL without rotating custom separators", () => {
    const html = renderToString(
      <SysthemeBreadcrumb>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbLink href="/">Home</SysthemeBreadcrumbLink>
          </SysthemeBreadcrumbItem>
          <SysthemeBreadcrumbSeparator id="default-sep" />
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbLink href="/docs">Docs</SysthemeBreadcrumbLink>
          </SysthemeBreadcrumbItem>
          <SysthemeBreadcrumbSeparator id="custom-sep">
            /
          </SysthemeBreadcrumbSeparator>
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbPage>API</SysthemeBreadcrumbPage>
          </SysthemeBreadcrumbItem>
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>,
    )

    const defaultSep = html.match(/<li[^>]*id="default-sep"[^>]*>/)?.[0] ?? ""
    const customSep = html.match(/<li[^>]*id="custom-sep"[^>]*>/)?.[0] ?? ""
    expect(defaultSep).toContain("rtl:[&amp;&gt;svg]:rotate-180")
    expect(customSep).not.toContain("rotate-180")
  })

  it("supports optional nativeButton on SysthemeBreadcrumbSegment", () => {
    const buttonSegment: SysthemeBreadcrumbSegment = {
      key: "btn",
      label: "Switch Project",
      render: <button type="button" />,
      nativeButton: true,
    }
    const html = renderToString(
      <SysthemeBreadcrumb>
        <SysthemeBreadcrumbList>
          <SysthemeBreadcrumbItems
            collapse={2}
            items={[
              { key: "home", label: "Home", href: "#home" },
              buttonSegment,
              { key: "current", label: "Current" },
            ]}
          />
        </SysthemeBreadcrumbList>
      </SysthemeBreadcrumb>,
    )
    expect(html).toContain('aria-label="Toggle breadcrumb menu"')
  })
})

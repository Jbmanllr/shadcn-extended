import fs from "node:fs"
import path from "node:path"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  extractImportSpecifiers,
  ROOT_DIR,
} from "../../../scripts/lib/registry-scan.mjs"
import { AdaptiveBreadcrumbDemo } from "../../../registry/shadcn/examples/navigation/adaptive-breadcrumb-demo"

import { ActionSheetMenuProvider } from "@/components/ui/action-sheet-core"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import {
  AdaptiveBreadcrumb,
  AdaptiveBreadcrumbEllipsis,
  AdaptiveBreadcrumbEllipsisTrigger,
  AdaptiveBreadcrumbItem,
  AdaptiveBreadcrumbItems,
  AdaptiveBreadcrumbLink,
  AdaptiveBreadcrumbList,
  AdaptiveBreadcrumbMenu,
  AdaptiveBreadcrumbMenuClose,
  AdaptiveBreadcrumbMenuContent,
  AdaptiveBreadcrumbMenuDescription,
  AdaptiveBreadcrumbMenuFooter,
  AdaptiveBreadcrumbMenuGroup,
  AdaptiveBreadcrumbMenuHeader,
  AdaptiveBreadcrumbMenuItem,
  AdaptiveBreadcrumbMenuLabel,
  AdaptiveBreadcrumbMenuSeparator,
  AdaptiveBreadcrumbMenuTitle,
  AdaptiveBreadcrumbMenuTrigger,
  AdaptiveBreadcrumbPage,
  AdaptiveBreadcrumbSeparator,
  type AdaptiveBreadcrumbSegment,
} from "@/components/ui/adaptive-breadcrumb"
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

const FIVE_SEGMENTS: readonly AdaptiveBreadcrumbSegment[] = [
  { key: "home", label: "Home", href: "#home" },
  { key: "workspace", label: "Workspace", href: "#workspace" },
  { key: "engineering", label: "Engineering", href: "#engineering" },
  { key: "frontend", label: "Frontend", href: "#frontend" },
  { key: "components", label: "Components", href: "#components" },
]

describe("AdaptiveBreadcrumb SSR & zero-listener invariants", () => {
  it("renders manual AdaptiveBreadcrumb and all compound parts deterministically on the server across Breakpoints", () => {
    const manualNoMenuHtml = renderToString(
      <AdaptiveBreadcrumb>
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbLink href="#home">Home</AdaptiveBreadcrumbLink>
          </AdaptiveBreadcrumbItem>
          <AdaptiveBreadcrumbSeparator />
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbEllipsis />
          </AdaptiveBreadcrumbItem>
          <AdaptiveBreadcrumbSeparator />
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbPage>Settings</AdaptiveBreadcrumbPage>
          </AdaptiveBreadcrumbItem>
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>,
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
      <AdaptiveBreadcrumb
        responsive={responsive}
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbMenu>
              <AdaptiveBreadcrumbEllipsisTrigger />
              <AdaptiveBreadcrumbMenuContent>
                <AdaptiveBreadcrumbMenuHeader>
                  <AdaptiveBreadcrumbMenuTitle>
                    Path
                  </AdaptiveBreadcrumbMenuTitle>
                  <AdaptiveBreadcrumbMenuDescription>
                    Select a parent segment.
                  </AdaptiveBreadcrumbMenuDescription>
                </AdaptiveBreadcrumbMenuHeader>
                <AdaptiveBreadcrumbMenuGroup>
                  <AdaptiveBreadcrumbMenuLabel>
                    Parents
                  </AdaptiveBreadcrumbMenuLabel>
                  <AdaptiveBreadcrumbMenuItem render={<a href="#docs" />}>
                    Docs
                  </AdaptiveBreadcrumbMenuItem>
                </AdaptiveBreadcrumbMenuGroup>
                <AdaptiveBreadcrumbMenuSeparator />
                <AdaptiveBreadcrumbMenuFooter>
                  <AdaptiveBreadcrumbMenuClose>
                    Close
                  </AdaptiveBreadcrumbMenuClose>
                </AdaptiveBreadcrumbMenuFooter>
              </AdaptiveBreadcrumbMenuContent>
            </AdaptiveBreadcrumbMenu>
          </AdaptiveBreadcrumbItem>
          <AdaptiveBreadcrumbSeparator />
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbMenu responsive="base">
              <AdaptiveBreadcrumbMenuTrigger>
                Components
              </AdaptiveBreadcrumbMenuTrigger>
              <AdaptiveBreadcrumbMenuContent>
                <AdaptiveBreadcrumbMenuItem>
                  Breadcrumb
                </AdaptiveBreadcrumbMenuItem>
              </AdaptiveBreadcrumbMenuContent>
            </AdaptiveBreadcrumbMenu>
          </AdaptiveBreadcrumbItem>
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>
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

  it("renders AdaptiveBreadcrumbItems deterministically across ssrBreakpoint and enforces aria-current='page' on final segment even with href", () => {
    const mdHtml = renderToString(
      <AdaptiveBreadcrumb>
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItems items={FIVE_SEGMENTS} />
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>,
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
        <AdaptiveBreadcrumb>
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItems items={FIVE_SEGMENTS} />
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      </ResponsiveProvider>,
    )

    expect(lgHtml).toContain('href="#workspace"')
    expect(lgHtml).toContain('href="#engineering"')
    expect(lgHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    const optedOutHtml = renderToString(
      <AdaptiveBreadcrumb>
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItems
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
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>,
    )

    expect(optedOutHtml).toContain('href="#tail"')
    expect(optedOutHtml).not.toContain('aria-current="page"')
  })

  it("renders onClick-only visible segments through Base UI ButtonPrimitive with focus-visible ring", () => {
    const onClick = vi.fn()
    const html = renderToString(
      <AdaptiveBreadcrumb>
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItems
            collapse={Infinity}
            items={[
              { key: "action", label: "Jump Back", onClick },
              { key: "current", label: "Current Page" },
            ]}
          />
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>,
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
      <AdaptiveBreadcrumb>
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItems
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
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>,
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

  it("renders AdaptiveBreadcrumbDemo cleanly on the server", () => {
    const html = renderToString(<AdaptiveBreadcrumbDemo />)
    expect(html).toContain('data-slot="breadcrumb"')
    expect(html).toContain("Home")
    expect(html).toContain("Components")
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain("Custom separator")
    expect(html).toContain("Direct hook")
  })

  it("enforces AdaptiveBreadcrumbEllipsisTrigger accessible-name precedence across nested text elements, icon-only children, aria-label, and aria-labelledby", () => {
    const renderTrigger = (trigger: React.ReactNode) =>
      renderToString(
        <AdaptiveBreadcrumb>
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbMenu>{trigger}</AdaptiveBreadcrumbMenu>
            </AdaptiveBreadcrumbItem>
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>,
      )

    // Omitted children -> default aria-label
    const implicitIconHtml = renderTrigger(
      <AdaptiveBreadcrumbEllipsisTrigger />,
    )
    expect(implicitIconHtml).toContain('aria-label="Toggle breadcrumb menu"')

    // Explicit aria-hidden icon-only child -> default aria-label
    const ariaHiddenOnlyHtml = renderTrigger(
      <AdaptiveBreadcrumbEllipsisTrigger>
        <span aria-hidden="true">...</span>
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(ariaHiddenOnlyHtml).toContain('aria-label="Toggle breadcrumb menu"')

    // Whitespace-only nested element -> default aria-label
    const whitespaceNestedHtml = renderTrigger(
      <AdaptiveBreadcrumbEllipsisTrigger>
        <span> </span>
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(whitespaceNestedHtml).toContain(
      'aria-label="Toggle breadcrumb menu"',
    )

    // Nested visible JSX text element -> omits default aria-label (WCAG 2.5.3)
    const nestedTextHtml = renderTrigger(
      <AdaptiveBreadcrumbEllipsisTrigger>
        <span>More</span>
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(nestedTextHtml).toContain("<span>More</span>")
    expect(nestedTextHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    // Mixed aria-hidden icon + visible nested span -> omits default aria-label
    const mixedIconAndTextHtml = renderTrigger(
      <AdaptiveBreadcrumbEllipsisTrigger>
        <svg aria-hidden="true" />
        <span>More</span>
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(mixedIconAndTextHtml).not.toContain(
      'aria-label="Toggle breadcrumb menu"',
    )

    // Explicit aria-labelledby -> forwards aria-labelledby and omits default aria-label
    const labelledByHtml = renderTrigger(
      <AdaptiveBreadcrumbEllipsisTrigger aria-labelledby="custom-crumb-label" />,
    )
    expect(labelledByHtml).toContain('aria-labelledby="custom-crumb-label"')
    expect(labelledByHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    // Explicit aria-label -> preserved even when visible text children exist
    const explicitLabelHtml = renderTrigger(
      <AdaptiveBreadcrumbEllipsisTrigger aria-label="More path segments">
        <span>More</span>
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(explicitLabelHtml).toContain('aria-label="More path segments"')
  })

  it("does not stamp type='button' onto custom component link render elements in adapted Sheet/Drawer breadcrumb menus", () => {
    function RouterLink(props: React.ComponentPropsWithoutRef<"a">) {
      return <a {...props} />
    }

    const html = renderToString(
      <ActionSheetMenuProvider
        surface="sheet"
        edge="right"
        open
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveBreadcrumbMenuItem
          data-testid="sheet-router-link"
          render={<RouterLink href="/docs" />}
        >
          Documentation
        </AdaptiveBreadcrumbMenuItem>
      </ActionSheetMenuProvider>,
    )

    const anchorTag =
      /<a [^>]*data-testid="sheet-router-link"[^>]*>/.exec(html)?.[0] ?? ""
    expect(anchorTag).toContain('href="/docs"')
    expect(anchorTag).toContain('role="menuitem"')
    expect(anchorTag).not.toContain('type="button"')
    expect(anchorTag).not.toContain(" type=")
  })

  it("flips default chevron AdaptiveBreadcrumbSeparator in RTL without rotating custom separators", () => {
    const html = renderToString(
      <AdaptiveBreadcrumb>
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbLink href="/">Home</AdaptiveBreadcrumbLink>
          </AdaptiveBreadcrumbItem>
          <AdaptiveBreadcrumbSeparator id="default-sep" />
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbLink href="/docs">Docs</AdaptiveBreadcrumbLink>
          </AdaptiveBreadcrumbItem>
          <AdaptiveBreadcrumbSeparator id="custom-sep">
            /
          </AdaptiveBreadcrumbSeparator>
          <AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbPage>API</AdaptiveBreadcrumbPage>
          </AdaptiveBreadcrumbItem>
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>,
    )

    const defaultSep = html.match(/<li[^>]*id="default-sep"[^>]*>/)?.[0] ?? ""
    const customSep = html.match(/<li[^>]*id="custom-sep"[^>]*>/)?.[0] ?? ""
    expect(defaultSep).toContain("rtl:[&amp;&gt;svg]:rotate-180")
    expect(customSep).not.toContain("rotate-180")
  })

  it("supports optional nativeButton on AdaptiveBreadcrumbSegment", () => {
    const buttonSegment: AdaptiveBreadcrumbSegment = {
      key: "btn",
      label: "Switch Project",
      render: <button type="button" />,
      nativeButton: true,
    }
    const html = renderToString(
      <AdaptiveBreadcrumb>
        <AdaptiveBreadcrumbList>
          <AdaptiveBreadcrumbItems
            collapse={2}
            items={[
              { key: "home", label: "Home", href: "#home" },
              buttonSegment,
              { key: "current", label: "Current" },
            ]}
          />
        </AdaptiveBreadcrumbList>
      </AdaptiveBreadcrumb>,
    )
    expect(html).toContain('aria-label="Toggle breadcrumb menu"')
  })

  it("preserves visible text rendered by custom React components without clobbering aria-label while reconciling icon-only custom components post-mount", async () => {
    function TranslatedLabel() {
      return <span>Earlier folders</span>
    }

    function IconOnlyGlyph(props: { readonly "aria-hidden"?: "true" }) {
      return <svg aria-hidden={props["aria-hidden"] ?? "true"} />
    }

    const renderTriggerHtml = (trigger: React.ReactNode) =>
      renderToString(
        <AdaptiveBreadcrumb>
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbMenu>{trigger}</AdaptiveBreadcrumbMenu>
            </AdaptiveBreadcrumbItem>
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>,
      )

    // SSR: custom text component MUST NOT be overridden by fallback aria-label (WCAG 2.5.3)
    const translatedHtml = renderTriggerHtml(
      <AdaptiveBreadcrumbEllipsisTrigger>
        <TranslatedLabel />
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(translatedHtml).toContain("Earlier folders")
    expect(translatedHtml).not.toContain('aria-label="Toggle breadcrumb menu"')

    // SSR: explicit aria-hidden on custom component still gets fallback aria-label
    const explicitHiddenComponentHtml = renderTriggerHtml(
      <AdaptiveBreadcrumbEllipsisTrigger>
        <IconOnlyGlyph aria-hidden="true" />
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(explicitHiddenComponentHtml).toContain(
      'aria-label="Toggle breadcrumb menu"',
    )

    // SSR: Fragment wrapping only aria-hidden intrinsic content still gets fallback aria-label
    const hiddenFragmentHtml = renderTriggerHtml(
      <AdaptiveBreadcrumbEllipsisTrigger>
        <>
          <span aria-hidden="true">...</span>
        </>
      </AdaptiveBreadcrumbEllipsisTrigger>,
    )
    expect(hiddenFragmentHtml).toContain('aria-label="Toggle breadcrumb menu"')

    // Client mount: icon-only custom component gets fallback aria-label post-mount,
    // while custom component rendering visible text omits fallback aria-label.
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    class FakeDomNode {
      readonly nodeType: number
      readonly tagName: string
      readonly namespaceURI = "http://www.w3.org/1999/xhtml"
      readonly ownerDocument: unknown
      readonly style: Record<string, string> = {}
      readonly attributes = new Map<string, string>()
      parentNode: FakeDomNode | null = null
      readonly childNodes: FakeDomNode[] = []
      nodeValue: string | null = null

      constructor(tagName: string, ownerDocument: unknown, nodeType = 1) {
        this.tagName = tagName.toUpperCase()
        this.ownerDocument = ownerDocument
        this.nodeType = nodeType
      }

      get firstChild(): FakeDomNode | null {
        return this.childNodes[0] ?? null
      }

      get textContent(): string {
        if (this.nodeType === 3) {
          return this.nodeValue ?? ""
        }
        return this.childNodes.map((child) => child.textContent).join("")
      }

      set textContent(value: string) {
        this.childNodes.length = 0
        if (value.length > 0) {
          const textNode = new FakeDomNode("#text", this.ownerDocument, 3)
          textNode.nodeValue = value
          textNode.parentNode = this
          this.childNodes.push(textNode)
        }
      }

      appendChild(child: FakeDomNode): FakeDomNode {
        child.parentNode = this
        this.childNodes.push(child)
        return child
      }

      removeChild(child: FakeDomNode): FakeDomNode {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) {
          this.childNodes.splice(idx, 1)
        }
        child.parentNode = null
        return child
      }

      setAttribute(name: string, value: string): void {
        this.attributes.set(name, String(value))
      }

      setAttributeNS(_ns: string | null, name: string, value: string): void {
        this.attributes.set(name, String(value))
      }

      removeAttribute(name: string): void {
        this.attributes.delete(name)
      }

      getAttribute(name: string): string | null {
        return this.attributes.get(name) ?? null
      }

      hasAttribute(name: string): boolean {
        return this.attributes.has(name)
      }

      addEventListener(): void {}
      removeEventListener(): void {}
    }

    const fakeDoc = {
      nodeType: 9,
      activeElement: null,
      createElement(tag: string) {
        return new FakeDomNode(tag, fakeDoc, 1)
      },
      createElementNS(_ns: string, tag: string) {
        return new FakeDomNode(tag, fakeDoc, 1)
      },
      createTextNode(text: string) {
        const node = new FakeDomNode("#text", fakeDoc, 3)
        node.nodeValue = text
        return node
      },
      createComment(text: string) {
        const node = new FakeDomNode("#comment", fakeDoc, 8)
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      Node: FakeDomNode,
      Element: FakeDomNode,
      HTMLElement: FakeDomNode,
      HTMLButtonElement: FakeDomNode,
      HTMLIFrameElement: class {},
      matchMedia: () => ({
        matches: false,
        media: "",
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin

    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("Node", FakeDomNode)
    vi.stubGlobal("Element", FakeDomNode)
    vi.stubGlobal("HTMLElement", FakeDomNode)

    const rootEl = new FakeDomNode("div", fakeDoc, 1)
    let triggerButton: HTMLButtonElement | null = null
    const root = createRoot(rootEl as unknown as HTMLElement)
    try {
      const renderMounted = (child: React.ReactNode) => (
        <AdaptiveBreadcrumb>
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbMenu>
                <AdaptiveBreadcrumbEllipsisTrigger
                  ref={(el) => {
                    triggerButton = el
                  }}
                >
                  {child}
                </AdaptiveBreadcrumbEllipsisTrigger>
              </AdaptiveBreadcrumbMenu>
            </AdaptiveBreadcrumbItem>
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      )

      // 1. Icon-only custom component gets fallback aria-label after mount
      await act(async () => {
        root.render(renderMounted(<IconOnlyGlyph />))
      })
      expect(triggerButton).not.toBeNull()
      expect(triggerButton!.getAttribute("aria-label")).toBe(
        "Toggle breadcrumb menu",
      )

      // 2. Switching to custom component with visible text removes fallback aria-label
      await act(async () => {
        root.render(renderMounted(<TranslatedLabel />))
      })
      expect(triggerButton!.getAttribute("aria-label")).toBeNull()
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = undefined
    }
  })

  it("enforces compile-time sheetSurface narrowing and runtime fallback to drawer when sheet arrives without sheetSurface", () => {
    function _compileTimeTypeChecks() {
      return (
        <>
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumb rejects "sheet" in responsive */}
          <AdaptiveBreadcrumb responsive={{ base: "sheet" }} />
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumb rejects "sheet-left" in responsive */}
          <AdaptiveBreadcrumb responsive={{ base: "sheet-left" }} />
          {/* @ts-expect-error -- AdaptiveBreadcrumb rejects sheetProps */}
          <AdaptiveBreadcrumb sheetProps={{ disablePointerDismissal: true }} />
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumbMenu rejects "sheet" in responsive */}
          <AdaptiveBreadcrumbMenu responsive={{ base: "sheet" }} />
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumbMenu rejects "sheet-left" in responsive */}
          <AdaptiveBreadcrumbMenu responsive={{ base: "sheet-left" }} />
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumbMenu rejects sheetProps */}
          <AdaptiveBreadcrumbMenu
            sheetProps={{ disablePointerDismissal: true }}
          />
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumbItems rejects "sheet" in responsive */}
          <AdaptiveBreadcrumbItems
            items={FIVE_SEGMENTS}
            responsive={{ base: "sheet" }}
          />
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumbItems rejects "sheet-left" in responsive */}
          <AdaptiveBreadcrumbItems
            items={FIVE_SEGMENTS}
            responsive={{ base: "sheet-left" }}
          />
          {/* @ts-expect-error -- omitting sheetSurface on AdaptiveBreadcrumbItems rejects sheetProps */}
          <AdaptiveBreadcrumbItems
            items={FIVE_SEGMENTS}
            sheetProps={{ disablePointerDismissal: true }}
          />
          {/* Positive opt-in compiles cleanly across Breadcrumb, Menu, and Items */}
          <AdaptiveBreadcrumb
            sheetSurface={actionSheetSheetSurface}
            responsive={{ base: "sheet-left", md: "dropdown" }}
          >
            <AdaptiveBreadcrumbList>
              <AdaptiveBreadcrumbItem>
                <AdaptiveBreadcrumbMenu
                  sheetSurface={actionSheetSheetSurface}
                  responsive={{ base: "sheet-right", md: "dropdown" }}
                  sheetProps={{ disablePointerDismissal: true }}
                >
                  <AdaptiveBreadcrumbEllipsisTrigger />
                </AdaptiveBreadcrumbMenu>
              </AdaptiveBreadcrumbItem>
            </AdaptiveBreadcrumbList>
          </AdaptiveBreadcrumb>
          <AdaptiveBreadcrumb>
            <AdaptiveBreadcrumbList>
              <AdaptiveBreadcrumbItems
                items={FIVE_SEGMENTS}
                sheetSurface={actionSheetSheetSurface}
                responsive={{ base: "sheet-left", md: "dropdown" }}
                sheetProps={{ disablePointerDismissal: true }}
              />
            </AdaptiveBreadcrumbList>
          </AdaptiveBreadcrumb>
        </>
      )
    }
    void _compileTimeTypeChecks

    // Runtime fallback: global defaultResponsive resolves "sheet-left" without sheetSurface -> Drawer
    const manualFallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="base"
        defaultResponsive={{ base: "sheet-left" }}
      >
        <AdaptiveBreadcrumb>
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbMenu>
                <AdaptiveBreadcrumbEllipsisTrigger />
                <AdaptiveBreadcrumbMenuContent>
                  <AdaptiveBreadcrumbMenuItem>Docs</AdaptiveBreadcrumbMenuItem>
                </AdaptiveBreadcrumbMenuContent>
              </AdaptiveBreadcrumbMenu>
            </AdaptiveBreadcrumbItem>
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      </ResponsiveProvider>,
    )

    expect(manualFallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(manualFallbackHtml).toContain('data-surface="drawer"')
    expect(manualFallbackHtml).not.toContain('data-slot="sheet-trigger"')

    const itemsFallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="base"
        defaultResponsive={{ base: "sheet-right" }}
      >
        <AdaptiveBreadcrumb>
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItems items={FIVE_SEGMENTS} />
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      </ResponsiveProvider>,
    )

    expect(itemsFallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(itemsFallbackHtml).toContain('data-surface="drawer"')
    expect(itemsFallbackHtml).not.toContain('data-slot="sheet-trigger"')

    // Direct opt-in sheetSurface on AdaptiveBreadcrumbItems forwards to AdaptiveDropdownMenu
    const directItemsSheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveBreadcrumb>
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItems
              items={FIVE_SEGMENTS}
              sheetSurface={actionSheetSheetSurface}
              responsive={{ base: "sheet-right", md: "dropdown" }}
            />
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      </ResponsiveProvider>,
    )

    expect(directItemsSheetHtml).toContain('data-slot="sheet-trigger"')
    expect(directItemsSheetHtml).toContain('data-surface="sheet"')
    expect(directItemsSheetHtml).toContain('data-edge="right"')
  })

  it("keeps adaptive-breadcrumb free of monolithic overlay, sheet, and drilldown imports by default", () => {
    const relPath = "registry/shadcn/ui/navigation/adaptive-breadcrumb.tsx"
    const specs = extractImportSpecifiers(
      fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8"),
      relPath,
    )

    expect(specs).not.toContain("@/components/ui/responsive-overlay")
    expect(specs).not.toContain("@/components/ui/sheet")
    expect(specs).not.toContain("@/components/ui/sheet-surface")
    expect(specs).not.toContain("@/components/ui/action-sheet-sheet-surface")
    expect(specs).not.toContain("@/components/ui/responsive-drilldown")
  })
})

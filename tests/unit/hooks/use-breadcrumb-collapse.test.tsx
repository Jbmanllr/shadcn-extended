// @vitest-environment jsdom
import { memo, useEffect } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  compileBreadcrumbCollapseTable,
  sliceBreadcrumbItems,
  useBreadcrumbCollapse,
  type ResponsiveBreadcrumbCollapseInput,
} from "@/hooks/use-breadcrumb-collapse"
import { responsiveConfig } from "@/lib/responsive-config"

import { installMediaQueries } from "../../setup/media-queries"
import { createTestRoot } from "../../setup/react-client"

const TRAIL = [
  { label: "Home", href: "/" },
  { label: "Workspace", href: "/workspace" },
  { label: "Design System", href: "/workspace/design-system" },
  { label: "Components", href: "/workspace/design-system/components" },
  {
    label: "Breadcrumb",
    href: "/workspace/design-system/components/breadcrumb",
  },
] as const

function BreadcrumbProbe({
  items,
  collapse,
}: {
  readonly items: readonly { readonly label: string }[]
  readonly collapse: ResponsiveBreadcrumbCollapseInput | undefined
}) {
  const result = useBreadcrumbCollapse(items, collapse)
  return (
    <output
      data-collapsed={String(result.isCollapsed)}
      data-head={result.head.map((item) => item.label).join(",")}
      data-middle={result.collapsed.map((item) => item.label).join(",")}
      data-tail={result.tail.map((item) => item.label).join(",")}
    />
  )
}

describe("useBreadcrumbCollapse", () => {
  it("slices middle segments cleanly with numeric and structured collapse rules", () => {
    const mobile = sliceBreadcrumbItems(TRAIL, 2)
    expect(mobile.isCollapsed).toBe(true)
    expect(mobile.head.map((i) => i.label)).toEqual(["Home"])
    expect(mobile.collapsed.map((i) => i.label)).toEqual([
      "Workspace",
      "Design System",
      "Components",
    ])
    expect(mobile.tail.map((i) => i.label)).toEqual(["Breadcrumb"])

    const custom = sliceBreadcrumbItems(TRAIL, {
      maxItems: 3,
      itemsBeforeCollapse: 1,
      itemsAfterCollapse: 2,
    })
    expect(custom.isCollapsed).toBe(true)
    expect(custom.head.map((i) => i.label)).toEqual(["Home"])
    expect(custom.collapsed.map((i) => i.label)).toEqual([
      "Workspace",
      "Design System",
    ])
    expect(custom.tail.map((i) => i.label)).toEqual([
      "Components",
      "Breadcrumb",
    ])

    const single = sliceBreadcrumbItems(TRAIL, 1)
    expect(single.isCollapsed).toBe(true)
    expect(single.head).toEqual([])
    expect(single.collapsed.map((i) => i.label)).toEqual([
      "Home",
      "Workspace",
      "Design System",
      "Components",
    ])
    expect(single.tail.map((i) => i.label)).toEqual(["Breadcrumb"])
  })

  it("returns uncollapsed result when items fit within maxItems or Infinity", () => {
    const exact = sliceBreadcrumbItems(TRAIL, 5)
    expect(exact.isCollapsed).toBe(false)
    expect(exact.head).toBe(TRAIL)
    expect(exact.collapsed).toEqual([])
    expect(exact.tail).toEqual([])

    const infinite = sliceBreadcrumbItems(TRAIL, Infinity)
    expect(infinite.isCollapsed).toBe(false)
    expect(infinite.head).toBe(TRAIL)
  })

  it("compiles mobile-first Breakpoint cascades and computes minMaxItems", () => {
    const compiled = compileBreadcrumbCollapseTable({
      base: 2,
      md: 4,
      lg: Infinity,
    })
    expect(compiled.minMaxItems).toBe(2)
    expect(compiled.transitions).toEqual(["md", "lg"])
    expect(compiled.table.base.maxItems).toBe(2)
    expect(compiled.table.sm.maxItems).toBe(2)
    expect(compiled.table.md.maxItems).toBe(4)
    expect(compiled.table.lg.maxItems).toBe(Infinity)
    expect(compiled.table.xl.maxItems).toBe(Infinity)
  })

  it("resolves deterministically on SSR across ResponsiveProvider ssrBreakpoint tiers", () => {
    const collapse: ResponsiveBreadcrumbCollapseInput = {
      base: 2,
      md: 4,
      lg: Infinity,
    }

    const baseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <BreadcrumbProbe items={TRAIL} collapse={collapse} />
      </ResponsiveProvider>,
    )
    expect(baseHtml).toContain('data-collapsed="true"')
    expect(baseHtml).toContain('data-head="Home"')
    expect(baseHtml).toContain(
      'data-middle="Workspace,Design System,Components"',
    )
    expect(baseHtml).toContain('data-tail="Breadcrumb"')

    const mdHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <BreadcrumbProbe items={TRAIL} collapse={collapse} />
      </ResponsiveProvider>,
    )
    expect(mdHtml).toContain('data-collapsed="true"')
    expect(mdHtml).toContain('data-head="Home"')
    expect(mdHtml).toContain('data-middle="Workspace"')
    expect(mdHtml).toContain('data-tail="Design System,Components,Breadcrumb"')

    const lgHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <BreadcrumbProbe items={TRAIL} collapse={collapse} />
      </ResponsiveProvider>,
    )
    expect(lgHtml).toContain('data-collapsed="false"')
    expect(lgHtml).toContain(
      'data-head="Home,Workspace,Design System,Components,Breadcrumb"',
    )
    expect(lgHtml).toContain('data-middle=""')
  })

  it("skips collapse when items.length <= minMaxItems regardless of ssrBreakpoint", () => {
    const shortTrail = TRAIL.slice(0, 2)
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <BreadcrumbProbe items={shortTrail} collapse={{ base: 2, lg: 5 }} />
      </ResponsiveProvider>,
    )
    expect(html).toContain('data-collapsed="false"')
    expect(html).toContain('data-head="Home,Workspace"')
  })

  it("reuses the cached compiled table across ResponsiveConfig objects sharing breakpoints with differing defaultEdge or defaultResponsive", () => {
    const input: ResponsiveBreadcrumbCollapseInput = {
      base: 2,
      md: 4,
      lg: Infinity,
    }
    const configA = {
      ...responsiveConfig,
      defaultEdge: { drawer: "bottom" as const, sheet: "right" as const },
      defaultResponsive: "md" as const,
    }
    const configB = {
      ...responsiveConfig,
      defaultEdge: { drawer: "top" as const, sheet: "left" as const },
      defaultResponsive: "lg" as const,
    }

    const first = compileBreadcrumbCollapseTable(input, configA)
    const second = compileBreadcrumbCollapseTable(input, configB)
    const narrow = compileBreadcrumbCollapseTable(input, {
      breakpoints: responsiveConfig.breakpoints,
    })

    expect(second).toBe(first)
    expect(narrow).toBe(first)
  })

  it("does not re-render when ResponsiveProvider updates defaultEdge or defaultResponsive", () => {
    const media = installMediaQueries()
    media.setWidth(400)
    const root = createTestRoot()
    const collapse: ResponsiveBreadcrumbCollapseInput = {
      base: 2,
      md: 4,
      lg: Infinity,
    }
    const renderSpy = vi.fn()

    const MemoBreadcrumbProbe = memo(function MemoBreadcrumbProbe() {
      const result = useBreadcrumbCollapse(TRAIL, collapse)
      useEffect(() => {
        renderSpy()
      })
      return (
        <output
          data-collapsed={String(result.isCollapsed)}
          data-tail={result.tail.map((item) => item.label).join(",")}
        />
      )
    })

    root.render(
      <ResponsiveProvider
        defaultEdge={{ drawer: "bottom", sheet: "right" }}
        defaultResponsive="md"
      >
        <MemoBreadcrumbProbe />
      </ResponsiveProvider>,
    )
    expect(renderSpy).toHaveBeenCalledTimes(1)
    expect(
      root.container.querySelector("output")?.getAttribute("data-collapsed"),
    ).toBe("true")

    root.render(
      <ResponsiveProvider
        defaultEdge={{ drawer: "top", sheet: "left" }}
        defaultResponsive="md"
      >
        <MemoBreadcrumbProbe />
      </ResponsiveProvider>,
    )
    expect(renderSpy).toHaveBeenCalledTimes(1)

    root.render(
      <ResponsiveProvider
        defaultEdge={{ drawer: "top", sheet: "left" }}
        defaultResponsive="lg"
      >
        <MemoBreadcrumbProbe />
      </ResponsiveProvider>,
    )
    expect(renderSpy).toHaveBeenCalledTimes(1)

    // Positive control: changing breakpoints does re-render the consumer.
    root.render(
      <ResponsiveProvider
        breakpoints={{ sm: "32rem", md: "40rem", lg: "60rem" }}
        defaultEdge={{ drawer: "top", sheet: "left" }}
        defaultResponsive="lg"
      >
        <MemoBreadcrumbProbe />
      </ResponsiveProvider>,
    )
    expect(renderSpy).toHaveBeenCalledTimes(2)
  })
})

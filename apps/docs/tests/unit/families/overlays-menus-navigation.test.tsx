import fs from "node:fs"
import path from "node:path"
import { createElement, type ReactElement } from "react"
import { renderToReadableStream } from "react-dom/server"
import { MemoryRouter, Route, Routes } from "react-router"
import { describe, expect, it } from "vitest"

import MenusFamilyPage from "../../../src/families/pages/menus"
import NavigationFamilyPage from "../../../src/families/pages/navigation"
import OverlaysFamilyPage from "../../../src/families/pages/overlays"
import FamilyDetailPage from "../../../src/routes/families.$family"

const PAGES_DIR = path.resolve(
  import.meta.dirname,
  "../../../src/families/pages",
)

async function renderStreamToString(element: ReactElement): Promise<string> {
  const stream = await renderToReadableStream(element)
  await stream.allReady
  return await new Response(stream).text()
}

async function renderFamilyRoute(slug: string): Promise<string> {
  return renderStreamToString(
    createElement(
      MemoryRouter,
      { initialEntries: [`/families/${slug}`] },
      createElement(
        Routes,
        null,
        createElement(Route, {
          path: "/families/:family",
          element: createElement(FamilyDetailPage),
        }),
      ),
    ),
  )
}

function extractHeadingLevels(html: string): number[] {
  return Array.from(html.matchAll(/<h([1-6])\b/gi), (match) => Number(match[1]))
}

function assertValidHeadingOrder(
  levels: readonly number[],
  { allowH1 }: { readonly allowH1: boolean },
): void {
  expect(levels.length).toBeGreaterThan(0)
  if (!allowH1) {
    expect(levels).not.toContain(1)
    expect(levels[0]).toBe(2)
  } else {
    expect(levels.filter((level) => level === 1)).toHaveLength(1)
    expect(levels[0]).toBe(1)
  }
  for (let i = 1; i < levels.length; i += 1) {
    const prev = levels[i - 1]!
    const next = levels[i]!
    expect(
      next,
      `heading jumped from h${prev} to h${next} in [${levels.join(", ")}]`,
    ).toBeLessThanOrEqual(prev + 1)
  }
}

function findDuplicateIds(html: string): string[] {
  const counts = new Map<string, number>()
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
    const id = match[1]!
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .filter(([, count]) => count > 1)
    .map(([id, count]) => `${id} (${count}x)`)
}

function extractNavAriaLabels(html: string): string[] {
  return Array.from(html.matchAll(/<nav\b([^>]*)>/gi), (match) => {
    const attrs = match[1] ?? ""
    const labelMatch = /\baria-label="([^"]*)"/i.exec(attrs)
    return labelMatch ? labelMatch[1]!.trim() : ""
  })
}

function assertAcyclicFamilyImports(fileName: string): void {
  const source = fs.readFileSync(path.join(PAGES_DIR, fileName), "utf8")
  expect(source, `${fileName} must not import from docs lib/`).not.toMatch(
    /from\s+["'](?:\.\.\/)+(?:lib|components|build|routes)(?:\/|["'])/,
  )
  expect(
    source,
    `${fileName} must not import from ~/(lib|components|build|routes)`,
  ).not.toMatch(/from\s+["']~\/(?:lib|components|build|routes)(?:\/|["'])/)
}

describe("Overlays family showcase page (#292)", () => {
  const EXTENDED_OVERLAYS = [
    "hybrid-tooltip",
    "responsive-alert-dialog",
    "responsive-dialog",
    "responsive-hover-card",
    "responsive-popover",
    "responsive-sheet",
  ] as const

  const STOCK_OVERLAYS = [
    "alert-dialog",
    "dialog",
    "drawer",
    "hover-card",
    "popover",
    "sheet",
    "tooltip",
  ] as const

  it(
    "renders all 6 extended demos and 7 live stock overlay primitives with valid headings and unique IDs",
    { timeout: 15_000 },
    async () => {
      assertAcyclicFamilyImports("overlays.tsx")

      const standaloneHtml = await renderStreamToString(
        createElement(
          MemoryRouter,
          { initialEntries: ["/families/overlays"] },
          createElement(OverlaysFamilyPage),
        ),
      )

      const standaloneHeadings = extractHeadingLevels(standaloneHtml)
      assertValidHeadingOrder(standaloneHeadings, { allowH1: false })
      expect(standaloneHeadings).toContain(2)
      expect(standaloneHeadings).toContain(3)
      expect(findDuplicateIds(standaloneHtml)).toEqual([])

      // Must replace stub listing placeholder with real live demos
      expect(standaloneHtml).not.toContain("View upstream docs")
      expect(standaloneHtml).not.toContain("Open API reference")

      for (const slug of EXTENDED_OVERLAYS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
        expect(standaloneHtml).toContain(`data-extended-demo="${slug}-demo"`)
      }

      for (const slug of STOCK_OVERLAYS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
      }

      // Live stock interactive overlay triggers
      expect(standaloneHtml).toContain('data-slot="alert-dialog-trigger"')
      expect(standaloneHtml).toContain('data-slot="dialog-trigger"')
      expect(standaloneHtml).toContain('data-slot="drawer-trigger"')
      expect(standaloneHtml).toContain('data-slot="hover-card-trigger"')
      expect(standaloneHtml).toContain('data-slot="popover-trigger"')
      expect(standaloneHtml).toContain('data-slot="sheet-trigger"')
      expect(standaloneHtml).toContain('data-slot="tooltip-trigger"')

      // Full route shell check
      const routeHtml = await renderFamilyRoute("overlays")
      expect(routeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(routeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      assertValidHeadingOrder(extractHeadingLevels(routeHtml), {
        allowH1: true,
      })
      expect(findDuplicateIds(routeHtml)).toEqual([])
    },
  )
})

describe("Menus family showcase page (#292)", () => {
  const EXTENDED_MENUS = [
    "responsive-context-menu",
    "responsive-dropdown-menu",
    "responsive-menubar",
  ] as const

  const STOCK_MENUS = ["context-menu", "dropdown-menu", "menubar"] as const

  it(
    "renders all 3 extended demos and 3 live stock menu primitives with valid headings and unique IDs",
    { timeout: 15_000 },
    async () => {
      assertAcyclicFamilyImports("menus.tsx")

      const menusSource = fs.readFileSync(
        path.join(PAGES_DIR, "menus.tsx"),
        "utf8",
      )
      // Guard shadcn-ui/ui#12330: DropdownMenuContent must opt out of narrow anchor-width pinning
      expect(menusSource).toMatch(
        /<DropdownMenuContent[^>]*className="[^"]*\bw-auto\b/,
      )

      const standaloneHtml = await renderStreamToString(
        createElement(
          MemoryRouter,
          { initialEntries: ["/families/menus"] },
          createElement(MenusFamilyPage),
        ),
      )

      const standaloneHeadings = extractHeadingLevels(standaloneHtml)
      assertValidHeadingOrder(standaloneHeadings, { allowH1: false })
      expect(standaloneHeadings).toContain(2)
      expect(standaloneHeadings).toContain(3)
      expect(findDuplicateIds(standaloneHtml)).toEqual([])

      expect(standaloneHtml).not.toContain("View upstream docs")
      expect(standaloneHtml).not.toContain("Open API reference")

      for (const slug of EXTENDED_MENUS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
        expect(standaloneHtml).toContain(`data-extended-demo="${slug}-demo"`)
      }

      for (const slug of STOCK_MENUS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
      }

      // Live stock interactive menu surfaces
      expect(standaloneHtml).toContain('data-slot="context-menu-trigger"')
      expect(standaloneHtml).toContain('data-slot="dropdown-menu-trigger"')
      expect(standaloneHtml).toContain('data-slot="menubar"')
      expect(standaloneHtml).toContain('data-slot="menubar-trigger"')

      const routeHtml = await renderFamilyRoute("menus")
      expect(routeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(routeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      assertValidHeadingOrder(extractHeadingLevels(routeHtml), {
        allowH1: true,
      })
      expect(findDuplicateIds(routeHtml)).toEqual([])
    },
  )
})

describe("Navigation family showcase page (#292)", () => {
  const EXTENDED_NAVIGATION = [
    "navbar",
    "responsive-action-bar",
    "responsive-breadcrumb",
    "responsive-inspector",
    "responsive-navigation-menu",
    "scroll-progress",
  ] as const

  const STOCK_NAVIGATION = [
    "breadcrumb",
    "navigation-menu",
    "pagination",
    "sidebar",
    "tabs",
  ] as const

  it(
    "renders all 6 extended demos and 5 live stock navigation primitives with globally unique <nav> labels, bounded Sidebar, and single <header>/<main>",
    { timeout: 15_000 },
    async () => {
      assertAcyclicFamilyImports("navigation.tsx")

      const standaloneHtml = await renderStreamToString(
        createElement(
          MemoryRouter,
          { initialEntries: ["/families/navigation"] },
          createElement(NavigationFamilyPage),
        ),
      )

      const standaloneHeadings = extractHeadingLevels(standaloneHtml)
      assertValidHeadingOrder(standaloneHeadings, { allowH1: false })
      expect(standaloneHeadings).toContain(2)
      expect(standaloneHeadings).toContain(3)
      expect(findDuplicateIds(standaloneHtml)).toEqual([])

      expect(standaloneHtml).not.toContain("View upstream docs")
      expect(standaloneHtml).not.toContain("Open API reference")

      for (const slug of EXTENDED_NAVIGATION) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
        expect(standaloneHtml).toContain(`data-extended-demo="${slug}-demo"`)
      }

      for (const slug of STOCK_NAVIGATION) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
      }

      // Live stock interactive navigation primitives
      expect(standaloneHtml).toContain('data-slot="breadcrumb"')
      expect(standaloneHtml).toContain('aria-label="Stock breadcrumb demo"')
      expect(standaloneHtml).toContain('data-slot="navigation-menu"')
      expect(standaloneHtml).toContain(
        'aria-label="Stock navigation menu demo"',
      )
      expect(standaloneHtml).toContain('data-slot="pagination"')
      expect(standaloneHtml).toContain('aria-label="Stock pagination demo"')
      expect(standaloneHtml).toContain('data-slot="sidebar-wrapper"')
      expect(standaloneHtml).toContain('data-slot="sidebar"')
      expect(standaloneHtml).toContain('data-slot="sidebar-trigger"')
      expect(standaloneHtml).toContain(
        'aria-label="Stock sidebar navigation demo"',
      )
      // Bounded collapsible="none" sidebar must not mount fixed desktop sidebar-container
      expect(standaloneHtml).not.toContain('data-slot="sidebar-container"')
      expect(standaloneHtml).toContain('data-slot="tabs"')
      expect(standaloneHtml).toContain('data-slot="tabs-list"')
      expect(standaloneHtml).toContain('data-slot="tabs-trigger"')
      expect(standaloneHtml).toContain('data-slot="tabs-content"')

      // Full route shell check: single <header>, single <main>, globally unique <nav aria-label>
      const routeHtml = await renderFamilyRoute("navigation")
      expect(routeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(routeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      assertValidHeadingOrder(extractHeadingLevels(routeHtml), {
        allowH1: true,
      })
      expect(findDuplicateIds(routeHtml)).toEqual([])

      const navLabels = extractNavAriaLabels(routeHtml)
      expect(navLabels.length).toBeGreaterThanOrEqual(10)
      for (const label of navLabels) {
        expect(
          label.length,
          `every <nav> landmark must have a non-empty aria-label; got [${navLabels.join(", ")}]`,
        ).toBeGreaterThan(0)
      }
      const normalized = navLabels.map((label) => label.toLowerCase())
      expect(
        new Set(normalized).size,
        `duplicate <nav aria-label> detected across /families/navigation: [${navLabels.join(", ")}]`,
      ).toBe(normalized.length)
      expect(normalized.filter((label) => label === "primary")).toHaveLength(1)
    },
  )
})

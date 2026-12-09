import { createElement } from "react"
import { MemoryRouter } from "react-router"
import { describe, expect, it } from "vitest"

import MenusFamilyPage from "../../../src/families/pages/menus"
import NavigationFamilyPage from "../../../src/families/pages/navigation"
import OverlaysFamilyPage from "../../../src/families/pages/overlays"
import {
  assertValidHeadingHierarchy,
  extractNavAriaLabels,
  findDuplicateIds,
  renderFamilyRoute,
  renderStreamToString,
} from "./test-helpers"

describe("Overlays family showcase page", () => {
  const EXTENDED_OVERLAYS = [
    "alert-drawer",
    "drawer-keyboard-shell",
    "hybrid-tooltip",
    "adaptive-alert-dialog",
    "adaptive-dialog",
    "adaptive-hover-card",
    "adaptive-popover",
    "adaptive-sheet",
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
    "renders all 8 extended demos and 7 live stock overlay primitives with valid headings and unique IDs",
    { timeout: 15_000 },
    async () => {
      const standaloneHtml = await renderStreamToString(
        createElement(
          MemoryRouter,
          { initialEntries: ["/families/overlays"] },
          createElement(OverlaysFamilyPage),
        ),
      )

      const standaloneHeadings = assertValidHeadingHierarchy(standaloneHtml, {
        allowH1: false,
        label: "OverlaysFamilyPage",
      })
      expect(standaloneHeadings).toContain(2)
      expect(standaloneHeadings).toContain(3)
      expect(findDuplicateIds(standaloneHtml)).toEqual([])

      for (const slug of EXTENDED_OVERLAYS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
        expect(standaloneHtml).toContain(`data-extended-demo="${slug}-demo"`)
      }

      for (const slug of STOCK_OVERLAYS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
      }

      expect(standaloneHtml).toContain('data-slot="alert-dialog-trigger"')
      expect(standaloneHtml).toContain('data-slot="dialog-trigger"')
      expect(standaloneHtml).toContain('data-slot="drawer-trigger"')
      expect(standaloneHtml).toContain('data-slot="hover-card-trigger"')
      expect(standaloneHtml).toContain('data-slot="popover-trigger"')
      expect(standaloneHtml).toContain('data-slot="sheet-trigger"')
      expect(standaloneHtml).toContain('data-slot="tooltip-trigger"')

      const routeHtml = await renderFamilyRoute("overlays")
      expect(routeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(routeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      assertValidHeadingHierarchy(routeHtml, {
        allowH1: true,
        label: "/families/overlays",
      })
      expect(findDuplicateIds(routeHtml)).toEqual([])
    },
  )
})

describe("Menus family showcase page", () => {
  const EXTENDED_MENUS = [
    "adaptive-context-menu",
    "adaptive-dropdown-menu",
    "adaptive-menubar",
  ] as const

  const STOCK_MENUS = ["context-menu", "dropdown-menu", "menubar"] as const

  it(
    "renders all 3 extended demos and 3 live stock menu primitives with valid headings and unique IDs",
    { timeout: 15_000 },
    async () => {
      const standaloneHtml = await renderStreamToString(
        createElement(
          MemoryRouter,
          { initialEntries: ["/families/menus"] },
          createElement(MenusFamilyPage),
        ),
      )

      const standaloneHeadings = assertValidHeadingHierarchy(standaloneHtml, {
        allowH1: false,
        label: "MenusFamilyPage",
      })
      expect(standaloneHeadings).toContain(2)
      expect(standaloneHeadings).toContain(3)
      expect(findDuplicateIds(standaloneHtml)).toEqual([])

      for (const slug of EXTENDED_MENUS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
        expect(standaloneHtml).toContain(`data-extended-demo="${slug}-demo"`)
      }

      for (const slug of STOCK_MENUS) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
      }

      expect(standaloneHtml).toContain('data-slot="context-menu-trigger"')
      expect(standaloneHtml).toContain('data-slot="dropdown-menu-trigger"')
      expect(standaloneHtml).toContain('data-slot="menubar"')
      expect(standaloneHtml).toContain('data-slot="menubar-trigger"')

      const routeHtml = await renderFamilyRoute("menus")
      expect(routeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(routeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      assertValidHeadingHierarchy(routeHtml, {
        allowH1: true,
        label: "/families/menus",
      })
      expect(findDuplicateIds(routeHtml)).toEqual([])
    },
  )
})

describe("Navigation family showcase page", () => {
  const EXTENDED_NAVIGATION = [
    "navbar",
    "adaptive-action-bar",
    "adaptive-breadcrumb",
    "adaptive-inspector",
    "adaptive-navigation-menu",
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
      const standaloneHtml = await renderStreamToString(
        createElement(
          MemoryRouter,
          { initialEntries: ["/families/navigation"] },
          createElement(NavigationFamilyPage),
        ),
      )

      const standaloneHeadings = assertValidHeadingHierarchy(standaloneHtml, {
        allowH1: false,
        label: "NavigationFamilyPage",
      })
      expect(standaloneHeadings).toContain(2)
      expect(standaloneHeadings).toContain(3)
      expect(findDuplicateIds(standaloneHtml)).toEqual([])

      for (const slug of EXTENDED_NAVIGATION) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
        expect(standaloneHtml).toContain(`data-extended-demo="${slug}-demo"`)
      }

      for (const slug of STOCK_NAVIGATION) {
        expect(standaloneHtml).toContain(`id="${slug}"`)
        expect(standaloneHtml).toContain(`data-family-card="${slug}"`)
      }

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
      expect(standaloneHtml).not.toContain('data-slot="sidebar-container"')
      expect(standaloneHtml).toContain('data-slot="tabs"')
      expect(standaloneHtml).toContain('data-slot="tabs-list"')
      expect(standaloneHtml).toContain('data-slot="tabs-trigger"')
      expect(standaloneHtml).toContain('data-slot="tabs-content"')

      const routeHtml = await renderFamilyRoute("navigation")
      expect(routeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(routeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      assertValidHeadingHierarchy(routeHtml, {
        allowH1: true,
        label: "/families/navigation",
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

import { afterEach, expect, it } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { nextFrames } from "../../setup/browser-helpers"
import { checkOverflow } from "../../setup/overflow/budget"
import { trackOverflowReads } from "../../setup/overflow/reads"
import { BrowseOverflow } from "../../../apps/docs/src/recipes/navigation/browse-overflow"
import { BrowseAncestors } from "../../../apps/docs/src/recipes/navigation/browse-ancestors"
import { NavLink } from "@/components/ui/shadcn-extended/nav-entries"
import { NavLink as AdaptiveLink } from "@/components/ui/shadcn-extended/nav-list"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import { NavigationMenuOverflowList } from "@/components/ui/shadcn-extended/navigation-menu-overflow-list"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import { BreadcrumbOverflowList } from "@/components/ui/shadcn-extended/breadcrumb-overflow-list"

const site = ["Site", "Catalog", "Docs", "Pricing"]
const path = ["Home", "Projects", "Atlas", "API"]

function Header({ adaptive }: { adaptive: boolean }) {
  const Link = adaptive ? AdaptiveLink : NavLink
  const links = site.map((name) => (
    <Link
      id={"site-" + name}
      key={name}
      href={"#" + name.toLowerCase()}
      style={{ width: 80 }}
      active={name === "Docs"}
    >
      {name}
    </Link>
  ))
  return (
    <header>
      <div style={{ width: 320 }}>
        {adaptive ? (
          <BrowseOverflow maxWidth="100%">{links}</BrowseOverflow>
        ) : (
          <NavigationMenu aria-label="Site" className="min-w-0 max-w-none">
            <NavigationMenuOverflowList triggerLabel="More links">
              {links}
            </NavigationMenuOverflowList>
          </NavigationMenu>
        )}
      </div>
      <div style={{ width: 480 }}>
        {adaptive ? (
          <BrowseAncestors />
        ) : (
          <Breadcrumb aria-label="Project path">
            <BreadcrumbOverflowList triggerLabel="Show project ancestors">
              {path.map((name) => (
                <BreadcrumbItem key={name}>
                  <BreadcrumbLink href={"#" + name.toLowerCase()}>
                    {name}
                  </BreadcrumbLink>
                </BreadcrumbItem>
              ))}
              <BreadcrumbItem>
                <BreadcrumbPage>Settings</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbOverflowList>
          </Breadcrumb>
        )}
      </div>
    </header>
  )
}

afterEach(async () => {
  await page.viewport(1280, 900)
})

function destinations(row: Element) {
  return Array.from(row.querySelectorAll("a"), (link) =>
    link.getAttribute("href"),
  )
}

function hrefs(names: string[]) {
  return names.map((name) => "#" + name.toLowerCase())
}

it("Header overflow measurement recovers when column gaps change between zero and a percentage", async () => {
  const reads = trackOverflowReads()
  await render(<Header adaptive={false} />)
  const lists = [
    ["NavigationMenu", document.querySelector<HTMLElement>("header ul")!],
    ["Breadcrumb", document.querySelector<HTMLElement>("header ol")!],
  ] as const
  for (const [, list] of lists) {
    list.style.columnGap = "0px"
    list.parentElement!.style.width = "200px"
  }
  await nextFrames()
  for (const [, list] of lists)
    expect(list.querySelector("button")).not.toBeNull()
  for (const gap of ["5%", "0px"]) {
    reads.reset()
    for (const [, list] of lists) list.style.columnGap = gap
    await nextFrames()
    for (const [name, list] of lists) {
      checkOverflow(name, "gap " + gap, {
        ...reads.counts(list),
        spacingChanged: true,
        affectedBoxes: new Set(),
        affectedStyles: new Set([list]),
      })
      expect(getComputedStyle(list).overflowX).toBe(
        gap === "5%" ? "auto" : "visible",
      )
      expect(Boolean(list.querySelector("button"))).toBe(gap === "0px")
    }
  }
})

it.each(["standalone", "adaptive"])(
  "Header overflow measurement keeps %s allocations, focus and sessions independent",
  async (presentation) => {
    const adaptive = presentation === "adaptive"
    const url = location.href
    await page.viewport(1024, 800)
    await document.fonts.load('14px "Geist Variable"')
    const reads = trackOverflowReads()
    const { unmount } = await render(<Header adaptive={adaptive} />)
    const bar = document.querySelector("header ul")!
    const trail = document.querySelector("header ol")!
    const [navWidth, pathWidth] = Array.from(
      document.querySelectorAll<HTMLElement>("header > div"),
    )
    // Remove the example's 13rem cap so the allocation alone controls the fit.
    trail.closest("nav")!.style.maxWidth = "none"
    const lists = [
      ["NavigationMenu", bar, 5],
      ["Breadcrumb", trail, 7],
    ] as const
    await nextFrames()
    for (const [name, row, count] of lists) {
      const initial = reads.counts(row)
      checkOverflow(name, presentation + " header initial", {
        ...initial,
        phase: "initial",
      })
      expect(initial.observers).toBe(1)
      expect(initial.boxes.size).toBe(count)
      expect(initial.spacing).toBe(1)
      expect(initial.styles.get(row)).toBe(1)
    }

    function verifyRows(nav: string[], ancestors: string[]) {
      expect(destinations(bar)).toEqual(hrefs(nav))
      expect(destinations(trail)).toEqual(hrefs(ancestors))
      expect(trail.querySelectorAll("[aria-current=page]")).toHaveLength(1)
      expect(trail.querySelector("[aria-current=page]")?.textContent).toBe(
        "Settings",
      )
      expect(
        trail.querySelectorAll("[data-slot=breadcrumb-separator]"),
      ).toHaveLength(ancestors.length + Number(ancestors.length < path.length))
      expect(location.href).toBe(url)
    }
    verifyRows(site, path)
    const first = bar.querySelector("a")!
    first.focus()
    for (const [width, trailWidth, nav, ancestors] of [
      [319.875, 480, 3, path],
      [319.875, 250, 3, ["Home", "API"]],
      [200, 208, 2, ["Home"]],
      [116, 150, 1, []],
      [320, 480, 4, path],
      [116, 208, 1, ["Home"]],
    ] as const) {
      reads.reset()
      navWidth.style.width = width + "px"
      pathWidth.style.width = trailWidth + "px"
      await nextFrames()
      for (const [name, row] of lists) {
        checkOverflow(
          name,
          presentation + " header " + width + "/" + trailWidth,
          { ...reads.counts(row), widthOnly: true },
        )
      }
      expect(bar.getBoundingClientRect().width).toBe(width)
      expect(trail.getBoundingClientRect().width).toBe(trailWidth)
      verifyRows(site.slice(0, nav), [...ancestors])
      expect(document.activeElement).toBe(first)
    }

    const navButton = page.getByRole("button", { name: "More links" })
    const pathButton = page.getByRole("button", {
      name: "Show project ancestors",
    })
    for (const [button, other, focus, expected, idle] of [
      [navButton, pathButton, "Docs", site.slice(1), lists[1]],
      [pathButton, navButton, "Atlas", path.slice(1), lists[0]],
    ] as const) {
      const otherTrigger = other.element()
      button.element().focus()
      reads.reset()
      await userEvent.keyboard("{Enter}")
      await nextFrames()
      checkOverflow(idle[0], presentation + " idle sibling", {
        ...reads.counts(idle[1]),
        widthOnly: true,
      })
      await expect
        .element(page.getByRole("menuitem", { name: expected[0] }))
        .toHaveFocus()
      await userEvent.keyboard("{ArrowDown}")
      const item = page.getByRole("menuitem", { name: focus })
      await expect.element(item).toHaveFocus()
      expect(destinations(page.getByRole("menu").element())).toEqual(
        hrefs(expected),
      )
      expect(otherTrigger.ariaExpanded).toBe("false")
      expect(document.querySelectorAll("#site-Docs")).toHaveLength(
        focus === "Docs" ? 1 : 0,
      )
      if (focus === "Docs")
        await expect.element(item).toHaveAttribute("aria-current", "page")
      const sibling = focus === "Docs" ? pathWidth : navWidth
      const previous = sibling.style.width
      sibling.style.width = "480px"
      await nextFrames()
      expect(idle[1].querySelector("button")).toBeNull()
      await expect.element(item).toHaveFocus()
      sibling.style.width = previous
      await nextFrames()
      await expect.element(item).toHaveFocus()
      const restored = other.element()
      await page.viewport(390, 800)
      if (adaptive) {
        const drawer = page.getByRole("dialog", {
          name: focus === "Docs" ? "More destinations" : "Project folders",
        })
        await expect
          .element(drawer.getByRole("link", { name: focus }))
          .toHaveFocus()
        expect(destinations(drawer.element())).toEqual(hrefs(expected))
      } else {
        await nextFrames()
        await expect.element(item).toHaveFocus()
      }
      verifyRows(site.slice(0, 1), ["Home"])
      expect(restored.ariaExpanded).toBe("false")
      await page.viewport(1024, 800)
      await expect.element(item).toHaveFocus()
      await userEvent.keyboard("{Escape}")
      await expect.element(button).toHaveFocus()
      verifyRows(site.slice(0, 1), ["Home"])
      for (const [, row] of lists) expect(reads.counts(row).observers).toBe(1)
    }
    await unmount()
    for (const [name, row] of lists)
      checkOverflow(name, presentation + " header teardown", {
        remaining: reads.remaining(row),
      })
  },
)

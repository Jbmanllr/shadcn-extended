import { createRef, useEffect, type ReactNode } from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { DirectionProvider } from "@base-ui/react/direction-provider"
import { describe, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { NavLink } from "@/components/ui/nav-entries"
import { NavLink as AdaptableLink } from "@/components/ui/nav-list"
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  type NavigationMenuOverflowListProps,
} from "@/components/ui/navigation-menu-overflow-list"
import { nextFrames, withHydratedRoot } from "../../setup/browser-helpers"
import { checkOverflow } from "../../setup/overflow-budget"
import { trackOverflowReads } from "../../setup/overflow-reads"

const names = ["Home", "Products", "Docs", "Plans"]
const host = "NavigationMenu"
const trigger = () => page.getByRole("button", { name: "More links" })
const item = (name: string) => page.getByRole("menuitem", { name, exact: true })
const link = (name: string) => page.getByRole("link", { name, exact: true })
const row = () => document.querySelector("ul")!
const visible = () =>
  [...row().querySelectorAll("a,button")].map((node) => node.textContent)
async function resize(width: number) {
  document.querySelector("header")!.style.width = width + "px"
  await nextFrames()
}

function Header({
  width = 292,
  children,
  ...props
}: NavigationMenuOverflowListProps & { width?: number }) {
  return (
    <header style={{ display: "flex", width }}>
      <NavigationMenu className="min-w-0 max-w-none" aria-label="Resources">
        <NavigationMenuOverflowList
          triggerWidth={40}
          triggerLabel="More links"
          triggerIcon="+"
          style={{ columnGap: 4 }}
          {...props}
        >
          {children ?? (
            <>
              <NavLink href="/home" style={{ width: 60 }}>
                Home
              </NavLink>
              {names.slice(1).map((name) => (
                <NavLink
                  key={name}
                  href={"/" + name}
                  active={name === "Plans"}
                  style={{ width: name === "Products" ? 100 : 60 }}
                >
                  {name}
                </NavLink>
              ))}
            </>
          )}
        </NavigationMenuOverflowList>
      </NavigationMenu>
    </header>
  )
}

it("keeps all entries at the exact painted width with fractional gaps", async () => {
  await render(<Header width={400} style={{ columnGap: 4.1 }} />)
  await nextFrames()
  const end = link("Plans").element()
  const width =
    end.getBoundingClientRect().right - row().getBoundingClientRect().left
  await resize(width)
  expect(visible()).toEqual(names)
  await resize(width - 0.125)
  expect(row().querySelector("button")).not.toBeNull()
  row().style.columnGap = "5%"
  await nextFrames()
  expect(visible()).toEqual(names)
  expect(getComputedStyle(row()).overflowX).toBe("auto")
})

it("reserves em lengths using the button font instead of the row font", async () => {
  await render(
    <Header
      width={106}
      triggerWidth="3em"
      style={{ columnGap: 4, fontSize: 20 }}
    />,
  )
  await nextFrames()
  expect(trigger().element().getBoundingClientRect().width).toBe(42)
  expect(visible()).toEqual(["Home", "+"])
  await resize(105.875)
  expect(visible()).toEqual(["+"])
})

it("returns to the latest destination after a vetoed resize dismissal", async () => {
  const close = vi.fn()
  let veto = true
  await render(
    <Header
      width={160}
      onOpenChange={(open, details) => {
        if (open) return
        close()
        if (veto) details.cancel()
      }}
    />,
  )
  await nextFrames()
  trigger().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Products")).toHaveFocus()
  await resize(292)
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Docs")).toHaveFocus()
  expect(close).toHaveBeenCalledOnce()
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect.element(link("Docs")).toHaveFocus()
  expect(close).toHaveBeenCalledTimes(2)
})

describe("NavigationMenu overflow measurement", () => {
  it("measures the exact leading fit once and keeps the remaining destinations in order", async () => {
    const reads = trackOverflowReads()
    const { unmount } = await render(<Header />)
    await nextFrames()
    const list = row()
    const initial = reads.counts(list)
    checkOverflow(host, "first layout", { ...initial, phase: "initial" })
    expect(initial.observers).toBe(1)
    expect(initial.boxes.size).toBe(5)
    expect(initial.styles.get(list)).toBe(1)
    expect(visible()).toEqual(names)
    link("Home").element().focus()
    for (const [width, shown] of [
      [291.75, 3],
      [160, 1],
      [292, 4],
      [104, 1],
    ] as const) {
      reads.reset()
      await resize(width)
      checkOverflow(host, "allocation " + width, {
        ...reads.counts(list),
        widthOnly: true,
      })
      expect(visible()).toEqual(
        shown === 4 ? names : [...names.slice(0, shown), "+"],
      )
      expect(list.getBoundingClientRect().width).toBe(width)

      expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth)
      if (shown < 4) {
        expect(trigger().element().getBoundingClientRect().width).toBe(40)
        expect(trigger().element().hasAttribute("data-active")).toBe(true)
        expect(trigger().element().hasAttribute("aria-current")).toBe(false)
      }
      expect(document.activeElement).toBe(link("Home").element())
    }
    // A displaced tab stop also exercises the stock composite's focus checks.
    await resize(40)
    expect(visible()).toEqual(["+"])
    await expect.element(trigger()).toHaveFocus()
    await resize(39.75)
    expect(visible()).toEqual(names)
    expect(getComputedStyle(list).overflowX).toBe("auto")
    expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)
    await expect.element(link("Home")).toHaveFocus()
    await resize(40)
    await trigger().click()
    await expect.element(item("Plans")).toHaveAttribute("aria-current", "page")
    expect(
      [...document.querySelectorAll("[role=menuitem]")].map(
        (node) => node.textContent,
      ),
    ).toEqual(names)
    expect(document.querySelectorAll("[aria-current=page]")).toHaveLength(1)
    await unmount()
    checkOverflow(host, "unmount", { remaining: reads.remaining(list) })
  })
})

it.each(["ltr", "rtl"] as const)(
  "reaches the dropdown with stock arrows in %s and returns focus on Escape",
  async (direction) => {
    await render(
      <DirectionProvider direction={direction}>
        <Header width={160} dir={direction} />
      </DirectionProvider>,
    )
    await nextFrames()
    link("Home").element().focus()
    await userEvent.keyboard(
      direction === "ltr" ? "{ArrowRight}" : "{ArrowLeft}",
    )
    await expect.element(trigger()).toHaveFocus()
    await expect.element(trigger()).toHaveAttribute("aria-haspopup", "menu")
    await userEvent.keyboard("{Enter}")
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
    await expect.element(item("Products")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(trigger()).toHaveFocus()
    await userEvent.keyboard(
      direction === "ltr" ? "{ArrowLeft}" : "{ArrowRight}",
    )
    await expect.element(link("Home")).toHaveFocus()
  },
)

it("NavigationMenu overflow measurement refreshes visible, hidden and font sizing independently", async () => {
  function Labels({ first = "Home", last = "Documentation" }) {
    return (
      <Header width={160}>
        <NavLink href="/">{first}</NavLink>
        <NavLink href="/docs">{last}</NavLink>
      </Header>
    )
  }
  const reads = trackOverflowReads()
  const { rerender } = await render(<Labels />)
  await nextFrames()
  const list = row()
  const [, , home, docs] = list.querySelector("[inert]")!.children
  expect(visible()).toEqual(["Home", "+"])
  link("Home").element().focus()
  for (const [phase, labels, affected, expected] of [
    ["visible", <Labels first="Main page" />, [home], ["Main page", "+"]],
    [
      "hidden",
      <Labels first="Main page" last="Status" />,
      [docs],
      ["Main page", "Status"],
    ],
    [
      "global",
      <Labels first="Main page" last="Status" />,
      [home, docs],
      ["Main page", "+"],
    ],
  ] as const) {
    reads.reset()
    if (phase === "global") list.style.letterSpacing = "2px"
    await rerender(labels)
    await nextFrames()
    const counts = reads.counts(list)
    checkOverflow(host, phase + " label sizing", {
      ...counts,
      phase,
      affectedBoxes: new Set(affected),
      affectedStyles: new Set(),
    })
    expect(counts.boxes.size).toBe(affected.length)
    expect(visible()).toEqual(expected)
  }
})

it("hydrates all links without warnings, falls back once for an opaque wrapper and recovers", async () => {
  const errors = vi.spyOn(console, "error")
  const warnings = vi.spyOn(console, "warn")
  const reads = trackOverflowReads()
  function Wrapper({ children }: { children: ReactNode }) {
    return <>{children}</>
  }
  await withHydratedRoot(
    <Header width={160} />,
    async ({ root }) => {
      expect(visible()).toEqual(["Home", "+"])
      expect(errors).not.toHaveBeenCalled()
      expect(warnings).not.toHaveBeenCalled()
      warnings.mockImplementation(() => undefined)
      for (const width of [160, 140]) {
        root.render(
          <Header width={width}>
            <NavLink href="/home">Home</NavLink>
            <Wrapper>
              <NavLink href="/long">A wide application panel</NavLink>
            </Wrapper>
          </Header>,
        )
        await nextFrames()
        expect(visible()).toEqual(["Home", "A wide application panel"])
        expect(getComputedStyle(row()).overflowX).toBe("auto")
      }
      expect(warnings).toHaveBeenCalledOnce()
      root.render(<Header width={160} />)
      await nextFrames()
      expect(visible()).toEqual(["Home", "+"])
      expect(reads.counts(row()).observers).toBe(1)
      expect(errors).not.toHaveBeenCalled()
    },
    {
      beforeHydrate() {
        expect(visible()).toEqual(names)
        expect(getComputedStyle(row()).overflowX).toBe("auto")
        expect(reads.counts(row()).observers).toBe(0)
      },
    },
  )
})

it("moves router declarations with one ref and one icon, allowing native alternatives and cancelled navigation", async () => {
  const ref = createRef<HTMLAnchorElement>()
  const icon = createRef<SVGSVGElement>()
  const onClick = vi.fn()
  const mounted = vi.fn()
  function GuideIcon() {
    useEffect(() => {
      mounted()
    }, [])
    return <svg aria-hidden />
  }
  function Location() {
    return <output>{useLocation().pathname}</output>
  }
  await render(
    <MemoryRouter>
      <Header width={40}>
        <NavLink href="/home" target="_blank">
          <GuideIcon aria-hidden />
          Home
        </NavLink>
        <AdaptableLink
          render={<Link to="/docs" />}
          onClick={(e) => e.preventDefault()}
        >
          Docs
        </AdaptableLink>
        <NavLink
          id="plans"
          data-adaptive-focus="plans"
          ref={ref}
          active
          onClick={onClick}
          render={(props, state) => (
            <Link {...props} to="/plans" data-selected={state.active} />
          )}
        >
          <svg id="icon" aria-hidden ref={icon} />
          Plans
        </NavLink>
      </Header>
      <Location />
    </MemoryRouter>,
  )
  await nextFrames()
  expect(visible()).toEqual(["+"])
  expect(ref.current).toBeNull()
  expect(icon.current).toBeNull()
  expect(mounted).toHaveBeenCalledOnce()
  await trigger().click()
  await expect.element(item("Plans")).toHaveAttribute("href", "/plans")
  expect(document.querySelectorAll("#icon")).toHaveLength(1)
  expect(document.querySelectorAll("#plans")).toHaveLength(1)
  expect(ref.current).toBe(item("Plans").element())
  expect(icon.current).toBe(ref.current?.querySelector("svg"))
  await expect.element(item("Plans")).toHaveAttribute("data-selected", "true")
  for (const [name, init] of [
    ["Home", {}],
    ["Plans", { ctrlKey: true }],
    ["Plans", { button: 1 }],
    ["Docs", {}],
  ] as const) {
    let cancelled = false
    document.addEventListener(
      "click",
      (event) => {
        cancelled = event.defaultPrevented
        event.preventDefault()
      },
      { once: true },
    )
    item(name)
      .element()
      .dispatchEvent(
        new MouseEvent("click", { ...init, bubbles: true, cancelable: true }),
      )
    await nextFrames()
    expect(cancelled).toBe(name === "Docs")
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(page.getByRole("status").element().textContent).toBe("/")
  }
  onClick.mockClear()
  await item("Plans").click()
  await expect.element(page.getByRole("status")).toHaveTextContent("/plans")
  expect(onClick).toHaveBeenCalledOnce()
  expect(mounted).toHaveBeenCalledTimes(2)
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "false")
})

it("NavigationMenu overflow measurement adds no reads to the stock tab stop check on displacement and recovery", async () => {
  function Stock({ collapsed = false }) {
    return (
      <NavigationMenu>
        <NavigationMenuList>
          {collapsed ? (
            <NavigationMenuItem>
              <NavigationMenuLink render={<button type="button">+</button>} />
            </NavigationMenuItem>
          ) : (
            names.map((name) => (
              <NavigationMenuItem key={name}>
                <NavigationMenuLink href={"/" + name}>
                  {name}
                </NavigationMenuLink>
              </NavigationMenuItem>
            ))
          )}
        </NavigationMenuList>
      </NavigationMenu>
    )
  }
  const reads = trackOverflowReads()
  function counts() {
    const sample = reads.counts(row())
    expect(sample.boxes.size).toBe(0)
    return [...sample.styles].map(([node, n]) => [node.tagName, n])
  }
  const stock = await render(<Stock />)
  link("Home").element().focus()
  const stockReads = []
  for (const collapsed of [true, false]) {
    reads.reset()
    await stock.rerender(<Stock collapsed={collapsed} />)
    stockReads.push(counts())
    row().querySelector<HTMLElement>("button,a")!.focus()
  }
  await stock.unmount()
  await render(<Header />)
  await nextFrames()
  link("Home").element().focus()
  for (const [index, width] of [40, 39.75].entries()) {
    reads.reset()
    await resize(width)
    const actual = counts()
    console.info(
      "Tab stop at",
      width,
      "stock",
      stockReads[index],
      "with overflow",
      actual,
    )
    expect(actual).toEqual(stockReads[index])
    expect(actual.length).toBeLessThanOrEqual(1)
    if (actual.length)
      expect(actual[0]).toEqual([index === 0 ? "BUTTON" : "A", 1])
    expect(document.activeElement).toBe(row().querySelector("button,a"))
  }
})

it("requests close before restoring a focused link and retains the dropdown through a veto", async () => {
  const requests = vi.fn()
  let veto = true
  await render(
    <Header
      width={160}
      onOpenChange={(open, details) => {
        if (!open) {
          requests()
          if (veto) details.cancel()
        }
      }}
    />,
  )
  await nextFrames()
  trigger().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Products")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Docs")).toHaveFocus()
  await resize(292)
  expect(requests).toHaveBeenCalledOnce()
  await expect.element(item("Docs")).toHaveFocus()
  expect(visible()).toEqual(["Home", "+"])
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect.element(link("Docs")).toHaveFocus()
  expect(visible()).toEqual(names)
  await resize(160)
  await expect.element(trigger()).toHaveFocus()
  link("Home").element().focus()
  await resize(292)
  await expect.element(link("Home")).toHaveFocus()
  await resize(160)
  trigger().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Products")).toHaveFocus()
  await resize(208)
  await expect.element(link("Products")).toHaveFocus()
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "false")
})

it("accepts one native anchor activation and closes the dropdown", async () => {
  const activated = vi.fn()
  await render(
    <Header width={40}>
      <NavLink href="#start" onClick={activated}>
        Start here
      </NavLink>
    </Header>,
  )
  await nextFrames()
  await trigger().click()
  const destination = item("Start here")
  await expect.element(destination).toHaveAttribute("href", "#start")
  let cancelled = true
  document.addEventListener(
    "click",
    (event) => {
      cancelled = event.defaultPrevented
      event.preventDefault()
    },
    { once: true },
  )
  await destination.click()
  expect(activated).toHaveBeenCalledOnce()
  expect(cancelled).toBe(false)
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "false")
})

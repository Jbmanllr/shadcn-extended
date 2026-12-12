import { createRef, useState, useEffect, type ReactNode } from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { DirectionProvider } from "@base-ui/react/direction-provider"
import { describe, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { NavLink, NavSection } from "@/components/ui/nav-entries"
import { NavLink as AdaptableLink } from "@/components/ui/nav-list"
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  useNavigationMenuOverflow,
  type NavigationMenuOverflowListProps,
  type NavigationMenuOverflowOptions,
} from "@/components/ui/navigation-menu-overflow-list"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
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
          <Header
            width={width}
            style={{ columnGap: 4, fontFamily: "sans-serif" }}
          >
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

function Catalog({ width = 400, title = "Products", sdk = true }) {
  return (
    <Header width={width} style={{ columnGap: 4, fontFamily: "sans-serif" }}>
      <NavLink href="/home" style={{ width: 60 }}>
        Home
      </NavLink>
      <NavSection value="products" title={title}>
        <NavLink href="/sdk" data-adaptive-focus="overview">
          Overview
        </NavLink>
        <NavSection value="tools" title="Tools">
          {sdk && (
            <NavLink
              id="sdk"
              active
              data-adaptive-focus="sdk"
              render={<Link to="/sdk" />}
            >
              SDK
            </NavLink>
          )}
          <NavLink href="/api">API</NavLink>
        </NavSection>
      </NavSection>
      <NavLink href="/about" style={{ width: 100 }}>
        About
      </NavLink>
    </Header>
  )
}

it("NavigationMenu overflow measurement measures only the section title and keeps the submenu in source order", async () => {
  const reads = trackOverflowReads()
  const { unmount } = await render(
    <MemoryRouter>
      <Catalog />
    </MemoryRouter>,
  )
  await nextFrames()
  const list = row()
  const initial = reads.counts(list)
  checkOverflow(host, "section layout", { ...initial, phase: "initial" })
  expect(initial.boxes.size).toBe(4)
  const products = page.getByRole("button", { name: "Products" }).element()
  const actual = products.getBoundingClientRect().width
  expect(
    list.querySelector("[inert]")!.children[3].getBoundingClientRect().width,
  ).toBe(actual)
  link("Home").element().focus()
  for (const [width, shown] of [
    [108 + actual, ["Home", "Products", "+"]],
    [107.75 + actual, ["Home", "+"]],
    [400, ["Home", "Products", "About"]],
    [104, ["Home", "+"]],
  ] as const) {
    reads.reset()
    await resize(width)
    checkOverflow(host, "section allocation " + width, {
      ...reads.counts(list),
      widthOnly: true,
    })
    expect(visible().map((text) => text?.trim())).toEqual(shown)
    expect(document.activeElement).toBe(link("Home").element())
  }
  await expect.element(trigger()).toHaveAttribute("data-active")
  // Keep the pointer outside the submenu during keyboard navigation.
  await link("Home").hover()
  await userEvent.keyboard("{ArrowRight}{Enter}")
  await expect.element(item("Products")).toHaveFocus()
  await userEvent.keyboard("{ArrowRight}")
  await expect.element(item("Overview")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("SDK")).toHaveFocus()
  await expect.element(page.getByRole("group", { name: "Tools" })).toBeVisible()
  await expect.element(item("SDK")).toHaveAttribute("aria-current", "page")
  await expect.element(item("SDK")).toHaveAttribute("href", "/sdk")
  expect(document.querySelectorAll("#sdk")).toHaveLength(1)
  await userEvent.keyboard("{ArrowLeft}")
  await expect.element(item("Products")).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.element(trigger()).toHaveFocus()
  await unmount()
  checkOverflow(host, "section teardown", { remaining: reads.remaining(list) })
})

function Coordinated({
  sdk = true,
  onOpenChange,
  ...options
}: NavigationMenuOverflowOptions & {
  sdk?: boolean
  onOpenChange?: NavigationMenuOverflowListProps["onOpenChange"]
}) {
  const navigation = useNavigationMenuOverflow(options)
  return (
    <header style={{ display: "flex", width: 400 }}>
      <NavigationMenu {...navigation.root} className="min-w-0 max-w-none">
        <NavigationMenuOverflowList
          {...navigation.list}
          onOpenChange={onOpenChange}
          triggerLabel="More links"
          triggerIcon="+"
        >
          <NavLink href="/home">Home</NavLink>
          <NavSection value="products" title="Products">
            <NavLink href="/sdk" data-adaptive-focus="overview">
              Overview
            </NavLink>
            <NavSection value="tools" title="Tools">
              {sdk && (
                <NavLink
                  active
                  data-adaptive-focus="sdk"
                  render={<Link to="/sdk" />}
                >
                  SDK
                </NavLink>
              )}
              <NavLink href="/api">API</NavLink>
            </NavSection>
          </NavSection>
          <NavLink href="/billing">Billing</NavLink>
        </NavigationMenuOverflowList>
      </NavigationMenu>
    </header>
  )
}
const products = () => page.getByRole("button", { name: "Products" })
function Route() {
  return <output>{useLocation().pathname}</output>
}
async function visitSdk() {
  await link("Home").hover()
  products().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(link("Overview")).toBeVisible()
  await userEvent.keyboard("{Tab}")
  await expect.element(link("Overview")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(link("SDK")).toHaveFocus()
}
it("follows a deliberate visit to SDK through both moves with no route change", async () => {
  await render(
    <MemoryRouter>
      <Coordinated />
      <Route />
    </MemoryRouter>,
  )
  await nextFrames()
  await visitSdk()
  await resize(100)
  await expect.element(item("SDK")).toHaveFocus()
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
  await resize(400)
  await expect.element(link("SDK")).toHaveFocus()
  await expect.element(products()).toHaveAttribute("aria-expanded", "true")
  expect(page.getByRole("status").element().textContent).toBe("/")
  await userEvent.keyboard("{Escape}")
  await expect.element(products()).toHaveFocus()
})

it.each(["hover", "click", "keyboard", "inside"])(
  "redistributes a section after %s",
  async (intent) => {
    await render(
      <MemoryRouter>
        <Coordinated />
      </MemoryRouter>,
    )
    await nextFrames()
    await products().hover()
    await expect.element(link("SDK")).toBeVisible()
    if (intent === "click") await products().click()
    if (intent === "keyboard") {
      products().element().focus()
      await userEvent.keyboard("{Enter}")
    }
    if (intent === "inside") link("SDK").element().focus()
    await resize(100)
    await expect
      .element(trigger())
      .toHaveAttribute("aria-expanded", intent === "hover" ? "false" : "true")
    if (intent === "hover") {
      await nextFrames()
      expect(page.getByRole("menu").query()).toBeNull()
    } else {
      await expect.element(item("SDK")).toBeVisible()
      if (intent === "inside") await expect.element(item("SDK")).toHaveFocus()
    }
  },
)

it("keeps the active parent when the focused route vanishes during redistribution", async () => {
  const { rerender } = await render(
    <MemoryRouter>
      <Coordinated />
    </MemoryRouter>,
  )
  await nextFrames()
  await visitSdk()
  await rerender(
    <MemoryRouter>
      <Coordinated sdk={false} />
    </MemoryRouter>,
  )
  await resize(100)
  await expect.element(item("API")).toHaveFocus()
  await resize(400)
  await expect.element(link("API")).toHaveFocus()
})

it("retains both anchors through declined closures and releases the Retraction Lock once", async () => {
  const lock = createBarRetractionLockController()
  const locks: boolean[] = []
  lock.subscribe(() => locks.push(lock.isLocked()))
  let veto = true
  const rootRequest = vi.fn()
  const menuRequest = vi.fn()
  function Controlled() {
    const [value, setValue] = useState<string | null>(null)
    return (
      <Coordinated
        value={value}
        onValueChange={(next, details) => {
          rootRequest(next, details.reason)
          if (!veto || next !== null) setValue(next)
        }}
        onOpenChange={(open, details) => {
          if (!open) {
            menuRequest()
            if (veto) details.cancel()
          }
        }}
      />
    )
  }
  await render(
    <BarRetractionLockContext value={lock}>
      <MemoryRouter>
        <Controlled />
      </MemoryRouter>
    </BarRetractionLockContext>,
  )
  await nextFrames()
  await visitSdk()
  expect(lock.isLocked()).toBe(true)
  await resize(100)
  expect(rootRequest).toHaveBeenLastCalledWith(null, "imperative-action")
  await expect.element(products()).toHaveAttribute("aria-expanded", "true")
  await expect.element(link("SDK")).toHaveFocus()
  veto = false
  await resize(400)
  await resize(100)
  await expect.element(item("SDK")).toHaveFocus()
  veto = true
  await resize(400)
  expect(menuRequest).toHaveBeenCalledOnce()
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
  await expect.element(item("SDK")).toHaveFocus()
  veto = false
  await resize(100)
  await resize(400)
  await expect.element(link("SDK")).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.element(products()).toHaveFocus()
  expect(locks).toEqual([true, false])
})

it("keeps a closed section closed when its trigger returns to the row", async () => {
  await render(
    <MemoryRouter>
      <Coordinated />
    </MemoryRouter>,
  )
  await resize(100)
  trigger().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Products")).toHaveFocus()
  await resize(400)
  await expect.element(products()).toHaveFocus()
  await nextFrames()
  expect(products().element().ariaExpanded).toBe("false")
})

it("dismisses a visited submenu on activation and starts clean on reopening", async () => {
  await render(
    <MemoryRouter>
      <Coordinated />
      <Route />
    </MemoryRouter>,
  )
  await nextFrames()
  await visitSdk()
  await resize(100)
  await expect.element(item("SDK")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(page.getByRole("status")).toHaveTextContent("/sdk")
  await expect.element(trigger()).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Products")).toHaveFocus()
  expect(item("Products").element().ariaExpanded).toBe("false")
})

it("binds the shared overlay controller to a nested dropdown without a second open request", async () => {
  const request = vi.fn()
  const complete = vi.fn()
  function Bound() {
    const overlay = useAdaptiveOverlay({
      nativeSurface: "dropdown",
      onOpenChange: request,
      onOpenChangeComplete: complete,
    })
    return <Coordinated overlay={overlay} />
  }
  await render(
    <MemoryRouter>
      <Bound />
    </MemoryRouter>,
  )
  await nextFrames()
  await visitSdk()
  await resize(100)
  await expect.element(item("SDK")).toHaveFocus()
  await resize(400)
  await expect.element(link("SDK")).toHaveFocus()
  expect(request.mock.calls.map(([open]) => open)).toEqual([true, false])
  expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(1)
})

it("uses the complete scrollable row for unsupported content inside a section", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined)
  await render(
    <Header width={40}>
      <NavSection value="products" title="Products">
        <form>
          <label>
            Filter
            <input />
          </label>
        </form>
      </NavSection>
    </Header>,
  )
  await nextFrames()
  expect(warning).toHaveBeenCalledOnce()
  expect(getComputedStyle(row()).overflowX).toBe("auto")
  await products().click()
  await expect
    .element(page.getByRole("textbox", { name: "Filter" }))
    .toBeVisible()
})

it("NavigationMenu overflow measurement refreshes one visible or hidden section independently", async () => {
  const reads = trackOverflowReads()
  function Labels({ title }: { title: string }) {
    return (
      <MemoryRouter>
        <Catalog width={205} title={title} />
      </MemoryRouter>
    )
  }
  const { rerender } = await render(<Labels title="Products" />)
  await nextFrames()
  const list = row()
  const section = list.querySelector("[inert]")!.children[3]
  await expect.element(products()).toBeVisible()
  for (const [phase, title, shown] of [
    ["visible", "Developer products", false],
    ["hidden", "Shop", true],
    ["global", "Shop", false],
  ] as const) {
    reads.reset()
    if (phase === "global") list.style.letterSpacing = "10px"
    await rerender(<Labels title={title} />)
    await nextFrames()
    const counts = reads.counts(list)
    checkOverflow(host, phase + " section sizing", {
      ...counts,
      phase,
      affectedBoxes: new Set([section]),
      affectedStyles: new Set(),
    })
    expect(counts.boxes.size).toBe(1)
    expect(visible().map((text) => text?.trim())).toEqual(
      shown ? ["Home", title, "+"] : ["Home", "+"],
    )
  }
})

it("keeps the visited section when the trigger is the only control", async () => {
  await render(
    <MemoryRouter>
      <Coordinated />
      <Route />
    </MemoryRouter>,
  )
  await nextFrames()
  await visitSdk()
  await resize(40)
  await expect.element(item("SDK")).toHaveFocus()
  expect(visible()).toEqual(["+"])
  await userEvent.keyboard("{ArrowLeft}")
  await expect.element(item("Products")).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.element(trigger()).toHaveFocus()
  expect(page.getByRole("status").element().textContent).toBe("/")
})

it("honors Escape instead of reopening the section after a declined resize request", async () => {
  const lock = createBarRetractionLockController()
  await render(
    <BarRetractionLockContext value={lock}>
      <MemoryRouter>
        <Coordinated
          onValueChange={(next, details) => {
            if (!next && details.reason === "imperative-action")
              details.cancel()
          }}
        />
      </MemoryRouter>
    </BarRetractionLockContext>,
  )
  await nextFrames()
  await visitSdk()
  await resize(100)
  await expect.element(link("SDK")).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.element(trigger()).toBeVisible()
  await nextFrames()
  expect(trigger().element().ariaExpanded).toBe("false")
  expect(lock.isLocked()).toBe(false)
})

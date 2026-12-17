import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerTitle,
  DrawerHeader,
} from "@/components/ui/drawer"
import {
  BrowseOverflow,
  SiteMenu,
} from "../../../apps/docs/src/recipes/navigation/browse-overflow"
import { createRef, useState, useEffect, type ReactNode } from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { DirectionProvider } from "@base-ui/react/direction-provider"
import { afterEach, describe, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  NavLink,
  NavSection,
} from "@/components/ui/shadcn-extended/nav-entries"
import {
  NavLink as AdaptableLink,
  NavSection as AdaptableSection,
  NavList,
  useNavListOverflow,
} from "@/components/ui/shadcn-extended/nav-list"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  useNavigationMenuOverflow,
  type NavigationMenuOverflowListProps,
  type NavigationMenuOverflowOptions,
} from "@/components/ui/shadcn-extended/navigation-menu-overflow-list"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
import {
  nextFrames,
  pressTab,
  withHydratedRoot,
  tapOverflowTrigger,
} from "../../setup/browser-helpers"
import { checkOverflow } from "../../setup/overflow-budget"
import {
  overflowProbes,
  trackOverflowReads,
  unmeasured,
} from "../../setup/overflow-reads"

const names = ["Home", "Products", "Docs", "Plans"]
const host = "NavigationMenu"
const trigger = () => page.getByRole("button", { name: "More links" })
const item = (name: string) => page.getByRole("menuitem", { name, exact: true })
const link = (name: string) => page.getByRole("link", { name, exact: true })
const row = () => document.querySelector("ul")!
const visible = () =>
  [...row().querySelectorAll("a,button:not([hidden])")].map(
    (node) => node.textContent,
  )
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
    let step = 0
    async function allocate(width: number) {
      reads.reset()
      await resize(width)
      checkOverflow(host, "tab stop transition " + ++step, {
        ...reads.counts(list),
        widthOnly: true,
      })
    }
    await allocate(40)
    expect(visible()).toEqual(["+"])
    await expect.element(trigger()).toHaveFocus()
    await allocate(39.75)
    expect(visible()).toEqual(names)
    expect(getComputedStyle(list).overflowX).toBe("auto")
    expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)
    await expect.element(link("Home")).toHaveFocus()
    await allocate(40)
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
  const [home, docs] = overflowProbes(list).entries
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
        expect(reads.counts(row())).toEqual(unmeasured)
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

it.each([
  ["Home", false],
  ["Plans", false],
  ["Home", true],
  ["Plans", true],
  [null, true],
] as const)(
  "NavigationMenu overflow measurement transfers %s with outside focus %s without reads",
  async (start, outside) => {
    const reads = trackOverflowReads()
    await render(
      <>
        <Header />
        <input aria-label="Search" />
      </>,
    )
    await nextFrames()
    const input = page.getByRole("textbox").element()
    if (start) link(start).element().focus()
    if (outside) input.focus()
    const focus = vi.fn()
    if (outside) row().addEventListener("focusin", focus)
    for (const [index, width] of [40, 39.75, 40, 292].entries()) {
      reads.reset()
      await resize(width)
      checkOverflow(host, "tab stop " + index + " at " + width, {
        ...reads.counts(row()),
        widthOnly: true,
      })
      const grouped = width === 40
      expect(visible()).toEqual(grouped ? ["+"] : names)
      expect(document.activeElement).toBe(
        outside
          ? input
          : grouped
            ? trigger().element()
            : link(start!).element(),
      )
      expect(focus).not.toHaveBeenCalled()
    }
  },
)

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
  const section = overflowProbes(list).entries[1]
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

describe("NavigationMenu overflow measurement with Adaptive", () => {
  afterEach(async () => {
    await page.viewport(1280, 900)
  })

  it("publishes one section path for sibling destinations", async () => {
    const changed = vi.fn()
    function Site() {
      const overlay = useAdaptiveOverlay({ nativeSurface: "dropdown" })
      const navigation = useNavigationMenuOverflow({ overlay })
      const { path } = navigation.drawer
      useEffect(() => {
        changed(path)
      }, [path])
      return <SiteMenu navigation={navigation} maxWidth={144} />
    }
    await page.viewport(1024, 800)
    await render(<Site />)
    await expect.element(trigger()).toBeVisible()
    trigger().element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(item("Products")).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")
    await expect.element(item("Overview")).toHaveFocus()
    changed.mockClear()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("SDK")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("API")).toHaveFocus()
    await userEvent.keyboard("{ArrowUp}")
    await expect.element(item("SDK")).toHaveFocus()
    expect(changed.mock.calls).toEqual([[["products", "tools"]]])
  })

  it("keeps keyboard focus across both Surface Swaps with the pointer resting on Products", async () => {
    await page.viewport(690, 810)
    await render(
      <div className="grid min-h-[80vh] content-center justify-items-center p-4">
        <BrowseOverflow
          maxWidth={145}
          responsive={{ base: "drawer", sm: "dropdown" }}
        />
      </div>,
    )
    await trigger().click()
    await item("Products").click()
    await expect.element(item("Products")).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")
    await expect.element(item("Overview")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("SDK")).toHaveFocus()
    await page.viewport(390, 810)
    await expect.element(link("SDK")).toHaveFocus()
    await nextFrames()
    await expect.element(link("SDK")).toHaveFocus()
    await page.viewport(690, 810)
    await expect.element(item("SDK")).toHaveFocus()
    await nextFrames()
    await expect.element(item("SDK")).toHaveFocus()
    await item("Overview").hover()
    await expect.element(item("Overview")).toHaveFocus()
    await item("Products").hover()
    await expect.element(item("Products")).toHaveFocus()
    await item("Docs").hover()
    await expect.element(item("Docs")).toHaveFocus()
  })

  it("transfers an expanded pointer-opened submenu with its focused link", async () => {
    await page.viewport(1024, 800)
    await render(<BrowseOverflow />)
    await trigger().click()
    await item("Products").hover()
    await item("SDK").hover()
    await expect.element(item("SDK")).toHaveFocus()
    await expect
      .element(item("Products"))
      .toHaveAttribute("aria-expanded", "true")
    await page.viewport(390, 800)
    const panel = page.getByRole("dialog", { name: "More destinations" })
    await expect
      .element(panel.getByRole("link", { name: "SDK" }), { timeout: 2000 })
      .toHaveFocus()
  })

  it("keeps SDK focused in both directions while the recipe width stays fixed", async () => {
    await page.viewport(1024, 800)
    await document.fonts.load('14px "Geist Variable"')
    const reads = trackOverflowReads()
    const { unmount } = await render(<BrowseOverflow />)
    await nextFrames()
    const list = row()
    const initial = reads.counts(list)
    expect(initial.observers).toBe(1)
    expect(initial.boxes.size).toBe(5)
    expect(initial.styles.get(list)).toBe(1)
    expect(visible()).toEqual(["Home", "…"])
    const width = list.clientWidth
    await link("Home").hover()
    trigger().element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(item("Products")).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")
    await expect.element(item("Overview")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("SDK")).toHaveFocus()
    await page.viewport(390, 800)
    const panel = page
      .getByRole("dialog", { name: "More destinations" })
      .getByRole("navigation", { name: "Other links" })
    await expect.element(panel).toBeVisible()
    await expect.element(link("SDK")).toHaveFocus()
    expect(
      Array.from(panel.element().querySelectorAll("a"), (link) =>
        link.getAttribute("href"),
      ),
    ).toEqual(["#overview", "#sdk", "#api", "#docs", "#pricing"])
    expect(visible()).toEqual(["Home", "…"])
    expect(list.clientWidth).toBe(width)
    await page.viewport(1024, 800)
    await expect.element(item("SDK")).toHaveFocus()
    await userEvent.keyboard("{ArrowLeft}")
    await expect.element(item("Products")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(trigger()).toHaveFocus()
    expect(reads.counts(list).observers).toBe(1)
    await unmount()
    checkOverflow(host, "adaptive teardown", {
      remaining: reads.remaining(list),
    })
  })

  it.each(["accordion", "drilldown", "nested-drawer"] as const)(
    "moves the visited %s path on rotation, then unwinds to the trigger",
    async (mode) => {
      await page.viewport(1024, 800)
      await render(<BrowseOverflow mode={mode} maxWidth="35vw" />)
      await nextFrames()
      await visitSdk()
      await expect.element(link("SDK")).toHaveAttribute("aria-current", "page")
      const url = location.href
      for (let turn = 0; turn < 2; turn++) {
        await page.viewport(390, 800)
        await expect.element(page.getByRole("dialog")).toBeVisible()
        await expect.element(link("SDK"), { timeout: 2000 }).toHaveFocus()
        await expect
          .element(link("SDK"))
          .toHaveAttribute("aria-current", "page")
        expect(
          row()
            .querySelector("button:not([hidden])")
            ?.hasAttribute("data-active"),
        ).toBe(true)
        expect(visible()).toEqual(["Home", "…"])
        if (!turn) {
          await page.viewport(1024, 800)
          await expect
            .poll(() => visible().map((text) => text?.trim()))
            .toEqual(["Home", "Products", "Docs", "Pricing"])
          await expect
            .element(products(), { timeout: 2000 })
            .toHaveAttribute("aria-expanded", "true")
          await expect.element(link("SDK"), { timeout: 2000 }).toHaveFocus()
          expect(row().querySelector("button[aria-label]")).toBeNull()
        }
      }
      if (mode !== "accordion") {
        if (mode === "drilldown") await products().click()
        else await userEvent.keyboard("{Escape}")
        await expect
          .element(page.getByRole("button", { name: "Tools" }))
          .toHaveFocus()
        await userEvent.keyboard("{Escape}")
        await expect.element(products()).toHaveFocus()
      }
      await userEvent.keyboard("{Escape}")
      await expect.element(trigger()).toHaveFocus()
      expect(location.href).toBe(url)
      await userEvent.keyboard("{Enter}")
      await expect.element(products()).toBeVisible()
      await expect
        .element(link("SDK"), { timeout: 1500 })
        .not.toBeInTheDocument()
    },
  )

  it("measures adaptive entries once and uses cached labels across allocations and invalidations", async () => {
    await page.viewport(600, 800)
    await document.fonts.load('14px "Geist Variable"')
    const reads = trackOverflowReads()
    const { unmount, rerender } = await render(
      <BrowseOverflow maxWidth={420} />,
    )
    await nextFrames()
    const list = row()
    const initial = reads.counts(list)
    checkOverflow(host, "adaptive initial", { ...initial, phase: "initial" })
    expect(initial.boxes.size).toBe(5)
    expect(initial.styles.get(list)).toBe(1)
    const all = ["Home", "Products", "Docs", "Pricing"]
    const shown = () => visible().map((text) => text?.trim())
    expect(shown()).toEqual(all)
    link("Home").element().focus()
    for (const [width, expected] of [
      [230, ["Home", "Products", "…"]],
      [144, ["Home", "…"]],
      [420, all],
      [140, ["Home", "…"]],
    ] as const) {
      reads.reset()
      list.closest("nav")!.parentElement!.style.maxWidth = width + "px"
      await nextFrames()
      checkOverflow(host, "adaptive width " + width, {
        ...reads.counts(list),
        widthOnly: true,
      })
      expect(shown()).toEqual(expected)
      expect(document.activeElement).toBe(link("Home").element())
    }
    const boxes = overflowProbes(list).entries
    async function changed(
      phase: "visible" | "hidden" | "global",
      changed: Element[],
    ) {
      await nextFrames()
      const counts = reads.counts(list)
      checkOverflow(host, "adaptive " + phase, {
        ...counts,
        phase,
        affectedBoxes: new Set(changed),
        affectedStyles: new Set(),
      })
      expect(counts.boxes.size).toBe(changed.length)
      reads.reset()
    }
    function rename(title: string) {
      return rerender(
        <BrowseOverflow>
          <AdaptableLink href="#home">Start</AdaptableLink>
          <AdaptableSection value="products" title={title}>
            <AdaptableLink href="#sdk">SDK</AdaptableLink>
          </AdaptableSection>
          <AdaptableLink href="#docs">Docs</AdaptableLink>
          <AdaptableLink href="#pricing">Pricing</AdaptableLink>
        </BrowseOverflow>,
      )
    }
    reads.reset()
    await rename("Products")
    await changed("visible", [boxes[0]])
    await rename("Subscriptions")
    await changed("hidden", [boxes[1]])
    list.style.letterSpacing = "1px"
    await changed("global", boxes)
    list.closest("nav")!.parentElement!.style.maxWidth = "500px"
    await nextFrames()
    expect(shown()).toEqual(["Start", "Subscriptions", "Docs", "Pricing"])
    await unmount()
    checkOverflow(host, "adaptive measurements teardown", {
      remaining: reads.remaining(list),
    })
  })

  it.each([false, true])(
    "rotates a hovered section after a confirming click (%s)",
    async (confirmed) => {
      await page.viewport(1024, 800)
      await render(<BrowseOverflow maxWidth="35vw" />)
      await nextFrames()
      await products().hover()
      await expect.element(link("SDK")).toBeVisible()
      if (confirmed) await products().click()
      await page.viewport(390, 800)
      await expect.poll(() => visible()).toEqual(["Home", "…"])
      const panel = page.getByRole("dialog", { name: "More destinations" })
      if (confirmed) {
        await expect.element(panel, { timeout: 2000 }).toBeVisible()
        await expect.element(link("Overview")).toBeVisible()
        await userEvent.keyboard("{Escape}")
      } else {
        await nextFrames()
        expect(panel.query()).toBeNull()
      }
      await expect.element(trigger()).toHaveAttribute("aria-expanded", "false")
    },
  )

  it("retains a custom trigger and SDK after veto, completes one visit on acceptance", async () => {
    const lock = createBarRetractionLockController()
    const locks: boolean[] = []
    lock.subscribe(() => locks.push(lock.isLocked()))
    let veto = true
    const requests = vi.fn((open: boolean, details: { cancel: () => void }) => {
      if (!open && veto) details.cancel()
    })
    const complete = vi.fn()
    function Controlled() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
        onOpenChange: requests,
        onOpenChangeComplete: complete,
      })
      const navigation = useNavigationMenuOverflow({ overlay })
      const drawer = useNavListOverflow(overlay, navigation.drawer)
      return (
        <header style={{ display: "flex", width: 144 }}>
          <NavigationMenu {...navigation.root} className="min-w-0 max-w-none">
            <NavigationMenuOverflowList
              {...navigation.list}
              triggerLabel="More links"
              triggerIcon="More"
              triggerWidth={64}
              overflow={({ trigger, dropdown, items }) => (
                <Adaptive.Surface
                  overlay={overlay}
                  fallback={dropdown}
                  drawer={
                    <Drawer {...drawer.root}>
                      <DrawerTrigger render={trigger} />
                      <DrawerContent {...drawer.content}>
                        <DrawerHeader>
                          <DrawerTitle>All links</DrawerTitle>
                        </DrawerHeader>
                        <NavList
                          role="navigation"
                          aria-label="More destinations"
                          {...drawer.list}
                        >
                          {items}
                        </NavList>
                      </DrawerContent>
                    </Drawer>
                  }
                />
              )}
            >
              <AdaptableLink href="#home">Home</AdaptableLink>
              <AdaptableSection value="products" title="Products">
                <AdaptableSection value="tools" title="Tools">
                  <AdaptableLink href="#sdk">SDK</AdaptableLink>
                </AdaptableSection>
              </AdaptableSection>
              <AdaptableLink href="#pricing">Pricing</AdaptableLink>
            </NavigationMenuOverflowList>
          </NavigationMenu>
        </header>
      )
    }
    await page.viewport(480, 800)
    await render(
      <BarRetractionLockContext value={lock}>
        <Controlled />
      </BarRetractionLockContext>,
    )
    await nextFrames()
    expect(visible()).toEqual(["Home", "More"])
    expect(trigger().element().getBoundingClientRect().width).toBe(64)
    await tapOverflowTrigger(trigger().element())
    await products().click()
    await page.getByRole("button", { name: "Tools" }).click()
    link("SDK").element().focus()
    await resize(400)
    await expect
      .poll(() => requests.mock.calls.map(([open]) => open))
      .toEqual([true, false])
    expect(visible()).toEqual(["Home", "More"])
    await expect.element(link("SDK")).toHaveFocus()
    await page.viewport(1024, 800)
    await expect.element(item("SDK"), { timeout: 2000 }).toHaveFocus()
    expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(0)
    veto = false
    await resize(144)
    await resize(400)
    await expect.element(link("SDK"), { timeout: 2000 }).toHaveFocus()
    expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(1)
    await userEvent.keyboard("{Escape}")
    await expect.element(products()).toHaveFocus()
    expect(locks).toEqual([true, false])
  })

  it("keeps the active route on a modified click and follows the selected link once on touch", async () => {
    const original = location.href
    try {
      await page.viewport(390, 800)
      await render(<BrowseOverflow />)
      await nextFrames()
      await expect.element(trigger()).toHaveAttribute("data-active")
      await tapOverflowTrigger(trigger().element())
      await products().click()
      await page.getByRole("button", { name: "Tools" }).click()
      await expect.element(link("SDK")).toHaveAttribute("aria-current", "page")
      document.addEventListener("click", (event) => event.preventDefault(), {
        once: true,
      })
      link("API")
        .element()
        .dispatchEvent(
          new MouseEvent("click", {
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          }),
        )
      await nextFrames()
      expect(location.href).toBe(original)
      await expect.element(link("SDK")).toHaveAttribute("aria-current", "page")
      await link("Docs").click()
      await expect.poll(() => location.hash).toBe("#docs")
      await expect.element(trigger()).toHaveFocus()
      await userEvent.keyboard("{Enter}")
      await expect
        .element(link("Docs"), { timeout: 1500 })
        .toHaveAttribute("aria-current", "page")
      await products().click()
      await page.getByRole("button", { name: "Tools" }).click()
      await expect.element(link("SDK")).not.toHaveAttribute("aria-current")
      await userEvent.keyboard("{Escape}")
      await expect.element(trigger()).toHaveFocus()
    } finally {
      history.replaceState(null, "", original)
    }
  })

  it("keeps the submenu destination when the prefix shrinks during a Surface Swap", async () => {
    await page.viewport(1024, 800)
    await render(<BrowseOverflow maxWidth="14vw" />)
    await nextFrames()
    expect(visible()).toEqual(["Home", "…"])
    await link("Home").hover()
    trigger().element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(item("Products")).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")
    await expect.element(item("Overview")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("SDK")).toHaveFocus()
    await page.viewport(420, 800)
    await expect.poll(() => visible()).toEqual(["…"])
    await expect.element(link("SDK"), { timeout: 2000 }).toHaveFocus()
    await expect.element(link("Home")).toBeVisible()
    await page.viewport(1024, 800)
    await expect.poll(() => visible()).toEqual(["Home", "…"])
    await expect.element(item("SDK"), { timeout: 2000 }).toHaveFocus()
    await userEvent.keyboard("{ArrowLeft}{Escape}")
    await expect.element(trigger()).toHaveFocus()
  })

  it("returns a direct link after leaving an expanded accordion at a fixed Breakpoint", async () => {
    await page.viewport(480, 800)
    await render(<BrowseOverflow />)
    await nextFrames()
    await trigger().click()
    await products().click()
    await page.getByRole("button", { name: "Tools" }).click()
    link("SDK").element().focus()
    link("Docs").element().focus()
    row().closest("nav")!.parentElement!.style.maxWidth = "420px"
    await expect
      .poll(() => visible().map((text) => text?.trim()))
      .toEqual(["Home", "Products", "Docs", "Pricing"])
    await expect.element(link("Docs"), { timeout: 1500 }).toHaveFocus()
    await expect.element(products()).toHaveAttribute("aria-expanded", "false")
  })

  it("uses the nearest surviving group when the Drawer loses SDK before a Surface Swap", async () => {
    await page.viewport(390, 800)
    const { rerender } = await render(<BrowseOverflow />)
    await nextFrames()
    await trigger().click()
    await products().click()
    await page.getByRole("button", { name: "Tools" }).click()
    link("SDK").element().focus()
    await rerender(
      <BrowseOverflow>
        <AdaptableLink href="#home">Home</AdaptableLink>
        <AdaptableSection value="products" title="Products">
          <AdaptableLink href="#overview">Overview</AdaptableLink>
          <AdaptableSection value="tools" title="Tools">
            <AdaptableLink href="#api">API</AdaptableLink>
          </AdaptableSection>
        </AdaptableSection>
        <AdaptableLink href="#docs">Docs</AdaptableLink>
        <AdaptableLink href="#pricing">Pricing</AdaptableLink>
      </BrowseOverflow>,
    )
    await page.viewport(1024, 800)
    await expect.element(item("API"), { timeout: 1500 }).toHaveFocus()
    await userEvent.keyboard("{ArrowLeft}{Escape}")
    await expect.element(trigger()).toHaveFocus()
  })
})

it("tracks the link following a destination without href", async () => {
  await render(
    <Header>
      <NavLink tabIndex={0} data-adaptive-focus="first" style={{ width: 60 }}>
        First
      </NavLink>
      <NavLink href="#next" style={{ width: 60 }}>
        Next
      </NavLink>
      <NavLink href="#last" style={{ width: 60 }}>
        Last
      </NavLink>
    </Header>,
  )
  await nextFrames()
  link("Next").element().focus()
  await resize(104)
  await expect.element(trigger()).toHaveFocus()
  await resize(292)
  await expect.element(link("Next")).toHaveFocus()
})
it("returns to the trigger after a veto when the next link stays hidden", async () => {
  let veto = true
  const close = vi.fn()
  await render(
    <Header
      width={40}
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
  await expect.element(item("Home")).toHaveFocus()
  await resize(104)
  expect(close).toHaveBeenCalledOnce()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Products")).toHaveFocus()
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect.element(trigger()).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Products")).toHaveFocus()
})

function MutableLinks({
  names,
  width = 104,
  ...props
}: NavigationMenuOverflowListProps & { names: string[]; width?: number }) {
  return (
    <Header width={width} {...props}>
      {names.map((name) => (
        <NavLink key={name} href={"#" + name} style={{ width: 60 }}>
          {name}
        </NavLink>
      ))}
    </Header>
  )
}

it.each([false, true])(
  "follows a reordered destination across the same range (open %s)",
  async (open) => {
    const { rerender } = await render(<MutableLinks names={["A", "B", "C"]} />)
    await nextFrames()
    if (open) {
      trigger().element().focus()
      await userEvent.keyboard("{Enter}")
      await expect.element(item("B")).toHaveFocus()
    } else link("A").element().focus()
    await rerender(<MutableLinks names={["B", "A", "C"]} />)
    await nextFrames()
    await expect.element(open ? link("B") : trigger()).toHaveFocus()
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "false")
  },
)

it.each([false, true])(
  "removes obsolete links and retains the focused menu link (veto %s)",
  async (veto) => {
    const close = vi.fn()
    const header = (names: string[]) => (
      <MutableLinks
        names={names}
        width={40}
        onOpenChange={(open, details) => {
          if (open) return
          close()
          if (veto) details.cancel()
        }}
      />
    )
    const { rerender } = await render(header(["A", "B", "C"]))
    await nextFrames()
    trigger().element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(item("A")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("B")).toHaveFocus()
    await rerender(header(["B", "C"]))
    await nextFrames()
    expect(
      [...document.querySelectorAll("[role=menuitem]")].map(
        (e) => e.textContent,
      ),
    ).toEqual(["B", "C"])
    await expect.element(item("B")).toHaveFocus()
    expect(close).not.toHaveBeenCalled()
  },
)

async function checkIntrinsicFit(reads: ReturnType<typeof trackOverflowReads>) {
  expect(row().scrollWidth).toBeLessThanOrEqual(row().clientWidth)
  const width = trigger().element().getBoundingClientRect().width
  for (const [allocation, shown] of [
    [width + 64, ["Home", "More links"]],
    [width + 63.875, ["More links"]],
    [width - 0.125, names],
  ] as const) {
    reads.reset()
    await resize(allocation)
    checkOverflow(host, "intrinsic trigger allocation " + allocation, {
      ...reads.counts(row()),
      widthOnly: true,
    })
    expect(visible()).toEqual(shown)
  }
  expect(getComputedStyle(row()).overflowX).toBe("auto")
}

it("NavigationMenu overflow measurement reserves the intrinsic width of the labelled trigger", async () => {
  const reads = trackOverflowReads()
  await render(
    <Header width={104} triggerWidth="max-content" triggerIcon="More links" />,
  )
  await nextFrames()
  expect(visible()).toEqual(["More links"])
  await checkIntrinsicFit(reads)
})

it("NavigationMenu overflow measurement sizes a wrapped trigger without duplicating its ref or ID", async () => {
  const reads = trackOverflowReads()
  const ref = vi.fn()
  await render(
    <Header
      width={104}
      triggerWidth="max-content"
      triggerIcon={
        <span ref={ref} id="more" style={{ paddingInline: 4 }}>
          More links
        </span>
      }
    />,
  )
  await nextFrames()
  expect(visible()).toEqual(["More links"])
  expect(document.querySelectorAll("#more")).toHaveLength(1)
  expect(ref).toHaveBeenCalledOnce()
  await checkIntrinsicFit(reads)
})

it("NavigationMenu overflow measurement scrolls for an opaque intrinsic trigger until given a width", async () => {
  const mounted = vi.fn()
  function Label() {
    return <span ref={mounted}>More links</span>
  }
  const header = (triggerWidth: string | number) => (
    <Header
      width={104}
      triggerWidth={triggerWidth}
      triggerIcon={<Label aria-hidden />}
    />
  )
  const { rerender } = await render(header("max-content"))
  await nextFrames()
  expect(visible()).toEqual(names)
  expect(getComputedStyle(row()).overflowX).toBe("auto")
  expect(mounted).not.toHaveBeenCalled()
  await rerender(header(94))
  await nextFrames()
  expect(visible()).toEqual(["More links"])
  expect(mounted).toHaveBeenCalledOnce()
  await rerender(header("max-content"))
  await nextFrames()
  expect(visible()).toEqual(names)
  expect(getComputedStyle(row()).overflowX).toBe("auto")
})

it("keeps a single trigger in Tab order and restores the arrow sequence after collapse", async () => {
  const { unmount } = await render(
    <>
      <input aria-label="Before" />
      <Header />
      <input aria-label="After" />
    </>,
  )
  await resize(40)
  const before = page.getByRole("textbox", { name: "Before" })
  before.element().focus()
  await pressTab()
  await expect.element(trigger()).toHaveFocus()
  expect(page.getByRole("listitem").elements()).toHaveLength(1)
  await pressTab()
  await expect
    .element(page.getByRole("textbox", { name: "After" }))
    .toHaveFocus()
  await resize(292)
  before.element().focus()
  await pressTab()
  for (const name of names) {
    await expect.element(link(name)).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")
  }
  await expect.element(link("Plans")).toHaveFocus()
  await resize(160)
  await expect.element(trigger()).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Products")).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.element(trigger()).toHaveFocus()
  await userEvent.keyboard("{ArrowLeft}")
  await expect.element(link("Home")).toHaveFocus()
  await unmount()
  expect(document.querySelector("[role=menu]")).toBeNull()
})

it.each([false, true])(
  "NavigationMenu overflow measurement transfers a section without reads (outside %s)",
  async (outside) => {
    const reads = trackOverflowReads()
    await render(
      <MemoryRouter>
        <Catalog />
        <input aria-label="Search" />
      </MemoryRouter>,
    )
    await nextFrames()
    products().element().focus()
    const input = page.getByRole("textbox").element()
    if (outside) input.focus()
    for (const [index, width] of [104, 400, 40, 400].entries()) {
      reads.reset()
      await resize(width)
      checkOverflow(host, "section tab stop " + index + " at " + width, {
        ...reads.counts(row()),
        widthOnly: true,
      })
      const grouped = width !== 400
      expect(document.activeElement).toBe(
        outside ? input : grouped ? trigger().element() : products().element(),
      )
      expect(page.getByRole("button").elements()).toHaveLength(1)
    }
  },
)

it("keeps the overflow menu open on closeOnClick={false} NavLink activation and closes on normal router activation", async () => {
  const select = vi.fn()
  function Location() {
    return <output>{useLocation().pathname}</output>
  }
  await render(
    <MemoryRouter>
      <Header width={40}>
        <NavLink href="/home" style={{ width: 60 }}>
          Home
        </NavLink>
        <NavLink
          render={<Link to="/api" />}
          closeOnClick={false}
          style={{ width: 60 }}
        >
          API
        </NavLink>
        <NavLink
          render={<Link to="/sdk" />}
          onClick={select}
          style={{ width: 60 }}
        >
          SDK
        </NavLink>
      </Header>
      <Location />
    </MemoryRouter>,
  )
  await nextFrames()
  trigger().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Home")).toHaveFocus()
  await item("API").click()
  await expect.element(page.getByRole("status")).toHaveTextContent("/api")
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("SDK")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(page.getByRole("status")).toHaveTextContent("/sdk")
  expect(select).toHaveBeenCalledOnce()
  await expect.element(item("SDK")).not.toBeInTheDocument()
})

it("disambiguates colliding NavLink and NavSection data-adaptive-focus keys in the overflow menu", async () => {
  const errors = vi.spyOn(console, "error")
  await render(
    <Header width={40}>
      <NavLink
        href="/custom"
        data-adaptive-focus="section:products"
        style={{ width: 80 }}
      >
        Custom
      </NavLink>
      <NavSection value="products" title="Products">
        <NavLink href="/sdk">SDK</NavLink>
      </NavSection>
    </Header>,
  )
  await nextFrames()
  await trigger().click()
  await expect.element(item("Custom")).toBeVisible()
  const focusKeys = Array.from(
    document.querySelectorAll("[role=menuitem]"),
    (node) => node.getAttribute("data-adaptive-focus"),
  )
  expect(focusKeys).toEqual(["section:products", "section:products#2"])
  expect(errors).not.toHaveBeenCalled()
})

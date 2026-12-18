import { createRef, useEffect, useState } from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { DirectionProvider } from "@base-ui/react/direction-provider"
import { afterEach, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  NavLink,
  NavSection,
} from "@/components/ui/shadcn-extended/nav-entries"
import { NavLink as AdaptableLink } from "@/components/ui/shadcn-extended/nav-list"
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
import { nextFrames, pressTab } from "../../setup/browser-helpers"

afterEach(() => {
  vi.restoreAllMocks()
})

const names = ["Home", "Products", "Docs", "Plans"]
const trigger = () => page.getByRole("button", { name: "More links" })
const item = (name: string) => page.getByRole("menuitem", { name, exact: true })
const link = (name: string) => page.getByRole("link", { name, exact: true })
const products = () => page.getByRole("button", { name: "Products" })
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

function Route() {
  return <output>{useLocation().pathname}</output>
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

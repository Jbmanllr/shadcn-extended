import { StrictMode, createRef, useEffect, type Ref } from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { SiteNav } from "../../../../apps/docs/src/recipes/examples/browse-site"
import { NavListDemo } from "../../../../registry/shadcn/examples/navigation/nav-list-demo"

import {
  NavLink as EntryLink,
  NavSection as EntrySection,
} from "@/components/ui/shadcn-extended/nav-entries"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"
import {
  type NavListMode,
  NavLink,
  NavList,
  NavSection,
  useNavListSession,
} from "@/components/ui/shadcn-extended/nav-list"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import {
  useAdaptiveOverlay,
  type UseAdaptiveOverlayOptions,
} from "@/hooks/use-adaptive-overlay"

afterEach(async () => {
  await page.viewport(1280, 800)
  window.location.hash = ""
})

const button = (name: string) => page.getByRole("button", { name, exact: true })
const link = (name: string) => page.getByRole("link", { name, exact: true })

// macOS WebKit's default traversal skips links unless Option is pressed.
const tab =
  navigator.userAgent.includes("Macintosh") &&
  navigator.userAgent.includes("Version/")
    ? "{Alt>}{Tab}{/Alt}"
    : "{Tab}"

it("navigates direct and nested stock entries by keyboard with real router links", async () => {
  const home = createRef<HTMLAnchorElement>()
  const sdk = createRef<HTMLAnchorElement>()
  const select = vi.fn()
  function Routes() {
    const { pathname } = useLocation()
    return (
      <>
        <NavigationMenu aria-label="Resources">
          <NavigationMenuList>
            <EntryLink
              ref={home}
              render={<Link to="/" />}
              active={pathname === "/"}
            >
              <svg aria-hidden="true" data-testid="home-icon" />
              Home
            </EntryLink>
            <EntrySection title="Products" value="products">
              <EntrySection title="Tools" value="tools">
                <EntryLink
                  ref={sdk}
                  render={(props) => <Link {...props} to="/sdk" />}
                  onClick={select}
                  active={pathname === "/sdk"}
                >
                  SDK
                </EntryLink>
              </EntrySection>
            </EntrySection>
          </NavigationMenuList>
        </NavigationMenu>
        <output>{pathname}</output>
      </>
    )
  }
  await render(
    <MemoryRouter>
      <Routes />
    </MemoryRouter>,
  )
  expect(home.current).toBe(link("Home").element())
  await expect.element(link("Home")).toHaveAttribute("aria-current", "page")
  await expect.element(page.getByTestId("home-icon")).toBeVisible()
  home.current!.focus()
  await userEvent.keyboard("{ArrowRight}")
  await expect.element(button("Products")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(link("SDK")).toBeVisible()
  await userEvent.keyboard(tab)
  await expect.element(link("SDK")).toHaveFocus()
  expect(sdk.current).toBe(link("SDK").element())
  await expect.element(link("SDK")).toHaveAttribute("href", "/sdk")
  await userEvent.keyboard("{Enter}")
  await expect.element(page.getByRole("status")).toHaveTextContent("/sdk")
  expect(select).toHaveBeenCalledOnce()
  await expect.element(link("Home")).not.toHaveAttribute("aria-current")
  await expect.element(link("SDK")).not.toBeInTheDocument()
})

it("opens Products directly after accepting the native preview, leaving Pricing a direct link", async () => {
  await page.viewport(1200, 800)
  await render(
    <StrictMode>
      <NavListDemo />
    </StrictMode>,
  )
  await button("Visible sections").click()
  await button("Products").hover()
  await expect.element(link("Analytics")).toBeVisible()
  await button("Products").click()
  await page.viewport(390, 844)
  await expect.element(page.getByRole("dialog")).toBeVisible()
  await expect.element(link("Analytics")).toBeVisible()
  await userEvent.keyboard("{Escape}")
  await expect.element(button("Products")).toHaveFocus()
  await expect.element(link("Pricing")).toHaveAttribute("href", "#pricing")
  await button("Products").click()
  await expect.element(link("Analytics")).toBeVisible()
  await expect
    .element(page.getByRole("dialog").getByRole("button", { name: "Products" }))
    .not.toBeInTheDocument()
  await userEvent.keyboard("{Escape}")
  await link("Pricing").click()
  expect(location.hash).toBe("#pricing")
})

interface HeaderProps {
  pointer: "fine" | "coarse"
  options?: UseAdaptiveOverlayOptions
  anchor?: Ref<HTMLAnchorElement>
  onSdkFocus?: () => void
  menu?: boolean
  mode?: NavListMode
  hideProducts?: boolean
  hideTools?: boolean
  removed?: boolean
  order?: "original" | "changed" | "removed"
}

function Header({
  pointer,
  options,
  anchor,
  onSdkFocus,
  menu,
  mode,
  hideProducts,
  hideTools,
  removed,
  order = "original",
}: HeaderProps) {
  const overlay = useAdaptiveOverlay(options)
  const nav = useNavListSession(
    overlay,
    <>
      {!hideProducts && (
        <NavSection value="products" title="Products">
          <NavLink
            href="#analytics"
            ref={anchor}
            render={<a onClick={(event) => event.preventDefault()} />}
          >
            Analytics
          </NavLink>
          {!hideTools && (
            <NavSection value="tools" title="Tools">
              <div
                data-adaptive-scroll="tools"
                style={{ overflow: "auto", height: 90 }}
              >
                <div style={{ height: 120 }} />
                {order !== "original" && <NavLink href="#intro">Intro</NavLink>}
                {order !== "removed" && (
                  <NavLink
                    href="#sdk"
                    render={onSdkFocus && <a onFocus={onSdkFocus} />}
                  >
                    SDK
                  </NavLink>
                )}
                {order === "original" && <NavLink href="#intro">Intro</NavLink>}
                <div style={{ height: 80 }} />
              </div>
            </NavSection>
          )}
        </NavSection>
      )}
      <NavSection value="root" title="Company">
        <NavLink href="#about">About</NavLink>
      </NavSection>
      <NavLink href="#pricing" active render={(props) => <a {...props} />}>
        Pricing
      </NavLink>
    </>,
    { mode, entry: menu ? "menu" : "sections", multiple: true },
  )
  return (
    <ResponsiveProvider inputCapability={pointer}>
      <ByInput
        overlay={overlay}
        fine={
          nav.native && (
            <NavigationMenu aria-label="Site" {...nav.native}>
              <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
            </NavigationMenu>
          )
        }
        coarse={
          removed ? null : (
            <Sheet {...nav.root}>
              {nav.triggers ?? (
                <SheetTrigger {...overlay.trigger}>Menu</SheetTrigger>
              )}
              <SheetContent {...nav.content}>
                <SheetTitle>Site</SheetTitle>
                <SheetDescription>Choose a destination</SheetDescription>
                <NavList {...nav.list} />
              </SheetContent>
            </Sheet>
          )
        }
      />
    </ResponsiveProvider>
  )
}

it.each(["hover", "keyboard", "panel", "slow click"])(
  "recognizes %s on a live change of Input Capability",
  async (action) => {
    const anchor = createRef<HTMLAnchorElement>()
    const app = (pointer: HeaderProps["pointer"]) => (
      <StrictMode>
        <Header pointer={pointer} anchor={anchor} />
      </StrictMode>
    )
    const view = await render(app("fine"))
    await button("Products").hover()
    await expect.element(link("Analytics")).toBeVisible()
    expect(anchor.current).toBe(link("Analytics").element())
    if (action === "panel") {
      await link("Analytics").click()
      await expect.element(link("Analytics")).toBeVisible()
    } else if (action === "slow click") {
      await new Promise((resolve) => setTimeout(resolve, 600))
      await button("Products").click()
    } else {
      button("Products").element().focus()
      if (action === "keyboard") await userEvent.keyboard("{ArrowDown}")
    }
    await view.rerender(app("coarse"))
    if (action === "hover") {
      await expect
        .element(button("Products"))
        .toHaveAttribute("aria-haspopup", "dialog")
      await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
      await button("Products").click()
    }
    await expect.element(page.getByRole("dialog")).toBeVisible()
    await expect.element(link("Analytics")).toBeVisible()
    expect(anchor.current).toBe(link("Analytics").element())
    await view.rerender(app("fine"))
    await expect
      .element(button("Products"))
      .toHaveAttribute("aria-expanded", "true")
    await expect.element(link("Analytics")).toBeVisible()
    await expect
      .element(link("Pricing"))
      .toHaveAttribute("aria-current", "page")
    expect(location.hash).toBe("")
    await userEvent.keyboard("{Escape}")
    await expect.element(link("Analytics")).not.toBeInTheDocument()
    await view.rerender(app("coarse"))
    await expect.element(link("Pricing")).toHaveAttribute("href", "#pricing")
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  },
)

it("keeps the accepted section on an opening veto or a controlled refusal", async () => {
  const view = await render(
    <Header
      pointer="coarse"
      options={{
        onOpenChange(_, details) {
          details.cancel()
        },
      }}
    />,
  )
  await button("Company").click()
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  const accepted = { open: true, triggerId: "products" }
  await view.rerender(<Header pointer="fine" options={accepted} />)
  await expect.element(link("Analytics")).toBeVisible()
  await button("Company").click()
  await expect
    .element(button("Company"))
    .toHaveAttribute("aria-expanded", "false")
  await view.rerender(<Header pointer="coarse" options={accepted} />)
  await userEvent.keyboard("{Escape}")
  await expect.element(link("Analytics")).toBeVisible()
  await expect.element(link("About")).not.toBeInTheDocument()
})

it.each(["menu", "sections"])(
  "restores the focused leaf across widths and resets a fresh %s opening",
  async (entry) => {
    await page.viewport(390, 844)
    await render(
      <StrictMode>
        <NavListDemo />
      </StrictMode>,
    )
    if (entry === "sections") await button("Visible sections").click()
    else await button("Open menu").click()
    await button("Products").click()
    await button("Developer SDKs").click()
    const sdk = link("React SDK")
    await expect.element(sdk).toBeVisible()
    sdk.element().focus()
    await page.viewport(1200, 800)
    await expect
      .element(
        page.getByRole("navigation", { name: "Nav list desktop navigation" }),
        { timeout: 2000 },
      )
      .toBeVisible()
    await expect
      .element(button("Products"))
      .toHaveAttribute("aria-expanded", "true")
    await expect.element(sdk, { timeout: 1500 }).toHaveFocus()
    await expect
      .element(link("Analytics"))
      .toHaveAttribute("aria-current", "page")
    await expect.element(link("Pricing")).toBeVisible()
    await page.viewport(390, 844)
    await expect.element(page.getByRole("dialog")).toBeVisible()
    await expect.element(sdk, { timeout: 1500 }).toHaveFocus()
    await expect
      .element(button("Developer SDKs"))
      .toHaveAttribute("aria-expanded", "true")
    await userEvent.keyboard("{Escape}")
    const opener = button(entry === "sections" ? "Products" : "Open menu")
    await expect.element(opener).toHaveFocus()
    await opener.click()
    if (entry === "menu") {
      await expect
        .element(button("Products"))
        .toHaveAttribute("aria-expanded", "false")
      await button("Products").click()
    }
    await expect
      .element(button("Developer SDKs"))
      .toHaveAttribute("aria-expanded", "false")
    expect(location.hash).toBe("")
  },
)

it("prefers focus across expanded sections, restores regional scroll and falls back when SDK disappears", async () => {
  const focused = vi.fn()
  const app = (
    pointer: HeaderProps["pointer"],
    order: HeaderProps["order"],
  ) => (
    <StrictMode>
      <Header pointer={pointer} menu order={order} onSdkFocus={focused} />
    </StrictMode>
  )
  const view = await render(app("coarse", "original"))
  await button("Menu").click()
  await button("Products").click()
  await button("Tools").click()
  await button("Company").click()
  await expect.element(link("About")).toBeVisible()
  const sdk = link("SDK")
  sdk.element().focus()
  expect(focused).toHaveBeenCalledOnce()
  sdk.element().parentElement!.scrollTop = 118
  await view.rerender(app("fine", "changed"))
  await expect.element(sdk).toHaveFocus()
  await expect
    .element(button("Products"))
    .toHaveAttribute("aria-expanded", "true")
  await expect.element(link("Pricing")).toHaveAttribute("aria-current", "page")
  expect(sdk.element().parentElement!.scrollTop).toBe(118)
  await view.rerender(app("coarse", "removed"))
  await expect.element(button("Tools")).toHaveAttribute("aria-expanded", "true")
  await expect
    .element(button("Company"))
    .toHaveAttribute("aria-expanded", "true")
  await expect.element(button("Tools"), { timeout: 1500 }).toHaveFocus()
  await expect.element(link("Intro")).toBeVisible()
  expect(location.hash).toBe("")
})

it("requests a close at the root and waits for acceptance before leaving a whole menu", async () => {
  const app = (pointer: HeaderProps["pointer"], open: boolean) => (
    <Header pointer={pointer} options={{ open }} menu />
  )
  const view = await render(app("coarse", true))
  await view.rerender(app("fine", true))
  await expect.element(page.getByRole("dialog")).toBeVisible()
  await button("Products").click()
  await expect.element(link("Analytics")).toBeVisible()
  await expect
    .element(button("Products"))
    .toHaveAttribute("aria-expanded", "true")
  await view.rerender(app("fine", false))
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
})

it("hands modified clicks to the browser on both presentations", async () => {
  const change = vi.fn()
  const view = await render(
    <Header pointer="coarse" options={{ onOpenChange: change }} />,
  )
  await button("Products").click()
  for (const pointer of ["coarse", "fine"] as const) {
    await view.rerender(
      <Header pointer={pointer} options={{ onOpenChange: change }} />,
    )
    const analytics = link("Analytics")
    await expect.element(analytics).toBeVisible()
    if (pointer === "coarse") await button("Tools").click()
    const intro = link("Intro")
    await expect.element(intro).toBeVisible()
    change.mockClear()
    // Consume the browser's default action after React sees a real modified
    // click. Control+click alone opens the context menu on macOS.
    const received = vi.fn((event: Event) => event.preventDefault())
    window.addEventListener("click", received, { once: true })
    intro.element().dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        metaKey: true,
      }),
    )
    expect(received).toHaveBeenCalledOnce()
    expect(change).not.toHaveBeenCalled()
    await expect.element(intro, { timeout: 1000 }).toBeVisible()
    expect(location.hash).toBe("")
  }
})

it("keeps the last deliberately expanded section when focus is outside the tree", async () => {
  const view = await render(<Header pointer="coarse" menu />)
  await button("Menu").click()
  await button("Products").click()
  await button("Company").click()
  page.getByRole("dialog").element().focus()
  await view.rerender(<Header pointer="fine" menu />)
  await expect.element(link("About")).toBeVisible()
  await button("Products").click()
  await expect.element(link("Analytics")).toBeVisible()
  await view.rerender(<Header pointer="coarse" menu />)
  await expect
    .element(button("Products"))
    .toHaveAttribute("aria-expanded", "true")
  await expect
    .element(button("Company"))
    .toHaveAttribute("aria-expanded", "true")
})

it("keeps keyboard traversal and both router refs in an inline Nav List", async () => {
  const element = createRef<HTMLAnchorElement>()
  const fn = createRef<HTMLAnchorElement>()
  const navigate = vi.fn()
  await render(
    <NavList onNavigate={navigate}>
      <NavLink
        render={
          <a
            href="#account"
            ref={element}
            onClick={(event) => event.preventDefault()}
          />
        }
      >
        Account
      </NavLink>
      <NavLink ref={fn} href="#help" render={(props) => <a {...props} />}>
        Help
      </NavLink>
    </NavList>,
  )
  expect(element.current).toBe(link("Account").element())
  expect(fn.current).toBe(link("Help").element())
  element.current!.focus()
  await userEvent.keyboard("{Enter}" + tab)
  expect(navigate).not.toHaveBeenCalled()
  await expect.element(link("Help")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  expect(navigate).toHaveBeenCalledOnce()
  expect(location.hash).toBe("#help")
})

it.each(["menu", "sections"])(
  "rebuilds the %s Drilldown and unwinds one level per Back or Escape",
  async (entry) => {
    document.documentElement.dir = "rtl"
    try {
      await page.viewport(1200, 800)
      await render(
        <StrictMode>
          <NavListDemo />
        </StrictMode>,
      )
      if (entry === "sections") await button("Visible sections").click()
      await button("Drilldown").click()
      await button("Products").click()
      const sdk = link("React SDK")
      await expect.element(sdk).toBeVisible()
      sdk.element().focus()
      await page.viewport(390, 844)
      await expect.element(page.getByRole("dialog")).toBeVisible()
      await expect.element(sdk, { timeout: 1500 }).toHaveFocus()
      await button(entry === "menu" ? "Products" : "Back").click()
      await expect.element(button("Developer SDKs")).toHaveFocus()
      await expect.element(link("Analytics")).toBeVisible()
      await button("Developer SDKs").click()
      sdk.element().focus()
      await page.viewport(1200, 800)
      await expect.element(link("Pricing")).toBeVisible()
      await expect.element(sdk).toHaveFocus()
      await page.viewport(390, 844)
      await expect.element(page.getByRole("dialog")).toBeVisible()
      await expect.element(sdk).toHaveFocus()
      await userEvent.keyboard("{Escape}")
      await expect.element(button("Developer SDKs")).toHaveFocus()
      if (entry === "menu") {
        await userEvent.keyboard("{Escape}")
        await expect.element(button("Products")).toHaveFocus()
      }
      await userEvent.keyboard("{Escape}")
      await expect
        .element(button(entry === "sections" ? "Products" : "Open menu"))
        .toHaveFocus()
    } finally {
      document.documentElement.dir = "ltr"
    }
  },
)

it.each(["menu", "sections"])(
  "reopens the %s nested Drawer chain, dismissing the front layer first",
  async (entry) => {
    await page.viewport(667, 375)
    const app = (pointer: HeaderProps["pointer"]) => (
      <StrictMode>
        <Header
          pointer={pointer}
          mode="nested-drawer"
          menu={entry === "menu"}
        />
      </StrictMode>
    )
    const view = await render(app("fine"))
    await button("Products").click()
    const sdk = link("SDK")
    await expect.element(sdk).toBeVisible()
    sdk.element().focus()
    await view.rerender(app("coarse"))
    const tools = page.getByRole("dialog", { name: "Tools" })
    await expect.element(tools, { timeout: 1500 }).toBeVisible()
    await expect.element(sdk).toHaveFocus()
    expect(page.getByRole("dialog").elements()).toHaveLength(1)
    await view.rerender(app("fine"))
    await expect.element(link("Pricing"), { timeout: 1500 }).toBeVisible()
    await expect.element(sdk).toHaveFocus()
    await view.rerender(app("coarse"))
    await expect.element(sdk).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(button("Tools")).toHaveFocus()
    await expect.element(link("Analytics")).toBeVisible()
    if (entry === "menu") {
      await userEvent.keyboard("{Escape}")
      await expect.element(button("Products")).toHaveFocus()
    }
    await userEvent.keyboard("{Escape}")
    await expect
      .element(button(entry === "sections" ? "Products" : "Menu"))
      .toHaveFocus()
  },
)

it.each(["drilldown", "nested-drawer"] as const)(
  "returns to the surviving %s view when a section is removed",
  async (mode) => {
    const view = await render(<Header pointer="fine" menu mode={mode} />)
    await button("Products").click()
    await expect.element(link("SDK")).toBeVisible()
    link("SDK").element().focus()
    await view.rerender(<Header pointer="coarse" menu mode={mode} />)
    await expect.element(link("SDK")).toHaveFocus()
    await view.rerender(<Header pointer="coarse" menu mode={mode} hideTools />)
    await expect.element(link("Analytics"), { timeout: 1200 }).toBeVisible()
    await expect.element(button("Tools")).not.toBeInTheDocument()
    await expect
      .poll(() =>
        page.getByRole("dialog").element().contains(document.activeElement),
      )
      .toBe(true)
    await userEvent.keyboard("{Escape}")
    await expect.element(button("Products")).toHaveFocus()
  },
)

it("starts a fresh menu after a Drilldown dismissal interrupted by a swap", async () => {
  await page.viewport(390, 844)
  await render(
    <StrictMode>
      <NavListDemo />
    </StrictMode>,
  )
  await button("Drilldown").click()
  await button("Open menu").click()
  await button("Products").click()
  await button("Developer SDKs").click()
  await expect.element(link("React SDK")).toBeVisible()
  await userEvent.click(
    document.querySelector<HTMLElement>('[data-slot="drawer-viewport"]')!,
    { position: { x: 10, y: 15 } },
  )
  await expect
    .poll(() =>
      document.querySelector('[data-slot="drawer-popup"][data-ending-style]'),
    )
    .not.toBeNull()
  await page.viewport(1200, 844)
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  await page.viewport(390, 844)
  await button("Open menu").click()
  await expect.element(button("Products")).toBeVisible()
  await expect.element(link("React SDK")).not.toBeInTheDocument()
})

it.each(["fine", "coarse"] as const)(
  "leaves a direct section when its only trigger is removed on %s input",
  async (pointer) => {
    const changes = vi.fn()
    const options = { onOpenChange: changes }
    const view = await render(<Header pointer={pointer} options={options} />)
    await button("Products").click()
    await expect.element(link("Analytics")).toBeVisible()
    await view.rerender(
      <Header pointer={pointer} hideProducts options={options} />,
    )
    await expect
      .poll(() => changes.mock.calls.map(([next]) => next))
      .toEqual([true, false])
    await expect
      .element(page.getByRole("dialog"), { timeout: 1200 })
      .not.toBeInTheDocument()
    await button("Company").click()
    await expect.element(link("About")).toBeVisible()
  },
)

it("offers remaining entries when a removed trigger's dismissal is refused", async () => {
  const change = vi.fn()
  const options = { open: true, triggerId: "products", onOpenChange: change }
  const view = await render(<Header pointer="coarse" options={options} />)
  await expect.element(link("Analytics")).toBeVisible()
  await view.rerender(
    <Header pointer="coarse" hideProducts options={options} />,
  )
  const panel = page.getByRole("dialog")
  await expect
    .element(panel.getByRole("button", { name: "Company" }))
    .toBeVisible()
  expect(change).toHaveBeenCalledOnce()
  await panel.getByRole("button", { name: "Company" }).click()
  await expect.element(link("About")).toBeVisible()
})

it("opens a section named root from the whole-menu Drilldown", async () => {
  await render(<Header pointer="coarse" menu mode="drilldown" />)
  await button("Menu").click()
  await button("Company").click()
  await expect.element(link("About"), { timeout: 1000 }).toBeVisible()
  await userEvent.keyboard("{Escape}")
  await expect.element(button("Company")).toHaveFocus()
})

it.each(["drilldown", "accordion"] as const)(
  "keeps %s interactive after vetoing removal of the active menu",
  async (mode) => {
    const close = vi.fn()
    const app = (removed: boolean) => (
      <StrictMode>
        <Header
          pointer="coarse"
          menu
          mode={mode}
          removed={removed}
          options={{
            onOpenChange(next, details) {
              if (!next) {
                close()
                details.cancel()
              }
            },
          }}
        />
      </StrictMode>
    )
    const view = await render(app(false))
    await button("Menu").click()
    await button("Products").click()
    await button("Tools").click()
    await expect.element(link("SDK")).toBeVisible()
    await view.rerender(app(true))
    await expect.poll(() => close.mock.calls.length).toBe(1)
    if (mode === "drilldown") {
      link("SDK").element().focus()
      await userEvent.keyboard("{Escape}")
      await expect.element(button("Tools"), { timeout: 1000 }).toHaveFocus()
      await userEvent.keyboard("{Escape}")
      await expect.element(button("Products"), { timeout: 1000 }).toHaveFocus()
    } else {
      await button("Tools").click()
      await expect
        .element(button("Tools"), { timeout: 1000 })
        .toHaveAttribute("aria-expanded", "false")
    }
    expect(close).toHaveBeenCalledOnce()
  },
)

it.each([false, true])(
  "returns focus to the direct link in Browse Site when the Drawer closes (Products expanded %s)",
  async (expanded) => {
    await page.viewport(390, 844)
    await render(<SiteNav />)
    button("Menu").element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByRole("dialog")).toHaveFocus()
    await userEvent.keyboard(tab)
    await expect.element(button("Products")).toHaveFocus()
    if (expanded) {
      await userEvent.keyboard("{Enter}")
      await expect.element(link("Reports")).toBeVisible()
    }
    const pricing = link("Pricing")
    await userEvent.keyboard(tab.repeat(expanded ? 3 : 1))
    await expect.element(pricing).toHaveFocus()
    await page.viewport(1024, 844)
    await expect
      .element(page.getByRole("navigation", { name: "Site" }))
      .toBeVisible()
    await expect.element(pricing, { timeout: 1500 }).toHaveFocus()
    expect(location.hash).toBe("")
  },
)

it("keeps a focused direct link through a refused close and follows the next focus change", async () => {
  const change = vi.fn()
  const app = (pointer: HeaderProps["pointer"]) => (
    <Header
      pointer={pointer}
      menu
      options={{ open: true, onOpenChange: change }}
    />
  )
  const view = await render(app("coarse"))
  await button("Products").click()
  await expect.element(link("Analytics")).toBeVisible()
  link("Pricing").element().focus()
  await view.rerender(app("fine"))
  await expect.element(link("Pricing")).toHaveFocus()
  await expect
    .element(button("Products"))
    .toHaveAttribute("aria-expanded", "true")
  expect(change).toHaveBeenCalledOnce()
  link("Analytics").element().focus()
  await expect
    .element(page.getByRole("navigation", { name: "Site" }))
    .toBeVisible()
  await expect.element(link("Analytics")).toHaveFocus()
  expect(location.hash).toBe("")
})

it("retreats orphaned views in uncontrolled NavList drilldown under StrictMode stopping at depth 1 and preserves nested section fiber identity", async () => {
  let productsChildMounts = 0

  function MountProbe() {
    useEffect(() => {
      productsChildMounts += 1
    }, [])
    return null
  }

  function UncontrolledDrilldownNav({
    hideProducts = false,
    hideTools = false,
  }: {
    readonly hideProducts?: boolean
    readonly hideTools?: boolean
  }) {
    return (
      <NavList mode="drilldown">
        {!hideProducts ? (
          <NavSection value="products" title="Products">
            <MountProbe />
            <NavLink href="#analytics">Analytics</NavLink>
            {!hideTools ? (
              <NavSection value="tools" title="Tools">
                <NavLink href="#sdk">SDK</NavLink>
              </NavSection>
            ) : null}
          </NavSection>
        ) : null}
        <NavLink href="#pricing">Pricing</NavLink>
      </NavList>
    )
  }

  const view = await render(
    <StrictMode>
      <UncontrolledDrilldownNav />
    </StrictMode>,
  )

  await button("Products").click()
  await expect.element(link("Analytics")).toBeVisible()
  const mountsAtDepth1 = productsChildMounts

  await button("Tools").click()
  await expect.element(link("SDK")).toBeVisible()
  // Ancestor DrilldownView nested passthrough must preserve child fiber identity across depth 1 -> 2
  expect(productsChildMounts).toBe(mountsAtDepth1)

  // Removing depth-2 Tools in uncontrolled NavList under StrictMode must retreat ONCE to Products (depth 1)
  await view.rerender(
    <StrictMode>
      <UncontrolledDrilldownNav hideTools />
    </StrictMode>,
  )
  await expect.element(link("Analytics")).toBeVisible()
  expect(link("Pricing").query()).toBeNull()
  expect(productsChildMounts).toBe(mountsAtDepth1)

  // Removing depth-1 Products retreats cleanly to root
  await view.rerender(
    <StrictMode>
      <UncontrolledDrilldownNav hideProducts hideTools />
    </StrictMode>,
  )
  await expect.element(link("Pricing")).toBeVisible()
  await view.unmount()
})

it("stops controlled NavList drilldown depth-2 orphan retreat at surviving depth 1 and retreats all the way to root on 2-level ancestor removal under StrictMode", async () => {
  const view = await render(
    <StrictMode>
      <Header pointer="coarse" menu mode="drilldown" />
    </StrictMode>,
  )
  await button("Menu").click()
  await button("Products").click()
  await button("Tools").click()
  await expect.element(link("SDK")).toBeVisible()

  // Removing only depth-2 Tools retreats once to surviving Products (depth 1)
  await view.rerender(
    <StrictMode>
      <Header pointer="coarse" menu mode="drilldown" hideTools />
    </StrictMode>,
  )
  await expect.element(link("Analytics"), { timeout: 1200 }).toBeVisible()
  expect(button("Products").query()).toBeNull()
  expect(button("Tools").query()).toBeNull()

  // Re-enter Tools, then remove ancestor Products (both Products and Tools unmount) -> retreats all the way to root
  await view.rerender(
    <StrictMode>
      <Header pointer="coarse" menu mode="drilldown" />
    </StrictMode>,
  )
  await button("Tools").click()
  await expect.element(link("SDK")).toBeVisible()

  await view.rerender(
    <StrictMode>
      <Header pointer="coarse" menu mode="drilldown" hideProducts />
    </StrictMode>,
  )
  await expect.element(button("Company"), { timeout: 1200 }).toBeVisible()
  await expect.element(link("Pricing")).toBeVisible()
  await view.unmount()
})

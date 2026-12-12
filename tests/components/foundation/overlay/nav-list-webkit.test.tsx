import { StrictMode, createRef, type Ref } from "react"
import { afterEach, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { NavListDemo } from "../../../../registry/shadcn/examples/navigation/nav-list-demo"

import { ByInput } from "@/components/ui/by-input"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"
import {
  NavLink,
  NavList,
  NavSection,
  useNavListSession,
} from "@/components/ui/nav-list"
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
}

function Header({ pointer, options, anchor }: HeaderProps) {
  const overlay = useAdaptiveOverlay(options)
  const nav = useNavListSession(
    overlay,
    <>
      <NavSection value="products" title="Products">
        <NavLink
          href="#analytics"
          ref={anchor}
          render={<a onClick={(event) => event.preventDefault()} />}
        >
          Analytics
        </NavLink>
        <NavSection value="tools" title="Tools">
          <NavLink href="#sdk">SDK</NavLink>
        </NavSection>
      </NavSection>
      <NavSection value="company" title="Company">
        <NavLink href="#about">About</NavLink>
      </NavSection>
      <NavLink href="#pricing" active render={(props) => <a {...props} />}>
        Pricing
      </NavLink>
    </>,
  )
  return (
    <ResponsiveProvider inputCapability={pointer}>
      <ByInput
        overlay={overlay}
        fine={
          <NavigationMenu aria-label="Site" {...nav.native}>
            <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
          </NavigationMenu>
        }
        coarse={
          <Sheet {...overlay.root}>
            {nav.triggers}
            <SheetContent {...overlay.content}>
              <SheetTitle>Site</SheetTitle>
              <SheetDescription>Choose a destination</SheetDescription>
              <NavList {...nav.list} />
            </SheetContent>
          </Sheet>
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

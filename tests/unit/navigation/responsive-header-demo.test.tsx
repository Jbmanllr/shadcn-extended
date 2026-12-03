import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveProvider } from "@/components/ui/responsive-provider"

import { ResponsiveHeaderDemo } from "../../../registry/base/examples/navigation/responsive-header-demo"

describe("responsive-header-demo SSR (Node renderToString)", () => {
  it("renders ResponsiveHeader morph-pill overlay markup cleanly with zero runtime errors", () => {
    const html = renderToString(<ResponsiveHeaderDemo />)

    expect(html).toContain('data-slot="responsive-header"')
    expect(html).toContain('data-slot="responsive-header-bar"')
    expect(html).toContain('data-slot="responsive-header-backdrop"')
    expect(html).toContain('data-slot="responsive-header-inset"')
    expect(html).toContain('data-preset="morph-pill"')
    expect(html).toContain('data-flow="overlay"')
    expect(html).toContain('data-chrome="full"')
    expect(html).toContain('data-fill="transparent"')
    expect(html).toContain('data-density="md"')
    expect(html).not.toMatch(/(?:href|src)=["']https?:\/\//i)
  })

  it("composes ResponsiveNavigationMenu across md Native Surface and base Drawer Breakpoints", () => {
    const desktopHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveHeaderDemo />
      </ResponsiveProvider>,
    )

    expect(desktopHtml).toContain('data-slot="navigation-menu"')
    expect(desktopHtml).toContain('data-slot="navigation-menu-list"')
    expect(desktopHtml).toContain("before:w-(--nav-indicator-w,0px)")
    expect(desktopHtml).toContain("Platform")
    expect(desktopHtml).toContain("Features")
    expect(desktopHtml).toContain("Pricing")

    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base" ssrInputCapability="coarse">
        <ResponsiveHeaderDemo />
      </ResponsiveProvider>,
    )

    expect(mobileHtml).toContain('data-slot="responsive-header"')
    expect(mobileHtml).toContain('data-slot="responsive-header-bar"')
    expect(mobileHtml).not.toContain('data-slot="navigation-menu"')
    expect(mobileHtml).toContain("Menu")
  })
})

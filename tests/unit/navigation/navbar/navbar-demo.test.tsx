import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"

import {
  NavbarDemo,
  type NavbarDemoScenario,
  type NavbarDemoView,
} from "../../../../registry/shadcn/examples/navigation/navbar-demo"

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
)

describe("navbar-demo manifest & SSR (Node renderToString)", () => {
  it("declares minimal dependencies in navbar-demo.manifest.json with zero sidebar dependency", () => {
    const manifestPath = path.join(
      rootDir,
      "registry/shadcn/examples/navigation/navbar-demo.manifest.json",
    )
    expect(fs.existsSync(manifestPath)).toBe(true)

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly name: string
      readonly type: string
      readonly dependencies?: readonly string[]
      readonly registryDependencies?: readonly string[]
    }

    expect(manifest.name).toBe("navbar-demo")
    expect(manifest.type).toBe("registry:component")
    expect(manifest.dependencies).toEqual(["lucide-react"])

    const regDeps = manifest.registryDependencies ?? []
    expect(regDeps).toContain("button")
    expect(regDeps).toContain("toggle-group")
    expect(regDeps).toContain("Jbmanllr/shadcn-extended/navbar")
    expect(regDeps).toContain("Jbmanllr/shadcn-extended/nav-list")
    expect(regDeps).toContain("Jbmanllr/shadcn-extended/adaptive")
    expect(regDeps).not.toContain("sidebar")
    for (const dep of regDeps) {
      expect(dep).not.toMatch(/sidebar/i)
    }

    const demoSource = fs.readFileSync(
      path.join(rootDir, "registry/shadcn/examples/navigation/navbar-demo.tsx"),
      "utf8",
    )
    expect(demoSource).not.toContain("@/components/ui/sidebar")
  })

  it("renders default NavbarDemo with the 5-view switcher, NavbarLayout, zero runtime errors, and zero external URLs", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <NavbarDemo />
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-slot="toggle-group"')
    expect(html).toContain('data-slot="navbar-layout"')
    expect(html).toContain('data-slot="navbar"')
    expect(html).toContain('data-slot="navbar-content"')
    expect(html).toContain('data-slot="navbar-inset"')
    expect(html).toContain("Top Bars")
    expect(html).toContain("Bottom Pills")
    expect(html).toContain("On-Demand &amp; Lateral")
    expect(html).toContain("Navigation Rails")
    expect(html).toContain("Dual Bars &amp; Handle")
    expect(html).not.toMatch(/(?:href|src)=["']https?:\/\//i)
  })

  it("renders all 5 representative views cleanly across desktop and mobile SSR Breakpoints", () => {
    const views: readonly NavbarDemoView[] = [
      "top",
      "bottom",
      "on-demand",
      "rail",
      "dual",
    ]

    for (const view of views) {
      for (const bp of ["base", "md"] as const) {
        const html = renderToString(
          <ResponsiveProvider
            ssrBreakpoint={bp}
            ssrInputCapability={bp === "md" ? "fine" : "coarse"}
          >
            <NavbarDemo defaultView={view} />
          </ResponsiveProvider>,
        )

        expect(html).toContain('data-slot="navbar-layout"')
        expect(html).toContain('data-slot="navbar"')
        expect(html).toContain('data-slot="navbar-inset"')
        expect(html).not.toMatch(/(?:href|src)=["']https?:\/\//i)
      }
    }
  })

  it("covers all 11 canonical scenarios plus NavbarBadge and NavbarSeparator without runtime errors", () => {
    const scenarios: readonly NavbarDemoScenario[] = [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]

    // Scenario 1: Hero marketing morph-pill with density & landmarks
    const s1 = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NavbarDemo defaultScenario={1} />
      </ResponsiveProvider>,
    )
    expect(s1).toContain('data-preset="morph-pill"')
    expect(s1).toContain('data-flow="overlay"')
    expect(s1).toContain('data-density="md"')
    expect(s1).toContain("<header")
    expect(s1).toContain("Progress:")

    // Scenario 2: SaaS / Docs top bar with NavList + stock NavigationMenu + minimal/glass/solid preset toggle
    const s2Desktop = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NavbarDemo defaultScenario={2} />
      </ResponsiveProvider>,
    )
    expect(s2Desktop).toContain('data-edge="top"')
    expect(s2Desktop).toContain('data-preset="minimal"')
    expect(s2Desktop).toContain('data-behavior="retractable"')
    expect(s2Desktop).toContain('data-slot="navigation-menu"')
    expect(s2Desktop).toContain('aria-label="Top bar preset"')
    expect(s2Desktop).toContain("Glass")
    expect(s2Desktop).toContain("Minimal")

    const s2Mobile = renderToString(
      <ResponsiveProvider ssrBreakpoint="base" ssrInputCapability="coarse">
        <NavbarDemo defaultScenario={2} />
      </ResponsiveProvider>,
    )
    expect(s2Mobile).not.toContain('data-slot="navigation-menu"')

    // Scenario 3: iOS 26 Liquid Glass mobile floating pill with icon display & NavbarBadge
    const s3 = renderToString(<NavbarDemo defaultScenario={3} />)
    expect(s3).toContain('data-edge="bottom"')
    expect(s3).toContain('data-preset="floating-pill"')
    expect(s3).toContain('data-item-display="icon"')
    expect(s3).toContain('data-slot="navbar-badge"')

    // Scenario 4: Retractable mobile reading bottom bar with hide/lift keyboardBehavior toggle
    const s4 = renderToString(<NavbarDemo defaultScenario={4} />)
    expect(s4).toContain('data-edge="bottom"')
    expect(s4).toContain('data-behavior="retractable"')
    expect(s4).toContain('data-keyboard-behavior="hide"')
    expect(s4).toContain('aria-label="Bottom keyboard behavior"')
    expect(s4).toContain("Lift")

    // Scenario 5: Minimizable iOS 26 bottom pill with NavbarAccessory & NavbarSeparator
    const s5 = renderToString(<NavbarDemo defaultScenario={5} />)
    expect(s5).toContain('data-edge="bottom"')
    expect(s5).toContain('data-behavior="minimizable"')
    expect(s5).toContain('data-slot="navbar-accessory"')
    expect(s5).toContain('data-slot="navbar-separator"')

    // Scenario 6: On-demand toggleable bar (starts inert + hidden when defaultOpen={false}) + scrollBehavior + useNavbarDisclosure
    const s6 = renderToString(<NavbarDemo defaultScenario={6} />)
    expect(s6).toContain('data-behavior="toggleable"')
    expect(s6).toContain('data-closed=""')
    expect(s6).toContain('data-slot="navbar-trigger"')
    expect(s6).toContain("inert")
    expect(s6).toContain("Disclosure:")
    expect(s6).toContain("Closed")
    expect(s6).toContain('aria-label="Toggleable scroll behavior"')

    // Scenario 7: Floating lateral rail retracted by scroll / landmarks
    const s7 = renderToString(<NavbarDemo defaultScenario={7} />)
    expect(s7).toContain('data-edge="right"')
    expect(s7).toContain('data-flow="overlay"')
    expect(s7).toContain('data-chrome="pill"')

    // Scenario 8: Anchored vertical Navigation Rail with inner FAB NavbarAccessory, NavbarBadge & NavbarSeparator
    const s8 = renderToString(<NavbarDemo defaultScenario={8} />)
    expect(s8).toContain('data-edge="left"')
    expect(s8).toContain('data-preset="rail"')
    expect(s8).toContain('data-flow="inline"')
    expect(s8).toContain('data-rail-mode="collapsed"')
    expect(s8).toContain('data-slot="navbar-accessory"')
    expect(s8).toContain('data-scope="content"')
    expect(s8).toContain('data-slot="navbar-badge"')
    expect(s8).toContain('data-slot="navbar-separator"')

    // Scenario 9: Material 3 single-tree adaptive transition (bottom -> left)
    const s9Base = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <NavbarDemo defaultScenario={9} />
      </ResponsiveProvider>,
    )
    const s9Md = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NavbarDemo defaultScenario={9} />
      </ResponsiveProvider>,
    )
    expect(s9Base).toContain('data-edge="bottom"')
    expect(s9Base).toContain('data-chrome="pill"')
    expect(s9Md).toContain('data-edge="left"')
    expect(s9Md).toContain('data-flow="inline"')

    // Scenario 10: Single-tree adaptive transition (bottom -> top) with static landmark="navigation"
    const s10Base = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <NavbarDemo defaultScenario={10} />
      </ResponsiveProvider>,
    )
    const s10Md = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NavbarDemo defaultScenario={10} />
      </ResponsiveProvider>,
    )
    expect(s10Base).toContain('data-edge="bottom"')
    expect(s10Md).toContain('data-edge="top"')
    expect(s10Base.match(/<nav\b/g)).toHaveLength(1)
    expect(s10Md.match(/<nav\b/g)).toHaveLength(1)

    // Scenario 11: Dual independent Navbar instances + cross-bar createNavbarHandle()
    const s11 = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NavbarDemo defaultScenario={11} />
      </ResponsiveProvider>,
    )
    expect(s11.match(/data-slot="navbar"/g)).toHaveLength(2)
    expect(s11).toContain('data-slot="navbar-trigger"')
    expect(s11).toContain("--navbar-offset-top:")
    expect(s11).toContain("--navbar-offset-bottom:")

    expect(scenarios).toHaveLength(11)
  })
})

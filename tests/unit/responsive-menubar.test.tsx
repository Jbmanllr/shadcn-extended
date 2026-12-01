import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveMenubarDemo } from "../../registry/base/examples/responsive-menubar-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveMenubar,
  ResponsiveMenubarCheckboxItem,
  ResponsiveMenubarClose,
  ResponsiveMenubarContent,
  ResponsiveMenubarDescription,
  ResponsiveMenubarFooter,
  ResponsiveMenubarGroup,
  ResponsiveMenubarHeader,
  ResponsiveMenubarItem,
  ResponsiveMenubarLabel,
  ResponsiveMenubarMenu,
  ResponsiveMenubarPortal,
  ResponsiveMenubarRadioGroup,
  ResponsiveMenubarRadioItem,
  ResponsiveMenubarSeparator,
  ResponsiveMenubarShortcut,
  ResponsiveMenubarSub,
  ResponsiveMenubarSubContent,
  ResponsiveMenubarSubTrigger,
  ResponsiveMenubarTitle,
  ResponsiveMenubarTrigger,
  resolveMenubarModal,
} from "@/components/ui/responsive-menubar"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

describe("resolveMenubarModal", () => {
  it('narrows "trap-focus" to true on the "menubar" Native Surface and preserves booleans', () => {
    expect(resolveMenubarModal(true)).toBe(true)
    expect(resolveMenubarModal("trap-focus")).toBe(true)
    expect(resolveMenubarModal(false)).toBe(false)
  })
})

describe("responsive-menubar manifest & capability isolation", () => {
  it("declares exact dependencies with zero use-input-capability and zero motion/react", () => {
    const uiManifest = JSON.parse(
      fs.readFileSync(
        path.resolve("registry/base/ui/responsive-menubar.manifest.json"),
        "utf8",
      ),
    ) as {
      readonly name: string
      readonly type: string
      readonly dependencies: readonly string[]
      readonly registryDependencies: readonly string[]
      readonly meta: { readonly base: string; readonly tier: number }
    }

    expect(uiManifest.name).toBe("responsive-menubar")
    expect(uiManifest.type).toBe("registry:ui")
    expect(uiManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(uiManifest.registryDependencies).toEqual([
      "menubar",
      "drawer",
      "sheet",
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
    ])
    expect(uiManifest.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(
      uiManifest.registryDependencies.some((dep) =>
        dep.includes("use-input-capability"),
      ),
    ).toBe(false)
    expect(uiManifest.dependencies.some((dep) => dep.includes("motion"))).toBe(
      false,
    )

    const demoManifest = JSON.parse(
      fs.readFileSync(
        path.resolve(
          "registry/base/examples/responsive-menubar-demo.manifest.json",
        ),
        "utf8",
      ),
    ) as {
      readonly name: string
      readonly type: string
      readonly registryDependencies: readonly string[]
      readonly meta: { readonly base: string; readonly tier: number }
    }

    expect(demoManifest.name).toBe("responsive-menubar-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(demoManifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-menubar",
    )
  })
})

describe("ResponsiveMenubar SSR", () => {
  it("renders deterministically on the server as menubar at default ssrBreakpoint (md) with all 21 parts", () => {
    const html = renderToString(
      <ResponsiveMenubar>
        <ResponsiveMenubarHeader>
          <ResponsiveMenubarTitle>Application Menu</ResponsiveMenubarTitle>
          <ResponsiveMenubarDescription>
            File, edit, and view commands.
          </ResponsiveMenubarDescription>
        </ResponsiveMenubarHeader>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarPortal>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarGroup>
                <ResponsiveMenubarLabel>Document</ResponsiveMenubarLabel>
                <ResponsiveMenubarItem>
                  New Tab
                  <ResponsiveMenubarShortcut>⌘T</ResponsiveMenubarShortcut>
                </ResponsiveMenubarItem>
                <ResponsiveMenubarCheckboxItem defaultChecked>
                  Show Bookmarks
                </ResponsiveMenubarCheckboxItem>
              </ResponsiveMenubarGroup>
              <ResponsiveMenubarSeparator />
              <ResponsiveMenubarRadioGroup defaultValue="comfortable">
                <ResponsiveMenubarRadioItem value="comfortable">
                  Comfortable
                </ResponsiveMenubarRadioItem>
              </ResponsiveMenubarRadioGroup>
              <ResponsiveMenubarSub>
                <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
                <ResponsiveMenubarSubContent>
                  <ResponsiveMenubarItem>Email link</ResponsiveMenubarItem>
                </ResponsiveMenubarSubContent>
              </ResponsiveMenubarSub>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarPortal>
        </ResponsiveMenubarMenu>
        <ResponsiveMenubarFooter>
          <ResponsiveMenubarClose render={<Button variant="outline" />}>
            Close
          </ResponsiveMenubarClose>
        </ResponsiveMenubarFooter>
      </ResponsiveMenubar>,
    )

    expect(html).toContain('role="menubar"')
    expect(html).toContain('data-slot="menubar"')
    expect(html).toContain('data-surface="menubar"')
    expect(html).toContain("File")
    expect(html).not.toContain("Application Menu")
    expect(html).not.toContain('data-slot="drawer-trigger"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders drawer, sheet, and menubar deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      lg: "menubar",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar responsive={responsive} menuLabel="App Menu">
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="responsive-menubar"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    expect(drawerHtml).toContain("App Menu")
    expect(drawerHtml).not.toContain('role="menubar"')
    expect(drawerHtml).not.toContain('data-slot="menubar-trigger"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsiveMenubar
          responsive={responsive}
          overlayTrigger={<Button variant="secondary">Custom Menu</Button>}
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="responsive-menubar"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    expect(sheetHtml).toContain("Custom Menu")
    expect(sheetHtml).not.toContain('role="menubar"')

    const menubarHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveMenubar responsive={responsive}>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>View</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Reload</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>,
    )

    expect(menubarHtml).toContain('role="menubar"')
    expect(menubarHtml).toContain('data-surface="menubar"')
    expect(menubarHtml).toContain("View")
  })

  it("renders ResponsiveMenubarDemo deterministically on the server across breakpoints", () => {
    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubarDemo />
      </ResponsiveProvider>,
    )
    expect(mobileHtml).toContain('data-surface="drawer"')
    expect(mobileHtml).toContain("Menu")

    const desktopHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveMenubarDemo />
      </ResponsiveProvider>,
    )
    expect(desktopHtml).toContain('role="menubar"')
    expect(desktopHtml).toContain("File")
    expect(desktopHtml).toContain("Edit")
    expect(desktopHtml).toContain("View")
  })
})

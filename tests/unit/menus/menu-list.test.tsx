import fs from "node:fs"
import path from "node:path"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuList,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  useMenuListContext,
} from "@/components/ui/shadcn-extended/menu-list"
import { MenuListDemo } from "../../../registry/shadcn/examples/menus/menu-list-demo"

const MANIFEST_PATH = path.resolve(
  process.cwd(),
  "registry/shadcn/ui/menus/menu-list.manifest.json",
)
const DEMO_MANIFEST_PATH = path.resolve(
  process.cwd(),
  "registry/shadcn/examples/menus/menu-list-demo.manifest.json",
)
const SOURCE_PATH = path.resolve(
  process.cwd(),
  "registry/shadcn/ui/menus/menu-list.tsx",
)

function ContextProbe() {
  const ctx = useMenuListContext()
  return (
    <span data-has-context={ctx !== null ? "true" : "false"}>
      {ctx === null ? "none" : ctx.subMode}
    </span>
  )
}

describe("menu-list unit contracts", () => {
  it("declares exact manifest metadata and zero icon-library dependencies", () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) as {
      name: string
      type: string
      dependencies: string[]
      registryDependencies: string[]
      categories: string[]
      files: Array<{ path: string; type: string; target: string }>
      meta: { base: string; tier: number }
    }

    expect(manifest.name).toBe("menu-list")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 1 })
    expect(manifest.categories).toEqual(["menu", "overlay", "responsive"])
    expect(manifest.dependencies).toEqual(["cn"])
    expect(manifest.dependencies).not.toContain("lucide-react")
    expect(manifest.files).toEqual([
      {
        path: "registry/shadcn/ui/menus/menu-list.tsx",
        type: "registry:ui",
        target: "@ui/shadcn-extended/menu-list.tsx",
      },
    ])
    expect(manifest.registryDependencies).toEqual(
      expect.arrayContaining([
        "button",
        "drawer",
        "dropdown-menu",
        "separator",
        "Jbmanllr/shadcn-extended/dom-utils",
        "Jbmanllr/shadcn-extended/drilldown",
        "Jbmanllr/shadcn-extended/react-utils",
        "Jbmanllr/shadcn-extended/roving-core",
        "Jbmanllr/shadcn-extended/use-drilldown",
      ]),
    )

    const source = fs.readFileSync(SOURCE_PATH, "utf8")
    expect(source).not.toMatch(/from\s+["']lucide-react["']/)

    const demoManifest = JSON.parse(
      fs.readFileSync(DEMO_MANIFEST_PATH, "utf8"),
    ) as {
      name: string
      type: string
      registryDependencies: string[]
    }
    expect(demoManifest.name).toBe("menu-list-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/menu-list",
    )
  })

  it("returns null from useMenuListContext outside <MenuList> and provides subMode inside", () => {
    const outsideHtml = renderToStaticMarkup(<ContextProbe />)
    expect(outsideHtml).toContain('data-has-context="false"')
    expect(outsideHtml).toContain(">none<")

    const drilldownHtml = renderToStaticMarkup(
      <MenuList>
        <ContextProbe />
      </MenuList>,
    )
    expect(drilldownHtml).toContain('data-has-context="true"')
    expect(drilldownHtml).toContain(">drilldown<")

    const nestedDrawerHtml = renderToStaticMarkup(
      <MenuList subMode="nested-drawer">
        <ContextProbe />
      </MenuList>,
    )
    expect(nestedDrawerHtml).toContain('data-has-context="true"')
    expect(nestedDrawerHtml).toContain(">nested-drawer<")
  })

  it("renders SSR-safe markup for all Menu* sub-parts inside <MenuList>", () => {
    const html = renderToStaticMarkup(
      <MenuList onClose={vi.fn()}>
        <MenuGroup>
          <MenuLabel>Document</MenuLabel>
          <MenuItem>
            Rename
            <MenuShortcut>⌘R</MenuShortcut>
          </MenuItem>
          <MenuItem variant="destructive">Delete</MenuItem>
          <MenuSub id="share" label="Share">
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuGroup>
        <MenuSeparator />
        <MenuCheckboxItem defaultChecked>Pinned</MenuCheckboxItem>
        <MenuRadioGroup defaultValue="comfortable">
          <MenuRadioItem value="compact">Compact</MenuRadioItem>
          <MenuRadioItem value="comfortable">Comfortable</MenuRadioItem>
        </MenuRadioGroup>
      </MenuList>,
    )

    expect(html).toContain('role="menu"')
    expect(html).toContain('role="group"')
    expect(html).toContain('role="menuitem"')
    expect(html).toContain('role="menuitemcheckbox"')
    expect(html).toContain('role="menuitemradio"')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('data-variant="destructive"')
    expect(html).toContain("[@media(any-hover:none)]:hidden")
    expect(html).toContain("Rename")
    expect(html).toContain("Share")
    // Inactive drilldown submenu content is not rendered at root
    expect(html).not.toContain("Copy link")
  })

  it("delegates SSR rendering cleanly to stock DropdownMenu parts outside <MenuList>", () => {
    const html = renderToStaticMarkup(
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <MenuGroup>
            <MenuLabel>Actions</MenuLabel>
            <MenuItem>Edit</MenuItem>
            <MenuSeparator />
            <MenuCheckboxItem defaultChecked>Pinned</MenuCheckboxItem>
            <MenuRadioGroup defaultValue="a">
              <MenuRadioItem value="a">Alpha</MenuRadioItem>
            </MenuRadioGroup>
          </MenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    )

    expect(html).toContain("Actions")
  })

  it("renders MenuListDemo cleanly in SSR with unique landmark and h4 heading", () => {
    const html = renderToStaticMarkup(<MenuListDemo />)
    expect(html).toContain('aria-label="Menu list interactive demo"')
    expect(html).toContain("<h4")
    expect(html).toContain("Drilldown")
    expect(html).toContain("Nested drawer")
    expect(html).toContain("Open in dialog")
  })
})

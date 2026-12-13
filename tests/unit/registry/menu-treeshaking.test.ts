import { describe, expect, it } from "vitest"

import {
  type BundledFixture,
  bundleFixture,
  findActiveModulesMatching,
  getRenderedLength,
} from "../../setup/rolldown-bundle-helper"

const FIXTURES = {
  menuListFlat: `
import { MenuItem, MenuList } from "@/components/ui/shadcn-extended/menu-list"

export function App() {
  return (
    <MenuList>
      <MenuItem>Edit</MenuItem>
      <MenuItem>Delete</MenuItem>
    </MenuList>
  )
}
`,
  menuListFull: `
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
} from "@/components/ui/shadcn-extended/menu-list"

export function App() {
  return (
    <MenuList subMode="drilldown">
      <MenuGroup>
        <MenuLabel>Main</MenuLabel>
        <MenuItem>
          Edit <MenuShortcut>⌘E</MenuShortcut>
        </MenuItem>
        <MenuCheckboxItem checked>Pin</MenuCheckboxItem>
      </MenuGroup>
      <MenuSeparator />
      <MenuRadioGroup value="a">
        <MenuRadioItem value="a">A</MenuRadioItem>
      </MenuRadioGroup>
      <MenuSub>
        <MenuSubTrigger>More</MenuSubTrigger>
        <MenuSubContent>
          <MenuItem>Nested</MenuItem>
        </MenuSubContent>
      </MenuSub>
    </MenuList>
  )
}
`,
  navListFlat: `
import { NavLink, NavList } from "@/components/ui/shadcn-extended/nav-list"

export function App() {
  return (
    <NavList>
      <NavLink href="#docs" active>Docs</NavLink>
      <NavLink href="#pricing">Pricing</NavLink>
    </NavList>
  )
}
`,
  navListFull: `
import { NavLink, NavList, NavSection } from "@/components/ui/shadcn-extended/nav-list"

export function App() {
  return (
    <NavList mode="drilldown">
      <NavSection value="product" title="Product">
        <NavLink href="#overview">Overview</NavLink>
      </NavSection>
      <NavLink href="#pricing">Pricing</NavLink>
    </NavList>
  )
}
`,
  drilldownBasic: `
import {
  Drilldown,
  DrilldownBack,
  DrilldownHeader,
  DrilldownTitle,
  DrilldownTrigger,
  DrilldownView,
} from "@/components/ui/shadcn-extended/drilldown"

export function App() {
  return (
    <Drilldown defaultView="root">
      <DrilldownView id="root">
        <DrilldownHeader>
          <DrilldownTitle>Settings</DrilldownTitle>
        </DrilldownHeader>
        <DrilldownTrigger to="account">Account</DrilldownTrigger>
      </DrilldownView>
      <DrilldownView id="account">
        <DrilldownHeader>
          <DrilldownBack>Back</DrilldownBack>
          <DrilldownTitle>Account</DrilldownTitle>
        </DrilldownHeader>
      </DrilldownView>
    </Drilldown>
  )
}
`,
  actionBarMinimal: `
import {
  ActionBar,
  ActionBarAction,
  ActionBarContent,
  ActionBarCount,
} from "@/components/ui/shadcn-extended/action-bar"

export function App() {
  return (
    <ActionBar open>
      <ActionBarContent aria-label="Selection actions">
        <ActionBarCount count={3}>3 selected</ActionBarCount>
        <ActionBarAction>Archive</ActionBarAction>
      </ActionBarContent>
    </ActionBar>
  )
}
`,
  actionBarWithComposedOverflow: `
import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarInput,
  ActionBarSeparator,
} from "@/components/ui/shadcn-extended/action-bar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MenuCheckboxItem,
  MenuItem,
  MenuList,
  MenuSeparator,
  MenuShortcut,
} from "@/components/ui/shadcn-extended/menu-list"

export function App() {
  return (
    <ActionBar open>
      <ActionBarContent aria-label="Bulk actions">
        <ActionBarCount count={4}>4 selected</ActionBarCount>
        <ActionBarSeparator />
        <ActionBarGroup>
          <ActionBarInput aria-label="Filter selection" />
          <ActionBarAction>Archive</ActionBarAction>
        </ActionBarGroup>
        <DropdownMenu>
          <DropdownMenuTrigger>More</DropdownMenuTrigger>
          <DropdownMenuContent>
            <MenuList>
              <MenuItem>
                Export <MenuShortcut>⌘E</MenuShortcut>
              </MenuItem>
              <MenuCheckboxItem checked>Pin</MenuCheckboxItem>
              <MenuSeparator />
            </MenuList>
          </DropdownMenuContent>
        </DropdownMenu>
        <ActionBarClear />
      </ActionBarContent>
    </ActionBar>
  )
}
`,
} as const

const STOCK = {
  menuFlat: `
import { Button } from "@/components/ui/button"
export function App() {
  return <div role="menu"><Button variant="ghost" role="menuitem">Edit</Button><Button variant="ghost" role="menuitem">Delete</Button></div>
}`,
  menuFull: `
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup,
  DropdownMenuLabel, DropdownMenuItem, DropdownMenuShortcut, DropdownMenuSeparator,
  DropdownMenuCheckboxItem, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu"
export function App() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Main</DropdownMenuLabel>
          <DropdownMenuItem>Edit <DropdownMenuShortcut>⌘E</DropdownMenuShortcut></DropdownMenuItem>
          <DropdownMenuCheckboxItem checked>Pin</DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value="a"><DropdownMenuRadioItem value="a">A</DropdownMenuRadioItem></DropdownMenuRadioGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          <DropdownMenuSubContent><DropdownMenuItem>Nested</DropdownMenuItem></DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}`,
  navFlat: `
import { Accordion } from "@/components/ui/accordion"
import { buttonVariants } from "@/components/ui/button"
export function App() {
  return <Accordion>
    <a href="#docs" aria-current="page" className={buttonVariants({variant:"ghost",size:"default"})}>Docs</a>
    <a href="#pricing" className={buttonVariants({variant:"ghost",size:"default"})}>Pricing</a>
  </Accordion>
}`,
  navFull: `
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion"
export function App() {
  return <Accordion>
    <AccordionItem value="product">
      <AccordionTrigger>Product</AccordionTrigger>
      <AccordionContent><a href="#overview">Overview</a></AccordionContent>
    </AccordionItem>
    <a href="#pricing">Pricing</a>
  </Accordion>
}`,
  actionBar: `
import { Toolbar } from "@base-ui/react/toolbar"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
export function App() {
  return <Toolbar.Root aria-label="Selection actions">
    <Badge variant="secondary">3 selected</Badge>
    <Toolbar.Button className={buttonVariants({variant:"ghost",size:"sm"})}>Archive</Toolbar.Button>
  </Toolbar.Root>
}`,
  adaptiveControl: `
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import { useInputCapability } from "@/hooks/use-input-capability"
const handle = createAdaptiveOverlayHandle()
export function App() {
  const input = useInputCapability()
  return <Sheet><SheetContent><SheetTitle>{input}</SheetTitle>
    <button onClick={() => handle.close()}>Close</button>
  </SheetContent></Sheet>
}`,
  drawerImport: `
import "@/components/ui/drawer"
export function App() { return null }`,
} as const

function retainedPaths(bundle: BundledFixture, pattern: RegExp) {
  return [...bundle.renderedModules]
    .filter(([path, count]) => count > 0 && pattern.test(path))
    .map(([path]) => path)
    .sort()
}

const FLAT_MENU_FORBIDDEN_SYMBOLS = [
  "menu-checkbox-item",
  "menu-radio-group",
  "menu-radio-item",
  "menu-group",
  "menu-label",
  "menu-separator",
  "menu-shortcut",
  "menu-sub-trigger",
] as const

const ACTION_BAR_MINIMAL_FORBIDDEN_SYMBOLS = [
  "action-bar-input",
  "action-bar-clear",
  "action-bar-separator",
  "menu-list",
  "menu-item",
  "dropdown-menu-item",
  "dropdown-menu-trigger",
] as const

const LUCIDE_ICON_RE = /lucide-react\//
const BASE_UI_SEPARATOR_RE = /@base-ui\/react\/separator\//
const BASE_UI_MENU_RE = /@base-ui\/react\/menu\//
const BASE_UI_DRAWER_RE = /@base-ui\/react\/drawer\//
const CVA_RE = /class-variance-authority\//
const BASE_UI_INPUT_RE = /@base-ui\/react\/input\//

describe("menu-list, nav-list, drilldown & action-bar Rolldown tree-shaking gate (T1)", () => {
  it.each(["direct", "nested"])(
    "bundles the standalone %s navigation overflow dropdown without Breadcrumb or mobile presentations",
    async (variant) => {
      const nested = variant === "nested"
      const bundle = await bundleFixture(
        `
      import { NavigationMenu } from "@/components/ui/navigation-menu"
      import { NavigationMenuOverflowList, useNavigationMenuOverflow } from "@/components/ui/shadcn-extended/navigation-menu-overflow-list"
      import { NavLink, NavSection } from "@/components/ui/shadcn-extended/nav-entries"
      export function App() {
        ${nested ? "const navigation = useNavigationMenuOverflow()" : ""}
        return <NavigationMenu ${nested ? "{...navigation.root}" : ""} className="min-w-0 max-w-none"><NavigationMenuOverflowList ${nested ? "{...navigation.list}" : ""}>
          ${nested ? '<NavSection value="products" title="Products"><NavSection value="tools" title="Tools"><NavLink href="/sdk">SDK</NavLink></NavSection></NavSection>' : ""}
          <NavLink href="/home">Home</NavLink>
          <NavLink href="/docs">Docs</NavLink>
        </NavigationMenuOverflowList></NavigationMenu>
      }
    `,
        { multiChunk: true },
      )
      if (nested) expect(bundle.code).toContain("dropdown-menu-sub-trigger")
      expect(bundle.exports).toContain("App")
      expect(bundle.code).toContain("navigation-menu-link")
      expect(bundle.code).toContain("dropdown-menu-item")
      expect(retainedPaths(bundle, BASE_UI_DRAWER_RE)).toEqual([])
      expect(
        retainedPaths(
          bundle,
          /\/(?:breadcrumb|accordion|drawer|nav-list|drilldown|use-drilldown|adaptive|use-adaptive-overlay|adaptive-handle)\.tsx?$/,
        ),
      ).toEqual([])
    },
  )

  it.each(["direct", "nested"])(
    "installs no mobile runtime in the standalone %s navigation bundle",
    async (variant) => {
      const bundle = await bundleFixture(`
      import { NavigationMenu, NavigationMenuList } from "@/components/ui/navigation-menu"
      import { NavLink, NavSection } from "@/components/ui/shadcn-extended/nav-entries"
      export function App() {
        return <NavigationMenu><NavigationMenuList>
          <NavLink href="/home">Home</NavLink>
          ${variant === "nested" ? '<NavSection value="products" title="Products"><NavSection value="tools" title="Tools"><NavLink href="/sdk">SDK</NavLink></NavSection></NavSection>' : ""}
        </NavigationMenuList></NavigationMenu>
      }
    `)
      expect(bundle.exports).toContain("App")
      expect(bundle.code).toContain("navigation-menu-link")
      if (variant === "nested") expect(bundle.code).toContain("nav-section")
      expect(retainedPaths(bundle, BASE_UI_DRAWER_RE)).toEqual([])
      expect(
        retainedPaths(
          bundle,
          /\/(?:accordion|drawer|nav-list|drilldown|use-drilldown|adaptive|use-adaptive-overlay|adaptive-handle)\.tsx?$/,
        ),
      ).toEqual([])
    },
  )

  it(
    "proves MenuList, NavList, and Drilldown stay literal 0 B Sheet, adaptive-handle, use-input-capability, and lucide-react on flat paths",
    { timeout: 25_000 },
    async () => {
      const [
        menuListFlat,
        menuListFlatMulti,
        menuListFull,
        navListFlat,
        navListFlatMulti,
        navListFull,
        drilldownBasic,
      ] = await Promise.all([
        bundleFixture(FIXTURES.menuListFlat),
        bundleFixture(FIXTURES.menuListFlat, { multiChunk: true }),
        bundleFixture(FIXTURES.menuListFull),
        bundleFixture(FIXTURES.navListFlat),
        bundleFixture(FIXTURES.navListFlat, { multiChunk: true }),
        bundleFixture(FIXTURES.navListFull),
        bundleFixture(FIXTURES.drilldownBasic, { multiChunk: true }),
      ])

      // Anti-vacuous entry & positive retained-slot guards across all list & drilldown fixtures
      for (const [name, bundle, markers] of [
        ["menu-list-flat", menuListFlat, ["menu-list", "menu-item"]],
        [
          "menu-list-full",
          menuListFull,
          ["menu-list", "menu-item", ...FLAT_MENU_FORBIDDEN_SYMBOLS],
        ],
        ["nav-list-flat", navListFlat, ["nav-list", "nav-link"]],
        ["nav-list-full", navListFull, ["nav-list", "nav-section", "nav-link"]],
        ["drilldown-basic", drilldownBasic, ["drilldown", "drilldown-view"]],
      ] as const) {
        expect(bundle.exports, `${name}: missing strict App export`).toContain(
          "App",
        )
        for (const marker of markers) {
          expect(
            bundle.code,
            `${name}: missing positive retained marker "${marker}"`,
          ).toContain(marker)
        }
      }

      // Multi-chunk sanity: verify ROLLDOWN_CODE_SPLITTING_GROUPS actually split chunks
      expect(menuListFlatMulti.chunkCount).toBeGreaterThanOrEqual(2)
      expect(navListFlatMulti.chunkCount).toBeGreaterThanOrEqual(2)
      expect(drilldownBasic.chunkCount).toBeGreaterThanOrEqual(2)

      const adaptiveControl = await bundleFixture(STOCK.adaptiveControl)
      for (const path of [
        "src/components/ui/sheet.tsx",
        "registry/core/lib/overlay/adaptive-handle.ts",
        "registry/core/hooks/use-input-capability.ts",
      ]) {
        expect(getRenderedLength(adaptiveControl, path)).toBeGreaterThan(0)
      }
      // Strict 0 B Sheet, adaptive-handle, use-input-capability across ALL MenuList, NavList & Drilldown fixtures
      for (const [name, bundle] of [
        ["menu-list-flat", menuListFlat],
        ["menu-list-flat-multi", menuListFlatMulti],
        ["menu-list-full", menuListFull],
        ["nav-list-flat", navListFlat],
        ["nav-list-flat-multi", navListFlatMulti],
        ["nav-list-full", navListFull],
        ["drilldown-basic", drilldownBasic],
      ] as const) {
        expect(
          getRenderedLength(bundle, "src/components/ui/sheet.tsx"),
          `${name}: stock sheet.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/core/lib/overlay/adaptive-handle.ts",
          ),
          `${name}: adaptive-handle.ts must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/core/hooks/use-input-capability.ts",
          ),
          `${name}: use-input-capability.ts must be literal 0 B`,
        ).toBe(0)
      }

      const [menuStock, navStock, fullMenuStock, fullNavStock, drawerImport] =
        await Promise.all([
          bundleFixture(STOCK.menuFlat),
          bundleFixture(STOCK.navFlat),
          bundleFixture(STOCK.menuFull),
          bundleFixture(STOCK.navFull),
          bundleFixture(STOCK.drawerImport),
        ])
      for (const [stock, flat, multi, full, fullStock] of [
        [
          menuStock,
          menuListFlat,
          menuListFlatMulti,
          menuListFull,
          fullMenuStock,
        ],
        [navStock, navListFlat, navListFlatMulti, navListFull, fullNavStock],
      ] as const) {
        expect(
          getRenderedLength(stock, "src/components/ui/button.tsx"),
        ).toBeGreaterThan(0)
        expect(retainedPaths(stock, LUCIDE_ICON_RE)).toEqual([])
        for (const bundle of [flat, multi]) {
          expect(retainedPaths(bundle, BASE_UI_DRAWER_RE)).toEqual([])
          // Unmodified stock drawer.tsx initializes a React context on import.
          expect(
            getRenderedLength(bundle, "src/components/ui/drawer.tsx"),
          ).toBeLessThanOrEqual(
            getRenderedLength(drawerImport, "src/components/ui/drawer.tsx"),
          )
        }
        expect(flat.gzipBytes).toBeLessThan(full.gzipBytes)
        expect(retainedPaths(flat, CVA_RE)).toEqual(
          retainedPaths(stock, CVA_RE),
        )
        expect(retainedPaths(fullStock, LUCIDE_ICON_RE)).not.toEqual([])
        expect(retainedPaths(full, LUCIDE_ICON_RE)).toEqual(
          retainedPaths(fullStock, LUCIDE_ICON_RE),
        )
        expect(retainedPaths(full, BASE_UI_DRAWER_RE)).not.toEqual([])
        expect(
          getRenderedLength(full, "registry/core/hooks/use-drilldown.ts"),
        ).toBeGreaterThan(0)
      }

      // Standalone Drilldown is overlay-agnostic: literal 0 B dialog, drawer, dropdown-menu, use-adaptive-overlay, lucide-react
      for (const forbiddenModule of [
        "src/components/ui/dialog.tsx",
        "src/components/ui/drawer.tsx",
        "src/components/ui/dropdown-menu.tsx",
        "registry/core/hooks/use-adaptive-overlay.ts",
      ] as const) {
        expect(
          getRenderedLength(drilldownBasic, forbiddenModule),
          `drilldown-basic: ${forbiddenModule} must be literal 0 B`,
        ).toBe(0)
      }
      expect(
        findActiveModulesMatching(drilldownBasic, LUCIDE_ICON_RE),
        "drilldown-basic: lucide-react must be literal 0 B",
      ).toEqual([])
      expect(
        getRenderedLength(
          drilldownBasic,
          "registry/shadcn/ui/overlays/drilldown.tsx",
        ),
      ).toBeGreaterThan(0)

      // Flat MenuList & NavList additionally stay literal 0 B lucide-react and eliminate unused sub-parts
      for (const [name, bundle] of [
        ["menu-list-flat", menuListFlat],
        ["menu-list-flat-multi", menuListFlatMulti],
      ] as const) {
        expect(
          findActiveModulesMatching(bundle, LUCIDE_ICON_RE),
          `${name}: lucide-react must be literal 0 B`,
        ).toEqual([])
        expect(
          getRenderedLength(bundle, "src/components/ui/separator.tsx"),
          `${name}: separator.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          findActiveModulesMatching(bundle, BASE_UI_SEPARATOR_RE),
          `${name}: @base-ui/react/separator must be absent`,
        ).toEqual([])
        for (const symbol of FLAT_MENU_FORBIDDEN_SYMBOLS) {
          expect(
            bundle.code,
            `${name}: dead symbol "${symbol}" leaked into minified bundle`,
          ).not.toContain(symbol)
        }
      }

      for (const [name, bundle] of [
        ["nav-list-flat", navListFlat],
        ["nav-list-flat-multi", navListFlatMulti],
      ] as const) {
        expect(
          findActiveModulesMatching(bundle, LUCIDE_ICON_RE),
          `${name}: lucide-react must be literal 0 B`,
        ).toEqual([])
        expect(
          bundle.code,
          `${name}: dead symbol "nav-section" leaked into minified bundle`,
        ).not.toContain("nav-section")
        expect(
          bundle.code,
          `${name}: dead symbol "drawer-content" leaked into minified bundle`,
        ).not.toContain("drawer-content")
      }

      // Positive retention checks on full fixtures (anti-vacuous controls)
      expect(
        getRenderedLength(
          menuListFull,
          "registry/shadcn/ui/menus/menu-list.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(menuListFull, BASE_UI_SEPARATOR_RE).length,
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          navListFull,
          "registry/shadcn/ui/navigation/nav-list.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(navListFull.code).toContain("drawer-content")

      // Paired relative delta floors confirming unused menu/nav sub-parts genuinely shake out
      expect(menuListFull.rawBytes - menuListFlat.rawBytes).toBeGreaterThan(
        5_000,
      )
      expect(navListFull.rawBytes - navListFlat.rawBytes).toBeGreaterThan(5_000)
    },
  )

  it(
    "eliminates overlays, overflow menu, input, and lucide-react on ActionBar with literal 0 B gates and composed-overflow positive control",
    { timeout: 25_000 },
    async () => {
      const [
        actionBarMinimal,
        actionBarMinimalMulti,
        actionBarWithComposedOverflow,
      ] = await Promise.all([
        bundleFixture(FIXTURES.actionBarMinimal),
        bundleFixture(FIXTURES.actionBarMinimal, { multiChunk: true }),
        bundleFixture(FIXTURES.actionBarWithComposedOverflow),
      ])

      for (const [name, bundle, markers] of [
        [
          "action-bar-minimal",
          actionBarMinimal,
          ["action-bar-content", "action-bar-count", "action-bar-action"],
        ],
        [
          "action-bar-with-composed-overflow",
          actionBarWithComposedOverflow,
          [
            "action-bar-content",
            "action-bar-input",
            "menu-list",
            "menu-checkbox-item",
            "dropdown-menu-content",
          ],
        ],
      ] as const) {
        expect(bundle.exports, `${name}: missing strict App export`).toContain(
          "App",
        )
        for (const marker of markers) {
          expect(
            bundle.code,
            `${name}: missing positive retained marker "${marker}"`,
          ).toContain(marker)
        }
      }

      const toolbar = await bundleFixture(STOCK.actionBar)
      expect(
        getRenderedLength(toolbar, "src/components/ui/badge.tsx"),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(toolbar, "src/components/ui/button.tsx"),
      ).toBeGreaterThan(0)
      const variants = retainedPaths(toolbar, CVA_RE)
      expect(variants).not.toEqual([])
      // Multi-chunk sanity
      expect(actionBarMinimalMulti.chunkCount).toBeGreaterThanOrEqual(2)

      // Positive retention checks on minimal & composed overflow ActionBar
      expect(
        getRenderedLength(
          actionBarMinimal,
          "registry/shadcn/ui/navigation/action-bar.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          actionBarWithComposedOverflow,
          "src/components/ui/dropdown-menu.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          actionBarWithComposedOverflow,
          "registry/shadcn/ui/menus/menu-list.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          actionBarWithComposedOverflow,
          "src/components/ui/input.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(
          actionBarWithComposedOverflow,
          BASE_UI_MENU_RE,
        ).length,
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(
          actionBarWithComposedOverflow,
          BASE_UI_INPUT_RE,
        ).length,
      ).toBeGreaterThan(0)

      // Minimal ActionBar stays literal 0 B overlays, menus, drilldown, input, separator, responsive-engine, input-capability, and lucide-react
      for (const [name, bundle] of [
        ["action-bar-minimal", actionBarMinimal],
        ["action-bar-minimal-multi", actionBarMinimalMulti],
      ] as const) {
        expect(retainedPaths(bundle, CVA_RE)).toEqual(variants)
        expect(retainedPaths(bundle, BASE_UI_DRAWER_RE)).toEqual([])
        for (const forbiddenModule of [
          "registry/core/hooks/use-drilldown.ts",
          "registry/core/lib/responsive-engine.ts",
          "src/components/ui/drawer.tsx",
          "src/components/ui/sheet.tsx",
          "src/components/ui/dialog.tsx",
          "src/components/ui/dropdown-menu.tsx",
          "src/components/ui/input.tsx",
          "src/components/ui/separator.tsx",
          "registry/shadcn/ui/menus/menu-list.tsx",
          "registry/shadcn/ui/overlays/drilldown.tsx",
          "registry/core/providers/adaptive.tsx",
          "registry/core/hooks/use-responsive-surface.ts",
          "registry/core/hooks/use-input-capability.ts",
          "registry/core/lib/overlay/adaptive-handle.ts",
        ] as const) {
          expect(
            getRenderedLength(bundle, forbiddenModule),
            `${name}: ${forbiddenModule} must be literal 0 B`,
          ).toBe(0)
        }
        expect(
          findActiveModulesMatching(bundle, LUCIDE_ICON_RE),
          `${name}: lucide-react must be literal 0 B`,
        ).toEqual([])
        expect(
          findActiveModulesMatching(bundle, BASE_UI_MENU_RE),
          `${name}: @base-ui/react/menu must be absent`,
        ).toEqual([])
        expect(
          findActiveModulesMatching(bundle, BASE_UI_SEPARATOR_RE),
          `${name}: @base-ui/react/separator must be absent`,
        ).toEqual([])
        expect(
          findActiveModulesMatching(bundle, BASE_UI_INPUT_RE),
          `${name}: @base-ui/react/input must be absent`,
        ).toEqual([])
        for (const symbol of ACTION_BAR_MINIMAL_FORBIDDEN_SYMBOLS) {
          expect(
            bundle.code,
            `${name}: dead symbol "${symbol}" leaked into minified bundle`,
          ).not.toContain(symbol)
        }
      }

      // Paired relative delta floor between minimal ActionBar and ActionBar composed with DropdownMenu + MenuList + Input
      const actionBarRawDelta =
        actionBarWithComposedOverflow.rawBytes - actionBarMinimal.rawBytes
      const actionBarGzipDelta =
        actionBarWithComposedOverflow.gzipBytes - actionBarMinimal.gzipBytes
      expect(actionBarRawDelta).toBeGreaterThanOrEqual(20_000)
      expect(actionBarGzipDelta).toBeGreaterThanOrEqual(6_000)
    },
  )

  it("audits and aggregates modules, symbols, and byte totals across dynamically split secondary chunks", async () => {
    const multiChunk = await bundleFixture(`
      export async function loadLazy() {
        const mod = await import("@/components/ui/shadcn-extended/drilldown")
        return mod.Drilldown
      }
    `)
    expect(multiChunk.chunkCount).toBeGreaterThanOrEqual(2)
    expect(findActiveModulesMatching(multiChunk, /drilldown/)).not.toEqual([])
    expect(multiChunk.code).toContain("drilldown")
    expect(multiChunk.rawBytes).toBeGreaterThan(500)
  })
})

it("retains the standalone breadcrumb dropdown without navigation, Drawer or adaptive runtimes", async () => {
  const bundle = await bundleFixture(`
    import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage } from "@/components/ui/breadcrumb"
    import { BreadcrumbOverflowList } from "@/components/ui/shadcn-extended/breadcrumb-overflow-list"
    export function App(){return <Breadcrumb><BreadcrumbOverflowList>
      <BreadcrumbItem><BreadcrumbLink href="/">Home</BreadcrumbLink></BreadcrumbItem>
      <BreadcrumbItem><BreadcrumbPage>Projects</BreadcrumbPage></BreadcrumbItem>
    </BreadcrumbOverflowList></Breadcrumb>}
  `)
  expect(bundle.exports).toContain("App")
  expect(
    retainedPaths(bundle, /\/breadcrumb-overflow-list\.tsx$/),
  ).toHaveLength(1)
  expect(retainedPaths(bundle, BASE_UI_MENU_RE).length).toBeGreaterThan(0)
  expect(retainedPaths(bundle, BASE_UI_DRAWER_RE)).toEqual([])
  expect(
    retainedPaths(
      bundle,
      /\/(?:navigation-menu|drawer|nav-list|nav-entries|drilldown|use-drilldown|adaptive|use-adaptive-overlay|adaptive-handle|use-breadcrumb-collapse)(?:\/|\.tsx?$)/,
    ),
  ).toEqual([])
})

it("retains both panels in the opt-in breadcrumb recipe without Base UI NavigationMenu or count-based collapse", async () => {
  const bundle = await bundleFixture(`
    export { BrowseAncestors } from "/apps/docs/src/recipes/navigation/browse-ancestors"
  `)
  expect(bundle.exports).toContain("BrowseAncestors")
  expect(retainedPaths(bundle, BASE_UI_MENU_RE).length).toBeGreaterThan(0)
  expect(retainedPaths(bundle, BASE_UI_DRAWER_RE).length).toBeGreaterThan(0)
  for (const name of [
    "breadcrumb-overflow-list",
    "adaptive",
    "use-adaptive-overlay",
    "nav-list",
  ]) {
    expect(
      retainedPaths(bundle, new RegExp("/" + name + "\\.tsx?$")),
    ).toHaveLength(1)
  }
  // NavList imports the stock trigger's top-level cva call. Its Base UI navigation runtime stays out.
  expect(retainedPaths(bundle, /@base-ui\/react\/navigation-menu\//)).toEqual(
    [],
  )
  expect(
    retainedPaths(
      bundle,
      /\/(?:use-breadcrumb-collapse|sheet|adaptive-handle)(?:\/|\.tsx?$)/,
    ),
  ).toEqual([])
})

it("retains the opt-in Navigation Overflow recipe without Breadcrumb, Sheet or the adaptive handle", async () => {
  const bundle = await bundleFixture(`
    export { BrowseOverflow } from "/apps/docs/src/recipes/navigation/browse-overflow"
  `)
  expect(bundle.exports).toContain("BrowseOverflow")
  for (const runtime of [
    BASE_UI_MENU_RE,
    BASE_UI_DRAWER_RE,
    /@base-ui\/react\/navigation-menu\//,
  ])
    expect(retainedPaths(bundle, runtime).length).toBeGreaterThan(0)
  for (const name of [
    "navigation-menu-overflow-list",
    "nav-list",
    "adaptive",
    "use-adaptive-overlay",
    "drilldown",
  ])
    expect(
      retainedPaths(bundle, new RegExp("/" + name + "\\.tsx?$")),
    ).toHaveLength(1)
  expect(
    retainedPaths(
      bundle,
      /\/(?:breadcrumb|breadcrumb-overflow-list|use-breadcrumb-collapse|sheet|adaptive-handle)(?:\/|\.tsx?$)/,
    ),
  ).toEqual([])
})

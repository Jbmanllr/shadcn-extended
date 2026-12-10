import { describe, expect, it } from "vitest"

import {
  bundleFixture,
  findActiveModulesMatching,
  getRenderedLength,
} from "../../setup/rolldown-bundle-helper"

const FIXTURES = {
  menuListFlat: `
import { MenuItem, MenuList } from "@/components/ui/menu-list"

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
} from "@/components/ui/menu-list"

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
import { NavLink, NavList } from "@/components/ui/nav-list"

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
import { NavLink, NavList, NavSection } from "@/components/ui/nav-list"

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
  actionBarNoOverflow: `
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarContent,
  AdaptiveActionBarCount,
  AdaptiveActionBarSelection,
} from "@/components/ui/adaptive-action-bar"

export function App() {
  return (
    <AdaptiveActionBar open>
      <AdaptiveActionBarContent>
        <AdaptiveActionBarSelection>
          <AdaptiveActionBarCount>3 selected</AdaptiveActionBarCount>
        </AdaptiveActionBarSelection>
        <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
      </AdaptiveActionBarContent>
    </AdaptiveActionBar>
  )
}
`,
  actionBarFlatOverflow: `
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarContent,
  AdaptiveActionBarOverflow,
  AdaptiveActionBarOverflowContent,
  AdaptiveActionBarOverflowItem,
  AdaptiveActionBarOverflowTrigger,
} from "@/components/ui/adaptive-action-bar"

export function App() {
  return (
    <AdaptiveActionBar open>
      <AdaptiveActionBarContent>
        <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
        <AdaptiveActionBarOverflow>
          <AdaptiveActionBarOverflowTrigger />
          <AdaptiveActionBarOverflowContent>
            <AdaptiveActionBarOverflowItem>Duplicate</AdaptiveActionBarOverflowItem>
          </AdaptiveActionBarOverflowContent>
        </AdaptiveActionBarOverflow>
      </AdaptiveActionBarContent>
    </AdaptiveActionBar>
  )
}
`,
  actionBarFullOverflow: `
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarClear,
  AdaptiveActionBarContent,
  AdaptiveActionBarInput,
  AdaptiveActionBarOverflow,
  AdaptiveActionBarOverflowCheckboxItem,
  AdaptiveActionBarOverflowClose,
  AdaptiveActionBarOverflowContent,
  AdaptiveActionBarOverflowDescription,
  AdaptiveActionBarOverflowFooter,
  AdaptiveActionBarOverflowGroup,
  AdaptiveActionBarOverflowHeader,
  AdaptiveActionBarOverflowItem,
  AdaptiveActionBarOverflowLabel,
  AdaptiveActionBarOverflowRadioGroup,
  AdaptiveActionBarOverflowRadioItem,
  AdaptiveActionBarOverflowSeparator,
  AdaptiveActionBarOverflowShortcut,
  AdaptiveActionBarOverflowSub,
  AdaptiveActionBarOverflowSubContent,
  AdaptiveActionBarOverflowSubTrigger,
  AdaptiveActionBarOverflowTitle,
  AdaptiveActionBarOverflowTrigger,
} from "@/components/ui/adaptive-action-bar"

export function App() {
  return (
    <AdaptiveActionBar
      open
      responsive={{ base: "drawer", sm: "sheet-bottom", lg: "bar" }}
      sheetSurface={sheetSurface}
    >
      <AdaptiveActionBarContent>
        <AdaptiveActionBarClear />
        <AdaptiveActionBarInput aria-label="Filter" />
        <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
        <AdaptiveActionBarOverflow
          responsive={{ base: "drawer", lg: "dropdown" }}
        >
          <AdaptiveActionBarOverflowTrigger />
          <AdaptiveActionBarOverflowContent>
            <AdaptiveActionBarOverflowHeader>
              <AdaptiveActionBarOverflowTitle>More</AdaptiveActionBarOverflowTitle>
              <AdaptiveActionBarOverflowDescription>Bulk actions</AdaptiveActionBarOverflowDescription>
            </AdaptiveActionBarOverflowHeader>
            <AdaptiveActionBarOverflowGroup>
              <AdaptiveActionBarOverflowLabel>Manage</AdaptiveActionBarOverflowLabel>
              <AdaptiveActionBarOverflowItem>
                Export <AdaptiveActionBarOverflowShortcut>⌘E</AdaptiveActionBarOverflowShortcut>
              </AdaptiveActionBarOverflowItem>
              <AdaptiveActionBarOverflowCheckboxItem checked>
                Pin
              </AdaptiveActionBarOverflowCheckboxItem>
            </AdaptiveActionBarOverflowGroup>
            <AdaptiveActionBarOverflowSeparator />
            <AdaptiveActionBarOverflowRadioGroup value="a">
              <AdaptiveActionBarOverflowRadioItem value="a">A</AdaptiveActionBarOverflowRadioItem>
            </AdaptiveActionBarOverflowRadioGroup>
            <AdaptiveActionBarOverflowSub>
              <AdaptiveActionBarOverflowSubTrigger>Move to</AdaptiveActionBarOverflowSubTrigger>
              <AdaptiveActionBarOverflowSubContent>
                <AdaptiveActionBarOverflowItem>Folder</AdaptiveActionBarOverflowItem>
              </AdaptiveActionBarOverflowSubContent>
            </AdaptiveActionBarOverflowSub>
            <AdaptiveActionBarOverflowFooter>
              <AdaptiveActionBarOverflowClose>Close</AdaptiveActionBarOverflowClose>
            </AdaptiveActionBarOverflowFooter>
          </AdaptiveActionBarOverflowContent>
        </AdaptiveActionBarOverflow>
      </AdaptiveActionBarContent>
    </AdaptiveActionBar>
  )
}
`,
} as const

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

const ACTION_BAR_NO_OVERFLOW_FORBIDDEN_SYMBOLS = [
  "adaptive-action-bar-overflow-trigger",
  "menu-list",
  "menu-item",
  "menu-sub-trigger",
  "dropdown-menu-content",
  "dropdown-menu-item",
] as const

const LUCIDE_ICON_RE = /lucide-react\//
const BASE_UI_SEPARATOR_RE = /@base-ui\/react\/separator\//
const BASE_UI_MENU_RE = /@base-ui\/react\/menu\//
const BASE_UI_INPUT_RE = /@base-ui\/react\/input\//
const SUBMENU_AND_CHECK_ICONS_RE =
  /lucide-react\/.*icons\/(?:chevron-right|chevron-left|check)\.[cm]?js$/
const OVERFLOW_AND_MENU_ICONS_RE =
  /lucide-react\/.*icons\/(?:ellipsis|more-horizontal|chevron-right|chevron-left|check)\.[cm]?js$/

describe("menu-list, nav-list & action-bar Rolldown tree-shaking gate (T1)", () => {
  it(
    "proves MenuList and NavList stay literal 0 B Sheet, sheet-surface, adaptive-handle, responsive-drilldown, and lucide-react on flat paths",
    { timeout: 25_000 },
    async () => {
      const [
        menuListFlat,
        menuListFlatMulti,
        menuListFull,
        navListFlat,
        navListFlatMulti,
        navListFull,
      ] = await Promise.all([
        bundleFixture(FIXTURES.menuListFlat),
        bundleFixture(FIXTURES.menuListFlat, { multiChunk: true }),
        bundleFixture(FIXTURES.menuListFull),
        bundleFixture(FIXTURES.navListFlat),
        bundleFixture(FIXTURES.navListFlat, { multiChunk: true }),
        bundleFixture(FIXTURES.navListFull),
      ])

      // Anti-vacuous entry & positive retained-slot guards across all list fixtures
      for (const [name, bundle, markers] of [
        ["menu-list-flat", menuListFlat, ["menu-list", "menu-item"]],
        [
          "menu-list-full",
          menuListFull,
          ["menu-list", "menu-item", ...FLAT_MENU_FORBIDDEN_SYMBOLS],
        ],
        ["nav-list-flat", navListFlat, ["nav-list", "nav-link"]],
        ["nav-list-full", navListFull, ["nav-list", "nav-section", "nav-link"]],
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

      // Strict 0 B Sheet, sheet-surface, adaptive-handle, responsive-drilldown across ALL MenuList & NavList fixtures
      for (const [name, bundle] of [
        ["menu-list-flat", menuListFlat],
        ["menu-list-flat-multi", menuListFlatMulti],
        ["menu-list-full", menuListFull],
        ["nav-list-flat", navListFlat],
        ["nav-list-flat-multi", navListFlatMulti],
        ["nav-list-full", navListFull],
      ] as const) {
        expect(
          getRenderedLength(bundle, "src/components/ui/sheet.tsx"),
          `${name}: stock sheet.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
          ),
          `${name}: sheet-surface.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/responsive-drilldown.tsx",
          ),
          `${name}: responsive-drilldown.tsx must be literal 0 B`,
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
    "eliminates stock Sheet, unused overflow menu sub-parts, and input modules on AdaptiveActionBar with literal 0 B gates",
    { timeout: 25_000 },
    async () => {
      const [
        actionBarNoOverflow,
        actionBarFlatOverflow,
        actionBarFlatOverflowMulti,
        actionBarFullOverflow,
      ] = await Promise.all([
        bundleFixture(FIXTURES.actionBarNoOverflow),
        bundleFixture(FIXTURES.actionBarFlatOverflow),
        bundleFixture(FIXTURES.actionBarFlatOverflow, { multiChunk: true }),
        bundleFixture(FIXTURES.actionBarFullOverflow),
      ])

      for (const [name, bundle, markers] of [
        [
          "action-bar-no-overflow",
          actionBarNoOverflow,
          ["adaptive-action-bar-content", "adaptive-action-bar-action"],
        ],
        [
          "action-bar-flat-overflow",
          actionBarFlatOverflow,
          ["adaptive-action-bar-overflow-trigger", "menu-list", "menu-item"],
        ],
        [
          "action-bar-full-overflow",
          actionBarFullOverflow,
          [
            "adaptive-action-bar-overflow-trigger",
            "menu-list",
            ...FLAT_MENU_FORBIDDEN_SYMBOLS,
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

      // Anti-vacuous positive controls on full ActionBar with opt-in sheetSurface on AdaptiveActionBar
      expect(
        getRenderedLength(actionBarFullOverflow, "src/components/ui/sheet.tsx"),
        "action-bar-full-overflow: opt-in sheetSurface must retain stock sheet.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          actionBarFullOverflow,
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
        "action-bar-full-overflow: opt-in sheetSurface must retain sheet-surface.tsx",
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(actionBarFullOverflow, BASE_UI_SEPARATOR_RE)
          .length,
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(actionBarFullOverflow, BASE_UI_MENU_RE)
          .length,
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(actionBarFullOverflow, BASE_UI_INPUT_RE)
          .length,
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(
          actionBarFullOverflow,
          OVERFLOW_AND_MENU_ICONS_RE,
        ).length,
      ).toBeGreaterThan(0)
      for (const symbol of ACTION_BAR_NO_OVERFLOW_FORBIDDEN_SYMBOLS) {
        expect(
          actionBarFullOverflow.code,
          `action-bar-full-overflow: symbol "${symbol}" must be retained in full fixture`,
        ).toContain(symbol)
      }

      // Flat ActionBar Overflow stays literal 0 B Sheet, 0 B responsive-drilldown, 0 B adaptive-handle, 0 B Separator
      expect(actionBarFlatOverflowMulti.chunkCount).toBeGreaterThanOrEqual(2)
      for (const [name, bundle] of [
        ["action-bar-flat-overflow", actionBarFlatOverflow],
        ["action-bar-flat-overflow-multi", actionBarFlatOverflowMulti],
      ] as const) {
        expect(
          getRenderedLength(bundle, "src/components/ui/sheet.tsx"),
          `${name}: stock sheet.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
          ),
          `${name}: sheet-surface.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/responsive-drilldown.tsx",
          ),
          `${name}: responsive-drilldown.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/core/lib/overlay/adaptive-handle.ts",
          ),
          `${name}: adaptive-handle.ts must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(bundle, "src/components/ui/separator.tsx"),
          `${name}: separator.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          findActiveModulesMatching(bundle, BASE_UI_SEPARATOR_RE),
          `${name}: @base-ui/react/separator must be absent`,
        ).toEqual([])
        expect(
          findActiveModulesMatching(bundle, SUBMENU_AND_CHECK_ICONS_RE),
          `${name}: unused submenu/checkbox lucide icons must be absent`,
        ).toEqual([])
        for (const symbol of FLAT_MENU_FORBIDDEN_SYMBOLS) {
          expect(
            bundle.code,
            `${name}: dead symbol "${symbol}" leaked into minified bundle`,
          ).not.toContain(symbol)
        }
      }

      // Bar-only ActionBar eliminates entire overflow/menu/drilldown/sheet/separator/input stack
      expect(
        getRenderedLength(actionBarNoOverflow, "src/components/ui/sheet.tsx"),
      ).toBe(0)
      expect(
        getRenderedLength(
          actionBarNoOverflow,
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
      ).toBe(0)
      expect(
        findActiveModulesMatching(
          actionBarNoOverflow,
          /(?:menu-list|drilldown|responsive-drilldown|responsive-overlay)/,
        ),
      ).toEqual([])
      expect(
        findActiveModulesMatching(
          actionBarNoOverflow,
          /src\/components\/ui\/(?:dropdown-menu|separator|input)\.tsx$/,
        ),
      ).toEqual([])
      expect(
        findActiveModulesMatching(actionBarNoOverflow, BASE_UI_MENU_RE),
      ).toEqual([])
      expect(
        findActiveModulesMatching(actionBarNoOverflow, BASE_UI_SEPARATOR_RE),
      ).toEqual([])
      expect(
        findActiveModulesMatching(actionBarNoOverflow, BASE_UI_INPUT_RE),
      ).toEqual([])
      expect(
        findActiveModulesMatching(
          actionBarNoOverflow,
          OVERFLOW_AND_MENU_ICONS_RE,
        ),
      ).toEqual([])
      for (const symbol of ACTION_BAR_NO_OVERFLOW_FORBIDDEN_SYMBOLS) {
        expect(
          actionBarNoOverflow.code,
          `action-bar-no-overflow: dead symbol "${symbol}" leaked into minified bundle`,
        ).not.toContain(symbol)
      }

      // Paired relative delta floor between bar-only and full overflow + opt-in Sheet
      const actionBarRawDelta =
        actionBarFullOverflow.rawBytes - actionBarNoOverflow.rawBytes
      const actionBarGzipDelta =
        actionBarFullOverflow.gzipBytes - actionBarNoOverflow.gzipBytes
      expect(actionBarRawDelta).toBeGreaterThanOrEqual(80_000)
      expect(actionBarGzipDelta).toBeGreaterThanOrEqual(25_000)
    },
  )

  it("audits and aggregates modules, symbols, and byte totals across dynamically split secondary chunks", async () => {
    const multiChunk = await bundleFixture(`
      export async function loadLazy() {
        const mod = await import("@/components/ui/responsive-drilldown")
        return mod.ResponsiveDrilldownRoot
      }
    `)
    expect(multiChunk.chunkCount).toBeGreaterThanOrEqual(2)
    expect(
      findActiveModulesMatching(multiChunk, /responsive-drilldown/),
    ).not.toEqual([])
    expect(multiChunk.code).toContain("drilldown")
    expect(multiChunk.rawBytes).toBeGreaterThan(500)
  })
})

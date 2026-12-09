import path from "node:path"
import { gzipSync } from "node:zlib"
import react from "@vitejs/plugin-react"
import { build, type Plugin } from "vite"
import { describe, expect, it } from "vitest"

import { ROOT_DIR, toPosixPath } from "../../../scripts/lib/registry-scan.mjs"
import { registryAliasPlugin } from "../../../scripts/lib/vite-aliases.mjs"

const VIRTUAL_ENTRY_ID = "\0menu-treeshaking-entry.tsx"
const EXTERNAL_PACKAGES = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "react-dom/client",
]

interface BundledFixture {
  readonly code: string
  readonly rawBytes: number
  readonly gzipBytes: number
  readonly exports: readonly string[]
  readonly renderedModules: ReadonlyMap<string, number>
}

interface RollupLikeChunk {
  readonly type: "chunk"
  readonly code: string
  readonly exports: readonly string[]
  readonly modules: Record<string, { readonly renderedLength: number }>
}

function normalizeModulePath(rawId: string): string {
  const cleanId = rawId.replace(/^\0/, "").split("?")[0] ?? rawId
  const rel = path.relative(ROOT_DIR, cleanId)
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
    return toPosixPath(rel)
  }
  return toPosixPath(cleanId)
}

function virtualEntryPlugin(entrySource: string): Plugin {
  return {
    name: "menu-treeshaking-virtual-entry",
    resolveId(id) {
      if (id === VIRTUAL_ENTRY_ID) {
        return id
      }
      return null
    },
    load(id) {
      if (id === VIRTUAL_ENTRY_ID) {
        return entrySource
      }
      return null
    },
  }
}

async function bundleFixture(entrySource: string): Promise<BundledFixture> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    plugins: [registryAliasPlugin(), react(), virtualEntryPlugin(entrySource)],
    build: {
      write: false,
      minify: true,
      target: "es2022",
      rolldownOptions: {
        input: VIRTUAL_ENTRY_ID,
        preserveEntrySignatures: "strict",
        external: EXTERNAL_PACKAGES,
      },
    },
  })

  const outputs = Array.isArray(result) ? result : [result]
  const firstOutput = outputs[0]
  if (firstOutput === undefined || !("output" in firstOutput)) {
    throw new Error("Expected Vite/Rolldown build output bundle")
  }
  const chunk = firstOutput.output.find(
    (entry): entry is typeof entry & RollupLikeChunk => entry.type === "chunk",
  )
  if (chunk === undefined) {
    throw new Error("Expected entry chunk in Vite/Rolldown build output")
  }

  const renderedModules = new Map<string, number>()
  for (const [moduleId, info] of Object.entries(chunk.modules)) {
    const normalized = normalizeModulePath(moduleId)
    renderedModules.set(
      normalized,
      (renderedModules.get(normalized) ?? 0) + info.renderedLength,
    )
  }

  const rawBytes = Buffer.byteLength(chunk.code, "utf8")
  const gzipBytes = gzipSync(chunk.code).byteLength

  return {
    code: chunk.code,
    rawBytes,
    gzipBytes,
    exports: chunk.exports,
    renderedModules,
  }
}

function getRenderedLength(
  bundle: BundledFixture,
  relativePosixPath: string,
): number {
  return bundle.renderedModules.get(relativePosixPath) ?? 0
}

function findActiveModulesMatching(
  bundle: BundledFixture,
  pattern: RegExp,
): string[] {
  const hits: string[] = []
  for (const [modulePath, length] of bundle.renderedModules) {
    if (length > 0 && pattern.test(modulePath)) {
      hits.push(`${modulePath} (${length} B)`)
    }
  }
  return hits.sort()
}

const FIXTURES = {
  dropdownFlat: `
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"

export function App() {
  return (
    <ResponsiveDropdownMenu>
      <ResponsiveDropdownMenuTrigger>Actions</ResponsiveDropdownMenuTrigger>
      <ResponsiveDropdownMenuContent>
        <ResponsiveDropdownMenuItem>Edit</ResponsiveDropdownMenuItem>
        <ResponsiveDropdownMenuItem>Delete</ResponsiveDropdownMenuItem>
      </ResponsiveDropdownMenuContent>
    </ResponsiveDropdownMenu>
  )
}
`,
  dropdownFull: `
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuCheckboxItem,
  ResponsiveDropdownMenuClose,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuDescription,
  ResponsiveDropdownMenuFooter,
  ResponsiveDropdownMenuGroup,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuLabel,
  ResponsiveDropdownMenuPortal,
  ResponsiveDropdownMenuRadioGroup,
  ResponsiveDropdownMenuRadioItem,
  ResponsiveDropdownMenuSeparator,
  ResponsiveDropdownMenuShortcut,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"

export function App() {
  return (
    <ResponsiveDropdownMenu>
      <ResponsiveDropdownMenuTrigger>Actions</ResponsiveDropdownMenuTrigger>
      <ResponsiveDropdownMenuPortal>
        <ResponsiveDropdownMenuContent>
          <ResponsiveDropdownMenuHeader>
            <ResponsiveDropdownMenuTitle>Menu</ResponsiveDropdownMenuTitle>
            <ResponsiveDropdownMenuDescription>Options</ResponsiveDropdownMenuDescription>
          </ResponsiveDropdownMenuHeader>
          <ResponsiveDropdownMenuGroup>
            <ResponsiveDropdownMenuLabel>Main</ResponsiveDropdownMenuLabel>
            <ResponsiveDropdownMenuItem>
              Edit <ResponsiveDropdownMenuShortcut>⌘E</ResponsiveDropdownMenuShortcut>
            </ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuCheckboxItem checked>
              Pin
            </ResponsiveDropdownMenuCheckboxItem>
          </ResponsiveDropdownMenuGroup>
          <ResponsiveDropdownMenuSeparator />
          <ResponsiveDropdownMenuRadioGroup value="a">
            <ResponsiveDropdownMenuRadioItem value="a">A</ResponsiveDropdownMenuRadioItem>
          </ResponsiveDropdownMenuRadioGroup>
          <ResponsiveDropdownMenuSub>
            <ResponsiveDropdownMenuSubTrigger>More</ResponsiveDropdownMenuSubTrigger>
            <ResponsiveDropdownMenuSubContent>
              <ResponsiveDropdownMenuItem>Nested</ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuSubContent>
          </ResponsiveDropdownMenuSub>
          <ResponsiveDropdownMenuFooter>
            <ResponsiveDropdownMenuClose>Done</ResponsiveDropdownMenuClose>
          </ResponsiveDropdownMenuFooter>
        </ResponsiveDropdownMenuContent>
      </ResponsiveDropdownMenuPortal>
    </ResponsiveDropdownMenu>
  )
}
`,
  contextFlat: `
import {
  ResponsiveContextMenu,
  ResponsiveContextMenuContent,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuTrigger,
} from "@/components/ui/responsive-context-menu"

export function App() {
  return (
    <ResponsiveContextMenu>
      <ResponsiveContextMenuTrigger>Canvas</ResponsiveContextMenuTrigger>
      <ResponsiveContextMenuContent>
        <ResponsiveContextMenuItem>Copy</ResponsiveContextMenuItem>
        <ResponsiveContextMenuItem>Paste</ResponsiveContextMenuItem>
      </ResponsiveContextMenuContent>
    </ResponsiveContextMenu>
  )
}
`,
  actionBarNoOverflow: `
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarSelection,
} from "@/components/ui/responsive-action-bar"

export function App() {
  return (
    <ResponsiveActionBar open>
      <ResponsiveActionBarContent>
        <ResponsiveActionBarSelection>
          <ResponsiveActionBarCount>3 selected</ResponsiveActionBarCount>
        </ResponsiveActionBarSelection>
        <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
      </ResponsiveActionBarContent>
    </ResponsiveActionBar>
  )
}
`,
  actionBarFlatOverflow: `
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarContent,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowTrigger,
} from "@/components/ui/responsive-action-bar"

export function App() {
  return (
    <ResponsiveActionBar open>
      <ResponsiveActionBarContent>
        <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        <ResponsiveActionBarOverflow>
          <ResponsiveActionBarOverflowTrigger />
          <ResponsiveActionBarOverflowContent>
            <ResponsiveActionBarOverflowItem>Duplicate</ResponsiveActionBarOverflowItem>
          </ResponsiveActionBarOverflowContent>
        </ResponsiveActionBarOverflow>
      </ResponsiveActionBarContent>
    </ResponsiveActionBar>
  )
}
`,
  actionBarFullOverflow: `
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarInput,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowCheckboxItem,
  ResponsiveActionBarOverflowClose,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowDescription,
  ResponsiveActionBarOverflowFooter,
  ResponsiveActionBarOverflowGroup,
  ResponsiveActionBarOverflowHeader,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowLabel,
  ResponsiveActionBarOverflowRadioGroup,
  ResponsiveActionBarOverflowRadioItem,
  ResponsiveActionBarOverflowSeparator,
  ResponsiveActionBarOverflowShortcut,
  ResponsiveActionBarOverflowSub,
  ResponsiveActionBarOverflowSubContent,
  ResponsiveActionBarOverflowSubTrigger,
  ResponsiveActionBarOverflowTitle,
  ResponsiveActionBarOverflowTrigger,
} from "@/components/ui/responsive-action-bar"

export function App() {
  return (
    <ResponsiveActionBar open>
      <ResponsiveActionBarContent>
        <ResponsiveActionBarClear />
        <ResponsiveActionBarInput aria-label="Filter" />
        <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        <ResponsiveActionBarOverflow>
          <ResponsiveActionBarOverflowTrigger />
          <ResponsiveActionBarOverflowContent>
            <ResponsiveActionBarOverflowHeader>
              <ResponsiveActionBarOverflowTitle>More</ResponsiveActionBarOverflowTitle>
              <ResponsiveActionBarOverflowDescription>Bulk actions</ResponsiveActionBarOverflowDescription>
            </ResponsiveActionBarOverflowHeader>
            <ResponsiveActionBarOverflowGroup>
              <ResponsiveActionBarOverflowLabel>Manage</ResponsiveActionBarOverflowLabel>
              <ResponsiveActionBarOverflowItem>
                Export <ResponsiveActionBarOverflowShortcut>⌘E</ResponsiveActionBarOverflowShortcut>
              </ResponsiveActionBarOverflowItem>
              <ResponsiveActionBarOverflowCheckboxItem checked>
                Pin
              </ResponsiveActionBarOverflowCheckboxItem>
            </ResponsiveActionBarOverflowGroup>
            <ResponsiveActionBarOverflowSeparator />
            <ResponsiveActionBarOverflowRadioGroup value="a">
              <ResponsiveActionBarOverflowRadioItem value="a">A</ResponsiveActionBarOverflowRadioItem>
            </ResponsiveActionBarOverflowRadioGroup>
            <ResponsiveActionBarOverflowSub>
              <ResponsiveActionBarOverflowSubTrigger>Move to</ResponsiveActionBarOverflowSubTrigger>
              <ResponsiveActionBarOverflowSubContent>
                <ResponsiveActionBarOverflowItem>Folder</ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowSubContent>
            </ResponsiveActionBarOverflowSub>
            <ResponsiveActionBarOverflowFooter>
              <ResponsiveActionBarOverflowClose>Close</ResponsiveActionBarOverflowClose>
            </ResponsiveActionBarOverflowFooter>
          </ResponsiveActionBarOverflowContent>
        </ResponsiveActionBarOverflow>
      </ResponsiveActionBarContent>
    </ResponsiveActionBar>
  )
}
`,
} as const

const FLAT_MENU_FORBIDDEN_SYMBOLS = [
  "action-sheet-sub-content",
  "action-sheet-sub-trigger",
  "action-sheet-sub-panel",
  "action-sheet-checkbox-item",
  "action-sheet-radio-group",
  "action-sheet-radio-item",
  "action-sheet-group",
  "action-sheet-label",
  "action-sheet-shortcut",
  "drilldown-sub-header",
  "drilldown-sub-title",
  '[role="heading"][aria-level="1"]',
] as const

const ACTION_BAR_NO_OVERFLOW_FORBIDDEN_SYMBOLS = [
  "responsive-action-bar-overflow-trigger",
  "responsive-action-bar-overflow-inner",
  "action-sheet-list",
  "action-sheet-item",
  "action-sheet-sub-content",
  "drilldown-root",
  "drilldown-sub-header",
  "dropdown-menu-content",
  "dropdown-menu-item",
] as const

const BASE_UI_SEPARATOR_RE = /@base-ui\/react\/separator\//
const BASE_UI_MENU_RE = /@base-ui\/react\/menu\//
const BASE_UI_INPUT_RE = /@base-ui\/react\/input\//
const SUBMENU_AND_CHECK_ICONS_RE =
  /lucide-react\/.*icons\/(?:chevron-right|chevron-left|check)\.[cm]?js$/
const MORE_VERTICAL_ICON_RE =
  /lucide-react\/.*icons\/(?:ellipsis-vertical|more-vertical)\.[cm]?js$/
const OVERFLOW_AND_MENU_ICONS_RE =
  /lucide-react\/.*icons\/(?:ellipsis|more-horizontal|chevron-right|chevron-left|check)\.[cm]?js$/

describe("menu & action-bar Rolldown tree-shaking gate (T1)", () => {
  it("eliminates unused menu sub-parts, drill-down logic, and input modules with paired relative delta floors", async () => {
    const [
      dropdownFlat,
      dropdownFull,
      contextFlat,
      actionBarNoOverflow,
      actionBarFlatOverflow,
      actionBarFullOverflow,
    ] = await Promise.all([
      bundleFixture(FIXTURES.dropdownFlat),
      bundleFixture(FIXTURES.dropdownFull),
      bundleFixture(FIXTURES.contextFlat),
      bundleFixture(FIXTURES.actionBarNoOverflow),
      bundleFixture(FIXTURES.actionBarFlatOverflow),
      bundleFixture(FIXTURES.actionBarFullOverflow),
    ])

    // Anti-vacuous entry & positive retained-slot guards across all 6 fixtures
    for (const [name, bundle, markers] of [
      [
        "dropdown-flat",
        dropdownFlat,
        ["action-sheet-list", "action-sheet-item"],
      ],
      [
        "dropdown-full",
        dropdownFull,
        [
          "action-sheet-list",
          "action-sheet-sub-content",
          "drilldown-sub-header",
        ],
      ],
      ["context-flat", contextFlat, ["action-sheet-list", "action-sheet-item"]],
      [
        "action-bar-no-overflow",
        actionBarNoOverflow,
        ["responsive-action-bar-content", "responsive-action-bar-action"],
      ],
      [
        "action-bar-flat-overflow",
        actionBarFlatOverflow,
        [
          "responsive-action-bar-overflow-trigger",
          "action-sheet-list",
          "action-sheet-item",
        ],
      ],
      [
        "action-bar-full-overflow",
        actionBarFullOverflow,
        [
          "responsive-action-bar-overflow-trigger",
          "action-sheet-sub-content",
          "drilldown-sub-header",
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

    // Anti-vacuous positive checks on full fixtures so module regexes and forbidden symbol lists cannot drift silently
    for (const symbol of FLAT_MENU_FORBIDDEN_SYMBOLS) {
      expect(
        dropdownFull.code,
        `dropdown-full: forbidden flat-menu symbol "${symbol}" must be retained in full fixture (prevents vacuous checks)`,
      ).toContain(symbol)
      expect(
        actionBarFullOverflow.code,
        `action-bar-full-overflow: forbidden flat-menu symbol "${symbol}" must be retained in full fixture (prevents vacuous checks)`,
      ).toContain(symbol)
    }
    for (const symbol of ACTION_BAR_NO_OVERFLOW_FORBIDDEN_SYMBOLS) {
      expect(
        actionBarFullOverflow.code,
        `action-bar-full-overflow: forbidden no-overflow symbol "${symbol}" must be retained in full fixture (prevents vacuous checks)`,
      ).toContain(symbol)
    }
    expect(
      findActiveModulesMatching(dropdownFull, BASE_UI_SEPARATOR_RE).length,
    ).toBeGreaterThan(0)
    expect(
      findActiveModulesMatching(dropdownFull, SUBMENU_AND_CHECK_ICONS_RE)
        .length,
    ).toBeGreaterThan(0)
    expect(
      findActiveModulesMatching(actionBarFullOverflow, BASE_UI_MENU_RE).length,
    ).toBeGreaterThan(0)
    expect(
      findActiveModulesMatching(actionBarFullOverflow, BASE_UI_INPUT_RE).length,
    ).toBeGreaterThan(0)
    expect(
      findActiveModulesMatching(
        actionBarFullOverflow,
        OVERFLOW_AND_MENU_ICONS_RE,
      ).length,
    ).toBeGreaterThan(0)

    // Layer 1 & 2: Flat menu fixtures eliminate ActionSheetSub/drilldown/separator/unused icons & dead symbols
    for (const [name, bundle] of [
      ["dropdown-flat", dropdownFlat],
      ["context-flat", contextFlat],
      ["action-bar-flat-overflow", actionBarFlatOverflow],
    ] as const) {
      expect(
        getRenderedLength(
          bundle,
          "registry/shadcn/ui/foundation/responsive-action-sheet.tsx",
        ),
        `${name}: responsive-action-sheet.tsx must be tree-shaken to 0 B`,
      ).toBe(0)
      expect(
        getRenderedLength(bundle, "src/components/ui/separator.tsx"),
        `${name}: separator.tsx must be absent`,
      ).toBe(0)
      expect(
        findActiveModulesMatching(bundle, BASE_UI_SEPARATOR_RE),
        `${name}: @base-ui/react/separator must be absent`,
      ).toEqual([])
      expect(
        findActiveModulesMatching(bundle, SUBMENU_AND_CHECK_ICONS_RE),
        `${name}: unused submenu/checkbox lucide icons must be absent`,
      ).toEqual([])
      expect(
        getRenderedLength(
          bundle,
          "registry/shadcn/ui/foundation/responsive-drilldown.tsx",
        ),
        `${name}: responsive-drilldown.tsx exceeded 2,500 B ceiling`,
      ).toBeLessThanOrEqual(2_500)

      for (const symbol of FLAT_MENU_FORBIDDEN_SYMBOLS) {
        expect(
          bundle.code,
          `${name}: dead symbol "${symbol}" leaked into minified bundle`,
        ).not.toContain(symbol)
      }
    }

    // ContextMenu flat additionally drops MobileTrigger and MoreVerticalIcon
    expect(
      findActiveModulesMatching(contextFlat, MORE_VERTICAL_ICON_RE),
    ).toEqual([])
    expect(contextFlat.code).not.toContain("context-menu-mobile-trigger")

    // Bar-only ActionBar eliminates entire overflow/menu/action-sheet/drilldown/separator/input stack
    expect(
      findActiveModulesMatching(
        actionBarNoOverflow,
        /(?:responsive-action-sheet|responsive-menu-parts|responsive-drilldown)/,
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

    // Layer 3: Dependency-bump-immune paired relative delta floors + per-module ceilings
    const dropdownRawDelta = dropdownFull.rawBytes - dropdownFlat.rawBytes
    const dropdownGzipDelta = dropdownFull.gzipBytes - dropdownFlat.gzipBytes
    expect(dropdownRawDelta).toBeGreaterThanOrEqual(35_000)
    expect(dropdownGzipDelta).toBeGreaterThanOrEqual(10_000)

    const actionBarRawDelta =
      actionBarFullOverflow.rawBytes - actionBarNoOverflow.rawBytes
    const actionBarGzipDelta =
      actionBarFullOverflow.gzipBytes - actionBarNoOverflow.gzipBytes
    expect(actionBarRawDelta).toBeGreaterThanOrEqual(110_000)
    expect(actionBarGzipDelta).toBeGreaterThanOrEqual(35_000)

    expect(
      getRenderedLength(
        dropdownFlat,
        "registry/shadcn/ui/foundation/responsive-menu-parts.tsx",
      ),
    ).toBeLessThanOrEqual(4_500)
    expect(
      getRenderedLength(
        dropdownFlat,
        "registry/shadcn/ui/foundation/responsive-action-sheet-items.tsx",
      ),
    ).toBeLessThanOrEqual(17_000)
  })
})

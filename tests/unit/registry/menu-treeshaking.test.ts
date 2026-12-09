import path from "node:path"
import { gzipSync } from "node:zlib"
import react from "@vitejs/plugin-react"
import { build, type Plugin } from "vite"
import { describe, expect, it } from "vitest"

import { ROOT_DIR, toPosixPath } from "../../../scripts/lib/registry-scan.mjs"
import {
  registryAliasPlugin,
  ROLLDOWN_CODE_SPLITTING_GROUPS,
} from "../../../scripts/lib/vite-aliases.mjs"

const VIRTUAL_ENTRY_ID = "\0menu-treeshaking-entry.tsx"
const EXTERNAL_PACKAGES = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "react-dom/client",
]

interface BundledFixture {
  readonly code: string
  readonly rawBytes: number
  readonly gzipBytes: number
  readonly chunkCount: number
  readonly exports: readonly string[]
  readonly renderedModules: ReadonlyMap<string, number>
}

interface RollupLikeChunk {
  readonly type: "chunk"
  readonly fileName: string
  readonly isEntry: boolean
  readonly imports: readonly string[]
  readonly dynamicImports: readonly string[]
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

async function bundleFixture(
  entrySource: string,
  options?: { readonly multiChunk?: boolean },
): Promise<BundledFixture> {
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
        ...(options?.multiChunk
          ? {
              output: {
                codeSplitting: {
                  groups: [...ROLLDOWN_CODE_SPLITTING_GROUPS],
                },
              },
            }
          : {}),
      },
    },
  })

  const outputs = Array.isArray(result) ? result : [result]
  const firstOutput = outputs[0]
  if (firstOutput === undefined || !("output" in firstOutput)) {
    throw new Error("Expected Vite/Rolldown build output bundle")
  }
  const chunks = firstOutput.output.filter(
    (entry): entry is typeof entry & RollupLikeChunk => entry.type === "chunk",
  )
  const entryChunk = chunks.find((entry) => entry.isEntry)
  if (entryChunk === undefined) {
    throw new Error("Expected entry chunk in Vite/Rolldown build output")
  }

  const chunksByFileName = new Map(
    chunks.map((chunk) => [chunk.fileName, chunk] as const),
  )
  const reachableChunks: RollupLikeChunk[] = []
  const visitedFiles = new Set<string>()
  const queue: RollupLikeChunk[] = [entryChunk]
  visitedFiles.add(entryChunk.fileName)

  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined) {
      continue
    }
    reachableChunks.push(current)
    for (const refFile of [...current.imports, ...current.dynamicImports]) {
      if (visitedFiles.has(refFile)) {
        continue
      }
      const nextChunk = chunksByFileName.get(refFile)
      if (nextChunk !== undefined) {
        visitedFiles.add(refFile)
        queue.push(nextChunk)
      }
    }
  }

  if (reachableChunks.length !== chunks.length) {
    const unaccounted = chunks
      .filter((c) => !visitedFiles.has(c.fileName))
      .map((c) => c.fileName)
    throw new Error(
      `Unaccounted Vite/Rolldown output chunk(s) unreachable from entry "${entryChunk.fileName}": ${unaccounted.join(", ")}`,
    )
  }

  const renderedModules = new Map<string, number>()
  let rawBytes = 0
  let gzipBytes = 0
  const codeParts: string[] = []
  for (const chunk of reachableChunks) {
    codeParts.push(chunk.code)
    rawBytes += Buffer.byteLength(chunk.code, "utf8")
    gzipBytes += gzipSync(chunk.code).byteLength
    for (const [moduleId, info] of Object.entries(chunk.modules)) {
      const normalized = normalizeModulePath(moduleId)
      renderedModules.set(
        normalized,
        (renderedModules.get(normalized) ?? 0) + info.renderedLength,
      )
    }
  }

  return {
    code: codeParts.join("\n"),
    rawBytes,
    gzipBytes,
    chunkCount: reachableChunks.length,
    exports: entryChunk.exports,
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
  SysthemeDropdownMenu,
  SysthemeDropdownMenuContent,
  SysthemeDropdownMenuItem,
  SysthemeDropdownMenuTrigger,
} from "@/components/ui/systheme-dropdown-menu"

export function App() {
  return (
    <SysthemeDropdownMenu>
      <SysthemeDropdownMenuTrigger>Actions</SysthemeDropdownMenuTrigger>
      <SysthemeDropdownMenuContent>
        <SysthemeDropdownMenuItem>Edit</SysthemeDropdownMenuItem>
        <SysthemeDropdownMenuItem>Delete</SysthemeDropdownMenuItem>
      </SysthemeDropdownMenuContent>
    </SysthemeDropdownMenu>
  )
}
`,
  dropdownDrawerSub: `
import {
  SysthemeDropdownMenu,
  SysthemeDropdownMenuContent,
  SysthemeDropdownMenuItem,
  SysthemeDropdownMenuSub,
  SysthemeDropdownMenuSubContent,
  SysthemeDropdownMenuSubTrigger,
  SysthemeDropdownMenuTrigger,
} from "@/components/ui/systheme-dropdown-menu"

export function App() {
  return (
    <SysthemeDropdownMenu>
      <SysthemeDropdownMenuTrigger>Actions</SysthemeDropdownMenuTrigger>
      <SysthemeDropdownMenuContent>
        <SysthemeDropdownMenuItem>Edit</SysthemeDropdownMenuItem>
        <SysthemeDropdownMenuSub>
          <SysthemeDropdownMenuSubTrigger>More</SysthemeDropdownMenuSubTrigger>
          <SysthemeDropdownMenuSubContent>
            <SysthemeDropdownMenuItem>Nested</SysthemeDropdownMenuItem>
          </SysthemeDropdownMenuSubContent>
        </SysthemeDropdownMenuSub>
      </SysthemeDropdownMenuContent>
    </SysthemeDropdownMenu>
  )
}
`,
  dropdownFull: `
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import {
  SysthemeDropdownMenu,
  SysthemeDropdownMenuCheckboxItem,
  SysthemeDropdownMenuClose,
  SysthemeDropdownMenuContent,
  SysthemeDropdownMenuDescription,
  SysthemeDropdownMenuFooter,
  SysthemeDropdownMenuGroup,
  SysthemeDropdownMenuHeader,
  SysthemeDropdownMenuItem,
  SysthemeDropdownMenuLabel,
  SysthemeDropdownMenuPortal,
  SysthemeDropdownMenuRadioGroup,
  SysthemeDropdownMenuRadioItem,
  SysthemeDropdownMenuSeparator,
  SysthemeDropdownMenuShortcut,
  SysthemeDropdownMenuSub,
  SysthemeDropdownMenuSubContent,
  SysthemeDropdownMenuSubTrigger,
  SysthemeDropdownMenuTitle,
  SysthemeDropdownMenuTrigger,
} from "@/components/ui/systheme-dropdown-menu"

export function App() {
  return (
    <SysthemeDropdownMenu
      responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
      sheetSurface={actionSheetSheetSurface}
    >
      <SysthemeDropdownMenuTrigger>Actions</SysthemeDropdownMenuTrigger>
      <SysthemeDropdownMenuPortal>
        <SysthemeDropdownMenuContent>
          <SysthemeDropdownMenuHeader>
            <SysthemeDropdownMenuTitle>Menu</SysthemeDropdownMenuTitle>
            <SysthemeDropdownMenuDescription>Options</SysthemeDropdownMenuDescription>
          </SysthemeDropdownMenuHeader>
          <SysthemeDropdownMenuGroup>
            <SysthemeDropdownMenuLabel>Main</SysthemeDropdownMenuLabel>
            <SysthemeDropdownMenuItem>
              Edit <SysthemeDropdownMenuShortcut>⌘E</SysthemeDropdownMenuShortcut>
            </SysthemeDropdownMenuItem>
            <SysthemeDropdownMenuCheckboxItem checked>
              Pin
            </SysthemeDropdownMenuCheckboxItem>
          </SysthemeDropdownMenuGroup>
          <SysthemeDropdownMenuSeparator />
          <SysthemeDropdownMenuRadioGroup value="a">
            <SysthemeDropdownMenuRadioItem value="a">A</SysthemeDropdownMenuRadioItem>
          </SysthemeDropdownMenuRadioGroup>
          <SysthemeDropdownMenuSub>
            <SysthemeDropdownMenuSubTrigger>More</SysthemeDropdownMenuSubTrigger>
            <SysthemeDropdownMenuSubContent>
              <SysthemeDropdownMenuItem>Nested</SysthemeDropdownMenuItem>
            </SysthemeDropdownMenuSubContent>
          </SysthemeDropdownMenuSub>
          <SysthemeDropdownMenuFooter>
            <SysthemeDropdownMenuClose>Done</SysthemeDropdownMenuClose>
          </SysthemeDropdownMenuFooter>
        </SysthemeDropdownMenuContent>
      </SysthemeDropdownMenuPortal>
    </SysthemeDropdownMenu>
  )
}
`,
  contextFlat: `
import {
  SysthemeContextMenu,
  SysthemeContextMenuContent,
  SysthemeContextMenuItem,
  SysthemeContextMenuTrigger,
} from "@/components/ui/systheme-context-menu"

export function App() {
  return (
    <SysthemeContextMenu>
      <SysthemeContextMenuTrigger>Canvas</SysthemeContextMenuTrigger>
      <SysthemeContextMenuContent>
        <SysthemeContextMenuItem>Copy</SysthemeContextMenuItem>
        <SysthemeContextMenuItem>Paste</SysthemeContextMenuItem>
      </SysthemeContextMenuContent>
    </SysthemeContextMenu>
  )
}
`,
  contextFull: `
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import {
  SysthemeContextMenu,
  SysthemeContextMenuCheckboxItem,
  SysthemeContextMenuClose,
  SysthemeContextMenuContent,
  SysthemeContextMenuDescription,
  SysthemeContextMenuFooter,
  SysthemeContextMenuGroup,
  SysthemeContextMenuHeader,
  SysthemeContextMenuItem,
  SysthemeContextMenuLabel,
  SysthemeContextMenuMobileTrigger,
  SysthemeContextMenuRadioGroup,
  SysthemeContextMenuRadioItem,
  SysthemeContextMenuSeparator,
  SysthemeContextMenuShortcut,
  SysthemeContextMenuSub,
  SysthemeContextMenuSubContent,
  SysthemeContextMenuSubTrigger,
  SysthemeContextMenuTitle,
  SysthemeContextMenuTrigger,
} from "@/components/ui/systheme-context-menu"

export function App() {
  return (
    <SysthemeContextMenu
      responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
      coarseSurface="sheet"
      sheetSurface={actionSheetSheetSurface}
    >
      <SysthemeContextMenuTrigger>
        Canvas
        <SysthemeContextMenuMobileTrigger />
      </SysthemeContextMenuTrigger>
      <SysthemeContextMenuContent>
        <SysthemeContextMenuHeader>
          <SysthemeContextMenuTitle>Canvas</SysthemeContextMenuTitle>
          <SysthemeContextMenuDescription>Actions</SysthemeContextMenuDescription>
        </SysthemeContextMenuHeader>
        <SysthemeContextMenuGroup>
          <SysthemeContextMenuLabel>Edit</SysthemeContextMenuLabel>
          <SysthemeContextMenuItem>
            Copy <SysthemeContextMenuShortcut>⌘C</SysthemeContextMenuShortcut>
          </SysthemeContextMenuItem>
          <SysthemeContextMenuCheckboxItem checked>
            Pin
          </SysthemeContextMenuCheckboxItem>
        </SysthemeContextMenuGroup>
        <SysthemeContextMenuSeparator />
        <SysthemeContextMenuRadioGroup value="a">
          <SysthemeContextMenuRadioItem value="a">A</SysthemeContextMenuRadioItem>
        </SysthemeContextMenuRadioGroup>
        <SysthemeContextMenuSub>
          <SysthemeContextMenuSubTrigger>Export</SysthemeContextMenuSubTrigger>
          <SysthemeContextMenuSubContent>
            <SysthemeContextMenuItem>PDF</SysthemeContextMenuItem>
          </SysthemeContextMenuSubContent>
        </SysthemeContextMenuSub>
        <SysthemeContextMenuFooter>
          <SysthemeContextMenuClose>Done</SysthemeContextMenuClose>
        </SysthemeContextMenuFooter>
      </SysthemeContextMenuContent>
    </SysthemeContextMenu>
  )
}
`,
  menubarFlat: `
import {
  SysthemeMenubar,
  SysthemeMenubarContent,
  SysthemeMenubarItem,
  SysthemeMenubarMenu,
  SysthemeMenubarTrigger,
} from "@/components/ui/systheme-menubar"

export function App() {
  return (
    <SysthemeMenubar>
      <SysthemeMenubarMenu>
        <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
        <SysthemeMenubarContent>
          <SysthemeMenubarItem>New Tab</SysthemeMenubarItem>
          <SysthemeMenubarItem>Print</SysthemeMenubarItem>
        </SysthemeMenubarContent>
      </SysthemeMenubarMenu>
    </SysthemeMenubar>
  )
}
`,
  menubarFull: `
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import {
  SysthemeMenubar,
  SysthemeMenubarCheckboxItem,
  SysthemeMenubarClose,
  SysthemeMenubarContent,
  SysthemeMenubarDescription,
  SysthemeMenubarFooter,
  SysthemeMenubarGroup,
  SysthemeMenubarHeader,
  SysthemeMenubarItem,
  SysthemeMenubarLabel,
  SysthemeMenubarMenu,
  SysthemeMenubarMobileTrigger,
  SysthemeMenubarPortal,
  SysthemeMenubarRadioGroup,
  SysthemeMenubarRadioItem,
  SysthemeMenubarSeparator,
  SysthemeMenubarShortcut,
  SysthemeMenubarSub,
  SysthemeMenubarSubContent,
  SysthemeMenubarSubTrigger,
  SysthemeMenubarTitle,
  SysthemeMenubarTrigger,
} from "@/components/ui/systheme-menubar"

export function App() {
  return (
    <SysthemeMenubar
      responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
      sheetSurface={actionSheetSheetSurface}
    >
      <SysthemeMenubarMobileTrigger>Menu</SysthemeMenubarMobileTrigger>
      <SysthemeMenubarHeader>
        <SysthemeMenubarTitle>App Menu</SysthemeMenubarTitle>
        <SysthemeMenubarDescription>Commands</SysthemeMenubarDescription>
      </SysthemeMenubarHeader>
      <SysthemeMenubarMenu>
        <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
        <SysthemeMenubarPortal>
          <SysthemeMenubarContent>
            <SysthemeMenubarGroup>
              <SysthemeMenubarLabel>Document</SysthemeMenubarLabel>
              <SysthemeMenubarItem>
                New Tab <SysthemeMenubarShortcut>⌘T</SysthemeMenubarShortcut>
              </SysthemeMenubarItem>
              <SysthemeMenubarCheckboxItem checked>
                Pin
              </SysthemeMenubarCheckboxItem>
            </SysthemeMenubarGroup>
            <SysthemeMenubarSeparator />
            <SysthemeMenubarRadioGroup value="a">
              <SysthemeMenubarRadioItem value="a">A</SysthemeMenubarRadioItem>
            </SysthemeMenubarRadioGroup>
            <SysthemeMenubarSub>
              <SysthemeMenubarSubTrigger>Share</SysthemeMenubarSubTrigger>
              <SysthemeMenubarSubContent>
                <SysthemeMenubarItem>Email link</SysthemeMenubarItem>
              </SysthemeMenubarSubContent>
            </SysthemeMenubarSub>
          </SysthemeMenubarContent>
        </SysthemeMenubarPortal>
      </SysthemeMenubarMenu>
      <SysthemeMenubarFooter>
        <SysthemeMenubarClose>Done</SysthemeMenubarClose>
      </SysthemeMenubarFooter>
    </SysthemeMenubar>
  )
}
`,
  actionBarNoOverflow: `
import {
  SysthemeActionBar,
  SysthemeActionBarAction,
  SysthemeActionBarContent,
  SysthemeActionBarCount,
  SysthemeActionBarSelection,
} from "@/components/ui/systheme-action-bar"

export function App() {
  return (
    <SysthemeActionBar open>
      <SysthemeActionBarContent>
        <SysthemeActionBarSelection>
          <SysthemeActionBarCount>3 selected</SysthemeActionBarCount>
        </SysthemeActionBarSelection>
        <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
      </SysthemeActionBarContent>
    </SysthemeActionBar>
  )
}
`,
  actionBarFlatOverflow: `
import {
  SysthemeActionBar,
  SysthemeActionBarAction,
  SysthemeActionBarContent,
  SysthemeActionBarOverflow,
  SysthemeActionBarOverflowContent,
  SysthemeActionBarOverflowItem,
  SysthemeActionBarOverflowTrigger,
} from "@/components/ui/systheme-action-bar"

export function App() {
  return (
    <SysthemeActionBar open>
      <SysthemeActionBarContent>
        <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
        <SysthemeActionBarOverflow>
          <SysthemeActionBarOverflowTrigger />
          <SysthemeActionBarOverflowContent>
            <SysthemeActionBarOverflowItem>Duplicate</SysthemeActionBarOverflowItem>
          </SysthemeActionBarOverflowContent>
        </SysthemeActionBarOverflow>
      </SysthemeActionBarContent>
    </SysthemeActionBar>
  )
}
`,
  actionBarFullOverflow: `
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeActionBar,
  SysthemeActionBarAction,
  SysthemeActionBarClear,
  SysthemeActionBarContent,
  SysthemeActionBarInput,
  SysthemeActionBarOverflow,
  SysthemeActionBarOverflowCheckboxItem,
  SysthemeActionBarOverflowClose,
  SysthemeActionBarOverflowContent,
  SysthemeActionBarOverflowDescription,
  SysthemeActionBarOverflowFooter,
  SysthemeActionBarOverflowGroup,
  SysthemeActionBarOverflowHeader,
  SysthemeActionBarOverflowItem,
  SysthemeActionBarOverflowLabel,
  SysthemeActionBarOverflowRadioGroup,
  SysthemeActionBarOverflowRadioItem,
  SysthemeActionBarOverflowSeparator,
  SysthemeActionBarOverflowShortcut,
  SysthemeActionBarOverflowSub,
  SysthemeActionBarOverflowSubContent,
  SysthemeActionBarOverflowSubTrigger,
  SysthemeActionBarOverflowTitle,
  SysthemeActionBarOverflowTrigger,
} from "@/components/ui/systheme-action-bar"

export function App() {
  return (
    <SysthemeActionBar
      open
      responsive={{ base: "drawer", sm: "sheet-bottom", lg: "bar" }}
      sheetSurface={sheetSurface}
    >
      <SysthemeActionBarContent>
        <SysthemeActionBarClear />
        <SysthemeActionBarInput aria-label="Filter" />
        <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
        <SysthemeActionBarOverflow
          responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
          sheetSurface={actionSheetSheetSurface}
        >
          <SysthemeActionBarOverflowTrigger />
          <SysthemeActionBarOverflowContent>
            <SysthemeActionBarOverflowHeader>
              <SysthemeActionBarOverflowTitle>More</SysthemeActionBarOverflowTitle>
              <SysthemeActionBarOverflowDescription>Bulk actions</SysthemeActionBarOverflowDescription>
            </SysthemeActionBarOverflowHeader>
            <SysthemeActionBarOverflowGroup>
              <SysthemeActionBarOverflowLabel>Manage</SysthemeActionBarOverflowLabel>
              <SysthemeActionBarOverflowItem>
                Export <SysthemeActionBarOverflowShortcut>⌘E</SysthemeActionBarOverflowShortcut>
              </SysthemeActionBarOverflowItem>
              <SysthemeActionBarOverflowCheckboxItem checked>
                Pin
              </SysthemeActionBarOverflowCheckboxItem>
            </SysthemeActionBarOverflowGroup>
            <SysthemeActionBarOverflowSeparator />
            <SysthemeActionBarOverflowRadioGroup value="a">
              <SysthemeActionBarOverflowRadioItem value="a">A</SysthemeActionBarOverflowRadioItem>
            </SysthemeActionBarOverflowRadioGroup>
            <SysthemeActionBarOverflowSub>
              <SysthemeActionBarOverflowSubTrigger>Move to</SysthemeActionBarOverflowSubTrigger>
              <SysthemeActionBarOverflowSubContent>
                <SysthemeActionBarOverflowItem>Folder</SysthemeActionBarOverflowItem>
              </SysthemeActionBarOverflowSubContent>
            </SysthemeActionBarOverflowSub>
            <SysthemeActionBarOverflowFooter>
              <SysthemeActionBarOverflowClose>Close</SysthemeActionBarOverflowClose>
            </SysthemeActionBarOverflowFooter>
          </SysthemeActionBarOverflowContent>
        </SysthemeActionBarOverflow>
      </SysthemeActionBarContent>
    </SysthemeActionBar>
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
  "systheme-action-bar-overflow-trigger",
  "systheme-action-bar-overflow-inner",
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
  it(
    "eliminates stock Sheet, drill-down, unused menu sub-parts, and input modules with literal 0 B gates and paired relative delta floors",
    { timeout: 25_000 },
    async () => {
      const [
        dropdownFlat,
        dropdownFlatMulti,
        dropdownDrawerSub,
        dropdownFull,
        contextFlat,
        contextFlatMulti,
        contextFull,
        menubarFlat,
        menubarFlatMulti,
        menubarFull,
        actionBarNoOverflow,
        actionBarFlatOverflow,
        actionBarFlatOverflowMulti,
        actionBarFullOverflow,
      ] = await Promise.all([
        bundleFixture(FIXTURES.dropdownFlat),
        bundleFixture(FIXTURES.dropdownFlat, { multiChunk: true }),
        bundleFixture(FIXTURES.dropdownDrawerSub),
        bundleFixture(FIXTURES.dropdownFull),
        bundleFixture(FIXTURES.contextFlat),
        bundleFixture(FIXTURES.contextFlat, { multiChunk: true }),
        bundleFixture(FIXTURES.contextFull),
        bundleFixture(FIXTURES.menubarFlat),
        bundleFixture(FIXTURES.menubarFlat, { multiChunk: true }),
        bundleFixture(FIXTURES.menubarFull),
        bundleFixture(FIXTURES.actionBarNoOverflow),
        bundleFixture(FIXTURES.actionBarFlatOverflow),
        bundleFixture(FIXTURES.actionBarFlatOverflow, { multiChunk: true }),
        bundleFixture(FIXTURES.actionBarFullOverflow),
      ])

      // Anti-vacuous entry & positive retained-slot guards across all fixtures
      for (const [name, bundle, markers] of [
        [
          "dropdown-flat",
          dropdownFlat,
          ["action-sheet-list", "action-sheet-item"],
        ],
        [
          "dropdown-drawer-sub",
          dropdownDrawerSub,
          [
            "action-sheet-list",
            "action-sheet-item",
            "action-sheet-sub-panel",
            "action-sheet-sub-trigger",
          ],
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
        [
          "context-flat",
          contextFlat,
          ["action-sheet-list", "action-sheet-item"],
        ],
        [
          "context-full",
          contextFull,
          [
            "action-sheet-list",
            "action-sheet-sub-content",
            "drilldown-sub-header",
            "context-menu-mobile-trigger",
          ],
        ],
        [
          "menubar-flat",
          menubarFlat,
          ["action-sheet-list", "action-sheet-item", "systheme-menubar"],
        ],
        [
          "menubar-full",
          menubarFull,
          [
            "action-sheet-list",
            "action-sheet-sub-content",
            "drilldown-sub-header",
            "systheme-menubar",
          ],
        ],
        [
          "action-bar-no-overflow",
          actionBarNoOverflow,
          ["systheme-action-bar-content", "systheme-action-bar-action"],
        ],
        [
          "action-bar-flat-overflow",
          actionBarFlatOverflow,
          [
            "systheme-action-bar-overflow-trigger",
            "action-sheet-list",
            "action-sheet-item",
          ],
        ],
        [
          "action-bar-full-overflow",
          actionBarFullOverflow,
          [
            "systheme-action-bar-overflow-trigger",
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

      // Anti-vacuous positive controls on opt-in Sheet + full menu fixtures
      for (const [name, bundle] of [
        ["dropdown-full", dropdownFull],
        ["context-full", contextFull],
        ["menubar-full", menubarFull],
        ["action-bar-full-overflow", actionBarFullOverflow],
      ] as const) {
        expect(
          getRenderedLength(bundle, "src/components/ui/sheet.tsx"),
          `${name}: opt-in sheetSurface must retain stock sheet.tsx`,
        ).toBeGreaterThan(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
          ),
          `${name}: opt-in sheetSurface must retain sheet-surface.tsx`,
        ).toBeGreaterThan(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/action-sheet/action-sheet-sheet-surface.tsx",
          ),
          `${name}: opt-in sheetSurface must retain action-sheet-sheet-surface.tsx`,
        ).toBeGreaterThan(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/responsive-drilldown.tsx",
          ),
          `${name}: opt-in sheetSurface must retain responsive-drilldown.tsx`,
        ).toBeGreaterThan(0)
        expect(
          findActiveModulesMatching(bundle, BASE_UI_SEPARATOR_RE).length,
          `${name}: full fixture must retain @base-ui/react/separator`,
        ).toBeGreaterThan(0)
        expect(
          findActiveModulesMatching(bundle, SUBMENU_AND_CHECK_ICONS_RE).length,
          `${name}: full fixture must retain submenu/check icons`,
        ).toBeGreaterThan(0)
        for (const symbol of FLAT_MENU_FORBIDDEN_SYMBOLS) {
          expect(
            bundle.code,
            `${name}: forbidden flat-menu symbol "${symbol}" must be retained in full fixture`,
          ).toContain(symbol)
        }
      }

      for (const symbol of FLAT_MENU_FORBIDDEN_SYMBOLS) {
        expect(
          actionBarFullOverflow.code,
          `action-bar-full-overflow: forbidden flat-menu symbol "${symbol}" must be retained in full fixture`,
        ).toContain(symbol)
      }
      for (const symbol of ACTION_BAR_NO_OVERFLOW_FORBIDDEN_SYMBOLS) {
        expect(
          actionBarFullOverflow.code,
          `action-bar-full-overflow: forbidden no-overflow symbol "${symbol}" must be retained in full fixture`,
        ).toContain(symbol)
      }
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

      // Strict 0 B Sheet + 0 B Drilldown + 0 B Handle + 0 B unused sub-parts on flat DropdownMenu, ContextMenu, and ActionBar Overflow
      // across both single-chunk and multi-chunk Rolldown builds
      for (const [name, bundle] of [
        ["dropdown-flat", dropdownFlat],
        ["dropdown-flat-multi", dropdownFlatMulti],
        ["context-flat", contextFlat],
        ["context-flat-multi", contextFlatMulti],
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
            "registry/shadcn/ui/foundation/action-sheet/action-sheet-sheet-surface.tsx",
          ),
          `${name}: action-sheet-sheet-surface.tsx must be literal 0 B`,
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
            "registry/shadcn/ui/foundation/responsive-overlay.tsx",
          ),
          `${name}: monolithic responsive-overlay.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/responsive-menu-parts.tsx",
          ),
          `${name}: responsive-menu-parts.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/responsive-action-sheet.tsx",
          ),
          `${name}: legacy responsive-action-sheet.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/core/lib/overlay/adaptive-handle.ts",
          ),
          `${name}: adaptive-handle.ts must be literal 0 B when handle is omitted`,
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

      // Multi-chunk sanity: verify ROLLDOWN_CODE_SPLITTING_GROUPS actually split chunks
      expect(dropdownFlatMulti.chunkCount).toBeGreaterThanOrEqual(2)
      expect(contextFlatMulti.chunkCount).toBeGreaterThanOrEqual(2)
      expect(menubarFlatMulti.chunkCount).toBeGreaterThanOrEqual(2)
      expect(actionBarFlatOverflowMulti.chunkCount).toBeGreaterThanOrEqual(2)

      // Flat Menubar stays literal 0 B Sheet, 0 B responsive-drilldown, 0 B responsive-overlay, 0 B handle, 0 B Separator
      for (const [name, bundle] of [
        ["menubar-flat", menubarFlat],
        ["menubar-flat-multi", menubarFlatMulti],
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
            "registry/shadcn/ui/foundation/action-sheet/action-sheet-sheet-surface.tsx",
          ),
          `${name}: action-sheet-sheet-surface.tsx must be literal 0 B`,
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
            "registry/shadcn/ui/foundation/responsive-overlay.tsx",
          ),
          `${name}: monolithic responsive-overlay.tsx must be literal 0 B`,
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
        expect(bundle.code).not.toContain("drilldown-sub-header")
        expect(bundle.code).not.toContain("action-sheet-checkbox-item")
        expect(bundle.code).not.toContain("action-sheet-radio-item")
      }

      // Default Drawer-with-submenus stays literal 0 B Sheet AND literal 0 B responsive-drilldown.tsx
      expect(
        getRenderedLength(dropdownDrawerSub, "src/components/ui/sheet.tsx"),
      ).toBe(0)
      expect(
        getRenderedLength(
          dropdownDrawerSub,
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
      ).toBe(0)
      expect(
        getRenderedLength(
          dropdownDrawerSub,
          "registry/shadcn/ui/foundation/action-sheet/action-sheet-sheet-surface.tsx",
        ),
      ).toBe(0)
      expect(
        getRenderedLength(
          dropdownDrawerSub,
          "registry/shadcn/ui/foundation/responsive-drilldown.tsx",
        ),
      ).toBe(0)
      expect(
        getRenderedLength(
          dropdownDrawerSub,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
      ).toBe(0)

      // ContextMenu flat additionally drops MobileTrigger and MoreVerticalIcon
      expect(
        findActiveModulesMatching(contextFlat, MORE_VERTICAL_ICON_RE),
      ).toEqual([])
      expect(contextFlat.code).not.toContain("context-menu-mobile-trigger")

      // Bar-only ActionBar eliminates entire overflow/menu/action-sheet/drilldown/sheet/separator/input stack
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
        getRenderedLength(
          actionBarNoOverflow,
          "registry/shadcn/ui/foundation/responsive-overlay.tsx",
        ),
      ).toBe(0)
      expect(
        findActiveModulesMatching(
          actionBarNoOverflow,
          /(?:action-sheet-|responsive-action-sheet|responsive-menu-parts|responsive-drilldown|systheme-dropdown-menu)/,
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

      const contextRawDelta = contextFull.rawBytes - contextFlat.rawBytes
      const contextGzipDelta = contextFull.gzipBytes - contextFlat.gzipBytes
      expect(contextRawDelta).toBeGreaterThanOrEqual(35_000)
      expect(contextGzipDelta).toBeGreaterThanOrEqual(10_000)

      const actionBarRawDelta =
        actionBarFullOverflow.rawBytes - actionBarNoOverflow.rawBytes
      const actionBarGzipDelta =
        actionBarFullOverflow.gzipBytes - actionBarNoOverflow.gzipBytes
      expect(actionBarRawDelta).toBeGreaterThanOrEqual(110_000)
      expect(actionBarGzipDelta).toBeGreaterThanOrEqual(35_000)

      expect(
        getRenderedLength(
          dropdownFlat,
          "registry/shadcn/ui/foundation/action-sheet/action-sheet-items.tsx",
        ),
      ).toBeLessThanOrEqual(17_000)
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

import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  CommandPanel,
  CommandPanelEmpty,
  CommandPanelFooter,
  CommandPanelGroup,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/command-panel"
import {
  AdaptiveCommandBreadcrumb,
  AdaptiveCommandDialog,
  AdaptiveCommandDialogContent,
  AdaptiveCommandPage,
  AdaptiveCommandPageTrigger,
  AdaptiveCommandTrigger,
  useCommandNavigation,
  useCommandPagesActions,
  type CommandNavigationSlice,
  type AdaptiveCommandDialogProps,
} from "@/components/ui/adaptive-command-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { AdaptiveCommandDialogDemo } from "../../../registry/shadcn/examples/pickers/adaptive-command-dialog-demo"

describe("AdaptiveCommandDialog SSR, navigation, sub-pages, and manifest", () => {
  it("declares command-panel and overlay/shortcut/breadcrumb dependencies without selection-commit or host command", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/adaptive-command-dialog.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly name: string
      readonly type: string
      readonly meta: { readonly base: string; readonly tier: number }
      readonly registryDependencies: readonly string[]
      readonly files: readonly { readonly target?: string }[]
    }

    expect(manifest.name).toBe("adaptive-command-dialog")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 2 })
    expect(manifest.files.map((file) => file.target)).toEqual([
      "@ui/adaptive-command-dialog.tsx",
    ])

    const deps = manifest.registryDependencies.map((dep) =>
      dep.replace(/^Jbmanllr\/systheme\//, ""),
    )
    expect(deps).toContain("command-panel")
    expect(deps).toContain("dialog")
    expect(deps).toContain("drawer-surface")
    expect(deps).toContain("use-adaptive-overlay")
    expect(deps).toContain("overlay-surface-contract")
    expect(deps).toContain("responsive-picker-frame")
    expect(deps).toContain("use-input-capability")
    expect(deps).toContain("keyboard-shortcut-store")
    expect(deps).toContain("breadcrumb")
    expect(deps).toContain("button")
    expect(deps).not.toContain("responsive-overlay")
    expect(deps).not.toContain("overlay-controller")
    expect(deps).not.toContain("sheet")
    expect(deps).not.toContain("sheet-surface")
    expect(deps).not.toContain("command")
    expect(deps).not.toContain("selection-commit")
    expect(deps).not.toContain("selection-commit-core")

    const sourcePath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/adaptive-command-dialog.tsx",
    )
    const source = fs.readFileSync(sourcePath, "utf8")
    expect(source).not.toMatch(
      /from\s+["']@\/components\/ui\/responsive-overlay["']/,
    )
    expect(source).not.toMatch(/from\s+["']@\/lib\/overlay-controller["']/)
    expect(source).not.toMatch(
      /from\s+["']@\/components\/ui\/sheet(?:-surface)?["']/,
    )
  })

  it("renders AdaptiveCommandDialog with opt-in sheetSurface cascade across Surfaces and runnable demo via renderToString", () => {
    const html = renderToString(
      <AdaptiveCommandDialog
        shortcut="mod+k"
        sheetSurface={sheetSurface}
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <AdaptiveCommandTrigger>Open Command</AdaptiveCommandTrigger>
        <AdaptiveCommandDialogContent>
          <CommandPanelInput placeholder="Search commands..." />
          <AdaptiveCommandBreadcrumb />
          <CommandPanelList>
            <AdaptiveCommandPage>
              <CommandPanelGroup heading="Root">
                <CommandPanelItem value="profile">Profile</CommandPanelItem>
                <AdaptiveCommandPageTrigger page="theme" pageLabel="Theme">
                  Change Theme
                </AdaptiveCommandPageTrigger>
              </CommandPanelGroup>
            </AdaptiveCommandPage>
            <AdaptiveCommandPage page="theme">
              <CommandPanelGroup heading="Theme">
                <CommandPanelItem value="dark">Dark</CommandPanelItem>
              </CommandPanelGroup>
            </AdaptiveCommandPage>
          </CommandPanelList>
          <CommandPanelEmpty>No results found.</CommandPanelEmpty>
          <CommandPanelFooter>
            <span>Navigate</span>
          </CommandPanelFooter>
        </AdaptiveCommandDialogContent>
      </AdaptiveCommandDialog>,
    )

    // Default SSR breakpoint is `md`, where `{ base: "drawer", sm: "sheet", lg: "dialog" }` cascades to `"sheet"`.
    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('data-surface="sheet"')
    expect(html).toContain('data-edge="right"')
    expect(html).toContain("Open Command")

    const defaultHtml = renderToString(
      <AdaptiveCommandDialog shortcut="mod+k">
        <AdaptiveCommandTrigger>Open Default</AdaptiveCommandTrigger>
        <AdaptiveCommandDialogContent>
          <CommandPanelInput placeholder="Search..." />
          <CommandPanelList>
            <CommandPanelItem value="home">Home</CommandPanelItem>
          </CommandPanelList>
        </AdaptiveCommandDialogContent>
      </AdaptiveCommandDialog>,
    )
    expect(defaultHtml).toContain('data-slot="dialog-trigger"')
    expect(defaultHtml).toContain('data-surface="dialog"')
    expect(defaultHtml).toContain("Open Default")

    const demoHtml = renderToString(<AdaptiveCommandDialogDemo />)
    expect(demoHtml).toContain("Open Command Palette")
    expect(demoHtml).toContain('data-slot="sheet-trigger"')
    expect(demoHtml).toContain('data-surface="sheet"')
    const kbdTag = demoHtml.match(/<kbd[^>]*data-slot="kbd"[^>]*>/)?.[0] ?? ""
    expect(kbdTag).toContain('dir="ltr"')
    expect(kbdTag).toContain("[unicode-bidi:isolate]")
  })

  it("enforces compile-time SheetSurfaceOptInProps narrowing and runtime fallback to drawer when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" requires opting into sheetSurface
    const invalidResponsiveProps: AdaptiveCommandDialogProps = {
      responsive: { base: "drawer", sm: "sheet", lg: "dialog" },
    }
    // @ts-expect-error sheetProps requires opting into sheetSurface
    const invalidSheetProps: AdaptiveCommandDialogProps = {
      sheetProps: { disablePointerDismissal: true },
    }
    const validDefaultProps: AdaptiveCommandDialogProps = {
      shortcut: "mod+k",
      responsive: { base: "drawer", md: "dialog" },
    }
    const validOptInProps: AdaptiveCommandDialogProps = {
      shortcut: "mod+k",
      sheetSurface,
      responsive: { base: "drawer", sm: "sheet-left", lg: "dialog" },
      sheetProps: { disablePointerDismissal: true },
    }
    expect(invalidResponsiveProps).toBeDefined()
    expect(invalidSheetProps).toBeDefined()
    expect(validDefaultProps.shortcut).toBe("mod+k")
    expect(validOptInProps.sheetSurface).toBe(sheetSurface)

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="md"
        defaultResponsive={{ base: "drawer", md: "sheet-left" }}
      >
        <AdaptiveCommandDialog shortcut="mod+k">
          <AdaptiveCommandTrigger>Open Fallback</AdaptiveCommandTrigger>
          <AdaptiveCommandDialogContent>
            <CommandPanelInput placeholder="Search..." />
            <CommandPanelList>
              <CommandPanelItem value="home">Home</CommandPanelItem>
            </CommandPanelList>
          </AdaptiveCommandDialogContent>
        </AdaptiveCommandDialog>
      </ResponsiveProvider>,
    )
    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).toContain('data-edge="bottom"')
    expect(fallbackHtml).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders AdaptiveCommandBreadcrumb with host Breadcrumb primitives and stock Button controls and filters active AdaptiveCommandPage", () => {
    const html = renderToString(
      <AdaptiveCommandDialog pages={["theme", "accent"]}>
        <CommandPanel>
          <CommandPanelInput placeholder="Search..." />
          <AdaptiveCommandBreadcrumb
            getPageLabel={(page) =>
              page === "theme" ? "Theme" : page === "accent" ? "Accent" : page
            }
          />
          <CommandPanelList>
            <AdaptiveCommandPage>
              <CommandPanelItem value="root-item">Root Item</CommandPanelItem>
            </AdaptiveCommandPage>
            <AdaptiveCommandPage page="accent">
              <CommandPanelItem value="slate">Slate</CommandPanelItem>
              <AdaptiveCommandPageTrigger page="more" value="more">
                More
              </AdaptiveCommandPageTrigger>
            </AdaptiveCommandPage>
          </CommandPanelList>
        </CommandPanel>
      </AdaptiveCommandDialog>,
    )

    expect(html).toContain("Slate")
    expect(html).not.toContain("Root Item")
    expect(html).toContain('data-slot="adaptive-command-dialog-breadcrumb"')
    expect(html).toContain(
      'data-slot="adaptive-command-dialog-breadcrumb-back"',
    )
    expect(html).toContain(
      'data-slot="adaptive-command-dialog-breadcrumb-segment"',
    )
    expect(html).toContain(
      'data-slot="adaptive-command-dialog-breadcrumb-current"',
    )
    expect(html).toContain('data-slot="breadcrumb-list"')
    expect(html).toContain('data-slot="breadcrumb-item"')
    expect(html).toContain('data-slot="breadcrumb-separator"')
    expect(html).toMatch(
      /<li[^>]*data-slot="breadcrumb-separator"[^>]*role="presentation"[^>]*aria-hidden="true"[^>]*class="[^"]*rtl:\[&amp;&gt;svg\]:rotate-180[^"]*"[^>]*>[\s\S]*?<\/li><li[^>]*data-slot="breadcrumb-item"/,
    )
    expect(html).toMatch(
      /<span[^>]*data-slot="adaptive-command-dialog-breadcrumb-current"[^>]*role="link"[^>]*aria-disabled="true"[^>]*aria-current="page"/,
    )
    expect(html).toContain("group/button")
    expect(html).toContain('data-icon="inline-start"')
    expect(html).toMatch(
      /<svg[^>]*class="[^"]*lucide-chevron-left[^"]*\brtl:rotate-180\b[^"]*"/,
    )
    expect(html).toMatch(
      /<svg[^>]*class="[^"]*lucide-chevron-right[^"]*\bms-auto\b[^"]*\brtl:rotate-180\b[^"]*"/,
    )
    expect(html).not.toContain("ml-auto")
    expect(html).toContain("any-pointer-coarse:min-h-11")
    expect(html).toContain("any-pointer-coarse:min-w-11")
    expect(html).toContain("data-[surface=drawer]:min-h-11")
    expect(html).toContain("data-[surface=drawer]:min-w-11")
    expect(html).toContain("data-[surface=sheet]:min-h-11")
    expect(html).toContain("data-[surface=sheet]:min-w-11")
    expect(html).not.toMatch(/class="[^"]*(?:^|\s)min-h-11(?:\s|")/)
  })

  it("refocuses inputRef on fine pointers (skipping unfocused coarse touch) and resets list scroll on pushPage, popPage, and goToPage", () => {
    let fineSlice: CommandNavigationSlice | null = null
    const onPagesChange = vi.fn()
    const onValueChange = vi.fn()

    function FineProbe() {
      fineSlice = useCommandNavigation({
        defaultValue: "abc",
        defaultPages: ["theme", "accent"],
        onPagesChange,
        onValueChange,
      }).slice
      return null
    }

    renderToString(
      <ResponsiveProvider inputCapability="fine">
        <FineProbe />
      </ResponsiveProvider>,
    )

    expect(fineSlice).not.toBeNull()
    const nav = fineSlice!
    const focus = vi.fn()
    nav.search.inputRef.current = { focus } as unknown as HTMLInputElement
    const fakeList = { scrollTop: 180 } as unknown as HTMLDivElement
    nav.search.listRef.current = fakeList

    nav.popPage()
    expect(onPagesChange).toHaveBeenLastCalledWith(["theme"])
    expect(onValueChange).toHaveBeenCalledWith(
      "",
      expect.objectContaining({ reason: "none" }),
    )
    expect(fakeList.scrollTop).toBe(0)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })

    fakeList.scrollTop = 95
    focus.mockClear()
    nav.goToPage(-1)
    expect(onPagesChange).toHaveBeenLastCalledWith([])
    expect(fakeList.scrollTop).toBe(0)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })

    let coarseSlice: CommandNavigationSlice | null = null
    function CoarseProbe() {
      coarseSlice = useCommandNavigation({
        defaultPages: [],
      }).slice
      return null
    }
    renderToString(
      <ResponsiveProvider inputCapability="coarse">
        <CoarseProbe />
      </ResponsiveProvider>,
    )
    const coarseFocus = vi.fn()
    coarseSlice!.search.inputRef.current = {
      focus: coarseFocus,
      ownerDocument: { activeElement: null },
    } as unknown as HTMLInputElement
    coarseSlice!.pushPage("theme", "Theme")
    expect(coarseFocus).not.toHaveBeenCalled()
  })

  it("keeps controlled pagesRef aligned with pages prop when onPagesChange declines updates (including declined resetPages)", () => {
    let capturedSlice: CommandNavigationSlice | null = null
    const declinedUpdates: (readonly string[])[] = []

    function Probe() {
      capturedSlice = useCommandNavigation({
        pages: ["theme", "accent"],
        onPagesChange: (next) => {
          declinedUpdates.push(next)
        },
      }).slice
      return null
    }

    renderToString(<Probe />)

    expect(capturedSlice).not.toBeNull()
    capturedSlice!.resetPages()
    capturedSlice!.resetPages()
    capturedSlice!.popPage()

    expect(declinedUpdates).toEqual([[], [], ["theme"]])
  })

  it("exposes stable page actions context inside AdaptiveCommandDialog", () => {
    const captured: unknown[] = []
    function Probe() {
      captured.push(useCommandPagesActions())
      return null
    }
    renderToString(
      <AdaptiveCommandDialog onPagesChange={() => {}}>
        <Probe />
      </AdaptiveCommandDialog>,
    )
    expect(captured).toHaveLength(1)
  })

  it("handles Object.prototype key names (__proto__, constructor, toString) safely in AdaptiveCommandBreadcrumb and pageLabels (astra:F19)", () => {
    const html = renderToString(
      <AdaptiveCommandDialog pages={["__proto__", "constructor", "toString"]}>
        <CommandPanel>
          <AdaptiveCommandBreadcrumb />
          <CommandPanelList>
            <AdaptiveCommandPage page="toString">
              <CommandPanelItem value="ok">OK</CommandPanelItem>
            </AdaptiveCommandPage>
          </CommandPanelList>
        </CommandPanel>
      </AdaptiveCommandDialog>,
    )

    expect(html).toContain(">__proto__<")
    expect(html).toContain(">constructor<")
    expect(html).toContain(">toString<")
  })

  it("produces distinct serialized page keys for NUL-containing page IDs vs multi-segment page stacks (astra:F23)", () => {
    const capturePagesKey = (pages: readonly string[]) => {
      let capturedKey = ""
      function Probe() {
        capturedKey = useCommandNavigation({ pages }).pagesKey
        return null
      }
      renderToString(<Probe />)
      return capturedKey
    }

    const nulKey = capturePagesKey(["a\0b"])
    const splitKey = capturePagesKey(["a", "b"])
    expect(nulKey).not.toBe(splitKey)
    expect(nulKey).toBe('["a\\u0000b"]')
    expect(splitKey).toBe('["a","b"]')
  })
})

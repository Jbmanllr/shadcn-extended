import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeCommand,
  SysthemeCommandEmpty,
  SysthemeCommandFooter,
  SysthemeCommandGroup,
  SysthemeCommandInput,
  SysthemeCommandItem,
  SysthemeCommandList,
} from "@/components/ui/systheme-command"
import {
  SysthemeCommandBreadcrumb,
  SysthemeCommandDialog,
  SysthemeCommandDialogContent,
  SysthemeCommandPage,
  SysthemeCommandPageTrigger,
  SysthemeCommandTrigger,
  useCommandNavigation,
  useCommandPagesActions,
  type CommandNavigationSlice,
  type SysthemeCommandDialogProps,
} from "@/components/ui/systheme-command-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { SysthemeCommandDialogDemo } from "../../../registry/shadcn/examples/pickers/systheme-command-dialog-demo"

describe("SysthemeCommandDialog SSR, navigation, sub-pages, and manifest", () => {
  it("declares systheme-command and overlay/shortcut/breadcrumb dependencies without selection-commit or host command", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/systheme-command-dialog.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly name: string
      readonly type: string
      readonly meta: { readonly base: string; readonly tier: number }
      readonly registryDependencies: readonly string[]
      readonly files: readonly { readonly target?: string }[]
    }

    expect(manifest.name).toBe("systheme-command-dialog")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 2 })
    expect(manifest.files.map((file) => file.target)).toEqual([
      "@ui/systheme-command-dialog.tsx",
    ])

    const deps = manifest.registryDependencies.map((dep) =>
      dep.replace(/^Jbmanllr\/systheme\//, ""),
    )
    expect(deps).toContain("systheme-command")
    expect(deps).toContain("systheme-dialog")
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
      "registry/shadcn/ui/pickers/systheme-command-dialog.tsx",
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

  it("renders SysthemeCommandDialog with opt-in sheetSurface cascade across Surfaces and runnable demo via renderToString", () => {
    const html = renderToString(
      <SysthemeCommandDialog
        shortcut="mod+k"
        sheetSurface={sheetSurface}
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <SysthemeCommandTrigger>Open Command</SysthemeCommandTrigger>
        <SysthemeCommandDialogContent>
          <SysthemeCommandInput placeholder="Search commands..." />
          <SysthemeCommandBreadcrumb />
          <SysthemeCommandList>
            <SysthemeCommandPage>
              <SysthemeCommandGroup heading="Root">
                <SysthemeCommandItem value="profile">
                  Profile
                </SysthemeCommandItem>
                <SysthemeCommandPageTrigger page="theme" pageLabel="Theme">
                  Change Theme
                </SysthemeCommandPageTrigger>
              </SysthemeCommandGroup>
            </SysthemeCommandPage>
            <SysthemeCommandPage page="theme">
              <SysthemeCommandGroup heading="Theme">
                <SysthemeCommandItem value="dark">Dark</SysthemeCommandItem>
              </SysthemeCommandGroup>
            </SysthemeCommandPage>
          </SysthemeCommandList>
          <SysthemeCommandEmpty>No results found.</SysthemeCommandEmpty>
          <SysthemeCommandFooter>
            <span>Navigate</span>
          </SysthemeCommandFooter>
        </SysthemeCommandDialogContent>
      </SysthemeCommandDialog>,
    )

    // Default SSR breakpoint is `md`, where `{ base: "drawer", sm: "sheet", lg: "dialog" }` cascades to `"sheet"`.
    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('data-surface="sheet"')
    expect(html).toContain('data-edge="right"')
    expect(html).toContain("Open Command")

    const defaultHtml = renderToString(
      <SysthemeCommandDialog shortcut="mod+k">
        <SysthemeCommandTrigger>Open Default</SysthemeCommandTrigger>
        <SysthemeCommandDialogContent>
          <SysthemeCommandInput placeholder="Search..." />
          <SysthemeCommandList>
            <SysthemeCommandItem value="home">Home</SysthemeCommandItem>
          </SysthemeCommandList>
        </SysthemeCommandDialogContent>
      </SysthemeCommandDialog>,
    )
    expect(defaultHtml).toContain('data-slot="dialog-trigger"')
    expect(defaultHtml).toContain('data-surface="dialog"')
    expect(defaultHtml).toContain("Open Default")

    const demoHtml = renderToString(<SysthemeCommandDialogDemo />)
    expect(demoHtml).toContain("Open Command Palette")
    expect(demoHtml).toContain('data-slot="sheet-trigger"')
    expect(demoHtml).toContain('data-surface="sheet"')
    const kbdTag = demoHtml.match(/<kbd[^>]*data-slot="kbd"[^>]*>/)?.[0] ?? ""
    expect(kbdTag).toContain('dir="ltr"')
    expect(kbdTag).toContain("[unicode-bidi:isolate]")
  })

  it("enforces compile-time SheetSurfaceOptInProps narrowing and runtime fallback to drawer when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" requires opting into sheetSurface
    const invalidResponsiveProps: SysthemeCommandDialogProps = {
      responsive: { base: "drawer", sm: "sheet", lg: "dialog" },
    }
    // @ts-expect-error sheetProps requires opting into sheetSurface
    const invalidSheetProps: SysthemeCommandDialogProps = {
      sheetProps: { disablePointerDismissal: true },
    }
    const validDefaultProps: SysthemeCommandDialogProps = {
      shortcut: "mod+k",
      responsive: { base: "drawer", md: "dialog" },
    }
    const validOptInProps: SysthemeCommandDialogProps = {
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
        <SysthemeCommandDialog shortcut="mod+k">
          <SysthemeCommandTrigger>Open Fallback</SysthemeCommandTrigger>
          <SysthemeCommandDialogContent>
            <SysthemeCommandInput placeholder="Search..." />
            <SysthemeCommandList>
              <SysthemeCommandItem value="home">Home</SysthemeCommandItem>
            </SysthemeCommandList>
          </SysthemeCommandDialogContent>
        </SysthemeCommandDialog>
      </ResponsiveProvider>,
    )
    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).toContain('data-edge="bottom"')
    expect(fallbackHtml).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders SysthemeCommandBreadcrumb with host Breadcrumb primitives and stock Button controls and filters active SysthemeCommandPage", () => {
    const html = renderToString(
      <SysthemeCommandDialog pages={["theme", "accent"]}>
        <SysthemeCommand>
          <SysthemeCommandInput placeholder="Search..." />
          <SysthemeCommandBreadcrumb
            getPageLabel={(page) =>
              page === "theme" ? "Theme" : page === "accent" ? "Accent" : page
            }
          />
          <SysthemeCommandList>
            <SysthemeCommandPage>
              <SysthemeCommandItem value="root-item">
                Root Item
              </SysthemeCommandItem>
            </SysthemeCommandPage>
            <SysthemeCommandPage page="accent">
              <SysthemeCommandItem value="slate">Slate</SysthemeCommandItem>
              <SysthemeCommandPageTrigger page="more" value="more">
                More
              </SysthemeCommandPageTrigger>
            </SysthemeCommandPage>
          </SysthemeCommandList>
        </SysthemeCommand>
      </SysthemeCommandDialog>,
    )

    expect(html).toContain("Slate")
    expect(html).not.toContain("Root Item")
    expect(html).toContain('data-slot="systheme-command-breadcrumb"')
    expect(html).toContain('data-slot="systheme-command-breadcrumb-back"')
    expect(html).toContain('data-slot="systheme-command-breadcrumb-segment"')
    expect(html).toContain('data-slot="systheme-command-breadcrumb-current"')
    expect(html).toContain('data-slot="breadcrumb-list"')
    expect(html).toContain('data-slot="breadcrumb-item"')
    expect(html).toContain('data-slot="breadcrumb-separator"')
    expect(html).toMatch(
      /<li[^>]*data-slot="breadcrumb-separator"[^>]*role="presentation"[^>]*aria-hidden="true"[^>]*class="[^"]*rtl:\[&amp;&gt;svg\]:rotate-180[^"]*"[^>]*>[\s\S]*?<\/li><li[^>]*data-slot="breadcrumb-item"/,
    )
    expect(html).toMatch(
      /<span[^>]*data-slot="systheme-command-breadcrumb-current"[^>]*role="link"[^>]*aria-disabled="true"[^>]*aria-current="page"/,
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

  it("exposes stable page actions context inside SysthemeCommandDialog", () => {
    const captured: unknown[] = []
    function Probe() {
      captured.push(useCommandPagesActions())
      return null
    }
    renderToString(
      <SysthemeCommandDialog onPagesChange={() => {}}>
        <Probe />
      </SysthemeCommandDialog>,
    )
    expect(captured).toHaveLength(1)
  })

  it("handles Object.prototype key names (__proto__, constructor, toString) safely in SysthemeCommandBreadcrumb and pageLabels (astra:F19)", () => {
    const html = renderToString(
      <SysthemeCommandDialog pages={["__proto__", "constructor", "toString"]}>
        <SysthemeCommand>
          <SysthemeCommandBreadcrumb />
          <SysthemeCommandList>
            <SysthemeCommandPage page="toString">
              <SysthemeCommandItem value="ok">OK</SysthemeCommandItem>
            </SysthemeCommandPage>
          </SysthemeCommandList>
        </SysthemeCommand>
      </SysthemeCommandDialog>,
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

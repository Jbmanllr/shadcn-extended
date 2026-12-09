import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ResponsiveCommand,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
} from "@/components/ui/responsive-command"
import {
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandDialog,
  ResponsiveCommandDialogContent,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandTrigger,
  useCommandNavigation,
  useCommandPagesActions,
  type CommandNavigationSlice,
} from "@/components/ui/responsive-command-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { ResponsiveCommandDialogDemo } from "../../../registry/shadcn/examples/pickers/responsive-command-dialog-demo"

describe("ResponsiveCommandDialog SSR, navigation, sub-pages, and manifest", () => {
  it("declares responsive-command and overlay/shortcut/breadcrumb dependencies without selection-commit or host command", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/responsive-command-dialog.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly name: string
      readonly type: string
      readonly meta: { readonly base: string; readonly tier: number }
      readonly registryDependencies: readonly string[]
      readonly files: readonly { readonly target?: string }[]
    }

    expect(manifest.name).toBe("responsive-command-dialog")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 2 })
    expect(manifest.files.map((file) => file.target)).toEqual([
      "@ui/responsive-command-dialog.tsx",
    ])

    const deps = manifest.registryDependencies.map((dep) =>
      dep.replace(/^Jbmanllr\/shadcn-extended\//, ""),
    )
    expect(deps).toContain("responsive-command")
    expect(deps).toContain("responsive-dialog")
    expect(deps).toContain("responsive-overlay")
    expect(deps).toContain("responsive-picker-frame")
    expect(deps).toContain("use-input-capability")
    expect(deps).toContain("keyboard-shortcut-store")
    expect(deps).toContain("breadcrumb")
    expect(deps).toContain("button")
    expect(deps).not.toContain("command")
    expect(deps).not.toContain("selection-commit")
    expect(deps).not.toContain("selection-commit-core")
  })

  it("renders ResponsiveCommandDialog with trigger cascade across Surfaces and runnable demo via renderToString", () => {
    const html = renderToString(
      <ResponsiveCommandDialog
        shortcut="mod+k"
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <ResponsiveCommandTrigger>Open Command</ResponsiveCommandTrigger>
        <ResponsiveCommandDialogContent>
          <ResponsiveCommandInput placeholder="Search commands..." />
          <ResponsiveCommandBreadcrumb />
          <ResponsiveCommandList>
            <ResponsiveCommandPage>
              <ResponsiveCommandGroup heading="Root">
                <ResponsiveCommandItem value="profile">
                  Profile
                </ResponsiveCommandItem>
                <ResponsiveCommandPageTrigger page="theme" pageLabel="Theme">
                  Change Theme
                </ResponsiveCommandPageTrigger>
              </ResponsiveCommandGroup>
            </ResponsiveCommandPage>
            <ResponsiveCommandPage page="theme">
              <ResponsiveCommandGroup heading="Theme">
                <ResponsiveCommandItem value="dark">Dark</ResponsiveCommandItem>
              </ResponsiveCommandGroup>
            </ResponsiveCommandPage>
          </ResponsiveCommandList>
          <ResponsiveCommandEmpty>No results found.</ResponsiveCommandEmpty>
          <ResponsiveCommandFooter>
            <span>Navigate</span>
          </ResponsiveCommandFooter>
        </ResponsiveCommandDialogContent>
      </ResponsiveCommandDialog>,
    )

    // Default SSR breakpoint is `md`, where `{ base: "drawer", sm: "sheet", lg: "dialog" }` cascades to `"sheet"`.
    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('data-surface="sheet"')
    expect(html).toContain('data-edge="right"')
    expect(html).toContain("Open Command")

    const defaultHtml = renderToString(
      <ResponsiveCommandDialog shortcut="mod+k">
        <ResponsiveCommandTrigger>Open Default</ResponsiveCommandTrigger>
        <ResponsiveCommandDialogContent>
          <ResponsiveCommandInput placeholder="Search..." />
          <ResponsiveCommandList>
            <ResponsiveCommandItem value="home">Home</ResponsiveCommandItem>
          </ResponsiveCommandList>
        </ResponsiveCommandDialogContent>
      </ResponsiveCommandDialog>,
    )
    expect(defaultHtml).toContain('data-slot="dialog-trigger"')
    expect(defaultHtml).toContain('data-surface="dialog"')
    expect(defaultHtml).toContain("Open Default")

    const demoHtml = renderToString(<ResponsiveCommandDialogDemo />)
    expect(demoHtml).toContain("Open Command Palette")
    const kbdTag = demoHtml.match(/<kbd[^>]*data-slot="kbd"[^>]*>/)?.[0] ?? ""
    expect(kbdTag).toContain('dir="ltr"')
    expect(kbdTag).toContain("[unicode-bidi:isolate]")
  })

  it("renders ResponsiveCommandBreadcrumb with host Breadcrumb primitives and stock Button controls and filters active ResponsiveCommandPage", () => {
    const html = renderToString(
      <ResponsiveCommandDialog pages={["theme", "accent"]}>
        <ResponsiveCommand>
          <ResponsiveCommandInput placeholder="Search..." />
          <ResponsiveCommandBreadcrumb
            getPageLabel={(page) =>
              page === "theme" ? "Theme" : page === "accent" ? "Accent" : page
            }
          />
          <ResponsiveCommandList>
            <ResponsiveCommandPage>
              <ResponsiveCommandItem value="root-item">
                Root Item
              </ResponsiveCommandItem>
            </ResponsiveCommandPage>
            <ResponsiveCommandPage page="accent">
              <ResponsiveCommandItem value="slate">Slate</ResponsiveCommandItem>
              <ResponsiveCommandPageTrigger page="more" value="more">
                More
              </ResponsiveCommandPageTrigger>
            </ResponsiveCommandPage>
          </ResponsiveCommandList>
        </ResponsiveCommand>
      </ResponsiveCommandDialog>,
    )

    expect(html).toContain("Slate")
    expect(html).not.toContain("Root Item")
    expect(html).toContain('data-slot="responsive-command-breadcrumb"')
    expect(html).toContain('data-slot="responsive-command-breadcrumb-back"')
    expect(html).toContain('data-slot="responsive-command-breadcrumb-segment"')
    expect(html).toContain('data-slot="responsive-command-breadcrumb-current"')
    expect(html).toContain('data-slot="breadcrumb-list"')
    expect(html).toContain('data-slot="breadcrumb-item"')
    expect(html).toContain('data-slot="breadcrumb-separator"')
    expect(html).toMatch(
      /<li[^>]*data-slot="breadcrumb-separator"[^>]*role="presentation"[^>]*aria-hidden="true"[^>]*class="[^"]*rtl:\[&amp;&gt;svg\]:rotate-180[^"]*"[^>]*>[\s\S]*?<\/li><li[^>]*data-slot="breadcrumb-item"/,
    )
    expect(html).toMatch(
      /<span[^>]*data-slot="responsive-command-breadcrumb-current"[^>]*role="link"[^>]*aria-disabled="true"[^>]*aria-current="page"/,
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

  it("exposes stable page actions context inside ResponsiveCommandDialog", () => {
    const captured: unknown[] = []
    function Probe() {
      captured.push(useCommandPagesActions())
      return null
    }
    renderToString(
      <ResponsiveCommandDialog onPagesChange={() => {}}>
        <Probe />
      </ResponsiveCommandDialog>,
    )
    expect(captured).toHaveLength(1)
  })
})

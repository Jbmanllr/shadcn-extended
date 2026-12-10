import fs from "node:fs"
import path from "node:path"
import { act, type ComponentProps } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  extractImportSpecifiers,
  ROOT_DIR,
} from "../../../scripts/lib/registry-scan.mjs"

import {
  ActionSheetMenuProvider,
  useActionSheetMenu,
} from "@/components/ui/action-sheet-core"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { Button } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  AdaptiveDropdownMenu,
  AdaptiveDropdownMenuCheckboxItem,
  AdaptiveDropdownMenuClose,
  AdaptiveDropdownMenuContent,
  AdaptiveDropdownMenuDescription,
  AdaptiveDropdownMenuFooter,
  AdaptiveDropdownMenuGroup,
  AdaptiveDropdownMenuHeader,
  AdaptiveDropdownMenuItem,
  AdaptiveDropdownMenuLabel,
  AdaptiveDropdownMenuPortal,
  AdaptiveDropdownMenuRadioGroup,
  AdaptiveDropdownMenuRadioItem,
  AdaptiveDropdownMenuSeparator,
  AdaptiveDropdownMenuShortcut,
  AdaptiveDropdownMenuSub,
  AdaptiveDropdownMenuSubContent,
  AdaptiveDropdownMenuSubTrigger,
  AdaptiveDropdownMenuTitle,
  AdaptiveDropdownMenuTrigger,
} from "@/components/ui/adaptive-dropdown-menu"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

describe("AdaptiveDropdownMenu SSR", () => {
  it("renders deterministically on the server as dropdown at default ssrBreakpoint (md) with all 20 parts", () => {
    const html = renderToString(
      <AdaptiveDropdownMenu>
        <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Actions
        </AdaptiveDropdownMenuTrigger>
        <AdaptiveDropdownMenuPortal>
          <AdaptiveDropdownMenuContent align="start" sideOffset={4}>
            <AdaptiveDropdownMenuHeader>
              <AdaptiveDropdownMenuTitle>Actions</AdaptiveDropdownMenuTitle>
              <AdaptiveDropdownMenuDescription>
                Choose an action.
              </AdaptiveDropdownMenuDescription>
            </AdaptiveDropdownMenuHeader>
            <AdaptiveDropdownMenuGroup>
              <AdaptiveDropdownMenuLabel>Account</AdaptiveDropdownMenuLabel>
              <AdaptiveDropdownMenuItem>
                Settings
                <AdaptiveDropdownMenuShortcut>⌘,</AdaptiveDropdownMenuShortcut>
              </AdaptiveDropdownMenuItem>
              <AdaptiveDropdownMenuCheckboxItem defaultChecked>
                Show toolbar
              </AdaptiveDropdownMenuCheckboxItem>
            </AdaptiveDropdownMenuGroup>
            <AdaptiveDropdownMenuSeparator />
            <AdaptiveDropdownMenuRadioGroup defaultValue="comfortable">
              <AdaptiveDropdownMenuRadioItem value="comfortable">
                Comfortable
              </AdaptiveDropdownMenuRadioItem>
            </AdaptiveDropdownMenuRadioGroup>
            <AdaptiveDropdownMenuSub>
              <AdaptiveDropdownMenuSubTrigger>
                Share
              </AdaptiveDropdownMenuSubTrigger>
              <AdaptiveDropdownMenuSubContent>
                <AdaptiveDropdownMenuItem>Copy link</AdaptiveDropdownMenuItem>
              </AdaptiveDropdownMenuSubContent>
            </AdaptiveDropdownMenuSub>
            <AdaptiveDropdownMenuFooter>
              <AdaptiveDropdownMenuClose render={<Button variant="outline" />}>
                Cancel
              </AdaptiveDropdownMenuClose>
            </AdaptiveDropdownMenuFooter>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenuPortal>
      </AdaptiveDropdownMenu>,
    )

    expect(html).toContain('data-slot="dropdown-menu-trigger"')
    expect(html).toContain('data-surface="dropdown"')
    expect(html).toContain("Actions")
  })

  it("renders drawer, opt-in sheet, and dropdown deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: "sheet-left",
      lg: "dropdown",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveDropdownMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open mobile
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Rename</AdaptiveDropdownMenuItem>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <AdaptiveDropdownMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open tablet
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Rename</AdaptiveDropdownMenuItem>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const dropdownHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <AdaptiveDropdownMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open desktop
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Rename</AdaptiveDropdownMenuItem>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(dropdownHtml).toContain('data-slot="dropdown-menu-trigger"')
    expect(dropdownHtml).toContain('data-surface="dropdown"')
  })

  it("enforces compile-time sheetSurface narrowing and runtime fallback to drawer when sheet arrives without sheetSurface", () => {
    function _compileTimeTypeChecks() {
      return (
        <>
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet" in responsive */}
          <AdaptiveDropdownMenu responsive={{ base: "sheet" }} />
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet-left" in responsive */}
          <AdaptiveDropdownMenu responsive={{ base: "sheet-left" }} />
          {/* @ts-expect-error -- omitting sheetSurface rejects sheetProps */}
          <AdaptiveDropdownMenu
            sheetProps={{ disablePointerDismissal: true }}
          />
          {/* Positive opt-in compiles cleanly */}
          <AdaptiveDropdownMenu
            sheetSurface={actionSheetSheetSurface}
            responsive={{ base: "sheet-left", md: "dropdown" }}
            sheetProps={{ disablePointerDismissal: true }}
          />
        </>
      )
    }
    void _compileTimeTypeChecks

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="base"
        defaultResponsive={{ base: "sheet-left" }}
      >
        <AdaptiveDropdownMenu>
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Fallback mobile
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Rename</AdaptiveDropdownMenuItem>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders detached handle triggers deterministically on the server", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly rowName: string }>()
    const html = renderToString(
      <div>
        <AdaptiveDropdownMenuTrigger
          handle={handle}
          id="row-1"
          payload={{ rowName: "Invoice #104" }}
          render={<Button variant="outline" />}
        >
          Row actions
        </AdaptiveDropdownMenuTrigger>
        <AdaptiveDropdownMenu handle={handle}>
          {({ payload }) => (
            <AdaptiveDropdownMenuContent>
              <AdaptiveDropdownMenuItem>
                Open {payload?.rowName ?? "item"}
              </AdaptiveDropdownMenuItem>
            </AdaptiveDropdownMenuContent>
          )}
        </AdaptiveDropdownMenu>
      </div>,
    )

    expect(html).toContain('id="row-1"')
    expect(html).toContain('data-slot="dropdown-menu-trigger"')
    expect(html).toContain("Row actions")
  })

  it("resolves detached trigger surface and edge from its own handle rather than a nested parent menu context", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: string }>()
    handle.setActiveSurface("drawer", "top")
    const clientSnapshotHandle = {
      ...handle,
      getServerSnapshot: () => handle.getSnapshot(),
      getServerSurfaceSnapshot: () => handle.getSurfaceSnapshot(),
    }

    const html = renderToString(
      <ActionSheetMenuProvider
        surface="sheet"
        edge="left"
        open
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveDropdownMenuTrigger
          handle={clientSnapshotHandle}
          id="nested-detached-menu"
        >
          Open detached menu
        </AdaptiveDropdownMenuTrigger>
      </ActionSheetMenuProvider>,
    )

    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="top"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="left"')
  })

  it("propagates disabled and loopFocus on Drawer/Sheet and forwards render props and nativeButton={false} Close", () => {
    function LoopFocusProbe() {
      const { state } = useActionSheetMenu()
      return <output data-loop-focus={String(state.loopFocus)} />
    }

    const disabledDrawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveDropdownMenu disabled loopFocus={false}>
          <LoopFocusProbe />
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Disabled mobile
          </AdaptiveDropdownMenuTrigger>
        </AdaptiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(disabledDrawerHtml).toContain('data-loop-focus="false"')
    expect(disabledDrawerHtml).toContain('disabled=""')

    const adaptedPartsHtml = renderToString(
      <ActionSheetMenuProvider
        surface="sheet"
        edge="right"
        open
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveDropdownMenuGroup render={<section data-testid="g" />}>
          <AdaptiveDropdownMenuLabel render={<h4 data-testid="l" />}>
            Section
          </AdaptiveDropdownMenuLabel>
          <AdaptiveDropdownMenuCheckboxItem render={<div />} defaultChecked>
            Custom Checkbox
          </AdaptiveDropdownMenuCheckboxItem>
        </AdaptiveDropdownMenuGroup>
        <AdaptiveDropdownMenuSeparator
          orientation="vertical"
          render={<hr data-testid="sep" />}
        />
        <AdaptiveDropdownMenuRadioGroup
          defaultValue={100}
          render={<fieldset data-testid="rg" />}
        >
          <AdaptiveDropdownMenuRadioItem render={<div />} value={100}>
            Custom Radio
          </AdaptiveDropdownMenuRadioItem>
        </AdaptiveDropdownMenuRadioGroup>
        <AdaptiveDropdownMenuSub disabled loopFocus={false}>
          <AdaptiveDropdownMenuSubTrigger render={<div />}>
            Disabled Sub
          </AdaptiveDropdownMenuSubTrigger>
          <AdaptiveDropdownMenuSubContent
            alignOffset={({ anchor }) => anchor.height}
            sideOffset={({ positioner }) => positioner.width}
            render={<section data-testid="sub-c" />}
          >
            <AdaptiveDropdownMenuItem>Nested</AdaptiveDropdownMenuItem>
          </AdaptiveDropdownMenuSubContent>
        </AdaptiveDropdownMenuSub>
      </ActionSheetMenuProvider>,
    )

    expect(adaptedPartsHtml).toMatch(/<section[^>]*data-testid="g"/)
    expect(adaptedPartsHtml).toMatch(/<h4[^>]*data-testid="l"/)
    expect(adaptedPartsHtml).toMatch(
      /<hr[^>]*data-testid="sep"[^>]*aria-orientation="vertical"/,
    )
    expect(adaptedPartsHtml).toMatch(/<fieldset[^>]*data-testid="rg"/)
    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemcheckbox"/)
    expect(adaptedPartsHtml).toMatch(
      /<div[^>]*role="menuitemradio"[^>]*aria-checked="true"/,
    )
    expect(adaptedPartsHtml).toMatch(
      /<div(?=[^>]*data-slot="action-sheet-sub-trigger")(?=[^>]*aria-disabled="true")[^>]*>/,
    )
    expect(adaptedPartsHtml).not.toContain(" render=")

    const closeHtml = renderToString(
      <ActionSheetMenuProvider surface="dropdown" open>
        <AdaptiveDropdownMenuClose nativeButton={false} render={<span />}>
          Dismiss
        </AdaptiveDropdownMenuClose>
      </ActionSheetMenuProvider>,
    )

    // Close renders null inside native role="menu" on "dropdown"
    expect(closeHtml).toBe("")
  })

  it("enforces disabled open-state parity on dropdown, drawer, and sheet for controlled open, defaultOpen, and imperative setOpen", () => {
    for (const surface of ["dropdown", "drawer", "sheet"] as const) {
      const responsive = { base: surface } as const

      let controlledOpen: boolean | undefined
      let defaultOpenState: boolean | undefined
      let onOpenChangeCalls = 0

      function OpenProbe({
        capture,
      }: {
        readonly capture: (open: boolean) => void
      }) {
        const menu = useActionSheetMenu()
        capture(menu.state.open)
        return null
      }

      renderToString(
        <AdaptiveDropdownMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
          open
          disabled
        >
          <OpenProbe
            capture={(val) => {
              controlledOpen = val
            }}
          />
        </AdaptiveDropdownMenu>,
      )
      expect(controlledOpen).toBe(false)

      renderToString(
        <AdaptiveDropdownMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
          defaultOpen
          disabled
        >
          <OpenProbe
            capture={(val) => {
              defaultOpenState = val
            }}
          />
        </AdaptiveDropdownMenu>,
      )
      expect(defaultOpenState).toBe(false)

      let capturedSetOpen: ((next: boolean) => boolean | void) | undefined
      function ImperativeProbe() {
        const { actions } = useActionSheetMenu()
        capturedSetOpen = actions.setOpen
        return null
      }

      renderToString(
        <AdaptiveDropdownMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
          disabled
          onOpenChange={() => {
            onOpenChangeCalls += 1
          }}
        >
          <ImperativeProbe />
        </AdaptiveDropdownMenu>,
      )
      const imperativeAccepted = capturedSetOpen?.(true)
      expect(imperativeAccepted).toBe(false)
      expect(onOpenChangeCalls).toBe(0)
    }
  })

  it("passes AdaptiveDropdownMenuPortal children through on adapted Drawer/Sheet surfaces", () => {
    for (const surface of ["drawer", "sheet"] as const) {
      const html = renderToString(
        <ActionSheetMenuProvider
          surface={surface}
          edge={surface === "drawer" ? "bottom" : "right"}
          open
          sheetSurface={
            surface === "sheet" ? actionSheetSheetSurface : undefined
          }
        >
          <AdaptiveDropdownMenuPortal>
            <span data-testid="portal-child">Child</span>
          </AdaptiveDropdownMenuPortal>
        </ActionSheetMenuProvider>,
      )
      expect(html).toBe('<span data-testid="portal-child">Child</span>')
    }
  })

  it("tracks inline multi-trigger payload and restores opener trigger A across dropdown -> sheet Surface swap (#10)", async () => {
    class FakeMenuElement {
      readonly nodeType: number
      readonly tagName: string
      readonly ownerDocument: unknown
      readonly childNodes: FakeMenuElement[] = []
      readonly attributes = new Map<string, string>()
      readonly style: Record<string, string> = {}
      parentNode: FakeMenuElement | null = null
      nodeValue: string | null = null
      isConnected = true
      constructor(tag: string, doc: unknown, nodeType = 1) {
        this.tagName = tag.toUpperCase()
        this.ownerDocument = doc
        this.nodeType = nodeType
      }
      get id() {
        return this.attributes.get("id") ?? ""
      }
      get firstChild() {
        return this.childNodes[0] ?? null
      }
      appendChild(child: FakeMenuElement) {
        child.parentNode = this
        child.isConnected = this.isConnected
        this.childNodes.push(child)
        return child
      }
      insertBefore(child: FakeMenuElement, refNode: FakeMenuElement | null) {
        child.parentNode = this
        child.isConnected = this.isConnected
        const idx = refNode ? this.childNodes.indexOf(refNode) : -1
        if (idx >= 0) {
          this.childNodes.splice(idx, 0, child)
        } else {
          this.childNodes.push(child)
        }
        return child
      }
      removeChild(child: FakeMenuElement) {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) {
          this.childNodes.splice(idx, 1)
        }
        child.parentNode = null
        child.isConnected = false
        return child
      }
      setAttribute(name: string, value: string) {
        this.attributes.set(name, String(value))
      }
      removeAttribute(name: string) {
        this.attributes.delete(name)
      }
      getAttribute(name: string) {
        return this.attributes.get(name) ?? null
      }
      hasAttribute(name: string) {
        return this.attributes.has(name)
      }
      contains(other: unknown): boolean {
        return (
          other === this ||
          this.childNodes.some((child) => child.contains(other))
        )
      }
      addEventListener() {}
      removeEventListener() {}
    }

    const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const fakeDoc = {
      nodeType: 9,
      activeElement: null as unknown,
      defaultView: null as unknown,
      createElement: (tag: string) => new FakeMenuElement(tag, fakeDoc, 1),
      createElementNS: (_ns: string, tag: string) =>
        new FakeMenuElement(tag, fakeDoc, 1),
      createTextNode: (text: string) => {
        const node = new FakeMenuElement("#text", fakeDoc, 3)
        node.nodeValue = text
        return node
      },
      createComment: (text: string) => {
        const node = new FakeMenuElement("#comment", fakeDoc, 8)
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      Node: FakeMenuElement,
      Element: FakeMenuElement,
      HTMLElement: FakeMenuElement,
      HTMLButtonElement: FakeMenuElement,
      HTMLIFrameElement: class {},
      matchMedia: () => ({
        matches: false,
        media: "",
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    fakeDoc.defaultView = fakeWin

    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("Node", FakeMenuElement)
    vi.stubGlobal("Element", FakeMenuElement)
    vi.stubGlobal("HTMLElement", FakeMenuElement)

    let capturedDropdownOnOpenChange:
      | ((
          open: boolean,
          details: {
            readonly reason: string
            readonly event: Event
            readonly trigger?: Element
            readonly isCanceled: boolean
            cancel(): void
            allowPropagation(): void
            readonly isPropagationAllowed: boolean
          },
        ) => void)
      | null = null

    vi.resetModules()
    vi.doMock("@/components/ui/dropdown-menu", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/dropdown-menu")>()
      return {
        ...actual,
        DropdownMenu(props: ComponentProps<typeof actual.DropdownMenu>) {
          capturedDropdownOnOpenChange = (props.onOpenChange ??
            null) as typeof capturedDropdownOnOpenChange
          return actual.DropdownMenu(props)
        },
      }
    })

    const rootEl = new FakeMenuElement("div", fakeDoc, 1)
    const root = createRoot(rootEl as unknown as HTMLElement)
    try {
      const [
        { ResponsiveProvider: ScopedResponsiveProvider },
        { useActionSheetMenu: useScopedActionSheetMenu },
        { actionSheetSheetSurface: scopedSheetSurface },
        {
          AdaptiveDropdownMenu: ScopedMenu,
          AdaptiveDropdownMenuTrigger: ScopedTrigger,
        },
      ] = await Promise.all([
        import("@/components/ui/responsive-provider"),
        import("@/components/ui/action-sheet-core"),
        import("@/components/ui/action-sheet-sheet-surface"),
        import("@/components/ui/adaptive-dropdown-menu"),
      ])

      let triggerA: FakeMenuElement | null = null
      let triggerB: FakeMenuElement | null = null
      let observedPayload: { readonly row: string } | undefined
      let getTriggerElement: (() => HTMLElement | null) | undefined

      function MenuProbe() {
        const menu = useScopedActionSheetMenu()
        getTriggerElement = menu.meta.getTriggerElement
        return null
      }

      function Harness({
        surface,
      }: {
        readonly surface: "dropdown" | "sheet"
      }) {
        return (
          <ScopedResponsiveProvider ssrBreakpoint="base">
            <ScopedMenu<{ readonly row: string }>
              responsive={{ base: surface }}
              sheetSurface={scopedSheetSurface}
            >
              {({ payload }) => {
                observedPayload = payload
                return (
                  <>
                    <MenuProbe />
                    <ScopedTrigger
                      id="menu-row-a"
                      payload={{ row: "Alpha" }}
                      ref={(node) => {
                        triggerA = node as unknown as FakeMenuElement | null
                      }}
                    >
                      Row A
                    </ScopedTrigger>
                    <ScopedTrigger
                      id="menu-row-b"
                      payload={{ row: "Beta" }}
                      ref={(node) => {
                        triggerB = node as unknown as FakeMenuElement | null
                      }}
                    >
                      Row B
                    </ScopedTrigger>
                  </>
                )
              }}
            </ScopedMenu>
          </ScopedResponsiveProvider>
        )
      }

      await act(async () => {
        root.render(<Harness surface="dropdown" />)
      })

      expect(triggerA).not.toBeNull()
      expect(triggerB).not.toBeNull()
      expect(capturedDropdownOnOpenChange).toBeTypeOf("function")
      const triggerAOnDropdown = triggerA!

      await act(async () => {
        let canceled = false
        capturedDropdownOnOpenChange!(true, {
          reason: "trigger-press",
          event: new Event("click"),
          trigger: triggerAOnDropdown as unknown as Element,
          cancel() {
            canceled = true
          },
          allowPropagation() {},
          get isCanceled() {
            return canceled
          },
          isPropagationAllowed: false,
        })
      })

      expect(observedPayload).toEqual({ row: "Alpha" })
      expect(getTriggerElement?.()).toBe(triggerAOnDropdown)

      // Swap dropdown -> sheet while open: old triggers detach, new triggers mount (A then B)
      await act(async () => {
        root.render(<Harness surface="sheet" />)
      })

      expect(triggerA).not.toBeNull()
      expect(triggerA).not.toBe(triggerAOnDropdown)
      expect(observedPayload).toEqual({ row: "Alpha" })
      expect(getTriggerElement?.()).toBe(triggerA)
      expect(getTriggerElement?.()).not.toBe(triggerB)
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.doUnmock("@/components/ui/dropdown-menu")
      vi.resetModules()
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    }
  })

  it("enforces zero cross-imports between action-sheet-drawer-surface and action-sheet-sheet-surface and <= 15 members in action-sheet/", () => {
    const actionSheetDir = path.join(
      ROOT_DIR,
      "registry/shadcn/ui/foundation/action-sheet",
    )
    const dirEntries = fs.readdirSync(actionSheetDir)
    expect(dirEntries.length).toBeLessThanOrEqual(15)

    const readSpecifiers = (relPath: string): readonly string[] => {
      const fullPath = path.join(ROOT_DIR, relPath)
      return extractImportSpecifiers(fs.readFileSync(fullPath, "utf8"), relPath)
    }

    const drawerSpecs = readSpecifiers(
      "registry/shadcn/ui/foundation/action-sheet/action-sheet-drawer-surface.tsx",
    )
    expect(drawerSpecs).not.toContain(
      "@/components/ui/action-sheet-sheet-surface",
    )
    expect(drawerSpecs).not.toContain("@/components/ui/sheet-surface")
    expect(drawerSpecs).not.toContain("@/components/ui/sheet")
    expect(drawerSpecs).not.toContain("@/components/ui/responsive-drilldown")
    expect(drawerSpecs).not.toContain("@/components/ui/responsive-overlay")

    const sheetSpecs = readSpecifiers(
      "registry/shadcn/ui/foundation/action-sheet/action-sheet-sheet-surface.tsx",
    )
    expect(sheetSpecs).not.toContain(
      "@/components/ui/action-sheet-drawer-surface",
    )
    expect(sheetSpecs).not.toContain("@/components/ui/drawer-surface")
    expect(sheetSpecs).not.toContain("@/components/ui/drawer")

    for (const defaultMenuFile of [
      "registry/shadcn/ui/foundation/action-sheet/action-sheet-core.tsx",
      "registry/shadcn/ui/foundation/action-sheet/action-sheet-items.tsx",
      "registry/shadcn/ui/menus/adaptive-dropdown-menu.tsx",
      "registry/shadcn/ui/menus/adaptive-context-menu-core.tsx",
      "registry/shadcn/ui/menus/adaptive-context-menu.tsx",
    ]) {
      const specs = readSpecifiers(defaultMenuFile)
      expect(specs, `${defaultMenuFile} must not import sheet`).not.toContain(
        "@/components/ui/sheet",
      )
      expect(
        specs,
        `${defaultMenuFile} must not import sheet-surface`,
      ).not.toContain("@/components/ui/sheet-surface")
      expect(
        specs,
        `${defaultMenuFile} must not import action-sheet-sheet-surface`,
      ).not.toContain("@/components/ui/action-sheet-sheet-surface")
      expect(
        specs,
        `${defaultMenuFile} must not import responsive-drilldown`,
      ).not.toContain("@/components/ui/responsive-drilldown")
      expect(
        specs,
        `${defaultMenuFile} must not import responsive-overlay`,
      ).not.toContain("@/components/ui/responsive-overlay")
    }
  })
})

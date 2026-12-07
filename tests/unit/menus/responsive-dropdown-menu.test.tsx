import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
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
import {
  ResponsiveOverlayProvider,
  useResponsiveOverlay,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("ResponsiveDropdownMenu SSR", () => {
  it("renders deterministically on the server as dropdown at default ssrBreakpoint (md) with all 20 parts", () => {
    const html = renderToString(
      <ResponsiveDropdownMenu>
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Actions
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuPortal>
          <ResponsiveDropdownMenuContent align="start" sideOffset={4}>
            <ResponsiveDropdownMenuHeader>
              <ResponsiveDropdownMenuTitle>Actions</ResponsiveDropdownMenuTitle>
              <ResponsiveDropdownMenuDescription>
                Choose an action.
              </ResponsiveDropdownMenuDescription>
            </ResponsiveDropdownMenuHeader>
            <ResponsiveDropdownMenuGroup>
              <ResponsiveDropdownMenuLabel>Account</ResponsiveDropdownMenuLabel>
              <ResponsiveDropdownMenuItem>
                Settings
                <ResponsiveDropdownMenuShortcut>
                  ⌘,
                </ResponsiveDropdownMenuShortcut>
              </ResponsiveDropdownMenuItem>
              <ResponsiveDropdownMenuCheckboxItem defaultChecked>
                Show toolbar
              </ResponsiveDropdownMenuCheckboxItem>
            </ResponsiveDropdownMenuGroup>
            <ResponsiveDropdownMenuSeparator />
            <ResponsiveDropdownMenuRadioGroup defaultValue="comfortable">
              <ResponsiveDropdownMenuRadioItem value="comfortable">
                Comfortable
              </ResponsiveDropdownMenuRadioItem>
            </ResponsiveDropdownMenuRadioGroup>
            <ResponsiveDropdownMenuSub>
              <ResponsiveDropdownMenuSubTrigger>
                Share
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem>
                  Copy link
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
            <ResponsiveDropdownMenuFooter>
              <ResponsiveDropdownMenuClose
                render={<Button variant="outline" />}
              >
                Cancel
              </ResponsiveDropdownMenuClose>
            </ResponsiveDropdownMenuFooter>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenuPortal>
      </ResponsiveDropdownMenu>,
    )

    expect(html).toContain('data-slot="dropdown-menu-trigger"')
    expect(html).toContain('data-surface="dropdown"')
    expect(html).toContain("Actions")
  })

  it("renders drawer, sheet, and dropdown deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      lg: "dropdown",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveDropdownMenu responsive={responsive}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open mobile
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsiveDropdownMenu responsive={responsive}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open tablet
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const dropdownHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveDropdownMenu responsive={responsive}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open desktop
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(dropdownHtml).toContain('data-slot="dropdown-menu-trigger"')
    expect(dropdownHtml).toContain('data-surface="dropdown"')
  })

  it("renders detached handle triggers deterministically on the server", () => {
    const handle = createResponsiveOverlayHandle<{ readonly rowName: string }>()
    const html = renderToString(
      <div>
        <ResponsiveDropdownMenuTrigger
          handle={handle}
          id="row-1"
          payload={{ rowName: "Invoice #104" }}
          render={<Button variant="outline" />}
        >
          Row actions
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenu handle={handle}>
          {({ payload }) => (
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>
                Open {payload?.rowName ?? "item"}
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          )}
        </ResponsiveDropdownMenu>
      </div>,
    )

    expect(html).toContain('id="row-1"')
    expect(html).toContain('data-slot="dropdown-menu-trigger"')
    expect(html).toContain("Row actions")
  })

  it("resolves detached trigger surface and edge from its own handle rather than a nested parent overlay context", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()
    handle.setActiveSurface("drawer", "top")
    const clientSnapshotHandle = {
      ...handle,
      getServerSnapshot: () => handle.getSnapshot(),
      getServerSurfaceSnapshot: () => handle.getSurfaceSnapshot(),
    }

    const parentSheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "left" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const html = renderToString(
      <ResponsiveOverlayProvider value={parentSheetContext}>
        <ResponsiveDropdownMenuTrigger
          handle={clientSnapshotHandle}
          id="nested-detached-menu"
        >
          Open detached menu
        </ResponsiveDropdownMenuTrigger>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="top"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="left"')
  })

  it("propagates disabled and loopFocus on Drawer/Sheet and forwards render props and nativeButton={false} Close", () => {
    function LoopFocusProbe() {
      const { state } = useResponsiveMenu()
      return <output data-loop-focus={String(state.loopFocus)} />
    }

    const disabledDrawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveDropdownMenu disabled loopFocus={false}>
          <LoopFocusProbe />
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Disabled mobile
          </ResponsiveDropdownMenuTrigger>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(disabledDrawerHtml).toContain('data-loop-focus="false"')
    expect(disabledDrawerHtml).toContain('disabled=""')

    const sheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "right" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const adaptedPartsHtml = renderToString(
      <ResponsiveOverlayProvider value={sheetContext}>
        <ResponsiveDropdownMenuGroup render={<section data-testid="g" />}>
          <ResponsiveDropdownMenuLabel render={<h4 data-testid="l" />}>
            Section
          </ResponsiveDropdownMenuLabel>
          <ResponsiveDropdownMenuCheckboxItem render={<div />} defaultChecked>
            Custom Checkbox
          </ResponsiveDropdownMenuCheckboxItem>
        </ResponsiveDropdownMenuGroup>
        <ResponsiveDropdownMenuSeparator
          orientation="vertical"
          render={<hr data-testid="sep" />}
        />
        <ResponsiveDropdownMenuRadioGroup
          defaultValue={100}
          render={<fieldset data-testid="rg" />}
        >
          <ResponsiveDropdownMenuRadioItem render={<div />} value={100}>
            Custom Radio
          </ResponsiveDropdownMenuRadioItem>
        </ResponsiveDropdownMenuRadioGroup>
        <ResponsiveDropdownMenuSub disabled loopFocus={false}>
          <ResponsiveDropdownMenuSubTrigger render={<div />}>
            Disabled Sub
          </ResponsiveDropdownMenuSubTrigger>
          <ResponsiveDropdownMenuSubContent
            alignOffset={({ anchor }) => anchor.height}
            sideOffset={({ positioner }) => positioner.width}
            render={<section data-testid="sub-c" />}
          >
            <ResponsiveDropdownMenuItem>Nested</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuSubContent>
        </ResponsiveDropdownMenuSub>
      </ResponsiveOverlayProvider>,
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
      /<div[^>]*data-slot="action-sheet-sub-trigger"[^>]*aria-disabled="true"/,
    )
    expect(adaptedPartsHtml).not.toContain(" render=")

    const dropdownContext: ResponsiveOverlayContextValue<"dropdown"> = {
      ...sheetContext,
      state: {
        ...sheetContext.state,
        resolved: { surface: "dropdown" },
        surface: "dropdown",
      },
    }

    const closeHtml = renderToString(
      <ResponsiveOverlayProvider value={dropdownContext}>
        <ResponsiveDropdownMenuClose nativeButton={false} render={<span />}>
          Dismiss
        </ResponsiveDropdownMenuClose>
      </ResponsiveOverlayProvider>,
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
        const menu = useResponsiveMenu()
        capture(menu.state.open)
        return null
      }

      renderToString(
        <ResponsiveDropdownMenu responsive={responsive} open disabled>
          <OpenProbe
            capture={(val) => {
              controlledOpen = val
            }}
          />
        </ResponsiveDropdownMenu>,
      )
      expect(controlledOpen).toBe(false)

      renderToString(
        <ResponsiveDropdownMenu responsive={responsive} defaultOpen disabled>
          <OpenProbe
            capture={(val) => {
              defaultOpenState = val
            }}
          />
        </ResponsiveDropdownMenu>,
      )
      expect(defaultOpenState).toBe(false)

      let capturedSetOpen: ((next: boolean) => boolean | void) | undefined
      function ImperativeProbe() {
        const { actions } = useResponsiveOverlay()
        capturedSetOpen = actions.setOpen
        return null
      }

      renderToString(
        <ResponsiveDropdownMenu
          responsive={responsive}
          disabled
          onOpenChange={() => {
            onOpenChangeCalls += 1
          }}
        >
          <ImperativeProbe />
        </ResponsiveDropdownMenu>,
      )
      const imperativeAccepted = capturedSetOpen?.(true)
      expect(imperativeAccepted).toBe(false)
      expect(onOpenChangeCalls).toBe(0)
    }
  })

  it("passes ResponsiveDropdownMenuPortal children through on adapted Drawer/Sheet surfaces", () => {
    for (const surface of ["drawer", "sheet"] as const) {
      const ctx: ResponsiveOverlayContextValue<typeof surface> = {
        state: {
          resolved:
            surface === "drawer"
              ? { surface: "drawer", edge: "bottom", swipeDirection: "down" }
              : { surface: "sheet", edge: "right" },
          surface,
          open: true,
          modal: true,
          payload: undefined,
          activeTriggerId: null,
          openedWithoutTrigger: false,
        },
        actions: {
          setOpen: () => {},
          close: () => true,
          onOpenChange: () => {},
          setTriggerElement: () => {},
        },
        meta: {
          triggerRef: { current: null },
          handle: undefined,
          resolveFinalFocus: () => true,
        },
      }
      const html = renderToString(
        <ResponsiveOverlayProvider value={ctx}>
          <ResponsiveDropdownMenuPortal>
            <span data-testid="portal-child">Child</span>
          </ResponsiveDropdownMenuPortal>
        </ResponsiveOverlayProvider>,
      )
      expect(html).toBe('<span data-testid="portal-child">Child</span>')
    }
  })
})

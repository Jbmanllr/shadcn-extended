import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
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
import {
  ResponsiveOverlayProvider,
  useResponsiveOverlay,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("SysthemeDropdownMenu SSR", () => {
  it("renders deterministically on the server as dropdown at default ssrBreakpoint (md) with all 20 parts", () => {
    const html = renderToString(
      <SysthemeDropdownMenu>
        <SysthemeDropdownMenuTrigger render={<Button variant="outline" />}>
          Actions
        </SysthemeDropdownMenuTrigger>
        <SysthemeDropdownMenuPortal>
          <SysthemeDropdownMenuContent align="start" sideOffset={4}>
            <SysthemeDropdownMenuHeader>
              <SysthemeDropdownMenuTitle>Actions</SysthemeDropdownMenuTitle>
              <SysthemeDropdownMenuDescription>
                Choose an action.
              </SysthemeDropdownMenuDescription>
            </SysthemeDropdownMenuHeader>
            <SysthemeDropdownMenuGroup>
              <SysthemeDropdownMenuLabel>Account</SysthemeDropdownMenuLabel>
              <SysthemeDropdownMenuItem>
                Settings
                <SysthemeDropdownMenuShortcut>⌘,</SysthemeDropdownMenuShortcut>
              </SysthemeDropdownMenuItem>
              <SysthemeDropdownMenuCheckboxItem defaultChecked>
                Show toolbar
              </SysthemeDropdownMenuCheckboxItem>
            </SysthemeDropdownMenuGroup>
            <SysthemeDropdownMenuSeparator />
            <SysthemeDropdownMenuRadioGroup defaultValue="comfortable">
              <SysthemeDropdownMenuRadioItem value="comfortable">
                Comfortable
              </SysthemeDropdownMenuRadioItem>
            </SysthemeDropdownMenuRadioGroup>
            <SysthemeDropdownMenuSub>
              <SysthemeDropdownMenuSubTrigger>
                Share
              </SysthemeDropdownMenuSubTrigger>
              <SysthemeDropdownMenuSubContent>
                <SysthemeDropdownMenuItem>Copy link</SysthemeDropdownMenuItem>
              </SysthemeDropdownMenuSubContent>
            </SysthemeDropdownMenuSub>
            <SysthemeDropdownMenuFooter>
              <SysthemeDropdownMenuClose render={<Button variant="outline" />}>
                Cancel
              </SysthemeDropdownMenuClose>
            </SysthemeDropdownMenuFooter>
          </SysthemeDropdownMenuContent>
        </SysthemeDropdownMenuPortal>
      </SysthemeDropdownMenu>,
    )

    expect(html).toContain('data-slot="dropdown-menu-trigger"')
    expect(html).toContain('data-surface="dropdown"')
    expect(html).toContain("Actions")
  })

  it("renders drawer, sheet, and dropdown deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: "sheet-left",
      lg: "dropdown",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeDropdownMenu responsive={responsive}>
          <SysthemeDropdownMenuTrigger render={<Button variant="outline" />}>
            Open mobile
          </SysthemeDropdownMenuTrigger>
          <SysthemeDropdownMenuContent>
            <SysthemeDropdownMenuItem>Rename</SysthemeDropdownMenuItem>
          </SysthemeDropdownMenuContent>
        </SysthemeDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <SysthemeDropdownMenu responsive={responsive}>
          <SysthemeDropdownMenuTrigger render={<Button variant="outline" />}>
            Open tablet
          </SysthemeDropdownMenuTrigger>
          <SysthemeDropdownMenuContent>
            <SysthemeDropdownMenuItem>Rename</SysthemeDropdownMenuItem>
          </SysthemeDropdownMenuContent>
        </SysthemeDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const dropdownHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <SysthemeDropdownMenu responsive={responsive}>
          <SysthemeDropdownMenuTrigger render={<Button variant="outline" />}>
            Open desktop
          </SysthemeDropdownMenuTrigger>
          <SysthemeDropdownMenuContent>
            <SysthemeDropdownMenuItem>Rename</SysthemeDropdownMenuItem>
          </SysthemeDropdownMenuContent>
        </SysthemeDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(dropdownHtml).toContain('data-slot="dropdown-menu-trigger"')
    expect(dropdownHtml).toContain('data-surface="dropdown"')
  })

  it("renders detached handle triggers deterministically on the server", () => {
    const handle = createResponsiveOverlayHandle<{ readonly rowName: string }>()
    const html = renderToString(
      <div>
        <SysthemeDropdownMenuTrigger
          handle={handle}
          id="row-1"
          payload={{ rowName: "Invoice #104" }}
          render={<Button variant="outline" />}
        >
          Row actions
        </SysthemeDropdownMenuTrigger>
        <SysthemeDropdownMenu handle={handle}>
          {({ payload }) => (
            <SysthemeDropdownMenuContent>
              <SysthemeDropdownMenuItem>
                Open {payload?.rowName ?? "item"}
              </SysthemeDropdownMenuItem>
            </SysthemeDropdownMenuContent>
          )}
        </SysthemeDropdownMenu>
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
        <SysthemeDropdownMenuTrigger
          handle={clientSnapshotHandle}
          id="nested-detached-menu"
        >
          Open detached menu
        </SysthemeDropdownMenuTrigger>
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
        <SysthemeDropdownMenu disabled loopFocus={false}>
          <LoopFocusProbe />
          <SysthemeDropdownMenuTrigger render={<Button variant="outline" />}>
            Disabled mobile
          </SysthemeDropdownMenuTrigger>
        </SysthemeDropdownMenu>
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
        <SysthemeDropdownMenuGroup render={<section data-testid="g" />}>
          <SysthemeDropdownMenuLabel render={<h4 data-testid="l" />}>
            Section
          </SysthemeDropdownMenuLabel>
          <SysthemeDropdownMenuCheckboxItem render={<div />} defaultChecked>
            Custom Checkbox
          </SysthemeDropdownMenuCheckboxItem>
        </SysthemeDropdownMenuGroup>
        <SysthemeDropdownMenuSeparator
          orientation="vertical"
          render={<hr data-testid="sep" />}
        />
        <SysthemeDropdownMenuRadioGroup
          defaultValue={100}
          render={<fieldset data-testid="rg" />}
        >
          <SysthemeDropdownMenuRadioItem render={<div />} value={100}>
            Custom Radio
          </SysthemeDropdownMenuRadioItem>
        </SysthemeDropdownMenuRadioGroup>
        <SysthemeDropdownMenuSub disabled loopFocus={false}>
          <SysthemeDropdownMenuSubTrigger render={<div />}>
            Disabled Sub
          </SysthemeDropdownMenuSubTrigger>
          <SysthemeDropdownMenuSubContent
            alignOffset={({ anchor }) => anchor.height}
            sideOffset={({ positioner }) => positioner.width}
            render={<section data-testid="sub-c" />}
          >
            <SysthemeDropdownMenuItem>Nested</SysthemeDropdownMenuItem>
          </SysthemeDropdownMenuSubContent>
        </SysthemeDropdownMenuSub>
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
        <SysthemeDropdownMenuClose nativeButton={false} render={<span />}>
          Dismiss
        </SysthemeDropdownMenuClose>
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
        <SysthemeDropdownMenu responsive={responsive} open disabled>
          <OpenProbe
            capture={(val) => {
              controlledOpen = val
            }}
          />
        </SysthemeDropdownMenu>,
      )
      expect(controlledOpen).toBe(false)

      renderToString(
        <SysthemeDropdownMenu responsive={responsive} defaultOpen disabled>
          <OpenProbe
            capture={(val) => {
              defaultOpenState = val
            }}
          />
        </SysthemeDropdownMenu>,
      )
      expect(defaultOpenState).toBe(false)

      let capturedSetOpen: ((next: boolean) => boolean | void) | undefined
      function ImperativeProbe() {
        const { actions } = useResponsiveOverlay()
        capturedSetOpen = actions.setOpen
        return null
      }

      renderToString(
        <SysthemeDropdownMenu
          responsive={responsive}
          disabled
          onOpenChange={() => {
            onOpenChangeCalls += 1
          }}
        >
          <ImperativeProbe />
        </SysthemeDropdownMenu>,
      )
      const imperativeAccepted = capturedSetOpen?.(true)
      expect(imperativeAccepted).toBe(false)
      expect(onOpenChangeCalls).toBe(0)
    }
  })

  it("passes SysthemeDropdownMenuPortal children through on adapted Drawer/Sheet surfaces", () => {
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
          <SysthemeDropdownMenuPortal>
            <span data-testid="portal-child">Child</span>
          </SysthemeDropdownMenuPortal>
        </ResponsiveOverlayProvider>,
      )
      expect(html).toBe('<span data-testid="portal-child">Child</span>')
    }
  })
})

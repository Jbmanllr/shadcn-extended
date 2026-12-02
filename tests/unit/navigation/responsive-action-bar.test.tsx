import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveActionBarDemo } from "../../../registry/base/examples/navigation/responsive-action-bar-demo"

import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarDescription,
  ResponsiveActionBarGroup,
  ResponsiveActionBarInput,
  ResponsiveActionBarLink,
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
  ResponsiveActionBarSelection,
  ResponsiveActionBarSeparator,
  ResponsiveActionBarTitle,
  computeActionBarKeyboardInset,
  type ResponsiveActionBarSheetProps,
} from "@/components/ui/responsive-action-bar"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import type { ResponsiveOverlayPrimitiveActions } from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

describe("ResponsiveActionBar SSR", () => {
  it("renders default bar Surface deterministically on SSR and composes stock Badge & Input", () => {
    const actionsRef = createRef<ResponsiveOverlayPrimitiveActions | null>()

    const html = renderToString(
      <ResponsiveActionBar open actionsRef={actionsRef}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>3 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>
          <ResponsiveActionBarSeparator />
          <ResponsiveActionBarGroup>
            <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            <ResponsiveActionBarLink href="#export">
              Export
            </ResponsiveActionBarLink>
            <ResponsiveActionBarInput
              aria-label="Tag filter"
              defaultValue="urgent"
            />
          </ResponsiveActionBarGroup>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )

    expect(html).toContain('role="toolbar"')
    expect(html).toContain('data-surface="bar"')
    expect(html).toContain('data-slot="responsive-action-bar-live-region"')
    expect(html).toContain('data-slot="responsive-action-bar-count"')
    // Wraps stock Badge (group/badge + data-variant="secondary")
    expect(html).toContain("group/badge")
    expect(html).toContain('data-variant="secondary"')
    expect(html).toContain('role="status"')
    expect(html).toContain("3 selected")
    expect(html).toContain('aria-label="Clear selection"')
    expect(html).toContain("Archive")
    expect(html).toContain('href="#export"')
    // ResponsiveActionBarLink includes disabled opacity styling and symmetrical hit-target expansion
    expect(html).toContain("data-disabled:opacity-50")
    expect(html).toContain("pointer-coarse:after:-inset-2")
    // ResponsiveActionBarInput composes stock Input (text-base md:text-sm prevents iOS Safari zoom)
    expect(html).toContain('data-slot="responsive-action-bar-input"')
    expect(html).toContain("text-base")
    expect(html).toContain("md:text-sm")
    expect(html).toContain('value="urgent"')
  })

  it("renders all core and Overflow parts deterministically on the server across Surfaces and ssrBreakpoint", () => {
    const barWithOverflowHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarTitle>Bulk Actions</ResponsiveActionBarTitle>
          <ResponsiveActionBarDescription>
            Apply changes to selected rows.
          </ResponsiveActionBarDescription>
          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>
          <ResponsiveActionBarSeparator />
          <ResponsiveActionBarGroup>
            <ResponsiveActionBarAction>Duplicate</ResponsiveActionBarAction>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowHeader>
                  <ResponsiveActionBarOverflowTitle>
                    More Actions
                  </ResponsiveActionBarOverflowTitle>
                  <ResponsiveActionBarOverflowDescription>
                    Secondary operations
                  </ResponsiveActionBarOverflowDescription>
                </ResponsiveActionBarOverflowHeader>
                <ResponsiveActionBarOverflowGroup>
                  <ResponsiveActionBarOverflowLabel>
                    Status
                  </ResponsiveActionBarOverflowLabel>
                  <ResponsiveActionBarOverflowItem>
                    Export CSV
                    <ResponsiveActionBarOverflowShortcut>
                      ⌘E
                    </ResponsiveActionBarOverflowShortcut>
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowCheckboxItem defaultChecked>
                    Notify owners
                  </ResponsiveActionBarOverflowCheckboxItem>
                </ResponsiveActionBarOverflowGroup>
                <ResponsiveActionBarOverflowSeparator />
                <ResponsiveActionBarOverflowRadioGroup defaultValue="normal">
                  <ResponsiveActionBarOverflowRadioItem value="normal">
                    Normal priority
                  </ResponsiveActionBarOverflowRadioItem>
                </ResponsiveActionBarOverflowRadioGroup>
                <ResponsiveActionBarOverflowSub>
                  <ResponsiveActionBarOverflowSubTrigger>
                    Move to
                  </ResponsiveActionBarOverflowSubTrigger>
                  <ResponsiveActionBarOverflowSubContent>
                    <ResponsiveActionBarOverflowItem>
                      Archive folder
                    </ResponsiveActionBarOverflowItem>
                  </ResponsiveActionBarOverflowSubContent>
                </ResponsiveActionBarOverflowSub>
                <ResponsiveActionBarOverflowFooter>
                  <ResponsiveActionBarOverflowClose>
                    Done
                  </ResponsiveActionBarOverflowClose>
                </ResponsiveActionBarOverflowFooter>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarGroup>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )

    expect(barWithOverflowHtml).toContain('data-surface="bar"')
    expect(barWithOverflowHtml).toContain('aria-label="More actions"')
    // Title / Description return null on "bar"
    expect(barWithOverflowHtml).not.toContain("Bulk Actions")
    expect(barWithOverflowHtml).not.toContain("Apply changes to selected rows.")
    // OverflowTrigger stamps canonical data-slot and resolves "dropdown" at default ssrBreakpoint="md"
    expect(barWithOverflowHtml).toContain(
      'data-slot="responsive-action-bar-overflow-trigger"',
    )
    expect(barWithOverflowHtml).toContain('data-surface="dropdown"')
    // OverflowClose renders null on native "dropdown" Surface
    expect(barWithOverflowHtml).not.toContain("Done")

    const mobileOverflowHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Export
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </ResponsiveProvider>,
    )
    expect(mobileOverflowHtml).toContain(
      'data-slot="responsive-action-bar-overflow-trigger"',
    )
    expect(mobileOverflowHtml).toContain('data-surface="drawer"')

    // Closed bar renders no toolbar DOM on "bar", while keeping the persistent live region mounted
    const closedBarHtml = renderToString(
      <ResponsiveActionBar open={false}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarAction>Hidden</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(closedBarHtml).not.toContain('role="toolbar"')
    expect(closedBarHtml).not.toContain("Hidden")
    expect(closedBarHtml).toContain(
      'data-slot="responsive-action-bar-live-region"',
    )
    expect(closedBarHtml).toContain('role="status"')
    expect(closedBarHtml).toContain('aria-live="polite"')
    expect(closedBarHtml).toContain('aria-atomic="true"')

    // Demo renders cleanly on SSR
    const demoHtml = renderToString(<ResponsiveActionBarDemo />)
    expect(demoHtml).toContain("Selected")
  })

  it("propagates disabled and loopFocus on Overflow across drawer and sheet, omits redundant aria-label when aria-labelledby is set, and guards pinch-zoom in computeActionBarKeyboardInset", () => {
    function OverflowMenuProbe() {
      const { state } = useResponsiveMenu()
      return (
        <output
          data-probe-surface={state.surface}
          data-probe-loop={String(state.loopFocus)}
        />
      )
    }

    const drawerOverflowHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent aria-labelledby="custom-bar-heading">
            <ResponsiveActionBarOverflow disabled loopFocus={false}>
              <OverflowMenuProbe />
              <ResponsiveActionBarOverflowTrigger />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </ResponsiveProvider>,
    )
    expect(drawerOverflowHtml).toContain('aria-labelledby="custom-bar-heading"')
    expect(drawerOverflowHtml).not.toContain('aria-label="Selection actions"')
    expect(drawerOverflowHtml).toContain(
      'data-probe-surface="drawer" data-probe-loop="false"',
    )
    expect(drawerOverflowHtml).toContain('aria-disabled="true"')

    const sheetOverflowHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarOverflow
            responsive={{ base: { surface: "sheet", edge: "right" } }}
            disabled
            loopFocus={false}
          >
            <OverflowMenuProbe />
            <ResponsiveActionBarOverflowTrigger />
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(sheetOverflowHtml).toContain(
      'data-probe-surface="sheet" data-probe-loop="false"',
    )
    expect(sheetOverflowHtml).toContain('aria-disabled="true"')

    // Pure visualViewport keyboard inset guard: tracks keyboard when scale <= 1.01, bails out on pinch-zoom (scale > 1.01)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 544,
        offsetTop: 0,
        scale: 1,
      }),
    ).toBe(300)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 500,
        offsetTop: 44,
        scale: 1.01,
      }),
    ).toBe(300)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 422,
        offsetTop: 0,
        scale: 2,
      }),
    ).toBe(0)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 544,
        offsetTop: 0,
        scale: 1.02,
      }),
    ).toBe(0)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 900,
        offsetTop: 0,
        scale: 1,
      }),
    ).toBe(0)
    expect(computeActionBarKeyboardInset(844, null)).toBe(0)

    // Sheet options no longer carry duplicate showCloseButton (owned solely by Content)
    const validSheetProps: ResponsiveActionBarSheetProps = {
      disablePointerDismissal: true,
    }
    const invalidSheetProps: ResponsiveActionBarSheetProps = {
      // @ts-expect-error showCloseButton belongs on Content, not sheetProps
      showCloseButton: true,
    }
    expect([validSheetProps, invalidSheetProps]).toBeDefined()
  })

  it("supports announcements={false} to suppress the live region and localized announcements objects on SSR", () => {
    const suppressedHtml = renderToString(
      <ResponsiveActionBar open announcements={false}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(suppressedHtml).not.toContain(
      'data-slot="responsive-action-bar-live-region"',
    )
    expect(suppressedHtml).not.toContain('role="status"')

    const localizedHtml = renderToString(
      <ResponsiveActionBar
        open
        announcements={{
          opened: "Actions disponibles",
          closed: "Sélection effacée",
        }}
      >
        <ResponsiveActionBarContent>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(localizedHtml).toContain(
      'data-slot="responsive-action-bar-live-region"',
    )
    expect(localizedHtml).toContain('role="status"')

    const partialHtml = renderToString(
      <ResponsiveActionBar open announcements={{ opened: "Actions prêtes" }}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(partialHtml).toContain(
      'data-slot="responsive-action-bar-live-region"',
    )
  })

  it("guards Overflow Trigger and Content when rendered outside ResponsiveActionBarOverflow (even inside ResponsiveActionBar)", () => {
    expect(() =>
      renderToString(
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarOverflowTrigger />
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>,
      ),
    ).toThrow(/ResponsiveActionBarOverflow/)

    expect(() =>
      renderToString(
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarOverflowContent>
              <ResponsiveActionBarOverflowItem>
                Export
              </ResponsiveActionBarOverflowItem>
            </ResponsiveActionBarOverflowContent>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>,
      ),
    ).toThrow()
  })

  it("supports Menu.Root props on Overflow and render props on Content, Title, Description, and OverflowContent", () => {
    const overflowActionsRef =
      createRef<ResponsiveOverlayPrimitiveActions | null>()

    const barRenderHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent render={<section data-custom-bar="" />}>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
          <ResponsiveActionBarOverflow
            actionsRef={overflowActionsRef}
            highlightItemOnHover={false}
            orientation="horizontal"
            closeParentOnEsc
            onItemHighlighted={() => {}}
          >
            <ResponsiveActionBarOverflowTrigger />
            <ResponsiveActionBarOverflowContent
              render={<div data-custom-overflow-content="" />}
            >
              <ResponsiveActionBarOverflowItem>
                Duplicate
              </ResponsiveActionBarOverflowItem>
            </ResponsiveActionBarOverflowContent>
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(barRenderHtml).toContain("<section")
    expect(barRenderHtml).toContain('data-custom-bar=""')

    const fnRenderHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent
          render={(props) => <aside {...props} data-fn-bar="" />}
        >
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(fnRenderHtml).toContain("<aside")
    expect(fnRenderHtml).toContain('data-fn-bar=""')

    const adaptedRenderHtml = renderToString(
      <ResponsiveActionBar
        open
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
      >
        <ResponsiveActionBarContent
          render={<section data-custom-drawer-bar="" />}
        >
          <ResponsiveActionBarTitle render={<h3 data-custom-title="" />}>
            Bulk Actions
          </ResponsiveActionBarTitle>
          <ResponsiveActionBarDescription render={<div data-custom-desc="" />}>
            Selection summary
          </ResponsiveActionBarDescription>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(adaptedRenderHtml).toBeDefined()
  })
})

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { AdaptiveActionBarDemo } from "../../../registry/shadcn/examples/navigation/adaptive-action-bar-demo"

import * as AdaptiveActionBarModule from "@/components/ui/adaptive-action-bar"
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarClear,
  AdaptiveActionBarContent,
  AdaptiveActionBarCount,
  AdaptiveActionBarDescription,
  AdaptiveActionBarGroup,
  AdaptiveActionBarInput,
  AdaptiveActionBarLink,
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
  AdaptiveActionBarSelection,
  AdaptiveActionBarSeparator,
  AdaptiveActionBarTitle,
  type AdaptiveActionBarOverflowProps,
  type AdaptiveActionBarSheetProps,
} from "@/components/ui/adaptive-action-bar"
import {
  ActionSheetMenuProvider,
  useActionSheetMenu,
} from "@/components/ui/action-sheet-core"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  ResponsiveProvider,
  type ResponsiveProviderProps,
} from "@/components/ui/responsive-provider"
import type { OverlaySurfacePrimitiveActions } from "@/lib/overlay-surface-contract"

describe("AdaptiveActionBar SSR", () => {
  it("renders default bar Surface deterministically on SSR and composes stock Badge & Input", () => {
    const actionsRef = createRef<OverlaySurfacePrimitiveActions | null>()

    const html = renderToString(
      <AdaptiveActionBar open actionsRef={actionsRef}>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarSelection>
            <AdaptiveActionBarCount>3 selected</AdaptiveActionBarCount>
            <AdaptiveActionBarClear />
          </AdaptiveActionBarSelection>
          <AdaptiveActionBarSeparator />
          <AdaptiveActionBarGroup>
            <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
            <AdaptiveActionBarLink href="#export">Export</AdaptiveActionBarLink>
            <AdaptiveActionBarInput
              aria-label="Tag filter"
              defaultValue="urgent"
            />
          </AdaptiveActionBarGroup>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )

    expect(html).toContain('role="toolbar"')
    expect(html).toContain('data-surface="bar"')
    expect(html).toContain('data-slot="adaptive-action-bar-live-region"')
    expect(html).toContain('data-slot="adaptive-action-bar-count"')
    // Wraps stock Badge (group/badge + data-variant="secondary")
    expect(html).toContain("group/badge")
    expect(html).toContain('data-variant="secondary"')
    // Single polite status region lives solely on the persistent root live region (CODING_STANDARDS.md §3)
    expect(html.match(/role="status"/g)).toHaveLength(1)
    expect(html.match(/aria-live="polite"/g)).toHaveLength(1)
    const countTag =
      /<span [^>]*data-slot="adaptive-action-bar-count"[^>]*>/.exec(
        html,
      )?.[0] ?? ""
    expect(countTag).not.toBe("")
    expect(countTag).not.toContain('role="status"')
    expect(countTag).not.toContain("aria-live=")
    expect(countTag).not.toContain("aria-atomic=")
    expect(html).toContain("3 selected")
    expect(html).toContain('aria-label="Clear selection"')
    expect(html).toContain("Archive")
    expect(html).toContain('href="#export"')
    // AdaptiveActionBarLink includes disabled opacity styling and symmetrical hit-target expansion
    expect(html).toContain("data-disabled:opacity-50")
    expect(html).toContain("after:min-h-11")
    expect(html).toContain("after:min-w-11")
    expect(html).toContain("pointer-coarse:after:content-")
    // AdaptiveActionBarInput composes stock Input (text-base md:text-sm prevents iOS Safari zoom)
    expect(html).toContain('data-slot="adaptive-action-bar-input"')
    expect(html).toContain("text-base")
    expect(html).toContain("md:text-sm")
    expect(html).toContain('value="urgent"')
  })

  it("renders all core and Overflow parts deterministically on the server across Surfaces and ssrBreakpoint", () => {
    const barWithOverflowHtml = renderToString(
      <AdaptiveActionBar open>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarTitle>Bulk Actions</AdaptiveActionBarTitle>
          <AdaptiveActionBarDescription>
            Apply changes to selected rows.
          </AdaptiveActionBarDescription>
          <AdaptiveActionBarSelection>
            <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
            <AdaptiveActionBarClear />
          </AdaptiveActionBarSelection>
          <AdaptiveActionBarSeparator />
          <AdaptiveActionBarGroup>
            <AdaptiveActionBarAction>Duplicate</AdaptiveActionBarAction>
            <AdaptiveActionBarOverflow>
              <AdaptiveActionBarOverflowTrigger />
              <AdaptiveActionBarOverflowContent>
                <AdaptiveActionBarOverflowHeader>
                  <AdaptiveActionBarOverflowTitle>
                    More Actions
                  </AdaptiveActionBarOverflowTitle>
                  <AdaptiveActionBarOverflowDescription>
                    Secondary operations
                  </AdaptiveActionBarOverflowDescription>
                </AdaptiveActionBarOverflowHeader>
                <AdaptiveActionBarOverflowGroup>
                  <AdaptiveActionBarOverflowLabel>
                    Status
                  </AdaptiveActionBarOverflowLabel>
                  <AdaptiveActionBarOverflowItem>
                    Export CSV
                    <AdaptiveActionBarOverflowShortcut>
                      ⌘E
                    </AdaptiveActionBarOverflowShortcut>
                  </AdaptiveActionBarOverflowItem>
                  <AdaptiveActionBarOverflowCheckboxItem defaultChecked>
                    Notify owners
                  </AdaptiveActionBarOverflowCheckboxItem>
                </AdaptiveActionBarOverflowGroup>
                <AdaptiveActionBarOverflowSeparator />
                <AdaptiveActionBarOverflowRadioGroup defaultValue="normal">
                  <AdaptiveActionBarOverflowRadioItem value="normal">
                    Normal priority
                  </AdaptiveActionBarOverflowRadioItem>
                </AdaptiveActionBarOverflowRadioGroup>
                <AdaptiveActionBarOverflowSub>
                  <AdaptiveActionBarOverflowSubTrigger>
                    Move to
                  </AdaptiveActionBarOverflowSubTrigger>
                  <AdaptiveActionBarOverflowSubContent>
                    <AdaptiveActionBarOverflowItem>
                      Archive folder
                    </AdaptiveActionBarOverflowItem>
                  </AdaptiveActionBarOverflowSubContent>
                </AdaptiveActionBarOverflowSub>
                <AdaptiveActionBarOverflowFooter>
                  <AdaptiveActionBarOverflowClose>
                    Done
                  </AdaptiveActionBarOverflowClose>
                </AdaptiveActionBarOverflowFooter>
              </AdaptiveActionBarOverflowContent>
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarGroup>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )

    expect(barWithOverflowHtml).toContain('data-surface="bar"')
    expect(barWithOverflowHtml).toContain('aria-label="More actions"')
    // Title / Description return null on "bar"
    expect(barWithOverflowHtml).not.toContain("Bulk Actions")
    expect(barWithOverflowHtml).not.toContain("Apply changes to selected rows.")
    // OverflowTrigger stamps canonical data-slot and resolves "dropdown" at default ssrBreakpoint="md"
    expect(barWithOverflowHtml).toContain(
      'data-slot="adaptive-action-bar-overflow-trigger"',
    )
    expect(barWithOverflowHtml).toContain('data-surface="dropdown"')

    const dropdownCloseHtml = renderToString(
      <ActionSheetMenuProvider surface="dropdown" open>
        <AdaptiveActionBarOverflowClose>Done</AdaptiveActionBarOverflowClose>
      </ActionSheetMenuProvider>,
    )
    expect(dropdownCloseHtml).toBe("")

    const mobileOverflowHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarOverflow>
              <AdaptiveActionBarOverflowTrigger />
              <AdaptiveActionBarOverflowContent>
                <AdaptiveActionBarOverflowItem>
                  Export
                </AdaptiveActionBarOverflowItem>
              </AdaptiveActionBarOverflowContent>
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </ResponsiveProvider>,
    )
    expect(mobileOverflowHtml).toContain(
      'data-slot="adaptive-action-bar-overflow-trigger"',
    )
    expect(mobileOverflowHtml).toContain('data-surface="drawer"')

    // Closed bar renders no toolbar DOM on "bar", while keeping the persistent live region mounted
    const closedBarHtml = renderToString(
      <AdaptiveActionBar open={false}>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarAction>Hidden</AdaptiveActionBarAction>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(closedBarHtml).not.toContain('role="toolbar"')
    expect(closedBarHtml).not.toContain("Hidden")
    expect(closedBarHtml).toContain(
      'data-slot="adaptive-action-bar-live-region"',
    )
    expect(closedBarHtml).toContain('role="status"')
    expect(closedBarHtml).toContain('aria-live="polite"')
    expect(closedBarHtml).toContain('aria-atomic="true"')

    // Demo renders cleanly on SSR with Link, Input, and aria-hidden decorative icons
    const demoHtml = renderToString(<AdaptiveActionBarDemo />)
    expect(demoHtml).toContain("Selected")
    expect(demoHtml).toContain('data-slot="adaptive-action-bar-link"')
    expect(demoHtml).toContain('data-slot="adaptive-action-bar-input"')
    const demoSvgs = demoHtml.match(/<svg\b[^>]*>/g) ?? []
    expect(demoSvgs.length).toBeGreaterThan(0)
    for (const svgTag of demoSvgs) {
      expect(svgTag).toContain('aria-hidden="true"')
    }
  })

  it("enforces compile-time sheetSurface narrowing and runtime fallback to drawer on AdaptiveActionBar and AdaptiveActionBarOverflow", () => {
    function _compileTimeTypeChecks() {
      return (
        <>
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet" on AdaptiveActionBar */}
          <AdaptiveActionBar open responsive={{ base: "sheet" }} />
          {/* @ts-expect-error -- omitting sheetSurface rejects sheetProps on AdaptiveActionBar */}
          <AdaptiveActionBar
            open
            sheetProps={{ disablePointerDismissal: true }}
          />
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet" on AdaptiveActionBarOverflow */}
          <AdaptiveActionBarOverflow responsive={{ base: "sheet" }} />
          {/* @ts-expect-error -- omitting sheetSurface rejects sheetProps on AdaptiveActionBarOverflow */}
          <AdaptiveActionBarOverflow
            sheetProps={{ disablePointerDismissal: true }}
          />
          {/* Positive opt-ins compile cleanly */}
          <AdaptiveActionBar
            open
            sheetSurface={sheetSurface}
            responsive={{ base: "sheet-bottom", lg: "bar" }}
            sheetProps={{ disablePointerDismissal: true }}
          >
            <AdaptiveActionBarContent>
              <AdaptiveActionBarOverflow
                sheetSurface={actionSheetSheetSurface}
                responsive={{ base: "sheet-right", lg: "dropdown" }}
                sheetProps={{ disablePointerDismissal: true }}
              />
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>
        </>
      )
    }
    void _compileTimeTypeChecks

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="base"
        defaultResponsive={{ base: "sheet-right" }}
      >
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarOverflow>
              <AdaptiveActionBarOverflowTrigger />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </ResponsiveProvider>,
    )
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-surface="sheet"')
  })

  it("propagates disabled and loopFocus on Overflow across drawer and sheet, omits redundant aria-label when aria-labelledby is set, and drops legacy computeActionBarKeyboardInset export", () => {
    function OverflowMenuProbe() {
      const { state } = useActionSheetMenu()
      return (
        <output
          data-probe-surface={state.surface}
          data-probe-loop={String(state.loopFocus)}
        />
      )
    }

    const drawerOverflowHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent aria-labelledby="custom-bar-heading">
            <AdaptiveActionBarOverflow disabled loopFocus={false}>
              <OverflowMenuProbe />
              <AdaptiveActionBarOverflowTrigger />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </ResponsiveProvider>,
    )
    expect(drawerOverflowHtml).toContain('aria-labelledby="custom-bar-heading"')
    expect(drawerOverflowHtml).not.toContain('aria-label="Selection actions"')
    expect(drawerOverflowHtml).toContain(
      'data-probe-surface="drawer" data-probe-loop="false"',
    )
    expect(drawerOverflowHtml).toContain('aria-disabled="true"')

    const sheetOverflowHtml = renderToString(
      <AdaptiveActionBar open>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarOverflow
            responsive={{ base: "sheet-right" }}
            sheetSurface={actionSheetSheetSurface}
            disabled
            loopFocus={false}
          >
            <OverflowMenuProbe />
            <AdaptiveActionBarOverflowTrigger />
          </AdaptiveActionBarOverflow>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(sheetOverflowHtml).toContain(
      'data-probe-surface="sheet" data-probe-loop="false"',
    )
    expect(sheetOverflowHtml).toContain('aria-disabled="true"')

    // Legacy virtual-keyboard helper export removed in place in favor of standalone use-virtual-keyboard
    expect("computeActionBarKeyboardInset" in AdaptiveActionBarModule).toBe(
      false,
    )
    expect(drawerOverflowHtml).toContain("--action-bar-keyboard-inset")

    // Sheet options no longer carry duplicate showCloseButton (owned solely by Content)
    const validSheetProps: AdaptiveActionBarSheetProps = {
      disablePointerDismissal: true,
    }
    const invalidSheetProps: AdaptiveActionBarSheetProps = {
      // @ts-expect-error showCloseButton belongs on Content, not sheetProps
      showCloseButton: true,
    }
    expect([validSheetProps, invalidSheetProps]).toBeDefined()
  })

  it("supports announcements={false} to suppress every live region on SSR even when AdaptiveActionBarCount is rendered", () => {
    const suppressedHtml = renderToString(
      <AdaptiveActionBar open announcements={false}>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarSelection>
            <AdaptiveActionBarCount>3 selected</AdaptiveActionBarCount>
            <AdaptiveActionBarClear />
          </AdaptiveActionBarSelection>
          <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(suppressedHtml).toContain('data-slot="adaptive-action-bar-count"')
    expect(suppressedHtml).not.toContain(
      'data-slot="adaptive-action-bar-live-region"',
    )
    expect(suppressedHtml).not.toContain('role="status"')
    expect(suppressedHtml).not.toContain("aria-live=")
  })

  it("guards Overflow Trigger and Content when rendered outside AdaptiveActionBarOverflow (even inside AdaptiveActionBar)", () => {
    expect(() =>
      renderToString(
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarOverflowTrigger />
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>,
      ),
    ).toThrow(/AdaptiveActionBarOverflow/)

    expect(() =>
      renderToString(
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarOverflowContent>
              <AdaptiveActionBarOverflowItem>
                Export
              </AdaptiveActionBarOverflowItem>
            </AdaptiveActionBarOverflowContent>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>,
      ),
    ).toThrow()
  })

  it("supports element and function render props on bar AdaptiveActionBarContent", () => {
    const barRenderHtml = renderToString(
      <AdaptiveActionBar open>
        <AdaptiveActionBarContent render={<section data-custom-bar="" />}>
          <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(barRenderHtml).toContain("<section")
    expect(barRenderHtml).toContain('data-custom-bar=""')

    const fnRenderHtml = renderToString(
      <AdaptiveActionBar open>
        <AdaptiveActionBarContent
          render={(props) => <aside {...props} data-fn-bar="" />}
        >
          <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(fnRenderHtml).toContain("<aside")
    expect(fnRenderHtml).toContain('data-fn-bar=""')
  })

  it("inherits parent Drawer edge for bare 'drawer' and inherited defaultResponsive, preserves explicit 'drawer-<edge>' overrides, and restricts 'native' -> 'dropdown' translation strictly to defaultResponsive", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      function OverflowEdgeProbe() {
        const { state } = useActionSheetMenu()
        return (
          <output
            data-overflow-surface={state.surface}
            data-overflow-edge={state.edge ?? "none"}
          />
        )
      }

      // 1. Inherited defaultResponsive: base "drawer" inherits parent "top" edge, md "native" translates to "dropdown"
      const inheritedBaseHtml = renderToString(
        <ResponsiveProvider
          ssrBreakpoint="base"
          defaultResponsive={{ base: "drawer", md: "native" }}
        >
          <AdaptiveActionBar
            open
            responsive={{ base: "drawer-top", md: "drawer-top" }}
          >
            <AdaptiveActionBarOverflow>
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(inheritedBaseHtml).toContain(
        'data-overflow-surface="drawer" data-overflow-edge="top"',
      )

      const inheritedMdHtml = renderToString(
        <ResponsiveProvider
          ssrBreakpoint="md"
          defaultResponsive={{ base: "drawer", md: "native" }}
        >
          <AdaptiveActionBar
            open
            responsive={{ base: "drawer-top", md: "drawer-top" }}
          >
            <AdaptiveActionBarOverflow>
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(inheritedMdHtml).toContain(
        'data-overflow-surface="dropdown" data-overflow-edge="none"',
      )

      // 2. Explicit bare "drawer" inherits parent "top" edge
      const bareDrawerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveActionBar open responsive={{ base: "drawer-top" }}>
            <AdaptiveActionBarOverflow
              responsive={{ base: "drawer", lg: "dropdown" }}
            >
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(bareDrawerHtml).toContain(
        'data-overflow-surface="drawer" data-overflow-edge="top"',
      )

      // 3. Explicit "drawer-bottom" overrides parent "top" edge
      const overrideDrawerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveActionBar open responsive={{ base: "drawer-top" }}>
            <AdaptiveActionBarOverflow
              responsive={{ base: "drawer-bottom", lg: "dropdown" }}
            >
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(overrideDrawerHtml).toContain(
        'data-overflow-surface="drawer" data-overflow-edge="bottom"',
      )

      // Zero warnings so far
      expect(warnSpy).not.toHaveBeenCalled()

      // 4. Explicit invalid component responsive={{ base: "native" }} must NOT translate to "dropdown" and must emit a dev warning
      const explicitInvalidNativeHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveActionBar open responsive={{ base: "drawer-top" }}>
            <AdaptiveActionBarOverflow
              sheetSurface={actionSheetSheetSurface}
              responsive={
                {
                  base: "native",
                } as unknown as AdaptiveActionBarOverflowProps["responsive"]
              }
            >
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(explicitInvalidNativeHtml).toContain(
        'data-overflow-surface="drawer"',
      )
      expect(explicitInvalidNativeHtml).not.toContain(
        'data-overflow-surface="dropdown"',
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("[systheme]")
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("native")

      // 5. Inherited invalid defaultResponsive map inside an outer Drawer must emit strictly 1 deduplicated warning under defaultResponsive (never re-warn under responsive)
      warnSpy.mockClear()
      const invalidDefaultMapHtml = renderToString(
        <ResponsiveProvider
          ssrBreakpoint="sm"
          defaultResponsive={
            {
              base: "drawer",
              sm: "bogus-f3",
              md: "native",
            } as unknown as ResponsiveProviderProps["defaultResponsive"]
          }
        >
          <AdaptiveActionBar
            open
            responsive={{
              base: "drawer-top",
              sm: "drawer-top",
              md: "drawer-top",
            }}
          >
            <AdaptiveActionBarOverflow>
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(invalidDefaultMapHtml).toContain(
        'data-overflow-surface="drawer" data-overflow-edge="top"',
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("defaultResponsive")
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("bogus-f3")

      // 6. Inherited invalid defaultResponsive shorthand inside an outer Drawer must also emit strictly 1 deduplicated warning under defaultResponsive
      warnSpy.mockClear()
      const invalidDefaultShorthandHtml = renderToString(
        <ResponsiveProvider
          ssrBreakpoint="base"
          defaultResponsive={
            "bogus-bp" as unknown as ResponsiveProviderProps["defaultResponsive"]
          }
        >
          <AdaptiveActionBar open responsive={{ base: "drawer-top" }}>
            <AdaptiveActionBarOverflow>
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(invalidDefaultShorthandHtml).toContain(
        'data-overflow-surface="drawer" data-overflow-edge="top"',
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("defaultResponsive")
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("bogus-bp")

      // 7. Explicit invalid component responsive entry still warns under `responsive`, and bare "sheet" keeps Sheet's own default edge ("right") without inheriting Drawer edge
      warnSpy.mockClear()
      const explicitInvalidAndSheetHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="sm">
          <AdaptiveActionBar
            open
            responsive={{ base: "drawer-top", sm: "drawer-top" }}
          >
            <AdaptiveActionBarOverflow
              sheetSurface={actionSheetSheetSurface}
              responsive={
                {
                  base: "sheet",
                  sm: "bogus-f3-explicit",
                } as unknown as AdaptiveActionBarOverflowProps["responsive"]
              }
            >
              <OverflowEdgeProbe />
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )
      expect(explicitInvalidAndSheetHtml).toContain(
        'data-overflow-surface="sheet" data-overflow-edge="right"',
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("`responsive`")
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("bogus-f3-explicit")
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("has zero direct class-variance-authority imports or manifest dependencies", () => {
    const repoRoot = resolve(import.meta.dirname, "../../..")
    const barSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/adaptive-action-bar.tsx",
      ),
      "utf8",
    )
    const coreSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/adaptive-action-bar-core.tsx",
      ),
      "utf8",
    )
    const manifest = JSON.parse(
      readFileSync(
        resolve(
          repoRoot,
          "registry/shadcn/ui/navigation/adaptive-action-bar.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly dependencies?: readonly string[] }

    expect(barSource).not.toContain("class-variance-authority")
    expect(coreSource).not.toContain("class-variance-authority")
    expect(manifest.dependencies ?? []).not.toContain(
      "class-variance-authority",
    )
  })

  it("lets consumer cn() utilities override AdaptiveActionBarContent position/anchor offsets without high-specificity data-[position]:data-[anchor] selectors", () => {
    const html = renderToString(
      <AdaptiveActionBar open>
        <AdaptiveActionBarContent className="bottom-8 max-w-md">
          <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )

    const barTag =
      /<div [^>]*data-slot="adaptive-action-bar-content"[^>]*>/.exec(
        html,
      )?.[0] ?? ""
    expect(barTag).toContain('data-position="fixed"')
    expect(barTag).toContain('data-anchor="bottom"')
    expect(barTag).toContain("bottom-8")
    expect(barTag).toContain("max-w-md")
    expect(barTag).not.toContain("data-[position=fixed]:data-[anchor=bottom]:")
    expect(barTag).not.toContain("bottom-[calc(")
    expect(barTag).not.toContain("max-w-[calc(100vw-1.5rem)]")
  })

  it("composes AdaptiveDropdownMenu and isolated Drawer surface with zero responsive-drilldown, responsive-overlay, or sheet manifest deps", () => {
    const repoRoot = resolve(import.meta.dirname, "../../..")
    const manifest = JSON.parse(
      readFileSync(
        resolve(
          repoRoot,
          "registry/shadcn/ui/navigation/adaptive-action-bar.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/adaptive-dropdown-menu",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/drawer-surface",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/react-utils",
    )
    expect(manifest.registryDependencies).not.toContain("sheet")
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-drilldown",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-overlay",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-action-sheet",
    )

    const barSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/adaptive-action-bar.tsx",
      ),
      "utf8",
    )
    expect(barSource).toContain("AdaptiveDropdownMenu")
    expect(barSource).not.toContain("responsive-drilldown")
    expect(barSource).not.toContain("responsive-menu-parts")
    expect(barSource).not.toContain("responsive-action-sheet")

    const coreSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/adaptive-action-bar-core.tsx",
      ),
      "utf8",
    )
    expect(coreSource).toContain("useAdaptiveOverlay")
    expect(coreSource).toContain("DrawerSurfaceContent")
    expect(coreSource).not.toContain("responsive-overlay")
  })

  it("renders adapted Title/Description on opt-in Sheet and preserves standard provider error outside AdaptiveActionBar", () => {
    const sheetLeadingHtml = renderToString(
      <AdaptiveActionBar
        open
        responsive={{ base: "sheet-right" }}
        sheetSurface={sheetSurface}
      >
        <AdaptiveActionBarTitle>Selected items</AdaptiveActionBarTitle>
        <AdaptiveActionBarDescription>
          Choose a bulk action.
        </AdaptiveActionBarDescription>
      </AdaptiveActionBar>,
    )
    expect(sheetLeadingHtml).toContain('data-slot="sheet-title"')
    expect(sheetLeadingHtml).toContain("Selected items")
    expect(sheetLeadingHtml).toContain('data-slot="sheet-description"')
    expect(sheetLeadingHtml).toContain("Choose a bulk action.")

    expect(() =>
      renderToString(<AdaptiveActionBarAction>Orphan</AdaptiveActionBarAction>),
    ).toThrow(
      "AdaptiveActionBar parts must be used within <AdaptiveActionBar>.",
    )
  })

  it("forces Overflow closed when disabled (self or parent bar), vetoes open requests, threads isOpenControlled, and composes AdaptiveDropdownMenu", () => {
    let observedSetOpen: ((open: boolean) => boolean | void) | null = null
    function OverflowStateProbe({
      capture,
    }: {
      readonly capture?: (fn: (open: boolean) => boolean | void) => void
    }) {
      const { state, actions } = useActionSheetMenu()
      capture?.(actions.setOpen)
      return (
        <output
          data-open={String(state.open)}
          data-controlled={String(state.isOpenControlled)}
        />
      )
    }

    // Controlled open + disabled on native dropdown must resolve effectiveOpen = false
    const controlledDisabledHtml = renderToString(
      <AdaptiveActionBar open>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarOverflow open disabled>
            <OverflowStateProbe />
            <AdaptiveActionBarOverflowTrigger />
          </AdaptiveActionBarOverflow>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(controlledDisabledHtml).toContain(
      'data-open="false" data-controlled="true"',
    )
    expect(controlledDisabledHtml).toContain('aria-expanded="false"')

    // Disabled parent bar vetoes imperative open requests
    const onOpenChangeSpy = vi.fn()
    renderToString(
      <AdaptiveActionBar open disabled>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarOverflow defaultOpen onOpenChange={onOpenChangeSpy}>
            <OverflowStateProbe
              capture={(fn) => {
                observedSetOpen = fn
              }}
            />
            <AdaptiveActionBarOverflowTrigger />
          </AdaptiveActionBarOverflow>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(observedSetOpen).not.toBeNull()
    expect(observedSetOpen!(true)).toBe(false)
    expect(onOpenChangeSpy).not.toHaveBeenCalled()

    // Uncontrolled defaultOpen with disabled parent bar starts closed
    const inheritedDisabledHtml = renderToString(
      <AdaptiveActionBar open disabled>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarOverflow defaultOpen>
            <OverflowStateProbe />
            <AdaptiveActionBarOverflowTrigger />
          </AdaptiveActionBarOverflow>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    expect(inheritedDisabledHtml).toContain(
      'data-open="false" data-controlled="false"',
    )
    expect(inheritedDisabledHtml).toContain('aria-expanded="false"')

    // Composes AdaptiveDropdownMenu directly with ActionBarOverflowOpenTracker
    const repoRoot = resolve(import.meta.dirname, "../../..")
    const barSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/adaptive-action-bar.tsx",
      ),
      "utf8",
    )
    expect(barSource).toContain("<AdaptiveDropdownMenu")
    expect(barSource).toContain("setOverflowOpen(overflowId, state.open)")
    expect(barSource).not.toContain("<ResponsiveOverlayProvider")
    expect(barSource).not.toContain("<ResponsiveAdaptedOverlayRoot")
  })

  it("propagates root closeParentOnEsc on AdaptiveActionBarOverflow to ActionSheetMenuProvider across all Surfaces (F8)", () => {
    for (const surface of ["dropdown", "drawer", "sheet"] as const) {
      let observedCloseParentOnEsc: boolean | undefined
      function CloseParentOnEscProbe() {
        observedCloseParentOnEsc = useActionSheetMenu().state.closeParentOnEsc
        return null
      }

      renderToString(
        <ResponsiveProvider ssrBreakpoint="md">
          <AdaptiveActionBar open>
            <AdaptiveActionBarContent>
              {surface === "sheet" ? (
                <AdaptiveActionBarOverflow
                  open
                  responsive={{ base: "sheet" }}
                  sheetSurface={actionSheetSheetSurface}
                  closeParentOnEsc
                >
                  <CloseParentOnEscProbe />
                </AdaptiveActionBarOverflow>
              ) : (
                <AdaptiveActionBarOverflow
                  open
                  responsive={{ base: surface }}
                  closeParentOnEsc
                >
                  <CloseParentOnEscProbe />
                </AdaptiveActionBarOverflow>
              )}
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )

      expect(observedCloseParentOnEsc).toBe(true)
    }
  })

  it("forwards showCloseButton to DrawerSurfaceContent, DrawerSurfaceHeader, and edge-aware toolbar clearance on Drawer Surfaces (Neon F3)", () => {
    const inspectDrawerContent = (
      edge: "bottom" | "left" | "right",
      showCloseButton?: boolean,
    ) => {
      let capturedShellShowClose: boolean | undefined
      let capturedHeaderClearClose: boolean | undefined
      let capturedToolbarClassName: string | undefined

      function InspectActionBarContent() {
        const providerEl = AdaptiveActionBarContent({
          showCloseButton,
          children: <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>,
        }) as React.ReactElement<{
          readonly children: React.ReactElement<{
            readonly showCloseButton?: boolean
            readonly children: readonly [
              React.ReactElement<{ readonly clearCloseButton?: boolean }>,
              React.ReactElement<{ readonly className?: string }>,
            ]
          }>
        }>
        const shellEl = providerEl.props.children
        capturedShellShowClose = shellEl.props.showCloseButton
        const [headerEl, toolbarEl] = shellEl.props.children
        capturedHeaderClearClose = headerEl.props.clearCloseButton
        capturedToolbarClassName = toolbarEl.props.className
        return null
      }

      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveActionBar open responsive={{ base: `drawer-${edge}` }}>
            <InspectActionBarContent />
          </AdaptiveActionBar>
        </ResponsiveProvider>,
      )

      return {
        capturedShellShowClose,
        capturedHeaderClearClose,
        capturedToolbarClassName,
      }
    }

    const bottomShown = inspectDrawerContent("bottom", true)
    expect(bottomShown.capturedShellShowClose).toBe(true)
    expect(bottomShown.capturedHeaderClearClose).toBe(true)
    expect(bottomShown.capturedToolbarClassName).toContain("pe-12")

    const leftShown = inspectDrawerContent("left", true)
    expect(leftShown.capturedShellShowClose).toBe(true)
    expect(leftShown.capturedHeaderClearClose).toBe(true)
    expect(leftShown.capturedToolbarClassName).toContain("pe-14")

    const defaultHidden = inspectDrawerContent("bottom")
    expect(defaultHidden.capturedShellShowClose).toBe(false)
    expect(defaultHidden.capturedHeaderClearClose).toBe(false)
    expect(defaultHidden.capturedToolbarClassName).not.toContain("pe-12")
    expect(defaultHidden.capturedToolbarClassName).not.toContain("pe-14")
  })
})

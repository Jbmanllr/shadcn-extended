import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveActionBarDemo } from "../../../registry/shadcn/examples/navigation/responsive-action-bar-demo"

import * as ResponsiveActionBarModule from "@/components/ui/responsive-action-bar"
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
  type ResponsiveActionBarOverflowProps,
  type ResponsiveActionBarSheetProps,
} from "@/components/ui/responsive-action-bar"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import {
  OverlaySlotsProvider,
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  useResponsiveOverlayActions,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import {
  ResponsiveProvider,
  type ResponsiveProviderProps,
} from "@/components/ui/responsive-provider"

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
    // Single polite status region lives solely on the persistent root live region (CODING_STANDARDS.md §3)
    expect(html.match(/role="status"/g)).toHaveLength(1)
    expect(html.match(/aria-live="polite"/g)).toHaveLength(1)
    const countTag =
      /<span [^>]*data-slot="responsive-action-bar-count"[^>]*>/.exec(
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
    // ResponsiveActionBarLink includes disabled opacity styling and symmetrical hit-target expansion
    expect(html).toContain("data-disabled:opacity-50")
    expect(html).toContain("after:min-h-11")
    expect(html).toContain("after:min-w-11")
    expect(html).toContain("pointer-coarse:after:content-")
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

    const dropdownCloseHtml = renderToString(
      <ResponsiveOverlayProvider
        value={
          {
            state: {
              resolved: { surface: "dropdown" },
              surface: "dropdown",
              open: true,
              modal: false,
              hasTitle: false,
              titleId: undefined,
              triggerCount: 0,
            },
            actions: {
              setOpen: () => {},
              registerTitle: () => () => {},
              registerInlineTrigger: () => () => {},
            },
            meta: {
              nativeSurface: "dropdown",
              handle: undefined,
              inlineTriggerIds: [],
              getFallbackTriggerElement: () => null,
              adapter: undefined,
            },
          } as unknown as ResponsiveOverlayContextValue<"drawer" | "sheet">
        }
      >
        <ResponsiveActionBarOverflowClose>
          Done
        </ResponsiveActionBarOverflowClose>
      </ResponsiveOverlayProvider>,
    )
    expect(dropdownCloseHtml).toBe("")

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

    // Demo renders cleanly on SSR with Link, Input, and aria-hidden decorative icons
    const demoHtml = renderToString(<ResponsiveActionBarDemo />)
    expect(demoHtml).toContain("Selected")
    expect(demoHtml).toContain('data-slot="responsive-action-bar-link"')
    expect(demoHtml).toContain('data-slot="responsive-action-bar-input"')
    const demoSvgs = demoHtml.match(/<svg\b[^>]*>/g) ?? []
    expect(demoSvgs.length).toBeGreaterThan(0)
    for (const svgTag of demoSvgs) {
      expect(svgTag).toContain('aria-hidden="true"')
    }
  })

  it("propagates disabled and loopFocus on Overflow across drawer and sheet, omits redundant aria-label when aria-labelledby is set, and drops legacy computeActionBarKeyboardInset export", () => {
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
            responsive={{ base: "sheet-right" }}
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

    // Legacy virtual-keyboard helper export removed in place in favor of standalone use-virtual-keyboard
    expect("computeActionBarKeyboardInset" in ResponsiveActionBarModule).toBe(
      false,
    )
    expect(drawerOverflowHtml).toContain("--action-bar-keyboard-inset")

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

  it("supports announcements={false} to suppress every live region on SSR even when ResponsiveActionBarCount is rendered", () => {
    const suppressedHtml = renderToString(
      <ResponsiveActionBar open announcements={false}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>3 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(suppressedHtml).toContain('data-slot="responsive-action-bar-count"')
    expect(suppressedHtml).not.toContain(
      'data-slot="responsive-action-bar-live-region"',
    )
    expect(suppressedHtml).not.toContain('role="status"')
    expect(suppressedHtml).not.toContain("aria-live=")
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

  it("supports element and function render props on bar ResponsiveActionBarContent", () => {
    const barRenderHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent render={<section data-custom-bar="" />}>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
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
  })

  it("inherits parent Drawer edge for bare 'drawer' and inherited defaultResponsive, preserves explicit 'drawer-<edge>' overrides, and restricts 'native' -> 'dropdown' translation strictly to defaultResponsive", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      function OverflowEdgeProbe() {
        const { state } = useResponsiveMenu()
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
          <ResponsiveActionBar
            open
            responsive={{ base: "drawer-top", md: "drawer-top" }}
          >
            <ResponsiveActionBarOverflow>
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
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
          <ResponsiveActionBar
            open
            responsive={{ base: "drawer-top", md: "drawer-top" }}
          >
            <ResponsiveActionBarOverflow>
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
        </ResponsiveProvider>,
      )
      expect(inheritedMdHtml).toContain(
        'data-overflow-surface="dropdown" data-overflow-edge="none"',
      )

      // 2. Explicit bare "drawer" inherits parent "top" edge
      const bareDrawerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveActionBar open responsive={{ base: "drawer-top" }}>
            <ResponsiveActionBarOverflow
              responsive={{ base: "drawer", lg: "dropdown" }}
            >
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
        </ResponsiveProvider>,
      )
      expect(bareDrawerHtml).toContain(
        'data-overflow-surface="drawer" data-overflow-edge="top"',
      )

      // 3. Explicit "drawer-bottom" overrides parent "top" edge
      const overrideDrawerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveActionBar open responsive={{ base: "drawer-top" }}>
            <ResponsiveActionBarOverflow
              responsive={{ base: "drawer-bottom", lg: "dropdown" }}
            >
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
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
          <ResponsiveActionBar open responsive={{ base: "drawer-top" }}>
            <ResponsiveActionBarOverflow
              responsive={
                {
                  base: "native",
                } as unknown as ResponsiveActionBarOverflowProps["responsive"]
              }
            >
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
        </ResponsiveProvider>,
      )
      expect(explicitInvalidNativeHtml).toContain(
        'data-overflow-surface="drawer"',
      )
      expect(explicitInvalidNativeHtml).not.toContain(
        'data-overflow-surface="dropdown"',
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("[shadcn-extended]")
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
          <ResponsiveActionBar
            open
            responsive={{
              base: "drawer-top",
              sm: "drawer-top",
              md: "drawer-top",
            }}
          >
            <ResponsiveActionBarOverflow>
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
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
          <ResponsiveActionBar open responsive={{ base: "drawer-top" }}>
            <ResponsiveActionBarOverflow>
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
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
          <ResponsiveActionBar
            open
            responsive={{ base: "drawer-top", sm: "drawer-top" }}
          >
            <ResponsiveActionBarOverflow
              responsive={
                {
                  base: "sheet",
                  sm: "bogus-f3-explicit",
                } as unknown as ResponsiveActionBarOverflowProps["responsive"]
              }
            >
              <OverflowEdgeProbe />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBar>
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
        "registry/shadcn/ui/navigation/responsive-action-bar.tsx",
      ),
      "utf8",
    )
    const coreSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/responsive-action-bar-core.tsx",
      ),
      "utf8",
    )
    const manifest = JSON.parse(
      readFileSync(
        resolve(
          repoRoot,
          "registry/shadcn/ui/navigation/responsive-action-bar.manifest.json",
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

  it("lets consumer cn() utilities override ResponsiveActionBarContent position/anchor offsets without high-specificity data-[position]:data-[anchor] selectors", () => {
    const html = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent className="bottom-8 max-w-md">
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )

    const barTag =
      /<div [^>]*data-slot="responsive-action-bar-content"[^>]*>/.exec(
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

  it("wires useDrilldownController from responsive-drilldown, declares manifest deps, and avoids hardcoded pe-12/pe-8 close clearance in core", () => {
    const repoRoot = resolve(import.meta.dirname, "../../..")
    const manifest = JSON.parse(
      readFileSync(
        resolve(
          repoRoot,
          "registry/shadcn/ui/navigation/responsive-action-bar.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-drilldown",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/react-utils",
    )

    const barSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/responsive-action-bar.tsx",
      ),
      "utf8",
    )
    expect(barSource).not.toContain("useActionSheetDrilldownController")
    expect(barSource).toContain("@/components/ui/responsive-drilldown")

    const coreSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/responsive-action-bar-core.tsx",
      ),
      "utf8",
    )
    expect(coreSource).not.toMatch(/["']pe-(?:12|8)["']/)
    expect(coreSource).not.toContain("ResponsiveActionBarSlotsContext")
  })

  it("renders adapted Title/Description under shared OverlaySlotsProvider and preserves standard provider error outside ResponsiveActionBar", () => {
    const sheetLeadingHtml = renderToString(
      <ResponsiveActionBar open responsive={{ base: "sheet-right" }}>
        <OverlaySlotsProvider showCloseButton={true}>
          <ResponsiveActionBarTitle>Selected items</ResponsiveActionBarTitle>
          <ResponsiveActionBarDescription>
            Choose a bulk action.
          </ResponsiveActionBarDescription>
        </OverlaySlotsProvider>
      </ResponsiveActionBar>,
    )
    expect(sheetLeadingHtml).toContain('data-slot="sheet-title"')
    expect(sheetLeadingHtml).toContain("Selected items")
    expect(sheetLeadingHtml).toContain('data-slot="sheet-description"')
    expect(sheetLeadingHtml).toContain("Choose a bulk action.")

    expect(() =>
      renderToString(
        <ResponsiveActionBarAction>Orphan</ResponsiveActionBarAction>,
      ),
    ).toThrow(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  })

  it("forces Overflow closed when disabled (self or parent bar), vetoes open requests, threads isOpenControlled, and renders native dropdown content via NativeMenuContentSurface", () => {
    const captured: {
      onOpenChange:
        | ReturnType<
            typeof useResponsiveOverlayActions
          >["actions"]["onOpenChange"]
        | null
    } = { onOpenChange: null }
    function OverflowStateProbe({
      capture,
    }: {
      readonly capture?: (
        fn: ReturnType<
          typeof useResponsiveOverlayActions
        >["actions"]["onOpenChange"],
      ) => void
    }) {
      const { state } = useResponsiveMenu()
      const { actions } = useResponsiveOverlayActions()
      capture?.(actions.onOpenChange)
      return (
        <output
          data-open={String(state.open)}
          data-controlled={String(state.isOpenControlled)}
        />
      )
    }

    // Controlled open + disabled on native dropdown must resolve effectiveOpen = false
    const controlledDisabledHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarOverflow open disabled>
            <OverflowStateProbe />
            <ResponsiveActionBarOverflowTrigger />
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(controlledDisabledHtml).toContain(
      'data-open="false" data-controlled="true"',
    )
    expect(controlledDisabledHtml).toContain('aria-expanded="false"')

    // Controller receives disabled=true so imperative open requests are canceled
    const onOpenChangeSpy = vi.fn()
    renderToString(
      <ResponsiveActionBar open disabled>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarOverflow
            defaultOpen
            onOpenChange={onOpenChangeSpy}
          >
            <OverflowStateProbe
              capture={(fn) => {
                captured.onOpenChange = fn
              }}
            />
            <ResponsiveActionBarOverflowTrigger />
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    const openDetails = createOverlayChangeEventDetails({
      reason: "trigger-press",
    })
    expect(captured.onOpenChange).not.toBeNull()
    captured.onOpenChange!(true, openDetails)
    expect(openDetails.isCanceled).toBe(true)
    expect(onOpenChangeSpy).not.toHaveBeenCalled()

    // Uncontrolled defaultOpen with disabled parent bar starts closed
    const inheritedDisabledHtml = renderToString(
      <ResponsiveActionBar open disabled>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarOverflow defaultOpen>
            <OverflowStateProbe />
            <ResponsiveActionBarOverflowTrigger />
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(inheritedDisabledHtml).toContain(
      'data-open="false" data-controlled="false"',
    )
    expect(inheritedDisabledHtml).toContain('aria-expanded="false"')

    // Native dropdown Content delegates through NativeMenuContentSurface (w-auto + reduced motion)
    let capturedContentClassName: string | undefined
    function InspectDropdownContent() {
      const element = ResponsiveActionBarOverflowContent({
        className: "custom-overflow",
        children: (
          <ResponsiveActionBarOverflowItem>
            Export
          </ResponsiveActionBarOverflowItem>
        ),
      }) as React.ReactElement<{
        readonly as?: unknown
        readonly className?: string
      }>
      if (typeof element.type === "function") {
        const inner = (
          element.type as (
            props: Record<string, unknown>,
          ) => React.ReactElement<{
            readonly className?: string
          }>
        )(element.props as Record<string, unknown>)
        capturedContentClassName = inner.props.className
      } else {
        capturedContentClassName = element.props.className
      }
      return null
    }
    renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarOverflow open>
            <InspectDropdownContent />
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(capturedContentClassName).toContain("w-auto")
    expect(capturedContentClassName).toContain("motion-reduce:animate-none")
    expect(capturedContentClassName).toContain("custom-overflow")

    // Reuses ResponsiveAdaptedMenuRoot, NativeMenuContentSurface, and split overlay hooks on Trigger
    const repoRoot = resolve(import.meta.dirname, "../../..")
    const barSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/responsive-action-bar.tsx",
      ),
      "utf8",
    )
    expect(barSource).toContain("ResponsiveAdaptedMenuRoot")
    expect(barSource).toContain("NativeMenuContentSurface")
    expect(barSource).toContain("setOverflowOpen(overflowId, effectiveOpen)")
    expect(barSource).not.toContain("<ResponsiveOverlayProvider")
    expect(barSource).not.toContain("<ResponsiveAdaptedOverlayRoot")
  })
})

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeActionBarDemo } from "../../../registry/shadcn/examples/navigation/systheme-action-bar-demo"

import * as SysthemeActionBarModule from "@/components/ui/systheme-action-bar"
import {
  SysthemeActionBar,
  SysthemeActionBarAction,
  SysthemeActionBarClear,
  SysthemeActionBarContent,
  SysthemeActionBarCount,
  SysthemeActionBarDescription,
  SysthemeActionBarGroup,
  SysthemeActionBarInput,
  SysthemeActionBarLink,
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
  SysthemeActionBarSelection,
  SysthemeActionBarSeparator,
  SysthemeActionBarTitle,
  type SysthemeActionBarOverflowProps,
  type SysthemeActionBarSheetProps,
} from "@/components/ui/systheme-action-bar"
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

describe("SysthemeActionBar SSR", () => {
  it("renders default bar Surface deterministically on SSR and composes stock Badge & Input", () => {
    const actionsRef = createRef<ResponsiveOverlayPrimitiveActions | null>()

    const html = renderToString(
      <SysthemeActionBar open actionsRef={actionsRef}>
        <SysthemeActionBarContent>
          <SysthemeActionBarSelection>
            <SysthemeActionBarCount>3 selected</SysthemeActionBarCount>
            <SysthemeActionBarClear />
          </SysthemeActionBarSelection>
          <SysthemeActionBarSeparator />
          <SysthemeActionBarGroup>
            <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
            <SysthemeActionBarLink href="#export">Export</SysthemeActionBarLink>
            <SysthemeActionBarInput
              aria-label="Tag filter"
              defaultValue="urgent"
            />
          </SysthemeActionBarGroup>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )

    expect(html).toContain('role="toolbar"')
    expect(html).toContain('data-surface="bar"')
    expect(html).toContain('data-slot="systheme-action-bar-live-region"')
    expect(html).toContain('data-slot="systheme-action-bar-count"')
    // Wraps stock Badge (group/badge + data-variant="secondary")
    expect(html).toContain("group/badge")
    expect(html).toContain('data-variant="secondary"')
    // Single polite status region lives solely on the persistent root live region (CODING_STANDARDS.md §3)
    expect(html.match(/role="status"/g)).toHaveLength(1)
    expect(html.match(/aria-live="polite"/g)).toHaveLength(1)
    const countTag =
      /<span [^>]*data-slot="systheme-action-bar-count"[^>]*>/.exec(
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
    // SysthemeActionBarLink includes disabled opacity styling and symmetrical hit-target expansion
    expect(html).toContain("data-disabled:opacity-50")
    expect(html).toContain("after:min-h-11")
    expect(html).toContain("after:min-w-11")
    expect(html).toContain("pointer-coarse:after:content-")
    // SysthemeActionBarInput composes stock Input (text-base md:text-sm prevents iOS Safari zoom)
    expect(html).toContain('data-slot="systheme-action-bar-input"')
    expect(html).toContain("text-base")
    expect(html).toContain("md:text-sm")
    expect(html).toContain('value="urgent"')
  })

  it("renders all core and Overflow parts deterministically on the server across Surfaces and ssrBreakpoint", () => {
    const barWithOverflowHtml = renderToString(
      <SysthemeActionBar open>
        <SysthemeActionBarContent>
          <SysthemeActionBarTitle>Bulk Actions</SysthemeActionBarTitle>
          <SysthemeActionBarDescription>
            Apply changes to selected rows.
          </SysthemeActionBarDescription>
          <SysthemeActionBarSelection>
            <SysthemeActionBarCount>2 selected</SysthemeActionBarCount>
            <SysthemeActionBarClear />
          </SysthemeActionBarSelection>
          <SysthemeActionBarSeparator />
          <SysthemeActionBarGroup>
            <SysthemeActionBarAction>Duplicate</SysthemeActionBarAction>
            <SysthemeActionBarOverflow>
              <SysthemeActionBarOverflowTrigger />
              <SysthemeActionBarOverflowContent>
                <SysthemeActionBarOverflowHeader>
                  <SysthemeActionBarOverflowTitle>
                    More Actions
                  </SysthemeActionBarOverflowTitle>
                  <SysthemeActionBarOverflowDescription>
                    Secondary operations
                  </SysthemeActionBarOverflowDescription>
                </SysthemeActionBarOverflowHeader>
                <SysthemeActionBarOverflowGroup>
                  <SysthemeActionBarOverflowLabel>
                    Status
                  </SysthemeActionBarOverflowLabel>
                  <SysthemeActionBarOverflowItem>
                    Export CSV
                    <SysthemeActionBarOverflowShortcut>
                      ⌘E
                    </SysthemeActionBarOverflowShortcut>
                  </SysthemeActionBarOverflowItem>
                  <SysthemeActionBarOverflowCheckboxItem defaultChecked>
                    Notify owners
                  </SysthemeActionBarOverflowCheckboxItem>
                </SysthemeActionBarOverflowGroup>
                <SysthemeActionBarOverflowSeparator />
                <SysthemeActionBarOverflowRadioGroup defaultValue="normal">
                  <SysthemeActionBarOverflowRadioItem value="normal">
                    Normal priority
                  </SysthemeActionBarOverflowRadioItem>
                </SysthemeActionBarOverflowRadioGroup>
                <SysthemeActionBarOverflowSub>
                  <SysthemeActionBarOverflowSubTrigger>
                    Move to
                  </SysthemeActionBarOverflowSubTrigger>
                  <SysthemeActionBarOverflowSubContent>
                    <SysthemeActionBarOverflowItem>
                      Archive folder
                    </SysthemeActionBarOverflowItem>
                  </SysthemeActionBarOverflowSubContent>
                </SysthemeActionBarOverflowSub>
                <SysthemeActionBarOverflowFooter>
                  <SysthemeActionBarOverflowClose>
                    Done
                  </SysthemeActionBarOverflowClose>
                </SysthemeActionBarOverflowFooter>
              </SysthemeActionBarOverflowContent>
            </SysthemeActionBarOverflow>
          </SysthemeActionBarGroup>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )

    expect(barWithOverflowHtml).toContain('data-surface="bar"')
    expect(barWithOverflowHtml).toContain('aria-label="More actions"')
    // Title / Description return null on "bar"
    expect(barWithOverflowHtml).not.toContain("Bulk Actions")
    expect(barWithOverflowHtml).not.toContain("Apply changes to selected rows.")
    // OverflowTrigger stamps canonical data-slot and resolves "dropdown" at default ssrBreakpoint="md"
    expect(barWithOverflowHtml).toContain(
      'data-slot="systheme-action-bar-overflow-trigger"',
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
        <SysthemeActionBarOverflowClose>Done</SysthemeActionBarOverflowClose>
      </ResponsiveOverlayProvider>,
    )
    expect(dropdownCloseHtml).toBe("")

    const mobileOverflowHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeActionBar open>
          <SysthemeActionBarContent>
            <SysthemeActionBarOverflow>
              <SysthemeActionBarOverflowTrigger />
              <SysthemeActionBarOverflowContent>
                <SysthemeActionBarOverflowItem>
                  Export
                </SysthemeActionBarOverflowItem>
              </SysthemeActionBarOverflowContent>
            </SysthemeActionBarOverflow>
          </SysthemeActionBarContent>
        </SysthemeActionBar>
      </ResponsiveProvider>,
    )
    expect(mobileOverflowHtml).toContain(
      'data-slot="systheme-action-bar-overflow-trigger"',
    )
    expect(mobileOverflowHtml).toContain('data-surface="drawer"')

    // Closed bar renders no toolbar DOM on "bar", while keeping the persistent live region mounted
    const closedBarHtml = renderToString(
      <SysthemeActionBar open={false}>
        <SysthemeActionBarContent>
          <SysthemeActionBarAction>Hidden</SysthemeActionBarAction>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    expect(closedBarHtml).not.toContain('role="toolbar"')
    expect(closedBarHtml).not.toContain("Hidden")
    expect(closedBarHtml).toContain(
      'data-slot="systheme-action-bar-live-region"',
    )
    expect(closedBarHtml).toContain('role="status"')
    expect(closedBarHtml).toContain('aria-live="polite"')
    expect(closedBarHtml).toContain('aria-atomic="true"')

    // Demo renders cleanly on SSR with Link, Input, and aria-hidden decorative icons
    const demoHtml = renderToString(<SysthemeActionBarDemo />)
    expect(demoHtml).toContain("Selected")
    expect(demoHtml).toContain('data-slot="systheme-action-bar-link"')
    expect(demoHtml).toContain('data-slot="systheme-action-bar-input"')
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
        <SysthemeActionBar open>
          <SysthemeActionBarContent aria-labelledby="custom-bar-heading">
            <SysthemeActionBarOverflow disabled loopFocus={false}>
              <OverflowMenuProbe />
              <SysthemeActionBarOverflowTrigger />
            </SysthemeActionBarOverflow>
          </SysthemeActionBarContent>
        </SysthemeActionBar>
      </ResponsiveProvider>,
    )
    expect(drawerOverflowHtml).toContain('aria-labelledby="custom-bar-heading"')
    expect(drawerOverflowHtml).not.toContain('aria-label="Selection actions"')
    expect(drawerOverflowHtml).toContain(
      'data-probe-surface="drawer" data-probe-loop="false"',
    )
    expect(drawerOverflowHtml).toContain('aria-disabled="true"')

    const sheetOverflowHtml = renderToString(
      <SysthemeActionBar open>
        <SysthemeActionBarContent>
          <SysthemeActionBarOverflow
            responsive={{ base: "sheet-right" }}
            disabled
            loopFocus={false}
          >
            <OverflowMenuProbe />
            <SysthemeActionBarOverflowTrigger />
          </SysthemeActionBarOverflow>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    expect(sheetOverflowHtml).toContain(
      'data-probe-surface="sheet" data-probe-loop="false"',
    )
    expect(sheetOverflowHtml).toContain('aria-disabled="true"')

    // Legacy virtual-keyboard helper export removed in place in favor of standalone use-virtual-keyboard
    expect("computeActionBarKeyboardInset" in SysthemeActionBarModule).toBe(
      false,
    )
    expect(drawerOverflowHtml).toContain("--action-bar-keyboard-inset")

    // Sheet options no longer carry duplicate showCloseButton (owned solely by Content)
    const validSheetProps: SysthemeActionBarSheetProps = {
      disablePointerDismissal: true,
    }
    const invalidSheetProps: SysthemeActionBarSheetProps = {
      // @ts-expect-error showCloseButton belongs on Content, not sheetProps
      showCloseButton: true,
    }
    expect([validSheetProps, invalidSheetProps]).toBeDefined()
  })

  it("supports announcements={false} to suppress every live region on SSR even when SysthemeActionBarCount is rendered", () => {
    const suppressedHtml = renderToString(
      <SysthemeActionBar open announcements={false}>
        <SysthemeActionBarContent>
          <SysthemeActionBarSelection>
            <SysthemeActionBarCount>3 selected</SysthemeActionBarCount>
            <SysthemeActionBarClear />
          </SysthemeActionBarSelection>
          <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    expect(suppressedHtml).toContain('data-slot="systheme-action-bar-count"')
    expect(suppressedHtml).not.toContain(
      'data-slot="systheme-action-bar-live-region"',
    )
    expect(suppressedHtml).not.toContain('role="status"')
    expect(suppressedHtml).not.toContain("aria-live=")
  })

  it("guards Overflow Trigger and Content when rendered outside SysthemeActionBarOverflow (even inside SysthemeActionBar)", () => {
    expect(() =>
      renderToString(
        <SysthemeActionBar open>
          <SysthemeActionBarContent>
            <SysthemeActionBarOverflowTrigger />
          </SysthemeActionBarContent>
        </SysthemeActionBar>,
      ),
    ).toThrow(/SysthemeActionBarOverflow/)

    expect(() =>
      renderToString(
        <SysthemeActionBar open>
          <SysthemeActionBarContent>
            <SysthemeActionBarOverflowContent>
              <SysthemeActionBarOverflowItem>
                Export
              </SysthemeActionBarOverflowItem>
            </SysthemeActionBarOverflowContent>
          </SysthemeActionBarContent>
        </SysthemeActionBar>,
      ),
    ).toThrow()
  })

  it("supports element and function render props on bar SysthemeActionBarContent", () => {
    const barRenderHtml = renderToString(
      <SysthemeActionBar open>
        <SysthemeActionBarContent render={<section data-custom-bar="" />}>
          <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    expect(barRenderHtml).toContain("<section")
    expect(barRenderHtml).toContain('data-custom-bar=""')

    const fnRenderHtml = renderToString(
      <SysthemeActionBar open>
        <SysthemeActionBarContent
          render={(props) => <aside {...props} data-fn-bar="" />}
        >
          <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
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
          <SysthemeActionBar
            open
            responsive={{ base: "drawer-top", md: "drawer-top" }}
          >
            <SysthemeActionBarOverflow>
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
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
          <SysthemeActionBar
            open
            responsive={{ base: "drawer-top", md: "drawer-top" }}
          >
            <SysthemeActionBarOverflow>
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
        </ResponsiveProvider>,
      )
      expect(inheritedMdHtml).toContain(
        'data-overflow-surface="dropdown" data-overflow-edge="none"',
      )

      // 2. Explicit bare "drawer" inherits parent "top" edge
      const bareDrawerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeActionBar open responsive={{ base: "drawer-top" }}>
            <SysthemeActionBarOverflow
              responsive={{ base: "drawer", lg: "dropdown" }}
            >
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
        </ResponsiveProvider>,
      )
      expect(bareDrawerHtml).toContain(
        'data-overflow-surface="drawer" data-overflow-edge="top"',
      )

      // 3. Explicit "drawer-bottom" overrides parent "top" edge
      const overrideDrawerHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeActionBar open responsive={{ base: "drawer-top" }}>
            <SysthemeActionBarOverflow
              responsive={{ base: "drawer-bottom", lg: "dropdown" }}
            >
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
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
          <SysthemeActionBar open responsive={{ base: "drawer-top" }}>
            <SysthemeActionBarOverflow
              responsive={
                {
                  base: "native",
                } as unknown as SysthemeActionBarOverflowProps["responsive"]
              }
            >
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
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
          <SysthemeActionBar
            open
            responsive={{
              base: "drawer-top",
              sm: "drawer-top",
              md: "drawer-top",
            }}
          >
            <SysthemeActionBarOverflow>
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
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
          <SysthemeActionBar open responsive={{ base: "drawer-top" }}>
            <SysthemeActionBarOverflow>
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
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
          <SysthemeActionBar
            open
            responsive={{ base: "drawer-top", sm: "drawer-top" }}
          >
            <SysthemeActionBarOverflow
              responsive={
                {
                  base: "sheet",
                  sm: "bogus-f3-explicit",
                } as unknown as SysthemeActionBarOverflowProps["responsive"]
              }
            >
              <OverflowEdgeProbe />
            </SysthemeActionBarOverflow>
          </SysthemeActionBar>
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
        "registry/shadcn/ui/navigation/systheme-action-bar.tsx",
      ),
      "utf8",
    )
    const coreSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/systheme-action-bar-core.tsx",
      ),
      "utf8",
    )
    const manifest = JSON.parse(
      readFileSync(
        resolve(
          repoRoot,
          "registry/shadcn/ui/navigation/systheme-action-bar.manifest.json",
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

  it("lets consumer cn() utilities override SysthemeActionBarContent position/anchor offsets without high-specificity data-[position]:data-[anchor] selectors", () => {
    const html = renderToString(
      <SysthemeActionBar open>
        <SysthemeActionBarContent className="bottom-8 max-w-md">
          <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )

    const barTag =
      /<div [^>]*data-slot="systheme-action-bar-content"[^>]*>/.exec(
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
          "registry/shadcn/ui/navigation/systheme-action-bar.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/responsive-drilldown",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/react-utils",
    )

    const barSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/systheme-action-bar.tsx",
      ),
      "utf8",
    )
    expect(barSource).not.toContain("useActionSheetDrilldownController")
    expect(barSource).toContain("@/components/ui/responsive-drilldown")

    const coreSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/systheme-action-bar-core.tsx",
      ),
      "utf8",
    )
    expect(coreSource).not.toMatch(/["']pe-(?:12|8)["']/)
    expect(coreSource).not.toContain("SysthemeActionBarSlotsContext")
  })

  it("renders adapted Title/Description under shared OverlaySlotsProvider and preserves standard provider error outside SysthemeActionBar", () => {
    const sheetLeadingHtml = renderToString(
      <SysthemeActionBar open responsive={{ base: "sheet-right" }}>
        <OverlaySlotsProvider showCloseButton={true}>
          <SysthemeActionBarTitle>Selected items</SysthemeActionBarTitle>
          <SysthemeActionBarDescription>
            Choose a bulk action.
          </SysthemeActionBarDescription>
        </OverlaySlotsProvider>
      </SysthemeActionBar>,
    )
    expect(sheetLeadingHtml).toContain('data-slot="sheet-title"')
    expect(sheetLeadingHtml).toContain("Selected items")
    expect(sheetLeadingHtml).toContain('data-slot="sheet-description"')
    expect(sheetLeadingHtml).toContain("Choose a bulk action.")

    expect(() =>
      renderToString(<SysthemeActionBarAction>Orphan</SysthemeActionBarAction>),
    ).toThrow(
      "SysthemeActionBar parts must be used within <SysthemeActionBar>.",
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
      <SysthemeActionBar open>
        <SysthemeActionBarContent>
          <SysthemeActionBarOverflow open disabled>
            <OverflowStateProbe />
            <SysthemeActionBarOverflowTrigger />
          </SysthemeActionBarOverflow>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    expect(controlledDisabledHtml).toContain(
      'data-open="false" data-controlled="true"',
    )
    expect(controlledDisabledHtml).toContain('aria-expanded="false"')

    // Controller receives disabled=true so imperative open requests are canceled
    const onOpenChangeSpy = vi.fn()
    renderToString(
      <SysthemeActionBar open disabled>
        <SysthemeActionBarContent>
          <SysthemeActionBarOverflow defaultOpen onOpenChange={onOpenChangeSpy}>
            <OverflowStateProbe
              capture={(fn) => {
                captured.onOpenChange = fn
              }}
            />
            <SysthemeActionBarOverflowTrigger />
          </SysthemeActionBarOverflow>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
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
      <SysthemeActionBar open disabled>
        <SysthemeActionBarContent>
          <SysthemeActionBarOverflow defaultOpen>
            <OverflowStateProbe />
            <SysthemeActionBarOverflowTrigger />
          </SysthemeActionBarOverflow>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    expect(inheritedDisabledHtml).toContain(
      'data-open="false" data-controlled="false"',
    )
    expect(inheritedDisabledHtml).toContain('aria-expanded="false"')

    // Native dropdown Content delegates through NativeMenuContentSurface (w-auto + reduced motion)
    let capturedContentClassName: string | undefined
    function InspectDropdownContent() {
      const element = SysthemeActionBarOverflowContent({
        className: "custom-overflow",
        children: (
          <SysthemeActionBarOverflowItem>Export</SysthemeActionBarOverflowItem>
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
      <SysthemeActionBar open>
        <SysthemeActionBarContent>
          <SysthemeActionBarOverflow open>
            <InspectDropdownContent />
          </SysthemeActionBarOverflow>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    expect(capturedContentClassName).toContain("w-auto")
    expect(capturedContentClassName).toContain("motion-reduce:animate-none")
    expect(capturedContentClassName).toContain("custom-overflow")

    // Reuses ResponsiveAdaptedMenuRoot, NativeMenuContentSurface, and split overlay hooks on Trigger
    const repoRoot = resolve(import.meta.dirname, "../../..")
    const barSource = readFileSync(
      resolve(
        repoRoot,
        "registry/shadcn/ui/navigation/systheme-action-bar.tsx",
      ),
      "utf8",
    )
    expect(barSource).toContain("ResponsiveAdaptedMenuRoot")
    expect(barSource).toContain("NativeMenuContentSurface")
    expect(barSource).toContain("setOverflowOpen(overflowId, effectiveOpen)")
    expect(barSource).not.toContain("<ResponsiveOverlayProvider")
    expect(barSource).not.toContain("<ResponsiveAdaptedOverlayRoot")
  })

  it("propagates root closeParentOnEsc on SysthemeActionBarOverflow to ResponsiveMenuProvider and adapted Sheet/Drawer handlers across all Surfaces (F8)", () => {
    for (const surface of ["dropdown", "drawer", "sheet"] as const) {
      let observedCloseParentOnEsc: boolean | undefined
      function CloseParentOnEscProbe() {
        observedCloseParentOnEsc = useResponsiveMenu().state.closeParentOnEsc
        return null
      }

      renderToString(
        <ResponsiveProvider ssrBreakpoint="md">
          <SysthemeActionBar open>
            <SysthemeActionBarContent>
              <SysthemeActionBarOverflow
                open
                responsive={{ base: surface }}
                closeParentOnEsc
              >
                <CloseParentOnEscProbe />
              </SysthemeActionBarOverflow>
            </SysthemeActionBarContent>
          </SysthemeActionBar>
        </ResponsiveProvider>,
      )

      expect(observedCloseParentOnEsc).toBe(true)
    }

    // Verify adapted Sheet forwards closeParentOnEsc to ResponsiveAdaptedMenuRoot
    // and routes Escape through the active drill-down entry (depth > 0) so nested
    // submenus enforce their effective closeParentOnEsc policy (including child
    // false overrides), while depth === 0 dismisses the root Sheet directly.
    let capturedSheetOnOpenChange:
      | ((
          open: boolean,
          details: ReturnType<typeof createOverlayChangeEventDetails>,
        ) => void)
      | undefined
    let capturedRootCloseParentOnEsc: boolean | undefined
    let capturedDrilldownController:
      | {
          readonly bind: (binding: {
            readonly getDepth: () => number
            readonly pop: (details?: unknown) => boolean
            readonly reset: () => void
          }) => () => void
        }
      | undefined
    const onRootOpenChange = vi.fn()

    function CaptureAdaptedRoot() {
      const rendered = SysthemeActionBarOverflow({
        open: true,
        responsive: { base: "sheet" },
        closeParentOnEsc: true,
        onOpenChange: onRootOpenChange,
        children: null,
      }) as React.ReactElement<{
        readonly children: React.ReactElement<{
          readonly closeParentOnEsc?: boolean
          readonly onSheetOpenChange?: typeof capturedSheetOnOpenChange
          readonly drilldownController?: typeof capturedDrilldownController
        }>
      }>
      capturedRootCloseParentOnEsc =
        rendered.props.children.props.closeParentOnEsc
      capturedSheetOnOpenChange =
        rendered.props.children.props.onSheetOpenChange
      capturedDrilldownController =
        rendered.props.children.props.drilldownController
      return rendered
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <SysthemeActionBar open>
          <SysthemeActionBarContent>
            <CaptureAdaptedRoot />
          </SysthemeActionBarContent>
        </SysthemeActionBar>
      </ResponsiveProvider>,
    )

    expect(capturedRootCloseParentOnEsc).toBe(true)
    expect(typeof capturedSheetOnOpenChange).toBe("function")
    let depth = 1
    const popSpy = vi.fn(() => true)
    capturedDrilldownController!.bind({
      getDepth: () => depth,
      pop: popSpy,
      reset: vi.fn(),
    })

    const escapeWithSubmenu = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    capturedSheetOnOpenChange!(false, escapeWithSubmenu)
    expect(escapeWithSubmenu.isCanceled).toBe(true)
    expect(popSpy).toHaveBeenCalledTimes(1)
    expect(popSpy).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "escape-key", isCanceled: false }),
    )
    expect(onRootOpenChange).not.toHaveBeenCalled()

    depth = 0
    const escapeAtRoot = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    capturedSheetOnOpenChange!(false, escapeAtRoot)
    expect(escapeAtRoot.isCanceled).toBe(false)
    expect(onRootOpenChange).toHaveBeenCalledWith(false, escapeAtRoot)
  })

  it("forwards showCloseButton to ResponsiveDrawerContentShell, ResponsiveAdaptedOverlayHeader, and edge-aware toolbar clearance on Drawer Surfaces (Neon F3)", () => {
    const inspectDrawerContent = (
      edge: "bottom" | "left" | "right",
      showCloseButton?: boolean,
    ) => {
      let capturedProviderShowClose: boolean | undefined
      let capturedShellShowClose: boolean | undefined
      let capturedHeaderClearClose: boolean | undefined
      let capturedToolbarClassName: string | undefined

      function InspectActionBarContent() {
        const providerEl = SysthemeActionBarContent({
          showCloseButton,
          children: <SysthemeActionBarAction>Archive</SysthemeActionBarAction>,
        }) as React.ReactElement<{
          readonly showCloseButton?: boolean
          readonly children: React.ReactElement<{
            readonly showCloseButton?: boolean
            readonly children: readonly [
              React.ReactElement<{ readonly clearCloseButton?: boolean }>,
              React.ReactElement<{ readonly className?: string }>,
            ]
          }>
        }>
        capturedProviderShowClose = providerEl.props.showCloseButton
        const shellEl = providerEl.props.children
        capturedShellShowClose = shellEl.props.showCloseButton
        const [headerEl, toolbarEl] = shellEl.props.children
        capturedHeaderClearClose = headerEl.props.clearCloseButton
        capturedToolbarClassName = toolbarEl.props.className
        return null
      }

      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeActionBar open responsive={{ base: `drawer-${edge}` }}>
            <InspectActionBarContent />
          </SysthemeActionBar>
        </ResponsiveProvider>,
      )

      return {
        capturedProviderShowClose,
        capturedShellShowClose,
        capturedHeaderClearClose,
        capturedToolbarClassName,
      }
    }

    const bottomShown = inspectDrawerContent("bottom", true)
    expect(bottomShown.capturedProviderShowClose).toBe(true)
    expect(bottomShown.capturedShellShowClose).toBe(true)
    expect(bottomShown.capturedHeaderClearClose).toBe(true)
    expect(bottomShown.capturedToolbarClassName).toContain("pe-12")

    const leftShown = inspectDrawerContent("left", true)
    expect(leftShown.capturedProviderShowClose).toBe(true)
    expect(leftShown.capturedShellShowClose).toBe(true)
    expect(leftShown.capturedHeaderClearClose).toBe(true)
    expect(leftShown.capturedToolbarClassName).toContain("pe-14")

    const defaultHidden = inspectDrawerContent("bottom")
    expect(defaultHidden.capturedProviderShowClose).toBe(false)
    expect(defaultHidden.capturedShellShowClose).toBe(false)
    expect(defaultHidden.capturedHeaderClearClose).toBe(false)
    expect(defaultHidden.capturedToolbarClassName).not.toContain("pe-12")
    expect(defaultHidden.capturedToolbarClassName).not.toContain("pe-14")
  })
})

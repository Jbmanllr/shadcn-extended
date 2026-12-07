import { Profiler, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"
import {
  DrilldownProvider,
  DrilldownSubHeader,
  useDrilldownController,
  useDrilldownSelector,
  useOptionalDrilldownStore,
  type DrilldownStore,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsiveFilters,
  ResponsiveFiltersContent,
  ResponsiveFiltersHeader,
  ResponsiveFiltersItem,
  ResponsiveFiltersList,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
} from "@/components/ui/responsive-filters"
import {
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDrilldown,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  createOverlayChangeEventDetails,
  type ResponsiveOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"

import { runAxe } from "../../setup/axe"

describe("ResponsiveDrilldown hardening (#230)", () => {
  afterEach(async () => {
    await page.viewport(1280, 800)
    document.documentElement.dir = "ltr"
  })

  it("preserves controlled depth-0 lifecycle callbacks and defers onAfterClose and focus restoration until controlledSectionId becomes null", async () => {
    const lifecycleOrder: string[] = []
    const storeHolder: { current: DrilldownStore | null } = { current: null }
    let allowParentClose = false
    const onBeforeClose = vi.fn(
      (details: ResponsiveOverlayChangeEventDetails) => {
        lifecycleOrder.push(`before:${details.reason}`)
      },
    )
    const onAfterClose = vi.fn(
      (details: ResponsiveOverlayChangeEventDetails) => {
        lifecycleOrder.push(
          `after:${details.reason}:depth=${storeHolder.current?.getSnapshot().depth}`,
        )
      },
    )
    const onRequestClose = vi.fn(
      (details: ResponsiveOverlayChangeEventDetails) => {
        lifecycleOrder.push(`request:${details.reason}`)
      },
    )

    function ControlledInner({
      onStore,
    }: {
      readonly onStore: (store: DrilldownStore | null) => void
    }) {
      const billingTriggerRef = useRef<HTMLButtonElement | null>(null)
      const requestTriggerRef = useRef<HTMLButtonElement | null>(null)
      const store = useOptionalDrilldownStore()
      onStore(store)
      const activeId = useDrilldownSelector((s) => s.activeId)
      const activeTitle = useDrilldownSelector(
        (s) => s.activeEntry?.title ?? "",
      )
      const slotElement = useDrilldownSelector((s) => s.slotElement)

      return (
        <>
          <button
            ref={billingTriggerRef}
            type="button"
            data-testid="open-billing"
            onClick={() => {
              store?.actions.push({
                id: "billing",
                title: "Billing",
                triggerElement: billingTriggerRef.current,
                onBeforeClose,
                onAfterClose,
              })
            }}
          >
            Open Billing
          </button>
          <button
            ref={requestTriggerRef}
            type="button"
            data-testid="open-requested"
            onClick={() => {
              store?.actions.push({
                id: "requested",
                title: "Requested",
                triggerElement: requestTriggerRef.current,
                onRequestClose,
              })
            }}
          >
            Open Requested
          </button>
          {activeId !== null && slotElement !== null
            ? createPortal(
                <div data-testid="active-panel">
                  <DrilldownSubHeader
                    surface="sheet"
                    title={activeTitle}
                    onBack={() => {
                      store?.actions.pop(
                        createOverlayChangeEventDetails({
                          reason: "close-press",
                        }),
                      )
                    }}
                  />
                  <button type="button" data-testid="panel-focus-target">
                    Panel Control
                  </button>
                </div>,
                slotElement,
              )
            : null}
        </>
      )
    }

    function ControlledDrilldownHarness() {
      const [sectionId, setSectionId] = useState<string | null>(null)

      return (
        <div>
          <button
            type="button"
            data-testid="force-close"
            onClick={() => {
              setSectionId(null)
            }}
          >
            Force Close
          </button>
          <DrilldownProvider
            controlledSectionId={sectionId}
            onRootSectionChange={(nextId) => {
              if (nextId !== null) {
                setSectionId(nextId)
              } else if (allowParentClose) {
                setSectionId(null)
              }
            }}
          >
            <ControlledInner
              onStore={(store) => {
                storeHolder.current = store
              }}
            />
          </DrilldownProvider>
        </div>
      )
    }

    await render(<ControlledDrilldownHarness />)

    // 1. Depth-0 push preserves onBeforeClose & onAfterClose when parent accepts
    await userEvent.click(page.getByTestId("open-billing"))
    await expect.element(page.getByTestId("active-panel")).toBeVisible()
    expect(storeHolder.current?.getSnapshot().activeEntry?.title).toBe(
      "Billing",
    )
    expect(storeHolder.current?.getSnapshot().activeEntry?.onBeforeClose).toBe(
      onBeforeClose,
    )
    expect(storeHolder.current?.getSnapshot().activeEntry?.onAfterClose).toBe(
      onAfterClose,
    )

    // Focus a control inside the panel, then pop while parent ignores the close request
    const panelControl = document.querySelector<HTMLButtonElement>(
      '[data-testid="panel-focus-target"]',
    )!
    panelControl.focus()
    expect(document.activeElement).toBe(panelControl)

    await userEvent.click(page.getByRole("button", { name: "Back" }))
    expect(onBeforeClose).toHaveBeenCalledTimes(1)
    // Ignored close: ZERO onAfterClose call and ZERO focus jump back to trigger
    expect(onAfterClose).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(
      document.querySelector('[data-testid="open-billing"]'),
    )
    storeHolder.current?.meta.flushPendingPopFocus()
    expect(document.activeElement).not.toBe(
      document.querySelector('[data-testid="open-billing"]'),
    )

    // After ignored Back expires across frames, an external Force Close (controlledSectionId={null})
    // MUST NOT fire stale entry.onAfterClose or hijack focus back to the trigger
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve())
        })
      })
    })
    await userEvent.click(page.getByTestId("force-close"))
    await expect.element(page.getByTestId("open-billing")).toBeVisible()
    expect(onAfterClose).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(
      document.querySelector('[data-testid="open-billing"]'),
    )

    // Re-open Billing, then allow parent to accept the close request -> onAfterClose runs post-transition & focus restores
    await userEvent.click(page.getByTestId("open-billing"))
    await expect.element(page.getByTestId("active-panel")).toBeVisible()
    allowParentClose = true
    await userEvent.click(page.getByRole("button", { name: "Back" }))
    await expect.element(page.getByTestId("open-billing")).toBeVisible()
    expect(onBeforeClose).toHaveBeenCalledTimes(2)
    expect(onAfterClose).toHaveBeenCalledTimes(1)
    expect(lifecycleOrder).toEqual([
      "before:close-press",
      "before:close-press",
      "after:close-press:depth=0",
    ])
    expect(document.activeElement).toBe(
      document.querySelector('[data-testid="open-billing"]'),
    )

    // 3. Depth-0 push also preserves onRequestClose when parent accepts
    await userEvent.click(page.getByTestId("open-requested"))
    await expect.element(page.getByTestId("active-panel")).toBeVisible()
    await userEvent.click(page.getByRole("button", { name: "Back" }))
    expect(onRequestClose).toHaveBeenCalledTimes(1)
    expect(storeHolder.current?.getSnapshot().activeId).toBe("requested")
  })

  it("avoids Pass-2 shell commit at depth 0, inline callback churn, and Commit-1 stale-path flashes on controlledSectionId transitions", async () => {
    const shellPhases: string[] = []
    const observedRenders: Array<{
      readonly depth: number
      readonly activeId: string | null
    }> = []
    const controllerIds = new Set<unknown>()
    let storeRef: DrilldownStore | null = null
    let storeNotifications = 0

    function Probe() {
      const store = useOptionalDrilldownStore()
      const controller = useDrilldownController()
      controllerIds.add(controller)
      if (store !== null && storeRef !== store) {
        storeRef = store
        store.subscribe(() => {
          storeNotifications += 1
        })
      }
      const depth = useDrilldownSelector((s) => s.depth)
      const activeId = useDrilldownSelector((s) => s.activeId)
      observedRenders.push({ depth, activeId })
      return (
        <div
          data-testid="probe"
          data-depth={depth}
          data-active={activeId ?? "none"}
        />
      )
    }

    function Harness() {
      const [sectionId, setSectionId] = useState<string | null>(null)
      const [tick, setTick] = useState(0)

      return (
        <div>
          <button
            type="button"
            data-testid="bump-inline"
            onClick={() => setTick((t) => t + 1)}
          >
            Bump {tick}
          </button>
          <button
            type="button"
            data-testid="set-billing"
            onClick={() => setSectionId("billing")}
          >
            Open Billing
          </button>
          <button
            type="button"
            data-testid="set-null"
            onClick={() => setSectionId(null)}
          >
            Close Billing
          </button>
          <Profiler
            id="drilldown-shell"
            onRender={(_id, phase) => {
              shellPhases.push(phase)
            }}
          >
            <DrilldownProvider
              controlledSectionId={sectionId}
              onRootSectionChange={(next) => {
                void tick
                setSectionId(next)
              }}
            >
              <Probe />
            </DrilldownProvider>
          </Profiler>
        </div>
      )
    }

    await render(<Harness />)
    await expect.element(page.getByTestId("probe")).toBeInTheDocument()

    // Depth-0 mount must produce only the initial mount commit (zero Pass-2 commit when slot attaches)
    expect(shellPhases).toEqual(["mount"])
    expect(observedRenders).toEqual([{ depth: 0, activeId: null }])

    // Unrelated parent re-render with fresh inline onRootSectionChange must not trigger store commits
    const notificationsBeforeBump = storeNotifications
    await userEvent.click(page.getByTestId("bump-inline"))
    await expect
      .element(page.getByTestId("bump-inline"))
      .toHaveTextContent("Bump 1")
    expect(storeNotifications).toBe(notificationsBeforeBump)
    expect(controllerIds.size).toBe(1)

    // Transition controlledSectionId null -> "billing" -> null without Commit-1 stale-path flashes
    observedRenders.length = 0
    await userEvent.click(page.getByTestId("set-billing"))
    await expect
      .element(page.getByTestId("probe"))
      .toHaveAttribute("data-active", "billing")
    expect(observedRenders).toEqual([{ depth: 1, activeId: "billing" }])

    observedRenders.length = 0
    await userEvent.click(page.getByTestId("set-null"))
    await expect
      .element(page.getByTestId("probe"))
      .toHaveAttribute("data-active", "none")
    expect(observedRenders).toEqual([{ depth: 0, activeId: null }])
  })

  it("bounds entry metadata, prunes on remove/reset, and clears pending focus targets on unmount", async () => {
    let capturedStore: DrilldownStore | null = null

    function MetadataHarness({
      mounted,
      sectionId,
    }: {
      readonly mounted: boolean
      readonly sectionId: string | null
    }) {
      const outsideTriggerRef = useRef<HTMLButtonElement | null>(null)

      function Reader() {
        const store = useOptionalDrilldownStore()
        capturedStore = store
        const title = useDrilldownSelector((s) => s.activeEntry?.title ?? "")
        return <span data-testid="meta-title">{title}</span>
      }

      return (
        <div>
          <button
            ref={outsideTriggerRef}
            type="button"
            data-testid="outside-trigger"
          >
            Outside Trigger
          </button>
          {mounted ? (
            <DrilldownProvider controlledSectionId={sectionId}>
              <Reader />
            </DrilldownProvider>
          ) : null}
        </div>
      )
    }

    const screen = await render(<MetadataHarness mounted sectionId={null} />)
    expect(capturedStore).not.toBeNull()

    // Record 70 dynamic entries (>64 bound): oldest entry is evicted, latest survives
    for (let i = 1; i <= 70; i += 1) {
      capturedStore!.actions.push({ id: `sec-${i}`, title: `Section ${i}` })
    }
    await screen.rerender(<MetadataHarness mounted sectionId="sec-1" />)
    await expect.element(page.getByTestId("meta-title")).toHaveTextContent("")

    await screen.rerender(<MetadataHarness mounted sectionId="sec-70" />)
    await expect
      .element(page.getByTestId("meta-title"))
      .toHaveTextContent("Section 70")

    // remove() prunes removed entry metadata
    capturedStore!.actions.remove("sec-70", { notify: false })
    await screen.rerender(<MetadataHarness mounted sectionId={null} />)
    await screen.rerender(<MetadataHarness mounted sectionId="sec-70" />)
    await expect.element(page.getByTestId("meta-title")).toHaveTextContent("")

    // Unmounting clears pendingPopFocus and pendingPushFocusId cleanly
    const outsideTrigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="outside-trigger"]',
    )!
    capturedStore!.meta.setTriggerElement("sec-70", outsideTrigger)
    capturedStore!.actions.pop()
    await screen.rerender(<MetadataHarness mounted={false} sectionId={null} />)

    capturedStore!.meta.flushPendingPopFocus()
    expect(document.activeElement).not.toBe(outsideTrigger)

    const lateBackButton = document.createElement("button")
    document.body.appendChild(lateBackButton)
    capturedStore!.meta.setBackButtonElement("sec-70", lateBackButton)
    expect(document.activeElement).not.toBe(lateBackButton)
    lateBackButton.remove()
  })

  it("renders h2 on headerless Sheet sub-headers vs h3 when a root heading is mounted, uses meaningful fallback submenu naming, hides custom backIcon, and passes axe", async () => {
    function SheetHeadingBody({
      withRootHeading,
    }: {
      readonly withRootHeading: boolean
    }) {
      const store = useOptionalDrilldownStore()
      const activeId = useDrilldownSelector((s) => s.activeId)
      const slotElement = useDrilldownSelector((s) => s.slotElement)

      return (
        <>
          {withRootHeading ? (
            <SheetHeader>
              <SheetTitle>Root Menu</SheetTitle>
            </SheetHeader>
          ) : null}
          <button
            type="button"
            data-testid="enter-sub"
            onClick={() => {
              store?.actions.push({ id: "sub", title: "" })
            }}
          >
            More Options
          </button>
          {activeId === "sub" && slotElement !== null
            ? createPortal(
                <div role="region" aria-labelledby="sub-heading">
                  <DrilldownSubHeader
                    surface="sheet"
                    titleId="sub-heading"
                    backLabel="Return"
                    backIcon={<span data-testid="custom-icon">&lt;</span>}
                    onBack={() => {
                      store?.actions.pop()
                    }}
                  />
                  <button type="button">Sub Action</button>
                </div>,
                slotElement,
              )
            : null}
        </>
      )
    }

    function SheetHeadingHarness({
      withRootHeading,
    }: {
      readonly withRootHeading: boolean
    }) {
      return (
        <main>
          <h1>Page Title</h1>
          <Sheet open>
            <SheetContent aria-label={withRootHeading ? undefined : "Menu"}>
              <DrilldownProvider>
                <SheetHeadingBody withRootHeading={withRootHeading} />
              </DrilldownProvider>
            </SheetContent>
          </Sheet>
        </main>
      )
    }

    // 1. Headerless Sheet -> submenu heading is <h2> (no skipped level) with "Submenu" fallback name
    const screen = await render(<SheetHeadingHarness withRootHeading={false} />)
    await userEvent.click(page.getByTestId("enter-sub"))

    const headingNoRoot = document.getElementById("sub-heading")!
    expect(headingNoRoot.tagName).toBe("H2")
    expect(headingNoRoot.textContent).toBe("Submenu")
    expect(page.getByRole("region", { name: "Submenu" })).toBeDefined()

    const customIcon = document.querySelector('[data-testid="custom-icon"]')!
    expect(customIcon.parentElement?.getAttribute("aria-hidden")).toBe("true")

    const axeNoRoot = await runAxe(document.body)
    expect(axeNoRoot.violations).toEqual([])

    // 2. Headed Sheet (root SheetTitle <h2>) -> submenu heading is <h3>
    await screen.rerender(<SheetHeadingHarness withRootHeading />)
    await expect
      .poll(() => document.getElementById("sub-heading")?.tagName)
      .toBe("H3")

    const axeWithRoot = await runAxe(document.body)
    expect(axeWithRoot.violations).toEqual([])
  })

  it("forwards active Drawer edge onto DrilldownSubHeader across ActionSheetSubContent, ResponsiveFiltersRoot, and ResponsiveNavigationMenuDrilldown", async () => {
    await page.viewport(390, 844)

    // 1. ActionSheetSubContent (via ResponsiveDropdownMenu) on left Drawer
    const actionSheetScreen = await render(
      <ResponsiveProvider>
        <ResponsiveDropdownMenu
          defaultOpen
          responsive={{ base: { surface: "drawer", edge: "left" } }}
        >
          <ResponsiveDropdownMenuTrigger>Actions</ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent aria-label="Actions">
            <ResponsiveDropdownMenuSub>
              <ResponsiveDropdownMenuSubTrigger>
                Share
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent title="Share Options">
                <ResponsiveDropdownMenuItem>
                  Copy Link
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    await userEvent.click(page.getByRole("menuitem", { name: "Share" }))
    await expect
      .poll(() =>
        document
          .querySelector('[data-drilldown-part="sub-header"]')
          ?.getAttribute("data-edge"),
      )
      .toBe("left")
    await actionSheetScreen.unmount()

    // 2. ResponsiveFiltersRoot on right Drawer
    const filtersScreen = await render(
      <ResponsiveProvider>
        <ResponsiveFilters
          defaultOpen
          responsive={{ base: { surface: "drawer", edge: "right" } }}
          value={{ status: [] }}
          onValueChange={() => {}}
        >
          <ResponsiveFiltersTrigger>Filters</ResponsiveFiltersTrigger>
          <ResponsiveFiltersContent>
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
            </ResponsiveFiltersHeader>
            <ResponsiveFiltersList>
              <ResponsiveFiltersItem<
                { readonly status: readonly string[] },
                "status"
              >
                name="status"
                title="Status"
              >
                <div>Status Body</div>
              </ResponsiveFiltersItem>
            </ResponsiveFiltersList>
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      </ResponsiveProvider>,
    )

    await userEvent.click(page.getByRole("button", { name: /Status/ }))
    await expect
      .poll(() =>
        document
          .querySelector('[data-drilldown-part="sub-header"]')
          ?.getAttribute("data-edge"),
      )
      .toBe("right")
    await filtersScreen.unmount()

    // 3. ResponsiveNavigationMenuDrilldown on top Drawer
    const navScreen = await render(
      <ResponsiveProvider>
        <ResponsiveNavigationMenuDrilldown
          defaultOpen
          responsive={{ base: { surface: "drawer", edge: "top" } }}
          aria-label="Site"
        >
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="docs">
              <ResponsiveNavigationMenuTrigger>
                Docs
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <a href="#intro">Intro</a>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenuDrilldown>
      </ResponsiveProvider>,
    )

    await userEvent.click(page.getByRole("button", { name: "Docs" }))
    await expect
      .poll(() =>
        document
          .querySelector('[data-drilldown-part="sub-header"]')
          ?.getAttribute("data-edge"),
      )
      .toBe("top")
    await navScreen.unmount()
  })
})

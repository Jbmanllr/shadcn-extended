import { use } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Button as ButtonPrimitive } from "@base-ui/react/button"

import { Button } from "@/components/ui/button"
import {
  ActionSheetMenuProvider,
  ActionSheetSlotsProvider,
  createActionSheetChangeEventDetails,
  getEnabledMenuItems,
  NativeMenuContentSurface,
  syncActionSheetTitleAria,
  useActionSheetMenu,
  warnDroppedMenuPortalProps,
} from "@/components/ui/action-sheet-core"
import {
  ActionSheetDrawerFooter,
  ActionSheetDrawerHeader,
  ActionSheetDrawerSub,
  ActionSheetDrawerSubContent,
  ActionSheetDrawerTitle,
} from "@/components/ui/action-sheet-drawer-surface"
import {
  ActionSheetItem,
  ActionSheetList,
  ActionSheetListRuntimeContext,
  resolveNativeButton,
  type ActionSheetListRuntime,
} from "@/components/ui/action-sheet-items"
import {
  ActionSheetSheetDescription,
  ActionSheetSheetSub,
  ActionSheetSheetSubContent,
  ActionSheetSheetSubTrigger,
  ActionSheetSheetTitle,
} from "@/components/ui/action-sheet-sheet-surface"
import { Drawer } from "@/components/ui/drawer"
import { DrawerSurfaceCloseButton } from "@/components/ui/drawer-surface"
import { Sheet } from "@/components/ui/sheet"
import {
  DrilldownProvider,
  DrilldownStoreContext,
  DrilldownSubHeader,
  createDrilldownStore,
  useDrilldownController,
} from "@/components/ui/responsive-drilldown"
import { resolveOverlayShowCloseButton } from "@/lib/overlay-surface-contract"

afterEach(() => {
  vi.restoreAllMocks()
})

function RouterLink(props: React.ComponentPropsWithoutRef<"a">) {
  return <a {...props} />
}

function CustomNativeButtonWrapper(
  props: React.ComponentPropsWithoutRef<"button"> & {
    readonly nativeButton?: boolean | undefined
  },
) {
  const { nativeButton: _ignored, ...rest } = props
  return <button {...rest} />
}

describe("ActionSheet hardening (unit)", () => {
  it("recognizes stock Button, Base UI ButtonPrimitive, recursive inner render/nativeButton, and custom nativeButton while keeping unknown components false", () => {
    expect(resolveNativeButton(undefined, undefined)).toBe(true)
    expect(resolveNativeButton(<button />, undefined)).toBe(true)
    expect(resolveNativeButton(<a href="/docs" />, undefined)).toBe(false)
    expect(resolveNativeButton(<Button variant="outline" />, undefined)).toBe(
      true,
    )
    expect(resolveNativeButton(<ButtonPrimitive />, undefined)).toBe(true)
    expect(
      resolveNativeButton(<Button render={<a href="/docs" />} />, undefined),
    ).toBe(false)
    expect(
      resolveNativeButton(
        <Button nativeButton={false} render={<span />} />,
        undefined,
      ),
    ).toBe(false)
    expect(
      resolveNativeButton(
        <Button render={<Button variant="ghost" />} />,
        undefined,
      ),
    ).toBe(true)
    expect(
      resolveNativeButton(
        <CustomNativeButtonWrapper nativeButton={true} />,
        undefined,
      ),
    ).toBe(true)
    expect(
      resolveNativeButton(
        <CustomNativeButtonWrapper nativeButton={false} />,
        undefined,
      ),
    ).toBe(false)
    expect(resolveNativeButton(<RouterLink href="/docs" />, undefined)).toBe(
      false,
    )
    expect(resolveNativeButton(<RouterLink href="/docs" />, true)).toBe(true)
    expect(resolveNativeButton(<Button />, false)).toBe(false)

    // Stock Button rendered inside ActionSheetItem does not get spurious role="button" override conflicts
    // and keeps native type="button" while RouterLink omits type="button"
    const html = renderToString(
      <ActionSheetMenuProvider surface="sheet" edge="right" open>
        <DrilldownProvider>
          <ActionSheetList aria-label="Button render parity">
            <ActionSheetItem
              data-testid="stock-button-item"
              render={<Button variant="outline" />}
            >
              Stock Button Item
            </ActionSheetItem>
            <ActionSheetSheetSub id="sub-btn">
              <ActionSheetSheetSubTrigger
                data-testid="stock-button-sub-trigger"
                render={<Button variant="ghost" />}
              >
                More
              </ActionSheetSheetSubTrigger>
            </ActionSheetSheetSub>
            <ActionSheetItem
              data-testid="stock-button-link"
              render={
                <Button nativeButton={false} render={<a href="/docs" />} />
              }
            >
              Link Button
            </ActionSheetItem>
          </ActionSheetList>
        </DrilldownProvider>
      </ActionSheetMenuProvider>,
    )

    const stockItemTag =
      /<button [^>]*data-testid="stock-button-item"[^>]*>/.exec(html)?.[0] ?? ""
    expect(stockItemTag).toContain('type="button"')
    expect(stockItemTag).toContain('role="menuitem"')

    const stockSubTag =
      /<button [^>]*data-testid="stock-button-sub-trigger"[^>]*>/.exec(
        html,
      )?.[0] ?? ""
    expect(stockSubTag).toContain('type="button"')
    expect(stockSubTag).toContain('role="menuitem"')

    const linkBtnTag =
      /<a [^>]*data-testid="stock-button-link"[^>]*>/.exec(html)?.[0] ?? ""
    expect(linkBtnTag).toContain('href="/docs"')
    expect(linkBtnTag).not.toContain('type="button"')
  })

  it("applies overscroll-contain in NativeMenuContentSurface and deduplicates dropped Portal prop warnings", () => {
    function StubContent({
      className,
      children,
    }: {
      readonly className?: string
      readonly children?: React.ReactNode
    }) {
      return (
        <div data-testid="native-content" className={className}>
          {children}
        </div>
      )
    }

    const contentHtml = renderToString(
      <NativeMenuContentSurface as={StubContent} className="min-w-40">
        <span>Item</span>
      </NativeMenuContentSurface>,
    )
    expect(contentHtml).toContain("overscroll-contain")
    expect(contentHtml).toContain("w-auto")
    expect(contentHtml).toContain("min-w-40")

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    warnDroppedMenuPortalProps(
      "TestPortal",
      true,
      "dropdown",
      undefined,
      undefined,
    )
    expect(warnSpy).not.toHaveBeenCalled()

    warnDroppedMenuPortalProps("TestPortal", true, "dropdown", "body", true)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("container")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("keepMounted")

    // Deduplicated on second call
    warnDroppedMenuPortalProps("TestPortal", true, "dropdown", "body", true)
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Adapted surface also warns when container is dropped
    warnDroppedMenuPortalProps(
      "TestPortal",
      false,
      "dropdown",
      "body",
      undefined,
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)
  })

  it("harmonizes showCloseButton defaults (Sheet true, Drawer false), forwards closeIcon, stamps explicit leading/trailing chrome attributes, evaluates Pass-1 function sr-only className, and includes high-contrast keyboard focus ring on rendered ActionSheetRow", () => {
    // 1. Rendered ActionSheetItem carries high-contrast semantic keyboard focus ring (no ring-ring/50)
    const renderedItemHtml = renderToString(
      <ActionSheetMenuProvider surface="drawer" edge="bottom" open>
        <ActionSheetList aria-label="Row contrast check">
          <ActionSheetItem data-testid="focus-row">Edit</ActionSheetItem>
        </ActionSheetList>
      </ActionSheetMenuProvider>,
    )
    const rowTag =
      /<button [^>]*data-testid="focus-row"[^>]*>/.exec(
        renderedItemHtml,
      )?.[0] ?? ""
    expect(rowTag).toContain('role="menuitem"')
    expect(rowTag).toContain('data-slot="action-sheet-item"')
    expect(rowTag).toContain("focus-visible:ring-2")
    expect(rowTag).toContain("focus-visible:ring-foreground/60")
    expect(rowTag).not.toContain("focus-visible:ring-ring/50")

    // 2. ActionSheetDrawerHeader clears close button on Drawer when showCloseButton is true in ActionSheetSlotsProvider
    const drawerHeaderWithCloseHtml = renderToString(
      <ActionSheetMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSlotsProvider
            leadingSlot={null}
            trailingSlot={null}
            showCloseButton={true}
          >
            <ActionSheetDrawerHeader data-testid="drawer-hdr">
              <ActionSheetDrawerTitle>Drawer Title</ActionSheetDrawerTitle>
            </ActionSheetDrawerHeader>
          </ActionSheetSlotsProvider>
        </Drawer>
      </ActionSheetMenuProvider>,
    )
    expect(drawerHeaderWithCloseHtml).toContain('data-has-close=""')
    expect(drawerHeaderWithCloseHtml).toContain('data-action-sheet-leading=""')
    expect(drawerHeaderWithCloseHtml).toContain("px-12")

    const drawerHeaderDefaultHtml = renderToString(
      <ActionSheetMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSlotsProvider
            leadingSlot={null}
            trailingSlot={null}
            showCloseButton={false}
          >
            <ActionSheetDrawerHeader data-testid="drawer-hdr-no-close">
              <ActionSheetDrawerTitle>Drawer Title</ActionSheetDrawerTitle>
            </ActionSheetDrawerHeader>
          </ActionSheetSlotsProvider>
        </Drawer>
      </ActionSheetMenuProvider>,
    )
    expect(drawerHeaderDefaultHtml).not.toContain('data-has-close=""')
    expect(drawerHeaderDefaultHtml).toContain('data-action-sheet-leading=""')

    // 3. Standalone Title / Description with function-form sr-only className omit data-action-sheet-leading on Pass 1 (SSR)
    const srOnlyFnHtml = renderToString(
      <ActionSheetMenuProvider surface="sheet" edge="right" open>
        <Sheet open>
          {/* eslint-disable-next-line shadcn/require-static-classes */}
          <ActionSheetSheetTitle className={() => "sr-only"}>
            Hidden Title
          </ActionSheetSheetTitle>
          {/* eslint-disable-next-line shadcn/require-static-classes */}
          <ActionSheetSheetDescription className={() => "sr-only"}>
            Hidden Description
          </ActionSheetSheetDescription>
        </Sheet>
      </ActionSheetMenuProvider>,
    )
    expect(srOnlyFnHtml).toContain("sr-only")
    expect(srOnlyFnHtml).not.toContain("data-action-sheet-leading")

    // 4. Standalone visible Title / Description and Footer stamp explicit chrome attributes
    const visibleChromeHtml = renderToString(
      <ActionSheetMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetDrawerTitle>Visible Title</ActionSheetDrawerTitle>
          <ActionSheetDrawerFooter>Footer</ActionSheetDrawerFooter>
        </Drawer>
      </ActionSheetMenuProvider>,
    )
    expect(visibleChromeHtml).toContain('data-action-sheet-leading=""')
    expect(visibleChromeHtml).toContain('data-action-sheet-trailing=""')

    // 5. showCloseButton defaults (Sheet true, Drawer false), per-surface map, and decorative closeIcon wrapping
    expect(resolveOverlayShowCloseButton(undefined, "sheet")).toBe(true)
    expect(resolveOverlayShowCloseButton(undefined, "drawer")).toBe(false)
    const closeButtonMap = { drawer: true, sheet: false }
    expect(
      resolveOverlayShowCloseButton<"drawer" | "sheet">(
        closeButtonMap,
        "drawer",
      ),
    ).toBe(true)
    expect(
      resolveOverlayShowCloseButton<"drawer" | "sheet">(
        closeButtonMap,
        "sheet",
      ),
    ).toBe(false)

    const closeButtonHtml = renderToString(
      <Drawer open>
        <DrawerSurfaceCloseButton
          closeIcon={<span data-testid="custom-x">X</span>}
        />
      </Drawer>,
    )
    expect(closeButtonHtml).toContain('data-slot="drawer-close"')
    expect(closeButtonHtml).toMatch(
      /<span[^>]*aria-hidden="true"[^>]*class="contents"[^>]*><span data-testid="custom-x">X<\/span><\/span>/,
    )
    expect(closeButtonHtml).toContain('<span class="sr-only">Close</span>')
  })

  it("pops only 1 submenu level on ArrowLeft under closeParentOnEsc and checks parent veto before exposing uncanceled false on Drawer Escape", () => {
    const closeAll = vi.fn(() => false)
    const subOnOpenChange = vi.fn()
    const captured: {
      closeCurrent:
        | ((
            eventDetails?: ReturnType<
              typeof createActionSheetChangeEventDetails
            >,
          ) => void)
        | null
      panelOnKeyDown: ((event: unknown) => void) | null
    } = {
      closeCurrent: null,
      panelOnKeyDown: null,
    }

    function SubMenuCapture({
      onCapture,
    }: {
      readonly onCapture: (
        closeCurrent: (
          eventDetails?: ReturnType<typeof createActionSheetChangeEventDetails>,
        ) => void,
      ) => void
    }) {
      onCapture(useActionSheetMenu().actions.closeCurrent)
      return null
    }

    function InlineDrawerSubContent({
      onCaptureKeyDown,
      ...props
    }: React.ComponentProps<typeof ActionSheetDrawerSubContent> & {
      readonly onCaptureKeyDown: (
        handler: ((event: unknown) => void) | null,
      ) => void
    }) {
      const shell = ActionSheetDrawerSubContent(props) as {
        readonly props?: {
          readonly children?: {
            readonly props?: {
              readonly children?: {
                readonly props?: {
                  readonly onKeyDown?: (event: unknown) => void
                }
              }
            }
          }
        }
      } | null
      const menuProvider = shell?.props?.children
      const panel = menuProvider?.props?.children
      onCaptureKeyDown(panel?.props?.onKeyDown ?? null)
      return (menuProvider as React.ReactNode) ?? null
    }

    renderToString(
      <ActionSheetMenuProvider
        surface="drawer"
        edge="bottom"
        open
        closeParentOnEsc
        closeAll={closeAll}
      >
        <ActionSheetDrawerSub
          id="sub-esc"
          defaultOpen
          onOpenChange={subOnOpenChange}
        >
          <InlineDrawerSubContent
            onCaptureKeyDown={(handler) => {
              captured.panelOnKeyDown = handler
            }}
          >
            <SubMenuCapture
              onCapture={(closeCurrent) => {
                captured.closeCurrent = closeCurrent
              }}
            />
          </InlineDrawerSubContent>
        </ActionSheetDrawerSub>
      </ActionSheetMenuProvider>,
    )

    expect(captured.closeCurrent).not.toBeNull()
    expect(captured.panelOnKeyDown).not.toBeNull()

    // 1. Child Escape veto stops parent closeAll from ever running (astra:F6)
    subOnOpenChange.mockImplementationOnce(
      (_open: boolean, details: { cancel(): void }) => {
        details.cancel()
      },
    )
    const childVetoedEscape = createActionSheetChangeEventDetails({
      reason: "escape-key",
    })
    captured.closeCurrent!(childVetoedEscape)
    expect(subOnOpenChange).toHaveBeenCalledTimes(1)
    expect(childVetoedEscape.isCanceled).toBe(true)
    expect(closeAll).not.toHaveBeenCalled()

    // 2. When child allows Escape, parent closeAll veto cancels eventDetails atomically
    subOnOpenChange.mockClear()
    const parentVetoedEscape = createActionSheetChangeEventDetails({
      reason: "escape-key",
    })
    captured.closeCurrent!(parentVetoedEscape)
    expect(subOnOpenChange).toHaveBeenCalledTimes(1)
    expect(closeAll).toHaveBeenCalledTimes(1)
    expect(parentVetoedEscape.isCanceled).toBe(true)

    // 3. When both child and parent allow closeAll, Escape completes cleanly
    subOnOpenChange.mockClear()
    closeAll.mockClear()
    closeAll.mockReturnValueOnce(true)
    const allowedEscape = createActionSheetChangeEventDetails({
      reason: "escape-key",
    })
    captured.closeCurrent!(allowedEscape)
    expect(subOnOpenChange).toHaveBeenCalledTimes(1)
    expect(subOnOpenChange).toHaveBeenCalledWith(false, allowedEscape)
    expect(closeAll).toHaveBeenCalledTimes(1)
    expect(allowedEscape.isCanceled).toBe(false)

    // 4. ArrowLeft inside submenu under closeParentOnEsc pops only 1 level with non-escape reason ("none") and NEVER calls closeAll
    closeAll.mockClear()
    subOnOpenChange.mockClear()

    class FakeNode {}
    vi.stubGlobal("Node", FakeNode)
    try {
      const targetNode = new FakeNode()
      const currentTarget = {
        contains: (node: unknown) => node === targetNode,
        closest: () => null,
      }
      const preventDefault = vi.fn()
      const stopPropagation = vi.fn()

      captured.panelOnKeyDown!({
        key: "ArrowLeft",
        defaultPrevented: false,
        target: targetNode,
        currentTarget,
        nativeEvent: new Event("keydown"),
        preventDefault,
        stopPropagation,
      })

      expect(preventDefault).toHaveBeenCalledTimes(1)
      expect(stopPropagation).toHaveBeenCalledTimes(1)
      expect(closeAll).not.toHaveBeenCalled()
      expect(subOnOpenChange).toHaveBeenCalledTimes(1)
      const [nextOpen, arrowDetails] = subOnOpenChange.mock.calls[0] as [
        boolean,
        ReturnType<typeof createActionSheetChangeEventDetails>,
      ]
      expect(nextOpen).toBe(false)
      expect(arrowDetails.reason).toBe("none")
      expect(arrowDetails.isCanceled).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("isolates store-tagged DrilldownRootHeadingContext across nested DrilldownStoreContext boundaries", () => {
    const innerStore = createDrilldownStore()

    const html = renderToString(
      <DrilldownProvider
        controlledSectionId="outer-facet"
        hasRootHeading={false}
      >
        <DrilldownSubHeader surface="sheet" title="Outer Submenu" />
        <DrilldownStoreContext value={innerStore}>
          <DrilldownSubHeader surface="sheet" title="Inner Menu Sheet" />
        </DrilldownStoreContext>
      </DrilldownProvider>,
    )

    // Outer provider hasRootHeading={false} applies h2 to its own sub-header
    expect(html).toMatch(
      /<h2 [^>]*data-slot="drilldown-sub-title"[^>]*>Outer Submenu<\/h2>/,
    )
    // Nested inner store must ignore outer provider's DrilldownRootHeadingContext and render h3
    expect(html).toMatch(
      /<h3 [^>]*data-slot="drilldown-sub-title"[^>]*>Inner Menu Sheet<\/h3>/,
    )
  })

  it("routes Sheet Escape through the active drilldown entry even when root closeParentOnEsc={true} so sub closeParentOnEsc={false} overrides work and uncontrolled Sheet parent veto aborts pop atomically (astra:F7 / neon:F2)", () => {
    const rootOnOpenChange = vi.fn()
    const drilldownStore = createDrilldownStore()
    const subOnOpenChange = vi.fn()
    let capturedController: ReturnType<typeof useDrilldownController> | null =
      null

    function SheetHandlerProbe({
      onCapture,
    }: {
      readonly onCapture: (
        controller: ReturnType<typeof useDrilldownController>,
      ) => void
    }) {
      const controller = useDrilldownController()
      controller.bind({
        getDepth: () => drilldownStore.getSnapshot().depth,
        pop: drilldownStore.actions.pop,
        reset: drilldownStore.actions.reset,
      })
      onCapture(controller)
      return null
    }

    renderToString(
      <SheetHandlerProbe
        onCapture={(controller) => {
          capturedController = controller
        }}
      />,
    )

    // Push an active submenu entry representing sub override closeParentOnEsc={false}
    drilldownStore.actions.push({
      id: "sub-override-false",
      title: "Override False",
      onBeforeClose: (details) => {
        subOnOpenChange(false, details)
      },
    })
    expect(drilldownStore.getSnapshot().depth).toBe(1)

    // Pressing Escape on Sheet MUST route through active drilldown entry (popping sub only),
    // NOT short-circuit to closing the root Sheet!
    const escDetails = createActionSheetChangeEventDetails({
      reason: "escape-key",
    })
    capturedController!.handleSheetOpenChange(
      false,
      escDetails,
      rootOnOpenChange,
    )
    expect(escDetails.isCanceled).toBe(true)
    expect(rootOnOpenChange).not.toHaveBeenCalled()
    expect(subOnOpenChange).toHaveBeenCalledTimes(1)
    expect(drilldownStore.getSnapshot().depth).toBe(0)

    // Now test uncontrolled ActionSheetSheetSub on Sheet with closeParentOnEsc={true}:
    // (a) child veto skips closeAll and preserves depth=1
    // (b) parent closeAll veto aborts pop BEFORE committing internalPath (depth stays 1)
    // (c) parent closeAll allowing + synchronously resetting drilldown does not resurrect depth
    const sheetStore = createDrilldownStore()
    const closeAll = vi.fn(() => false)
    const subOpenChangeSpy = vi.fn()
    let capturedSubTriggerClick:
      ((event: Record<string, unknown>) => void) | null = null

    renderToString(
      <ActionSheetMenuProvider
        surface="sheet"
        edge="right"
        open
        closeParentOnEsc
        closeAll={closeAll}
      >
        <DrilldownStoreContext value={sheetStore}>
          <ActionSheetSheetSub
            id="sheet-sub-esc"
            onOpenChange={subOpenChangeSpy}
            closeParentOnEsc
          >
            <ActionSheetSheetSubTrigger
              render={(triggerProps) => {
                capturedSubTriggerClick = triggerProps.onClick as unknown as (
                  event: Record<string, unknown>,
                ) => void
                return <button {...triggerProps} />
              }}
            >
              Sub
            </ActionSheetSheetSubTrigger>
          </ActionSheetSheetSub>
        </DrilldownStoreContext>
      </ActionSheetMenuProvider>,
    )

    // Open the submenu via Sheet trigger click
    class LocalNode {}
    vi.stubGlobal("Node", LocalNode)
    try {
      const triggerNode = new LocalNode()
      capturedSubTriggerClick!({
        defaultPrevented: false,
        target: triggerNode,
        currentTarget: {
          contains: (n: unknown) => n === triggerNode,
          textContent: "Sub",
        },
        nativeEvent: new Event("click"),
        preventBaseUIHandler: () => {},
        preventDefault: () => {},
        stopPropagation: () => {},
      })
    } finally {
      vi.unstubAllGlobals()
    }
    expect(sheetStore.getSnapshot().depth).toBe(1)

    // (a) Child veto prevents closeAll and keeps depth === 1
    subOpenChangeSpy.mockClear()
    subOpenChangeSpy.mockImplementationOnce(
      (_open: boolean, details: { cancel(): void }) => {
        details.cancel()
      },
    )
    const childVetoDetails = createActionSheetChangeEventDetails({
      reason: "escape-key",
    })
    expect(sheetStore.actions.pop(childVetoDetails)).toBe(false)
    expect(closeAll).not.toHaveBeenCalled()
    expect(sheetStore.getSnapshot().depth).toBe(1)

    // (b) Parent veto (closeAll returns false) MUST abort pop atomically (depth stays 1!)
    subOpenChangeSpy.mockClear()
    const parentVetoDetails = createActionSheetChangeEventDetails({
      reason: "escape-key",
    })
    expect(sheetStore.actions.pop(parentVetoDetails)).toBe(false)
    expect(closeAll).toHaveBeenCalledTimes(1)
    expect(parentVetoDetails.isCanceled).toBe(true)
    expect(sheetStore.getSnapshot().depth).toBe(1)

    // (c) Parent allows and synchronously resets drilldown -> no duplicate sub onOpenChange and depth === 0
    subOpenChangeSpy.mockClear()
    closeAll.mockImplementationOnce(() => {
      sheetStore.actions.reset(
        createActionSheetChangeEventDetails({ reason: "imperative-action" }),
      )
      return true
    })
    const allowDetails = createActionSheetChangeEventDetails({
      reason: "escape-key",
    })
    expect(sheetStore.actions.pop(allowDetails)).toBe(true)
    expect(subOpenChangeSpy).toHaveBeenCalledTimes(1)
    expect(sheetStore.getSnapshot().depth).toBe(0)
  })

  it("excludes [inert] ancestors and :disabled items from getEnabledMenuItems (astra:F12)", () => {
    function makeFakeItem(options: {
      readonly id: string
      readonly menu: unknown
      readonly hidden?: boolean
      readonly inert?: boolean
      readonly disabledAttr?: boolean
      readonly matchesDisabled?: boolean
    }) {
      return {
        dataset: { actionSheetItemId: options.id },
        closest(selector: string) {
          if (selector === '[role="menu"]') return options.menu
          if (selector === "[hidden]") return options.hidden ? {} : null
          if (selector === "[inert]") return options.inert ? {} : null
          return null
        },
        hasAttribute(attr: string) {
          if (attr === "disabled") return Boolean(options.disabledAttr)
          return false
        },
        getAttribute() {
          return null
        },
        matches(selector: string) {
          return selector === ":disabled" && Boolean(options.matchesDisabled)
        },
      }
    }

    const menu: Record<string, unknown> = {}
    const inertRow = makeFakeItem({ id: "inert-row", menu, inert: true })
    const hiddenRow = makeFakeItem({ id: "hidden-row", menu, hidden: true })
    const fieldsetDisabledRow = makeFakeItem({
      id: "fieldset-disabled",
      menu,
      matchesDisabled: true,
    })
    const usableRow = makeFakeItem({ id: "usable-row", menu })
    menu.querySelectorAll = () => [
      inertRow,
      hiddenRow,
      fieldsetDisabledRow,
      usableRow,
    ]

    const enabled = getEnabledMenuItems(menu as unknown as HTMLElement)
    expect(enabled).toEqual([usableRow])
  })

  it("memoizes ancestor getComputedStyle checks per getEnabledMenuItems call in O(N + uniqueAncestors) (#4)", () => {
    const computedStyleCounts = new Map<unknown, number>()
    const styles = new Map<unknown, { display: string; visibility: string }>()
    const ownerDoc = {
      defaultView: {
        getComputedStyle(node: unknown) {
          computedStyleCounts.set(
            node,
            (computedStyleCounts.get(node) ?? 0) + 1,
          )
          return styles.get(node) ?? { display: "block", visibility: "visible" }
        },
      },
    }

    const menu: Record<string, unknown> = {
      ownerDocument: ownerDoc,
      parentElement: null,
    }
    const makeContainer = (
      parentElement: unknown,
      style?: { display: string; visibility: string },
    ) => {
      const node = { ownerDocument: ownerDoc, parentElement }
      if (style !== undefined) {
        styles.set(node, style)
      }
      return node
    }
    const makeItem = (
      id: string,
      parentElement: unknown,
      style?: { display: string; visibility: string },
    ) => {
      const node = {
        dataset: { actionSheetItemId: id },
        ownerDocument: ownerDoc,
        parentElement,
        closest(selector: string) {
          return selector === '[role="menu"]' ? menu : null
        },
        hasAttribute() {
          return false
        },
        getAttribute() {
          return null
        },
        matches() {
          return false
        },
      }
      if (style !== undefined) {
        styles.set(node, style)
      }
      return node
    }

    const visibleSection = makeContainer(menu)
    const visibleGroup = makeContainer(visibleSection)
    const item1 = makeItem("item-1", visibleGroup)
    const item2 = makeItem("item-2", visibleGroup)
    const item3 = makeItem("item-3", visibleGroup)
    const hiddenItem = makeItem("item-hidden", visibleGroup, {
      display: "block",
      visibility: "hidden",
    })

    const hiddenSection = makeContainer(menu, {
      display: "none",
      visibility: "visible",
    })
    const hiddenGroup = makeContainer(hiddenSection)
    const hiddenChild1 = makeItem("hidden-child-1", hiddenGroup)
    const hiddenChild2 = makeItem("hidden-child-2", hiddenGroup)

    menu.querySelectorAll = () => [
      hiddenItem,
      item1,
      item2,
      item3,
      hiddenChild1,
      hiddenChild2,
    ]

    const enabled = getEnabledMenuItems(menu as unknown as HTMLElement)
    expect(enabled).toEqual([item1, item2, item3])
    expect(computedStyleCounts.get(visibleGroup)).toBe(1)
    expect(computedStyleCounts.get(visibleSection)).toBe(1)
    expect(computedStyleCounts.get(hiddenGroup)).toBe(1)
    expect(computedStyleCounts.get(hiddenSection)).toBe(1)
  })

  it("accepts same-origin iframe DOM realm targets in ActionSheetList and ActionSheetItem handlers (astra:F13)", () => {
    class IframeNode {
      ownerDocument: IframeDoc
      parentElement: IframeElement | null = null
      constructor(doc: IframeDoc) {
        this.ownerDocument = doc
      }
      contains(other: unknown): boolean {
        let cur = other as IframeNode | null
        while (cur !== null && cur !== undefined) {
          if (cur === this) return true
          cur = cur.parentElement ?? null
        }
        return false
      }
    }
    function findIframeAncestor(
      start: IframeElement,
      role: string,
    ): IframeElement | null {
      let cur: IframeElement | null = start
      while (cur !== null) {
        if (cur.role === role) return cur
        cur = cur.parentElement
      }
      return null
    }
    class IframeElement extends IframeNode {
      readonly role: string | null
      readonly dataset: Record<string, string>
      readonly focusCalls: number[] = []
      constructor(doc: IframeDoc, role: string | null, itemId?: string) {
        super(doc)
        this.role = role
        this.dataset = itemId ? { actionSheetItemId: itemId } : {}
      }
      closest(selector: string): IframeElement | null {
        if (selector === '[role="menu"]') {
          return findIframeAncestor(this, "menu")
        }
        if (selector.includes('role="menuitem"')) {
          return findIframeAncestor(this, "menuitem")
        }
        return null
      }
      hasAttribute(): boolean {
        return false
      }
      getAttribute(): string | null {
        return null
      }
      focus(): void {
        this.focusCalls.push(1)
        this.ownerDocument.activeElement = this
      }
    }
    class IframeHTMLElement extends IframeElement {}
    class IframeDoc {
      readonly defaultView = {
        Node: IframeNode,
        Element: IframeElement,
        HTMLElement: IframeHTMLElement,
      }
      activeElement: IframeHTMLElement | null = null
    }

    function CaptureRuntime({
      onCapture,
    }: {
      readonly onCapture: (runtime: ActionSheetListRuntime | null) => void
    }) {
      onCapture(use(ActionSheetListRuntimeContext))
      return null
    }

    function CaptureList({
      onCapture,
      children,
    }: {
      readonly onCapture: (
        ref: ((node: HTMLDivElement | null) => void) | null,
        onKeyDown:
          ((event: React.KeyboardEvent<HTMLDivElement>) => void) | null,
      ) => void
      readonly children: React.ReactNode
    }) {
      const tree = ActionSheetList({
        children,
      }) as {
        readonly props?: {
          readonly children?: {
            readonly props?: {
              readonly children?: {
                readonly props?: {
                  readonly ref?: (node: HTMLDivElement | null) => void
                  readonly onKeyDown?: (
                    event: React.KeyboardEvent<HTMLDivElement>,
                  ) => void
                }
              }
            }
          }
        }
      }
      const divProps = tree.props?.children?.props?.children?.props
      onCapture(divProps?.ref ?? null, divProps?.onKeyDown ?? null)
      return tree as React.ReactNode
    }

    // Parent realm has DISTINCT document and Node/Element/HTMLElement constructors
    class ParentNode {}
    class ParentElement extends ParentNode {}
    class ParentHTMLElement extends ParentElement {}
    vi.stubGlobal("document", { activeElement: null })
    vi.stubGlobal("Node", ParentNode)
    vi.stubGlobal("Element", ParentElement)
    vi.stubGlobal("HTMLElement", ParentHTMLElement)

    try {
      const iframeDoc = new IframeDoc()
      const menuEl = new IframeHTMLElement(iframeDoc, "menu")
      const row1 = new IframeHTMLElement(iframeDoc, "menuitem", "row-1")
      const row2 = new IframeHTMLElement(iframeDoc, "menuitem", "row-2")
      row1.parentElement = menuEl
      row2.parentElement = menuEl
      ;(
        menuEl as unknown as { querySelectorAll: () => unknown[] }
      ).querySelectorAll = () => [row1, row2]
      iframeDoc.activeElement = row1

      let capturedRuntime: ActionSheetListRuntime | null = null
      let capturedListRef: ((node: HTMLDivElement | null) => void) | null = null
      let capturedListKeyDown:
        ((event: React.KeyboardEvent<HTMLDivElement>) => void) | null = null

      const consumerClick = vi.fn()
      let capturedItemOnClick:
        ((event: Record<string, unknown>) => void) | null = null

      renderToString(
        <>
          <CaptureList
            onCapture={(ref, onKeyDown) => {
              capturedListRef = ref
              capturedListKeyDown = onKeyDown
            }}
          >
            <CaptureRuntime
              onCapture={(runtime) => {
                capturedRuntime = runtime
              }}
            />
          </CaptureList>
          <ActionSheetItem
            onClick={consumerClick}
            render={(itemProps) => {
              capturedItemOnClick = itemProps.onClick as unknown as (
                event: Record<string, unknown>,
              ) => void
              return <button {...itemProps} />
            }}
          >
            Iframe Row
          </ActionSheetItem>
        </>,
      )

      // Attach iframe menu element to ActionSheetList ref
      expect(capturedListRef).toBeTypeOf("function")
      expect(capturedListKeyDown).toBeTypeOf("function")
      capturedListRef!(menuEl as unknown as HTMLDivElement)
      expect(capturedRuntime!.getListElement()).toBe(menuEl)

      // 1. ArrowDown from iframe row1 MUST move focus to iframe row2
      const preventDefault = vi.fn()
      capturedListKeyDown!({
        key: "ArrowDown",
        defaultPrevented: false,
        target: row1,
        currentTarget: menuEl,
        nativeEvent: { isComposing: false },
        keyCode: 40,
        preventDefault,
      } as unknown as React.KeyboardEvent<HTMLDivElement>)
      expect(preventDefault).toHaveBeenCalledTimes(1)
      expect(row2.focusCalls).toHaveLength(1)
      expect(capturedRuntime!.rovingStore.getActiveId()).toBe("row-2")

      // 2. Click on iframe row MUST invoke consumer onClick instead of rejecting iframe target
      const preventBaseUIHandler = vi.fn()
      capturedItemOnClick!({
        target: row1,
        currentTarget: row1,
        defaultPrevented: false,
        preventDefault: () => {},
        stopPropagation: () => {},
        preventBaseUIHandler,
      })
      expect(preventBaseUIHandler).not.toHaveBeenCalled()
      expect(consumerClick).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("arms controlled Sheet ActionSheetSub closeParentOnEsc before onOpenChange and clears on cancel/ignore (astra:F7)", () => {
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextFrameId++
        queuedFrames.set(id, cb)
        return id
      }),
    )
    vi.stubGlobal(
      "cancelAnimationFrame",
      vi.fn((id: number) => {
        queuedFrames.delete(id)
      }),
    )

    try {
      const sheetStore = createDrilldownStore({ initialSectionId: "ctrl-sub" })
      const closeAll = vi.fn(() => true)
      const subOnOpenChange = vi.fn()
      let capturedCloseCurrent:
        | ((
            eventDetails?: ReturnType<
              typeof createActionSheetChangeEventDetails
            >,
          ) => void)
        | null = null

      function CaptureControlledSub({
        onCapture,
      }: {
        readonly onCapture: (
          closeCurrent: (
            eventDetails?: ReturnType<
              typeof createActionSheetChangeEventDetails
            >,
          ) => void,
        ) => void
      }) {
        onCapture(useActionSheetMenu().actions.closeCurrent)
        return null
      }

      const fakeSlot = { nodeType: 1 } as unknown as HTMLDivElement
      const cachedServerSnap = {
        ...sheetStore.getServerSnapshot(),
        slotElement: fakeSlot,
      }
      const slottedStore = {
        ...sheetStore,
        getSnapshot: () => cachedServerSnap,
        getServerSnapshot: () => cachedServerSnap,
      }

      function InlineSheetSubContent(
        props: React.ComponentProps<typeof ActionSheetSheetSubContent>,
      ) {
        const rendered = ActionSheetSheetSubContent(props) as {
          readonly children?: React.ReactNode
          readonly props?: { readonly children?: React.ReactNode }
        } | null
        return rendered?.children ?? rendered?.props?.children ?? null
      }

      renderToString(
        <ActionSheetMenuProvider
          surface="sheet"
          edge="right"
          open
          closeParentOnEsc={false}
          closeAll={closeAll}
        >
          <DrilldownStoreContext value={slottedStore}>
            <ActionSheetSheetSub
              id="ctrl-sub"
              open={true}
              onOpenChange={subOnOpenChange}
              closeParentOnEsc={true}
            >
              <InlineSheetSubContent>
                <CaptureControlledSub
                  onCapture={(closeCurrent) => {
                    capturedCloseCurrent = closeCurrent
                  }}
                />
              </InlineSheetSubContent>
            </ActionSheetSheetSub>
          </DrilldownStoreContext>
        </ActionSheetMenuProvider>,
      )

      // 1. Escape on controlled Sheet sub arms deferred parent close BEFORE onOpenChange runs
      let armedDuringNotify = false
      subOnOpenChange.mockImplementationOnce(() => {
        armedDuringNotify = queuedFrames.size === 1
      })
      capturedCloseCurrent!(
        createActionSheetChangeEventDetails({ reason: "escape-key" }),
      )
      expect(armedDuringNotify).toBe(true)
      expect(closeAll).not.toHaveBeenCalled()

      // 2. If controlled sub vetoes Escape, armed closeAll intent is cleared immediately
      subOnOpenChange.mockImplementationOnce(
        (_open: boolean, details: { cancel(): void }) => {
          expect(queuedFrames.size).toBe(1)
          details.cancel()
        },
      )
      capturedCloseCurrent!(
        createActionSheetChangeEventDetails({ reason: "escape-key" }),
      )
      expect(queuedFrames.size).toBe(0)
      expect(closeAll).not.toHaveBeenCalled()

      // 3. Non-escape close (e.g. Back / ArrowLeft) never arms parent closeAll
      subOnOpenChange.mockImplementationOnce(() => {
        expect(queuedFrames.size).toBe(0)
      })
      capturedCloseCurrent!(
        createActionSheetChangeEventDetails({ reason: "close-press" }),
      )
      expect(queuedFrames.size).toBe(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("clears stale imperative aria-labelledby on ActionSheetList when aria-label transitions undefined -> string (neon:F4)", () => {
    const createAttrHost = () => {
      const attrs = new Map<string, string>()
      return {
        attrs,
        setAttribute(name: string, value: string) {
          attrs.set(name, value)
        },
        removeAttribute(name: string) {
          attrs.delete(name)
        },
        getAttribute(name: string) {
          return attrs.get(name) ?? null
        },
      }
    }

    const popup = createAttrHost()
    const list = createAttrHost()

    // 1. Mount with undefined aria-label / aria-labelledby and mounted title -> imperative aria-labelledby
    syncActionSheetTitleAria({
      popup: popup as unknown as HTMLElement,
      list: list as unknown as HTMLElement,
      hasMountedTitle: true,
      titleId: "sheet-title-1",
      ariaLabel: undefined,
      ariaLabelledBy: undefined,
      fallbackAriaLabel: "Actions",
    })
    expect(list.getAttribute("aria-labelledby")).toBe("sheet-title-1")
    expect(list.getAttribute("aria-label")).toBeNull()

    // 2. Transition aria-label undefined -> "Custom Actions" while title stays mounted -> removes stale aria-labelledby!
    list.setAttribute("aria-label", "Custom Actions")
    syncActionSheetTitleAria({
      popup: popup as unknown as HTMLElement,
      list: list as unknown as HTMLElement,
      hasMountedTitle: true,
      titleId: "sheet-title-1",
      ariaLabel: "Custom Actions",
      ariaLabelledBy: undefined,
      fallbackAriaLabel: "Actions",
    })
    expect(list.getAttribute("aria-labelledby")).toBeNull()
    expect(list.getAttribute("aria-label")).toBe("Custom Actions")

    // 3. Explicit aria-labelledby is preserved untouched
    list.setAttribute("aria-labelledby", "external-heading")
    syncActionSheetTitleAria({
      popup: popup as unknown as HTMLElement,
      list: list as unknown as HTMLElement,
      hasMountedTitle: true,
      titleId: "sheet-title-1",
      ariaLabel: "Custom Actions",
      ariaLabelledBy: "external-heading",
      fallbackAriaLabel: "Actions",
    })
    expect(list.getAttribute("aria-labelledby")).toBe("external-heading")

    // 4. Transitioning aria-label back to undefined restores title aria-labelledby
    syncActionSheetTitleAria({
      popup: popup as unknown as HTMLElement,
      list: list as unknown as HTMLElement,
      hasMountedTitle: true,
      titleId: "sheet-title-1",
      ariaLabel: undefined,
      ariaLabelledBy: undefined,
      fallbackAriaLabel: "Actions",
    })
    expect(list.getAttribute("aria-labelledby")).toBe("sheet-title-1")
    expect(list.getAttribute("aria-label")).toBeNull()
  })
})

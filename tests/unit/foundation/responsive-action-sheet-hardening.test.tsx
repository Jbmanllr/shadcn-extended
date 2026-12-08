import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Button as ButtonPrimitive } from "@base-ui/react/button"

import { Button } from "@/components/ui/button"
import {
  ResponsiveActionBarOverflowCheckboxItem,
  ResponsiveActionBarOverflowGroup,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowLabel,
  ResponsiveActionBarOverflowRadioGroup,
  ResponsiveActionBarOverflowRadioItem,
  ResponsiveActionBarOverflowSeparator,
  ResponsiveActionBarOverflowShortcut,
  ResponsiveActionBarOverflowSub,
  ResponsiveActionBarOverflowSubContent,
  ResponsiveActionBarOverflowSubTrigger,
} from "@/components/ui/responsive-action-bar"
import {
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetList,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveAdaptedMenuRoot,
  ResponsiveMenuProvider,
  resolveNativeButton,
  useResponsiveMenu,
} from "@/components/ui/responsive-action-sheet"
import { ResponsiveAdaptedMenuRoot as CoreResponsiveAdaptedMenuRoot } from "@/components/ui/responsive-action-sheet-core"
import { Drawer } from "@/components/ui/drawer"
import { Sheet } from "@/components/ui/sheet"
import {
  OverlaySlotsProvider,
  ResponsiveOverlayCloseButton,
  createOverlayChangeEventDetails,
  resolveOverlayShowCloseButton,
} from "@/components/ui/responsive-overlay"
import {
  ResponsiveContextMenuCheckboxItem,
  ResponsiveContextMenuClose,
  ResponsiveContextMenuDescription,
  ResponsiveContextMenuFooter,
  ResponsiveContextMenuGroup,
  ResponsiveContextMenuHeader,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuLabel,
  ResponsiveContextMenuPortal,
  ResponsiveContextMenuRadioGroup,
  ResponsiveContextMenuRadioItem,
  ResponsiveContextMenuSeparator,
  ResponsiveContextMenuShortcut,
  ResponsiveContextMenuSub,
  ResponsiveContextMenuSubContent,
  ResponsiveContextMenuSubTrigger,
  ResponsiveContextMenuTitle,
} from "@/components/ui/responsive-context-menu"
import {
  DrilldownHostContext,
  DrilldownProvider,
  DrilldownStoreContext,
  DrilldownSubHeader,
  createDrilldownHostAdapter,
  createDrilldownStore,
  useOptionalDrilldownHost,
  useOptionalDrilldownStore,
  type DrilldownHost,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsiveDropdownMenuCheckboxItem,
  ResponsiveDropdownMenuClose,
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
} from "@/components/ui/responsive-dropdown-menu"
import * as MenuPartsModule from "@/components/ui/responsive-menu-parts"
import {
  NativeMenuContentSurface,
  createResponsiveMenuCheckboxItem,
  createResponsiveMenuClose,
  createResponsiveMenuDescription,
  createResponsiveMenuFooter,
  createResponsiveMenuGroup,
  createResponsiveMenuHeader,
  createResponsiveMenuItem,
  createResponsiveMenuLabel,
  createResponsiveMenuPortal,
  createResponsiveMenuRadioGroup,
  createResponsiveMenuRadioItem,
  createResponsiveMenuSeparator,
  createResponsiveMenuShortcut,
  createResponsiveMenuSub,
  createResponsiveMenuSubContent,
  createResponsiveMenuSubTrigger,
  createResponsiveMenuTitle,
} from "@/components/ui/responsive-menu-parts"
import {
  ResponsiveMenubarCheckboxItem,
  ResponsiveMenubarGroup,
  ResponsiveMenubarItem,
  ResponsiveMenubarLabel,
  ResponsiveMenubarPortal,
  ResponsiveMenubarRadioGroup,
  ResponsiveMenubarRadioItem,
  ResponsiveMenubarSeparator,
  ResponsiveMenubarShortcut,
  ResponsiveMenubarSub,
  ResponsiveMenubarSubContent,
  ResponsiveMenubarSubTrigger,
} from "@/components/ui/responsive-menubar"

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
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <DrilldownProvider>
          <ActionSheetList aria-label="Button render parity">
            <ActionSheetItem
              data-testid="stock-button-item"
              render={<Button variant="outline" />}
            >
              Stock Button Item
            </ActionSheetItem>
            <ActionSheetSub id="sub-btn">
              <ActionSheetSubTrigger
                data-testid="stock-button-sub-trigger"
                render={<Button variant="ghost" />}
              >
                More
              </ActionSheetSubTrigger>
            </ActionSheetSub>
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
      </ResponsiveMenuProvider>,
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

  it("applies overscroll-contain in NativeMenuContentSurface, defaults native SubContent side to inline-end, guards Portal against double-portaling, and assigns all 17 displayNames across menu consumers", () => {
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

    expect("createResponsiveMenuParts" in MenuPartsModule).toBe(false)

    const onSubContentRender = vi.fn()
    function StubPart(props: Record<string, unknown>) {
      return (
        <div data-stub="" {...(props.children ? {} : {})}>
          {props.children as React.ReactNode}
        </div>
      )
    }
    function StubSubContent(props: Record<string, unknown>) {
      onSubContentRender(props.side)
      return (
        <div data-side={String(props.side ?? "")}>
          {props.children as React.ReactNode}
        </div>
      )
    }
    type StubPortalProps = {
      readonly children?: React.ReactNode
      readonly container?: unknown
      readonly keepMounted?: boolean
    }

    let isNative = true
    const partConfig = {
      nativeSurface: "dropdown",
      displayNamePrefix: "TestMenu",
      useIsNative: () => isNative,
    } as const
    const parts = {
      Portal: createResponsiveMenuPortal<StubPortalProps>(partConfig),
      Group: createResponsiveMenuGroup(partConfig, StubPart),
      Label: createResponsiveMenuLabel(partConfig, StubPart),
      Item: createResponsiveMenuItem(partConfig, StubPart),
      CheckboxItem: createResponsiveMenuCheckboxItem(partConfig, StubPart),
      RadioGroup: createResponsiveMenuRadioGroup(partConfig, StubPart),
      RadioItem: createResponsiveMenuRadioItem(partConfig, StubPart),
      Separator: createResponsiveMenuSeparator(partConfig, StubPart),
      Shortcut: createResponsiveMenuShortcut(partConfig, StubPart),
      Sub: createResponsiveMenuSub(partConfig, StubPart),
      SubTrigger: createResponsiveMenuSubTrigger(partConfig, StubPart),
      SubContent: createResponsiveMenuSubContent(partConfig, StubSubContent),
      Header: createResponsiveMenuHeader(partConfig),
      Title: createResponsiveMenuTitle(partConfig),
      Description: createResponsiveMenuDescription(partConfig),
      Footer: createResponsiveMenuFooter(partConfig),
      Close: createResponsiveMenuClose(partConfig),
    }

    // Native SubContent defaults side to logical "inline-end"
    const subContentHtml = renderToString(
      <parts.SubContent>
        <span>Sub</span>
      </parts.SubContent>,
    )
    expect(onSubContentRender).toHaveBeenCalledWith("inline-end")
    expect(subContentHtml).toContain('data-side="inline-end"')

    // Portal avoids double-portaling on Native Surface and warns once in dev when unsupported props are passed
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const nativePortalClean = renderToString(
      <parts.Portal>
        <span>Clean</span>
      </parts.Portal>,
    )
    expect(nativePortalClean).toBe("<span>Clean</span>")
    expect(warnSpy).not.toHaveBeenCalled()

    const nativePortalWarn = renderToString(
      <parts.Portal container="body" keepMounted>
        <span>Dropped</span>
      </parts.Portal>,
    )
    expect(nativePortalWarn).toBe("<span>Dropped</span>")
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("container")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("keepMounted")

    // Deduplicated on second render
    renderToString(
      <parts.Portal container="body" keepMounted>
        <span>Dropped again</span>
      </parts.Portal>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Adapted surface also warns when container is dropped
    isNative = false
    renderToString(
      <parts.Portal container="body">
        <span>Adapted</span>
      </parts.Portal>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)

    // All 17 parts carry explicit prefixed displayName across Dropdown, ContextMenu, Menubar, and ActionBar overflow
    const partNames = [
      "Portal",
      "Group",
      "Label",
      "Item",
      "CheckboxItem",
      "RadioGroup",
      "RadioItem",
      "Separator",
      "Shortcut",
      "Sub",
      "SubTrigger",
      "SubContent",
      "Header",
      "Title",
      "Description",
      "Footer",
      "Close",
    ] as const
    for (const partName of partNames) {
      expect((parts[partName] as { displayName?: string }).displayName).toBe(
        `TestMenu${partName}`,
      )
    }

    const dropdownMap: Record<string, { displayName?: string }> = {
      Portal: ResponsiveDropdownMenuPortal,
      Group: ResponsiveDropdownMenuGroup,
      Label: ResponsiveDropdownMenuLabel,
      Item: ResponsiveDropdownMenuItem,
      CheckboxItem: ResponsiveDropdownMenuCheckboxItem,
      RadioGroup: ResponsiveDropdownMenuRadioGroup,
      RadioItem: ResponsiveDropdownMenuRadioItem,
      Separator: ResponsiveDropdownMenuSeparator,
      Shortcut: ResponsiveDropdownMenuShortcut,
      Sub: ResponsiveDropdownMenuSub,
      SubTrigger: ResponsiveDropdownMenuSubTrigger,
      SubContent: ResponsiveDropdownMenuSubContent,
      Header: ResponsiveDropdownMenuHeader,
      Title: ResponsiveDropdownMenuTitle,
      Description: ResponsiveDropdownMenuDescription,
      Footer: ResponsiveDropdownMenuFooter,
      Close: ResponsiveDropdownMenuClose,
    }
    for (const [partName, comp] of Object.entries(dropdownMap)) {
      expect(comp.displayName).toBe(`ResponsiveDropdownMenu${partName}`)
    }

    const contextMap: Record<string, { displayName?: string }> = {
      Portal: ResponsiveContextMenuPortal,
      Group: ResponsiveContextMenuGroup,
      Label: ResponsiveContextMenuLabel,
      Item: ResponsiveContextMenuItem,
      CheckboxItem: ResponsiveContextMenuCheckboxItem,
      RadioGroup: ResponsiveContextMenuRadioGroup,
      RadioItem: ResponsiveContextMenuRadioItem,
      Separator: ResponsiveContextMenuSeparator,
      Shortcut: ResponsiveContextMenuShortcut,
      Sub: ResponsiveContextMenuSub,
      SubTrigger: ResponsiveContextMenuSubTrigger,
      SubContent: ResponsiveContextMenuSubContent,
      Header: ResponsiveContextMenuHeader,
      Title: ResponsiveContextMenuTitle,
      Description: ResponsiveContextMenuDescription,
      Footer: ResponsiveContextMenuFooter,
      Close: ResponsiveContextMenuClose,
    }
    for (const [partName, comp] of Object.entries(contextMap)) {
      expect(comp.displayName).toBe(`ResponsiveContextMenu${partName}`)
    }

    const menubarMap: Record<string, { displayName?: string }> = {
      Portal: ResponsiveMenubarPortal,
      Group: ResponsiveMenubarGroup,
      Label: ResponsiveMenubarLabel,
      Item: ResponsiveMenubarItem,
      CheckboxItem: ResponsiveMenubarCheckboxItem,
      RadioGroup: ResponsiveMenubarRadioGroup,
      RadioItem: ResponsiveMenubarRadioItem,
      Separator: ResponsiveMenubarSeparator,
      Shortcut: ResponsiveMenubarShortcut,
      Sub: ResponsiveMenubarSub,
      SubTrigger: ResponsiveMenubarSubTrigger,
      SubContent: ResponsiveMenubarSubContent,
    }
    for (const [partName, comp] of Object.entries(menubarMap)) {
      expect(comp.displayName).toBe(`ResponsiveMenubar${partName}`)
    }

    const actionBarMap: Record<string, { displayName?: string }> = {
      Group: ResponsiveActionBarOverflowGroup,
      Label: ResponsiveActionBarOverflowLabel,
      Item: ResponsiveActionBarOverflowItem,
      CheckboxItem: ResponsiveActionBarOverflowCheckboxItem,
      RadioGroup: ResponsiveActionBarOverflowRadioGroup,
      RadioItem: ResponsiveActionBarOverflowRadioItem,
      Separator: ResponsiveActionBarOverflowSeparator,
      Shortcut: ResponsiveActionBarOverflowShortcut,
      Sub: ResponsiveActionBarOverflowSub,
      SubTrigger: ResponsiveActionBarOverflowSubTrigger,
      SubContent: ResponsiveActionBarOverflowSubContent,
    }
    for (const [partName, comp] of Object.entries(actionBarMap)) {
      expect(comp.displayName).toBe(`ResponsiveActionBarOverflow${partName}`)
    }
  })

  it("harmonizes showCloseButton defaults (Sheet true, Drawer false), forwards closeIcon, stamps explicit leading/trailing chrome attributes, evaluates Pass-1 function sr-only className, and includes high-contrast keyboard focus ring on rendered ActionSheetRow", () => {
    // 1. Rendered ActionSheetItem carries high-contrast semantic keyboard focus ring (no ring-ring/50)
    const renderedItemHtml = renderToString(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <ActionSheetList aria-label="Row contrast check">
          <ActionSheetItem data-testid="focus-row">Edit</ActionSheetItem>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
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

    // 2. ActionSheetHeader clears close button on Drawer when showCloseButton is true in OverlaySlotsProvider
    const drawerHeaderWithCloseHtml = renderToString(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <OverlaySlotsProvider showCloseButton={true}>
            <ActionSheetHeader data-testid="drawer-hdr">
              <ActionSheetTitle>Drawer Title</ActionSheetTitle>
            </ActionSheetHeader>
          </OverlaySlotsProvider>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    expect(drawerHeaderWithCloseHtml).toContain('data-has-close=""')
    expect(drawerHeaderWithCloseHtml).toContain('data-action-sheet-leading=""')
    expect(drawerHeaderWithCloseHtml).toContain("px-12")

    const drawerHeaderDefaultHtml = renderToString(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <OverlaySlotsProvider showCloseButton={false}>
            <ActionSheetHeader data-testid="drawer-hdr-no-close">
              <ActionSheetTitle>Drawer Title</ActionSheetTitle>
            </ActionSheetHeader>
          </OverlaySlotsProvider>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    expect(drawerHeaderDefaultHtml).not.toContain('data-has-close=""')
    expect(drawerHeaderDefaultHtml).toContain('data-action-sheet-leading=""')

    // 3. Standalone Title / Description with function-form sr-only className omit data-action-sheet-leading on Pass 1 (SSR)
    const srOnlyFnHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <Sheet open>
          {/* eslint-disable-next-line shadcn/require-static-classes */}
          <ActionSheetTitle className={() => "sr-only"}>
            Hidden Title
          </ActionSheetTitle>
          {/* eslint-disable-next-line shadcn/require-static-classes */}
          <ActionSheetDescription className={() => "sr-only"}>
            Hidden Description
          </ActionSheetDescription>
        </Sheet>
      </ResponsiveMenuProvider>,
    )
    expect(srOnlyFnHtml).toContain("sr-only")
    expect(srOnlyFnHtml).not.toContain("data-action-sheet-leading")

    // 4. Standalone visible Title / Description and Footer stamp explicit chrome attributes
    const visibleChromeHtml = renderToString(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetTitle>Visible Title</ActionSheetTitle>
          <ActionSheetFooter>Footer</ActionSheetFooter>
        </Drawer>
      </ResponsiveMenuProvider>,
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
        <ResponsiveOverlayCloseButton
          surface="drawer"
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
            eventDetails?: ReturnType<typeof createOverlayChangeEventDetails>,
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
          eventDetails?: ReturnType<typeof createOverlayChangeEventDetails>,
        ) => void,
      ) => void
    }) {
      onCapture(useResponsiveMenu().actions.closeCurrent)
      return null
    }

    function InlineDrawerSubContent({
      onCaptureKeyDown,
      ...props
    }: React.ComponentProps<typeof ActionSheetSubContent> & {
      readonly onCaptureKeyDown: (
        handler: ((event: unknown) => void) | null,
      ) => void
    }) {
      const shell = ActionSheetSubContent(props) as {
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
      <ResponsiveMenuProvider
        surface="drawer"
        edge="bottom"
        open
        closeParentOnEsc
        closeAll={closeAll}
      >
        <ActionSheetSub id="sub-esc" defaultOpen onOpenChange={subOnOpenChange}>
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
        </ActionSheetSub>
      </ResponsiveMenuProvider>,
    )

    expect(captured.closeCurrent).not.toBeNull()
    expect(captured.panelOnKeyDown).not.toBeNull()

    // 1. Escape on Drawer with closeParentOnEsc checks parent closeAll veto BEFORE exposing uncanceled false to sub onOpenChange
    const vetoedEscape = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    captured.closeCurrent!(vetoedEscape)
    expect(closeAll).toHaveBeenCalledTimes(1)
    expect(vetoedEscape.isCanceled).toBe(true)
    expect(subOnOpenChange).not.toHaveBeenCalled()

    // 2. When parent allows closeAll, Escape notifies sub onOpenChange with uncanceled false
    closeAll.mockReturnValueOnce(true)
    const allowedEscape = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    captured.closeCurrent!(allowedEscape)
    expect(closeAll).toHaveBeenCalledTimes(2)
    expect(allowedEscape.isCanceled).toBe(false)
    expect(subOnOpenChange).toHaveBeenCalledTimes(1)
    expect(subOnOpenChange).toHaveBeenCalledWith(false, allowedEscape)

    // 3. ArrowLeft inside submenu under closeParentOnEsc pops only 1 level with non-escape reason ("none") and NEVER calls closeAll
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
        ReturnType<typeof createOverlayChangeEventDetails>,
      ]
      expect(nextOpen).toBe(false)
      expect(arrowDetails.reason).toBe("none")
      expect(arrowDetails.isCanceled).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("isolates store-tagged DrilldownRootHeadingContext, shadows DrilldownHostContext inside DrilldownProvider, and exposes a pure createDrilldownHostAdapter", () => {
    const innerStore = createDrilldownStore()
    const fakeHost: DrilldownHost = {
      ensureStore: () => innerStore,
    }

    function HostShadowProbe() {
      const host = useOptionalDrilldownHost()
      return <output data-host-shadowed={String(host === null)} />
    }

    const html = renderToString(
      <DrilldownHostContext value={fakeHost}>
        <DrilldownProvider
          controlledSectionId="outer-facet"
          hasRootHeading={false}
        >
          <HostShadowProbe />
          <DrilldownSubHeader surface="sheet" title="Outer Submenu" />
          <DrilldownStoreContext value={innerStore}>
            <DrilldownSubHeader surface="sheet" title="Inner Menu Sheet" />
          </DrilldownStoreContext>
        </DrilldownProvider>
      </DrilldownHostContext>,
    )

    expect(html).toContain('data-host-shadowed="true"')
    // Outer provider hasRootHeading={false} applies h2 to its own sub-header
    expect(html).toMatch(
      /<h2 [^>]*data-slot="drilldown-sub-title"[^>]*>Outer Submenu<\/h2>/,
    )
    // Nested inner store must ignore outer provider's DrilldownRootHeadingContext and render h3
    expect(html).toMatch(
      /<h3 [^>]*data-slot="drilldown-sub-title"[^>]*>Inner Menu Sheet<\/h3>/,
    )

    // createDrilldownHostAdapter wires store + binding cleanly
    const adapter = createDrilldownHostAdapter()
    expect(adapter.binding.getDepth()).toBe(0)
    adapter.store.actions.push({ id: "sub-1", title: "Sub 1" })
    expect(adapter.binding.getDepth()).toBe(1)
    expect(adapter.binding.pop()).toBe(true)
    expect(adapter.binding.getDepth()).toBe(0)
    adapter.store.actions.push({ id: "sub-2", title: "Sub 2" })
    adapter.binding.reset(undefined, { notify: false })
    expect(adapter.binding.getDepth()).toBe(0)
  })

  it("mounts ActionSheetSurfaceContent Sheet branch passively with DrilldownHostContext, treats passive host as Sheet on standalone ActionSheetSub Render 1, and relocates ResponsiveAdaptedMenuRoot to core", () => {
    expect(CoreResponsiveAdaptedMenuRoot).toBe(ResponsiveAdaptedMenuRoot)

    function SheetHostProbe() {
      const host = useOptionalDrilldownHost()
      const store = useOptionalDrilldownStore()
      return (
        <output
          data-has-host={String(host !== null)}
          data-has-store={String(store !== null)}
        />
      )
    }

    function InlineSheetSurfaceContent(
      props: React.ComponentProps<typeof ActionSheetSurfaceContent>,
    ) {
      const slotsProvider = ActionSheetSurfaceContent(props) as {
        readonly props?: {
          readonly children?: {
            readonly props?: {
              readonly children?: React.ReactNode
            }
          }
        }
      }
      return slotsProvider.props?.children?.props?.children ?? null
    }

    const passiveSheetHtml = renderToString(
      <InlineSheetSurfaceContent surface="sheet" open>
        <SheetHostProbe />
        <ActionSheetItem>Flat item</ActionSheetItem>
      </InlineSheetSurfaceContent>,
    )

    expect(passiveSheetHtml).toContain('data-has-host="true"')
    expect(passiveSheetHtml).toContain('data-has-store="false"')
    expect(passiveSheetHtml).toContain('data-slot="drilldown"')
    expect(passiveSheetHtml).toContain('data-depth="0"')
    expect(passiveSheetHtml).toContain('data-slot="drilldown-root"')
    expect(passiveSheetHtml).toContain('data-slot="drilldown-slot"')

    // Standalone ActionSheetSub without ResponsiveMenuProvider detects Sheet on Render 1 when a passive DrilldownHost is present
    const fakeHost: DrilldownHost = {
      ensureStore: () => createDrilldownStore(),
    }
    const standaloneHtml = renderToString(
      <DrilldownHostContext value={fakeHost}>
        <ActionSheetList aria-label="Standalone passive sheet">
          <ActionSheetSub id="standalone-sub" defaultOpen>
            <ActionSheetSubTrigger data-testid="standalone-sub-trigger">
              More
            </ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem>Nested</ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </ActionSheetList>
      </DrilldownHostContext>,
    )
    expect(standaloneHtml).toContain('data-testid="standalone-sub-trigger"')
    // On Drawer it would render DrawerTrigger/DrawerContent; on passive Sheet Render 1 SubContent waits for store activation and returns null
    expect(standaloneHtml).not.toContain('data-slot="action-sheet-sub-panel"')
    expect(standaloneHtml).not.toContain('data-slot="drawer-content"')
  })
})

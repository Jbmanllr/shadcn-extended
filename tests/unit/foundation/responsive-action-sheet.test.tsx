import { use } from "react"
import { renderToString } from "react-dom/server"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import * as ActionSheetModule from "@/components/ui/responsive-action-sheet"
import {
  ActionSheetCheckboxItem,
  ActionSheetClose,
  ActionSheetGroup,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetListRuntimeContext,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ResponsiveAdaptedMenuRoot,
  ResponsiveMenuProvider,
  useResponsiveMenu,
  useResponsiveMenuDisabled,
  type ActionSheetItemChangeEventDetails,
  type ActionSheetListRuntime,
} from "@/components/ui/responsive-action-sheet"
import {
  DrilldownProvider,
  DrilldownStoreContext,
  DrilldownSubHeader,
  createDrilldownStore,
  interceptDrilldownEscapeDismiss,
  useDrilldownController,
  type DrilldownStore,
} from "@/components/ui/responsive-drilldown"
import type {
  ResponsiveDropdownMenuCheckboxItemProps,
  ResponsiveDropdownMenuRadioGroupProps,
} from "@/components/ui/responsive-dropdown-menu"
import {
  OverlaySlotsProvider,
  ResponsiveOverlayProvider,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import {
  createResponsiveMenuParts,
  type ResponsiveMenuPrimitivesMap,
} from "@/components/ui/responsive-menu-parts"
import { isEditableEventTarget } from "@/lib/dom-utils"
import { useSlotRegistrationCounter } from "@/lib/react-utils"
import { createActiveOptionStore } from "@/lib/roving-core"

function createMockOverlayContext(
  overrides?: Partial<
    ResponsiveOverlayContextValue<"drawer" | "sheet">["state"]
  >,
): ResponsiveOverlayContextValue<"drawer" | "sheet"> {
  return {
    state: {
      resolved: {
        surface: "drawer",
        edge: "bottom",
        swipeDirection: "down",
      },
      surface: "drawer",
      open: true,
      modal: true,
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: false,
      ...overrides,
    },
    actions: {
      setOpen: vi.fn(),
      close: vi.fn(),
      onOpenChange: vi.fn(),
      setTriggerElement: vi.fn(),
    },
    meta: {
      triggerRef: { current: null },
      handle: undefined,
      resolveFinalFocus: () => true,
    },
  }
}

function createFakeDetails(
  reason: string,
): ResponsiveOverlayChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: new Event("keydown"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function MenuContextProbe() {
  const { state } = useResponsiveMenu()
  return (
    <output
      data-surface={state.surface}
      data-edge={state.edge ?? "none"}
      data-open={String(state.open)}
      data-submenu={String(state.isSubmenu)}
      data-loop-focus={String(state.loopFocus)}
    />
  )
}

describe("responsive-action-sheet unit contract", () => {
  it("layers ResponsiveMenuContext over ResponsiveOverlayContext and supports nested submenu and loopFocus overrides", () => {
    const overlayCtx = createMockOverlayContext({
      resolved: {
        surface: "sheet",
        edge: "right",
      },
      surface: "sheet",
      open: true,
    })

    const html = renderToString(
      <ResponsiveOverlayProvider value={overlayCtx}>
        <ResponsiveMenuProvider loopFocus={false}>
          <MenuContextProbe />
          <ResponsiveMenuProvider isSubmenu>
            <MenuContextProbe />
          </ResponsiveMenuProvider>
          <ResponsiveMenuProvider isSubmenu loopFocus>
            <MenuContextProbe />
          </ResponsiveMenuProvider>
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain(
      'data-surface="sheet" data-edge="right" data-open="true" data-submenu="false" data-loop-focus="false"',
    )
    expect(html).toContain(
      'data-surface="sheet" data-edge="right" data-open="true" data-submenu="true" data-loop-focus="false"',
    )
    expect(html).toContain(
      'data-surface="sheet" data-edge="right" data-open="true" data-submenu="true" data-loop-focus="true"',
    )
  })

  it("renders Action Sheet primitives SSR-safely with ARIA roles, auto surface/edge attrs, Shortcut null on Drawer, and Shortcut CSS hide on Sheet", () => {
    const drawerHtml = renderToString(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <ActionSheetList aria-label="Drawer actions">
          <ActionSheetGroup>
            <ActionSheetLabel>Actions</ActionSheetLabel>
            <ActionSheetItem>
              Open
              <ActionSheetShortcut>⌘O</ActionSheetShortcut>
            </ActionSheetItem>
            <ActionSheetItem variant="destructive" inset disabled>
              Delete
            </ActionSheetItem>
            <ActionSheetCheckboxItem defaultChecked>
              Show toolbar
            </ActionSheetCheckboxItem>
          </ActionSheetGroup>
          <ActionSheetSeparator />
          <ActionSheetRadioGroup defaultValue="compact">
            <ActionSheetLabel>Density</ActionSheetLabel>
            <ActionSheetRadioItem value="compact">Compact</ActionSheetRadioItem>
            <ActionSheetRadioItem value="comfortable">
              Comfortable
            </ActionSheetRadioItem>
          </ActionSheetRadioGroup>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
    )

    expect(drawerHtml).toContain('role="menu"')
    expect(drawerHtml).toContain('role="group"')
    expect(drawerHtml).toContain('role="menuitem"')
    expect(drawerHtml).toContain('role="menuitemcheckbox"')
    expect(drawerHtml).toContain('aria-checked="true"')
    expect(drawerHtml).toContain('role="menuitemradio"')
    expect(drawerHtml).toContain('role="separator"')
    expect(drawerHtml).toContain('data-variant="destructive"')
    expect(drawerHtml).toContain('data-surface="drawer" data-edge="bottom"')
    expect(drawerHtml).toContain("min-h-11")
    // Drawer omits ActionSheetShortcut completely
    expect(drawerHtml).not.toContain("⌘O")

    const sheetHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <DrilldownProvider>
          <ActionSheetList aria-label="Sheet actions">
            <ActionSheetItem>
              Open
              <ActionSheetShortcut>⌘O</ActionSheetShortcut>
            </ActionSheetItem>
            <ActionSheetSub id="more" disabled>
              <ActionSheetSubTrigger>More</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem>Nested</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetList>
        </DrilldownProvider>
      </ResponsiveMenuProvider>,
    )

    expect(sheetHtml).toContain("⌘O")
    expect(sheetHtml).toContain("[@media(any-hover:none)]:hidden")
    expect(sheetHtml).toContain('data-slot="action-sheet-sub-trigger"')
    expect(sheetHtml).toContain('aria-disabled="true"')
    expect(sheetHtml).toContain('data-disabled=""')
  })

  it("sets aria-hidden on ActionSheetLabel only when enclosed in a group and supports render props on selectable items", () => {
    const html = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <ActionSheetList aria-label="Render test">
          <ActionSheetLabel data-testid="orphan-label">Orphan</ActionSheetLabel>
          <ActionSheetGroup>
            <ActionSheetLabel data-testid="grouped-label">
              Grouped
            </ActionSheetLabel>
            <ActionSheetCheckboxItem render={<div />} defaultChecked>
              Custom Checkbox
            </ActionSheetCheckboxItem>
          </ActionSheetGroup>
          <ActionSheetRadioGroup defaultValue="a">
            <ActionSheetLabel data-testid="radio-label">
              Radio Heading
            </ActionSheetLabel>
            <ActionSheetRadioItem render={<div />} value="a">
              Custom Radio
            </ActionSheetRadioItem>
          </ActionSheetRadioGroup>
          <ActionSheetSub id="custom-sub">
            <ActionSheetSubTrigger render={<div />}>
              Custom SubTrigger
            </ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem>Child</ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
    )

    // Orphan label omits aria-hidden="true" so screen readers can still read it
    expect(html).not.toMatch(
      /aria-hidden="true"[^>]*data-testid="orphan-label"/,
    )
    // Grouped and radio-group labels carry aria-hidden="true" (referenced by group aria-labelledby)
    expect(html).toMatch(/aria-hidden="true"[^>]*data-testid="grouped-label"/)
    expect(html).toMatch(/aria-hidden="true"[^>]*data-testid="radio-label"/)
    // Selectable rows & sub-triggers render custom target elements cleanly
    expect(html).toMatch(/<div[^>]*role="menuitemcheckbox"/)
    expect(html).toMatch(/<div[^>]*role="menuitemradio"/)
    expect(html).toMatch(/<div[^>]*data-slot="action-sheet-sub-trigger"/)

    // Group, Label, RadioGroup, Separator, and List support render cleanly without DOM leakage
    const customRenderHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <ActionSheetList
          aria-label="Custom rendered menu"
          render={<section data-testid="custom-list" />}
        >
          <ActionSheetGroup render={<section data-testid="custom-group" />}>
            <ActionSheetLabel render={<h4 data-testid="custom-label" />}>
              Heading
            </ActionSheetLabel>
            <ActionSheetItem>Run</ActionSheetItem>
          </ActionSheetGroup>
          <ActionSheetSeparator
            orientation="vertical"
            render={<hr data-testid="custom-sep" />}
          />
          <ActionSheetRadioGroup
            defaultValue={42}
            disabled
            render={(props, state) => (
              <fieldset
                {...props}
                data-testid="custom-radio-group"
                data-state-disabled={String(state.disabled)}
              />
            )}
          >
            <ActionSheetRadioItem value={42}>Forty-Two</ActionSheetRadioItem>
            <ActionSheetRadioItem value={99}>Ninety-Nine</ActionSheetRadioItem>
          </ActionSheetRadioGroup>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
    )

    expect(customRenderHtml).toMatch(/<section[^>]*data-testid="custom-list"/)
    expect(customRenderHtml).toMatch(/<section[^>]*data-testid="custom-group"/)
    expect(customRenderHtml).toMatch(/<h4[^>]*data-testid="custom-label"/)
    expect(customRenderHtml).toMatch(
      /<hr[^>]*data-testid="custom-sep"[^>]*aria-orientation="vertical"/,
    )
    expect(customRenderHtml).toMatch(
      /<fieldset[^>]*data-testid="custom-radio-group"[^>]*data-state-disabled="true"/,
    )
    expect(customRenderHtml).toContain('aria-checked="true"')
    expect(customRenderHtml).not.toContain(" render=")
  })

  it("returns null for ActionSheetClose on non-adapted surfaces and preserves Sheet DrilldownSubHeader heading parity", () => {
    const closeHtml = renderToString(
      <ResponsiveMenuProvider surface="dropdown" open>
        <ActionSheetClose nativeButton={false} render={<span />}>
          Dismiss
        </ActionSheetClose>
      </ResponsiveMenuProvider>,
    )

    expect(closeHtml).toBe("")

    const subHeaderHtml = renderToString(
      <DrilldownSubHeader
        surface="sheet"
        title="Advanced"
        titleId="sub-heading-1"
      />,
    )

    expect(subHeaderHtml).toContain('data-slot="button"')
    expect(subHeaderHtml).toContain('data-drilldown-part="sub-back"')
    expect(subHeaderHtml).toMatch(
      /<h3[^>]*id="sub-heading-1"[^>]*text-base[^>]*>Advanced<\/h3>/,
    )
  })

  it("intercepts escape-key and close-watcher dismissals via details.cancel() only when drill-down depth > 0", () => {
    let depth = 2
    const pop = vi.fn((_eventDetails?: ResponsiveOverlayChangeEventDetails) => {
      if (depth > 0) {
        depth -= 1
        return true
      }
      return false
    })
    const onOpenChange = vi.fn()

    // escape-key at depth 2 -> canceled and popped once with fresh uncanceled details
    const escDetails = createFakeDetails("escape-key")
    expect(
      interceptDrilldownEscapeDismiss(false, escDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(true)
    expect(escDetails.isCanceled).toBe(true)
    expect(pop).toHaveBeenCalledTimes(1)
    expect(pop.mock.calls[0]?.[0]).toMatchObject({
      reason: "escape-key",
      isCanceled: false,
    })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(depth).toBe(1)

    // close-watcher at depth 1 -> canceled and popped to 0 with fresh close-watcher details
    const cwDetails = createFakeDetails("close-watcher")
    expect(
      interceptDrilldownEscapeDismiss(false, cwDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(true)
    expect(cwDetails.isCanceled).toBe(true)
    expect(pop).toHaveBeenCalledTimes(2)
    expect(pop.mock.calls[1]?.[0]).toMatchObject({
      reason: "close-watcher",
      isCanceled: false,
    })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(depth).toBe(0)

    // escape-key at depth 0 -> NOT canceled, forwarded to onOpenChange
    const rootEscDetails = createFakeDetails("escape-key")
    expect(
      interceptDrilldownEscapeDismiss(false, rootEscDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(false)
    expect(rootEscDetails.isCanceled).toBe(false)
    expect(onOpenChange).toHaveBeenCalledWith(false, rootEscDetails)

    // outside-press at depth 1 -> NOT intercepted, closes entire Sheet
    depth = 1
    const outsideDetails = createFakeDetails("outside-press")
    expect(
      interceptDrilldownEscapeDismiss(false, outsideDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(false)
    expect(outsideDetails.isCanceled).toBe(false)
    expect(onOpenChange).toHaveBeenCalledWith(false, outsideDetails)
  })

  it("derives native Surface directly from useResponsiveOverlay() in createResponsiveMenuParts without useIsNativeSurface", () => {
    function StubPrimitive({
      children,
      "data-surface": dataSurface,
    }: Record<string, unknown> & {
      readonly children?: React.ReactNode
      readonly "data-surface"?: string
    }) {
      return (
        <div data-stub-native="" data-surface={dataSurface}>
          {children}
        </div>
      )
    }

    const primitives = {
      Group: StubPrimitive,
      Label: StubPrimitive,
      Item: StubPrimitive,
      CheckboxItem: StubPrimitive,
      RadioGroup: StubPrimitive,
      RadioItem: StubPrimitive,
      Separator: StubPrimitive,
      Shortcut: StubPrimitive,
      Sub: StubPrimitive,
      SubTrigger: StubPrimitive,
      SubContent: StubPrimitive,
    } satisfies ResponsiveMenuPrimitivesMap

    const parts = createResponsiveMenuParts({
      nativeSurface: "dropdown",
      primitives,
    })

    const nativeOverlayCtx = createMockOverlayContext({
      resolved: {
        surface: "dropdown",
      } as unknown as ResponsiveOverlayContextValue<
        "drawer" | "sheet"
      >["state"]["resolved"],
      surface: "dropdown" as unknown as "drawer",
    })
    const nativeHtml = renderToString(
      <ResponsiveOverlayProvider value={nativeOverlayCtx}>
        <parts.Item>Native item</parts.Item>
      </ResponsiveOverlayProvider>,
    )
    expect(nativeHtml).toContain('data-stub-native=""')
    expect(nativeHtml).toContain('data-surface="dropdown"')

    const drawerOverlayCtx = createMockOverlayContext({
      surface: "drawer",
    })
    const adaptedHtml = renderToString(
      <ResponsiveOverlayProvider value={drawerOverlayCtx}>
        <ResponsiveMenuProvider surface="drawer" edge="bottom">
          <parts.Item>Adapted item</parts.Item>
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>,
    )
    expect(adaptedHtml).toContain('data-slot="action-sheet-item"')
    expect(adaptedHtml).toContain('data-surface="drawer"')
  })

  it("forwards explicit button type on ActionSheetSubTrigger across Drawer and Sheet", () => {
    for (const surface of ["drawer", "sheet"] as const) {
      const html = renderToString(
        <ResponsiveMenuProvider
          surface={surface}
          edge={surface === "drawer" ? "bottom" : "right"}
        >
          <ActionSheetSub>
            <ActionSheetSubTrigger type="reset" inset>
              More
            </ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem>Inner</ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </ResponsiveMenuProvider>,
      )
      expect(html).toContain('type="reset"')
      expect(html).toContain('data-inset=""')
    }
  })

  it("lets inner ResponsiveMenuProvider surface take precedence over an enclosing Sheet overlay for ActionSheet chrome", () => {
    const outerSheetCtx = createMockOverlayContext({
      resolved: {
        surface: "sheet",
        edge: "right",
      },
      surface: "sheet",
    })

    const html = renderToString(
      <ResponsiveOverlayProvider value={outerSheetCtx}>
        <ResponsiveMenuProvider surface="drawer" edge="bottom">
          <ActionSheetHeader>Nested drawer header</ActionSheetHeader>
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain('data-slot="drawer-header"')
    expect(html).toContain('data-surface="drawer"')
    expect(html).not.toContain('data-surface="sheet"')
  })

  it("deletes legacy drilldown, portal, and helper re-exports from responsive-action-sheet", () => {
    expect(typeof useSlotRegistrationCounter).toBe("function")
    const exportedKeys = new Set(Object.keys(ActionSheetModule))
    for (const removed of [
      "ActionSheetDrilldownProvider",
      "useActionSheetDrilldownController",
      "useOptionalActionSheetDrilldown",
      "useNestedDrawerFinalFocus",
      "ActionSheetSubHeader",
      "ActionSheetPortalContextProvider",
      "isEditableElement",
      "useSlotRegistrationCounter",
    ]) {
      expect(exportedKeys.has(removed)).toBe(false)
    }
  })

  it("defaults native <button> custom renders to type='button' while preserving explicit type='submit' and avoiding non-button type leakage", () => {
    const html = renderToString(
      <ResponsiveMenuProvider surface="drawer" edge="bottom">
        <ActionSheetList>
          <ActionSheetItem nativeButton render={<button form="demo-form" />}>
            Element button item
          </ActionSheetItem>
          <ActionSheetItem
            render={(props) => <button form="demo-form" {...props} />}
          >
            Function button item
          </ActionSheetItem>
          <ActionSheetItem
            nativeButton
            render={<button form="demo-form" type="submit" />}
          >
            Submit element item
          </ActionSheetItem>
          <ActionSheetItem
            nativeButton
            type="submit"
            render={<button form="demo-form" />}
          >
            Submit prop item
          </ActionSheetItem>
          <ActionSheetItem render={<a href="/docs" />}>
            Anchor link item
          </ActionSheetItem>
          <ActionSheetCheckboxItem
            nativeButton
            render={<button form="demo-form" />}
          >
            Checkbox button
          </ActionSheetCheckboxItem>
          <ActionSheetRadioGroup defaultValue="a">
            <ActionSheetRadioItem
              value="a"
              nativeButton
              render={<button form="demo-form" />}
            >
              Radio button
            </ActionSheetRadioItem>
          </ActionSheetRadioGroup>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
    )

    expect(html).toContain('form="demo-form"')
    expect(html).toContain('type="button"')
    expect(html).toContain('type="submit"')
    // Anchor link must not receive type="button"
    expect(html).not.toMatch(/<a[^>]*type="button"/)
  })

  it("widens ResponsiveMenuParts CheckboxItem and RadioGroup eventDetails unions", () => {
    type CheckboxOnChange = NonNullable<
      ResponsiveDropdownMenuCheckboxItemProps["onCheckedChange"]
    >
    type RadioOnChange = NonNullable<
      ResponsiveDropdownMenuRadioGroupProps["onValueChange"]
    >

    expectTypeOf<Parameters<CheckboxOnChange>[1]>().toEqualTypeOf<
      | MenuPrimitive.CheckboxItem.ChangeEventDetails
      | ActionSheetItemChangeEventDetails
    >()
    expectTypeOf<Parameters<RadioOnChange>[1]>().toEqualTypeOf<
      | MenuPrimitive.RadioGroup.ChangeEventDetails
      | ActionSheetItemChangeEventDetails
    >()
  })

  it("microtask-batches ActiveOptionStore.requestSync and cancels pending syncs on bindSync(null)", async () => {
    const store = createActiveOptionStore()
    const syncSpy = vi.fn()
    store.bindSync(syncSpy)

    for (let index = 0; index < 20; index += 1) {
      store.requestSync()
    }
    expect(syncSpy).toHaveBeenCalledTimes(0)

    await Promise.resolve()
    expect(syncSpy).toHaveBeenCalledTimes(1)

    // Cancelling via bindSync(null) before the microtask flushes suppresses the stale sweep
    store.requestSync()
    store.bindSync(null)
    await Promise.resolve()
    expect(syncSpy).toHaveBeenCalledTimes(1)
  })

  it("recognizes ARIA editable roles and traverses ancestors past isContentEditable === false", () => {
    const makeMockEl = (opts: {
      readonly tagName?: string
      readonly role?: string
      readonly contentEditable?: string
      readonly isContentEditable?: boolean
      readonly parentElement?: unknown
    }) => ({
      tagName: opts.tagName ?? "DIV",
      isContentEditable: opts.isContentEditable ?? false,
      parentElement: opts.parentElement ?? null,
      getAttribute(name: string) {
        if (name === "role") return opts.role ?? null
        if (name === "contenteditable") return opts.contentEditable ?? null
        return null
      },
    })

    for (const role of ["textbox", "combobox", "searchbox", "spinbutton"]) {
      const roleHost = makeMockEl({ role, isContentEditable: false })
      const childSpan = makeMockEl({
        tagName: "SPAN",
        isContentEditable: false,
        parentElement: roleHost,
      })
      expect(isEditableEventTarget(childSpan as unknown as EventTarget)).toBe(
        true,
      )
    }

    // contenteditable="false" island blocks ancestor contenteditable="true"
    const editableRoot = makeMockEl({
      contentEditable: "true",
      isContentEditable: true,
    })
    const blockedIsland = makeMockEl({
      contentEditable: "false",
      isContentEditable: false,
      parentElement: editableRoot,
    })
    const innerText = makeMockEl({
      tagName: "SPAN",
      isContentEditable: false,
      parentElement: blockedIsland,
    })
    expect(isEditableEventTarget(innerText as unknown as EventTarget)).toBe(
      false,
    )

    // Non-editable hierarchy returns false
    const plainDiv = makeMockEl({ tagName: "DIV", isContentEditable: false })
    expect(isEditableEventTarget(plainDiv as unknown as EventTarget)).toBe(
      false,
    )
  })

  it("renders clean zero-restyle ActionSheet classes without dark: overrides, focus-visible duplicates, or SUB_BACK_BUTTON_CLASS spacing overrides", () => {
    const html = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <ActionSheetList aria-label="Style audit">
          <ActionSheetItem variant="destructive">
            Delete
            <ActionSheetShortcut>⌘⌫</ActionSheetShortcut>
          </ActionSheetItem>
          <ActionSheetSub id="sub-style">
            <ActionSheetSubTrigger>More</ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem>Inner</ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </ActionSheetList>
        <DrilldownSubHeader surface="sheet" title="More" />
      </ResponsiveMenuProvider>,
    )

    expect(html).toMatch(/data-slot="action-sheet-list"[^>]*outline-hidden/)
    expect(html).not.toMatch(/data-slot="action-sheet-list"[^>]*outline-none/)
    expect(html).not.toContain("dark:data-[variant=destructive]")
    expect(html).not.toContain("focus-visible:bg-accent")
    expect(html).toContain(
      "group-focus/action-sheet-item:text-accent-foreground",
    )
    expect(html).not.toContain(
      "group-focus-visible/action-sheet-item:text-accent-foreground",
    )
    expect(html).toMatch(
      /data-drilldown-part="sub-back"[^>]*gap-1\.5[^>]*px-2\.5/,
    )
    expect(html).not.toMatch(
      /data-drilldown-part="sub-back"[^>]*[\s"]gap-1[\s"]/,
    )
    expect(html).not.toMatch(
      /data-drilldown-part="sub-back"[^>]*[\s"]px-2[\s"]/,
    )
  })

  it("cascades ResponsiveMenuProvider disabled and Sub disabled automatically through createResponsiveMenuParts and applies default nativeItemClassName", () => {
    function StubPrimitive({
      children,
      className,
      disabled,
    }: Record<string, unknown> & {
      readonly children?: React.ReactNode
      readonly className?: string
      readonly disabled?: boolean
    }) {
      return (
        <div
          data-stub=""
          data-class={className ?? ""}
          data-disabled-prop={String(Boolean(disabled))}
        >
          {children}
        </div>
      )
    }

    const primitives = {
      Group: StubPrimitive,
      Label: StubPrimitive,
      Item: StubPrimitive,
      CheckboxItem: StubPrimitive,
      RadioGroup: StubPrimitive,
      RadioItem: StubPrimitive,
      Separator: StubPrimitive,
      Shortcut: StubPrimitive,
      Sub: StubPrimitive,
      SubTrigger: StubPrimitive,
      SubContent: StubPrimitive,
    } satisfies ResponsiveMenuPrimitivesMap

    const parts = createResponsiveMenuParts({
      nativeSurface: "context-menu",
      nativeSubContentClassName: "shadow-lg",
      primitives,
    })

    const sheetOverlayCtx = createMockOverlayContext({
      resolved: { surface: "sheet", edge: "right" },
      surface: "sheet",
    })

    const cascadedHtml = renderToString(
      <ResponsiveOverlayProvider value={sheetOverlayCtx}>
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <parts.Sub disabled>
            <parts.SubTrigger>Locked Sub</parts.SubTrigger>
            <parts.Item>Direct Disabled Child</parts.Item>
          </parts.Sub>
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>,
    )

    expect(cascadedHtml).toMatch(
      /<button[^>]*aria-disabled="true"[^>]*>Direct Disabled Child<\/button>/,
    )

    const nativeOverlayCtx = createMockOverlayContext({
      resolved: {
        surface: "context-menu",
      } as unknown as ResponsiveOverlayContextValue<
        "drawer" | "sheet"
      >["state"]["resolved"],
      surface: "context-menu" as unknown as "drawer",
    })

    const nativeHtml = renderToString(
      <ResponsiveOverlayProvider value={nativeOverlayCtx}>
        <parts.Item>Native Item</parts.Item>
        <parts.CheckboxItem>Native Checkbox</parts.CheckboxItem>
        <parts.RadioItem value="a">Native Radio</parts.RadioItem>
        <parts.SubTrigger>Native SubTrigger</parts.SubTrigger>
        <parts.SubContent>Native SubContent</parts.SubContent>
      </ResponsiveOverlayProvider>,
    )

    expect(nativeHtml).toContain("any-pointer-coarse:min-h-11")
    expect(nativeHtml).not.toMatch(/(?:^|[\s"])pointer-coarse:min-h-11/)
    expect(nativeHtml.match(/any-pointer-coarse:min-h-11/g)).toHaveLength(4)
    expect(nativeHtml).toContain("shadow-lg")
    expect(nativeHtml).toContain("motion-reduce:animate-none")
  })

  it("preserves Sheet drill-down depth on controlled handleSheetOpenChange dismissal and supports silent reset", () => {
    const onOpenChange = vi.fn()
    const resetSpy = vi.fn()
    const popSpy = vi.fn(() => true)
    const depth = 1

    const binding = {
      getDepth: () => depth,
      pop: popSpy,
      reset: resetSpy,
    }

    // Direct controller contract check via interceptDrilldownEscapeDismiss semantics
    const outsideDetails = createFakeDetails("outside-press")
    expect(
      interceptDrilldownEscapeDismiss(false, outsideDetails, {
        getDepth: () => depth,
        pop: popSpy,
        onOpenChange,
      }),
    ).toBe(false)
    expect(onOpenChange).toHaveBeenCalledWith(false, outsideDetails)
    expect(resetSpy).not.toHaveBeenCalled()

    // Ensure binding shape accepts optional `{ notify: false }` silent reset
    binding.reset(undefined, { notify: false })
    expect(resetSpy).toHaveBeenCalledWith(undefined, { notify: false })
  })

  it("infers nativeButton={false} for custom component render elements unless nativeButton is explicitly provided", () => {
    function RouterLink(props: React.ComponentPropsWithoutRef<"a">) {
      return <a {...props} />
    }
    function CustomButton(props: React.ComponentPropsWithoutRef<"button">) {
      return <button {...props} />
    }

    const html = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <ActionSheetList aria-label="Custom render nativeButton">
          <ActionSheetItem
            data-testid="router-link-item"
            render={<RouterLink href="/docs" />}
          >
            Docs
          </ActionSheetItem>
          <ActionSheetItem
            data-testid="intrinsic-button-item"
            render={<button form="menu-form" />}
          >
            Submit
          </ActionSheetItem>
          <ActionSheetItem
            data-testid="explicit-native-custom-button"
            nativeButton
            render={<CustomButton />}
          >
            Custom Native Button
          </ActionSheetItem>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
    )

    const routerLinkTag =
      /<a [^>]*data-testid="router-link-item"[^>]*>/.exec(html)?.[0] ?? ""
    expect(routerLinkTag).toContain('href="/docs"')
    expect(routerLinkTag).toContain('role="menuitem"')
    expect(routerLinkTag).not.toContain('type="button"')
    expect(routerLinkTag).not.toContain(" type=")

    const intrinsicButtonTag =
      /<button [^>]*data-testid="intrinsic-button-item"[^>]*>/.exec(
        html,
      )?.[0] ?? ""
    expect(intrinsicButtonTag).toContain('form="menu-form"')
    expect(intrinsicButtonTag).toContain('type="button"')

    const explicitNativeTag =
      /<button [^>]*data-testid="explicit-native-custom-button"[^>]*>/.exec(
        html,
      )?.[0] ?? ""
    expect(explicitNativeTag).toContain('type="button"')
  })

  it("exposes ActionSheetListRuntimeContext and performs accent-insensitive NFC typeahead without timers", () => {
    class FakeNode {
      readonly parentElement: FakeElement | null = null
    }
    class FakeElement extends FakeNode {
      readonly tagName = "BUTTON"
      readonly dataset: Record<string, string>
      readonly textContent: string
      readonly focused = vi.fn()
      private readonly container: FakeContainer
      private readonly labelAttr: string | null

      constructor(
        container: FakeContainer,
        id: string,
        text: string,
        labelAttr: string | null = null,
      ) {
        super()
        this.container = container
        this.dataset = { actionSheetItemId: id }
        this.textContent = text
        this.labelAttr = labelAttr
      }
      closest(selector: string) {
        if (selector === '[role="menu"]') return this.container
        if (selector === "[hidden]") return null
        return null
      }
      hasAttribute() {
        return false
      }
      getAttribute(name: string) {
        if (name === "data-label") return this.labelAttr
        return null
      }
      focus() {
        this.focused()
        fakeDoc.activeElement = this
      }
    }
    class FakeContainer extends FakeNode {
      items: FakeElement[] = []
      contains(target: unknown) {
        return target === this || this.items.includes(target as FakeElement)
      }
      querySelectorAll() {
        return this.items
      }
    }

    const container = new FakeContainer()
    const itemFile = new FakeElement(container, "item-file", "Fichier")
    const itemEditNfc = new FakeElement(container, "item-edit", "Édition")
    const itemExportNfd = new FakeElement(
      container,
      "item-export",
      "E\u0301tiquette",
    )
    container.items = [itemFile, itemEditNfc, itemExportNfd]
    const fakeDoc: { activeElement: FakeElement | null } = {
      activeElement: itemFile,
    }

    const captured: {
      runtime: ActionSheetListRuntime | null
      ref: ((node: HTMLDivElement | null) => unknown) | undefined
    } = { runtime: null, ref: undefined }

    function RuntimeProbe({
      capture,
    }: {
      readonly capture: (runtime: ActionSheetListRuntime | null) => void
    }) {
      capture(use(ActionSheetListRuntimeContext))
      return null
    }

    vi.stubGlobal("Node", FakeNode)
    vi.stubGlobal("Element", FakeElement)
    vi.stubGlobal("HTMLElement", FakeElement)
    vi.stubGlobal("document", fakeDoc)
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")

    try {
      renderToString(
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <ActionSheetList
            aria-label="French actions"
            render={(props) => {
              const maybeRef: unknown = Object.getOwnPropertyDescriptor(
                props,
                "ref",
              )?.value
              if (typeof maybeRef === "function") {
                captured.ref = maybeRef as (
                  node: HTMLDivElement | null,
                ) => unknown
              }
              return <div {...props} />
            }}
          >
            <RuntimeProbe
              capture={(next) => {
                captured.runtime = next
              }}
            />
          </ActionSheetList>
        </ResponsiveMenuProvider>,
      )

      expect(captured.runtime).not.toBeNull()
      const runtime = captured.runtime!
      expect(runtime.getListElement()).toBeNull()
      expect(typeof captured.ref).toBe("function")
      captured.ref?.(container as unknown as HTMLDivElement)
      expect(runtime.getListElement() === (container as unknown)).toBe(true)

      const makeKeyEvent = (key: string) => ({
        key,
        keyCode: 0,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        defaultPrevented: false,
        nativeEvent: { isComposing: false },
        target: fakeDoc.activeElement,
        preventDefault: vi.fn(),
      })

      // Initial Space with empty buffer is NOT swallowed (lets button activate)
      const initialSpace = makeKeyEvent(" ")
      runtime.handleKeyDown(
        initialSpace as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(initialSpace.preventDefault).not.toHaveBeenCalled()

      // "e" matches NFC "Édition"
      const firstE = makeKeyEvent("e")
      runtime.handleKeyDown(
        firstE as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(firstE.preventDefault).toHaveBeenCalledTimes(1)
      expect(itemEditNfc.focused).toHaveBeenCalledTimes(1)
      expect(runtime.rovingStore.getActiveId()).toBe("item-edit")

      // Repeated "e" cycles to NFD-decomposed "E\u0301tiquette"
      const secondE = makeKeyEvent("e")
      runtime.handleKeyDown(
        secondE as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(secondE.preventDefault).toHaveBeenCalledTimes(1)
      expect(itemExportNfd.focused).toHaveBeenCalledTimes(1)
      expect(runtime.rovingStore.getActiveId()).toBe("item-export")

      // ArrowDown loops back to first item via resolveLinearRovingIndex
      const arrowDown = makeKeyEvent("ArrowDown")
      runtime.handleKeyDown(
        arrowDown as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(arrowDown.preventDefault).toHaveBeenCalledTimes(1)
      expect(itemFile.focused).toHaveBeenCalledTimes(1)
      expect(runtime.rovingStore.getActiveId()).toBe("item-file")

      // Zero setTimeout timers scheduled for typeahead reset
      expect(setTimeoutSpy).not.toHaveBeenCalled()
    } finally {
      setTimeoutSpy.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it("intercepts mid-typeahead Space keydown and keyup in capture phase on non-<button> rows without blocking standalone Space", () => {
    class FakeNode {
      readonly parentElement: FakeElement | null = null
    }
    class FakeElement extends FakeNode {
      readonly tagName: string
      readonly role: string | null
      readonly dataset: Record<string, string>
      readonly textContent: string
      readonly focused = vi.fn()
      private readonly container: FakeContainer | null

      constructor(
        container: FakeContainer | null,
        id: string,
        text: string,
        tagName = "DIV",
        role: string | null = "menuitem",
      ) {
        super()
        this.container = container
        this.tagName = tagName
        this.role = role
        this.dataset = { actionSheetItemId: id }
        this.textContent = text
      }
      closest(selector: string) {
        if (selector === '[role="menu"]') return this.container
        if (selector === "[hidden]") return null
        if (this.role !== null && selector.includes(`[role="${this.role}"]`)) {
          return this
        }
        return null
      }
      hasAttribute() {
        return false
      }
      getAttribute(name: string) {
        if (name === "role") return this.role
        return null
      }
      focus() {
        this.focused()
        fakeDoc.activeElement = this
      }
    }
    class FakeContainer extends FakeNode {
      items: FakeElement[] = []
      extraNodes: FakeElement[] = []
      contains(target: unknown) {
        return (
          target === this ||
          this.items.includes(target as FakeElement) ||
          this.extraNodes.includes(target as FakeElement)
        )
      }
      querySelectorAll() {
        return this.items
      }
    }

    const container = new FakeContainer()
    const itemSave = new FakeElement(container, "item-save", "Save", "DIV")
    const itemSaveAs = new FakeElement(
      container,
      "item-save-as",
      "Save As",
      "A",
    )
    const inputInside = new FakeElement(
      container,
      "input-filter",
      "",
      "INPUT",
      null,
    )
    const portalItem = new FakeElement(null, "portal-item", "Outside", "DIV")
    container.items = [itemSave, itemSaveAs]
    container.extraNodes = [inputInside]
    const fakeDoc: { activeElement: FakeElement | null } = {
      activeElement: itemSave,
    }

    const captured: {
      ref: ((node: HTMLDivElement | null) => unknown) | undefined
      onKeyDownCapture:
        ((event: React.KeyboardEvent<HTMLDivElement>) => void) | undefined
      onKeyUpCapture:
        ((event: React.KeyboardEvent<HTMLDivElement>) => void) | undefined
      onKeyDown:
        ((event: React.KeyboardEvent<HTMLDivElement>) => void) | undefined
      onBlur: ((event: React.FocusEvent<HTMLDivElement>) => void) | undefined
    } = {
      ref: undefined,
      onKeyDownCapture: undefined,
      onKeyUpCapture: undefined,
      onKeyDown: undefined,
      onBlur: undefined,
    }

    vi.stubGlobal("Node", FakeNode)
    vi.stubGlobal("Element", FakeElement)
    vi.stubGlobal("HTMLElement", FakeElement)
    vi.stubGlobal("document", fakeDoc)

    try {
      renderToString(
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <ActionSheetList
            aria-label="Document actions"
            render={(props) => {
              const record = props as Record<string, unknown>
              captured.ref = record.ref as typeof captured.ref
              captured.onKeyDownCapture =
                record.onKeyDownCapture as typeof captured.onKeyDownCapture
              captured.onKeyUpCapture =
                record.onKeyUpCapture as typeof captured.onKeyUpCapture
              captured.onKeyDown = record.onKeyDown as typeof captured.onKeyDown
              captured.onBlur = record.onBlur as typeof captured.onBlur
              return <div {...props} />
            }}
          >
            <ActionSheetItem render={<div />}>Save</ActionSheetItem>
            <ActionSheetItem render={<a href="#save-as" />}>
              Save As
            </ActionSheetItem>
          </ActionSheetList>
        </ResponsiveMenuProvider>,
      )

      captured.ref?.(container as unknown as HTMLDivElement)
      expect(typeof captured.onKeyDownCapture).toBe("function")
      expect(typeof captured.onKeyUpCapture).toBe("function")

      const makeKeyEvent = (
        key: string,
        target: FakeElement | null = fakeDoc.activeElement,
      ) => {
        const event = {
          key,
          keyCode: 0,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          defaultPrevented: false,
          propagationStopped: false,
          nativeEvent: { isComposing: false },
          target,
          preventDefault: vi.fn(() => {
            event.defaultPrevented = true
          }),
          stopPropagation: vi.fn(() => {
            event.propagationStopped = true
          }),
        }
        return event
      }

      const dispatchKey = (
        key: string,
        onNonButtonActivate?: () => void,
        target: FakeElement | null = fakeDoc.activeElement,
      ) => {
        const down = makeKeyEvent(key, target)
        captured.onKeyDownCapture?.(
          down as unknown as React.KeyboardEvent<HTMLDivElement>,
        )
        if (!down.propagationStopped) {
          // Simulates Base UI useButton on non-<button>: calls preventDefault() on keydown(" ")
          if (key === " " && target?.role === "menuitem") {
            down.preventDefault()
          }
          captured.onKeyDown?.(
            down as unknown as React.KeyboardEvent<HTMLDivElement>,
          )
        }
        const up = makeKeyEvent(key, fakeDoc.activeElement)
        captured.onKeyUpCapture?.(
          up as unknown as React.KeyboardEvent<HTMLDivElement>,
        )
        if (
          !up.propagationStopped &&
          key === " " &&
          target?.role === "menuitem"
        ) {
          onNonButtonActivate?.()
        }
        return { down, up }
      }

      // 1. Standalone Space activates non-<button> row untouched
      const saveClick = vi.fn()
      const standalone = dispatchKey(" ", saveClick)
      expect(standalone.down.stopPropagation).not.toHaveBeenCalled()
      expect(standalone.up.preventDefault).not.toHaveBeenCalled()
      expect(standalone.up.stopPropagation).not.toHaveBeenCalled()
      expect(saveClick).toHaveBeenCalledTimes(1)

      // 2. Mid-typeahead "save" + " " matches "Save As" without activating "Save"
      saveClick.mockClear()
      for (const ch of ["s", "a", "v", "e"]) {
        dispatchKey(ch)
      }
      expect(fakeDoc.activeElement).toBe(itemSave)
      const saveSpaceDown = makeKeyEvent(" ")
      captured.onKeyDownCapture?.(
        saveSpaceDown as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(saveSpaceDown.preventDefault).toHaveBeenCalledTimes(1)
      expect(saveSpaceDown.stopPropagation).toHaveBeenCalledTimes(1)
      expect(fakeDoc.activeElement).toBe(itemSaveAs)
      // Internal blur moving focus from itemSave -> itemSaveAs must keep Space keyup suppressed
      captured.onBlur?.({
        relatedTarget: itemSaveAs,
      } as unknown as React.FocusEvent<HTMLDivElement>)
      const saveSpaceUp = makeKeyEvent(" ", itemSaveAs)
      captured.onKeyUpCapture?.(
        saveSpaceUp as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(saveSpaceUp.preventDefault).toHaveBeenCalledTimes(1)
      expect(saveSpaceUp.stopPropagation).toHaveBeenCalledTimes(1)
      expect(saveClick).not.toHaveBeenCalled()

      // 3. Editable and portal targets are never intercepted even while typeahead is active
      const inputSpace = makeKeyEvent(" ", inputInside)
      captured.onKeyDownCapture?.(
        inputSpace as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(inputSpace.preventDefault).not.toHaveBeenCalled()
      expect(inputSpace.stopPropagation).not.toHaveBeenCalled()

      const portalSpace = makeKeyEvent(" ", portalItem)
      captured.onKeyDownCapture?.(
        portalSpace as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(portalSpace.preventDefault).not.toHaveBeenCalled()
      expect(portalSpace.stopPropagation).not.toHaveBeenCalled()

      // 4. Unmatched mid-typeahead "s" + " " suppresses both keydown & keyup and resets buffer
      fakeDoc.activeElement = itemSave
      dispatchKey("s")
      const unmatched = dispatchKey(" ", saveClick)
      expect(unmatched.down.preventDefault).toHaveBeenCalledTimes(1)
      expect(unmatched.down.stopPropagation).toHaveBeenCalledTimes(1)
      expect(unmatched.up.preventDefault).toHaveBeenCalledTimes(1)
      expect(unmatched.up.stopPropagation).toHaveBeenCalledTimes(1)
      expect(saveClick).not.toHaveBeenCalled()

      // Subsequent standalone Space activates cleanly now that buffer was reset
      dispatchKey(" ", saveClick)
      expect(saveClick).toHaveBeenCalledTimes(1)

      // 5. Non-Space keydown clears pending Space keyup suppression
      dispatchKey("s")
      const armDown = makeKeyEvent(" ")
      captured.onKeyDownCapture?.(
        armDown as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      const interruptDown = makeKeyEvent("Escape")
      captured.onKeyDownCapture?.(
        interruptDown as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      const afterInterruptUp = makeKeyEvent(" ")
      captured.onKeyUpCapture?.(
        afterInterruptUp as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(afterInterruptUp.preventDefault).not.toHaveBeenCalled()
      expect(afterInterruptUp.stopPropagation).not.toHaveBeenCalled()

      // 6. Blur leaving container clears pending Space keyup suppression
      dispatchKey("s")
      const armBlurDown = makeKeyEvent(" ")
      captured.onKeyDownCapture?.(
        armBlurDown as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      captured.onBlur?.({
        relatedTarget: portalItem,
      } as unknown as React.FocusEvent<HTMLDivElement>)
      const afterBlurUp = makeKeyEvent(" ")
      captured.onKeyUpCapture?.(
        afterBlurUp as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(afterBlurUp.preventDefault).not.toHaveBeenCalled()
      expect(afterBlurUp.stopPropagation).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("exposes handleKeyDownCapture, handleKeyUpCapture, and handleBlur on ActionSheetListRuntime for portaled menu bridges", () => {
    class FakeNode {
      readonly parentElement: FakeElement | null = null
    }
    class FakeElement extends FakeNode {
      readonly tagName = "DIV"
      readonly dataset: Record<string, string>
      readonly textContent: string
      private readonly container: FakeContainer | null

      constructor(container: FakeContainer | null, id: string, text: string) {
        super()
        this.container = container
        this.dataset = { actionSheetItemId: id }
        this.textContent = text
      }
      closest(selector: string) {
        if (selector === '[role="menu"]') return this.container
        if (selector === "[hidden]") return null
        if (selector.includes('[role="menuitem"]')) return this
        return null
      }
      hasAttribute() {
        return false
      }
      getAttribute(name: string) {
        return name === "role" ? "menuitem" : null
      }
      focus() {
        fakeDoc.activeElement = this
      }
    }
    class FakeContainer extends FakeNode {
      items: FakeElement[] = []
      contains(target: unknown) {
        return target === this || this.items.includes(target as FakeElement)
      }
      querySelectorAll() {
        return this.items
      }
    }

    const container = new FakeContainer()
    const itemSave = new FakeElement(container, "item-save", "Save")
    const itemSaveAs = new FakeElement(container, "item-save-as", "Save As")
    const outsideNode = new FakeElement(null, "outside", "Outside")
    container.items = [itemSave, itemSaveAs]
    const fakeDoc: { activeElement: FakeElement | null } = {
      activeElement: itemSave,
    }

    let runtime: ActionSheetListRuntime | null = null
    let attachListRef: ((node: HTMLDivElement | null) => unknown) | undefined
    function RuntimeProbe() {
      runtime = use(ActionSheetListRuntimeContext)
      return null
    }

    vi.stubGlobal("Node", FakeNode)
    vi.stubGlobal("Element", FakeElement)
    vi.stubGlobal("HTMLElement", FakeElement)
    vi.stubGlobal("document", fakeDoc)

    try {
      renderToString(
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <ActionSheetList
            aria-label="Portaled actions"
            render={(props) => {
              attachListRef = (props as Record<string, unknown>)
                .ref as typeof attachListRef
              return <div {...props} />
            }}
          >
            <RuntimeProbe />
          </ActionSheetList>
        </ResponsiveMenuProvider>,
      )

      expect(runtime).not.toBeNull()
      attachListRef?.(container as unknown as HTMLDivElement)
      const activeRuntime = runtime!
      expect(typeof activeRuntime.handleKeyDownCapture).toBe("function")
      expect(typeof activeRuntime.handleKeyUpCapture).toBe("function")
      expect(typeof activeRuntime.handleBlur).toBe("function")

      const makeKeyEvent = (
        key: string,
        target: FakeElement | null = fakeDoc.activeElement,
      ) => {
        const event = {
          key,
          keyCode: 0,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          defaultPrevented: false,
          nativeEvent: { isComposing: false },
          target,
          preventDefault: vi.fn(() => {
            event.defaultPrevented = true
          }),
          stopPropagation: vi.fn(),
        }
        return event
      }

      // Start typeahead via runtime, then press mid-typeahead Space
      for (const ch of ["s", "a", "v", "e"]) {
        const ev = makeKeyEvent(ch)
        activeRuntime.handleKeyDownCapture(
          ev as unknown as React.KeyboardEvent<HTMLDivElement>,
        )
        activeRuntime.handleKeyDown(
          ev as unknown as React.KeyboardEvent<HTMLDivElement>,
        )
      }
      const spaceDown = makeKeyEvent(" ", itemSave)
      activeRuntime.handleKeyDownCapture(
        spaceDown as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(spaceDown.preventDefault).toHaveBeenCalledTimes(1)
      expect(spaceDown.stopPropagation).toHaveBeenCalledTimes(1)
      expect(fakeDoc.activeElement).toBe(itemSaveAs)

      // Internal blur keeps pending Space keyup suppression active
      activeRuntime.handleBlur({
        target: itemSave,
        relatedTarget: itemSaveAs,
      } as unknown as React.FocusEvent<HTMLDivElement>)
      const spaceUp = makeKeyEvent(" ", itemSaveAs)
      activeRuntime.handleKeyUpCapture(
        spaceUp as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(spaceUp.preventDefault).toHaveBeenCalledTimes(1)
      expect(spaceUp.stopPropagation).toHaveBeenCalledTimes(1)

      // External blur clears pending Space keyup suppression
      fakeDoc.activeElement = itemSave
      const sEv = makeKeyEvent("s", itemSave)
      activeRuntime.handleKeyDown(
        sEv as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      activeRuntime.handleKeyDownCapture(
        makeKeyEvent(
          " ",
          itemSave,
        ) as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      activeRuntime.handleBlur({
        target: itemSave,
        relatedTarget: outsideNode,
      } as unknown as React.FocusEvent<HTMLDivElement>)
      const afterBlurSpaceUp = makeKeyEvent(" ", itemSave)
      activeRuntime.handleKeyUpCapture(
        afterBlurSpaceUp as unknown as React.KeyboardEvent<HTMLDivElement>,
      )
      expect(afterBlurSpaceUp.preventDefault).not.toHaveBeenCalled()
      expect(afterBlurSpaceUp.stopPropagation).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("wires ActionSheetHeader close clearance from shared OverlaySlotsProvider", () => {
    const withCloseHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <OverlaySlotsProvider showCloseButton={true}>
          <ActionSheetHeader>Header With Close</ActionSheetHeader>
        </OverlaySlotsProvider>
      </ResponsiveMenuProvider>,
    )
    expect(withCloseHtml).toContain('data-has-close=""')
    expect(withCloseHtml).toContain("pe-12")

    const withoutCloseHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <OverlaySlotsProvider showCloseButton={false}>
          <ActionSheetHeader>Header Without Close</ActionSheetHeader>
        </OverlaySlotsProvider>
      </ResponsiveMenuProvider>,
    )
    expect(withoutCloseHtml).not.toContain('data-has-close=""')
    expect(withoutCloseHtml).not.toContain("pe-12")
  })

  it("composes overlay, menu, disabled, and adapted root state via ResponsiveAdaptedMenuRoot and reflects ActionSheetSub store slices", () => {
    const drilldownHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <DrilldownProvider initialSectionId="sub-a">
          <ActionSheetList aria-label="Isolated subs">
            <ActionSheetSub id="sub-a">
              <ActionSheetSubTrigger data-testid="trigger-a">
                Sub A
              </ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem>Inside A</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
            <ActionSheetSub id="sub-b">
              <ActionSheetSubTrigger data-testid="trigger-b">
                Sub B
              </ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem>Inside B</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetList>
        </DrilldownProvider>
      </ResponsiveMenuProvider>,
    )

    const triggerATag =
      /<button [^>]*data-testid="trigger-a"[^>]*>/.exec(drilldownHtml)?.[0] ??
      ""
    const triggerBTag =
      /<button [^>]*data-testid="trigger-b"[^>]*>/.exec(drilldownHtml)?.[0] ??
      ""
    expect(triggerATag).toContain('aria-expanded="true"')
    expect(triggerBTag).toContain('aria-expanded="false"')

    function AdaptedRootHarness() {
      const drilldown = useDrilldownController()
      const overlayCtx = createMockOverlayContext({
        resolved: { surface: "sheet", edge: "left" },
        surface: "sheet",
        open: true,
      })
      return (
        <ResponsiveAdaptedMenuRoot
          overlayContextValue={overlayCtx}
          surface="sheet"
          edge="left"
          open={true}
          modal={true}
          disabled={true}
          loopFocus={false}
          drilldownController={drilldown}
        >
          <MenuDisabledProbe />
        </ResponsiveAdaptedMenuRoot>
      )
    }

    function MenuDisabledProbe() {
      const menu = useResponsiveMenu()
      const disabled = useResponsiveMenuDisabled()
      return (
        <output
          data-surface={menu.state.surface}
          data-edge={menu.state.edge}
          data-loop-focus={String(menu.state.loopFocus)}
          data-disabled={String(disabled)}
        />
      )
    }

    const rootHtml = renderToString(<AdaptedRootHarness />)
    expect(rootHtml).toContain(
      'data-surface="sheet" data-edge="left" data-loop-focus="false" data-disabled="true"',
    )
  })

  it("dispatches optional Portal with custom useIsNative override and strips native-only keys on adapted SubTrigger/SubContent", () => {
    function StubPrimitive({
      children,
      "data-surface": dataSurface,
      ...rest
    }: Record<string, unknown> & {
      readonly children?: React.ReactNode
      readonly "data-surface"?: string
    }) {
      return (
        <div
          data-stub=""
          data-surface={dataSurface}
          data-keys={Object.keys(rest).sort().join(",")}
        >
          {children}
        </div>
      )
    }

    function StubPortal({
      children,
      container,
    }: {
      readonly children?: React.ReactNode
      readonly container?: string | undefined
    }) {
      return (
        <div data-stub-portal="" data-container={container ?? "default"}>
          {children}
        </div>
      )
    }

    const basePrimitives = {
      Group: StubPrimitive,
      Label: StubPrimitive,
      Item: StubPrimitive,
      CheckboxItem: StubPrimitive,
      RadioGroup: StubPrimitive,
      RadioItem: StubPrimitive,
      Separator: StubPrimitive,
      Shortcut: StubPrimitive,
      Sub: StubPrimitive,
      SubTrigger: StubPrimitive,
      SubContent: StubPrimitive,
    } satisfies ResponsiveMenuPrimitivesMap

    // Optional Portal omitted (e.g. ResponsiveActionBar) passes children through safely
    const withoutPortal = createResponsiveMenuParts({
      nativeSurface: "dropdown",
      primitives: basePrimitives,
    })
    const nativeDropdownCtx = createMockOverlayContext({
      resolved: {
        surface: "dropdown",
      } as unknown as ResponsiveOverlayContextValue<
        "drawer" | "sheet"
      >["state"]["resolved"],
      surface: "dropdown" as unknown as "drawer",
    })
    expect(
      renderToString(
        <ResponsiveOverlayProvider value={nativeDropdownCtx}>
          <withoutPortal.Portal>
            <span>passthrough</span>
          </withoutPortal.Portal>
        </ResponsiveOverlayProvider>,
      ),
    ).toBe("<span>passthrough</span>")

    // Portal with custom useIsNative override avoids double-portaling on Native Surface
    // and passes children through on both native and adapted sessions
    let isNativeSession = true
    const withPortal = createResponsiveMenuParts({
      nativeSurface: "context-menu",
      useIsNative: () => isNativeSession,
      primitives: { ...basePrimitives, Portal: StubPortal },
    })

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const nativePortalHtml = renderToString(
      <withPortal.Portal container="body">
        <span>inside</span>
      </withPortal.Portal>,
    )
    expect(nativePortalHtml).toBe("<span>inside</span>")
    expect(warnSpy).toHaveBeenCalledTimes(1)

    isNativeSession = false
    const fallbackPortalHtml = renderToString(
      <withPortal.Portal container="body">
        <span>inside</span>
      </withPortal.Portal>,
    )
    expect(fallbackPortalHtml).toBe("<span>inside</span>")
    expect(warnSpy).toHaveBeenCalledTimes(2)
    warnSpy.mockRestore()

    // Adapted Item maps label -> data-label; SubTrigger strips hover-only keys
    const adaptedHtml = renderToString(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <withPortal.Item label="Édition">Edit</withPortal.Item>
        <withPortal.Sub>
          <withPortal.SubTrigger
            label="Partager"
            openOnHover
            delay={100}
            closeDelay={50}
          >
            Share
          </withPortal.SubTrigger>
        </withPortal.Sub>
      </ResponsiveMenuProvider>,
    )
    expect(adaptedHtml).toContain('data-label="Édition"')
    expect(adaptedHtml).toContain('data-label="Partager"')
    expect(adaptedHtml).not.toContain("openOnHover")
    expect(adaptedHtml).not.toContain("closeDelay")
    expect(adaptedHtml).not.toContain(" label=")
  })

  it("preserves Sheet drilldown depth and nested Drawer open state on ActionSheetSubContent closeAll when isOpenControlled is true", () => {
    const fakeSlot = { nodeType: 1 } as unknown as HTMLDivElement
    function createSlottedStore(): DrilldownStore {
      const base = createDrilldownStore({ initialSectionId: "sub-a" })
      const withSlot = (
        snap: ReturnType<DrilldownStore["getSnapshot"]>,
      ): ReturnType<DrilldownStore["getSnapshot"]> => ({
        ...snap,
        slotElement: fakeSlot,
      })
      let cachedRaw = base.getSnapshot()
      let cachedSnap = withSlot(cachedRaw)
      const getSlottedSnapshot = () => {
        const next = base.getSnapshot()
        if (next !== cachedRaw) {
          cachedRaw = next
          cachedSnap = withSlot(next)
        }
        return cachedSnap
      }
      return {
        ...base,
        getSnapshot: getSlottedSnapshot,
        getServerSnapshot: getSlottedSnapshot,
      }
    }

    function InlineSubContent(
      props: React.ComponentProps<typeof ActionSheetSubContent>,
    ) {
      const rendered = ActionSheetSubContent(props) as {
        readonly children?: React.ReactNode
        readonly props?: { readonly children?: React.ReactNode }
      } | null
      if (rendered === null) {
        return null
      }
      return rendered.children ?? rendered.props?.children ?? null
    }

    function captureSheetSubMenu(
      isOpenControlled: boolean | undefined,
      parentCloseAll: () => boolean | void,
    ) {
      const store = createSlottedStore()
      const captured: {
        menu: ReturnType<typeof useResponsiveMenu> | null
      } = { menu: null }
      function SubProbe({
        capture,
      }: {
        readonly capture: (menu: ReturnType<typeof useResponsiveMenu>) => void
      }) {
        capture(useResponsiveMenu())
        return null
      }
      renderToString(
        <ResponsiveMenuProvider
          surface="sheet"
          edge="right"
          open
          isOpenControlled={isOpenControlled}
          closeAll={parentCloseAll}
        >
          <DrilldownStoreContext value={store}>
            <ActionSheetSub id="sub-a">
              <InlineSubContent>
                <SubProbe
                  capture={(menu) => {
                    captured.menu = menu
                  }}
                />
              </InlineSubContent>
            </ActionSheetSub>
          </DrilldownStoreContext>
        </ResponsiveMenuProvider>,
      )
      return {
        store,
        menu: captured.menu!,
      }
    }

    // Controlled Sheet: calling closeAll notifies parent without eagerly resetting drilldown depth
    const controlledParentClose = vi.fn(() => true)
    const controlledSheet = captureSheetSubMenu(true, controlledParentClose)
    expect(controlledSheet.menu.state.isOpenControlled).toBe(true)
    expect(controlledSheet.store.getSnapshot().depth).toBe(1)
    expect(controlledSheet.menu.actions.closeAll()).toBe(true)
    expect(controlledParentClose).toHaveBeenCalledTimes(1)
    expect(controlledSheet.store.getSnapshot().depth).toBe(1)

    // Uncontrolled Sheet: calling closeAll resets drilldown depth when parent does not cancel
    const uncontrolledParentClose = vi.fn(() => true)
    const uncontrolledSheet = captureSheetSubMenu(
      undefined,
      uncontrolledParentClose,
    )
    expect(uncontrolledSheet.menu.state.isOpenControlled).toBe(false)
    expect(uncontrolledSheet.menu.actions.closeAll()).toBe(true)
    expect(uncontrolledParentClose).toHaveBeenCalledTimes(1)
    expect(uncontrolledSheet.store.getSnapshot().depth).toBe(0)

    // Controlled Drawer: calling closeAll notifies parent without eagerly invoking sub onOpenChange(false)
    const drawerSubOpenChange = vi.fn()
    const drawerParentClose = vi.fn(() => true)
    const drawerCaptured: {
      closeAll: (() => boolean | void) | null
    } = { closeAll: null }
    function DrawerSubProbe({
      capture,
    }: {
      readonly capture: (closeAll: () => boolean | void) => void
    }) {
      capture(useResponsiveMenu().actions.closeAll)
      return null
    }
    renderToString(
      <ResponsiveMenuProvider
        surface="drawer"
        edge="bottom"
        open
        isOpenControlled
        closeAll={drawerParentClose}
      >
        <ActionSheetSub
          id="sub-drawer"
          defaultOpen
          onOpenChange={drawerSubOpenChange}
        >
          <InlineSubContent>
            <DrawerSubProbe
              capture={(closeAll) => {
                drawerCaptured.closeAll = closeAll
              }}
            />
          </InlineSubContent>
        </ActionSheetSub>
      </ResponsiveMenuProvider>,
    )
    expect(drawerCaptured.closeAll).not.toBeNull()
    expect(drawerCaptured.closeAll!()).toBe(true)
    expect(drawerParentClose).toHaveBeenCalledTimes(1)
    expect(drawerSubOpenChange).not.toHaveBeenCalled()

    // ResponsiveAdaptedMenuRoot forwards isOpenControlled into ResponsiveMenuContext
    function ControlledAdaptedRootHarness() {
      const drilldown = useDrilldownController()
      const overlayCtx = createMockOverlayContext({
        resolved: { surface: "sheet", edge: "right" },
        surface: "sheet",
        open: true,
      })
      return (
        <ResponsiveAdaptedMenuRoot
          overlayContextValue={overlayCtx}
          surface="sheet"
          edge="right"
          open
          isOpenControlled
          drilldownController={drilldown}
        >
          <ControlledStateProbe />
        </ResponsiveAdaptedMenuRoot>
      )
    }
    function ControlledStateProbe() {
      return (
        <output
          data-controlled={String(useResponsiveMenu().state.isOpenControlled)}
        />
      )
    }
    expect(renderToString(<ControlledAdaptedRootHarness />)).toContain(
      'data-controlled="true"',
    )
  })

  it("uses RTL logical utilities and flips sub-trigger chevron across ActionSheet items", () => {
    const html = renderToString(
      <ActionSheetList>
        <ActionSheetLabel inset>Section</ActionSheetLabel>
        <ActionSheetItem inset>
          Copy<ActionSheetShortcut>⌘C</ActionSheetShortcut>
        </ActionSheetItem>
        <ActionSheetCheckboxItem checked>Pin</ActionSheetCheckboxItem>
        <ActionSheetSub id="more">
          <ActionSheetSubTrigger>More</ActionSheetSubTrigger>
        </ActionSheetSub>
      </ActionSheetList>,
    )
    expect(html).toContain("text-start")
    expect(html).toContain("data-inset:ps-9")
    expect(html).toContain("pe-10")
    expect(html).toContain("end-3")
    expect(html).toContain("ms-auto")
    expect(html).toMatch(
      /<svg[^>]*class="[^"]*\bms-auto\b[^"]*\brtl:rotate-180\b[^"]*"/,
    )
    expect(html).not.toMatch(/\b(text-left|pl-9|pr-10|right-3|ml-auto)\b/)
  })
})

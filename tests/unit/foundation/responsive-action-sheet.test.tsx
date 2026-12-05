import { renderToString } from "react-dom/server"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import {
  ActionSheetCheckboxItem,
  ActionSheetClose,
  ActionSheetDrilldownProvider,
  ActionSheetGroup,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubHeader,
  ActionSheetSubTrigger,
  ResponsiveMenuProvider,
  useResponsiveMenu,
  useSlotRegistrationCounter,
  type ActionSheetItemChangeEventDetails,
} from "@/components/ui/responsive-action-sheet"
import { interceptActionSheetEscapeDismiss } from "@/components/ui/responsive-action-sheet-core"
import { createActionSheetRovingStore } from "@/components/ui/responsive-action-sheet-items"
import type {
  ResponsiveDropdownMenuCheckboxItemProps,
  ResponsiveDropdownMenuRadioGroupProps,
} from "@/components/ui/responsive-dropdown-menu"
import { isEditableEventTarget } from "@/components/ui/time-picker-base-core"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import {
  createResponsiveMenuParts,
  type ResponsiveMenuPrimitivesMap,
} from "@/components/ui/responsive-menu-parts"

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
        <ActionSheetDrilldownProvider>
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
        </ActionSheetDrilldownProvider>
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

  it("supports nativeButton={false} semantics on ActionSheetClose fallback and Sheet ActionSheetSubHeader heading parity", () => {
    const closeHtml = renderToString(
      <ResponsiveMenuProvider surface="dropdown" open>
        <ActionSheetClose nativeButton={false} render={<span />}>
          Dismiss
        </ActionSheetClose>
        <ActionSheetClose nativeButton={false} disabled render={<span />}>
          Disabled Dismiss
        </ActionSheetClose>
      </ResponsiveMenuProvider>,
    )

    expect(closeHtml).toMatch(
      /<span[^>]*role="button"[^>]*tabindex="0"[^>]*>Dismiss<\/span>/,
    )
    expect(closeHtml).toMatch(
      /<span[^>]*role="button"[^>]*tabindex="-1"[^>]*aria-disabled="true"[^>]*>Disabled Dismiss<\/span>/,
    )

    const subHeaderHtml = renderToString(
      <ActionSheetSubHeader
        surface="sheet"
        title="Advanced"
        titleId="sub-heading-1"
      />,
    )

    expect(subHeaderHtml).toContain('data-slot="button"')
    expect(subHeaderHtml).toContain('data-action-sheet-part="sub-back"')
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
      interceptActionSheetEscapeDismiss(false, escDetails, {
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
      interceptActionSheetEscapeDismiss(false, cwDetails, {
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
      interceptActionSheetEscapeDismiss(false, rootEscDetails, {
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
      interceptActionSheetEscapeDismiss(false, outsideDetails, {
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

  it("exports useSlotRegistrationCounter cleanly from responsive-action-sheet", () => {
    expect(typeof useSlotRegistrationCounter).toBe("function")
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

  it("microtask-batches ActionSheetRovingStore.requestSync and cancels pending syncs on bindSync(null)", async () => {
    const store = createActionSheetRovingStore()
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
})

import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  PICKER_FOOTER_CLASS,
  PICKER_SCROLL_BODY_CLASS,
  ResponsivePickerFooter,
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  createTouchSafeInitialFocus,
  flattenLabeledItems,
} from "@/components/ui/responsive-picker-frame"
import { normalizeSurfaceKind } from "@/lib/responsive-engine"

describe("responsive-picker-frame pure logic and SSR", () => {
  it("normalizes concrete Native Surface literals to 'native' while preserving drawer and sheet", () => {
    expect(normalizeSurfaceKind("drawer")).toBe("drawer")
    expect(normalizeSurfaceKind("sheet")).toBe("sheet")
    expect(normalizeSurfaceKind("native")).toBe("native")
    expect(normalizeSurfaceKind("popover")).toBe("native")
    expect(normalizeSurfaceKind("dialog")).toBe("native")
    expect(normalizeSurfaceKind("combobox")).toBe("native")
    expect(normalizeSurfaceKind("select")).toBe("native")
    expect(normalizeSurfaceKind("bar")).toBe("native")
  })

  it("createTouchSafeInitialFocus focuses popupRef on touch and targetRef on keyboard/mouse/programmatic open", () => {
    const targetEl = { id: "search-input" } as unknown as HTMLElement
    const popupEl = { id: "drawer-popup" } as unknown as HTMLElement

    const initialFocus = createTouchSafeInitialFocus(
      { current: targetEl },
      { current: popupEl },
    )

    expect(initialFocus("touch")).toBe(popupEl)
    expect(initialFocus("keyboard")).toBe(targetEl)
    expect(initialFocus("mouse")).toBe(targetEl)
    expect(initialFocus("pen")).toBe(targetEl)
    expect(initialFocus("")).toBe(targetEl)
  })

  it("createTouchSafeInitialFocus supports lazy target resolver functions and graceful null fallbacks", () => {
    const dynamicDay = { id: "active-day" } as unknown as HTMLElement
    const popupEl = { id: "popover-popup" } as unknown as HTMLElement
    let resolvedTarget: HTMLElement | null = dynamicDay

    const initialFocus = createTouchSafeInitialFocus(() => resolvedTarget, {
      current: popupEl,
    })

    expect(initialFocus("keyboard")).toBe(dynamicDay)
    expect(initialFocus("touch")).toBe(popupEl)

    resolvedTarget = null
    expect(initialFocus("keyboard")).toBe(popupEl)

    const emptyFocus = createTouchSafeInitialFocus(
      { current: null },
      { current: null },
    )
    expect(emptyFocus("touch")).toBeNull()
    expect(emptyFocus("keyboard")).toBeNull()
  })

  it("renders 3-zone picker frame cleanly on the server across Surfaces", () => {
    const drawerHtml = renderToString(
      <ResponsivePickerFrame surface="drawer" edge="bottom">
        <ResponsivePickerHeader>
          <input aria-label="Search" data-base-ui-swipe-ignore="" />
        </ResponsivePickerHeader>
        <ResponsivePickerScrollBody>
          <div>Option A</div>
        </ResponsivePickerScrollBody>
        <ResponsivePickerFooter>
          <button type="button">Apply</button>
        </ResponsivePickerFooter>
      </ResponsivePickerFrame>,
    )

    expect(drawerHtml).toContain('data-slot="responsive-picker-frame"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    expect(drawerHtml).toContain('data-slot="responsive-picker-header"')
    expect(drawerHtml).toContain('data-picker-zone="header"')
    expect(drawerHtml).toContain('data-slot="responsive-picker-scroll-body"')
    expect(drawerHtml).toContain('data-picker-zone="body"')
    expect(drawerHtml).toContain('data-responsive-overlay-body=""')
    expect(drawerHtml).toContain('data-slot="responsive-picker-footer"')
    expect(drawerHtml).toContain('data-picker-zone="footer"')

    const sheetHtml = renderToString(
      <ResponsivePickerFrame surface="sheet" edge="right">
        <ResponsivePickerScrollBody>
          <div>Option B</div>
        </ResponsivePickerScrollBody>
      </ResponsivePickerFrame>,
    )

    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="right"')
    expect(sheetHtml).toContain("max-h-dvh")
  })

  it("exports shared PICKER_SCROLL_BODY_CLASS and PICKER_FOOTER_CLASS zone constants applied by body and footer", () => {
    expect(PICKER_SCROLL_BODY_CLASS).toContain("min-h-0")
    expect(PICKER_SCROLL_BODY_CLASS).toContain("overflow-y-auto")
    expect(PICKER_SCROLL_BODY_CLASS).toContain("overscroll-contain")
    expect(PICKER_SCROLL_BODY_CLASS).toContain(
      ":not(:has([data-picker-zone=footer]))",
    )
    expect(PICKER_SCROLL_BODY_CLASS).toContain("--drawer-keyboard-inset")
    expect(PICKER_SCROLL_BODY_CLASS).toContain(
      "env(safe-area-inset-bottom,0px)",
    )

    expect(PICKER_FOOTER_CLASS).toContain("shrink-0")
    expect(PICKER_FOOTER_CLASS).toContain("--drawer-keyboard-inset")
    expect(PICKER_FOOTER_CLASS).toContain("env(safe-area-inset-bottom,0px)")

    const html = renderToString(
      <ResponsivePickerFrame surface="drawer" edge="bottom">
        <ResponsivePickerScrollBody>
          <div>Body</div>
        </ResponsivePickerScrollBody>
        <ResponsivePickerFooter>
          <div>Footer</div>
        </ResponsivePickerFooter>
      </ResponsivePickerFrame>,
    )

    expect(html).toContain(PICKER_SCROLL_BODY_CLASS)
    expect(html).toContain(PICKER_FOOTER_CLASS)
  })

  it("flattenLabeledItems flattens bare, grouped, and mixed item arrays without dropping entries", () => {
    const groups = [
      { label: "G1", items: ["a", "b"] },
      { label: "G2", items: ["c"] },
    ]
    expect(flattenLabeledItems(["a", "b"])).toEqual(["a", "b"])
    expect(flattenLabeledItems(groups)).toEqual(["a", "b", "c"])
    expect(flattenLabeledItems(["a", { items: ["b", "c"] }, "d"])).toEqual([
      "a",
      "b",
      "c",
      "d",
    ])
    expect(flattenLabeledItems([{ items: ["a"] }, "b"])).toEqual(["a", "b"])
  })
})

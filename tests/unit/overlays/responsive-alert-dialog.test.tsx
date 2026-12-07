import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it } from "vitest"

import { ResponsiveAlertDialogDemo } from "../../../registry/base/examples/overlays/responsive-alert-dialog-demo"
import {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogAction,
  ResponsiveAlertDialogCancel,
  ResponsiveAlertDialogContent,
  ResponsiveAlertDialogDescription,
  ResponsiveAlertDialogFooter,
  ResponsiveAlertDialogHeader,
  ResponsiveAlertDialogMedia,
  ResponsiveAlertDialogTitle,
  ResponsiveAlertDialogTrigger,
  type ResponsiveAlertDialogProps,
} from "@/components/ui/responsive-alert-dialog"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("ResponsiveAlertDialog SSR & manifest invariants", () => {
  it("renders deterministically on the server at default ssrBreakpoint (md -> alert-dialog)", () => {
    const html = renderToString(
      <ResponsiveAlertDialog>
        <ResponsiveAlertDialogTrigger>Delete item</ResponsiveAlertDialogTrigger>
        <ResponsiveAlertDialogContent>
          <ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogMedia>!</ResponsiveAlertDialogMedia>
            <ResponsiveAlertDialogTitle>
              Delete project?
            </ResponsiveAlertDialogTitle>
            <ResponsiveAlertDialogDescription>
              This action cannot be undone.
            </ResponsiveAlertDialogDescription>
          </ResponsiveAlertDialogHeader>
          <ResponsiveAlertDialogFooter>
            <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
            <ResponsiveAlertDialogAction>Delete</ResponsiveAlertDialogAction>
          </ResponsiveAlertDialogFooter>
        </ResponsiveAlertDialogContent>
      </ResponsiveAlertDialog>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).not.toContain("data-edge=")
    expect(html).toContain("Delete item")
  })

  it("renders drawer or sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveAlertDialog>
          <ResponsiveAlertDialogTrigger>
            Delete mobile
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogTitle>
              Mobile confirmation
            </ResponsiveAlertDialogTitle>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveAlertDialog
        responsive={{
          base: "drawer",
          md: { surface: "sheet", edge: "left" },
        }}
      >
        <ResponsiveAlertDialogTrigger>
          Delete panel
        </ResponsiveAlertDialogTrigger>
        <ResponsiveAlertDialogContent>
          <ResponsiveAlertDialogTitle>
            Sheet confirmation
          </ResponsiveAlertDialogTitle>
        </ResponsiveAlertDialogContent>
      </ResponsiveAlertDialog>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
  })

  it("renders detached handle triggers deterministically on the server without throwing", () => {
    const handle = createResponsiveOverlayHandle<{ readonly name: string }>()

    const html = renderToString(
      <div>
        <ResponsiveAlertDialogTrigger
          handle={handle}
          id="row-1"
          payload={{ name: "prod-db" }}
        >
          Remove prod-db
        </ResponsiveAlertDialogTrigger>
        <ResponsiveAlertDialog handle={handle}>
          {({ payload }) => (
            <ResponsiveAlertDialogContent>
              <ResponsiveAlertDialogTitle>
                Remove {payload?.name ?? "item"}?
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogFooter>
                <ResponsiveAlertDialogCancel>
                  Cancel
                </ResponsiveAlertDialogCancel>
                <ResponsiveAlertDialogAction>
                  Remove
                </ResponsiveAlertDialogAction>
              </ResponsiveAlertDialogFooter>
            </ResponsiveAlertDialogContent>
          )}
        </ResponsiveAlertDialog>
      </div>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).toContain("Remove prod-db")
  })

  it("resolves detached trigger surface from its own handle rather than a nested parent overlay context", () => {
    const handle = createResponsiveOverlayHandle<{ readonly name: string }>()
    handle.setActiveSurface("alert-dialog", null)

    const parentSheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "right" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const html = renderToString(
      <ResponsiveOverlayProvider value={parentSheetContext}>
        <ResponsiveAlertDialogTrigger
          handle={handle}
          id="nested-detached-alert"
          payload={{ name: "prod-db" }}
        >
          Remove inside sheet
        </ResponsiveAlertDialogTrigger>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="right"')
  })

  it("omits dismissal opt-out props from public ResponsiveAlertDialogProps and ResponsiveAlertDialogContentProps types while exposing innerClassName", () => {
    type Keys = keyof ResponsiveAlertDialogProps
    expectTypeOf<"modal">().not.toExtend<Keys>()
    expectTypeOf<"disablePointerDismissal">().not.toExtend<Keys>()
    expectTypeOf<"showCloseButton">().not.toExtend<Keys>()
    expectTypeOf<"drawerProps">().not.toExtend<Keys>()
    expectTypeOf<"sheetProps">().not.toExtend<Keys>()
    expectTypeOf<"snapPoints">().not.toExtend<Keys>()

    type ContentKeys =
      keyof import("@/components/ui/responsive-alert-dialog").ResponsiveAlertDialogContentProps
    expectTypeOf<"showCloseButton">().not.toExtend<ContentKeys>()
    expectTypeOf<"closeIcon">().not.toExtend<ContentKeys>()
    expectTypeOf<"innerClassName">().toExtend<ContentKeys>()
  })

  it("resolves Base UI function-form className on ResponsiveAlertDialogAction with ButtonState before stock cn()", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const actionClassName = (state: { readonly disabled: boolean }) =>
      state.disabled ? "tracking-widest" : "tracking-tight"
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <ResponsiveAlertDialog>
          <ResponsiveAlertDialogAction className={actionClassName}>
            Confirm
          </ResponsiveAlertDialogAction>
          <ResponsiveAlertDialogAction disabled className={actionClassName}>
            Locked
          </ResponsiveAlertDialogAction>
        </ResponsiveAlertDialog>
      </ResponsiveProvider>,
    )

    expect(html).toContain("tracking-tight")
    expect(html).toContain("tracking-widest")
  })

  it("aligns ResponsiveAlertDialogCancel className typing and runtime with ResponsiveAlertDialogAction and updates demo copy/coverage", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity on Cancel
    const cancelClassName = (state: { readonly disabled: boolean }) =>
      state.disabled ? "tracking-widest" : "tracking-tight"
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <ResponsiveAlertDialog>
          <ResponsiveAlertDialogCancel className={cancelClassName}>
            Keep
          </ResponsiveAlertDialogCancel>
          <ResponsiveAlertDialogCancel disabled className={cancelClassName}>
            Locked cancel
          </ResponsiveAlertDialogCancel>
        </ResponsiveAlertDialog>
      </ResponsiveProvider>,
    )

    expect(html).toContain("tracking-tight")
    expect(html).toContain("tracking-widest")

    const demoHtml = renderToString(<ResponsiveAlertDialogDemo />)
    expect(demoHtml).not.toContain("Deleting...")
    expect(demoHtml).toContain("Compact confirm")
  })
})

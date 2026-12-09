import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it } from "vitest"

import { SysthemeAlertDialogDemo } from "../../../registry/shadcn/examples/overlays/systheme-alert-dialog-demo"
import {
  SysthemeAlertDialog,
  SysthemeAlertDialogAction,
  SysthemeAlertDialogCancel,
  SysthemeAlertDialogContent,
  SysthemeAlertDialogDescription,
  SysthemeAlertDialogFooter,
  SysthemeAlertDialogHeader,
  SysthemeAlertDialogMedia,
  SysthemeAlertDialogTitle,
  SysthemeAlertDialogTrigger,
  type SysthemeAlertDialogProps,
} from "@/components/ui/systheme-alert-dialog"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("SysthemeAlertDialog SSR & manifest invariants", () => {
  it("renders deterministically on the server at default ssrBreakpoint (md -> alert-dialog)", () => {
    const html = renderToString(
      <SysthemeAlertDialog>
        <SysthemeAlertDialogTrigger>Delete item</SysthemeAlertDialogTrigger>
        <SysthemeAlertDialogContent>
          <SysthemeAlertDialogHeader>
            <SysthemeAlertDialogMedia>!</SysthemeAlertDialogMedia>
            <SysthemeAlertDialogTitle>Delete project?</SysthemeAlertDialogTitle>
            <SysthemeAlertDialogDescription>
              This action cannot be undone.
            </SysthemeAlertDialogDescription>
          </SysthemeAlertDialogHeader>
          <SysthemeAlertDialogFooter>
            <SysthemeAlertDialogCancel>Cancel</SysthemeAlertDialogCancel>
            <SysthemeAlertDialogAction>Delete</SysthemeAlertDialogAction>
          </SysthemeAlertDialogFooter>
        </SysthemeAlertDialogContent>
      </SysthemeAlertDialog>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).not.toContain("data-edge=")
    expect(html).toContain("Delete item")
  })

  it("renders drawer or sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeAlertDialog>
          <SysthemeAlertDialogTrigger>Delete mobile</SysthemeAlertDialogTrigger>
          <SysthemeAlertDialogContent>
            <SysthemeAlertDialogTitle>
              Mobile confirmation
            </SysthemeAlertDialogTitle>
          </SysthemeAlertDialogContent>
        </SysthemeAlertDialog>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <SysthemeAlertDialog
        responsive={{
          base: "drawer",
          md: "sheet-left",
        }}
      >
        <SysthemeAlertDialogTrigger>Delete panel</SysthemeAlertDialogTrigger>
        <SysthemeAlertDialogContent>
          <SysthemeAlertDialogTitle>
            Sheet confirmation
          </SysthemeAlertDialogTitle>
        </SysthemeAlertDialogContent>
      </SysthemeAlertDialog>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
  })

  it("renders detached handle triggers deterministically on the server without throwing", () => {
    const handle = createResponsiveOverlayHandle<{ readonly name: string }>()

    const html = renderToString(
      <div>
        <SysthemeAlertDialogTrigger
          handle={handle}
          id="row-1"
          payload={{ name: "prod-db" }}
        >
          Remove prod-db
        </SysthemeAlertDialogTrigger>
        <SysthemeAlertDialog handle={handle}>
          {({ payload }) => (
            <SysthemeAlertDialogContent>
              <SysthemeAlertDialogTitle>
                Remove {payload?.name ?? "item"}?
              </SysthemeAlertDialogTitle>
              <SysthemeAlertDialogFooter>
                <SysthemeAlertDialogCancel>Cancel</SysthemeAlertDialogCancel>
                <SysthemeAlertDialogAction>Remove</SysthemeAlertDialogAction>
              </SysthemeAlertDialogFooter>
            </SysthemeAlertDialogContent>
          )}
        </SysthemeAlertDialog>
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
        <SysthemeAlertDialogTrigger
          handle={handle}
          id="nested-detached-alert"
          payload={{ name: "prod-db" }}
        >
          Remove inside sheet
        </SysthemeAlertDialogTrigger>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="right"')
  })

  it("omits dismissal opt-out props from public SysthemeAlertDialogProps and SysthemeAlertDialogContentProps types while exposing innerClassName", () => {
    type Keys = keyof SysthemeAlertDialogProps
    expectTypeOf<"modal">().not.toExtend<Keys>()
    expectTypeOf<"disablePointerDismissal">().not.toExtend<Keys>()
    expectTypeOf<"showCloseButton">().not.toExtend<Keys>()
    expectTypeOf<"drawerProps">().not.toExtend<Keys>()
    expectTypeOf<"sheetProps">().not.toExtend<Keys>()
    expectTypeOf<"snapPoints">().not.toExtend<Keys>()

    type ContentKeys =
      keyof import("@/components/ui/systheme-alert-dialog").SysthemeAlertDialogContentProps
    expectTypeOf<"showCloseButton">().not.toExtend<ContentKeys>()
    expectTypeOf<"closeIcon">().not.toExtend<ContentKeys>()
    expectTypeOf<"innerClassName">().toExtend<ContentKeys>()
  })

  it("resolves Base UI function-form className on SysthemeAlertDialogAction with ButtonState before stock cn()", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const actionClassName = (state: { readonly disabled: boolean }) =>
      state.disabled ? "tracking-widest" : "tracking-tight"
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <SysthemeAlertDialog>
          <SysthemeAlertDialogAction className={actionClassName}>
            Confirm
          </SysthemeAlertDialogAction>
          <SysthemeAlertDialogAction disabled className={actionClassName}>
            Locked
          </SysthemeAlertDialogAction>
        </SysthemeAlertDialog>
      </ResponsiveProvider>,
    )

    expect(html).toContain("tracking-tight")
    expect(html).toContain("tracking-widest")
  })

  it("aligns SysthemeAlertDialogCancel className typing and runtime with SysthemeAlertDialogAction and updates demo copy/coverage", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity on Cancel
    const cancelClassName = (state: { readonly disabled: boolean }) =>
      state.disabled ? "tracking-widest" : "tracking-tight"
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <SysthemeAlertDialog>
          <SysthemeAlertDialogCancel className={cancelClassName}>
            Keep
          </SysthemeAlertDialogCancel>
          <SysthemeAlertDialogCancel disabled className={cancelClassName}>
            Locked cancel
          </SysthemeAlertDialogCancel>
        </SysthemeAlertDialog>
      </ResponsiveProvider>,
    )

    expect(html).toContain("tracking-tight")
    expect(html).toContain("tracking-widest")

    const demoHtml = renderToString(<SysthemeAlertDialogDemo />)
    expect(demoHtml).not.toContain("Deleting...")
    expect(demoHtml).toContain("Compact confirm")
  })
})

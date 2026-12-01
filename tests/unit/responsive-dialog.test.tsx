import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/ui/responsive-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("ResponsiveDialog SSR", () => {
  it("renders deterministically on the server at default ssrBreakpoint (md -> dialog)", () => {
    const html = renderToString(
      <ResponsiveDialog>
        <ResponsiveDialogTrigger>Open dialog</ResponsiveDialogTrigger>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Edit profile</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              Update your account details.
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogBody>Body content</ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <ResponsiveDialogClose>Cancel</ResponsiveDialogClose>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).not.toContain("data-edge=")
    expect(html).toContain("Open dialog")
  })

  it("renders drawer or sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveDialog>
          <ResponsiveDialogTrigger>Open mobile</ResponsiveDialogTrigger>
          <ResponsiveDialogContent>
            <ResponsiveDialogTitle>Mobile drawer</ResponsiveDialogTitle>
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveDialog
        responsive={{ base: "drawer", md: { surface: "sheet", edge: "left" } }}
      >
        <ResponsiveDialogTrigger>Open panel</ResponsiveDialogTrigger>
        <ResponsiveDialogContent>
          <ResponsiveDialogTitle>Side sheet</ResponsiveDialogTitle>
        </ResponsiveDialogContent>
      </ResponsiveDialog>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
  })

  it("renders detached handle triggers deterministically on the server without throwing", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()

    const html = renderToString(
      <div>
        <ResponsiveDialogTrigger
          handle={handle}
          id="row-1"
          payload={{ id: "1" }}
        >
          Edit row 1
        </ResponsiveDialogTrigger>
        <ResponsiveDialog handle={handle}>
          {({ payload }) => (
            <ResponsiveDialogContent>
              <ResponsiveDialogTitle>
                Row {payload?.id ?? "none"}
              </ResponsiveDialogTitle>
            </ResponsiveDialogContent>
          )}
        </ResponsiveDialog>
      </div>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).toContain("Edit row 1")
  })
})

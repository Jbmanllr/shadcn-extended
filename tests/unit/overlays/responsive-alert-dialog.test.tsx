import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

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
        edge: "right",
        swipeDirection: undefined,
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

  it("declares exact capability-isolated dependencies with zero use-input-capability and zero icon library dependency", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/ui/overlays/responsive-alert-dialog.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly name: string
      readonly type: string
      readonly dependencies: readonly string[]
      readonly registryDependencies: readonly string[]
      readonly meta: { readonly base: string; readonly tier: number }
    }

    expect(manifest.name).toBe("responsive-alert-dialog")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 3 })
    expect(manifest.dependencies).toEqual(["@base-ui/react", "cn"])
    expect(manifest.registryDependencies).toEqual([
      "alert-dialog",
      "drawer",
      "sheet",
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-engine",
    ])
    expect(manifest.registryDependencies.join(",")).not.toContain(
      "use-input-capability",
    )
    expect(manifest.dependencies.join(",")).not.toContain("lucide-react")

    const demoManifestPath = path.resolve(
      process.cwd(),
      "registry/base/examples/overlays/responsive-alert-dialog-demo.manifest.json",
    )
    const demoManifest = JSON.parse(
      fs.readFileSync(demoManifestPath, "utf8"),
    ) as {
      readonly name: string
      readonly type: string
      readonly dependencies: readonly string[]
      readonly registryDependencies: readonly string[]
      readonly meta: { readonly base: string; readonly tier: number }
    }

    expect(demoManifest.name).toBe("responsive-alert-dialog-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(demoManifest.dependencies).toEqual(["lucide-react"])
    expect(demoManifest.registryDependencies).toEqual([
      "button",
      "field",
      "input",
      "spinner",
      "Jbmanllr/shadcn-extended/responsive-alert-dialog",
      "Jbmanllr/shadcn-extended/responsive-overlay",
    ])
    expect(demoManifest.registryDependencies.join(",")).not.toContain(
      "use-input-capability",
    )
  })
})

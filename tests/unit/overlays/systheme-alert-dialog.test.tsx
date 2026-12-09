import type { ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import { SysthemeAlertDialogDemo } from "../../../registry/shadcn/examples/overlays/systheme-alert-dialog-demo"
import { sheetSurface } from "@/components/ui/sheet-surface"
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
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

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

  it("renders drawer or opt-in sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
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
        sheetSurface={sheetSurface}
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

  it("enforces compile-time sheetSurface narrowing and falls back to drawer at runtime when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" requires opting into sheetSurface
    const invalidProps: SysthemeAlertDialogProps = {
      responsive: { base: "drawer", md: "sheet" },
    }
    expect(invalidProps).toBeDefined()

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="md"
        defaultResponsive={{ base: "drawer", md: "sheet-left" }}
      >
        <SysthemeAlertDialog>
          <SysthemeAlertDialogTrigger>Fallback</SysthemeAlertDialogTrigger>
          <SysthemeAlertDialogContent>
            <SysthemeAlertDialogTitle>Fallback</SysthemeAlertDialogTitle>
          </SysthemeAlertDialogContent>
        </SysthemeAlertDialog>
      </ResponsiveProvider>,
    )

    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders detached handle triggers deterministically on the server without throwing", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly name: string }>()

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

  it("resolves detached trigger surface from its own handle rather than a nested parent SysthemeAlertDialog context", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly name: string }>()
    handle.setActiveSurface("alert-dialog", null)

    const html = renderToString(
      <SysthemeAlertDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet-right", md: "sheet-right" }}
        defaultOpen
      >
        <SysthemeAlertDialogTrigger
          handle={handle}
          id="nested-detached-alert"
          payload={{ name: "prod-db" }}
        >
          Remove inside sheet
        </SysthemeAlertDialogTrigger>
      </SysthemeAlertDialog>,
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

  it("skips unfocusable Cancel inside hidden, inert, disabled-fieldset, non-visible, or negative-tabIndex ancestors and falls back to usable Action or Base UI default (astra:F11)", () => {
    let capturedInitialFocus: ((openType: string) => unknown) | null = null
    let capturedCancelRef: ((node: HTMLElement | null) => void) | null = null
    let capturedActionRef: ((node: HTMLElement | null) => void) | null = null

    function CaptureCancel({
      onCapture,
    }: {
      readonly onCapture: (
        ref: ((node: HTMLElement | null) => void) | null,
      ) => void
    }) {
      const el = SysthemeAlertDialogCancel({ children: "Cancel" }) as {
        readonly props?: { readonly ref?: (node: HTMLElement | null) => void }
      }
      onCapture(el.props?.ref ?? null)
      return null
    }

    function CaptureAction({
      onCapture,
    }: {
      readonly onCapture: (
        ref: ((node: HTMLElement | null) => void) | null,
      ) => void
    }) {
      const el = SysthemeAlertDialogAction({ children: "Delete" }) as {
        readonly props?: { readonly ref?: (node: HTMLElement | null) => void }
      }
      onCapture(el.props?.ref ?? null)
      return null
    }

    function CaptureContent({
      onCapture,
    }: {
      readonly onCapture: (fn: ((openType: string) => unknown) | null) => void
    }) {
      const el = SysthemeAlertDialogContent({
        children: (
          <>
            <CaptureCancel
              onCapture={(ref) => {
                capturedCancelRef = ref
              }}
            />
            <CaptureAction
              onCapture={(ref) => {
                capturedActionRef = ref
              }}
            />
          </>
        ),
      }) as {
        readonly props?: {
          readonly initialFocus?: (openType: string) => unknown
          readonly children?: React.ReactNode
        }
      }
      onCapture(el.props?.initialFocus ?? null)
      return el.props?.children ?? null
    }

    vi.stubGlobal("document", { activeElement: null })
    try {
      renderToString(
        <SysthemeAlertDialog responsive="base" defaultOpen>
          <CaptureContent
            onCapture={(fn) => {
              capturedInitialFocus = fn
            }}
          />
        </SysthemeAlertDialog>,
      )

      expect(capturedInitialFocus).toBeTypeOf("function")
      expect(capturedCancelRef).toBeTypeOf("function")
      expect(capturedActionRef).toBeTypeOf("function")

      function makeButton(options: {
        readonly isConnected?: boolean
        readonly hiddenAncestor?: boolean
        readonly inertAncestor?: boolean
        readonly matchesDisabled?: boolean
        readonly tabIndex?: number
        readonly checkVisibilityResult?: boolean
        readonly computedDisplay?: string
        readonly computedVisibility?: string
      }) {
        const display = options.computedDisplay ?? "inline-flex"
        const visibility = options.computedVisibility ?? "visible"
        return {
          isConnected: options.isConnected ?? true,
          tabIndex: options.tabIndex ?? 0,
          parentElement: null,
          ownerDocument: {
            defaultView: {
              getComputedStyle: () => ({ display, visibility }),
            },
          },
          hasAttribute: () => false,
          getAttribute: () => null,
          closest(selector: string) {
            if (selector === "[hidden]") {
              return options.hiddenAncestor ? {} : null
            }
            if (selector === "[inert]") {
              return options.inertAncestor ? {} : null
            }
            return null
          },
          matches(selector: string) {
            return selector === ":disabled" && Boolean(options.matchesDisabled)
          },
          ...(options.checkVisibilityResult !== undefined
            ? {
                checkVisibility: () => options.checkVisibilityResult,
              }
            : {}),
        } as unknown as HTMLElement
      }

      const usableAction = makeButton({})
      capturedActionRef!(usableAction)

      capturedCancelRef!(makeButton({ hiddenAncestor: true }))
      expect(capturedInitialFocus!("keyboard")).toBe(usableAction)

      capturedCancelRef!(makeButton({ inertAncestor: true }))
      expect(capturedInitialFocus!("keyboard")).toBe(usableAction)

      capturedCancelRef!(makeButton({ matchesDisabled: true }))
      expect(capturedInitialFocus!("keyboard")).toBe(usableAction)

      capturedCancelRef!(makeButton({ computedDisplay: "none" }))
      expect(capturedInitialFocus!("keyboard")).toBe(usableAction)

      capturedCancelRef!(makeButton({ computedVisibility: "hidden" }))
      expect(capturedInitialFocus!("keyboard")).toBe(usableAction)

      capturedCancelRef!(makeButton({ tabIndex: -1 }))
      expect(capturedInitialFocus!("keyboard")).toBe(usableAction)

      capturedCancelRef!(makeButton({ checkVisibilityResult: false }))
      expect(capturedInitialFocus!("keyboard")).toBe(usableAction)

      capturedActionRef!(makeButton({ inertAncestor: true }))
      expect(capturedInitialFocus!("keyboard")).toBe(true)

      const usableCancel = makeButton({ checkVisibilityResult: true })
      capturedCancelRef!(usableCancel)
      expect(capturedInitialFocus!("keyboard")).toBe(usableCancel)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("applies Tailwind v4-safe motion-reduce suppression on alert-dialog Content and ships alert-dialog-overlay CSS via alert-drawer-surface without requiring dialog-surface", async () => {
    const requiredTokens = [
      "motion-reduce:animate-none",
      "motion-reduce:data-open:animate-none",
      "motion-reduce:data-closed:animate-none",
      "motion-reduce:transition-none",
      "motion-reduce:duration-0",
    ] as const

    let contentClassName: string | undefined
    function CaptureAlertDialogContent({
      onCapture,
    }: {
      readonly onCapture: (className: string | undefined) => void
    }) {
      const element = SysthemeAlertDialogContent({
        children: <span>Confirm delete</span>,
      }) as ReactElement<{ readonly className?: string }>
      onCapture(element.props.className)
      return null
    }

    renderToString(
      <SysthemeAlertDialog responsive="base">
        <CaptureAlertDialogContent
          onCapture={(cls) => {
            contentClassName = cls
          }}
        />
      </SysthemeAlertDialog>,
    )

    expect(contentClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(contentClassName).toContain(token)
    }

    const { readFileSync } = await import("node:fs")
    const { resolve } = await import("node:path")
    const alertDialogManifest = JSON.parse(
      readFileSync(
        resolve(
          process.cwd(),
          "registry/shadcn/ui/overlays/systheme-alert-dialog.manifest.json",
        ),
        "utf8",
      ),
    ) as {
      readonly registryDependencies?: readonly string[]
    }
    expect(alertDialogManifest.registryDependencies).toContain(
      "Jbmanllr/systheme/alert-drawer-surface",
    )
    expect(alertDialogManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/dialog-surface",
    )
    expect(alertDialogManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
    )

    const alertDrawerSurfaceManifest = JSON.parse(
      readFileSync(
        resolve(
          process.cwd(),
          "registry/shadcn/ui/foundation/surfaces/alert-drawer-surface.manifest.json",
        ),
        "utf8",
      ),
    ) as {
      readonly css?: Record<string, Record<string, Record<string, string>>>
    }
    const reducedMotionRules =
      alertDrawerSurfaceManifest.css?.[
        "@media (prefers-reduced-motion: reduce)"
      ] ?? {}
    const selectors = Object.keys(reducedMotionRules)
    expect(
      selectors.some((selector) =>
        selector.includes('[data-slot="alert-dialog-overlay"]'),
      ),
    ).toBe(true)
  })
})

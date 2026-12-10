import { act, type ReactElement, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import { AdaptiveAlertDialogDemo } from "../../../registry/shadcn/examples/overlays/adaptive-alert-dialog-demo"
import {
  AlertDrawerSurfaceCancel,
  AlertDrawerSurfaceRoot,
} from "@/components/ui/alert-drawer-surface"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveAlertDialog,
  AdaptiveAlertDialogAction,
  AdaptiveAlertDialogCancel,
  AdaptiveAlertDialogContent,
  AdaptiveAlertDialogDescription,
  AdaptiveAlertDialogFooter,
  AdaptiveAlertDialogHeader,
  AdaptiveAlertDialogMedia,
  AdaptiveAlertDialogTitle,
  AdaptiveAlertDialogTrigger,
  type AdaptiveAlertDialogProps,
} from "@/components/ui/adaptive-alert-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

describe("AdaptiveAlertDialog SSR & manifest invariants", () => {
  it("renders deterministically on the server at default ssrBreakpoint (md -> alert-dialog)", () => {
    const html = renderToString(
      <AdaptiveAlertDialog>
        <AdaptiveAlertDialogTrigger>Delete item</AdaptiveAlertDialogTrigger>
        <AdaptiveAlertDialogContent>
          <AdaptiveAlertDialogHeader>
            <AdaptiveAlertDialogMedia>!</AdaptiveAlertDialogMedia>
            <AdaptiveAlertDialogTitle>Delete project?</AdaptiveAlertDialogTitle>
            <AdaptiveAlertDialogDescription>
              This action cannot be undone.
            </AdaptiveAlertDialogDescription>
          </AdaptiveAlertDialogHeader>
          <AdaptiveAlertDialogFooter>
            <AdaptiveAlertDialogCancel>Cancel</AdaptiveAlertDialogCancel>
            <AdaptiveAlertDialogAction>Delete</AdaptiveAlertDialogAction>
          </AdaptiveAlertDialogFooter>
        </AdaptiveAlertDialogContent>
      </AdaptiveAlertDialog>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).not.toContain("data-edge=")
    expect(html).toContain("Delete item")
  })

  it("renders drawer or opt-in sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveAlertDialog>
          <AdaptiveAlertDialogTrigger>Delete mobile</AdaptiveAlertDialogTrigger>
          <AdaptiveAlertDialogContent>
            <AdaptiveAlertDialogTitle>
              Mobile confirmation
            </AdaptiveAlertDialogTitle>
          </AdaptiveAlertDialogContent>
        </AdaptiveAlertDialog>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <AdaptiveAlertDialog
        sheetSurface={sheetSurface}
        responsive={{
          base: "drawer",
          md: "sheet-left",
        }}
      >
        <AdaptiveAlertDialogTrigger>Delete panel</AdaptiveAlertDialogTrigger>
        <AdaptiveAlertDialogContent>
          <AdaptiveAlertDialogTitle>
            Sheet confirmation
          </AdaptiveAlertDialogTitle>
        </AdaptiveAlertDialogContent>
      </AdaptiveAlertDialog>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
  })

  it("enforces compile-time sheetSurface narrowing and falls back to drawer at runtime when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" requires opting into sheetSurface
    const invalidProps: AdaptiveAlertDialogProps = {
      responsive: { base: "drawer", md: "sheet" },
    }
    expect(invalidProps).toBeDefined()

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="md"
        defaultResponsive={{ base: "drawer", md: "sheet-left" }}
      >
        <AdaptiveAlertDialog>
          <AdaptiveAlertDialogTrigger>Fallback</AdaptiveAlertDialogTrigger>
          <AdaptiveAlertDialogContent>
            <AdaptiveAlertDialogTitle>Fallback</AdaptiveAlertDialogTitle>
          </AdaptiveAlertDialogContent>
        </AdaptiveAlertDialog>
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
        <AdaptiveAlertDialogTrigger
          handle={handle}
          id="row-1"
          payload={{ name: "prod-db" }}
        >
          Remove prod-db
        </AdaptiveAlertDialogTrigger>
        <AdaptiveAlertDialog handle={handle}>
          {({ payload }) => (
            <AdaptiveAlertDialogContent>
              <AdaptiveAlertDialogTitle>
                Remove {payload?.name ?? "item"}?
              </AdaptiveAlertDialogTitle>
              <AdaptiveAlertDialogFooter>
                <AdaptiveAlertDialogCancel>Cancel</AdaptiveAlertDialogCancel>
                <AdaptiveAlertDialogAction>Remove</AdaptiveAlertDialogAction>
              </AdaptiveAlertDialogFooter>
            </AdaptiveAlertDialogContent>
          )}
        </AdaptiveAlertDialog>
      </div>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).toContain("Remove prod-db")
  })

  it("resolves detached trigger surface from its own handle rather than a nested parent AdaptiveAlertDialog context", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly name: string }>()
    handle.setActiveSurface("alert-dialog", null)

    const html = renderToString(
      <AdaptiveAlertDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet-right", md: "sheet-right" }}
        defaultOpen
      >
        <AdaptiveAlertDialogTrigger
          handle={handle}
          id="nested-detached-alert"
          payload={{ name: "prod-db" }}
        >
          Remove inside sheet
        </AdaptiveAlertDialogTrigger>
      </AdaptiveAlertDialog>,
    )

    expect(html).toContain('data-slot="alert-dialog-trigger"')
    expect(html).toContain('data-surface="alert-dialog"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="right"')
  })

  it("omits dismissal opt-out props from public AdaptiveAlertDialogProps and AdaptiveAlertDialogContentProps types while exposing innerClassName", () => {
    type Keys = keyof AdaptiveAlertDialogProps
    expectTypeOf<"modal">().not.toExtend<Keys>()
    expectTypeOf<"disablePointerDismissal">().not.toExtend<Keys>()
    expectTypeOf<"showCloseButton">().not.toExtend<Keys>()
    expectTypeOf<"drawerProps">().not.toExtend<Keys>()
    expectTypeOf<"sheetProps">().not.toExtend<Keys>()
    expectTypeOf<"snapPoints">().not.toExtend<Keys>()

    type ContentKeys =
      keyof import("@/components/ui/adaptive-alert-dialog").AdaptiveAlertDialogContentProps
    expectTypeOf<"showCloseButton">().not.toExtend<ContentKeys>()
    expectTypeOf<"closeIcon">().not.toExtend<ContentKeys>()
    expectTypeOf<"innerClassName">().toExtend<ContentKeys>()
  })

  it("resolves Base UI function-form className on AdaptiveAlertDialogAction with ButtonState before stock cn()", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const actionClassName = (state: { readonly disabled: boolean }) =>
      state.disabled ? "tracking-widest" : "tracking-tight"
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <AdaptiveAlertDialog>
          <AdaptiveAlertDialogAction className={actionClassName}>
            Confirm
          </AdaptiveAlertDialogAction>
          <AdaptiveAlertDialogAction disabled className={actionClassName}>
            Locked
          </AdaptiveAlertDialogAction>
        </AdaptiveAlertDialog>
      </ResponsiveProvider>,
    )

    expect(html).toContain("tracking-tight")
    expect(html).toContain("tracking-widest")
  })

  it("aligns AdaptiveAlertDialogCancel className typing and runtime with AdaptiveAlertDialogAction and updates demo copy/coverage", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity on Cancel
    const cancelClassName = (state: { readonly disabled: boolean }) =>
      state.disabled ? "tracking-widest" : "tracking-tight"
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <AdaptiveAlertDialog>
          <AdaptiveAlertDialogCancel className={cancelClassName}>
            Keep
          </AdaptiveAlertDialogCancel>
          <AdaptiveAlertDialogCancel disabled className={cancelClassName}>
            Locked cancel
          </AdaptiveAlertDialogCancel>
        </AdaptiveAlertDialog>
      </ResponsiveProvider>,
    )

    expect(html).toContain("tracking-tight")
    expect(html).toContain("tracking-widest")

    const demoHtml = renderToString(<AdaptiveAlertDialogDemo />)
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
      const el = AdaptiveAlertDialogCancel({ children: "Cancel" }) as {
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
      const el = AdaptiveAlertDialogAction({ children: "Delete" }) as {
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
      const el = AdaptiveAlertDialogContent({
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
        <AdaptiveAlertDialog responsive="base" defaultOpen>
          <CaptureContent
            onCapture={(fn) => {
              capturedInitialFocus = fn
            }}
          />
        </AdaptiveAlertDialog>,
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
      const element = AdaptiveAlertDialogContent({
        children: <span>Confirm delete</span>,
      }) as ReactElement<{ readonly className?: string }>
      onCapture(element.props.className)
      return null
    }

    renderToString(
      <AdaptiveAlertDialog responsive="base">
        <CaptureAlertDialogContent
          onCapture={(cls) => {
            contentClassName = cls
          }}
        />
      </AdaptiveAlertDialog>,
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
          "registry/shadcn/ui/overlays/adaptive-alert-dialog.manifest.json",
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

  it("preserves className on AlertDrawerSurfaceCancel when custom element or function render is passed", () => {
    const elementRenderHtml = renderToString(
      <AlertDrawerSurfaceRoot open edge="bottom">
        <AlertDrawerSurfaceCancel
          edge="bottom"
          className="tracking-widest"
          render={<a href="/cancel-link" />}
        >
          Go back
        </AlertDrawerSurfaceCancel>
      </AlertDrawerSurfaceRoot>,
    )
    expect(elementRenderHtml).toContain('href="/cancel-link"')
    expect(elementRenderHtml).toContain("tracking-widest")

    const fnRenderHtml = renderToString(
      <AlertDrawerSurfaceRoot open edge="bottom">
        <AlertDrawerSurfaceCancel
          edge="bottom"
          className="tracking-tight"
          render={(props) => <a {...props} href="/cancel-fn" />}
        >
          Back fn
        </AlertDrawerSurfaceCancel>
      </AlertDrawerSurfaceRoot>,
    )
    expect(fnRenderHtml).toContain('href="/cancel-fn"')
    expect(fnRenderHtml).toContain("tracking-tight")
  })

  it("syncs function-form render DOM id on AlertDrawerTitle and AlertDrawerDescription without sticky feedback loops", async () => {
    const prevWindow = globalThis.window
    const prevDocument = globalThis.document
    const prevActEnv = (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT

    class FakeEl {
      readonly nodeType: number
      readonly tagName: string
      readonly nodeName: string
      readonly attributes = new Map<string, string>()
      readonly children: FakeEl[] = []
      parentNode: FakeEl | null = null
      ownerDocument: unknown = null
      nodeValue: string | null = null
      constructor(tag: string, nodeType = 1) {
        this.nodeType = nodeType
        this.tagName = tag.toUpperCase()
        this.nodeName = this.tagName
      }
      get id() {
        return this.attributes.get("id") ?? ""
      }
      set id(value: string) {
        this.attributes.set("id", value)
      }
      get firstChild() {
        return this.children[0] ?? null
      }
      get lastChild() {
        return this.children[this.children.length - 1] ?? null
      }
      get nextSibling(): FakeEl | null {
        if (!this.parentNode) return null
        const idx = this.parentNode.children.indexOf(this)
        return idx >= 0 ? (this.parentNode.children[idx + 1] ?? null) : null
      }
      setAttribute(name: string, value: string) {
        this.attributes.set(name, String(value))
      }
      removeAttribute(name: string) {
        this.attributes.delete(name)
      }
      getAttribute(name: string) {
        return this.attributes.get(name) ?? null
      }
      appendChild(child: FakeEl) {
        if (child.parentNode) child.parentNode.removeChild(child)
        child.parentNode = this
        this.children.push(child)
        return child
      }
      insertBefore(child: FakeEl, refNode: FakeEl | null) {
        if (child.parentNode) child.parentNode.removeChild(child)
        child.parentNode = this
        const idx = refNode ? this.children.indexOf(refNode) : -1
        if (idx === -1) this.children.push(child)
        else this.children.splice(idx, 0, child)
        return child
      }
      removeChild(child: FakeEl) {
        const idx = this.children.indexOf(child)
        if (idx !== -1) {
          this.children.splice(idx, 1)
          child.parentNode = null
        }
        return child
      }
      addEventListener() {}
      removeEventListener() {}
    }

    const fakeDoc = {
      nodeType: 9,
      documentElement: new FakeEl("html"),
      body: new FakeEl("body"),
      createElement: (tag: string) => {
        const el = new FakeEl(tag, 1)
        el.ownerDocument = fakeDoc
        return el
      },
      createTextNode: (text: string) => {
        const node = new FakeEl("#text", 3)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      createComment: (text: string) => {
        const node = new FakeEl("#comment", 8)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      Node: FakeEl,
      Element: FakeEl,
      HTMLElement: FakeEl,
      HTMLIFrameElement: class {},
      addEventListener() {},
      removeEventListener() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: fakeWin,
    })
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: fakeDoc,
    })
    ;(
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const observedTitleIds: Array<string | undefined> = []
    const observedDescIds: Array<string | undefined> = []

    vi.resetModules()
    vi.doMock("@/components/ui/drawer", () => ({
      Drawer: (props: { readonly children?: ReactNode }) => (
        <div>{props.children}</div>
      ),
      DrawerTrigger: (props: { readonly children?: ReactNode }) => (
        <button type="button">{props.children}</button>
      ),
      DrawerClose: (props: { readonly children?: ReactNode }) => (
        <button type="button">{props.children}</button>
      ),
      DrawerHeader: (props: { readonly children?: ReactNode }) => (
        <div>{props.children}</div>
      ),
      DrawerFooter: (props: { readonly children?: ReactNode }) => (
        <div>{props.children}</div>
      ),
      DrawerTitle(props: {
        readonly id?: string
        readonly ref?: React.Ref<HTMLHeadingElement>
        readonly render?: (
          p: Record<string, unknown>,
          state: object,
        ) => ReactElement
        readonly children?: ReactNode
      }) {
        observedTitleIds.push(props.id)
        if (typeof props.render === "function") {
          return props.render(
            { id: props.id, ref: props.ref, children: props.children },
            {},
          )
        }
        return (
          <h2 id={props.id} ref={props.ref}>
            {props.children}
          </h2>
        )
      },
      DrawerDescription(props: {
        readonly id?: string
        readonly ref?: React.Ref<HTMLParagraphElement>
        readonly render?: (
          p: Record<string, unknown>,
          state: object,
        ) => ReactElement
        readonly children?: ReactNode
      }) {
        observedDescIds.push(props.id)
        if (typeof props.render === "function") {
          return props.render(
            { id: props.id, ref: props.ref, children: props.children },
            {},
          )
        }
        return (
          <p id={props.id} ref={props.ref}>
            {props.children}
          </p>
        )
      },
    }))

    const container = fakeDoc.createElement("div")
    const root = createRoot(container as unknown as HTMLElement)
    try {
      const {
        AlertDrawerTitle: ScopedTitle,
        AlertDrawerDescription: ScopedDescription,
      } = await import("@/components/ui/alert-drawer")

      await act(async () => {
        root.render(
          <>
            <ScopedTitle render={(p) => <h4 {...p} id="custom-alert-title" />}>
              Confirm delete
            </ScopedTitle>
            <ScopedDescription
              render={(p) => <div {...p} id="custom-alert-desc" />}
            >
              Cannot be undone
            </ScopedDescription>
          </>,
        )
      })
      expect(observedTitleIds.at(-1)).toBe("custom-alert-title")
      expect(observedDescIds.at(-1)).toBe("custom-alert-desc")

      // Switch to a render fn without a hardcoded id -> must NOT stick to old id!
      await act(async () => {
        root.render(
          <>
            <ScopedTitle render={(p) => <h4 {...p} />}>
              Confirm delete
            </ScopedTitle>
            <ScopedDescription render={(p) => <div {...p} />}>
              Cannot be undone
            </ScopedDescription>
          </>,
        )
      })
      expect(observedTitleIds.at(-1)).not.toBe("custom-alert-title")
      expect(observedDescIds.at(-1)).not.toBe("custom-alert-desc")
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.doUnmock("@/components/ui/drawer")
      vi.resetModules()
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: prevWindow,
      })
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: prevDocument,
      })
      ;(
        globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    }
  })
})

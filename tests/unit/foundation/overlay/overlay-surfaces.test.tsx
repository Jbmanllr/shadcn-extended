import fs from "node:fs"
import path from "node:path"
import { act, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { registryItemCssSchema } from "shadcn/schema"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  AlertDrawerSurfaceAction,
  AlertDrawerSurfaceCancel,
  AlertDrawerSurfaceContent,
  AlertDrawerSurfaceDescription,
  AlertDrawerSurfaceFooter,
  AlertDrawerSurfaceHeader,
  AlertDrawerSurfaceRoot,
  AlertDrawerSurfaceTitle,
  AlertDrawerSurfaceTrigger,
} from "@/components/ui/alert-drawer-surface"
import {
  DialogSurfaceBody,
  DialogSurfaceContent,
  DialogSurfaceDescription,
  DialogSurfaceFooter,
  DialogSurfaceHeader,
  DialogSurfaceRoot,
  DialogSurfaceTitle,
  DialogSurfaceTrigger,
} from "@/components/ui/dialog-surface"
import {
  DrawerSurfaceBody,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
  useNestedDrawerFinalFocus,
} from "@/components/ui/drawer-surface"
import {
  PopoverSurfaceBody,
  PopoverSurfaceContent,
  PopoverSurfaceDescription,
  PopoverSurfaceFooter,
  PopoverSurfaceHeader,
  PopoverSurfaceRoot,
  PopoverSurfaceTitle,
  PopoverSurfaceTrigger,
} from "@/components/ui/popover-surface"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  sheetSurface,
  SheetSurfaceBody,
  SheetSurfaceContent,
  SheetSurfaceDescription,
  SheetSurfaceFooter,
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTitle,
  SheetSurfaceTrigger,
} from "@/components/ui/sheet-surface"
import {
  useAdaptiveOverlay,
  useSheetSurfaceGuard,
  type UseAdaptiveOverlayOptions,
} from "@/hooks/use-adaptive-overlay"
import {
  resolveSheetSurfaceFallback,
  type HybridSheetSurfaceOptInProps,
  type OverlaySheetSurfaceAdapter,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import { validateCapabilityIsolation } from "../../../../scripts/lib/capability-isolation.mjs"
import {
  extractImportSpecifiers,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"

interface MinimalTextNode {
  readonly nodeType: 3
  nodeValue: string
  parentNode: MinimalElement | null
  ownerDocument: MinimalDocument
  readonly nextSibling: MinimalNode | null
  readonly previousSibling: MinimalNode | null
}

type MinimalNode = MinimalElement | MinimalTextNode

interface MinimalElement {
  readonly nodeType: 1
  readonly nodeName: string
  readonly tagName: string
  readonly attributes: Map<string, string>
  readonly children: MinimalNode[]
  parentNode: MinimalElement | null
  namespaceURI: string
  ownerDocument: MinimalDocument
  isConnected: boolean
  textContent: string
  readonly firstChild: MinimalNode | null
  readonly nextSibling: MinimalNode | null
  readonly previousSibling: MinimalNode | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  getAttribute(name: string): string | null
  appendChild(child: MinimalNode): MinimalNode
  insertBefore(child: MinimalNode, before: MinimalNode | null): MinimalNode
  removeChild(child: MinimalNode): MinimalNode
  addEventListener(): void
  removeEventListener(): void
}

interface MinimalDocument {
  readonly nodeType: 9
  readonly defaultView: typeof window
  readonly body: MinimalElement
  readonly documentElement: MinimalElement
  activeElement: MinimalElement | null
  createElement(tag: string): MinimalElement
  createTextNode(text: string): MinimalTextNode
  getElementById(): null
  addEventListener(): void
  removeEventListener(): void
}

let activeTeardown: (() => void) | null = null

function installMinimalDom(initialWidthPx = 400): {
  readonly container: MinimalElement
  readonly createConnectedElement: (tag?: string) => HTMLElement
  readonly teardown: () => void
} {
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const prevActEnv = (
    globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT

  const matchMedia = (query: string): MediaQueryList => {
    const remMatch = /\(min-width:\s*([\d.]+)rem\)/.exec(query)
    const pxMatch = /\(min-width:\s*([\d.]+)px\)/.exec(query)
    const matches =
      remMatch !== null
        ? initialWidthPx >= Number(remMatch[1]) * 16
        : pxMatch !== null
          ? initialWidthPx >= Number(pxMatch[1])
          : false
    return {
      media: query,
      matches,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    } as unknown as MediaQueryList
  }

  class FakeHTMLElement {
    isConnected = true
    ownerDocument: MinimalDocument | null = null
  }
  class FakeHTMLIFrameElement {}

  const fakeWin = {
    matchMedia,
    HTMLElement: FakeHTMLElement,
    HTMLIFrameElement: FakeHTMLIFrameElement,
  } as unknown as typeof window

  function createEl(
    tag: string,
    ownerDocument: MinimalDocument,
  ): MinimalElement {
    const children: MinimalNode[] = []
    const attributes = new Map<string, string>()
    const el: MinimalElement = {
      nodeType: 1,
      nodeName: tag.toUpperCase(),
      tagName: tag.toUpperCase(),
      attributes,
      children,
      parentNode: null,
      namespaceURI: "http://www.w3.org/1999/xhtml",
      ownerDocument,
      isConnected: true,
      get textContent() {
        return children
          .map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent))
          .join("")
      },
      set textContent(val: string) {
        children.length = 0
        if (val.length > 0) {
          children.push(ownerDocument.createTextNode(val))
        }
      },
      get firstChild() {
        return children[0] ?? null
      },
      get nextSibling() {
        if (!el.parentNode) return null
        const idx = el.parentNode.children.indexOf(el)
        return idx >= 0 ? (el.parentNode.children[idx + 1] ?? null) : null
      },
      get previousSibling() {
        if (!el.parentNode) return null
        const idx = el.parentNode.children.indexOf(el)
        return idx > 0 ? (el.parentNode.children[idx - 1] ?? null) : null
      },
      setAttribute(name, value) {
        attributes.set(name, String(value))
      },
      removeAttribute(name) {
        attributes.delete(name)
      },
      getAttribute(name) {
        return attributes.get(name) ?? null
      },
      appendChild(child) {
        if (child.parentNode) {
          child.parentNode.removeChild(child)
        }
        child.parentNode = el
        children.push(child)
        return child
      },
      insertBefore(child, before) {
        if (child.parentNode) {
          child.parentNode.removeChild(child)
        }
        child.parentNode = el
        if (before === null) {
          children.push(child)
        } else {
          const idx = children.indexOf(before)
          if (idx >= 0) {
            children.splice(idx, 0, child)
          } else {
            children.push(child)
          }
        }
        return child
      },
      removeChild(child) {
        const idx = children.indexOf(child)
        if (idx >= 0) {
          children.splice(idx, 1)
          child.parentNode = null
        }
        return child
      },
      addEventListener() {},
      removeEventListener() {},
    }
    return el
  }

  function createText(
    text: string,
    ownerDocument: MinimalDocument,
  ): MinimalTextNode {
    const node: MinimalTextNode = {
      nodeType: 3,
      nodeValue: text,
      parentNode: null,
      ownerDocument,
      get nextSibling() {
        if (!node.parentNode) return null
        const idx = node.parentNode.children.indexOf(node)
        return idx >= 0 ? (node.parentNode.children[idx + 1] ?? null) : null
      },
      get previousSibling() {
        if (!node.parentNode) return null
        const idx = node.parentNode.children.indexOf(node)
        return idx > 0 ? (node.parentNode.children[idx - 1] ?? null) : null
      },
    }
    return node
  }

  const fakeDoc = {
    nodeType: 9 as const,
    defaultView: fakeWin,
    activeElement: null as MinimalElement | null,
    createElement(tag: string) {
      return createEl(tag, fakeDoc)
    },
    createTextNode(text: string) {
      return createText(text, fakeDoc)
    },
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
  } as unknown as MinimalDocument

  const htmlEl = createEl("html", fakeDoc)
  const bodyEl = createEl("body", fakeDoc)
  htmlEl.appendChild(bodyEl)
  Object.defineProperty(fakeDoc, "documentElement", { value: htmlEl })
  Object.defineProperty(fakeDoc, "body", { value: bodyEl })

  const container = createEl("div", fakeDoc)
  bodyEl.appendChild(container)

  globalThis.window = fakeWin
  globalThis.document = fakeDoc as unknown as Document
  ;(
    globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  const teardown = () => {
    globalThis.window = prevWindow
    globalThis.document = prevDocument
    ;(
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    activeTeardown = null
  }
  activeTeardown = teardown

  return {
    container,
    createConnectedElement() {
      const el = new FakeHTMLElement()
      el.ownerDocument = fakeDoc
      return el as unknown as HTMLElement
    },
    teardown,
  }
}

function mountInMinimalDom(
  node: ReactNode,
  initialWidthPx = 400,
): {
  readonly container: MinimalElement
  readonly createConnectedElement: (tag?: string) => HTMLElement
  readonly rerender: (next: ReactNode) => void
  readonly unmount: () => void
} {
  const dom = installMinimalDom(initialWidthPx)
  const root = createRoot(dom.container as unknown as Element)
  act(() => {
    root.render(node)
  })
  return {
    container: dom.container,
    createConnectedElement: dom.createConnectedElement,
    rerender(next: ReactNode) {
      act(() => {
        root.render(next)
      })
    },
    unmount() {
      act(() => {
        root.unmount()
      })
      dom.teardown()
    },
  }
}

afterEach(() => {
  activeTeardown?.()
  vi.restoreAllMocks()
})

// --- Compile-time TypeScript narrowing checks (verified by `pnpm typecheck`) ---
type DialogOptInProps = SheetSurfaceOptInProps<"dialog">
type ContextMenuHybridOptInProps = HybridSheetSurfaceOptInProps<
  "context-menu",
  "context-menu"
>

function acceptDialogProps(_props: DialogOptInProps): void {}
function acceptHybridProps(_props: ContextMenuHybridOptInProps): void {}

function _compileTimeSheetSurfaceNarrowingProof(): void {
  // Valid without `sheetSurface`:
  acceptDialogProps({})
  acceptDialogProps({ responsive: "md" })
  acceptDialogProps({ responsive: { base: "drawer", md: "dialog" } })
  acceptDialogProps({ responsive: { base: "drawer-bottom", md: "dialog" } })
  acceptHybridProps({
    responsive: { base: "drawer", md: "context-menu" },
    coarseSurface: "drawer-bottom",
  })

  // Invalid without `sheetSurface` (must be rejected at compile time):
  // @ts-expect-error `"sheet"` is forbidden when `sheetSurface` is omitted
  acceptDialogProps({ responsive: { base: "sheet", md: "dialog" } })
  // @ts-expect-error `"sheet-left"` is forbidden when `sheetSurface` is omitted
  acceptDialogProps({ responsive: { base: "sheet-left", md: "dialog" } })
  // @ts-expect-error `sheetProps` is forbidden when `sheetSurface` is omitted
  acceptDialogProps({ sheetProps: { disablePointerDismissal: true } })
  // @ts-expect-error explicit `sheetSurface: undefined` still rejects `"sheet-right"`
  acceptDialogProps({
    sheetSurface: undefined,
    responsive: { base: "sheet-right", md: "dialog" },
  })
  // @ts-expect-error `coarseSurface="sheet"` is forbidden when `sheetSurface` is omitted
  acceptHybridProps({ coarseSurface: "sheet" })
  // @ts-expect-error `coarseSurface="sheet-left"` is forbidden when `sheetSurface` is omitted
  acceptHybridProps({ coarseSurface: "sheet-left" })
  // @ts-expect-error `"sheet"` in `responsive` is forbidden when `sheetSurface` is omitted
  acceptHybridProps({ responsive: { base: "sheet", md: "context-menu" } })
  // @ts-expect-error `sheetProps` is forbidden when `sheetSurface` is omitted
  acceptHybridProps({ sheetProps: { disablePointerDismissal: true } })

  // Valid with `sheetSurface` opted in:
  const adapter: OverlaySheetSurfaceAdapter = sheetSurface
  acceptDialogProps({
    sheetSurface: adapter,
    responsive: { base: "sheet", md: "dialog" },
    sheetProps: { disablePointerDismissal: true },
  })
  acceptDialogProps({
    sheetSurface: adapter,
    responsive: { base: "sheet-left", md: "dialog" },
  })
  acceptDialogProps({
    sheetSurface: adapter,
    responsive: { base: "drawer", md: "dialog" },
  })
  acceptHybridProps({
    sheetSurface: adapter,
    responsive: { base: "sheet-right", md: "context-menu" },
    coarseSurface: "sheet-left",
    sheetProps: { disablePointerDismissal: false },
  })
}
void _compileTimeSheetSurfaceNarrowingProof

describe("isolated per-Surface foundations & opt-in sheetSurface contract", () => {
  it("enforces zero cross-Surface imports, <= 15 members/dir, valid shadcn CSS schemas, and matching root + docs tsconfig aliases", () => {
    const surfacesDir = path.join(
      ROOT_DIR,
      "registry/shadcn/ui/foundation/surfaces",
    )
    const foundationDir = path.join(ROOT_DIR, "registry/shadcn/ui/foundation")
    const surfaceNames = [
      "drawer-surface",
      "sheet-surface",
      "dialog-surface",
      "popover-surface",
      "alert-drawer-surface",
    ] as const

    const foundationSourceMembers = fs
      .readdirSync(foundationDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() || /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name),
      )
    const surfacesSourceMembers = fs
      .readdirSync(surfacesDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() || /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name),
      )
    expect(foundationSourceMembers.length).toBeLessThanOrEqual(15)
    expect(surfacesSourceMembers.length).toBeLessThanOrEqual(15)
    expect(surfacesSourceMembers.length).toBe(5)

    const rootTsconfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "tsconfig.json"), "utf8"),
    ) as { compilerOptions: { paths: Record<string, string[]> } }
    const docsTsconfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "apps/docs/tsconfig.json"), "utf8"),
    ) as { compilerOptions: { paths: Record<string, string[]> } }
    expect(rootTsconfig.compilerOptions.paths["@/components/ui/*"]).toContain(
      "./registry/shadcn/ui/foundation/surfaces/*",
    )
    expect(docsTsconfig.compilerOptions.paths["@/components/ui/*"]).toContain(
      "../../registry/shadcn/ui/foundation/surfaces/*",
    )

    const stockSurfaceByModule: Record<(typeof surfaceNames)[number], string> =
      {
        "drawer-surface": "drawer",
        "sheet-surface": "sheet",
        "dialog-surface": "dialog",
        "popover-surface": "popover",
        "alert-drawer-surface": "drawer",
      }
    const allStockSurfaces = [
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
    ]

    for (const surfaceName of surfaceNames) {
      const filePath = path.join(surfacesDir, `${surfaceName}.tsx`)
      const manifestPath = path.join(
        surfacesDir,
        `${surfaceName}.manifest.json`,
      )
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
        readonly css?: unknown
      }
      expect(registryItemCssSchema.safeParse(manifest.css).success).toBe(true)

      const specifiers = extractImportSpecifiers(
        fs.readFileSync(filePath, "utf8"),
        `${surfaceName}.tsx`,
      )
      const allowedStock = stockSurfaceByModule[surfaceName]

      for (const otherSurface of surfaceNames) {
        if (otherSurface !== surfaceName) {
          expect(specifiers).not.toContain(`@/components/ui/${otherSurface}`)
        }
      }
      for (const stock of allStockSurfaces) {
        if (stock !== allowedStock) {
          expect(specifiers).not.toContain(`@/components/ui/${stock}`)
        }
      }
      expect(specifiers).not.toContain("@/components/ui/responsive-overlay")
      expect(specifiers).not.toContain("@/components/ui/responsive-drilldown")
    }

    const assembled = assembleRegistryObject()
    expect(
      validateCapabilityIsolation(assembled.items, {
        rootDir: ROOT_DIR,
        strictRuleKeys: true,
      }),
    ).toEqual([])
  })

  it("emits one deduplicated [systheme] dev warning and falls back to 'drawer' when global defaultResponsive resolves 'sheet' without sheetSurface", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const observedSurfaces: string[] = []

    function GlobalSheetConsumer({
      componentName,
    }: {
      readonly componentName: string
    }) {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        allowSheet: false,
        componentName,
      })
      observedSurfaces.push(overlay.surface)
      return <div data-resolved-surface={overlay.surface} />
    }

    const mounted = mountInMinimalDom(
      <ResponsiveProvider
        defaultResponsive={{ base: "sheet", md: "native" }}
        ssrBreakpoint="base"
      >
        <GlobalSheetConsumer componentName="TestGlobalSheetFallback" />
      </ResponsiveProvider>,
    )

    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("[systheme]")
    expect(warnSpy.mock.calls[0]?.[0]).toContain("TestGlobalSheetFallback")
    expect(observedSurfaces.every((s) => s === "drawer")).toBe(true)

    mounted.rerender(
      <ResponsiveProvider
        defaultResponsive={{ base: "sheet-left", md: "native" }}
        ssrBreakpoint="base"
      >
        <GlobalSheetConsumer componentName="TestGlobalSheetFallback" />
        <GlobalSheetConsumer componentName="TestGlobalSheetFallback" />
      </ResponsiveProvider>,
    )

    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(observedSurfaces.every((s) => s === "drawer")).toBe(true)
    mounted.unmount()
  })

  it("emits one deduplicated [systheme] dev warning and falls back to 'drawer' when untyped JS or useSheetSurfaceGuard resolves 'sheet' without sheetSurface", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const fallbackResult = resolveSheetSurfaceFallback<"dialog">(
      { surface: "sheet", edge: "left" },
      { allowSheet: false, defaultDrawerEdge: "bottom" },
    )
    expect(fallbackResult.didFallback).toBe(true)
    expect(fallbackResult.resolved).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })

    const allowedResult = resolveSheetSurfaceFallback<"dialog">(
      { surface: "sheet", edge: "left" },
      { allowSheet: true, defaultDrawerEdge: "bottom" },
    )
    expect(allowedResult.didFallback).toBe(false)
    expect(allowedResult.resolved).toEqual({ surface: "sheet", edge: "left" })

    const seen = { overlay: "", coarse: "" }

    function UntypedConsumer({ allowSheet }: { readonly allowSheet: boolean }) {
      const untypedResponsive = {
        base: "sheet-right",
      } as unknown as UseAdaptiveOverlayOptions<"popover">["responsive"]
      const overlay = useAdaptiveOverlay({
        responsive: untypedResponsive,
        nativeSurface: "popover",
        allowSheet,
        componentName: "TestUntypedSheetFallback",
      })
      const guardedCoarse = useSheetSurfaceGuard<"context-menu">(
        { surface: "sheet", edge: "left" },
        {
          allowSheet,
          componentName: "TestCoarseSheetFallback",
        },
      )
      seen.overlay = overlay.surface
      seen.coarse = guardedCoarse.surface
      return null
    }

    const mounted = mountInMinimalDom(<UntypedConsumer allowSheet={false} />)
    expect(warnSpy).toHaveBeenCalledTimes(2)
    expect(seen.overlay).toBe("drawer")
    expect(seen.coarse).toBe("drawer")

    mounted.rerender(<UntypedConsumer allowSheet={true} />)
    expect(seen.overlay).toBe("sheet")
    expect(seen.coarse).toBe("sheet")
    expect(warnSpy).toHaveBeenCalledTimes(2)
    mounted.unmount()
  })

  it("renders all 5 isolated surface modules cleanly (SSR + sheetSurface adapter + useNestedDrawerFinalFocus)", () => {
    // 1. DrawerSurface SSR & useNestedDrawerFinalFocus
    const drawerHtml = renderToString(
      <DrawerSurfaceRoot open edge="bottom">
        <DrawerSurfaceTrigger edge="bottom">Open Drawer</DrawerSurfaceTrigger>
        <DrawerSurfaceContent edge="bottom" showCloseButton padUnstructured>
          <DrawerSurfaceHeader edge="bottom">
            <DrawerSurfaceTitle edge="bottom">Drawer Title</DrawerSurfaceTitle>
            <DrawerSurfaceDescription edge="bottom">
              Drawer description
            </DrawerSurfaceDescription>
          </DrawerSurfaceHeader>
          <DrawerSurfaceBody edge="bottom">Drawer body</DrawerSurfaceBody>
          <DrawerSurfaceFooter edge="bottom" showCloseButton />
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    let resolvedFocusFn: ReturnType<typeof useNestedDrawerFinalFocus>
    let connectedTrigger: HTMLElement | null = null
    const closingAllRef = { current: false }

    function NestedFocusHarness({
      parentOpen,
    }: {
      readonly parentOpen: boolean
    }) {
      resolvedFocusFn = useNestedDrawerFinalFocus({
        parentOpen,
        getTriggerElement: () => connectedTrigger,
        closingAllRef,
      })
      return null
    }

    const focusMount = mountInMinimalDom(
      <NestedFocusHarness parentOpen={true} />,
    )
    connectedTrigger = focusMount.createConnectedElement("button")
    expect(typeof resolvedFocusFn).toBe("function")
    if (typeof resolvedFocusFn === "function") {
      expect(resolvedFocusFn("keyboard")).toBe(connectedTrigger)
      closingAllRef.current = true
      expect(resolvedFocusFn("keyboard")).toBe(false)
    }
    focusMount.unmount()

    // 2. SheetSurface via `sheetSurface` adapter object
    expect(sheetSurface.kind).toBe("sheet")
    expect(sheetSurface.Root).toBe(SheetSurfaceRoot)
    expect(sheetSurface.Content).toBe(SheetSurfaceContent)
    const SheetRoot = sheetSurface.Root
    const SheetContentPart = sheetSurface.Content
    const sheetHtml = renderToString(
      <SheetRoot open modal="trap-focus">
        <SheetSurfaceTrigger edge="right">Open Sheet</SheetSurfaceTrigger>
        <SheetContentPart edge="right" modal="trap-focus">
          <SheetSurfaceHeader edge="right">
            <SheetSurfaceTitle edge="right">Sheet Title</SheetSurfaceTitle>
            <SheetSurfaceDescription edge="right">
              Sheet description
            </SheetSurfaceDescription>
          </SheetSurfaceHeader>
          <SheetSurfaceBody edge="right">Sheet body</SheetSurfaceBody>
          <SheetSurfaceFooter edge="right" showCloseButton />
        </SheetContentPart>
      </SheetRoot>,
    )
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="right"')

    // 3. DialogSurface
    const dialogHtml = renderToString(
      <DialogSurfaceRoot open modal="trap-focus">
        <DialogSurfaceTrigger>Open Dialog</DialogSurfaceTrigger>
        <DialogSurfaceContent modal="trap-focus">
          <DialogSurfaceHeader>
            <DialogSurfaceTitle>Dialog Title</DialogSurfaceTitle>
            <DialogSurfaceDescription>
              Dialog description
            </DialogSurfaceDescription>
          </DialogSurfaceHeader>
          <DialogSurfaceBody>Dialog body</DialogSurfaceBody>
          <DialogSurfaceFooter showCloseButton />
        </DialogSurfaceContent>
      </DialogSurfaceRoot>,
    )
    expect(dialogHtml).toContain('data-surface="dialog"')

    // 4. PopoverSurface
    const popoverHtml = renderToString(
      <PopoverSurfaceRoot open>
        <PopoverSurfaceTrigger>Open Popover</PopoverSurfaceTrigger>
        <PopoverSurfaceContent>
          <PopoverSurfaceHeader>
            <PopoverSurfaceTitle>Popover Title</PopoverSurfaceTitle>
            <PopoverSurfaceDescription>
              Popover description
            </PopoverSurfaceDescription>
          </PopoverSurfaceHeader>
          <PopoverSurfaceBody>Popover body</PopoverSurfaceBody>
          <PopoverSurfaceFooter showCloseButton />
        </PopoverSurfaceContent>
      </PopoverSurfaceRoot>,
    )
    expect(popoverHtml).toContain('data-surface="popover"')

    // 5. AlertDrawerSurface
    const alertHtml = renderToString(
      <AlertDrawerSurfaceRoot open edge="bottom">
        <AlertDrawerSurfaceTrigger edge="bottom">
          Open Alert
        </AlertDrawerSurfaceTrigger>
        <AlertDrawerSurfaceContent edge="bottom">
          <AlertDrawerSurfaceHeader edge="bottom">
            <AlertDrawerSurfaceTitle edge="bottom">
              Delete workspace?
            </AlertDrawerSurfaceTitle>
            <AlertDrawerSurfaceDescription edge="bottom">
              This action cannot be undone.
            </AlertDrawerSurfaceDescription>
          </AlertDrawerSurfaceHeader>
          <AlertDrawerSurfaceFooter edge="bottom">
            <AlertDrawerSurfaceCancel edge="bottom">
              Cancel
            </AlertDrawerSurfaceCancel>
            <AlertDrawerSurfaceAction edge="bottom">
              Confirm
            </AlertDrawerSurfaceAction>
          </AlertDrawerSurfaceFooter>
        </AlertDrawerSurfaceContent>
      </AlertDrawerSurfaceRoot>,
    )
    expect(alertHtml).toContain('data-surface="drawer"')
    expect(alertHtml).toContain('data-edge="bottom"')
  })
})

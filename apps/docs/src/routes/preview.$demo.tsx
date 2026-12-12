import { DirectionProvider } from "@base-ui/react/direction-provider"
import { cn } from "cn"
import {
  type ComponentType,
  lazy,
  type LazyExoticComponent,
  type RefObject,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { useParams } from "react-router"

import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCompiledBreakpointValue,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import { compileBreakpointCascade } from "@/lib/responsive-engine"

import { recipes, recipeSourcePath } from "../lib/catalog/recipes"
import type { Route } from "./+types/preview.$demo"
import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import { type DemoName, LAZY_DEMOS } from "../.generated/demos"
import {
  type Breakpoint,
  BREAKPOINTS,
  EDGE_DIRECTIONS,
  type EdgeDirection,
  parsePreviewQueryParams,
  isDeferredReason,
  PREVIEW_READY_MESSAGE_TYPE,
  PREVIEW_STATE_MESSAGE_TYPE,
  type PreviewDirection,
  type PreviewHostMessage,
  type PreviewInputOverride,
  type PreviewTheme,
  readPreviewSyncEvent,
} from "../lib/preview-protocol"
import { buildPageMeta } from "../lib/seo/seo"
import {
  applyDocsScopeToDocument,
  DEFAULT_STYLE,
  getSafeLocalStorage,
  normalizeStyleName,
  normalizeThemePreference,
  setStylePreference,
  STYLE_STORAGE_KEY,
  type StyleName,
  THEME_STORAGE_KEY,
} from "../lib/style-preference"
import { LAZY_STYLE_STYLESHEET_URLS } from "../lib/style-stylesheets"

export interface PreviewRuntimeState {
  readonly style: StyleName
  readonly theme: PreviewTheme
  readonly dir: PreviewDirection
  readonly inputOverride: PreviewInputOverride
  readonly remountKey: number
  readonly syncSeq: number
}

export const SSR_PREVIEW_STATE: PreviewRuntimeState = {
  style: DEFAULT_STYLE,
  theme: "light",
  dir: "ltr",
  inputOverride: "auto",
  remountKey: 0,
  syncSeq: 0,
}

const PREVIEW_BREAKPOINT_TABLE = compileBreakpointCascade<Breakpoint>({
  allTiers: BREAKPOINTS,
  fallbackValue: "base",
  getExplicitValue: (tier) => tier as Breakpoint,
  getValueKey: (value) => value,
})

const OPEN_PORTAL_SURFACE_SELECTOR = [
  "[data-surface][data-open]:not([data-closed]):not([data-ending-style])",
  '[role="alertdialog"][data-surface]:not([data-closed]):not([data-ending-style])',
  '[role="dialog"][data-surface]:not([data-closed]):not([data-ending-style])',
].join(", ")

const EXPANDED_TRIGGER_SURFACE_SELECTOR = [
  '[data-surface][aria-expanded="true"]',
  "[data-surface][data-popup-open]",
].join(", ")

const EDGE_SET = new Set<string>(EDGE_DIRECTIONS)

interface CustomPreviewDemoEntry {
  readonly title: string
  readonly description: string
  readonly align: "center" | "top"
  readonly surfaceProbe: boolean
  readonly component: LazyExoticComponent<ComponentType>
}

const recipeModules = import.meta.glob<Record<string, ComponentType>>(
  "../recipes/*/*.tsx",
)
const recipePreviews = recipes.map((recipe) => {
  const { slug, title, description, component } = recipe
  const load = recipeModules[`../${recipeSourcePath(recipe)}`]
  return [
    slug,
    {
      title,
      description,
      align: "center",
      surfaceProbe: false,
      component: lazy(async () => ({ default: (await load())[component] })),
    },
  ] as const
})

const CUSTOM_PREVIEW_DEMOS: Readonly<Record<string, CustomPreviewDemoEntry>> = {
  ...Object.fromEntries(recipePreviews),
  "landing-hero": {
    title: "Resolution Cascade Simulator",
    description:
      "Interactive 3-way Adaptive overlay Breakpoint and ByInput Input Capability showcase.",
    align: "center",
    surfaceProbe: true,
    component: lazy(() =>
      import("../components/landing-hero-demo").then((mod) => ({
        default: mod.LandingHeroDemo,
      })),
    ),
  },
  "adaptive-builder": {
    title: "Adaptive Composer Live Preview",
    description:
      "Live resizable viewport preview for the Adaptive Composer Studio.",
    align: "center",
    surfaceProbe: false,
    component: lazy(() =>
      import("../playgrounds/adaptive-builder/adaptive-builder-stage").then(
        (mod) => ({
          default: mod.AdaptiveBuilderPreviewFrame,
        }),
      ),
    ),
  },
}

export function hasPreviewDemo(demoName: string): boolean {
  return (
    Object.hasOwn(LAZY_DEMOS, demoName) ||
    Object.hasOwn(CUSTOM_PREVIEW_DEMOS, demoName)
  )
}

function findComponentByDemoName(
  demoName: string,
): CatalogComponentEntry | undefined {
  return CATALOG_COMPONENTS.find((entry) => entry.demoName === demoName)
}

function readReadonlyInitialStyle(): StyleName {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return DEFAULT_STYLE
  }
  try {
    return (
      normalizeStyleName(storage.getItem(STYLE_STORAGE_KEY)) ?? DEFAULT_STYLE
    )
  } catch {
    return DEFAULT_STYLE
  }
}

function readReadonlyInitialTheme(): PreviewTheme {
  if (typeof window === "undefined") {
    return "light"
  }
  const storage = getSafeLocalStorage()
  if (storage) {
    try {
      const stored = normalizeThemePreference(
        storage.getItem(THEME_STORAGE_KEY),
      )
      if (stored === "light" || stored === "dark") {
        return stored
      }
    } catch {
      // Ignore storage read errors.
    }
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light"
}

function resolveInitialClientPreviewState(): PreviewRuntimeState {
  if (typeof window === "undefined") {
    return SSR_PREVIEW_STATE
  }
  const query = parsePreviewQueryParams(window.location.search)
  return {
    style: query.style ?? readReadonlyInitialStyle(),
    theme: query.theme ?? readReadonlyInitialTheme(),
    dir: query.dir ?? "ltr",
    inputOverride: query.input ?? "auto",
    remountKey: 0,
    syncSeq: 0,
  }
}

export interface PreviewStore {
  readonly getSnapshot: () => PreviewRuntimeState
  readonly getServerSnapshot: () => PreviewRuntimeState
  readonly subscribe: (listener: () => void) => () => void
  readonly update: (
    updater: (prev: PreviewRuntimeState) => PreviewRuntimeState,
  ) => void
}

export function createPreviewStore(): PreviewStore {
  let state: PreviewRuntimeState | null = null
  const listeners = new Set<() => void>()

  const getSnapshot = (): PreviewRuntimeState => {
    if (state === null) {
      state = resolveInitialClientPreviewState()
    }
    return state
  }

  return {
    getSnapshot,
    getServerSnapshot: () => SSR_PREVIEW_STATE,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    update: (
      updater: (prev: PreviewRuntimeState) => PreviewRuntimeState,
    ): void => {
      const prev = getSnapshot()
      const next = updater(prev)
      if (
        next.style === prev.style &&
        next.theme === prev.theme &&
        next.dir === prev.dir &&
        next.inputOverride === prev.inputOverride &&
        next.remountKey === prev.remountKey &&
        next.syncSeq === prev.syncSeq
      ) {
        return
      }
      state = next
      for (const listener of listeners) {
        listener()
      }
    },
  }
}

export function shouldApplyPreviewDocumentSync(
  runtime: PreviewRuntimeState,
  store: Pick<PreviewStore, "getSnapshot">,
): boolean {
  return runtime === store.getSnapshot()
}

function postHostMessage(message: PreviewHostMessage): void {
  if (typeof window === "undefined" || window.parent === window) {
    return
  }
  window.parent.postMessage(message, window.location.origin)
}

function extractSurfaceFromElement(
  el: Element | null | undefined,
): { readonly surface: string; readonly edge?: EdgeDirection } | null {
  if (!el) {
    return null
  }
  const surface = el.getAttribute("data-surface") ?? undefined
  if (!surface) {
    return null
  }
  const rawEdge = el.getAttribute("data-edge")
  const edge =
    rawEdge && EDGE_SET.has(rawEdge) ? (rawEdge as EdgeDirection) : undefined
  return {
    surface,
    ...(edge !== undefined ? { edge } : {}),
  }
}

function findLastVisibleSurfaceElement(
  nodes: ArrayLike<Element>,
): Element | null {
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const el = nodes[i]
    if (
      el &&
      !el.hasAttribute("hidden") &&
      el.getAttribute("aria-hidden") !== "true" &&
      !el.hasAttribute("data-closed") &&
      !el.hasAttribute("data-ending-style")
    ) {
      return el
    }
  }
  return null
}

export function readDomSurfaceState(
  root: HTMLDivElement | null,
  doc: Document | null = typeof document !== "undefined" ? document : null,
): { readonly surface?: string; readonly edge?: EdgeDirection } | null {
  if (doc?.body) {
    const openOverlays = doc.body.querySelectorAll(OPEN_PORTAL_SURFACE_SELECTOR)
    const activeOverlay = findLastVisibleSurfaceElement(openOverlays)
    const overlayState = extractSurfaceFromElement(activeOverlay)
    if (overlayState) {
      return overlayState
    }
  }

  if (!root) {
    return null
  }

  const expandedTriggers = root.querySelectorAll(
    EXPANDED_TRIGGER_SURFACE_SELECTOR,
  )
  const activeTrigger = findLastVisibleSurfaceElement(expandedTriggers)
  const triggerState = extractSurfaceFromElement(activeTrigger)
  if (triggerState) {
    return triggerState
  }

  return extractSurfaceFromElement(root.querySelector("[data-surface]"))
}

interface PreviewTelemetryProbeProps {
  readonly demoRootRef: RefObject<HTMLDivElement | null>
  readonly surfaceProbe: boolean
  readonly remountKey: number
  readonly syncSeq: number
}

function PreviewTelemetryProbe({
  demoRootRef,
  surfaceProbe,
  remountKey,
  syncSeq,
}: PreviewTelemetryProbeProps) {
  const inputCapability = useInputCapability()
  const breakpoint = useCompiledBreakpointValue(PREVIEW_BREAKPOINT_TABLE)
  const fallbackVariant = useResponsiveSurface(undefined, "native")
  const lastSignatureRef = useRef<string | null>(null)
  const readySentRef = useRef(false)

  const emitStateIfChanged = useCallback(
    (force = false) => {
      if (typeof window === "undefined") {
        return
      }
      const width = Math.max(
        0,
        Math.round(
          window.innerWidth || document.documentElement.clientWidth || 0,
        ),
      )
      const domSurface = readDomSurfaceState(demoRootRef.current)
      const stage = demoRootRef.current?.querySelector("[data-preview-session]")
      const sessionNonce = stage
        ? Number(stage.getAttribute("data-preview-session"))
        : undefined
      const mode = stage?.getAttribute("data-opening-mode")
      const openingMode =
        mode === "staged" || mode === "immediate" ? mode : undefined
      const reason = stage?.getAttribute("data-adaptive-deferred")
      const deferred = isDeferredReason(reason) ? reason : undefined
      const fallbackEdge =
        "edge" in fallbackVariant && EDGE_SET.has(fallbackVariant.edge)
          ? (fallbackVariant.edge as EdgeDirection)
          : undefined
      const resolvedSurface =
        domSurface?.surface ??
        (surfaceProbe ? fallbackVariant.surface : "native")
      const resolvedEdge = domSurface
        ? domSurface.edge
        : surfaceProbe
          ? fallbackEdge
          : undefined

      const signature = `${width}|${breakpoint}|${inputCapability}|${resolvedSurface}|${resolvedEdge ?? ""}|${openingMode ?? ""}|${deferred ?? ""}|${sessionNonce ?? ""}`
      if (!force && signature === lastSignatureRef.current) {
        return
      }
      lastSignatureRef.current = signature

      postHostMessage({
        type: PREVIEW_STATE_MESSAGE_TYPE,
        width,
        breakpoint,
        inputCapability,
        surface: resolvedSurface,
        ...(openingMode ? { openingMode } : {}),
        ...(deferred ? { deferred } : {}),
        ...(sessionNonce !== undefined ? { sessionNonce } : {}),
        ...(resolvedEdge !== undefined ? { edge: resolvedEdge } : {}),
      })
    },
    [breakpoint, demoRootRef, fallbackVariant, inputCapability, surfaceProbe],
  )

  useEffect(() => {
    if (!readySentRef.current) {
      readySentRef.current = true
      postHostMessage({ type: PREVIEW_READY_MESSAGE_TYPE })
    }
    emitStateIfChanged(syncSeq > 0)
  }, [emitStateIfChanged, remountKey, syncSeq])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const handleResize = () => {
      emitStateIfChanged()
    }
    window.addEventListener("resize", handleResize)

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            emitStateIfChanged()
          })
        : null
    resizeObserver?.observe(document.documentElement)

    const observeTarget = document.body ?? demoRootRef.current
    const mutationObserver =
      typeof MutationObserver !== "undefined" && observeTarget
        ? new MutationObserver(() => {
            emitStateIfChanged()
          })
        : null
    if (mutationObserver && observeTarget) {
      mutationObserver.observe(observeTarget, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "data-surface",
          "data-adaptive-deferred",
          "data-opening-mode",
          "data-preview-session",
          "data-edge",
          "data-open",
          "data-closed",
          "data-ending-style",
          "data-popup-open",
          "aria-expanded",
        ],
      })
    }

    return () => {
      window.removeEventListener("resize", handleResize)
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
    }
  }, [demoRootRef, emitStateIfChanged])

  return null
}

function PreviewDemoSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading preview"
      className="flex min-h-24 w-full max-w-sm items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-6 text-xs text-muted-foreground"
    >
      Loading demo…
    </div>
  )
}

export function meta({ params }: Route.MetaArgs) {
  const demoName = params.demo ?? ""
  const component = findComponentByDemoName(demoName)
  const customDemo = Object.hasOwn(CUSTOM_PREVIEW_DEMOS, demoName)
    ? CUSTOM_PREVIEW_DEMOS[demoName]
    : undefined
  const title = component
    ? `${component.title} Preview — Systheme`
    : customDemo
      ? `${customDemo.title} — Systheme`
      : "Component Preview — Systheme"
  const description =
    component?.description ??
    customDemo?.description ??
    "Isolated interactive component preview."

  return buildPageMeta({
    title,
    description,
    pathname: `/preview/${demoName}`,
    pageType: "preview",
    noindex: true,
  })
}

export default function PreviewDemoRoute() {
  const { demo = "" } = useParams()
  const [store] = useState(() => createPreviewStore())
  const runtime = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  )
  const demoRootRef = useRef<HTMLDivElement | null>(null)
  const lastResetNonceRef = useRef<number>(0)

  const component = findComponentByDemoName(demo)
  const customDemo = Object.hasOwn(CUSTOM_PREVIEW_DEMOS, demo)
    ? CUSTOM_PREVIEW_DEMOS[demo]
    : undefined
  const DemoComponent = Object.hasOwn(LAZY_DEMOS, demo)
    ? LAZY_DEMOS[demo as DemoName]
    : (customDemo?.component ?? null)

  useEffect(() => {
    if (typeof document === "undefined") {
      return
    }
    if (!shouldApplyPreviewDocumentSync(runtime, store)) {
      return
    }
    const root = document.documentElement
    applyDocsScopeToDocument("/preview")
    root.setAttribute("dir", runtime.dir)

    root.classList.remove("light", "dark")
    root.classList.add(runtime.theme)
    root.style.colorScheme = runtime.theme

    if (runtime.inputOverride === "auto") {
      root.removeAttribute("data-simulated-input")
    } else {
      root.setAttribute("data-simulated-input", runtime.inputOverride)
    }

    void setStylePreference(runtime.style, {
      persist: false,
      stylesheetUrls: LAZY_STYLE_STYLESHEET_URLS,
    })
  }, [runtime, store])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const handleMessage = (event: MessageEvent) => {
      const msg = readPreviewSyncEvent(
        event,
        window.location.origin,
        window.parent,
      )
      if (!msg) {
        return
      }
      store.update((prev) => {
        let nextRemountKey = prev.remountKey
        if (
          msg.resetNonce !== undefined &&
          msg.resetNonce !== lastResetNonceRef.current
        ) {
          lastResetNonceRef.current = msg.resetNonce
          nextRemountKey = msg.resetNonce
        }
        return {
          style: msg.style ?? prev.style,
          theme: msg.theme ?? prev.theme,
          dir: msg.dir ?? prev.dir,
          inputOverride: msg.inputCapability ?? prev.inputOverride,
          remountKey: nextRemountKey,
          syncSeq: prev.syncSeq + 1,
        }
      })
    }

    window.addEventListener("message", handleMessage)
    return () => {
      window.removeEventListener("message", handleMessage)
    }
  }, [store])

  useEffect(() => {
    if (typeof window !== "undefined" && runtime.remountKey > 0) {
      window.scrollTo(0, 0)
    }
  }, [runtime.remountKey])

  if (!DemoComponent) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="max-w-sm rounded-lg border border-border bg-card p-6 text-card-foreground">
          <h1 className="text-base font-semibold">Preview not found</h1>
          <p className="mt-1.5 text-xs text-muted-foreground">
            No registered demo matches <code>{demo}</code>.
          </p>
        </div>
      </main>
    )
  }

  const align = component?.preview.align ?? customDemo?.align ?? "center"
  const surfaceProbe =
    component?.preview.surfaceProbe ?? customDemo?.surfaceProbe ?? false

  return (
    <DirectionProvider direction={runtime.dir}>
      <ResponsiveProvider
        inputCapability={
          runtime.inputOverride === "auto" ? undefined : runtime.inputOverride
        }
      >
        <PreviewTelemetryProbe
          demoRootRef={demoRootRef}
          surfaceProbe={surfaceProbe}
          remountKey={runtime.remountKey}
          syncSeq={runtime.syncSeq}
        />
        <div
          ref={demoRootRef}
          data-preview-demo={demo}
          dir={runtime.dir}
          className={cn(
            "min-h-screen w-full bg-background text-foreground",
            align === "top"
              ? "flex flex-col items-stretch justify-start p-4 sm:p-6"
              : "flex items-center justify-center p-4 sm:p-6",
          )}
        >
          <Suspense fallback={<PreviewDemoSkeleton />}>
            <DemoComponent key={runtime.remountKey} />
          </Suspense>
        </div>
      </ResponsiveProvider>
    </DirectionProvider>
  )
}

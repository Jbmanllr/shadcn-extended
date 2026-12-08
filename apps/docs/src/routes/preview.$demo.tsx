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
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"

import type { Route } from "./+types/preview.$demo"
import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import { type DemoName, LAZY_DEMOS } from "../.generated/demos"
import {
  EDGE_DIRECTIONS,
  type EdgeDirection,
  parsePreviewQueryParams,
  PREVIEW_READY_MESSAGE_TYPE,
  PREVIEW_STATE_MESSAGE_TYPE,
  type PreviewDirection,
  type PreviewHostMessage,
  type PreviewInputOverride,
  type PreviewTheme,
  readPreviewSyncEvent,
  resolveBreakpointFromWidth,
} from "../lib/preview-protocol"
import { buildPageMeta } from "../lib/seo"
import {
  applyDocsScopeToDocument,
  DEFAULT_STYLE,
  normalizeStyleName,
  normalizeThemePreference,
  setStylePreference,
  STYLE_STORAGE_KEY,
  type StyleName,
  THEME_STORAGE_KEY,
} from "../lib/style-preference"
import { LAZY_STYLE_STYLESHEET_URLS } from "../lib/style-stylesheets"

interface PreviewRuntimeState {
  readonly style: StyleName
  readonly theme: PreviewTheme
  readonly dir: PreviewDirection
  readonly inputOverride: PreviewInputOverride
  readonly remountKey: number
}

const SSR_PREVIEW_STATE: PreviewRuntimeState = {
  style: DEFAULT_STYLE,
  theme: "light",
  dir: "ltr",
  inputOverride: "auto",
  remountKey: 0,
}

const EDGE_SET = new Set<string>(EDGE_DIRECTIONS)

interface CustomPreviewDemoEntry {
  readonly title: string
  readonly description: string
  readonly align: "center" | "top"
  readonly surfaceProbe: boolean
  readonly component: LazyExoticComponent<ComponentType>
}

export const CUSTOM_PREVIEW_DEMOS: Readonly<
  Record<string, CustomPreviewDemoEntry>
> = {
  "landing-hero": {
    title: "Resolution Cascade Simulator",
    description:
      "Interactive 3-way ResponsiveDialog Breakpoint and HybridTooltip Input Capability showcase.",
    align: "center",
    surfaceProbe: true,
    component: lazy(() =>
      import("../components/landing-hero-demo").then((mod) => ({
        default: mod.LandingHeroDemo,
      })),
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
  if (typeof window === "undefined") {
    return DEFAULT_STYLE
  }
  try {
    return (
      normalizeStyleName(window.localStorage.getItem(STYLE_STORAGE_KEY)) ??
      DEFAULT_STYLE
    )
  } catch {
    return DEFAULT_STYLE
  }
}

function readReadonlyInitialTheme(): PreviewTheme {
  if (typeof window === "undefined") {
    return "light"
  }
  try {
    const stored = normalizeThemePreference(
      window.localStorage.getItem(THEME_STORAGE_KEY),
    )
    if (stored === "light" || stored === "dark") {
      return stored
    }
  } catch {
    // Ignore storage read errors.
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
  }
}

function createPreviewStore() {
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
        next.remountKey === prev.remountKey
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

function postHostMessage(message: PreviewHostMessage): void {
  if (typeof window === "undefined" || window.parent === window) {
    return
  }
  window.parent.postMessage(message, window.location.origin)
}

function readDomSurfaceState(
  root: HTMLDivElement | null,
): { readonly surface?: string; readonly edge?: EdgeDirection } | null {
  if (!root) {
    return null
  }
  const el = root.querySelector<HTMLElement>("[data-surface]")
  if (!el) {
    return null
  }
  const surface = el.getAttribute("data-surface") ?? undefined
  const rawEdge = el.getAttribute("data-edge")
  const edge =
    rawEdge && EDGE_SET.has(rawEdge) ? (rawEdge as EdgeDirection) : undefined
  if (!surface) {
    return null
  }
  return {
    surface,
    ...(edge !== undefined ? { edge } : {}),
  }
}

interface PreviewTelemetryProbeProps {
  readonly demoRootRef: RefObject<HTMLDivElement | null>
  readonly surfaceProbe: boolean
  readonly remountKey: number
}

function PreviewTelemetryProbe({
  demoRootRef,
  surfaceProbe,
  remountKey,
}: PreviewTelemetryProbeProps) {
  const inputCapability = useInputCapability()
  const fallbackVariant = useResponsiveSurface(undefined, "native")
  const lastSignatureRef = useRef<string | null>(null)
  const readySentRef = useRef(false)

  const emitStateIfChanged = useCallback(() => {
    if (typeof window === "undefined") {
      return
    }
    const width = Math.max(
      0,
      Math.round(
        window.innerWidth || document.documentElement.clientWidth || 0,
      ),
    )
    const breakpoint = resolveBreakpointFromWidth(width)
    const domSurface = readDomSurfaceState(demoRootRef.current)
    const fallbackEdge =
      "edge" in fallbackVariant && EDGE_SET.has(fallbackVariant.edge)
        ? (fallbackVariant.edge as EdgeDirection)
        : undefined
    const resolvedSurface =
      domSurface?.surface ?? (surfaceProbe ? fallbackVariant.surface : "native")
    const resolvedEdge = domSurface
      ? domSurface.edge
      : surfaceProbe
        ? fallbackEdge
        : undefined

    const signature = `${width}|${breakpoint}|${inputCapability}|${resolvedSurface}|${resolvedEdge ?? ""}`
    if (signature === lastSignatureRef.current) {
      return
    }
    lastSignatureRef.current = signature

    postHostMessage({
      type: PREVIEW_STATE_MESSAGE_TYPE,
      width,
      breakpoint,
      inputCapability,
      surface: resolvedSurface,
      ...(resolvedEdge !== undefined ? { edge: resolvedEdge } : {}),
    })
  }, [demoRootRef, fallbackVariant, inputCapability, surfaceProbe])

  useEffect(() => {
    if (!readySentRef.current) {
      readySentRef.current = true
      postHostMessage({ type: PREVIEW_READY_MESSAGE_TYPE })
    }
    emitStateIfChanged()
  }, [emitStateIfChanged, remountKey])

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

    const mutationObserver =
      typeof MutationObserver !== "undefined" && demoRootRef.current
        ? new MutationObserver(() => {
            emitStateIfChanged()
          })
        : null
    if (mutationObserver && demoRootRef.current) {
      mutationObserver.observe(demoRootRef.current, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-surface", "data-edge"],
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
    ? `${component.title} Preview — shadcn-extended`
    : customDemo
      ? `${customDemo.title} — shadcn-extended`
      : "Component Preview — shadcn-extended"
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
  }, [runtime.dir, runtime.inputOverride, runtime.style, runtime.theme])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const handleMessage = (event: MessageEvent) => {
      const msg = readPreviewSyncEvent(event, window.location.origin)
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

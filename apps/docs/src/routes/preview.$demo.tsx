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
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { useParams } from "react-router"

import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCompiledBreakpointValue,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import {
  getResolvedSurfaceEdge,
  isEdgeDirection,
  type EdgeDirection,
} from "@/lib/responsive-engine"

import { BREAKPOINT_TABLE } from "../shared/breakpoints"
import { standalonePreviews } from "../lib/catalog/preview-demos"
import { recipes, recipeSourcePath } from "../lib/catalog/recipes"
import type { Route } from "./+types/preview.$demo"
import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import { type DemoName, LAZY_DEMOS } from "../.generated/demos"
import {
  createPreviewFrameBridge,
  createWindowFrameEndpoint,
  type PreviewFrameBridge,
  type PreviewViewportObservation,
} from "../lib/preview/bridge"
import { PreviewFrameBridgeProvider } from "../lib/preview/react"
import { buildPageMeta } from "../lib/seo/seo"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

const OPEN_PORTAL_SURFACE_SELECTOR = [
  "[data-surface][data-open]:not([data-closed]):not([data-ending-style])",
  '[role="alertdialog"][data-surface]:not([data-closed]):not([data-ending-style])',
  '[role="dialog"][data-surface]:not([data-closed]):not([data-ending-style])',
].join(", ")

const EXPANDED_TRIGGER_SURFACE_SELECTOR = [
  '[data-surface][aria-expanded="true"]',
  "[data-surface][data-popup-open]",
].join(", ")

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
  [standalonePreviews.landing]: {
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
  [standalonePreviews.studio]: {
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
  const edge = isEdgeDirection(rawEdge) ? rawEdge : undefined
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
  readonly bridge: PreviewFrameBridge
  readonly demoRootRef: RefObject<HTMLDivElement | null>
  readonly surfaceProbe: boolean
  readonly remountKey: number
  readonly syncSeq: number
}

function PreviewTelemetryProbe({
  bridge,
  demoRootRef,
  surfaceProbe,
  remountKey,
  syncSeq,
}: PreviewTelemetryProbeProps) {
  const inputCapability = useInputCapability()
  const breakpoint = useCompiledBreakpointValue(BREAKPOINT_TABLE)
  const fallbackVariant = useResponsiveSurface(undefined, "native")

  const readObservation = useCallback((): PreviewViewportObservation => {
    const width =
      typeof window === "undefined"
        ? 0
        : Math.max(
            0,
            Math.round(
              window.innerWidth || document.documentElement.clientWidth || 0,
            ),
          )
    const domSurface = readDomSurfaceState(demoRootRef.current)
    const fallbackEdge = getResolvedSurfaceEdge(fallbackVariant)
    const resolvedSurface =
      domSurface?.surface ?? (surfaceProbe ? fallbackVariant.surface : "native")
    const resolvedEdge = domSurface
      ? domSurface.edge
      : surfaceProbe
        ? fallbackEdge
        : undefined
    return {
      width,
      breakpoint,
      inputCapability,
      surface: resolvedSurface,
      ...(resolvedEdge !== undefined ? { edge: resolvedEdge } : {}),
    }
  }, [breakpoint, demoRootRef, fallbackVariant, inputCapability, surfaceProbe])

  useIsomorphicLayoutEffect(() => {
    bridge.setTelemetryReader(readObservation)
    return () => {
      bridge.setTelemetryReader(null)
    }
  }, [bridge, readObservation])

  useEffect(() => {
    bridge.setTelemetryReader(readObservation)
    bridge.refreshTelemetry()
  }, [bridge, readObservation, remountKey, syncSeq])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const handleChange = () => {
      bridge.refreshTelemetry()
    }
    window.addEventListener("resize", handleChange)

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleChange)
        : null
    resizeObserver?.observe(document.documentElement)

    const observeTarget = document.body ?? demoRootRef.current
    const mutationObserver =
      typeof MutationObserver !== "undefined" && observeTarget
        ? new MutationObserver(handleChange)
        : null
    if (mutationObserver && observeTarget) {
      mutationObserver.observe(observeTarget, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "data-surface",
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
      window.removeEventListener("resize", handleChange)
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
    }
  }, [bridge, demoRootRef])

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
  const [bridge] = useState(() =>
    createPreviewFrameBridge(createWindowFrameEndpoint()),
  )
  const runtime = useSyncExternalStore(
    bridge.subscribe,
    bridge.getSnapshot,
    bridge.getServerSnapshot,
  )
  const demoRootRef = useRef<HTMLDivElement | null>(null)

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
    bridge.syncDocument(document, runtime)
  }, [bridge, runtime])

  useEffect(() => {
    if (!DemoComponent) {
      return
    }
    return bridge.start()
  }, [bridge, DemoComponent])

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
    <PreviewFrameBridgeProvider bridge={bridge}>
      <DirectionProvider direction={runtime.dir}>
        <ResponsiveProvider
          inputCapability={
            runtime.inputOverride === "auto" ? undefined : runtime.inputOverride
          }
        >
          <PreviewTelemetryProbe
            bridge={bridge}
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
    </PreviewFrameBridgeProvider>
  )
}

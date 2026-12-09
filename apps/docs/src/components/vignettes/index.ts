import { createElement, lazy, Suspense, useEffect, useState } from "react"

import type { PrimaryCategory } from "../../.generated/catalog"
import { FAMILY_ORDER, type FamilySlug } from "../../families/taxonomy"
import type { LayoutVignetteSlug } from "./extended/layout"
import type { MenuVignetteSlug } from "./extended/menus"
import type { NavigationVignetteSlug } from "./extended/navigation"
import type { OverlayVignetteSlug } from "./extended/overlays"
import type { PickerVignetteSlug } from "./extended/pickers"
import type { StockAiVignetteSlug } from "./stock/ai"
import type { StockDataDisplayVignetteSlug } from "./stock/data-display"
import type { StockFeedbackVignetteSlug } from "./stock/feedback"
import type { StockFormsVignetteSlug } from "./stock/forms"
import type { StockLayoutVignetteSlug } from "./stock/layout"
import type { StockMenusVignetteSlug } from "./stock/menus"
import type { StockNavigationVignetteSlug } from "./stock/navigation"
import type { StockOverlaysVignetteSlug } from "./stock/overlays"
import type { StockPickersVignetteSlug } from "./stock/pickers"
import { VignetteFrame, VignetteSkeleton } from "./vignette-frame"

export { VignetteFrame } from "./vignette-frame"

export const EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY = {
  overlays: [
    "alert-drawer",
    "drawer-keyboard-shell",
    "hybrid-tooltip",
    "systheme-alert-dialog",
    "systheme-dialog",
    "systheme-hover-card",
    "systheme-popover",
    "systheme-sheet",
  ],
  menus: [
    "systheme-context-menu",
    "systheme-dropdown-menu",
    "systheme-menubar",
  ],
  navigation: [
    "navbar",
    "systheme-action-bar",
    "systheme-breadcrumb",
    "systheme-inspector",
    "systheme-navigation-menu",
    "scroll-progress",
  ],
  layout: ["adaptive", "by-input"],
  pickers: [
    "date-time-picker",
    "faceted-filter",
    "systheme-combobox",
    "systheme-command",
    "systheme-command-dialog",
    "systheme-date-picker",
    "systheme-date-range-picker",
    "systheme-date-time-picker",
    "systheme-faceted-filter",
    "systheme-filters",
    "systheme-select",
    "systheme-time-picker",
    "systheme-time-range-picker",
    "time-picker",
    "time-range-picker",
  ],
} as const satisfies Readonly<Record<PrimaryCategory, readonly string[]>>

export const STOCK_VIGNETTE_SLUGS_BY_FAMILY = {
  overlays: [
    "alert-dialog",
    "dialog",
    "drawer",
    "hover-card",
    "popover",
    "sheet",
    "tooltip",
  ],
  menus: ["context-menu", "dropdown-menu", "menubar"],
  navigation: [
    "breadcrumb",
    "navigation-menu",
    "pagination",
    "sidebar",
    "tabs",
  ],
  layout: [
    "accordion",
    "aspect-ratio",
    "card",
    "collapsible",
    "direction",
    "resizable",
    "scroll-area",
    "separator",
  ],
  pickers: ["calendar", "combobox", "native-select", "select"],
  forms: [
    "button",
    "button-group",
    "checkbox",
    "field",
    "input",
    "input-group",
    "input-otp",
    "label",
    "radio-group",
    "slider",
    "switch",
    "textarea",
    "toggle",
    "toggle-group",
  ],
  "data-display": [
    "avatar",
    "badge",
    "carousel",
    "chart",
    "item",
    "kbd",
    "table",
  ],
  feedback: [
    "alert",
    "empty",
    "progress",
    "skeleton",
    "sonner",
    "spinner",
    "toast",
  ],
  ai: [
    "attachment",
    "bubble",
    "code-block",
    "marker",
    "message",
    "message-scroller",
    "questionnaire",
    "trace",
  ],
} as const satisfies Readonly<Record<FamilySlug, readonly string[]>>

export type VignetteChunkKey =
  `extended:${PrimaryCategory}` | `stock:${FamilySlug}`

export const VIGNETTE_SLUGS_BY_FAMILY: Readonly<
  Record<FamilySlug, readonly string[]>
> = Object.freeze({
  overlays: [
    ...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.overlays,
    ...STOCK_VIGNETTE_SLUGS_BY_FAMILY.overlays,
  ],
  menus: [
    ...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.menus,
    ...STOCK_VIGNETTE_SLUGS_BY_FAMILY.menus,
  ],
  navigation: [
    ...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.navigation,
    ...STOCK_VIGNETTE_SLUGS_BY_FAMILY.navigation,
  ],
  layout: [
    ...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.layout,
    ...STOCK_VIGNETTE_SLUGS_BY_FAMILY.layout,
  ],
  pickers: [
    ...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.pickers,
    ...STOCK_VIGNETTE_SLUGS_BY_FAMILY.pickers,
  ],
  forms: [...STOCK_VIGNETTE_SLUGS_BY_FAMILY.forms],
  "data-display": [...STOCK_VIGNETTE_SLUGS_BY_FAMILY["data-display"]],
  feedback: [...STOCK_VIGNETTE_SLUGS_BY_FAMILY.feedback],
  ai: [...STOCK_VIGNETTE_SLUGS_BY_FAMILY.ai],
})

const CHUNK_BY_SLUG = new Map<string, VignetteChunkKey>()

for (const category of Object.keys(
  EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY,
) as PrimaryCategory[]) {
  const chunk: VignetteChunkKey = `extended:${category}`
  for (const slug of EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY[category]) {
    CHUNK_BY_SLUG.set(slug, chunk)
  }
}

for (const family of FAMILY_ORDER) {
  const chunk: VignetteChunkKey = `stock:${family}`
  for (const slug of STOCK_VIGNETTE_SLUGS_BY_FAMILY[family]) {
    CHUNK_BY_SLUG.set(slug, chunk)
  }
}

export const EXTENDED_VIGNETTE_SLUGS: readonly string[] = Object.freeze(
  Object.values(EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY).flat(),
)

export const STOCK_VIGNETTE_SLUGS: readonly string[] = Object.freeze(
  FAMILY_ORDER.flatMap((family) => STOCK_VIGNETTE_SLUGS_BY_FAMILY[family]),
)

export const ALL_VIGNETTE_SLUGS: readonly string[] = Object.freeze([
  ...CHUNK_BY_SLUG.keys(),
])

function getVignetteChunkKey(slug: string): VignetteChunkKey | undefined {
  return CHUNK_BY_SLUG.get(slug)
}

const chunkLoaders: Readonly<Record<VignetteChunkKey, () => Promise<unknown>>> =
  {
    "extended:overlays": () => import("./extended/overlays"),
    "extended:menus": () => import("./extended/menus"),
    "extended:navigation": () => import("./extended/navigation"),
    "extended:layout": () => import("./extended/layout"),
    "extended:pickers": () => import("./extended/pickers"),
    "stock:overlays": () => import("./stock/overlays"),
    "stock:menus": () => import("./stock/menus"),
    "stock:navigation": () => import("./stock/navigation"),
    "stock:layout": () => import("./stock/layout"),
    "stock:pickers": () => import("./stock/pickers"),
    "stock:forms": () => import("./stock/forms"),
    "stock:data-display": () => import("./stock/data-display"),
    "stock:feedback": () => import("./stock/feedback"),
    "stock:ai": () => import("./stock/ai"),
  }

const preloadedChunks = new Set<VignetteChunkKey>()
const preloadPromises = new Map<VignetteChunkKey, Promise<void>>()

function preloadVignetteChunk(chunk: VignetteChunkKey): Promise<void> {
  if (preloadedChunks.has(chunk)) {
    return preloadPromises.get(chunk) ?? Promise.resolve()
  }
  preloadedChunks.add(chunk)
  const promise = chunkLoaders[chunk]().then(() => undefined)
  preloadPromises.set(chunk, promise)
  return promise
}

const LazyOverlayVignette = lazy(() =>
  import("./extended/overlays").then((mod) => ({
    default: mod.OverlayVignette,
  })),
)
const LazyMenuVignette = lazy(() =>
  import("./extended/menus").then((mod) => ({ default: mod.MenuVignette })),
)
const LazyNavigationVignette = lazy(() =>
  import("./extended/navigation").then((mod) => ({
    default: mod.NavigationVignette,
  })),
)
const LazyLayoutVignette = lazy(() =>
  import("./extended/layout").then((mod) => ({
    default: mod.LayoutVignette,
  })),
)
const LazyPickerVignette = lazy(() =>
  import("./extended/pickers").then((mod) => ({ default: mod.PickerVignette })),
)

const LazyStockOverlaysVignette = lazy(() =>
  import("./stock/overlays").then((mod) => ({
    default: mod.StockOverlaysVignette,
  })),
)
const LazyStockMenusVignette = lazy(() =>
  import("./stock/menus").then((mod) => ({ default: mod.StockMenusVignette })),
)
const LazyStockNavigationVignette = lazy(() =>
  import("./stock/navigation").then((mod) => ({
    default: mod.StockNavigationVignette,
  })),
)
const LazyStockLayoutVignette = lazy(() =>
  import("./stock/layout").then((mod) => ({
    default: mod.StockLayoutVignette,
  })),
)
const LazyStockPickersVignette = lazy(() =>
  import("./stock/pickers").then((mod) => ({
    default: mod.StockPickersVignette,
  })),
)
const LazyStockFormsVignette = lazy(() =>
  import("./stock/forms").then((mod) => ({ default: mod.StockFormsVignette })),
)
const LazyStockDataDisplayVignette = lazy(() =>
  import("./stock/data-display").then((mod) => ({
    default: mod.StockDataDisplayVignette,
  })),
)
const LazyStockFeedbackVignette = lazy(() =>
  import("./stock/feedback").then((mod) => ({
    default: mod.StockFeedbackVignette,
  })),
)
const LazyStockAiVignette = lazy(() =>
  import("./stock/ai").then((mod) => ({ default: mod.StockAiVignette })),
)

interface ObservedVignetteEntry {
  readonly chunk: VignetteChunkKey
  readonly onIntersect?: (() => void) | undefined
}

let sharedObserver: IntersectionObserver | null = null
const observedTargets = new WeakMap<Element, ObservedVignetteEntry>()
let observedCount = 0

function getSharedVignetteObserver(): IntersectionObserver | null {
  if (
    typeof window === "undefined" ||
    typeof IntersectionObserver === "undefined"
  ) {
    return null
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue
          }
          const observed = observedTargets.get(entry.target)
          if (observed) {
            void preloadVignetteChunk(observed.chunk)
            observed.onIntersect?.()
          }
          sharedObserver?.unobserve(entry.target)
          observedTargets.delete(entry.target)
        }
      },
      { rootMargin: "300px 0px" },
    )
  }
  return sharedObserver
}

export function observeVignettePreload(
  element: Element,
  chunk: VignetteChunkKey,
  onIntersect?: () => void,
): () => void {
  if (!onIntersect && preloadedChunks.has(chunk)) {
    return () => {}
  }

  const observer = getSharedVignetteObserver()
  if (!observer) {
    return () => {}
  }

  observedTargets.set(element, { chunk, onIntersect })
  observedCount += 1
  observer.observe(element)

  let detached = false
  return () => {
    if (detached) {
      return
    }
    detached = true
    if (observedTargets.has(element)) {
      observer.unobserve(element)
      observedTargets.delete(element)
    }
    observedCount = Math.max(0, observedCount - 1)
    if (observedCount === 0 && sharedObserver) {
      sharedObserver.disconnect()
      sharedObserver = null
    }
  }
}

export function resetVignettePreloadForTest(): void {
  preloadedChunks.clear()
  preloadPromises.clear()
  if (sharedObserver) {
    sharedObserver.disconnect()
    sharedObserver = null
  }
  observedCount = 0
}

function VignetteChunkSwitch({
  name,
  chunk,
}: {
  readonly name: string
  readonly chunk: VignetteChunkKey
}) {
  switch (chunk) {
    case "extended:overlays":
      return createElement(LazyOverlayVignette, {
        name: name as OverlayVignetteSlug,
      })
    case "extended:menus":
      return createElement(LazyMenuVignette, {
        name: name as MenuVignetteSlug,
      })
    case "extended:navigation":
      return createElement(LazyNavigationVignette, {
        name: name as NavigationVignetteSlug,
      })
    case "extended:layout":
      return createElement(LazyLayoutVignette, {
        name: name as LayoutVignetteSlug,
      })
    case "extended:pickers":
      return createElement(LazyPickerVignette, {
        name: name as PickerVignetteSlug,
      })
    case "stock:overlays":
      return createElement(LazyStockOverlaysVignette, {
        name: name as StockOverlaysVignetteSlug,
      })
    case "stock:menus":
      return createElement(LazyStockMenusVignette, {
        name: name as StockMenusVignetteSlug,
      })
    case "stock:navigation":
      return createElement(LazyStockNavigationVignette, {
        name: name as StockNavigationVignetteSlug,
      })
    case "stock:layout":
      return createElement(LazyStockLayoutVignette, {
        name: name as StockLayoutVignetteSlug,
      })
    case "stock:pickers":
      return createElement(LazyStockPickersVignette, {
        name: name as StockPickersVignetteSlug,
      })
    case "stock:forms":
      return createElement(LazyStockFormsVignette, {
        name: name as StockFormsVignetteSlug,
      })
    case "stock:data-display":
      return createElement(LazyStockDataDisplayVignette, {
        name: name as StockDataDisplayVignetteSlug,
      })
    case "stock:feedback":
      return createElement(LazyStockFeedbackVignette, {
        name: name as StockFeedbackVignetteSlug,
      })
    case "stock:ai":
      return createElement(LazyStockAiVignette, {
        name: name as StockAiVignetteSlug,
      })
  }
}

export interface LiveVignetteProps {
  readonly name: string
  readonly eager?: boolean | undefined
  readonly className?: string | undefined
  readonly stageClassName?: string | undefined
}

export function LiveVignette({
  name,
  eager = false,
  className,
  stageClassName,
}: LiveVignetteProps) {
  const resolvedChunk = getVignetteChunkKey(name)
  const [frameNode, setFrameNode] = useState<HTMLDivElement | null>(null)
  const [activated, setActivated] = useState<boolean>(
    () =>
      eager ||
      (resolvedChunk !== undefined && preloadedChunks.has(resolvedChunk)),
  )

  useEffect(() => {
    if (activated || !frameNode || !resolvedChunk) {
      return
    }
    if (typeof IntersectionObserver === "undefined") {
      const timer = setTimeout(() => {
        setActivated(true)
      }, 0)
      return () => clearTimeout(timer)
    }
    return observeVignettePreload(frameNode, resolvedChunk, () => {
      setActivated(true)
    })
  }, [activated, frameNode, resolvedChunk])

  const shouldRenderChunk = Boolean(resolvedChunk) && (eager || activated)

  return createElement(
    VignetteFrame,
    {
      frameRef: setFrameNode,
      className,
      stageClassName,
    },
    shouldRenderChunk && resolvedChunk
      ? createElement(
          Suspense,
          { fallback: createElement(VignetteSkeleton) },
          createElement(VignetteChunkSwitch, {
            name,
            chunk: resolvedChunk,
          }),
        )
      : createElement(VignetteSkeleton),
  )
}

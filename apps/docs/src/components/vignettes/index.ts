import { createElement, lazy, Suspense, useEffect, useState } from "react"

import type { PrimaryCategory } from "../../.generated/catalog"
import type { MenuVignetteSlug } from "./menus"
import type { NavigationVignetteSlug } from "./navigation"
import type { OverlayVignetteSlug } from "./overlays"
import type { PickerVignetteSlug } from "./pickers"
import { VignetteFrame, VignetteSkeleton } from "./vignette-frame"

export { VignetteFrame, VignetteSkeleton } from "./vignette-frame"
export type { VignetteFrameProps } from "./vignette-frame"

export const VIGNETTE_SLUGS_BY_CATEGORY = {
  overlays: [
    "hybrid-tooltip",
    "responsive-alert-dialog",
    "responsive-dialog",
    "responsive-hover-card",
    "responsive-popover",
    "responsive-sheet",
  ],
  menus: [
    "responsive-context-menu",
    "responsive-dropdown-menu",
    "responsive-menubar",
  ],
  navigation: [
    "navbar",
    "responsive-action-bar",
    "responsive-breadcrumb",
    "responsive-inspector",
    "responsive-navigation-menu",
    "scroll-progress",
  ],
  pickers: [
    "date-time-picker",
    "faceted-filter",
    "responsive-combobox",
    "responsive-command",
    "responsive-command-dialog",
    "responsive-date-picker",
    "responsive-date-range-picker",
    "responsive-date-time-picker",
    "responsive-faceted-filter",
    "responsive-filters",
    "responsive-select",
    "responsive-time-picker",
    "responsive-time-range-picker",
    "time-picker",
    "time-range-picker",
  ],
} as const satisfies Readonly<Record<PrimaryCategory, readonly string[]>>

export type VignetteSlug =
  | OverlayVignetteSlug
  | MenuVignetteSlug
  | NavigationVignetteSlug
  | PickerVignetteSlug

const CATEGORY_BY_SLUG = new Map<string, PrimaryCategory>()
for (const category of Object.keys(
  VIGNETTE_SLUGS_BY_CATEGORY,
) as PrimaryCategory[]) {
  for (const slug of VIGNETTE_SLUGS_BY_CATEGORY[category]) {
    CATEGORY_BY_SLUG.set(slug, category)
  }
}

export const ALL_VIGNETTE_SLUGS: readonly string[] = [
  ...CATEGORY_BY_SLUG.keys(),
]

export function getVignetteCategory(slug: string): PrimaryCategory | undefined {
  return CATEGORY_BY_SLUG.get(slug)
}

export function hasVignette(slug: string): boolean {
  return CATEGORY_BY_SLUG.has(slug)
}

const categoryLoaders: Readonly<
  Record<PrimaryCategory, () => Promise<unknown>>
> = {
  overlays: () => import("./overlays"),
  menus: () => import("./menus"),
  navigation: () => import("./navigation"),
  pickers: () => import("./pickers"),
}

const preloadedCategories = new Set<PrimaryCategory>()
const preloadPromises = new Map<PrimaryCategory, Promise<void>>()

export function preloadVignetteCategory(
  category: PrimaryCategory,
): Promise<void> {
  if (preloadedCategories.has(category)) {
    return preloadPromises.get(category) ?? Promise.resolve()
  }
  preloadedCategories.add(category)
  const promise = categoryLoaders[category]().then(() => undefined)
  preloadPromises.set(category, promise)
  return promise
}

const LazyOverlayVignette = lazy(() =>
  import("./overlays").then((mod) => ({ default: mod.OverlayVignette })),
)

const LazyMenuVignette = lazy(() =>
  import("./menus").then((mod) => ({ default: mod.MenuVignette })),
)

const LazyNavigationVignette = lazy(() =>
  import("./navigation").then((mod) => ({ default: mod.NavigationVignette })),
)

const LazyPickerVignette = lazy(() =>
  import("./pickers").then((mod) => ({ default: mod.PickerVignette })),
)

let sharedObserver: IntersectionObserver | null = null
const observedTargets = new WeakMap<Element, PrimaryCategory>()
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
          const category = observedTargets.get(entry.target)
          if (category) {
            void preloadVignetteCategory(category)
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
  category: PrimaryCategory,
): () => void {
  if (preloadedCategories.has(category)) {
    return () => {}
  }

  const observer = getSharedVignetteObserver()
  if (!observer) {
    return () => {}
  }

  observedTargets.set(element, category)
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
  preloadedCategories.clear()
  preloadPromises.clear()
  if (sharedObserver) {
    sharedObserver.disconnect()
    sharedObserver = null
  }
  observedCount = 0
}

function VignetteCategorySwitch({
  name,
  category,
}: {
  readonly name: string
  readonly category: PrimaryCategory
}) {
  switch (category) {
    case "overlays":
      return createElement(LazyOverlayVignette, {
        name: name as OverlayVignetteSlug,
      })
    case "menus":
      return createElement(LazyMenuVignette, {
        name: name as MenuVignetteSlug,
      })
    case "navigation":
      return createElement(LazyNavigationVignette, {
        name: name as NavigationVignetteSlug,
      })
    case "pickers":
      return createElement(LazyPickerVignette, {
        name: name as PickerVignetteSlug,
      })
  }
}

export interface LiveVignetteProps {
  readonly name: string
  readonly category?: PrimaryCategory | undefined
  readonly className?: string | undefined
  readonly stageClassName?: string | undefined
}

export function LiveVignette({
  name,
  category,
  className,
  stageClassName,
}: LiveVignetteProps) {
  const resolvedCategory = category ?? getVignetteCategory(name)
  const [frameNode, setFrameNode] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!frameNode || !resolvedCategory) {
      return
    }
    return observeVignettePreload(frameNode, resolvedCategory)
  }, [frameNode, resolvedCategory])

  return createElement(
    VignetteFrame,
    {
      frameRef: setFrameNode,
      className,
      stageClassName,
    },
    resolvedCategory
      ? createElement(
          Suspense,
          { fallback: createElement(VignetteSkeleton) },
          createElement(VignetteCategorySwitch, {
            name,
            category: resolvedCategory,
          }),
        )
      : createElement(VignetteSkeleton),
  )
}

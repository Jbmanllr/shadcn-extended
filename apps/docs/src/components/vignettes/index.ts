import { createElement, lazy, Suspense, useEffect, useState } from "react"

import {
  CATALOG_COMPONENTS_BY_NAME,
  type PrimaryCategory,
} from "../../.generated/catalog"
import type { ControlVignetteSlug } from "./extended/controls"
import type { LayoutVignetteSlug } from "./extended/layout"
import type { MenuVignetteSlug } from "./extended/menus"
import type { NavigationVignetteSlug } from "./extended/navigation"
import type { OverlayVignetteSlug } from "./extended/overlays"
import type { PickerVignetteSlug } from "./extended/pickers"
import { VignetteFrame, VignetteSkeleton } from "./vignette-frame"

export { VignetteFrame } from "./vignette-frame"

const chunkLoaders: Readonly<Record<PrimaryCategory, () => Promise<unknown>>> =
  {
    overlays: () => import("./extended/overlays"),
    menus: () => import("./extended/menus"),
    navigation: () => import("./extended/navigation"),
    layout: () => import("./extended/layout"),
    pickers: () => import("./extended/pickers"),
    controls: () => import("./extended/controls"),
  }

const preloadedChunks = new Set<PrimaryCategory>()
const preloadPromises = new Map<PrimaryCategory, Promise<void>>()

function preloadVignetteChunk(chunk: PrimaryCategory): Promise<void> {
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
const LazyControlVignette = lazy(() =>
  import("./extended/controls").then((mod) => ({
    default: mod.ControlVignette,
  })),
)

interface ObservedVignetteEntry {
  readonly chunk: PrimaryCategory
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
  chunk: PrimaryCategory,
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
  readonly chunk: PrimaryCategory
}) {
  switch (chunk) {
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
    case "layout":
      return createElement(LazyLayoutVignette, {
        name: name as LayoutVignetteSlug,
      })
    case "pickers":
      return createElement(LazyPickerVignette, {
        name: name as PickerVignetteSlug,
      })
    case "controls":
      return createElement(LazyControlVignette, {
        name: name as ControlVignetteSlug,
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
  const resolvedChunk = CATALOG_COMPONENTS_BY_NAME[name]?.primaryCategory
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

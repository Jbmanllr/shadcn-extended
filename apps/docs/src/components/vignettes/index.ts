import {
  type ComponentType,
  createElement,
  lazy,
  Suspense,
  useEffect,
  useState,
} from "react"

import {
  CATALOG_COMPONENTS_BY_NAME,
  type PrimaryCategory,
} from "../../.generated/catalog"
import { VignetteFrame, VignetteSkeleton } from "./vignette-frame"

export { VignetteFrame } from "./vignette-frame"

function vignetteModule<T extends string>(
  names: readonly T[],
  Component: ComponentType<{ name: T }>,
) {
  function Vignette({ name }: { name: string }) {
    const slug = names.find((candidate) => candidate === name)
    return slug === undefined
      ? createElement(VignetteSkeleton)
      : createElement(Component, { name: slug })
  }
  return { default: Vignette }
}
type VignetteModule = { default: ComponentType<{ name: string }> }
const preloads = new Map<
  () => Promise<VignetteModule>,
  Promise<VignetteModule>
>()

function vignetteCategory(load: () => Promise<VignetteModule>) {
  function preload() {
    const cached = preloads.get(load)
    if (cached) return cached
    const pending = load()
    preloads.set(load, pending)
    void pending.catch(() => {
      if (preloads.get(load) === pending) preloads.delete(load)
    })
    return pending
  }
  return {
    preload,
    isPreloaded: () => preloads.has(load),
    Component: lazy(preload),
  }
}
const categories = {
  overlays: vignetteCategory(async () => {
    const module = await import("./extended/overlays")
    return vignetteModule(module.OVERLAY_VIGNETTE_SLUGS, module.OverlayVignette)
  }),
  menus: vignetteCategory(async () => {
    const module = await import("./extended/menus")
    return vignetteModule(module.MENU_VIGNETTE_SLUGS, module.MenuVignette)
  }),
  navigation: vignetteCategory(async () => {
    const module = await import("./extended/navigation")
    return vignetteModule(
      module.NAVIGATION_VIGNETTE_SLUGS,
      module.NavigationVignette,
    )
  }),
  layout: vignetteCategory(async () => {
    const module = await import("./extended/layout")
    return vignetteModule(module.LAYOUT_VIGNETTE_SLUGS, module.LayoutVignette)
  }),
  pickers: vignetteCategory(async () => {
    const module = await import("./extended/pickers")
    return vignetteModule(module.PICKER_VIGNETTE_SLUGS, module.PickerVignette)
  }),
  controls: vignetteCategory(async () => {
    const module = await import("./extended/controls")
    return vignetteModule(module.CONTROL_VIGNETTE_SLUGS, module.ControlVignette)
  }),
} satisfies Record<PrimaryCategory, ReturnType<typeof vignetteCategory>>

interface ObservedVignetteEntry {
  readonly chunk: PrimaryCategory
  readonly onIntersect: () => void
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
            void categories[observed.chunk].preload()
            observed.onIntersect()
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
  onIntersect: () => void,
): () => void {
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
  preloads.clear()
  if (sharedObserver) {
    sharedObserver.disconnect()
    sharedObserver = null
  }
  observedCount = 0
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
  // A warm module cache must not affect the initial markup during hydration.
  const [activated, setActivated] = useState(eager)

  useEffect(() => {
    if (activated || !frameNode || !resolvedChunk) {
      return
    }
    if (
      typeof IntersectionObserver === "undefined" ||
      categories[resolvedChunk].isPreloaded()
    ) {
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
          createElement(categories[resolvedChunk].Component, { name }),
        )
      : createElement(VignetteSkeleton),
  )
}

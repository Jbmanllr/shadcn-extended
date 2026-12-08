import { lazy, type ComponentType, type LazyExoticComponent } from "react"

import type { FamilySlug } from "./taxonomy"

export const FAMILY_PAGE_REGISTRY: Readonly<
  Record<FamilySlug, LazyExoticComponent<ComponentType>>
> = Object.freeze({
  overlays: lazy(() => import("./pages/overlays")),
  menus: lazy(() => import("./pages/menus")),
  navigation: lazy(() => import("./pages/navigation")),
  layout: lazy(() => import("./pages/layout")),
  pickers: lazy(() => import("./pages/pickers")),
  forms: lazy(() => import("./pages/forms")),
  "data-display": lazy(() => import("./pages/data-display")),
  feedback: lazy(() => import("./pages/feedback")),
  ai: lazy(() => import("./pages/ai/index")),
})

export function getFamilyPageComponent(
  slug: FamilySlug,
): LazyExoticComponent<ComponentType> {
  return FAMILY_PAGE_REGISTRY[slug]
}

// Property order is the display order for catalog filters and documentation.
export const CATEGORY_LABELS = {
  overlays: "Overlays",
  menus: "Menus",
  navigation: "Navigation",
  layout: "Layout",
  pickers: "Pickers",
  controls: "Controls",
} as const

type PrimaryCategory = keyof typeof CATEGORY_LABELS

export function isPrimaryCategory(value: string): value is PrimaryCategory {
  return Object.hasOwn(CATEGORY_LABELS, value)
}

export const CATEGORY_ORDER: readonly PrimaryCategory[] =
  Object.keys(CATEGORY_LABELS).filter(isPrimaryCategory)

export const COMPONENT_DOC_STATUSES = [
  "stable",
  "new",
  "beta",
  "experimental",
] as const

export interface ComponentFrontmatter {
  readonly component?: string | undefined
  readonly related?: readonly string[] | undefined
  readonly playground?: string | undefined
  readonly status?: (typeof COMPONENT_DOC_STATUSES)[number] | undefined
}

export function readComponentFrontmatter(value: unknown): ComponentFrontmatter {
  if (!value || typeof value !== "object") return {}

  const status =
    "status" in value
      ? COMPONENT_DOC_STATUSES.find((candidate) => candidate === value.status)
      : undefined
  return {
    ...("component" in value && typeof value.component === "string"
      ? { component: value.component }
      : {}),
    ...("related" in value && Array.isArray(value.related)
      ? {
          related: value.related.filter(
            (item): item is string => typeof item === "string",
          ),
        }
      : {}),
    ...("playground" in value && typeof value.playground === "string"
      ? { playground: value.playground }
      : {}),
    ...(status ? { status } : {}),
  }
}

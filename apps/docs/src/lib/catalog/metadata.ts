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

function isPrimaryCategory(value: string): value is PrimaryCategory {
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

function readRelated(value: unknown): readonly string[] | undefined {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : undefined
}

function readStatus(value: unknown) {
  return COMPONENT_DOC_STATUSES.find((candidate) => candidate === value)
}

function readString(value: unknown) {
  return typeof value === "string" ? value : undefined
}

export function readComponentFrontmatter(value: unknown): ComponentFrontmatter {
  if (!value || typeof value !== "object") return {}

  const component =
    "component" in value ? readString(value.component) : undefined
  const playground =
    "playground" in value ? readString(value.playground) : undefined
  const related = "related" in value ? readRelated(value.related) : undefined
  const status = "status" in value ? readStatus(value.status) : undefined
  return {
    ...(component !== undefined ? { component } : {}),
    ...(related ? { related } : {}),
    ...(playground !== undefined ? { playground } : {}),
    ...(status ? { status } : {}),
  }
}

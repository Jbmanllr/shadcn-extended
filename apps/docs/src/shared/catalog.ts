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

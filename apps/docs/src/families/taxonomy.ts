import type { PrimaryCategory } from "../.generated/catalog.ts"

export const FAMILY_ORDER = [
  "overlays",
  "menus",
  "navigation",
  "layout",
  "pickers",
  "forms",
  "data-display",
  "feedback",
  "ai",
] as const

export type FamilySlug = (typeof FAMILY_ORDER)[number]

export interface FamilyMeta {
  readonly slug: FamilySlug
  readonly label: string
  readonly shortLabel: string
  readonly description: string
  readonly extendedCategory?: PrimaryCategory | undefined
  readonly order: number
}

export const FAMILY_META: Readonly<Record<FamilySlug, FamilyMeta>> = {
  overlays: {
    slug: "overlays",
    label: "Overlays",
    shortLabel: "Overlays",
    description:
      "Additive DrawerKeyboardShell, AlertDrawer, and Drilldown primitives alongside stock dialogs, alert dialogs, drawers, sheets, popovers, hover cards, and tooltips.",
    extendedCategory: "overlays",
    order: 0,
  },
  menus: {
    slug: "menus",
    label: "Menus",
    shortLabel: "Menus",
    description:
      "Polymorphic MenuList alongside stock context menus, dropdown menus, and menubars adapting across Breakpoints.",
    extendedCategory: "menus",
    order: 1,
  },
  navigation: {
    slug: "navigation",
    label: "Navigation",
    shortLabel: "Navigation",
    description:
      "Multi-edge navbars, navigation rails, polymorphic NavList, action bars, breadcrumbs, sidebars, tabs, pagination, and scroll progress indicators.",
    extendedCategory: "navigation",
    order: 2,
  },
  layout: {
    slug: "layout",
    label: "Layout",
    shortLabel: "Layout",
    description:
      "Stateless Breakpoint and Input Capability branch primitives alongside accordions, collapsibles, cards, split panels, scroll areas, aspect ratios, separators, and RTL direction helpers.",
    extendedCategory: "layout",
    order: 3,
  },
  pickers: {
    slug: "pickers",
    label: "Pickers & Filters",
    shortLabel: "Pickers",
    description:
      "Command, faceted filter, time, time-range, and date-time pickers alongside stock calendar, combobox, and select controls with Wall Time and Selection Commit.",
    extendedCategory: "pickers",
    order: 4,
  },
  forms: {
    slug: "forms",
    label: "Forms & Inputs",
    shortLabel: "Forms",
    description:
      "Accessible Base UI buttons, inputs, input groups, OTP codes, checkboxes, switches, radios, sliders, toggles, and composable form fields.",
    order: 5,
  },
  "data-display": {
    slug: "data-display",
    label: "Data Display",
    shortLabel: "Data Display",
    description:
      "Avatars, badges, keyboard shortcuts, tables, carousels, list items, and Recharts-powered charts styled across all 5 Base UI themes.",
    order: 6,
  },
  feedback: {
    slug: "feedback",
    label: "Feedback",
    shortLabel: "Feedback",
    description:
      "Alerts, empty states, progress bars, skeletons, spinners, Base UI toasts, and Sonner notifications.",
    order: 7,
  },
  ai: {
    slug: "ai",
    label: "AI, Chat & Code",
    shortLabel: "AI & Chat",
    description:
      "Official shadcn/ui Base UI chat, message, attachment, bubble, trace, questionnaire, marker, and Shiki-highlighted code-block primitives.",
    order: 8,
  },
}

export const EXTENDED_CATEGORY_ORDER: readonly PrimaryCategory[] = [
  "overlays",
  "menus",
  "navigation",
  "layout",
  "pickers",
] as const

export const EXTENDED_CATEGORY_LABELS: Readonly<
  Record<PrimaryCategory, string>
> = {
  overlays: "Overlays",
  menus: "Menus",
  navigation: "Navigation",
  layout: "Layout",
  pickers: "Pickers",
}

export function isFamilySlug(value: string | undefined): value is FamilySlug {
  return value !== undefined && Object.hasOwn(FAMILY_META, value)
}

export function getAdjacentFamilies(slug: FamilySlug): {
  readonly prev: FamilyMeta | null
  readonly next: FamilyMeta | null
} {
  const index = FAMILY_ORDER.indexOf(slug)
  const prevSlug = index > 0 ? FAMILY_ORDER[index - 1] : undefined
  const nextSlug =
    index >= 0 && index < FAMILY_ORDER.length - 1
      ? FAMILY_ORDER[index + 1]
      : undefined
  return {
    prev: prevSlug ? FAMILY_META[prevSlug] : null,
    next: nextSlug ? FAMILY_META[nextSlug] : null,
  }
}

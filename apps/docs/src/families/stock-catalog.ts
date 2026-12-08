import type { FamilySlug } from "./taxonomy.ts"

export type PackageManager = "pnpm" | "npm" | "yarn" | "bun"

export const PACKAGE_MANAGERS: readonly PackageManager[] = [
  "pnpm",
  "npm",
  "yarn",
  "bun",
] as const

export function formatDlxCommand(pm: PackageManager, args: string): string {
  switch (pm) {
    case "pnpm":
      return `pnpm dlx ${args}`
    case "npm":
      return `npx ${args}`
    case "yarn":
      return `yarn dlx ${args}`
    case "bun":
      return `bunx --bun ${args}`
  }
}

export interface StockComponentEntry {
  readonly name: string
  readonly title: string
  readonly description: string
  readonly family: FamilySlug
  readonly source: "stock"
  readonly docsUrl: string
  readonly familyHref: string
}

interface StockComponentSeed {
  readonly name: string
  readonly title: string
  readonly description: string
  readonly family: FamilySlug
}

const SHADCN_BASE_DOCS_PREFIX = "https://ui.shadcn.com/docs/components/base/"
const SHADCN_STOCK_DOCS_OVERRIDES: Readonly<Record<string, string>> = {
  // Upstream shadcn/ui documents Sonner under /components/radix/sonner while /components/base/toast covers Base UI Toast.
  sonner: "https://ui.shadcn.com/docs/components/radix/sonner",
}

export function getStockDocsUrl(slug: string): string {
  if (Object.hasOwn(SHADCN_STOCK_DOCS_OVERRIDES, slug)) {
    return SHADCN_STOCK_DOCS_OVERRIDES[slug]
  }
  return `${SHADCN_BASE_DOCS_PREFIX}${slug}`
}

export function getStockCliCommand(
  slug: string,
  pm: PackageManager = "pnpm",
): string {
  const cleanItem = slug.trim().replace(/\.json$/, "")
  if (cleanItem.length === 0) {
    throw new Error("Stock component name must not be empty.")
  }
  return formatDlxCommand(pm, `shadcn@latest add ${cleanItem}`)
}

const STOCK_COMPONENT_SEEDS: readonly StockComponentSeed[] = [
  // Overlays (7)
  {
    name: "alert-dialog",
    title: "Alert Dialog",
    description:
      "Modal confirmation dialog that interrupts the user for critical or destructive decisions.",
    family: "overlays",
  },
  {
    name: "dialog",
    title: "Dialog",
    description:
      "Centered modal window overlaid on the primary view for focused tasks and forms.",
    family: "overlays",
  },
  {
    name: "drawer",
    title: "Drawer",
    description:
      "Edge-anchored panel with swipe-to-dismiss gestures built on Base UI Drawer.",
    family: "overlays",
  },
  {
    name: "hover-card",
    title: "Hover Card",
    description:
      "Floating preview card that reveals contextual details when hovering over a trigger.",
    family: "overlays",
  },
  {
    name: "popover",
    title: "Popover",
    description:
      "Anchored floating surface for rich interactive controls next to a trigger.",
    family: "overlays",
  },
  {
    name: "sheet",
    title: "Sheet",
    description:
      "Edge-anchored dialog Surface at any viewport edge for secondary workflows without swipe gestures.",
    family: "overlays",
  },
  {
    name: "tooltip",
    title: "Tooltip",
    description:
      "Compact floating hint displayed on pointer hover or keyboard focus.",
    family: "overlays",
  },

  // Menus (3)
  {
    name: "context-menu",
    title: "Context Menu",
    description:
      "Right-click or long-press contextual menu anchored to the pointer location.",
    family: "menus",
  },
  {
    name: "dropdown-menu",
    title: "Dropdown Menu",
    description:
      "Trigger-anchored action menu supporting groups, checkboxes, radios, and submenus.",
    family: "menus",
  },
  {
    name: "menubar",
    title: "Menubar",
    description:
      "Horizontal desktop-style application menu bar with roving keyboard navigation.",
    family: "menus",
  },

  // Navigation (5)
  {
    name: "breadcrumb",
    title: "Breadcrumb",
    description:
      "Hierarchical location trail linking parent routes back to the current page.",
    family: "navigation",
  },
  {
    name: "navigation-menu",
    title: "Navigation Menu",
    description:
      "Site navigation bar with structured dropdown content panels and keyboard focus support.",
    family: "navigation",
  },
  {
    name: "pagination",
    title: "Pagination",
    description:
      "Page-number navigation bar with previous, next, active, and ellipsis controls.",
    family: "navigation",
  },
  {
    name: "sidebar",
    title: "Sidebar",
    description:
      "Composable collapsible application sidebar with groups, submenus, and rail modes.",
    family: "navigation",
  },
  {
    name: "tabs",
    title: "Tabs",
    description:
      "Layered content switcher pairing accessible tab triggers with associated panels.",
    family: "navigation",
  },

  // Layout (8)
  {
    name: "accordion",
    title: "Accordion",
    description:
      "Vertically stacked disclosure sections that expand and collapse structured content.",
    family: "layout",
  },
  {
    name: "aspect-ratio",
    title: "Aspect Ratio",
    description:
      "Responsive frame container that preserves a fixed width-to-height proportion.",
    family: "layout",
  },
  {
    name: "card",
    title: "Card",
    description:
      "Structured surface container with header, title, description, content, and footer slots.",
    family: "layout",
  },
  {
    name: "collapsible",
    title: "Collapsible",
    description:
      "Interactive single-panel disclosure primitive that expands or hides content on demand.",
    family: "layout",
  },
  {
    name: "direction",
    title: "Direction",
    description:
      "DirectionProvider wrapper and hook for propagating LTR and RTL reading direction.",
    family: "layout",
  },
  {
    name: "resizable",
    title: "Resizable",
    description:
      "Accessible draggable split-pane layouts powered by react-resizable-panels.",
    family: "layout",
  },
  {
    name: "scroll-area",
    title: "Scroll Area",
    description:
      "Cross-browser styled scrollable viewport with custom overlay scrollbars.",
    family: "layout",
  },
  {
    name: "separator",
    title: "Separator",
    description:
      "Horizontal or vertical hairline divider that separates groups of content.",
    family: "layout",
  },

  // Pickers & Filters (4)
  {
    name: "calendar",
    title: "Calendar",
    description:
      "Accessible month calendar grid for single, multiple, and range date selection.",
    family: "pickers",
  },
  {
    name: "combobox",
    title: "Combobox",
    description:
      "Searchable Base UI autocomplete input paired with a filterable option list and chips.",
    family: "pickers",
  },
  {
    name: "native-select",
    title: "Native Select",
    description:
      "Styled native HTML select control with option groups for zero-JS form ergonomics.",
    family: "pickers",
  },
  {
    name: "select",
    title: "Select",
    description:
      "Custom Base UI dropdown selector supporting grouped items, labels, and scroll buttons.",
    family: "pickers",
  },

  // Forms & Inputs (14)
  {
    name: "button",
    title: "Button",
    description:
      "Primary action trigger with variant, size, icon-slot, and Base UI render composition.",
    family: "forms",
  },
  {
    name: "button-group",
    title: "Button Group",
    description:
      "Connected toolbar strip grouping related buttons, inputs, and separators cleanly.",
    family: "forms",
  },
  {
    name: "checkbox",
    title: "Checkbox",
    description:
      "Accessible binary and indeterminate toggle control for form selections.",
    family: "forms",
  },
  {
    name: "field",
    title: "Field",
    description:
      "Composable form-field layout system connecting labels, controls, descriptions, and errors.",
    family: "forms",
  },
  {
    name: "input",
    title: "Input",
    description:
      "Single-line text input styled across all Base UI visual styles and validation states.",
    family: "forms",
  },
  {
    name: "input-group",
    title: "Input Group",
    description:
      "Input and textarea container supporting inline prefix/suffix addons, icons, and buttons.",
    family: "forms",
  },
  {
    name: "input-otp",
    title: "Input OTP",
    description:
      "Segmented one-time passcode input with paste handling and slot focus indicators.",
    family: "forms",
  },
  {
    name: "label",
    title: "Label",
    description:
      "Accessible form label pairing descriptive text with associated input controls.",
    family: "forms",
  },
  {
    name: "radio-group",
    title: "Radio Group",
    description:
      "Mutually exclusive radio options with roving arrow-key navigation.",
    family: "forms",
  },
  {
    name: "slider",
    title: "Slider",
    description:
      "Continuous single-value or dual-thumb range input supporting keyboard step adjustments.",
    family: "forms",
  },
  {
    name: "switch",
    title: "Switch",
    description:
      "Instant on/off toggle switch for binary preferences and settings.",
    family: "forms",
  },
  {
    name: "textarea",
    title: "Textarea",
    description:
      "Multi-line text input with consistent border, focus ring, and invalid styling.",
    family: "forms",
  },
  {
    name: "toggle",
    title: "Toggle",
    description:
      "Two-state pressable formatting or mode button with pressed visual state.",
    family: "forms",
  },
  {
    name: "toggle-group",
    title: "Toggle Group",
    description:
      "Coordinated set of single- or multi-select toggle buttons sharing consistent styling.",
    family: "forms",
  },

  // Data Display (7)
  {
    name: "avatar",
    title: "Avatar",
    description:
      "User or entity media circle with fallback initials, badges, and stacked avatar groups.",
    family: "data-display",
  },
  {
    name: "badge",
    title: "Badge",
    description:
      "Compact pill label for statuses, categories, counters, and inline metadata.",
    family: "data-display",
  },
  {
    name: "carousel",
    title: "Carousel",
    description:
      "Swipeable and keyboard-navigable content slider built on Embla Carousel.",
    family: "data-display",
  },
  {
    name: "chart",
    title: "Chart",
    description:
      "Theme-aware Recharts container with coordinated tooltips, legends, and CSS token colors.",
    family: "data-display",
  },
  {
    name: "item",
    title: "Item",
    description:
      "Flexible list-row primitive with media, title, description, actions, and group separators.",
    family: "data-display",
  },
  {
    name: "kbd",
    title: "Kbd",
    description:
      "Inline keyboard shortcut keycap and key-combination group indicator.",
    family: "data-display",
  },
  {
    name: "table",
    title: "Table",
    description:
      "Responsive semantic data table with header, body, footer, row, and caption primitives.",
    family: "data-display",
  },

  // Feedback (7)
  {
    name: "alert",
    title: "Alert",
    description:
      "Inline status callout highlighting informational notices, warnings, or errors.",
    family: "feedback",
  },
  {
    name: "empty",
    title: "Empty",
    description:
      "Structured empty-state layout with icon media, heading, explanation, and recovery actions.",
    family: "feedback",
  },
  {
    name: "progress",
    title: "Progress",
    description:
      "Determinate progress bar with accessible label and formatted completion value.",
    family: "feedback",
  },
  {
    name: "skeleton",
    title: "Skeleton",
    description:
      "Animated content placeholder preserving layout geometry while data loads.",
    family: "feedback",
  },
  {
    name: "sonner",
    title: "Sonner",
    description:
      "Opinionated stacked toast notifications powered by Sonner with theme synchronization.",
    family: "feedback",
  },
  {
    name: "spinner",
    title: "Spinner",
    description:
      "Compact accessible loading indicator for buttons, inline tasks, and async surfaces.",
    family: "feedback",
  },
  {
    name: "toast",
    title: "Toast",
    description:
      "Base UI native toast manager and viewport with swipe dismissal and action slots.",
    family: "feedback",
  },

  // AI, Chat & Code (8)
  {
    name: "attachment",
    title: "Attachment",
    description:
      "File and media attachment chip or card displaying thumbnails, metadata, and actions.",
    family: "ai",
  },
  {
    name: "bubble",
    title: "Bubble",
    description:
      "Conversational chat bubble group supporting sender alignment, content, and reactions.",
    family: "ai",
  },
  {
    name: "code-block",
    title: "Code Block",
    description:
      "Shiki-highlighted code viewer with language header, title, copy action, and dual-theme colors.",
    family: "ai",
  },
  {
    name: "marker",
    title: "Marker",
    description:
      "Inline status or citation marker pairing compact icons with highlighted metadata.",
    family: "ai",
  },
  {
    name: "message",
    title: "Message",
    description:
      "Structured conversation turn primitive with avatar, header, body, footer, and grouping.",
    family: "ai",
  },
  {
    name: "message-scroller",
    title: "Message Scroller",
    description:
      "Auto-sticking chat viewport with scroll-to-bottom trigger for streaming conversations.",
    family: "ai",
  },
  {
    name: "questionnaire",
    title: "Questionnaire",
    description:
      "Interactive multi-choice clarification card for human-in-the-loop agent prompts.",
    family: "ai",
  },
  {
    name: "trace",
    title: "Trace",
    description:
      "Collapsible execution timeline for visualizing agent reasoning steps and tool calls.",
    family: "ai",
  },
] as const

export const STOCK_COMPONENTS: readonly StockComponentEntry[] = Object.freeze(
  STOCK_COMPONENT_SEEDS.map((seed) =>
    Object.freeze({
      name: seed.name,
      title: seed.title,
      description: seed.description,
      family: seed.family,
      source: "stock" as const,
      docsUrl: getStockDocsUrl(seed.name),
      familyHref: `/families/${seed.family}#${seed.name}`,
    }),
  ),
)

export const STOCK_COMPONENT_MAP: ReadonlyMap<string, StockComponentEntry> =
  new Map(STOCK_COMPONENTS.map((entry) => [entry.name, entry] as const))

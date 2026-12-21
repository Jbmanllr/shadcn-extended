import { studioPresetNames, type StudioPresetId } from "../studio-presets.ts"
import {
  RECIPE_GUIDES,
  type RecipeAssumption,
  type RecipeGuideMeta,
  type RecipeStep,
} from "./recipe-guides.ts"

export type { RecipeAssumption, RecipeGuideMeta, RecipeStep }

interface RecipeBase {
  readonly slug: string
  readonly directory?: "navigation" | "scheduling"
  readonly preset?: StudioPresetId
  readonly title: string
  readonly component: string
  readonly surface: string
  readonly description: string
  readonly instructions: string
  readonly related: readonly string[]
  readonly keywords?: string
  readonly dependencies: readonly string[]
}

export interface RecipeSection {
  readonly id: string
  readonly title: string
}

export const RECIPE_SECTIONS: readonly RecipeSection[] = [
  { id: "preview", title: "Preview" },
  { id: "what-it-assumes", title: "What it assumes" },
  { id: "install", title: "Install" },
  { id: "walkthrough", title: "Walkthrough" },
  { id: "code", title: "Code" },
  { id: "related", title: "Related" },
]

export interface Recipe extends RecipeBase, RecipeGuideMeta {}

function withGuide(entry: RecipeBase): Recipe {
  const guide = RECIPE_GUIDES[entry.slug]
  if (!guide) {
    throw new Error(`Missing guide metadata for recipe "${entry.slug}".`)
  }
  return { ...entry, ...guide }
}

export const profileRecipe: Recipe = withGuide({
  slug: "edit-profile",
  preset: "drawer-sheet-dialog",
  title: "Edit a profile",
  component: "EditProfile",
  surface: "Dialog",
  description:
    "Start editing in a responsive Dialog. Narrow the preview to a Sheet or Drawer without losing your edits.",
  instructions:
    "Try a different display name, then switch widths. The form keeps its draft, focus and text selection. Save changes validates both fields and updates the profile. Cancel or Escape discards the edits. Change defaultName to personalize the example.",
  related: ["dialog", "adaptive", "drawer", "sheet", "drawer-keyboard-shell"],
  keywords: "mobile form responsive dialog",
  dependencies: [
    "adaptive",
    "use-adaptive-overlay",
    "use-staged-value",
    "drawer-keyboard-shell",
    "button",
    "field",
    "input",
    "dialog",
    "drawer",
    "sheet",
  ],
})

const popoverParts = [
  "use-adaptive-overlay",
  "popover",
  "drawer",
  "drawer-keyboard-shell",
  "button",
]
const pickerInstructions =
  "Open in a Drawer, edit and resize. Cancel discards the Staged Draft and Apply updates the submitted value. Open in a Popover to commit complete values immediately. Change label to name the task."

const menuParts = ["adaptive", "use-adaptive-overlay", "menu-list", "drawer"]
const rawRecipes: readonly RecipeBase[] = [
  profileRecipe,
  {
    slug: "archive-project",
    preset: "alert-drawer-dialog",
    title: "Archive a project",
    component: "ArchiveProject",
    surface: "Alert Dialog",
    description:
      "Confirm a project change in an Alert Dialog or Alert Drawer. Cancel receives focus first.",
    instructions:
      "Open the confirmation with Enter. Change widths, then press Escape. Clicking the backdrop leaves the question open. Archive changes the status and Restore lets you try again. Pass project to rename the project.",
    related: ["alert-dialog", "alert-drawer", "adaptive"],
    keywords: "mobile confirmation destructive",
    dependencies: [
      "adaptive",
      "use-adaptive-overlay",
      "alert-dialog",
      "alert-drawer",
      "button",
    ],
  },
  {
    slug: "edit-note",
    preset: "drawer-popover",
    title: "Edit a note",
    surface: "Popover",
    component: "EditNote",
    description:
      "Open a note next to its button or edit in a Drawer on a phone.",
    instructions:
      "Edit the text and narrow the preview. Apply updates the note field. Escape or Cancel restores the original text. Replace the field with your own anchored content.",
    related: ["popover", "drawer", "textarea"],
    keywords: "mobile form",
    dependencies: [
      ...popoverParts,
      "adaptive",
      "use-staged-value",
      "field",
      "textarea",
    ],
  },
  {
    slug: "choose-date",
    preset: "date-picker-staged",
    title: "Choose a date",
    surface: "Popover",
    component: "ChooseDate",
    description:
      "Use a Calendar as a mobile date picker with Apply and Cancel, or pick immediately from a wider Popover.",
    instructions:
      "Open on a phone, choose a day and widen the preview. The submitted date waits for Apply. Open on desktop to choose immediately. The selected day and visible month survive a change of width.",
    related: ["popover", "calendar", "drawer"],
    keywords: "responsive date picker",
    dependencies: [...popoverParts, "use-staged-value", "calendar"],
  },
  {
    slug: "pick-date",
    directory: "scheduling",
    preset: "date-picker",
    title: "Pick a calendar date",
    component: "PickDate",
    surface: "Popover",
    description:
      "Use a segmented date field and calendar to choose the same date.",
    instructions:
      pickerInstructions +
      " Edit a segment with the arrow keys or choose a day on the calendar.",
    related: ["date-field", "date-picker", "popover"],
    keywords: "date picker segmented input",
    dependencies: [...popoverParts, "date-picker"],
  },
  {
    slug: "plan-stay",
    directory: "scheduling",
    preset: "date-range-picker",
    title: "Choose a stay",
    component: "PlanStay",
    surface: "Popover",
    description: "Select check-in and check-out dates in a shared calendar.",
    instructions:
      pickerInstructions +
      " Choose both dates before changing widths. The first click alone is local to the current calendar.",
    related: ["date-range-picker", "popover"],
    keywords: "date range calendar",
    dependencies: [...popoverParts, "date-range-picker"],
  },
  {
    slug: "opening-time",
    directory: "scheduling",
    title: "Set opening hours",
    surface: "Popover",
    component: "OpeningTime",
    description: "Set opening hours with the keyboard in a Popover or Drawer.",
    instructions:
      "Edit hours and minutes separately with the arrow keys. Apply updates the opens field. Cancel discards your edits. Change defaultValue to start at a different time.",
    related: ["time-field", "time-picker", "popover", "drawer"],
    keywords: "mobile time picker segments",
    dependencies: [...popoverParts, "adaptive", "time-picker"],
  },
  {
    slug: "choose-time",
    directory: "scheduling",
    preset: "time-picker",
    title: "Pick a time",
    component: "ChooseTime",
    surface: "Popover",
    description:
      "Choose a half-hour slot or enter a time. A phone opening waits for Apply even after you widen the preview.",
    instructions: pickerInstructions,
    keywords: "time picker TimePicker",
    related: ["time-picker", "popover"],
    dependencies: [...popoverParts, "time-picker"],
  },
  {
    slug: "schedule-window",
    directory: "scheduling",
    preset: "time-range-picker",
    title: "Set your availability",
    component: "ScheduleWindow",
    surface: "Popover",
    description:
      "Start a Time Range on a phone, then choose its end in a wider Popover. The start alone stays out of the submitted form.",
    instructions: pickerInstructions,
    keywords: "time range picker TimeRangePicker",
    related: ["time-range-picker", "popover"],
    dependencies: [...popoverParts, "time-range-picker"],
  },
  {
    slug: "schedule-meeting",
    directory: "scheduling",
    preset: "date-time-picker",
    title: "Schedule a meeting",
    component: "ScheduleMeeting",
    surface: "Popover",
    description:
      "Pick a date, resize and finish choosing a time. A date alone stays out of the submitted form.",
    instructions: pickerInstructions + " Times are in UTC.",
    keywords: "date time picker DateTimePicker",
    related: ["date-time-picker", "popover"],
    dependencies: [...popoverParts, "date-time-picker"],
  },

  {
    slug: "move-document",
    preset: "menu-list-dropdown",
    title: "Move a document",
    surface: "Dropdown Menu",
    component: "MoveDocument",
    description:
      "Find the same document commands in a Dropdown Menu or a Drawer with a Back button.",
    instructions:
      "Use the arrow keys to explore Move to, or narrow the preview and tap a folder. Escape goes back one level. Pin document (Alt+P) protects the document from removal. Change label to rename the trigger.",
    related: ["dropdown-menu", "menu-list", "drilldown"],
    dependencies: [...menuParts, "button", "dropdown-menu"],
  },
  {
    slug: "label-card",
    preset: "menu-list-context",
    title: "Label a project card",
    surface: "Context Menu",
    component: "LabelCard",
    description:
      "Right-click or long press a card to choose a label without losing the menu when the screen narrows.",
    instructions:
      "On a phone, tap Card actions. Open Label and pick Research. Lock label (Alt+L) prevents clearing it. Change label to name your card. The stock context trigger stays in place on both surfaces.",
    related: ["context-menu", "menu-list"],
    dependencies: [...menuParts, "context-menu", "button"],
  },
  {
    slug: "organize-table",
    preset: "menu-list-menubar",
    title: "Adjust a table layout",
    surface: "Menubar",
    component: "OrganizeTable",
    description:
      "Use Table to set the density and View to toggle grid lines. Both Menubar triggers stay available on a phone.",
    instructions:
      "Use the arrows to switch menus. Narrow the preview with Density open. Escape goes back before it dismisses the Drawer. Lock layout (Alt+L) protects against a reset. Change label to name the first menu.",
    related: ["menubar", "menu-list"],
    dependencies: [...menuParts, "menubar"],
  },

  {
    slug: "set-priority",
    title: "Set a priority",
    surface: "Select",
    component: "SetPriority",
    description:
      "Open the stock Select on desktop or pick from radio buttons in a Drawer. Each choice takes effect immediately.",
    instructions:
      "Use the arrow keys to explore the list and change widths. The same trigger and selected value remain in place. Escape dismisses the controls. Customize label or pass a ref to the trigger.",
    related: ["select", "radio-group", "drawer"],
    dependencies: [
      "adaptive",
      "use-adaptive-overlay",
      "field",
      "select",
      "drawer",
      "radio-group",
    ],
  },
  {
    slug: "find-city",
    preset: "combobox-inline-popup",
    title: "Find a city",
    surface: "Combobox",
    component: "FindCity",
    description:
      "Search cities in a Combobox. Narrow the preview to finish your search in a Drawer with an inline list.",
    instructions:
      "Type Ber and resize, then choose Berlin. Open on mobile to wait for Apply or discard with Cancel. Open on desktop to choose immediately. The search text stays separate from the submitted city. Pass label or an input ref to customize the field.",
    related: ["combobox", "drawer-keyboard-shell", "input-group"],
    dependencies: [
      "use-adaptive-overlay",
      "use-staged-value",
      "button",
      "combobox",
      "field",
      "input-group",
      "drawer",
      "drawer-keyboard-shell",
    ],
  },

  {
    slug: "browse-ancestors",
    preset: "breadcrumb-overflow",
    directory: "navigation",
    title: "Browse parent folders",
    surface: "Breadcrumb",
    component: "BrowseAncestors",
    description:
      "Keep Settings visible and open the hidden folders in a dropdown or Drawer.",
    instructions:
      "Open Show project ancestors and focus Atlas. Narrow the preview below md to keep Atlas focused in a Drawer. Escape returns to the ellipsis. Set maxWidth to 100% to let the trail grow with its container. In Studio, change List width to reveal folders without changing the viewport.",
    related: ["breadcrumb-overflow-list", "breadcrumb", "nav-list"],
    keywords: "breadcrumb overflow hidden ancestors width dropdown Drawer",
    dependencies: [
      "breadcrumb",
      "breadcrumb-overflow-list",
      "drawer",
      "nav-list",
      "use-adaptive-overlay",
    ],
  },
  {
    slug: "browse-overflow",
    preset: "navigation-menu-overflow",
    directory: "navigation",
    title: "Browse links that no longer fit",
    surface: "Navigation Menu",
    component: "BrowseOverflow",
    description:
      "Keep Home in the bar and open the remaining links in a dropdown or Drawer.",
    instructions:
      "Open More links, then Products, and focus SDK. Narrow the preview below md to continue in a Drawer. Set maxWidth to 100% to let the row grow with your header. Use List width in Studio to move Products back into the bar.",
    related: ["navigation-menu-overflow-list", "navigation-menu", "nav-list"],
    keywords: "navigation overflow links sections width dropdown Drawer",
    dependencies: [
      "navigation-menu",
      "navigation-menu-overflow-list",
      "drawer",
      "nav-list",
      "use-adaptive-overlay",
    ],
  },
  {
    slug: "browse-site",
    preset: "nav-list-navigation",
    title: "Browse a product site",
    surface: "Navigation Menu",
    component: "SiteNav",
    description:
      "Use one link tree for desktop and mobile. Visit Pricing directly or open Products and Developers to find the SDK.",
    instructions:
      "On a phone, choose between a single Menu and separate section triggers. Try Accordion, Drilldown and Nested Drawers. Focus SDK, then widen the preview to continue on desktop. Replace the hash destinations with your routes and use label to rename the menu button.",
    related: ["navigation-menu", "nav-list", "navbar", "drilldown"],
    dependencies: [
      "adaptive",
      "use-adaptive-overlay",
      "button",
      "drawer",
      "navigation-menu",
      "nav-list",
    ],
  },
]

export const recipes: readonly Recipe[] = rawRecipes.map((entry) =>
  entry.slug === profileRecipe.slug ? profileRecipe : withGuide(entry),
)

export function studioLink({ preset }: Recipe) {
  if (!preset) return
  return {
    href: "/playgrounds/adaptive?preset=" + preset,
    label: "Open in Studio · " + studioPresetNames[preset],
  }
}

export function recipeSourcePath(recipe: Recipe) {
  return `recipes/${recipe.directory ?? "examples"}/${recipe.slug}.tsx`
}

export function recipeHref(recipe: Recipe) {
  return `/recipes/${recipe.slug}`
}

export const recipeSummary =
  "Try a live example, install its dependencies and copy the TSX into your app."
export const recipeCount =
  recipes.length + (recipes.length === 1 ? " recipe" : " recipes")

export function groupRecipesBySurface<T extends Pick<Recipe, "surface">>(
  items: readonly T[],
) {
  return Array.from(new Set(items.map((item) => item.surface)), (surface) => ({
    surface,
    entries: items.filter((item) => item.surface === surface),
  }))
}

export const recipeGroups = groupRecipesBySurface(recipes)

export function recipeSearchText(recipe: Recipe) {
  return [
    recipe.title,
    recipe.guideTitle,
    recipe.guideSubtitle,
    recipe.surface,
    recipe.description,
    recipe.keywords,
    ...recipe.steps.map((step) => step.title),
    "recipe",
    "guide",
  ]
    .join(" ")
    .toLowerCase()
}

export function relatedRecipes(slug: string) {
  return recipes.filter((recipe) => recipe.related.includes(slug))
}

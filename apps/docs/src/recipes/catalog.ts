export interface Recipe {
  readonly slug: string
  readonly title: string
  readonly component: string
  readonly surface: string
  readonly description: string
  readonly instructions: string
  readonly related: readonly string[]
  readonly keywords?: string
  readonly dependencies: readonly string[]
}

export const profileRecipe = {
  slug: "edit-profile",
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
} satisfies Recipe

const popoverParts = [
  "use-adaptive-overlay",
  "popover",
  "drawer",
  "drawer-keyboard-shell",
  "button",
]
const pickerInstructions =
  "Open in a Drawer, edit and resize. Cancel discards the Staged Draft and Apply updates the submitted value. Open in a Popover to commit complete values immediately. Change label to name the task."

export const recipes: readonly Recipe[] = [
  profileRecipe,
  {
    slug: "archive-project",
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
    slug: "opening-time",
    title: "Set opening hours",
    surface: "Popover",
    component: "OpeningTime",
    description:
      "Choose a single opening time with the native time input inside a Popover or Drawer.",
    instructions:
      "Use the device time control and press Apply. Cancel keeps the submitted opens field unchanged. Change defaultValue to start at a different time.",
    related: ["popover", "input", "time-picker"],
    keywords: "mobile native time",
    dependencies: [
      ...popoverParts,
      "adaptive",
      "use-staged-value",
      "field",
      "input",
    ],
  },
  {
    slug: "choose-time",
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
    title: "Set your availability",
    component: "ScheduleWindow",
    surface: "Popover",
    description:
      "Start a time range on a phone, then choose its end in a wider Popover. The start alone stays out of the submitted form.",
    instructions: pickerInstructions,
    keywords: "time range picker TimeRangePicker",
    related: ["time-range-picker", "popover"],
    dependencies: [...popoverParts, "time-range-picker"],
  },
  {
    slug: "schedule-meeting",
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
]

export function recipeHref(recipe: Recipe) {
  return `/recipes/${recipe.slug}`
}

export const recipeSummary =
  "Try a live example, install its dependencies and copy the TSX into your app."
export const recipeCount =
  recipes.length + (recipes.length === 1 ? " recipe" : " recipes")

export const recipeGroups = Array.from(
  new Set(recipes.map((recipe) => recipe.surface)),
  (surface) => ({
    surface,
    entries: recipes.filter((recipe) => recipe.surface === surface),
  }),
)

export function recipeSearchText(recipe: Recipe) {
  return [
    recipe.title,
    recipe.surface,
    recipe.description,
    recipe.keywords,
    "recipe",
  ]
    .join(" ")
    .toLowerCase()
}

export function relatedRecipes(slug: string) {
  return recipes.filter((recipe) => recipe.related.includes(slug))
}

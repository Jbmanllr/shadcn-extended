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

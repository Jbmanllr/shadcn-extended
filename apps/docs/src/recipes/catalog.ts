export interface Recipe {
  readonly slug: string
  readonly title: string
  readonly component: string
  readonly surface: string
  readonly description: string
  readonly instructions: string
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

export const recipes: readonly Recipe[] = [profileRecipe]

export function recipeHref(recipe: Recipe) {
  return `/recipes/${recipe.slug}`
}

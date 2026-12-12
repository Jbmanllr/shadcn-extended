import { Link } from "react-router"

import { recipeHref, relatedRecipes } from "../lib/catalog/recipes"

export function RelatedRecipes({ slug }: { slug: string }) {
  const entries = relatedRecipes(slug)
  if (entries.length === 0) return null

  return (
    <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground">
        {entries.length === 1 ? "Recipe" : "Recipes"}
      </span>
      {entries.slice(0, 3).map((recipe) => (
        <Link
          className="underline underline-offset-4"
          key={recipe.slug}
          to={recipeHref(recipe)}
        >
          {recipe.title}
        </Link>
      ))}
      {entries.length > 3 && (
        <Link className="underline underline-offset-4" to="/recipes">
          All recipes
        </Link>
      )}
    </div>
  )
}

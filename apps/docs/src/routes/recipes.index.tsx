import { Link } from "react-router"
import { ShowcaseShell } from "../components/showcase-shell"
import { buildPageMeta } from "../lib/seo/seo"
import {
  recipeHref,
  recipes,
  recipeCount,
  recipeGroups,
  recipeSummary as description,
} from "../lib/catalog/recipes"

export function meta() {
  return buildPageMeta({
    title: "Recipes — shadcn-extended",
    description,
    pathname: "/recipes",
    pageType: "components",
    numberOfItems: recipes.length,
  })
}

export default function RecipesPage() {
  return (
    <ShowcaseShell
      activeNav="recipes"
      mainClassName="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12"
    >
      <h1 className="text-4xl font-semibold tracking-tight">Recipes</h1>
      <p className="mt-3 text-muted-foreground">
        {recipeCount} · {description}
      </p>
      <Link
        to="/docs/guides/choosing-a-surface"
        className="mt-4 inline-block underline underline-offset-4"
      >
        Choosing a surface
      </Link>
      {recipeGroups.map(({ surface, entries }) => (
        <section key={surface} className="mt-10">
          <h2 className="mb-3 text-xl font-semibold">{surface}</h2>
          <ul className="divide-y border-y">
            {entries.map((recipe) => (
              <li key={recipe.slug}>
                <Link
                  className="grid gap-1 py-4 hover:underline sm:grid-cols-[15rem_1fr]"
                  to={recipeHref(recipe)}
                >
                  <strong>{recipe.title}</strong>
                  <span className="text-muted-foreground">
                    {recipe.description}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </ShowcaseShell>
  )
}

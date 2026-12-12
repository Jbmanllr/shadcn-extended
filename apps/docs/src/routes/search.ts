import { createFromSource } from "fumadocs-core/search/server"
import { loader as createSource, type LoaderConfig } from "fumadocs-core/source"

import { source } from "../lib/source"
import { recipes, recipeSearchText } from "../lib/catalog/recipes"

// Recipes live outside /docs. Include their public metadata in the static
// index without creating a second document route or indexing source code.
const pages = createSource({
  baseUrl: "/recipes",
  source: {
    files: recipes.map((recipe) => ({
      type: "page" as const,
      path: recipe.slug + ".md",
      data: {
        title: recipe.title,
        description: "Recipe · " + recipe.surface,
        structuredData: {
          headings: [],
          contents: [{ heading: undefined, content: recipeSearchText(recipe) }],
        },
      },
    })),
  },
})

const searchServer = createFromSource<LoaderConfig>(
  {
    ...source,
    getPages: () => [...source.getPages(), ...pages.getPages()],
  },
  {
    language: "english",
  },
)

export async function loader() {
  return searchServer.staticGET()
}

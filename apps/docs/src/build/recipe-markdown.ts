import { readFile } from "node:fs/promises"

import { SITE_CONFIG, type SiteConfig } from "../lib/site-config.ts"
import {
  recipeSourcePath,
  recipeHref,
  recipeGroups,
  recipeSummary,
  studioLink,
  recipeCount,
  type Recipe,
} from "../lib/catalog/recipes.ts"
import {
  directComposition,
  recipeInstallation,
  recipeParts,
} from "../recipes/dependencies.ts"

export async function renderRecipeMarkdown(
  recipe: Recipe,
  config: SiteConfig = SITE_CONFIG,
) {
  const file = new URL(`../${recipeSourcePath(recipe)}`, import.meta.url)
  const { text, prerequisite, command } = recipeInstallation(
    recipe,
    "pnpm",
    config,
  )
  const studio = studioLink(recipe)
  const source = await readFile(file, "utf8")
  const parts = recipeParts(recipe).map(
    (part) => `[${part.title}](${new URL(part.href, config.siteUrl).href})`,
  )
  return [
    `# ${recipe.title}`,
    `[${recipe.surface} recipe](${config.siteUrl}${recipeHref(recipe)})`,
    recipe.description,
    recipe.instructions,
    ...(studio ? [`[${studio.label}](${config.siteUrl}${studio.href})`] : []),
    "## Install dependencies",
    text,
    ...(prerequisite
      ? [`[${prerequisite.text}](${config.siteUrl}${prerequisite.href})`]
      : []),
    `\`\`\`bash\n${command}\n\`\`\``,
    parts.join(", "),
    "## Copy recipe",
    `Save the TSX as \`${recipe.slug}.tsx\` and render \`<${recipe.component} />\`.`,
    directComposition,
    `\`\`\`tsx\n${source}\`\`\`\n`,
  ].join("\n\n")
}

export function renderRecipeIndex(siteUrl: string, level = 1) {
  const h = "#".repeat(level)
  return (
    [
      h + " Recipes",
      recipeCount + " · " + recipeSummary,
      ...recipeGroups.map(({ surface, entries }) =>
        [
          h + "# " + surface,
          ...entries.map(
            (recipe) =>
              "- [" +
              recipe.title +
              "](" +
              siteUrl +
              recipeHref(recipe) +
              ".md) — " +
              recipe.description,
          ),
        ].join("\n"),
      ),
    ].join("\n\n") + "\n"
  )
}

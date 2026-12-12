import { readFile } from "node:fs/promises"

import { SITE_CONFIG, type SiteConfig } from "../lib/site-config.ts"
import { recipeHref, type Recipe } from "../recipes/catalog.ts"
import {
  directComposition,
  recipeCommand,
  recipeParts,
  recipeSetup,
} from "../recipes/dependencies.ts"

export async function renderRecipeMarkdown(
  recipe: Recipe,
  config: SiteConfig = SITE_CONFIG,
) {
  const file = new URL(
    `../recipes/examples/${recipe.slug}.tsx`,
    import.meta.url,
  )
  const source = await readFile(file, "utf8")
  const parts = recipeParts(recipe).map(
    (part) => `[${part.title}](${config.siteUrl}${part.href})`,
  )
  return [
    `# ${recipe.title}`,
    `[${recipe.surface} recipe](${config.siteUrl}${recipeHref(recipe)})`,
    recipe.description,
    recipe.instructions,
    "## Install dependencies",
    recipeSetup,
    `\`\`\`bash\n${recipeCommand(recipe, "pnpm", config)}\n\`\`\``,
    parts.join(", "),
    "## Copy recipe",
    `Save the TSX as \`${recipe.slug}.tsx\` and render \`<${recipe.component} />\`.`,
    directComposition,
    `\`\`\`tsx\n${source}\`\`\`\n`,
  ].join("\n\n")
}

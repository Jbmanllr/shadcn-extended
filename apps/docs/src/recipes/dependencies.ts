import {
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_HOOKS,
} from "../.generated/catalog.ts"
import {
  formatShadcnAddCommand,
  type PackageManager,
} from "../shared/package-manager.ts"
import { componentHref } from "../shared/catalog.ts"
import { formatRegistryTarget } from "../lib/cli-command.ts"
import { SITE_CONFIG, type SiteConfig } from "../lib/site-config.ts"
import type { Recipe } from "../lib/catalog/recipes.ts"

export function recipeParts(recipe: Recipe) {
  return recipe.dependencies.map((name) => {
    const component = CATALOG_COMPONENTS_BY_NAME[name]
    if (component)
      return {
        name,
        title: component.title,
        href: componentHref(component),
        source: "component" as const,
      }
    const hook = CATALOG_HOOKS.find((entry) => entry.name === name)
    if (hook)
      return {
        name,
        title: hook.title,
        href: `/docs/guides/hooks#${name}`,
        source: "hook" as const,
      }
    return {
      name,
      title: name
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" "),
      href: "https://ui.shadcn.com/docs/components/base/" + name,
      source: "stock" as const,
    }
  })
}

export function recipeCommand(
  recipe: Recipe,
  pm: PackageManager,
  config: SiteConfig = SITE_CONFIG,
) {
  const parts = recipeParts(recipe)
  const included = new Set<string>()
  for (const { name } of parts) {
    const entry =
      CATALOG_COMPONENTS_BY_NAME[name] ??
      CATALOG_HOOKS.find((hook) => hook.name === name)
    if (entry)
      for (const dep of [
        ...entry.hostDependencies,
        ...entry.internalDependencies,
      ])
        included.add(dep)
  }
  const targets = parts
    .filter(({ name }) => !included.has(name))
    .map(({ name, source }) =>
      source === "stock" ? name : formatRegistryTarget(name, {}, config),
    )
  return formatShadcnAddCommand(targets, pm)
}

export function recipeSetup(recipe: Recipe) {
  const localTime = recipe.dependencies.some((name) => {
    return CATALOG_COMPONENTS_BY_NAME[name]?.npmDependencies.some((specifier) =>
      specifier.startsWith("@systheme/time@"),
    )
  })
  const needsStyles = recipe.dependencies.some(
    (name) => name === "drawer-keyboard-shell" || name === "alert-drawer",
  )
  return {
    text:
      "Start in a shadcn Base UI project with the default @/ aliases. " +
      (needsStyles
        ? "The CLI includes the required styles. Run this command once."
        : "The adaptive-overlay-css style is optional."),
    prerequisite: localTime
      ? {
          text: "The picker requires @systheme/time. Configure the local package before running the command during the preview.",
          href: "/docs/guides/installation#standalone-systhemetime-package",
        }
      : undefined,
  }
}

export const directComposition =
  "To use the stock parts directly, move the imports and function body into your own component. Keep the hooks above the changing surfaces and the shared content inside each host."

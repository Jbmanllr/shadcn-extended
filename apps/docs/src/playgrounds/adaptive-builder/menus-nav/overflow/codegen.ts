import navigationSource from "../../../../recipes/navigation/browse-overflow.tsx?raw"
import breadcrumbSource from "../../../../recipes/navigation/browse-ancestors.tsx?raw"
import { planInstallation } from "../../../../lib/catalog/installation"
import { recipes } from "../../../../lib/catalog/recipes"
import type { ResolvedStudioOverflow } from "../../adaptive-builder-model"

interface OverflowImportCollector {
  add(spec: string, ...syms: readonly string[]): void
  format(): string[]
  installation(
    formatRegistryTarget: (name: string) => string,
    visibleTiers: number,
  ): { readonly installCommand: string }
}

const OVERFLOW_DEFAULTS_RE = /^const defaults = [\s\S]*? as const$/gm

function replaceOverflowDefaults(
  source: string,
  settings: string,
  slug: string,
): string {
  const matches = [...source.matchAll(OVERFLOW_DEFAULTS_RE)]
  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly 1 editable \`const defaults = ... as const\` block in overflow recipe "${slug}", found ${matches.length}.`,
    )
  }
  const match = matches[0]!
  const index = match.index
  if (index === undefined) {
    throw new Error(
      `Could not locate editable \`const defaults = ... as const\` block in overflow recipe "${slug}".`,
    )
  }
  return (
    source.slice(0, index) + settings + source.slice(index + match[0].length)
  )
}

export function generateOverflowRecipe(
  overflow: ResolvedStudioOverflow,
  imports: OverflowImportCollector,
  formatTarget: (name: string) => string,
) {
  const { width: maxWidth, navigation, adaptive, responsive } = overflow
  const source = navigation ? navigationSource : breadcrumbSource
  if (adaptive) {
    const slug = navigation ? "browse-overflow" : "browse-ancestors"
    const recipe = recipes.find((entry) => entry.slug === slug)
    if (!recipe) {
      throw new Error(`Missing overflow recipe metadata for "${slug}".`)
    }
    const settings = `const defaults = ${JSON.stringify({ maxWidth, responsive }, null, 2)} as const`
    const prepared = replaceOverflowDefaults(source, settings, slug)
    const code =
      prepared.replaceAll("export function ", "function ") +
      `\nexport function AdaptiveExample() {\n  return <${recipe.component} />\n}\n`
    const { installCommand } = planInstallation(
      recipe.dependencies,
      formatTarget,
    )
    return { code, installCommand }
  }

  // Keep the row and its destinations. Standalone sections use the native entries.
  const row = navigation ? "SiteMenu" : "ProjectTrail"
  const parts = source.split("export function " + row)
  if (parts.length !== 2 || !parts[1]) {
    throw new Error(
      `Expected exactly 1 standalone overflow row "${row}", found ${parts.length - 1}.`,
    )
  }
  const declaration = parts[1]
  if (navigation) {
    imports.add("react", "useSyncExternalStore", "type ReactNode")
    imports.add(
      "@/components/ui/shadcn-extended/nav-entries",
      "NavLink",
      "NavSection",
    )
    imports.add("@/components/ui/navigation-menu", "NavigationMenu")
    imports.add(
      "@/components/ui/shadcn-extended/navigation-menu-overflow-list",
      "NavigationMenuOverflowList",
      "type NavigationMenuOverflowListProps",
      "useNavigationMenuOverflow",
    )
  } else {
    imports.add(
      "@/components/ui/breadcrumb",
      "Breadcrumb",
      "BreadcrumbItem",
      "BreadcrumbLink",
      "BreadcrumbPage",
    )
    imports.add(
      "@/components/ui/shadcn-extended/breadcrumb-overflow-list",
      "BreadcrumbOverflowList",
      "type BreadcrumbOverflowListProps",
    )
  }
  const code = [
    '"use client"',
    "",
    ...imports.format(),
    "",
    "export function AdaptiveExample() {",
    ...(navigation ? ["  const navigation = useNavigationMenuOverflow()"] : []),
    `  return <${row}${navigation ? " navigation={navigation}" : ""} maxWidth={${maxWidth}} />`,
    "}",
    "",
    "function " + row + declaration,
  ].join("\n")
  return { code, ...imports.installation(formatTarget, 1) }
}

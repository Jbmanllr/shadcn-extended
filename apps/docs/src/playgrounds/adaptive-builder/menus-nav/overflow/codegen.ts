import navigationSource from "../../../../recipes/navigation/browse-overflow.tsx?raw"
import breadcrumbSource from "../../../../recipes/navigation/browse-ancestors.tsx?raw"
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

export function generateOverflowRecipe(
  overflow: ResolvedStudioOverflow,
  imports: OverflowImportCollector,
  formatTarget: (name: string) => string,
) {
  const { width: maxWidth, navigation, adaptive, responsive } = overflow
  const source = navigation ? navigationSource : breadcrumbSource
  if (adaptive) {
    const slug = navigation ? "browse-overflow" : "browse-ancestors"
    const recipe = recipes.find((entry) => entry.slug === slug)!
    for (const name of recipe.dependencies) imports.add("@/" + name)
    const settings = `const defaults = ${JSON.stringify({ maxWidth, responsive }, null, 2)} as const`
    const code =
      source
        .replace(/const defaults = [\s\S]*? as const/, settings)
        .replaceAll("export function ", "function ") +
      `\nexport function AdaptiveExample() {\n  return <${recipe.component} />\n}\n`
    return { code, ...imports.installation(formatTarget, 1) }
  }

  // Keep the row and its destinations. Standalone sections use the native entries.
  const row = navigation ? "SiteMenu" : "ProjectTrail"
  const declaration = source.split("export function " + row)[1]
  if (!declaration) throw new Error("Missing overflow row " + row)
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

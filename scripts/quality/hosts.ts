import { existsSync } from "node:fs"

export const publicHosts = new Map([
  ["navigation-menu", "NavigationMenu"],
  ["breadcrumb", "Breadcrumb"],
])

export function installedHosts() {
  return new Map(
    [...publicHosts].filter(([slug]) =>
      existsSync(
        `registry/shadcn/ui/navigation/${slug}-overflow-list.manifest.json`,
      ),
    ),
  )
}

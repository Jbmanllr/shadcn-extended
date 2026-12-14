import { existsSync } from "node:fs"

export const publicHosts = new Map([
  ["navigation-menu", "NavigationMenu"],
  ["breadcrumb", "Breadcrumb"],
])

export const layoutPublicHosts = new Map([
  ["corner-marks", "CornerMarks"],
  ["section", "Section"],
  ["container", "Container"],
  ["grid", "Grid"],
  ["grid-intersections", "GridIntersections"],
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

export function installedLayoutHosts() {
  return new Map(
    [...layoutPublicHosts].filter(
      ([slug]) =>
        existsSync(`registry/shadcn/ui/layout/${slug}.manifest.json`) ||
        existsSync(`registry/shadcn/ui/layout/${slug}/${slug}.manifest.json`),
    ),
  )
}

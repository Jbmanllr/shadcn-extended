export const PACKAGE_MANAGERS = ["pnpm", "npm", "yarn", "bun"] as const
export type PackageManager = (typeof PACKAGE_MANAGERS)[number]
export const DEFAULT_PACKAGE_MANAGER: PackageManager = "pnpm"

export function formatShadcnAddCommand(
  targets: readonly string[],
  pm: PackageManager = DEFAULT_PACKAGE_MANAGER,
): string {
  const args = `shadcn@latest add ${targets.join(" ")}`
  switch (pm) {
    case "pnpm":
      return `pnpm dlx ${args}`
    case "npm":
      return `npx ${args}`
    case "yarn":
      return `yarn dlx ${args}`
    case "bun":
      return `bunx --bun ${args}`
  }
}

export function getStockCliCommand(
  slug: string,
  pm: PackageManager = DEFAULT_PACKAGE_MANAGER,
): string {
  const cleanItem = slug.trim().replace(/\.json$/, "")
  if (cleanItem.length === 0) {
    throw new Error("Stock component name must not be empty.")
  }
  return formatShadcnAddCommand([cleanItem], pm)
}

export function formatPackageInstallCommand(
  packageName: string,
  pm: PackageManager = DEFAULT_PACKAGE_MANAGER,
): string {
  const cleanPkg = packageName.trim()
  if (cleanPkg.length === 0) {
    throw new Error("Package name must not be empty.")
  }
  switch (pm) {
    case "pnpm":
      return `pnpm add ${cleanPkg}`
    case "npm":
      return `npm install ${cleanPkg}`
    case "yarn":
      return `yarn add ${cleanPkg}`
    case "bun":
      return `bun add ${cleanPkg}`
  }
}

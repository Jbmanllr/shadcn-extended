import {
  CATALOG_COMPONENTS,
  CATALOG_COMPONENTS_BY_NAME,
} from "../../.generated/catalog"
import { planInstallation } from "../../lib/catalog/installation"

const uiItemsByImport = new Map(
  CATALOG_COMPONENTS.map(({ importPath, name }) => [importPath, name]),
)

export class ImportCollector {
  private readonly mods = new Map<string, Set<string>>()

  addUi(name: string, ...syms: readonly string[]): void {
    const spec =
      CATALOG_COMPONENTS_BY_NAME[name]?.importPath ?? `@/components/ui/${name}`
    this.add(spec, ...syms)
  }

  add(spec: string, ...syms: readonly string[]): void {
    let set = this.mods.get(spec)
    if (!set) {
      set = new Set<string>()
      this.mods.set(spec, set)
    }
    for (const s of syms) if (s.length > 0) set.add(s)
  }

  installation(
    formatRegistryTarget: (name: string) => string,
    visibleTiers: number,
  ) {
    const names = new Set<string>()
    for (const specifier of this.mods.keys()) {
      if (specifier.startsWith("@/"))
        names.add(
          uiItemsByImport.get(specifier) ??
            specifier.slice(specifier.lastIndexOf("/") + 1),
        )
    }
    if (visibleTiers > 1 && (names.has("dialog") || names.has("sheet")))
      names.add("adaptive-overlay-css")
    const { installCommand, requiresTimePackage } = planInstallation(
      names,
      formatRegistryTarget,
    )
    return { installCommand, requiresTimePackage }
  }

  format(): string[] {
    const ext: string[] = []
    const int: string[] = []
    for (const s of this.mods.keys()) (s.startsWith("@/") ? int : ext).push(s)
    ext.sort((a, b) =>
      a === "react" ? -1 : b === "react" ? 1 : a.localeCompare(b),
    )
    int.sort((a, b) => a.localeCompare(b))
    const out = ext.map((s) => this.fmt(s))
    if (ext.length > 0 && int.length > 0) out.push("")
    for (const s of int) out.push(this.fmt(s))
    return out
  }

  private fmt(spec: string): string {
    const syms = [...(this.mods.get(spec) ?? [])].sort((a, b) => {
      const aT = a.startsWith("type ")
      const bT = b.startsWith("type ")
      return aT !== bT ? (aT ? 1 : -1) : a.localeCompare(b)
    })
    return syms.length === 1 || spec === "react"
      ? `import { ${syms.join(", ")} } from "${spec}"`
      : `import {\n  ${syms.join(",\n  ")},\n} from "${spec}"`
  }
}

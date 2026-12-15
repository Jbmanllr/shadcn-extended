import { normalizeRegistryDependencyName } from "../../../../scripts/lib/registry-scan.mjs"
import type { SiteConfig } from "../lib/site-config-core.mjs"
import { sameRegistryDependencyName } from "../lib/catalog/registry-dependency.ts"

interface DependencyInput {
  readonly dependencies?: readonly string[]
  readonly registryDependencies?: readonly string[]
}

const REGISTRY_URL_ITEM_RE = /\/r\/([^/?#]+)\.json$/
const REGISTRY_SCOPED_ITEM_RE = /^@[^/]+\/([^/?#]+)$/
const REGISTRY_REPO_ITEM_RE = /^[^/]+\/[^/]+\/([^/?#]+)$/

function extractRegistryItemSlug(rawDependency: string, config: SiteConfig) {
  const dependency = rawDependency.trim()
  // Published sources can also come from a different build or repository.
  return (
    sameRegistryDependencyName(dependency, config) ??
    REGISTRY_URL_ITEM_RE.exec(dependency)?.[1] ??
    REGISTRY_SCOPED_ITEM_RE.exec(dependency)?.[1] ??
    REGISTRY_REPO_ITEM_RE.exec(dependency)?.[1]
  )
}

export function collectTransitiveDependencies(
  startName: string,
  itemsByName: ReadonlyMap<string, DependencyInput>,
  options: {
    readonly excludeNames?: ReadonlySet<string>
    readonly publishedSite?: SiteConfig
  } = {},
) {
  const visited = new Set<string>()
  const postOrder: string[] = []
  const hostDeps = new Set<string>()
  const npmDeps = new Set<string>()

  function visit(name: string) {
    if (options.excludeNames?.has(name) || visited.has(name)) {
      return
    }
    visited.add(name)
    const item = itemsByName.get(name)
    if (!item) {
      return
    }

    for (const npmDep of item.dependencies ?? []) {
      if (typeof npmDep === "string" && npmDep.length > 0) {
        npmDeps.add(npmDep)
      }
    }

    for (const regDep of item.registryDependencies ?? []) {
      if (typeof regDep !== "string" || regDep.length === 0) {
        continue
      }
      const slug = options.publishedSite
        ? extractRegistryItemSlug(regDep, options.publishedSite)
        : normalizeRegistryDependencyName(regDep)
      if (slug && itemsByName.has(slug)) {
        visit(slug)
      } else if (options.publishedSite && itemsByName.has(regDep)) {
        visit(regDep)
      } else if (!options.publishedSite || !regDep.includes("/")) {
        // An unknown URL or scoped name in a published source can belong to
        // another registry. Only bare names identify missing host primitives.
        hostDeps.add(regDep)
      }
    }

    if (name !== startName) {
      postOrder.push(name)
    }
  }

  visit(startName)
  const compare = options.publishedSite
    ? undefined
    : (a: string, b: string) => a.localeCompare(b, "en")
  return {
    internalDependencies: postOrder,
    hostDependencies: [...hostDeps].sort(compare),
    npmDependencies: [...npmDeps].sort(compare),
  }
}

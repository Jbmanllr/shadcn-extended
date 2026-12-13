import { normalizeRegistryDependencyName } from "../../../../scripts/lib/registry-scan.mjs"

interface DependencyInput {
  readonly dependencies?: readonly string[]
  readonly registryDependencies?: readonly string[]
}

const REGISTRY_URL_ITEM_RE = /\/r\/([^/?#]+)\.json$/
const REGISTRY_SCOPED_ITEM_RE = /^@[^/]+\/([^/?#]+)$/
const REGISTRY_REPO_ITEM_RE = /^[^/]+\/[^/]+\/([^/?#]+)$/

function extractRegistryItemSlug(rawDependency: string): string | null {
  const trimmed = rawDependency.trim()
  if (trimmed.length === 0) {
    return null
  }
  const urlMatch = REGISTRY_URL_ITEM_RE.exec(trimmed)
  if (urlMatch?.[1]) {
    return urlMatch[1]
  }
  const scopedMatch = REGISTRY_SCOPED_ITEM_RE.exec(trimmed)
  if (scopedMatch?.[1]) {
    return scopedMatch[1]
  }
  const repoMatch = REGISTRY_REPO_ITEM_RE.exec(trimmed)
  if (repoMatch?.[1]) {
    return repoMatch[1]
  }
  return null
}

export function collectTransitiveDependencies(
  startName: string,
  itemsByName: ReadonlyMap<string, DependencyInput>,
  options: {
    readonly excludeNames?: ReadonlySet<string>
    readonly published?: boolean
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
      const slug = options.published
        ? extractRegistryItemSlug(regDep)
        : normalizeRegistryDependencyName(regDep)
      if (slug && itemsByName.has(slug)) {
        visit(slug)
      } else if (options.published && itemsByName.has(regDep)) {
        visit(regDep)
      } else if (!options.published || !regDep.includes("/")) {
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
  const compare = options.published
    ? undefined
    : (a: string, b: string) => a.localeCompare(b, "en")
  return {
    internalDependencies: postOrder,
    hostDependencies: [...hostDeps].sort(compare),
    npmDependencies: [...npmDeps].sort(compare),
  }
}

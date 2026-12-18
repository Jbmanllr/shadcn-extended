export const DEFAULT_NAMESPACE_PREFIX = "@shadcn-extended"
export const INTERNAL_GITHUB_PREFIX = "Jbmanllr/shadcn-extended/"
export const LEGACY_GITHUB_PREFIX = "Jbmanllr/systheme/"

export function toPosixPath(filePath) {
  return filePath.replaceAll("\\", "/")
}

// The CLI build also supports local paths. Hosted dependencies must match the
// site's addressing choice. Keep this leaf usable in both Node and the client.
const NAMESPACE = /^@[a-z0-9][a-z0-9-]*$/i
const INVALID_CHARACTERS = /[\s?#]/
const REGISTRY_URL_ITEM_RE = /\/r\/([^/?#]+)\.json$/
const REGISTRY_SCOPED_ITEM_RE = /^@[^/]+\/([^/?#]+)$/
const REGISTRY_REPO_ITEM_RE = /^[^/]+\/[^/]+\/([^/?#]+)$/

function posixBasename(value) {
  let end = value.length
  while (end > 1 && value.charCodeAt(end - 1) === 47) end -= 1
  if (end === 0) return ""
  const slash = value.lastIndexOf("/", end - 1)
  return slash === -1 ? value.slice(0, end) : value.slice(slash + 1, end)
}

function stripJsonSuffix(value) {
  return value.endsWith(".json") ? value.slice(0, -".json".length) : value
}

function tryParseUrl(value) {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

export function validateRegistryPrefix(prefix, addressing = "build") {
  const build = addressing === "build"
  if (typeof prefix !== "string" || (build && prefix.length === 0)) {
    throw new Error("REGISTRY_DEP_PREFIX must be a non-empty string.")
  }
  const invalidCharacters = INVALID_CHARACTERS.test(prefix)
  if (build && invalidCharacters) {
    throw new Error(
      `Invalid REGISTRY_DEP_PREFIX "${prefix}": whitespace, query strings ("?"), and fragments ("#") are not permitted.`,
    )
  }
  if (prefix.startsWith("@")) {
    if (addressing === "url") {
      throw new Error(
        `REGISTRY_DEP_PREFIX "${prefix}" cannot use @namespace addressing while REGISTRY_CLI_ADDRESSING="url". Set REGISTRY_CLI_ADDRESSING="namespace" once listed in the official shadcn directory.`,
      )
    }
    if (!NAMESPACE.test(prefix)) {
      throw new Error(
        build
          ? `Invalid REGISTRY_DEP_PREFIX "${prefix}": @namespace prefixes must match /^@[a-z0-9][a-z0-9-]*$/i.`
          : `REGISTRY_DEP_PREFIX "${prefix}" must be a valid @namespace (matching /^@[a-z0-9][a-z0-9-]*$/i).`,
      )
    }
    return "namespace"
  }
  if (
    build &&
    ((prefix.startsWith("/") && !prefix.startsWith("//")) ||
      prefix.startsWith("./"))
  ) {
    return "path"
  }
  if (!prefix.startsWith("http://") && !prefix.startsWith("https://")) {
    throw new Error(
      build
        ? `Invalid REGISTRY_DEP_PREFIX "${prefix}": expected an http(s):// URL, @namespace, or "/" / "./" path prefix.`
        : `REGISTRY_DEP_PREFIX must be an absolute http(s) URL or @namespace (got "${prefix}").`,
    )
  }
  if (addressing === "namespace") {
    throw new Error(
      `REGISTRY_DEP_PREFIX "${prefix}" must start with "@" when REGISTRY_CLI_ADDRESSING="namespace".`,
    )
  }
  if (invalidCharacters) {
    throw new Error(
      `REGISTRY_DEP_PREFIX must be a clean http(s) URL without whitespace, query strings, or fragments (got "${prefix}").`,
    )
  }
  try {
    new URL(prefix)
  } catch (cause) {
    throw new Error(
      build
        ? `Invalid REGISTRY_DEP_PREFIX "${prefix}": expected a valid http(s) URL.`
        : `REGISTRY_DEP_PREFIX must be a valid http(s) URL (got "${prefix}").`,
      { cause },
    )
  }
  return "url"
}

export function classifyRegistryDependency(dep) {
  if (typeof dep !== "string") {
    return { kind: "invalid", raw: dep, name: "" }
  }
  const trimmed = dep.trim()
  if (trimmed.length === 0) {
    return { kind: "invalid", raw: dep, name: "" }
  }
  if (trimmed.startsWith(INTERNAL_GITHUB_PREFIX)) {
    const rawName = trimmed.slice(INTERNAL_GITHUB_PREFIX.length)
    return {
      kind: "github",
      raw: trimmed,
      rawName,
      name: stripJsonSuffix(rawName),
    }
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const parsed = tryParseUrl(trimmed)
    if (parsed) {
      return {
        kind: "url",
        raw: trimmed,
        name: stripJsonSuffix(posixBasename(parsed.pathname)),
        url: parsed,
        validUrl: true,
      }
    }
    return {
      kind: "url",
      raw: trimmed,
      name: stripJsonSuffix(trimmed),
      url: null,
      validUrl: false,
    }
  }
  if (trimmed.startsWith("@")) {
    const slashIdx = trimmed.indexOf("/")
    if (slashIdx > 0) {
      return {
        kind: "namespace",
        raw: trimmed,
        scope: trimmed.slice(0, slashIdx),
        rest: trimmed.slice(slashIdx + 1),
        name: stripJsonSuffix(posixBasename(trimmed)),
      }
    }
    return {
      kind: "namespace",
      raw: trimmed,
      scope: trimmed,
      rest: "",
      name: stripJsonSuffix(trimmed),
    }
  }
  if (trimmed.includes("/")) {
    return {
      kind: "path",
      raw: trimmed,
      name: stripJsonSuffix(posixBasename(trimmed)),
    }
  }
  return {
    kind: "bare",
    raw: trimmed,
    name: stripJsonSuffix(trimmed),
  }
}

export function normalizeRegistryDependencyName(dep) {
  return classifyRegistryDependency(dep).name
}

export function sameRegistryDependencyName(dependency, config) {
  const { registryDepPrefix, registryOrigin } = config
  if (
    registryDepPrefix.startsWith("@") &&
    dependency.startsWith(`${registryDepPrefix}/`)
  ) {
    const name = dependency.slice(registryDepPrefix.length + 1)
    if (!name || name.includes("/")) {
      throw new Error(
        `Invalid registry dependency "${dependency}": expected ${registryDepPrefix}/<name>`,
      )
    }
    return name
  }

  // Either URL prefix can contain the other. Only a direct child names a flat item.
  const separator = dependency.lastIndexOf("/")
  if (separator < 0) return null
  const prefix = dependency.slice(0, separator)
  if (prefix !== registryDepPrefix && prefix !== `${registryOrigin}/r`) {
    return null
  }
  const item = dependency.slice(separator + 1)
  return item.endsWith(".json") ? item.slice(0, -".json".length) : null
}

export function resolvePublishedRegistryDependencyName(rawDependency, config) {
  if (typeof rawDependency !== "string") {
    return null
  }
  const dependency = rawDependency.trim()
  if (dependency.length === 0) {
    return null
  }
  // Published sources can also come from a different build or repository.
  return (
    sameRegistryDependencyName(dependency, config) ??
    REGISTRY_URL_ITEM_RE.exec(dependency)?.[1] ??
    REGISTRY_SCOPED_ITEM_RE.exec(dependency)?.[1] ??
    REGISTRY_REPO_ITEM_RE.exec(dependency)?.[1] ??
    null
  )
}

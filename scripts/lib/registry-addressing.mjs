export const DEFAULT_NAMESPACE_PREFIX = "@shadcn-extended"

// The CLI build also supports local paths. Hosted dependencies must match the
// site's addressing choice. Keep this leaf usable in both Node and the client.
const NAMESPACE = /^@[a-z0-9][a-z0-9-]*$/i
const INVALID_CHARACTERS = /[\s?#]/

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

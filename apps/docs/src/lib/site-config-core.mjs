const VALID_SITE_ENVS = new Set(["production", "preview", "development"])
const VALID_CLI_ADDRESSINGS = new Set(["url", "namespace"])

const DEFAULT_SITE_URL = "http://localhost:5173"
const DEFAULT_NAMESPACE_PREFIX = "@systheme"

const PR_PREVIEW_HOST_PATTERN = /^pr-\d+-.*\.workers\.dev$/i
const LOOPBACK_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "0.0.0.0",
])

const NAMESPACE_PREFIX_PATTERN = /^@[a-z0-9][a-z0-9-]*$/i

function validateHttpDepPrefix(prefix) {
  if (/\s/.test(prefix) || prefix.includes("?") || prefix.includes("#")) {
    throw new Error(
      `REGISTRY_DEP_PREFIX must be a clean http(s) URL without whitespace, query strings, or fragments (got "${prefix}").`,
    )
  }
  let parsed
  try {
    parsed = new URL(prefix)
  } catch {
    throw new Error(
      `REGISTRY_DEP_PREFIX must be a valid http(s) URL (got "${prefix}").`,
    )
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `REGISTRY_DEP_PREFIX must use http: or https: (got "${prefix}").`,
    )
  }
  if (parsed.search.length > 0 || parsed.hash.length > 0) {
    throw new Error(
      `REGISTRY_DEP_PREFIX must not include query strings or fragments (got "${prefix}").`,
    )
  }
}

export function normalizeOrigin(raw, label = "URL") {
  const trimmed = raw.trim().replace(/\/+$/, "")
  if (trimmed.length === 0) {
    throw new Error(`${label} must not be empty.`)
  }
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`${label} must be a valid http(s) URL (got "${raw}").`)
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${label} must use http: or https: (got "${raw}").`)
  }
  return parsed.origin
}

export function isLoopbackHostname(hostname) {
  const lower = hostname.toLowerCase()
  if (LOOPBACK_HOSTS.has(lower)) {
    return true
  }
  if (lower.endsWith(".localhost")) {
    return true
  }
  return /^127(?:\.\d{1,3}){3}$/.test(lower)
}

export function isIndexableSite(config) {
  if (config.siteEnv !== "production") {
    return false
  }
  let hostname
  try {
    hostname = new URL(config.siteUrl).hostname
  } catch {
    return false
  }
  if (hostname.length === 0 || isLoopbackHostname(hostname)) {
    return false
  }
  if (PR_PREVIEW_HOST_PATTERN.test(hostname)) {
    return false
  }
  return true
}

export function resolveSiteConfigFromEnv(env = {}) {
  const rawSiteEnv = env.SITE_ENV?.trim()
  const siteEnv =
    rawSiteEnv && rawSiteEnv.length > 0 ? rawSiteEnv : "development"

  if (!VALID_SITE_ENVS.has(siteEnv)) {
    throw new Error(
      `Invalid SITE_ENV "${rawSiteEnv}": expected "production", "preview", or "development".`,
    )
  }

  const rawSiteUrl = env.SITE_URL?.trim()
  const siteUrl =
    rawSiteUrl && rawSiteUrl.length > 0
      ? normalizeOrigin(rawSiteUrl, "SITE_URL")
      : DEFAULT_SITE_URL

  const rawRegistryOrigin = env.REGISTRY_ORIGIN?.trim()
  const registryOrigin =
    rawRegistryOrigin && rawRegistryOrigin.length > 0
      ? normalizeOrigin(rawRegistryOrigin, "REGISTRY_ORIGIN")
      : siteUrl

  const rawAddressing = env.REGISTRY_CLI_ADDRESSING?.trim()
  const registryCliAddressing =
    rawAddressing && rawAddressing.length > 0 ? rawAddressing : "url"

  if (!VALID_CLI_ADDRESSINGS.has(registryCliAddressing)) {
    throw new Error(
      `Invalid REGISTRY_CLI_ADDRESSING "${rawAddressing}": expected "url" or "namespace".`,
    )
  }

  const hasExplicitDepPrefix = Object.hasOwn(env, "REGISTRY_DEP_PREFIX")
  const rawDepPrefix = env.REGISTRY_DEP_PREFIX?.trim()
  let registryDepPrefix

  if (hasExplicitDepPrefix && env.REGISTRY_DEP_PREFIX !== undefined) {
    if (!rawDepPrefix || rawDepPrefix.length === 0) {
      throw new Error(
        "REGISTRY_DEP_PREFIX must not be empty or whitespace when explicitly provided.",
      )
    }
    registryDepPrefix = rawDepPrefix.replace(/\/+$/, "")
  } else {
    registryDepPrefix =
      registryCliAddressing === "url"
        ? `${registryOrigin}/r`
        : DEFAULT_NAMESPACE_PREFIX
  }

  if (
    registryDepPrefix.startsWith("./") ||
    registryDepPrefix.startsWith("../") ||
    registryDepPrefix === "." ||
    registryDepPrefix === ".." ||
    (!registryDepPrefix.startsWith("http://") &&
      !registryDepPrefix.startsWith("https://") &&
      !registryDepPrefix.startsWith("@"))
  ) {
    throw new Error(
      `REGISTRY_DEP_PREFIX must be an absolute http(s) URL or @namespace (got "${registryDepPrefix}").`,
    )
  }

  if (registryCliAddressing === "url" && registryDepPrefix.startsWith("@")) {
    throw new Error(
      `REGISTRY_DEP_PREFIX "${registryDepPrefix}" cannot use @namespace addressing while REGISTRY_CLI_ADDRESSING="url". Set REGISTRY_CLI_ADDRESSING="namespace" once listed in the official shadcn directory.`,
    )
  }

  if (
    registryCliAddressing === "namespace" &&
    !registryDepPrefix.startsWith("@")
  ) {
    throw new Error(
      `REGISTRY_DEP_PREFIX "${registryDepPrefix}" must start with "@" when REGISTRY_CLI_ADDRESSING="namespace".`,
    )
  }

  if (registryDepPrefix.startsWith("@")) {
    if (!NAMESPACE_PREFIX_PATTERN.test(registryDepPrefix)) {
      throw new Error(
        `REGISTRY_DEP_PREFIX "${registryDepPrefix}" must be a valid @namespace (matching /^@[a-z0-9][a-z0-9-]*$/i).`,
      )
    }
  } else {
    validateHttpDepPrefix(registryDepPrefix)
  }

  return {
    siteEnv,
    siteUrl,
    registryOrigin,
    registryCliAddressing,
    registryDepPrefix,
  }
}

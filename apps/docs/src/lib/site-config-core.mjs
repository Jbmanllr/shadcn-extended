import {
  DEFAULT_NAMESPACE_PREFIX,
  validateRegistryPrefix,
} from "../../../../scripts/lib/registry-addressing.mjs"

const VALID_SITE_ENVS = new Set(["production", "preview", "development"])
const VALID_CLI_ADDRESSINGS = new Set(["url", "namespace"])

const DEFAULT_SITE_URL = "http://localhost:5173"

const PR_PREVIEW_HOST_PATTERN = /^pr-\d+-.*\.workers\.dev$/i
const LOOPBACK_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "0.0.0.0",
])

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

  validateRegistryPrefix(registryDepPrefix, registryCliAddressing)

  return {
    siteEnv,
    siteUrl,
    registryOrigin,
    registryCliAddressing,
    registryDepPrefix,
  }
}

export function sameRegistryDependencyName(dependency, config) {
  const { registryDepPrefix, registryOrigin } = config
  if (
    registryDepPrefix.startsWith("@") &&
    dependency.startsWith(`${registryDepPrefix}/`)
  ) {
    const name = dependency.slice(registryDepPrefix.length + 1)
    if (!name || name.includes("/"))
      throw new Error(
        `Invalid registry dependency "${dependency}": expected ${registryDepPrefix}/<name>`,
      )
    return name
  }

  // Either URL prefix can contain the other. Only a direct child names a flat item.
  const separator = dependency.lastIndexOf("/")
  if (separator < 0) return null
  const prefix = dependency.slice(0, separator)
  if (prefix !== registryDepPrefix && prefix !== `${registryOrigin}/r`)
    return null
  const item = dependency.slice(separator + 1)
  return item.endsWith(".json") ? item.slice(0, -".json".length) : null
}

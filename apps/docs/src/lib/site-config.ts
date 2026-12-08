export type SiteEnvironment = "production" | "preview" | "development"

export type RegistryCliAddressing = "url" | "namespace"

export interface SiteConfig {
  readonly siteEnv: SiteEnvironment
  readonly siteUrl: string
  readonly registryOrigin: string
  readonly registryCliAddressing: RegistryCliAddressing
  readonly registryDepPrefix: string
}

export type SiteConfigEnvInput = Readonly<Record<string, string | undefined>>

const VALID_SITE_ENVS = new Set<SiteEnvironment>([
  "production",
  "preview",
  "development",
])

const VALID_CLI_ADDRESSINGS = new Set<RegistryCliAddressing>([
  "url",
  "namespace",
])

const DEFAULT_SITE_URL = "http://localhost:5173"
const DEFAULT_NAMESPACE_PREFIX = "@shadcn-extended"

function normalizeOrigin(raw: string, label: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "")
  if (trimmed.length === 0) {
    throw new Error(`${label} must not be empty.`)
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`${label} must be a valid http(s) URL (got "${raw}").`)
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${label} must use http: or https: (got "${raw}").`)
  }
  return trimmed
}

function readRuntimeEnv(): SiteConfigEnvInput {
  const importMetaEnv =
    typeof import.meta !== "undefined" &&
    typeof import.meta.env === "object" &&
    import.meta.env !== null
      ? (import.meta.env as unknown as Record<string, string | undefined>)
      : {}

  const processEnv =
    typeof process !== "undefined" &&
    typeof process.env === "object" &&
    process.env !== null
      ? process.env
      : {}

  return {
    SITE_ENV: processEnv.SITE_ENV ?? importMetaEnv.SITE_ENV,
    SITE_URL: processEnv.SITE_URL ?? importMetaEnv.SITE_URL,
    REGISTRY_ORIGIN:
      processEnv.REGISTRY_ORIGIN ?? importMetaEnv.REGISTRY_ORIGIN,
    REGISTRY_CLI_ADDRESSING:
      processEnv.REGISTRY_CLI_ADDRESSING ??
      importMetaEnv.REGISTRY_CLI_ADDRESSING,
    REGISTRY_DEP_PREFIX:
      processEnv.REGISTRY_DEP_PREFIX ?? importMetaEnv.REGISTRY_DEP_PREFIX,
  }
}

export function resolveSiteConfig(
  env: SiteConfigEnvInput = readRuntimeEnv(),
): SiteConfig {
  const rawSiteEnv = env.SITE_ENV?.trim()
  const siteEnv: SiteEnvironment =
    rawSiteEnv && rawSiteEnv.length > 0
      ? (rawSiteEnv as SiteEnvironment)
      : "development"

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
  const registryCliAddressing: RegistryCliAddressing =
    rawAddressing && rawAddressing.length > 0
      ? (rawAddressing as RegistryCliAddressing)
      : "url"

  if (!VALID_CLI_ADDRESSINGS.has(registryCliAddressing)) {
    throw new Error(
      `Invalid REGISTRY_CLI_ADDRESSING "${rawAddressing}": expected "url" or "namespace".`,
    )
  }

  const hasExplicitDepPrefix = Object.hasOwn(env, "REGISTRY_DEP_PREFIX")
  const rawDepPrefix = env.REGISTRY_DEP_PREFIX?.trim()
  let registryDepPrefix: string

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

  return {
    siteEnv,
    siteUrl,
    registryOrigin,
    registryCliAddressing,
    registryDepPrefix,
  }
}

export const SITE_CONFIG: SiteConfig = resolveSiteConfig()
export const SITE_ENV = SITE_CONFIG.siteEnv
export const SITE_URL = SITE_CONFIG.siteUrl
export const REGISTRY_ORIGIN = SITE_CONFIG.registryOrigin
export const REGISTRY_CLI_ADDRESSING = SITE_CONFIG.registryCliAddressing
export const REGISTRY_DEP_PREFIX = SITE_CONFIG.registryDepPrefix

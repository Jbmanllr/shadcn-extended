import {
  type RegistryCliAddressing,
  resolveSiteConfigFromEnv,
  type SiteConfig,
  type SiteConfigEnvInput,
} from "./site-config-core.mjs"

export type { RegistryCliAddressing, SiteConfig, SiteConfigEnvInput }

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
  return resolveSiteConfigFromEnv(env)
}

export const SITE_CONFIG: SiteConfig = resolveSiteConfig()

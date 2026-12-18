import {
  type RegistryCliAddressing,
  resolveSiteConfigFromEnv,
  type SiteConfig,
  type SiteConfigEnvInput,
} from "./site-config-core.mjs"

export type { RegistryCliAddressing, SiteConfig, SiteConfigEnvInput }

export const REPOSITORY_URL = "https://github.com/Jbmanllr/shadcn-extended"

function readRuntimeEnv(): SiteConfigEnvInput {
  const processEnv =
    typeof process !== "undefined" &&
    typeof process.env === "object" &&
    process.env !== null
      ? process.env
      : {}

  const hasImportMetaEnv =
    typeof import.meta !== "undefined" &&
    typeof import.meta.env === "object" &&
    import.meta.env !== null

  return {
    SITE_ENV:
      processEnv.SITE_ENV ??
      (hasImportMetaEnv
        ? (import.meta.env.SITE_ENV as string | undefined)
        : undefined),
    SITE_URL:
      processEnv.SITE_URL ??
      (hasImportMetaEnv
        ? (import.meta.env.SITE_URL as string | undefined)
        : undefined),
    REGISTRY_ORIGIN:
      processEnv.REGISTRY_ORIGIN ??
      (hasImportMetaEnv
        ? (import.meta.env.REGISTRY_ORIGIN as string | undefined)
        : undefined),
    REGISTRY_CLI_ADDRESSING:
      processEnv.REGISTRY_CLI_ADDRESSING ??
      (hasImportMetaEnv
        ? (import.meta.env.REGISTRY_CLI_ADDRESSING as string | undefined)
        : undefined),
    REGISTRY_DEP_PREFIX:
      processEnv.REGISTRY_DEP_PREFIX ??
      (hasImportMetaEnv
        ? (import.meta.env.REGISTRY_DEP_PREFIX as string | undefined)
        : undefined),
  }
}

export function resolveSiteConfig(
  env: SiteConfigEnvInput = readRuntimeEnv(),
): SiteConfig {
  return resolveSiteConfigFromEnv(env)
}

export const SITE_CONFIG: SiteConfig = resolveSiteConfig()

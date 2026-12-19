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

export declare const EXCLUDED_PUBLIC_HTML_TOP_DIRS: ReadonlySet<string>

export function normalizeOrigin(raw: string, label?: string): string

export function isIndexableSite(
  config: Pick<SiteConfig, "siteEnv" | "siteUrl">,
): boolean

export function resolveSiteConfigFromEnv(env?: SiteConfigEnvInput): SiteConfig

export function sameRegistryDependencyName(
  dependency: string,
  config: Pick<SiteConfig, "registryOrigin" | "registryDepPrefix">,
): string | null

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly SITE_ENV?: string
  readonly SITE_URL?: string
  readonly REGISTRY_ORIGIN?: string
  readonly REGISTRY_CLI_ADDRESSING?: string
  readonly REGISTRY_DEP_PREFIX?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

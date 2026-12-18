export declare const DEFAULT_NAMESPACE_PREFIX: string
export declare const INTERNAL_GITHUB_PREFIX: string
export declare const LEGACY_GITHUB_PREFIX: string

export declare function toPosixPath(filePath: string): string

export interface RegistrySiteAddressing {
  readonly registryOrigin: string
  readonly registryDepPrefix: string
}

export type ClassifiedRegistryDependency =
  | {
      readonly kind: "invalid"
      readonly raw: unknown
      readonly name: ""
    }
  | {
      readonly kind: "github"
      readonly raw: string
      readonly rawName: string
      readonly name: string
    }
  | {
      readonly kind: "url"
      readonly raw: string
      readonly name: string
      readonly url: URL
      readonly validUrl: true
    }
  | {
      readonly kind: "url"
      readonly raw: string
      readonly name: string
      readonly url: null
      readonly validUrl: false
    }
  | {
      readonly kind: "namespace"
      readonly raw: string
      readonly scope: string
      readonly rest: string
      readonly name: string
    }
  | {
      readonly kind: "path"
      readonly raw: string
      readonly name: string
    }
  | {
      readonly kind: "bare"
      readonly raw: string
      readonly name: string
    }

export declare function validateRegistryPrefix(
  prefix: string,
  addressing?: "build" | "url" | "namespace",
): "namespace" | "path" | "url"

export declare function classifyRegistryDependency(
  dep: unknown,
): ClassifiedRegistryDependency

export declare function normalizeRegistryDependencyName(dep: unknown): string

export declare function sameRegistryDependencyName(
  dependency: string,
  config: RegistrySiteAddressing,
): string | null

export declare function resolvePublishedRegistryDependencyName(
  rawDependency: unknown,
  config: RegistrySiteAddressing,
): string | null

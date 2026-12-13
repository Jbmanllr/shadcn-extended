export declare const DEFAULT_NAMESPACE_PREFIX: string
export declare function validateRegistryPrefix(
  prefix: string,
  addressing?: "build" | "url" | "namespace",
): "namespace" | "path" | "url"

import type { LoaderConfig, LoaderOutput } from "fumadocs-core/source"
export interface LlmsDocPageLike {
  readonly url: string
  readonly slugs: readonly string[]
  readonly data: {
    readonly title?: string | undefined
    readonly description?: string | undefined
    readonly getText: (type: "raw" | "processed") => Promise<string>
  }
}

export type LlmsSourceLike = LoaderOutput<LoaderConfig> & {
  getPages(language?: string): readonly LlmsDocPageLike[]
}

// Fumadocs evaluates the macro in Vite's runner. Node's emitter shares its global, not the module instance.
const sourceKey = Symbol.for("shadcn-extended:docs-source")
const shared: typeof globalThis & { [sourceKey]?: LlmsSourceLike } = globalThis
export function registerDocsSource(source: LlmsSourceLike) {
  shared[sourceKey] = source
}
export function readDocsSource() {
  return shared[sourceKey]
}

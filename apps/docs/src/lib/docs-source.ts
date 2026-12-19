import type { LoaderOutput, Meta, Page } from "fumadocs-core/source"

export interface LlmsDocPageLike {
  readonly url: string
  readonly slugs: readonly string[]
  readonly data: {
    readonly title?: string | undefined
    readonly description?: string | undefined
    readonly getText: (type: "raw" | "processed") => Promise<string>
  }
}

export type LlmsSourceLike = LoaderOutput<{
  page: Page & LlmsDocPageLike
  meta: Meta
  i18n: undefined
}>

// Fumadocs evaluates the macro in Vite's runner. Node's emitter shares its global, not the module instance.
const sourceKey = Symbol.for("shadcn-extended:docs-source")
const shared: typeof globalThis & { [sourceKey]?: LlmsSourceLike } = globalThis
export function registerDocsSource(source: LlmsSourceLike) {
  shared[sourceKey] = source
}
export function readDocsSource() {
  return shared[sourceKey]
}

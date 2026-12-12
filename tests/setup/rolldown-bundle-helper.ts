import path from "node:path"
import { gzipSync } from "node:zlib"
import react from "@vitejs/plugin-react"
import { build, type Plugin } from "vite"

import { ROOT_DIR, toPosixPath } from "../../scripts/lib/registry-scan.mjs"
import {
  registryAliasPlugin,
  ROLLDOWN_CODE_SPLITTING_GROUPS,
} from "../../scripts/lib/vite-aliases.mjs"

const VIRTUAL_ENTRY_ID = "\0rolldown-treeshaking-entry.tsx"
const MAX_CONCURRENT_ROLLDOWN_BUILDS = 2

let activeRolldownBuilds = 0
const pendingRolldownWaiters: Array<() => void> = []

async function withRolldownConcurrencySlot<T>(
  task: () => Promise<T>,
): Promise<T> {
  if (activeRolldownBuilds >= MAX_CONCURRENT_ROLLDOWN_BUILDS) {
    await new Promise<void>((resolve) => {
      pendingRolldownWaiters.push(resolve)
    })
  }
  activeRolldownBuilds += 1
  try {
    return await task()
  } finally {
    activeRolldownBuilds -= 1
    const next = pendingRolldownWaiters.shift()
    if (next !== undefined) {
      next()
    }
  }
}
const EXTERNAL_PACKAGES = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "react-dom/client",
]

export interface BundledFixture {
  readonly code: string
  readonly rawBytes: number
  readonly gzipBytes: number
  readonly chunkCount: number
  readonly exports: readonly string[]
  readonly renderedModules: ReadonlyMap<string, number>
}

interface RollupLikeChunk {
  readonly type: "chunk"
  readonly fileName: string
  readonly isEntry: boolean
  readonly imports: readonly string[]
  readonly dynamicImports: readonly string[]
  readonly code: string
  readonly exports: readonly string[]
  readonly modules: Record<string, { readonly renderedLength: number }>
}

function normalizeModulePath(rawId: string): string {
  const cleanId = rawId.replace(/^\0/, "").split("?")[0] ?? rawId
  const rel = path.relative(ROOT_DIR, cleanId)
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
    return toPosixPath(rel)
  }
  return toPosixPath(cleanId)
}

function virtualEntryPlugin(entrySource: string): Plugin {
  return {
    name: "rolldown-treeshaking-virtual-entry",
    resolveId(id) {
      if (id === VIRTUAL_ENTRY_ID) {
        return id
      }
      return null
    },
    load(id) {
      if (id === VIRTUAL_ENTRY_ID) {
        return entrySource
      }
      return null
    },
  }
}

export async function bundleFixture(
  entrySource: string,
  options?: { readonly multiChunk?: boolean; readonly includeReact?: boolean },
): Promise<BundledFixture> {
  const result = await withRolldownConcurrencySlot(() =>
    build({
      configFile: false,
      logLevel: "silent",
      ...(options?.includeReact
        ? { oxc: { jsx: { development: false } } }
        : {}),
      define: {
        "process.env.NODE_ENV": JSON.stringify("production"),
      },
      plugins: [
        registryAliasPlugin(),
        react(),
        virtualEntryPlugin(entrySource),
      ],
      build: {
        write: false,
        minify: true,
        target: "es2022",
        rolldownOptions: {
          input: VIRTUAL_ENTRY_ID,
          preserveEntrySignatures: "strict",
          external: options?.includeReact ? [] : EXTERNAL_PACKAGES,
          ...(options?.multiChunk
            ? {
                output: {
                  codeSplitting: {
                    groups: [...ROLLDOWN_CODE_SPLITTING_GROUPS],
                  },
                },
              }
            : {}),
        },
      },
    }),
  )

  const outputs = Array.isArray(result) ? result : [result]
  const firstOutput = outputs[0]
  if (firstOutput === undefined || !("output" in firstOutput)) {
    throw new Error("Expected Vite/Rolldown build output bundle")
  }
  const chunks = firstOutput.output.filter(
    (entry): entry is typeof entry & RollupLikeChunk => entry.type === "chunk",
  )
  const entryChunk = chunks.find((entry) => entry.isEntry)
  if (entryChunk === undefined) {
    throw new Error("Expected entry chunk in Vite/Rolldown build output")
  }

  const chunksByFileName = new Map(
    chunks.map((chunk) => [chunk.fileName, chunk] as const),
  )
  const reachableChunks: RollupLikeChunk[] = []
  const visitedFiles = new Set<string>()
  const queue: RollupLikeChunk[] = [entryChunk]
  visitedFiles.add(entryChunk.fileName)

  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined) {
      continue
    }
    reachableChunks.push(current)
    for (const refFile of [...current.imports, ...current.dynamicImports]) {
      if (visitedFiles.has(refFile)) {
        continue
      }
      const nextChunk = chunksByFileName.get(refFile)
      if (nextChunk !== undefined) {
        visitedFiles.add(refFile)
        queue.push(nextChunk)
      }
    }
  }

  if (reachableChunks.length !== chunks.length) {
    const unaccounted = chunks
      .filter((c) => !visitedFiles.has(c.fileName))
      .map((c) => c.fileName)
    throw new Error(
      `Unaccounted Vite/Rolldown output chunk(s) unreachable from entry "${entryChunk.fileName}": ${unaccounted.join(", ")}`,
    )
  }

  const renderedModules = new Map<string, number>()
  let rawBytes = 0
  let gzipBytes = 0
  const codeParts: string[] = []
  for (const chunk of reachableChunks) {
    codeParts.push(chunk.code)
    rawBytes += Buffer.byteLength(chunk.code, "utf8")
    gzipBytes += gzipSync(chunk.code).byteLength
    for (const [moduleId, info] of Object.entries(chunk.modules)) {
      const normalized = normalizeModulePath(moduleId)
      renderedModules.set(
        normalized,
        (renderedModules.get(normalized) ?? 0) + info.renderedLength,
      )
    }
  }

  return {
    code: codeParts.join("\n"),
    rawBytes,
    gzipBytes,
    chunkCount: reachableChunks.length,
    exports: entryChunk.exports,
    renderedModules,
  }
}

export function getRenderedLength(
  bundle: BundledFixture,
  relativePosixPath: string,
): number {
  return bundle.renderedModules.get(relativePosixPath) ?? 0
}

export function findActiveModulesMatching(
  bundle: BundledFixture,
  pattern: RegExp,
): string[] {
  const hits: string[] = []
  for (const [modulePath, length] of bundle.renderedModules) {
    if (length > 0 && pattern.test(modulePath)) {
      hits.push(`${modulePath} (${length} B)`)
    }
  }
  return hits.sort()
}

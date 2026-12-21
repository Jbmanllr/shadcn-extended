import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import { parseCodeFolds } from "../../../../apps/docs/src/shared/code-folds"
import {
  toPosixPath,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"

export const KNOWN_NON_TS_LANGUAGES: ReadonlySet<string> = new Set([
  "bash",
  "sh",
  "shell",
  "zsh",
  "powershell",
  "cmd",
  "text",
  "txt",
  "plaintext",
  "json",
  "jsonc",
  "css",
  "scss",
  "html",
  "xml",
  "svg",
  "yaml",
  "yml",
  "toml",
  "md",
  "markdown",
  "mdx",
  "diff",
  "sql",
  "mermaid",
  "http",
  "env",
  "ini",
])

export type CodeBlockClassification =
  | { readonly kind: "typecheck"; readonly lang: "ts" | "tsx" }
  | { readonly kind: "non-ts"; readonly lang: string }
  | {
      readonly kind: "skipped"
      readonly lang: string
      readonly reason: "not-code" | "pseudo"
    }
  | {
      readonly kind: "invalid"
      readonly lang: string
      readonly errorKind: "unlabeled" | "unrecognized-lang"
      readonly message: string
    }

export interface ExtractedCodeBlock {
  readonly filePath: string
  readonly index: number
  readonly fenceStartLine: number
  readonly codeStartLine: number
  readonly info: string
  readonly code: string
  readonly classification: CodeBlockClassification
}

export interface MdxExampleSource {
  readonly filePath: string
  readonly content: string
}

export interface MdxExampleDiagnostic {
  readonly filePath: string
  readonly line: number
  readonly column?: number | undefined
  readonly kind:
    "unlabeled" | "unrecognized-lang" | "malformed-fold" | "typecheck"
  readonly code?: number | undefined
  readonly message: string
}

export interface MdxExamplesCheckResult {
  readonly filesChecked: number
  readonly totalBlocks: number
  readonly compiledTsBlocks: number
  readonly nonTsBlocks: number
  readonly skippedBlocks: number
  readonly foldedBlocks: number
  readonly diagnostics: readonly MdxExampleDiagnostic[]
  readonly formattedErrors: readonly string[]
}

const PUBLISHED_MDX_SUBDIRS = [
  "guides",
  "components",
  "quick-start",
  "learn",
  "reference",
] as const

const OPTIONAL_PEER_AMBIENT_DECLARATIONS = `
declare module "@tanstack/react-query" {
  export function keepPreviousData<T>(previousData: T | undefined): T | undefined

  export interface InfiniteData<TData, TPageParam = unknown> {
    readonly pages: readonly TData[]
    readonly pageParams: readonly TPageParam[]
  }

  export interface UseInfiniteQueryOptions<
    TQueryFnData,
    TError = Error,
    TData = InfiniteData<TQueryFnData>,
    TQueryKey extends readonly unknown[] = readonly unknown[],
    TPageParam = unknown,
  > {
    readonly queryKey: TQueryKey
    readonly initialPageParam: TPageParam
    readonly enabled?: boolean | undefined
    readonly placeholderData?:
      | TData
      | ((previousData: TData | undefined) => TData | undefined)
      | undefined
    readonly queryFn: (context: {
      readonly queryKey: TQueryKey
      readonly pageParam: TPageParam
      readonly signal: AbortSignal
    }) => Promise<TQueryFnData>
    readonly getNextPageParam: (
      lastPage: TQueryFnData,
      allPages: readonly TQueryFnData[],
      lastPageParam: TPageParam,
      allPageParams: readonly TPageParam[],
    ) => TPageParam | null | undefined
  }

  export interface UseInfiniteQueryResult<TData = unknown, TError = Error> {
    readonly data: TData | undefined
    readonly error: TError | null
    readonly isError: boolean
    readonly isFetching: boolean
    readonly isFetchingNextPage: boolean
    readonly isFetchNextPageError: boolean
    readonly hasNextPage: boolean
    readonly fetchNextPage: () => Promise<unknown>
    readonly refetch: () => Promise<unknown>
  }

  export function useInfiniteQuery<
    TQueryFnData,
    TError = Error,
    TData = InfiniteData<TQueryFnData>,
    TQueryKey extends readonly unknown[] = readonly unknown[],
    TPageParam = unknown,
  >(
    options: UseInfiniteQueryOptions<
      TQueryFnData,
      TError,
      TData,
      TQueryKey,
      TPageParam
    >,
  ): UseInfiniteQueryResult<TData, TError>
}
`

export function discoverPublishedMdxFiles(rootDir: string): string[] {
  const discovered: string[] = []
  const indexMdx = path.join(rootDir, "docs", "index.mdx")
  if (fs.existsSync(indexMdx)) {
    discovered.push("docs/index.mdx")
  }

  for (const subdir of PUBLISHED_MDX_SUBDIRS) {
    const dirPath = path.join(rootDir, "docs", subdir)
    if (!fs.existsSync(dirPath)) {
      continue
    }
    for (const filePath of walkFiles(dirPath)) {
      if (filePath.endsWith(".mdx")) {
        discovered.push(
          path.relative(rootDir, filePath).split(path.sep).join("/"),
        )
      }
    }
  }

  return discovered.sort((a, b) => a.localeCompare(b, "en"))
}

function classifyCodeFenceInfo(info: string): CodeBlockClassification {
  const trimmed = info.trim()
  if (trimmed.length === 0) {
    return {
      kind: "invalid",
      lang: "",
      errorKind: "unlabeled",
      message:
        'Unlabeled fenced code block: specify a language (e.g. "tsx", "ts", "bash", "text") or mark non-code explicitly',
    }
  }

  const tokens = trimmed.split(/\s+/)
  const lang = (tokens[0] ?? "").toLowerCase()
  const metaTokens = new Set(
    tokens.slice(1).map((token) => token.toLowerCase()),
  )

  if (lang === "ts" || lang === "tsx") {
    if (metaTokens.has("not-code")) {
      return { kind: "skipped", lang, reason: "not-code" }
    }
    if (metaTokens.has("pseudo")) {
      return { kind: "skipped", lang, reason: "pseudo" }
    }
    return { kind: "typecheck", lang }
  }

  if (KNOWN_NON_TS_LANGUAGES.has(lang)) {
    return { kind: "non-ts", lang }
  }

  if (metaTokens.has("not-code")) {
    return { kind: "skipped", lang, reason: "not-code" }
  }
  if (metaTokens.has("pseudo")) {
    return { kind: "skipped", lang, reason: "pseudo" }
  }

  return {
    kind: "invalid",
    lang,
    errorKind: "unrecognized-lang",
    message: `Unrecognized fenced code language "${lang}": use "ts"/"tsx", a recognized non-TS language, or mark explicitly with "not-code"`,
  }
}

export function extractFencedCodeBlocks(
  filePath: string,
  content: string,
): readonly ExtractedCodeBlock[] {
  const lines = content.replaceAll("\r\n", "\n").split("\n")
  const blocks: ExtractedCodeBlock[] = []

  let inFence = false
  let fenceChar = ""
  let fenceLen = 0
  let fenceStartLine = 0
  let info = ""
  let buffer: string[] = []

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? ""
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(rawLine)
    if (fenceMatch) {
      const marker = fenceMatch[1] ?? ""
      const trailing = fenceMatch[2] ?? ""
      if (!inFence) {
        if (marker[0] !== "`" || !trailing.includes("`")) {
          inFence = true
          fenceChar = marker[0] ?? "`"
          fenceLen = marker.length
          fenceStartLine = i + 1
          info = trailing.trim()
          buffer = []
          continue
        }
      } else if (
        marker[0] === fenceChar &&
        marker.length >= fenceLen &&
        trailing.trim().length === 0
      ) {
        inFence = false
        blocks.push({
          filePath,
          index: blocks.length,
          fenceStartLine,
          codeStartLine: fenceStartLine + 1,
          info,
          code: buffer.join("\n"),
          classification: classifyCodeFenceInfo(info),
        })
        fenceChar = ""
        fenceLen = 0
        info = ""
        buffer = []
        continue
      }
    }

    if (inFence) {
      buffer.push(rawLine)
    }
  }

  return blocks
}

function formatDiagnostic(diag: MdxExampleDiagnostic): string {
  const location =
    diag.column !== undefined
      ? `${diag.filePath}:${diag.line}:${diag.column}`
      : `${diag.filePath}:${diag.line}`
  const prefix =
    diag.kind === "typecheck" && diag.code !== undefined
      ? `TS${diag.code}: `
      : `[${diag.kind}] `
  return `${location}: ${prefix}${diag.message}`
}

export function loadRootCompilerOptions(rootDir: string): ts.CompilerOptions {
  const configPath = path.join(rootDir, "tsconfig.json")
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile)
  if (configFile.error) {
    throw new Error(
      `Failed to read ${configPath}: ${ts.flattenDiagnosticMessageText(configFile.error.messageText, " ")}`,
    )
  }
  const parsed = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    rootDir,
  )
  return {
    ...parsed.options,
    noEmit: true,
    skipLibCheck: true,
    moduleDetection: ts.ModuleDetectionKind.Force,
  }
}

export function checkMdxExamples(options: {
  readonly rootDir: string
  readonly sources: readonly MdxExampleSource[]
}): MdxExamplesCheckResult {
  const { rootDir, sources } = options
  const diagnostics: MdxExampleDiagnostic[] = []

  let totalBlocks = 0
  let nonTsBlocks = 0
  let skippedBlocks = 0
  let foldedBlocks = 0

  const toVirtualKey = (fileName: string): string =>
    toPosixPath(path.normalize(fileName))
  const normalizedRootDir = toVirtualKey(rootDir)

  const virtualFiles = new Map<string, string>()
  const blockByVirtualFile = new Map<string, ExtractedCodeBlock>()

  for (const source of sources) {
    const blocks = extractFencedCodeBlocks(source.filePath, source.content)
    totalBlocks += blocks.length

    for (const block of blocks) {
      switch (block.classification.kind) {
        case "non-ts":
          nonTsBlocks += 1
          break
        case "skipped":
          skippedBlocks += 1
          break
        case "invalid":
          diagnostics.push({
            filePath: block.filePath,
            line: block.fenceStartLine,
            kind: block.classification.errorKind,
            message: block.classification.message,
          })
          break
        case "typecheck": {
          const parsedFolds = parseCodeFolds(block.code)
          if (parsedFolds.folds.length > 0) {
            foldedBlocks += 1
          }
          for (const foldError of parsedFolds.errors) {
            diagnostics.push({
              filePath: block.filePath,
              line: block.codeStartLine + foldError.line - 1,
              kind: "malformed-fold",
              message: foldError.message,
            })
          }

          const dirRel = path.posix.dirname(block.filePath)
          const baseName = path.posix
            .basename(block.filePath, ".mdx")
            .replace(/[^a-zA-Z0-9_-]/g, "_")
          const virtualFileName = toVirtualKey(
            path.join(
              rootDir,
              "__mdx_examples__",
              dirRel,
              `${baseName}__block_${block.index}_L${block.fenceStartLine}.${block.classification.lang}`,
            ),
          )
          // Compile the full block verbatim (fold markers are valid `//` comments),
          // so every folded line is typechecked and diagnostic lines map 1-to-1 to MDX.
          virtualFiles.set(virtualFileName, block.code)
          blockByVirtualFile.set(virtualFileName, block)
          break
        }
        default: {
          const _exhaustive: never = block.classification
          void _exhaustive
        }
      }
    }
  }

  const compiledTsBlocks = blockByVirtualFile.size

  if (compiledTsBlocks > 0) {
    const compilerOptions = loadRootCompilerOptions(rootDir)
    const supportFiles = new Map<string, string>()

    const ambientPeerPath = toVirtualKey(
      path.join(rootDir, "__mdx_examples__", "optional-peers.d.ts"),
    )
    supportFiles.set(ambientPeerPath, OPTIONAL_PEER_AMBIENT_DECLARATIONS)

    // Bind `docs/reference/hooks.mdx`'s `./experimental-session-portal` import directly
    // to the real workspace implementation so signature or export changes break CI.
    const realSessionPortalPath = path.join(
      rootDir,
      "apps",
      "docs",
      "src",
      "playgrounds",
      "adaptive-builder",
      "experimental-session-portal.ts",
    )
    if (fs.existsSync(realSessionPortalPath)) {
      for (const section of ["reference", "learn", "guides"] as const) {
        const virtualPortalPath = toVirtualKey(
          path.join(
            rootDir,
            "__mdx_examples__",
            "docs",
            section,
            "experimental-session-portal.ts",
          ),
        )
        supportFiles.set(
          virtualPortalPath,
          'export * from "../../../apps/docs/src/playgrounds/adaptive-builder/experimental-session-portal"\n',
        )
      }
    }

    const allVirtual = new Map<string, string>([
      ...supportFiles,
      ...virtualFiles,
    ])
    const virtualDirs = new Set<string>()
    for (const fileName of allVirtual.keys()) {
      let dir = path.posix.dirname(fileName)
      while (!virtualDirs.has(dir)) {
        virtualDirs.add(dir)
        if (dir === normalizedRootDir) {
          break
        }
        const parent = path.posix.dirname(dir)
        if (parent === dir) {
          break
        }
        dir = parent
      }
    }

    const baseHost = ts.createCompilerHost(compilerOptions)
    const host: ts.CompilerHost = {
      ...baseHost,
      directoryExists: (dirName) =>
        virtualDirs.has(toVirtualKey(dirName)) ||
        (baseHost.directoryExists?.(dirName) ?? false),
      fileExists: (fileName) =>
        allVirtual.has(toVirtualKey(fileName)) || baseHost.fileExists(fileName),
      readFile: (fileName) =>
        allVirtual.get(toVirtualKey(fileName)) ?? baseHost.readFile(fileName),
      getSourceFile: (fileName, languageVersion, onError, shouldCreate) => {
        const virtual = allVirtual.get(toVirtualKey(fileName))
        if (virtual !== undefined) {
          return ts.createSourceFile(fileName, virtual, languageVersion, true)
        }
        return baseHost.getSourceFile(
          fileName,
          languageVersion,
          onError,
          shouldCreate,
        )
      },
    }

    const rootNames = [ambientPeerPath, ...virtualFiles.keys()]
    const program = ts.createProgram(rootNames, compilerOptions, host)

    for (const [virtualFileName, block] of blockByVirtualFile.entries()) {
      const sf = program.getSourceFile(virtualFileName)
      if (!sf) {
        continue
      }
      for (const diag of ts.getPreEmitDiagnostics(program, sf)) {
        const pos =
          diag.file && diag.start !== undefined
            ? diag.file.getLineAndCharacterOfPosition(diag.start)
            : null
        diagnostics.push({
          filePath: block.filePath,
          line: pos ? block.codeStartLine + pos.line : block.fenceStartLine,
          column: pos ? pos.character + 1 : undefined,
          kind: "typecheck",
          code: diag.code,
          message: ts.flattenDiagnosticMessageText(diag.messageText, " "),
        })
      }
    }
  }

  return {
    filesChecked: sources.length,
    totalBlocks,
    compiledTsBlocks,
    nonTsBlocks,
    skippedBlocks,
    foldedBlocks,
    diagnostics,
    formattedErrors: diagnostics.map(formatDiagnostic),
  }
}

export function checkPublishedMdxExamples(
  rootDir: string,
): MdxExamplesCheckResult {
  const relPaths = discoverPublishedMdxFiles(rootDir)
  const sources: MdxExampleSource[] = relPaths.map((filePath) => ({
    filePath,
    content: fs.readFileSync(path.join(rootDir, filePath), "utf8"),
  }))
  return checkMdxExamples({ rootDir, sources })
}

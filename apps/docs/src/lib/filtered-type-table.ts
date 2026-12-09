import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  createShikiHighlighter,
  type ShikiHighlighter,
} from "fumadocs-core/highlight/shiki"
import { defaultShikiFactory } from "fumadocs-core/highlight/shiki/full"
import {
  type Cache,
  createFileSystemGeneratorCache,
  createGenerator,
  type DocEntry,
  type GeneratedDoc,
  type GenerateOptions,
  type Generator,
  remarkAutoTypeTable,
  type RemarkAutoTypeTableOptions,
} from "fumadocs-typescript"

type BaseTypeTableProps = Parameters<Generator["generateTypeTable"]>[0]
type GenerateTypeTableOptions = NonNullable<
  Parameters<Generator["generateTypeTable"]>[1]
>
type RemarkTransformer = ReturnType<typeof remarkAutoTypeTable>

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_APP_DIR = path.resolve(LIB_DIR, "../..")
export const REPO_ROOT_DIR = path.resolve(DOCS_APP_DIR, "../..")
export const DEFAULT_TSCONFIG_PATH = path.join(REPO_ROOT_DIR, "tsconfig.json")
export const DEFAULT_TYPE_TABLE_CACHE_DIR = path.join(
  DOCS_APP_DIR,
  ".cache",
  "fumadocs-typescript",
)

export const FILTER_CACHE_VERSION = "dom-filter-v1"

const FINGERPRINT_TS_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts"] as const

function walkTypeSourceFiles(
  rootDir: string,
  currentDir: string,
  out: string[],
): void {
  if (!fs.existsSync(currentDir)) {
    return
  }
  const entries = fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === "dist") {
      continue
    }
    const absPath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      walkTypeSourceFiles(rootDir, absPath, out)
      continue
    }
    if (
      entry.isFile() &&
      FINGERPRINT_TS_EXTENSIONS.some((ext) => entry.name.endsWith(ext))
    ) {
      out.push(path.relative(rootDir, absPath).split(path.sep).join("/"))
    }
  }
}

export function computeWorkspaceTypeSourceFingerprint(
  rootDir: string = REPO_ROOT_DIR,
): string {
  const hash = crypto.createHash("sha256")
  const relFiles: string[] = []

  const rootTsConfig = path.join(rootDir, "tsconfig.json")
  if (fs.existsSync(rootTsConfig)) {
    relFiles.push("tsconfig.json")
  }

  for (const relDir of ["registry", "packages/time/src"] as const) {
    walkTypeSourceFiles(rootDir, path.join(rootDir, relDir), relFiles)
  }

  relFiles.sort((a, b) => a.localeCompare(b, "en"))
  for (const relPath of relFiles) {
    const absPath = path.join(rootDir, relPath)
    hash.update(relPath)
    hash.update("\0")
    hash.update(fs.readFileSync(absPath))
    hash.update("\0")
  }

  return hash.digest("hex").slice(0, 16)
}

export const CORE_HTML_PROP_ALLOWLIST: ReadonlySet<string> = new Set([
  "className",
  "style",
  "children",
  "id",
  "disabled",
  "required",
  "name",
  "readOnly",
  "placeholder",
  "autoFocus",
])

const REACT_TYPES_ORIGIN_RE = /(?:^|\/)@types\/react(?:-dom)?(?:\/|$)/i
const LIB_DOM_ORIGIN_RE = /(?:^|\/)lib\.dom(?:\.[^/]+)?\.d\.ts$/i

const REPO_RELATIVE_PREFIXES = [
  "registry/",
  "packages/",
  "apps/",
  "src/",
] as const

export function isDomNoiseOrigin(filePath: string): boolean {
  const posix = filePath.replaceAll("\\", "/")
  return REACT_TYPES_ORIGIN_RE.test(posix) || LIB_DOM_ORIGIN_RE.test(posix)
}

interface ResolvableDeclaration {
  resolve?: (program: unknown) => ResolvableDeclaration | undefined
  getSourceFile?: () => { readonly fileName?: string | undefined } | undefined
}

interface InspectableSymbol {
  readonly declarations?: readonly ResolvableDeclaration[] | undefined
}

export function shouldKeepTypeProperty(
  propName: string,
  symbol: InspectableSymbol | undefined,
  program: unknown,
): boolean {
  if (CORE_HTML_PROP_ALLOWLIST.has(propName)) {
    return true
  }

  const declarations = symbol?.declarations ?? []
  if (declarations.length === 0) {
    return true
  }

  for (const decl of declarations) {
    const resolved =
      typeof decl.resolve === "function"
        ? (decl.resolve(program) ?? decl)
        : decl
    const fileName = resolved.getSourceFile?.()?.fileName
    if (!fileName || !isDomNoiseOrigin(fileName)) {
      return true
    }
  }

  return false
}

const droppedDocEntries = new WeakSet<DocEntry>()

export function createFilteredTypeTableCache(
  baseCache: Cache,
  version: string = FILTER_CACHE_VERSION,
): Cache {
  const versionedKey = (hash: string) => `${version}-${hash}`

  return {
    read(hash) {
      return baseCache.read(versionedKey(hash))
    },
    write(hash, value) {
      if (!Array.isArray(value)) {
        return baseCache.write(versionedKey(hash), value)
      }
      const filteredDocs = (value as readonly GeneratedDoc[]).map((doc) => ({
        ...doc,
        entries: doc.entries.filter((entry) => !droppedDocEntries.has(entry)),
      }))
      return baseCache.write(versionedKey(hash), filteredDocs)
    },
  }
}

function resolveTableInputProps(
  props: BaseTypeTableProps,
  options: GenerateTypeTableOptions | undefined,
  rootDir: string,
): {
  readonly props: BaseTypeTableProps
  readonly options: GenerateTypeTableOptions | undefined
} {
  const rawPath = props.path?.trim()
  if (!rawPath || path.isAbsolute(rawPath)) {
    return { props, options }
  }

  const normalizedPosix = rawPath.replaceAll("\\", "/")
  const basePath = options?.basePath
  const baseCandidate = basePath ? path.resolve(basePath, rawPath) : null
  const existsAtBase = baseCandidate ? fs.existsSync(baseCandidate) : false

  if (
    !existsAtBase &&
    REPO_RELATIVE_PREFIXES.some((prefix) => normalizedPosix.startsWith(prefix))
  ) {
    const repoCandidate = path.resolve(rootDir, normalizedPosix)
    if (fs.existsSync(repoCandidate)) {
      return {
        props,
        options: {
          ...options,
          basePath: rootDir,
        },
      }
    }
  }

  return { props, options }
}

function filterDocsEntries(docs: GeneratedDoc[]): GeneratedDoc[] {
  return docs.map((doc) => ({
    ...doc,
    entries: doc.entries.filter((entry) => !droppedDocEntries.has(entry)),
  }))
}

export function wrapGeneratorWithDomFilter(
  baseGenerator: Generator,
  { rootDir = REPO_ROOT_DIR }: { readonly rootDir?: string } = {},
): Generator {
  const wrapGenerateOptions = (options?: GenerateOptions): GenerateOptions => {
    const userTransform = options?.transform
    return {
      ...options,
      transform(entry, propertyType, propertySymbol) {
        const kept = shouldKeepTypeProperty(
          entry.name,
          propertySymbol as unknown as InspectableSymbol,
          this.program,
        )
        if (!kept) {
          droppedDocEntries.add(entry)
          return
        }
        userTransform?.call(this, entry, propertyType, propertySymbol)
      },
    }
  }

  return {
    async generateDocumentation(file, name, options) {
      const docs = await baseGenerator.generateDocumentation(
        file,
        name,
        wrapGenerateOptions(options),
      )
      return filterDocsEntries(docs)
    },
    async generateTypeTable(props, options) {
      const resolved = resolveTableInputProps(props, options, rootDir)
      const docs = await baseGenerator.generateTypeTable(
        resolved.props,
        wrapGenerateOptions(resolved.options) as GenerateTypeTableOptions,
      )
      return filterDocsEntries(docs)
    },
  }
}

export interface FilteredTypeTablePipelineDeps {
  readonly tsconfigPath?: string | undefined
  readonly cacheDir?: string | undefined
  readonly rootDir?: string | undefined
  readonly sourceFingerprint?: string | undefined
  readonly createGeneratorFn?: typeof createGenerator | undefined
  readonly createCacheFn?: typeof createFileSystemGeneratorCache | undefined
  readonly createHighlighterFn?: typeof createShikiHighlighter | undefined
}

export interface FilteredTypeTablePipeline {
  readonly getGenerator: () => Generator
  readonly getHighlighter: () => ShikiHighlighter
  readonly highlightCodeToHtml: (code: string, lang: string) => Promise<string>
  readonly createRemarkAutoTypeTable: (
    overrides?: Omit<RemarkAutoTypeTableOptions, "generator" | "highlighter">,
  ) => RemarkTransformer
}

export const SHARED_SHIKI_THEMES = {
  light: "github-light",
  dark: "github-dark",
} as const

export function createFilteredTypeTablePipeline(
  deps: FilteredTypeTablePipelineDeps = {},
): FilteredTypeTablePipeline {
  const tsconfigPath = deps.tsconfigPath ?? DEFAULT_TSCONFIG_PATH
  const cacheDir = deps.cacheDir ?? DEFAULT_TYPE_TABLE_CACHE_DIR
  const rootDir = deps.rootDir ?? REPO_ROOT_DIR
  const createGen = deps.createGeneratorFn ?? createGenerator
  const createCache = deps.createCacheFn ?? createFileSystemGeneratorCache
  const createHighlighter = deps.createHighlighterFn ?? createShikiHighlighter

  let generatorSingleton: Generator | undefined
  let highlighterSingleton: ShikiHighlighter | undefined

  const getGenerator = (): Generator => {
    if (!generatorSingleton) {
      const baseCache = createCache(cacheDir)
      const fingerprint =
        deps.sourceFingerprint ?? computeWorkspaceTypeSourceFingerprint(rootDir)
      const baseGenerator = createGen({
        tsconfigPath,
        cache: createFilteredTypeTableCache(
          baseCache,
          `${FILTER_CACHE_VERSION}-${fingerprint}`,
        ),
      })
      generatorSingleton = wrapGeneratorWithDomFilter(baseGenerator, {
        rootDir,
      })
    }
    return generatorSingleton
  }

  const getHighlighter = (): ShikiHighlighter => {
    if (!highlighterSingleton) {
      highlighterSingleton = createHighlighter(
        () => defaultShikiFactory.getOrInit(),
        {
          defaultColor: false,
          fallbackLanguage: "plaintext",
          transformers: [],
          themes: SHARED_SHIKI_THEMES,
        },
      )
    }
    return highlighterSingleton
  }

  const highlightCodeToHtml = async (
    code: string,
    lang: string,
  ): Promise<string> => {
    const highlighter = getHighlighter()
    const normalizedLang = lang.trim() || "plaintext"
    await highlighter.loadLanguage(normalizedLang)
    const rawHighlighter = await defaultShikiFactory.getOrInit()
    const loadedLangs = rawHighlighter.getLoadedLanguages()
    const effectiveLang = loadedLangs.includes(normalizedLang)
      ? normalizedLang
      : "plaintext"
    return rawHighlighter.codeToHtml(code, {
      lang: effectiveLang,
      themes: SHARED_SHIKI_THEMES,
      defaultColor: false,
    })
  }

  const createRemarkAutoTypeTable = (
    overrides: Omit<
      RemarkAutoTypeTableOptions,
      "generator" | "highlighter"
    > = {},
  ): RemarkTransformer =>
    remarkAutoTypeTable({
      ...overrides,
      generator: getGenerator(),
      highlighter: getHighlighter(),
    })

  return {
    getGenerator,
    getHighlighter,
    highlightCodeToHtml,
    createRemarkAutoTypeTable,
  }
}

const defaultPipeline = createFilteredTypeTablePipeline()

export function highlightCodeToHtml(
  code: string,
  lang: string,
): Promise<string> {
  return defaultPipeline.highlightCodeToHtml(code, lang)
}

export function createFilteredRemarkAutoTypeTable(
  overrides: Omit<RemarkAutoTypeTableOptions, "generator" | "highlighter"> = {},
): RemarkTransformer {
  return defaultPipeline.createRemarkAutoTypeTable(overrides)
}

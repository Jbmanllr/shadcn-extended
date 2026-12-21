import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import {
  buildRegistryCatalog,
  parseSourceFile,
  toPosixPath,
  unwrapTypeExpressions,
  walkFiles,
  type RegistryItemLike,
} from "../../../../scripts/lib/registry-scan.mjs"
import {
  loadRootCompilerOptions,
  type ExtractedCodeBlock,
} from "./mdx-examples"
import { mdxFilePathToDocRoute } from "./mdx-links"
import {
  JS_IDENTIFIER_RE,
  parseReferenceDoc,
  validateNonExportContracts,
  type ParsedHeadingNode,
  type ParsedReferenceDoc,
  type ReferenceCoverageDiagnostic,
  type ReferenceCoverageDiagnosticKind,
} from "./mdx-reference-contracts"

export type { ReferenceCoverageDiagnostic, ReferenceCoverageDiagnosticKind }

export const PLUMBING_EXPORT_ALLOWLIST: ReadonlyMap<
  string,
  ReadonlySet<string>
> = new Map([
  [
    "registry/shadcn/ui/layout/grid/grid.tsx",
    new Set(["GRID_DECORATION_MARKER"]),
  ],
  [
    "registry/shadcn/ui/navigation/nav-entries.tsx",
    new Set(["NavPathContext", "NativeNavSessionContext", "NativeNavLink"]),
  ],
  [
    "registry/core/hooks/use-responsive-surface.ts",
    new Set([
      "ResponsiveConfigContext",
      "ResponsiveBreakpointConfigContext",
      "ResponsiveDefaultEdgeContext",
      "ResponsiveDefaultResponsiveContext",
      "useResponsiveBreakpointConfig",
      "useResponsiveDefaultEdge",
    ]),
  ],
])

export interface CanonicalReexportHome {
  readonly secondaryEntryPath: string
  readonly exportName: string
  readonly canonicalEntryPath: string
  readonly canonicalDocPath: string
  readonly requiredLinkTarget: string
}

export const CANONICAL_REEXPORT_HOMES: readonly CanonicalReexportHome[] = [
  {
    secondaryEntryPath: "registry/shadcn/ui/navigation/nav-list.tsx",
    exportName: "NavLink",
    canonicalEntryPath: "registry/shadcn/ui/navigation/nav-entries.tsx",
    canonicalDocPath: "docs/components/nav-entries.mdx",
    requiredLinkTarget: "/docs/components/nav-entries#navlink",
  },
  {
    secondaryEntryPath: "registry/shadcn/ui/navigation/nav-list.tsx",
    exportName: "NavSection",
    canonicalEntryPath: "registry/shadcn/ui/navigation/nav-entries.tsx",
    canonicalDocPath: "docs/components/nav-entries.mdx",
    requiredLinkTarget: "/docs/components/nav-entries#navsection",
  },
]

export const CONSUMER_LIB_EXPORTS: ReadonlyMap<string, readonly string[]> =
  new Map([
    [
      "registry/core/lib/overlay/adaptive-handle.ts",
      ["createAdaptiveOverlayHandle"],
    ],
    [
      "registry/core/lib/navigation/bar-retraction-lock-context.ts",
      ["useBarRetractionLock"],
    ],
    [
      "registry/core/lib/runtime/responsive-config.ts",
      ["responsiveConfig", "responsiveBreakpoints"],
    ],
  ])

export interface VerifiedPlumbingExport {
  readonly sourcePath: string
  readonly exportName: string
  readonly importers: readonly string[]
}

export type CreateTsProgramFn = (
  rootNames: readonly string[],
  options: ts.CompilerOptions,
  host?: ts.CompilerHost,
) => ts.Program

export interface CanonicalExportTarget {
  readonly exportName: string
  readonly docPath: string
  readonly sourcePath: string
  readonly route: string
  readonly anchor: string
  readonly href: string
}

export interface CanonicalPublicExportsSnapshot {
  readonly exportMap: ReadonlyMap<string, CanonicalExportTarget>
  readonly expectedByDoc: ReadonlyMap<string, ReadonlyMap<string, string>>
  readonly hooksDocPath: string
  readonly stylesDocPath: string
  readonly styleNames: readonly string[]
}

export interface BuildCanonicalPublicExportsOptions {
  readonly rootDir: string
  readonly sourceOverrides?: ReadonlyMap<string, string> | undefined
  readonly mdxOverrides?: ReadonlyMap<string, string> | undefined
  readonly manifestOverrides?: ReadonlyMap<string, RegistryItemLike> | undefined
  readonly plumbingAllowlist?:
    ReadonlyMap<string, ReadonlySet<string>> | undefined
  readonly createProgram?: CreateTsProgramFn | undefined
}

export type ValidateReferenceCoverageOptions =
  BuildCanonicalPublicExportsOptions

export interface ReferenceCoverageResult {
  readonly publicEntryFilesChecked: number
  readonly publicUiCount: number
  readonly publicHookCount: number
  readonly consumerLibExportsChecked: number
  readonly publicValueExportsDocumented: number
  readonly plumbingExportsVerified: readonly VerifiedPlumbingExport[]
  readonly autoTypeTablesChecked: number
  readonly styleManifestsChecked: readonly string[]
  readonly publicCssTokensChecked: number
  readonly publicDataAttributesChecked: number
  readonly hooksDocPath: string
  readonly stylesDocPath: string
  readonly diagnostics: readonly ReferenceCoverageDiagnostic[]
  readonly formattedErrors: readonly string[]
}

interface ExtractedValueExport {
  readonly name: string
  readonly symbol: ts.Symbol
  readonly resolvedSymbol: ts.Symbol
}

interface ExtractedModuleExports {
  readonly valueExports: readonly ExtractedValueExport[]
  readonly valueExportMap: ReadonlyMap<string, ExtractedValueExport>
  readonly allExportNames: ReadonlySet<string>
}

interface PublicEntryDescriptor {
  readonly kind: "public-ui" | "hook" | "provider"
  readonly itemName: string
  readonly entryRelPath: string
  readonly docPath: string
}

interface BuiltRegistryProgramContext {
  readonly catalog: ReturnType<typeof buildRegistryCatalog>
  readonly items: readonly RegistryItemLike[]
  readonly hooksDocPath: string
  readonly stylesDocPath: string
  readonly publicEntries: readonly PublicEntryDescriptor[]
  readonly hookEntryPathBySlug: ReadonlyMap<string, string>
  readonly program: ts.Program
  readonly checker: ts.TypeChecker
  readonly getExportsForRelPath: (
    relPath: string,
  ) => ExtractedModuleExports | null
  readonly expectedByDoc: ReadonlyMap<string, ReadonlyMap<string, string>>
  readonly exportMap: ReadonlyMap<string, CanonicalExportTarget>
  readonly styleNames: readonly string[]
  readonly consumerLibExportsChecked: number
}

function buildRegistryExportContext(
  options: BuildCanonicalPublicExportsOptions,
  diagnostics: ReferenceCoverageDiagnostic[],
): BuiltRegistryProgramContext {
  const {
    rootDir,
    sourceOverrides,
    mdxOverrides,
    manifestOverrides,
    plumbingAllowlist = PLUMBING_EXPORT_ALLOWLIST,
    createProgram = ts.createProgram,
  } = options

  const assembled = assembleRegistryObject({ rootDir })
  const items: RegistryItemLike[] = assembled.items.map((item) => {
    const name = typeof item.name === "string" ? item.name : ""
    return manifestOverrides?.get(name) ?? item
  })
  const catalog = buildRegistryCatalog(items)

  const hooksDocPath = resolveDocPath(
    rootDir,
    "docs/reference/hooks.mdx",
    "docs/guides/hooks.mdx",
    mdxOverrides,
  )
  const stylesDocPath = resolveDocPath(
    rootDir,
    "docs/reference/styles.mdx",
    "docs/guides/styling.mdx",
    mdxOverrides,
  )

  const publicEntries: PublicEntryDescriptor[] = []
  const hookEntryPathBySlug = new Map<string, string>()

  for (const entry of catalog.byKind["public-ui"]) {
    if (entry.entryFilePath === null) {
      diagnostics.push({
        kind: "missing-source",
        message: `Public UI item "${entry.name}" has no primary entryFilePath in catalog.`,
      })
      continue
    }
    publicEntries.push({
      kind: "public-ui",
      itemName: entry.name,
      entryRelPath: entry.entryFilePath,
      docPath: `docs/components/${entry.name}.mdx`,
    })
  }

  for (const entry of catalog.byKind["hook"]) {
    if (entry.entryFilePath === null) {
      diagnostics.push({
        kind: "missing-source",
        message: `Public hook item "${entry.name}" has no primary entryFilePath in catalog.`,
      })
      continue
    }
    hookEntryPathBySlug.set(entry.name, entry.entryFilePath)
    publicEntries.push({
      kind: "hook",
      itemName: entry.name,
      entryRelPath: entry.entryFilePath,
      docPath: hooksDocPath,
    })

    for (const file of entry.files) {
      if (
        file.sourcePath !== entry.entryFilePath &&
        file.sourcePath.startsWith("registry/core/providers/")
      ) {
        publicEntries.push({
          kind: "provider",
          itemName: entry.name,
          entryRelPath: file.sourcePath,
          docPath: hooksDocPath,
        })
      }
    }
  }

  // Build ONE ts.Program once for all registry sources
  const program = createSingleRegistryProgram(
    rootDir,
    sourceOverrides,
    createProgram,
  )
  const checker = program.getTypeChecker()

  const moduleExportsCache = new Map<string, ExtractedModuleExports>()
  const getExportsForRelPath = (
    relPath: string,
  ): ExtractedModuleExports | null => {
    const cached = moduleExportsCache.get(relPath)
    if (cached !== undefined) {
      return cached
    }
    const extracted = extractModuleExports(
      program,
      checker,
      path.normalize(path.join(rootDir, relPath)),
    )
    if (extracted !== null) {
      moduleExportsCache.set(relPath, extracted)
    }
    return extracted
  }

  const reexportHomeByKey = new Map<string, CanonicalReexportHome>()
  for (const reexport of CANONICAL_REEXPORT_HOMES) {
    reexportHomeByKey.set(
      `${reexport.secondaryEntryPath}\0${reexport.exportName}`,
      reexport,
    )
  }

  const expectedByDoc = new Map<string, Map<string, string>>()
  const ensureDocExpected = (docPath: string): Map<string, string> => {
    let map = expectedByDoc.get(docPath)
    if (!map) {
      map = new Map<string, string>()
      expectedByDoc.set(docPath, map)
    }
    return map
  }

  for (const entry of publicEntries) {
    const modExports = getExportsForRelPath(entry.entryRelPath)
    if (!modExports) {
      diagnostics.push({
        kind: "missing-source",
        sourcePath: entry.entryRelPath,
        docPath: entry.docPath,
        message: `Public entry file "${entry.entryRelPath}" could not be loaded in TypeScript program.`,
      })
      continue
    }
    const allowedPlumbing = plumbingAllowlist.get(entry.entryRelPath)
    const docExpected = ensureDocExpected(entry.docPath)

    for (const valExp of modExports.valueExports) {
      if (
        allowedPlumbing?.has(valExp.name) ||
        reexportHomeByKey.has(`${entry.entryRelPath}\0${valExp.name}`)
      ) {
        continue
      }
      if (!docExpected.has(valExp.name)) {
        docExpected.set(valExp.name, entry.entryRelPath)
      }
    }
  }

  let consumerLibExportsChecked = 0
  const hooksExpected = ensureDocExpected(hooksDocPath)
  for (const [libRelPath, symbolNames] of CONSUMER_LIB_EXPORTS) {
    const libExports = getExportsForRelPath(libRelPath)
    if (!libExports) {
      diagnostics.push({
        kind: "missing-source",
        sourcePath: libRelPath,
        docPath: hooksDocPath,
        message: `Consumer library entry file "${libRelPath}" could not be loaded in TypeScript program.`,
      })
      continue
    }
    for (const symbolName of symbolNames) {
      consumerLibExportsChecked += 1
      if (!libExports.valueExportMap.has(symbolName)) {
        diagnostics.push({
          kind: "missing-source",
          sourcePath: libRelPath,
          docPath: hooksDocPath,
          symbol: symbolName,
          message: `Consumer registry:lib symbol "${symbolName}" is no longer a value export of "${libRelPath}".`,
        })
        continue
      }
      hooksExpected.set(symbolName, libRelPath)
    }
  }

  const exportMap = new Map<string, CanonicalExportTarget>()
  for (const [docPath, symbols] of expectedByDoc) {
    const route = mdxFilePathToDocRoute(docPath)
    for (const [exportName, sourcePath] of symbols) {
      if (!exportMap.has(exportName)) {
        const anchor = exportName.toLowerCase()
        exportMap.set(exportName, {
          exportName,
          docPath,
          sourcePath,
          route,
          anchor,
          href: `${route}#${anchor}`,
        })
      }
    }
  }

  const styleNames = catalog.byKind["style"]
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en"))

  return {
    catalog,
    items,
    hooksDocPath,
    stylesDocPath,
    publicEntries,
    hookEntryPathBySlug,
    program,
    checker,
    getExportsForRelPath,
    expectedByDoc,
    exportMap,
    styleNames,
    consumerLibExportsChecked,
  }
}

export function buildCanonicalPublicExportMap(
  options: BuildCanonicalPublicExportsOptions,
): CanonicalPublicExportsSnapshot {
  const diagnostics: ReferenceCoverageDiagnostic[] = []
  const ctx = buildRegistryExportContext(options, diagnostics)
  return {
    exportMap: ctx.exportMap,
    expectedByDoc: ctx.expectedByDoc,
    hooksDocPath: ctx.hooksDocPath,
    stylesDocPath: ctx.stylesDocPath,
    styleNames: ctx.styleNames,
  }
}

function formatDiagnostic(diag: ReferenceCoverageDiagnostic): string {
  const loc =
    diag.docPath !== undefined && diag.line !== undefined
      ? `${diag.docPath}:${diag.line}`
      : (diag.docPath ?? diag.sourcePath ?? "reference-coverage")
  return `[${diag.kind}] ${loc}: ${diag.message}`
}

function isTypeOnlyExportSymbol(symbol: ts.Symbol): boolean {
  const decls = symbol.declarations
  if (!decls || decls.length === 0) {
    return false
  }
  return decls.every((decl) => {
    if (ts.isInterfaceDeclaration(decl) || ts.isTypeAliasDeclaration(decl)) {
      return true
    }
    if (ts.isExportSpecifier(decl)) {
      return decl.isTypeOnly || decl.parent.parent.isTypeOnly
    }
    return false
  })
}

function resolveAliasSymbol(
  checker: ts.TypeChecker,
  symbol: ts.Symbol,
): ts.Symbol {
  let target = symbol
  const seen = new Set<ts.Symbol>()
  while ((target.flags & ts.SymbolFlags.Alias) !== 0 && !seen.has(target)) {
    seen.add(target)
    const next = checker.getAliasedSymbol(target)
    if (next === target || next.flags === 0) {
      break
    }
    target = next
  }
  return target
}

function extractModuleExports(
  program: ts.Program,
  checker: ts.TypeChecker,
  absPath: string,
): ExtractedModuleExports | null {
  const sf = program.getSourceFile(absPath)
  if (!sf) {
    return null
  }
  const modSym = checker.getSymbolAtLocation(sf)
  if (!modSym) {
    return {
      valueExports: [],
      valueExportMap: new Map(),
      allExportNames: new Set(),
    }
  }

  const allExports = checker.getExportsOfModule(modSym)
  const valueExports: ExtractedValueExport[] = []
  const valueExportMap = new Map<string, ExtractedValueExport>()
  const allExportNames = new Set<string>()

  for (const sym of allExports) {
    const name = sym.getName()
    allExportNames.add(name)
    if (isTypeOnlyExportSymbol(sym)) {
      continue
    }
    const resolved = resolveAliasSymbol(checker, sym)
    if ((resolved.flags & ts.SymbolFlags.Value) !== 0) {
      const entry: ExtractedValueExport = {
        name,
        symbol: sym,
        resolvedSymbol: resolved,
      }
      valueExports.push(entry)
      valueExportMap.set(name, entry)
    }
  }

  valueExports.sort((a, b) => a.name.localeCompare(b.name, "en"))
  return { valueExports, valueExportMap, allExportNames }
}

function codeBlockMentionsIdentifier(
  block: ExtractedCodeBlock,
  symbolName: string,
): boolean {
  if (block.classification.kind !== "typecheck") {
    return false
  }
  const sf = parseSourceFile(
    block.code,
    `signature.${block.classification.lang}`,
    true,
  )
  let found = false
  const visit = (node: ts.Node) => {
    if (found || ts.isImportDeclaration(node)) {
      return
    }
    if (ts.isIdentifier(node) && node.text === symbolName) {
      found = true
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return found
}

function collectNamespaceAccessedMembers(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  namespaceSymbol: ts.Symbol,
): ReadonlySet<string> {
  const members = new Set<string>()
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const receiver = unwrapTypeExpressions(node.expression)
      if (
        receiver &&
        ts.isIdentifier(receiver) &&
        checker.getSymbolAtLocation(receiver) === namespaceSymbol
      ) {
        members.add(node.name.text)
      }
    } else if (ts.isElementAccessExpression(node)) {
      const receiver = unwrapTypeExpressions(node.expression)
      const arg = unwrapTypeExpressions(node.argumentExpression)
      if (
        receiver &&
        ts.isIdentifier(receiver) &&
        arg &&
        ts.isStringLiteralLike(arg) &&
        checker.getSymbolAtLocation(receiver) === namespaceSymbol
      ) {
        members.add(arg.text)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return members
}

function collectRegistryImportersForSymbol(options: {
  readonly program: ts.Program
  readonly checker: ts.TypeChecker
  readonly rootDir: string
  readonly declaringAbsPath: string
  readonly exportName: string
  readonly targetResolved: ts.Symbol
}): string[] {
  const {
    program,
    checker,
    rootDir,
    declaringAbsPath,
    exportName,
    targetResolved,
  } = options
  const registryRoot = path.join(rootDir, "registry") + path.sep
  const examplesRoot =
    path.join(rootDir, "registry", "shadcn", "examples") + path.sep
  const importers = new Set<string>()

  for (const sf of program.getSourceFiles()) {
    if (
      !sf.fileName.startsWith(registryRoot) ||
      sf.fileName.startsWith(examplesRoot) ||
      sf.fileName === declaringAbsPath
    ) {
      continue
    }

    const relPosix = toPosixPath(path.relative(rootDir, sf.fileName))

    for (const stmt of sf.statements) {
      if (ts.isImportDeclaration(stmt)) {
        const clause = stmt.importClause
        if (!clause || clause.isTypeOnly || !clause.namedBindings) {
          continue
        }
        if (ts.isNamedImports(clause.namedBindings)) {
          for (const el of clause.namedBindings.elements) {
            if (el.isTypeOnly) {
              continue
            }
            const sym = checker.getSymbolAtLocation(el.name)
            if (sym && resolveAliasSymbol(checker, sym) === targetResolved) {
              importers.add(relPosix)
            }
          }
        } else if (ts.isNamespaceImport(clause.namedBindings)) {
          const nsSym = checker.getSymbolAtLocation(clause.namedBindings.name)
          const modSym = checker.getSymbolAtLocation(stmt.moduleSpecifier)
          if (nsSym && modSym) {
            const exported = checker
              .getExportsOfModule(modSym)
              .find((s) => s.getName() === exportName)
            if (
              exported &&
              resolveAliasSymbol(checker, exported) === targetResolved &&
              collectNamespaceAccessedMembers(sf, checker, nsSym).has(
                exportName,
              )
            ) {
              importers.add(relPosix)
            }
          }
        }
      } else if (
        ts.isExportDeclaration(stmt) &&
        !stmt.isTypeOnly &&
        stmt.exportClause &&
        ts.isNamedExports(stmt.exportClause) &&
        stmt.moduleSpecifier
      ) {
        for (const el of stmt.exportClause.elements) {
          if (el.isTypeOnly) {
            continue
          }
          const sym = checker.getSymbolAtLocation(el.name)
          if (sym && resolveAliasSymbol(checker, sym) === targetResolved) {
            importers.add(relPosix)
          }
        }
      }
    }
  }

  return [...importers].sort((a, b) => a.localeCompare(b, "en"))
}

function createSingleRegistryProgram(
  rootDir: string,
  sourceOverrides?: ReadonlyMap<string, string>,
  createProgramImpl: CreateTsProgramFn = (rootNames, options, host) =>
    ts.createProgram(rootNames, options, host),
): ts.Program {
  const compilerOptions: ts.CompilerOptions = {
    ...loadRootCompilerOptions(rootDir),
    noEmit: true,
    skipLibCheck: true,
  }

  const normalizedOverrides = new Map<string, string>()
  if (sourceOverrides) {
    for (const [relOrAbs, content] of sourceOverrides) {
      const abs = path.isAbsolute(relOrAbs)
        ? path.normalize(relOrAbs)
        : path.normalize(path.join(rootDir, relOrAbs))
      normalizedOverrides.set(abs, content)
    }
  }

  const registryDir = path.join(rootDir, "registry")
  const examplesPrefix = path.join(registryDir, "shadcn", "examples") + path.sep
  const rootFiles = new Set<string>()

  for (const filePath of walkFiles(registryDir)) {
    if (/\.(ts|tsx)$/.test(filePath) && !filePath.startsWith(examplesPrefix)) {
      rootFiles.add(path.normalize(filePath))
    }
  }
  for (const abs of normalizedOverrides.keys()) {
    if (/\.(ts|tsx)$/.test(abs)) {
      rootFiles.add(abs)
    }
  }

  const baseHost = ts.createCompilerHost(compilerOptions)
  const host: ts.CompilerHost = {
    ...baseHost,
    fileExists: (fileName) => {
      const norm = path.normalize(fileName)
      return normalizedOverrides.has(norm) || baseHost.fileExists(fileName)
    },
    readFile: (fileName) => {
      const norm = path.normalize(fileName)
      return normalizedOverrides.get(norm) ?? baseHost.readFile(fileName)
    },
    getSourceFile: (fileName, languageVersion, onError, shouldCreate) => {
      const norm = path.normalize(fileName)
      const override = normalizedOverrides.get(norm)
      if (override !== undefined) {
        return ts.createSourceFile(fileName, override, languageVersion, true)
      }
      return baseHost.getSourceFile(
        fileName,
        languageVersion,
        onError,
        shouldCreate,
      )
    },
  }

  return createProgramImpl(
    [...rootFiles].sort((a, b) => a.localeCompare(b, "en")),
    compilerOptions,
    host,
  )
}

function resolveDocPath(
  rootDir: string,
  primaryRel: string,
  fallbackRel: string,
  mdxOverrides?: ReadonlyMap<string, string>,
): string {
  if (
    mdxOverrides?.has(primaryRel) ||
    fs.existsSync(path.join(rootDir, primaryRel))
  ) {
    return primaryRel
  }
  return fallbackRel
}

function loadDocContent(
  rootDir: string,
  docPath: string,
  mdxOverrides?: ReadonlyMap<string, string>,
): string | null {
  const override = mdxOverrides?.get(docPath)
  if (override !== undefined) {
    return override
  }
  const abs = path.join(rootDir, docPath)
  if (!fs.existsSync(abs)) {
    return null
  }
  return fs.readFileSync(abs, "utf8")
}

function checkForwardCoverage(options: {
  readonly expectedByDoc: ReadonlyMap<string, ReadonlyMap<string, string>>
  readonly parsedDocs: ReadonlyMap<string, ParsedReferenceDoc>
  readonly diagnostics: ReferenceCoverageDiagnostic[]
}): number {
  const { expectedByDoc, parsedDocs, diagnostics } = options
  let publicValueExportsDocumented = 0

  for (const [docPath, expectedSymbols] of expectedByDoc) {
    const doc = parsedDocs.get(docPath)
    if (!doc) {
      continue
    }

    const headingBySymbol = new Map<
      string,
      {
        readonly heading: ParsedHeadingNode & { readonly symbol: string }
        readonly nextBoundaryLine: number
      }
    >()

    for (let i = 0; i < doc.headings.length; i += 1) {
      const heading = doc.headings[i]!
      if (
        (heading.depth === 3 || heading.depth === 4) &&
        heading.inlineCodeOnly !== null &&
        JS_IDENTIFIER_RE.test(heading.inlineCodeOnly)
      ) {
        let nextBoundaryLine = Number.POSITIVE_INFINITY
        for (let j = i + 1; j < doc.headings.length; j += 1) {
          const candidate = doc.headings[j]!
          if (candidate.depth <= heading.depth) {
            nextBoundaryLine = candidate.line
            break
          }
        }
        if (!headingBySymbol.has(heading.inlineCodeOnly)) {
          headingBySymbol.set(heading.inlineCodeOnly, {
            heading: { ...heading, symbol: heading.inlineCodeOnly },
            nextBoundaryLine,
          })
        }
      }
    }

    for (const [exportName, sourcePath] of expectedSymbols) {
      const matched = headingBySymbol.get(exportName)
      if (!matched) {
        diagnostics.push({
          kind: "missing-heading",
          docPath,
          sourcePath,
          symbol: exportName,
          message: `Missing Reference entry heading \`### \`${exportName}\`\` in "${docPath}" for public value export "${exportName}" from "${sourcePath}".`,
        })
        continue
      }

      const expectedSlug = exportName.toLowerCase()
      if (matched.heading.slug !== expectedSlug) {
        diagnostics.push({
          kind: "heading-slug-mismatch",
          docPath,
          sourcePath,
          symbol: exportName,
          line: matched.heading.line,
          message: `Reference entry heading \`${exportName}\` in "${docPath}" produced slug "#${matched.heading.slug}" instead of "#${expectedSlug}".`,
        })
      }

      const sectionBlocks = doc.codeBlocks.filter(
        (block) =>
          block.fenceStartLine > matched.heading.line &&
          block.fenceStartLine < matched.nextBoundaryLine,
      )
      const hasSignatureBlock = sectionBlocks.some((block) =>
        codeBlockMentionsIdentifier(block, exportName),
      )
      if (!hasSignatureBlock) {
        diagnostics.push({
          kind: "missing-signature",
          docPath,
          sourcePath,
          symbol: exportName,
          line: matched.heading.line,
          message: `Reference entry \`${exportName}\` (${sourcePath}) in "${docPath}" is missing a typechecked TS/TSX signature code block referencing "${exportName}".`,
        })
      } else {
        publicValueExportsDocumented += 1
      }
    }
  }

  return publicValueExportsDocumented
}

function checkAutoTypeTableOwnership(options: {
  readonly publicEntries: readonly PublicEntryDescriptor[]
  readonly hookEntryPathBySlug: ReadonlyMap<string, string>
  readonly hooksDocPath: string
  readonly parsedDocs: ReadonlyMap<string, ParsedReferenceDoc>
  readonly getExportsForRelPath: (
    relPath: string,
  ) => ExtractedModuleExports | null
  readonly diagnostics: ReferenceCoverageDiagnostic[]
}): number {
  const {
    publicEntries,
    hookEntryPathBySlug,
    hooksDocPath,
    parsedDocs,
    getExportsForRelPath,
    diagnostics,
  } = options

  const entryPathByComponentDoc = new Map<string, string>()
  for (const entry of publicEntries) {
    if (entry.kind === "public-ui") {
      entryPathByComponentDoc.set(entry.docPath, entry.entryRelPath)
    }
  }
  const allowedHooksTypeTablePaths = new Set<string>([
    ...publicEntries
      .filter((entry) => entry.docPath === hooksDocPath)
      .map((entry) => entry.entryRelPath),
    ...CONSUMER_LIB_EXPORTS.keys(),
  ])
  const consumerLibPaths = new Set<string>(CONSUMER_LIB_EXPORTS.keys())
  const responsiveProviderPath =
    publicEntries.find((entry) => entry.kind === "provider")?.entryRelPath ??
    "registry/core/providers/responsive-provider.tsx"

  let autoTypeTablesChecked = 0

  for (const [docPath, doc] of parsedDocs) {
    for (const table of doc.autoTypeTables) {
      autoTypeTablesChecked += 1
      const normalizedPath = toPosixPath(table.pathAttr)

      if (entryPathByComponentDoc.has(docPath)) {
        const expectedPath = entryPathByComponentDoc.get(docPath)!
        if (normalizedPath !== expectedPath) {
          diagnostics.push({
            kind: "invalid-type-table-path",
            docPath,
            sourcePath: normalizedPath,
            symbol: table.nameAttr,
            line: table.line,
            message: `<auto-type-table path="${normalizedPath}" name="${table.nameAttr}" /> in "${docPath}" must point strictly to its owning public entry file "${expectedPath}".`,
          })
          continue
        }
      } else if (docPath === hooksDocPath) {
        if (!allowedHooksTypeTablePaths.has(normalizedPath)) {
          diagnostics.push({
            kind: "invalid-type-table-path",
            docPath,
            sourcePath: normalizedPath,
            symbol: table.nameAttr,
            line: table.line,
            message: `<auto-type-table path="${normalizedPath}" name="${table.nameAttr}" /> in "${docPath}" must point to a public hook entry file, "${responsiveProviderPath}", or a consumer registry:lib entry file.`,
          })
          continue
        }
        if (table.h2Code !== null && hookEntryPathBySlug.has(table.h2Code)) {
          const expectedHookPath =
            table.h3Symbol === "ResponsiveProvider"
              ? responsiveProviderPath
              : hookEntryPathBySlug.get(table.h2Code)!
          if (normalizedPath !== expectedHookPath) {
            diagnostics.push({
              kind: "invalid-type-table-path",
              docPath,
              sourcePath: normalizedPath,
              symbol: table.nameAttr,
              line: table.line,
              message: `<auto-type-table path="${normalizedPath}" name="${table.nameAttr}" /> under ## \`${table.h2Code}\` in "${docPath}" must point to "${expectedHookPath}".`,
            })
            continue
          }
        } else if (
          table.h2Title === "Consumer Utility Libraries" &&
          !consumerLibPaths.has(normalizedPath)
        ) {
          diagnostics.push({
            kind: "invalid-type-table-path",
            docPath,
            sourcePath: normalizedPath,
            symbol: table.nameAttr,
            line: table.line,
            message: `<auto-type-table path="${normalizedPath}" name="${table.nameAttr}" /> under Consumer Utility Libraries in "${docPath}" must point to a consumer registry:lib entry file.`,
          })
          continue
        }
      } else {
        diagnostics.push({
          kind: "invalid-type-table-path",
          docPath,
          sourcePath: normalizedPath,
          symbol: table.nameAttr,
          line: table.line,
          message: `<auto-type-table path="${normalizedPath}" name="${table.nameAttr}" /> is only allowed on component and hooks Reference pages.`,
        })
        continue
      }

      const targetExports = getExportsForRelPath(normalizedPath)
      if (!targetExports || !targetExports.allExportNames.has(table.nameAttr)) {
        diagnostics.push({
          kind: "missing-type-table-symbol",
          docPath,
          sourcePath: normalizedPath,
          symbol: table.nameAttr,
          line: table.line,
          message: `<auto-type-table path="${normalizedPath}" name="${table.nameAttr}" /> references "${table.nameAttr}", which is not exported by "${normalizedPath}".`,
        })
      }
    }
  }

  return autoTypeTablesChecked
}

export function validateReferenceCoverage(
  options: ValidateReferenceCoverageOptions,
): ReferenceCoverageResult {
  const {
    rootDir,
    mdxOverrides,
    plumbingAllowlist = PLUMBING_EXPORT_ALLOWLIST,
  } = options

  const diagnostics: ReferenceCoverageDiagnostic[] = []
  const {
    catalog,
    items,
    hooksDocPath,
    stylesDocPath,
    publicEntries,
    hookEntryPathBySlug,
    program,
    checker,
    getExportsForRelPath,
    expectedByDoc,
    consumerLibExportsChecked,
  } = buildRegistryExportContext(options, diagnostics)

  // Parse each Reference MDX file ONCE
  const referenceDocPaths = new Set<string>([
    ...publicEntries.map((entry) => entry.docPath),
    hooksDocPath,
    stylesDocPath,
  ])
  const parsedDocs = new Map<string, ParsedReferenceDoc>()
  for (const docPath of [...referenceDocPaths].sort((a, b) =>
    a.localeCompare(b, "en"),
  )) {
    const content = loadDocContent(rootDir, docPath, mdxOverrides)
    if (content === null) {
      diagnostics.push({
        kind: "missing-doc",
        docPath,
        message: `Missing Reference MDX page "${docPath}".`,
      })
      continue
    }
    parsedDocs.set(docPath, parseReferenceDoc(docPath, content))
  }

  // Verify allowlisted plumbing exports have real external-file registry importers
  const plumbingExportsVerified: VerifiedPlumbingExport[] = []
  const publicEntryPathSet = new Set(
    publicEntries.map((entry) => entry.entryRelPath),
  )

  for (const [sourceRelPath, allowedExports] of plumbingAllowlist) {
    if (!publicEntryPathSet.has(sourceRelPath)) {
      diagnostics.push({
        kind: "stale-plumbing-export",
        sourcePath: sourceRelPath,
        message: `Plumbing allowlist file "${sourceRelPath}" is not a public registry entry file.`,
      })
      continue
    }
    const modExports = getExportsForRelPath(sourceRelPath)
    if (!modExports) {
      diagnostics.push({
        kind: "missing-source",
        sourcePath: sourceRelPath,
        message: `Could not load "${sourceRelPath}" in TypeScript program.`,
      })
      continue
    }
    const declaringAbsPath = path.normalize(path.join(rootDir, sourceRelPath))
    for (const exportName of allowedExports) {
      const valueExport = modExports.valueExportMap.get(exportName)
      if (!valueExport) {
        diagnostics.push({
          kind: "stale-plumbing-export",
          sourcePath: sourceRelPath,
          symbol: exportName,
          message: `Allowlisted plumbing export "${exportName}" is no longer a value export of "${sourceRelPath}". Remove it from PLUMBING_EXPORT_ALLOWLIST.`,
        })
        continue
      }
      const importers = collectRegistryImportersForSymbol({
        program,
        checker,
        rootDir,
        declaringAbsPath,
        exportName,
        targetResolved: valueExport.resolvedSymbol,
      })
      plumbingExportsVerified.push({
        sourcePath: sourceRelPath,
        exportName,
        importers,
      })
      if (importers.length === 0) {
        diagnostics.push({
          kind: "unused-plumbing-export",
          sourcePath: sourceRelPath,
          symbol: exportName,
          message: `Allowlisted plumbing export "${exportName}" in "${sourceRelPath}" has zero importers in other non-example registry/ files. Remove the dead export or document it publicly.`,
        })
      }
    }
  }

  // Verify canonical re-export homes and cross-links
  for (const reexport of CANONICAL_REEXPORT_HOMES) {
    if (
      !getExportsForRelPath(reexport.secondaryEntryPath)?.valueExportMap.has(
        reexport.exportName,
      )
    ) {
      diagnostics.push({
        kind: "stale-reexport-config",
        sourcePath: reexport.secondaryEntryPath,
        symbol: reexport.exportName,
        message: `Configured secondary re-export "${reexport.exportName}" is no longer exported by "${reexport.secondaryEntryPath}".`,
      })
    }
    if (
      !getExportsForRelPath(reexport.canonicalEntryPath)?.valueExportMap.has(
        reexport.exportName,
      )
    ) {
      diagnostics.push({
        kind: "stale-reexport-config",
        sourcePath: reexport.canonicalEntryPath,
        symbol: reexport.exportName,
        message: `Configured canonical owner "${reexport.canonicalEntryPath}" no longer exports "${reexport.exportName}".`,
      })
    }
    const secondaryEntry = publicEntries.find(
      (entry) => entry.entryRelPath === reexport.secondaryEntryPath,
    )
    if (secondaryEntry) {
      const secondaryDoc = parsedDocs.get(secondaryEntry.docPath)
      if (
        secondaryDoc &&
        !secondaryDoc.linkUrls.has(reexport.requiredLinkTarget)
      ) {
        diagnostics.push({
          kind: "missing-reexport-link",
          docPath: secondaryEntry.docPath,
          sourcePath: reexport.secondaryEntryPath,
          symbol: reexport.exportName,
          message: `${secondaryEntry.docPath} re-exports "${reexport.exportName}" (canonically owned by ${reexport.canonicalDocPath}) and must link to "${reexport.requiredLinkTarget}".`,
        })
      }
    }
  }

  // Forward check (Code -> Docs)
  const publicValueExportsDocumented = checkForwardCoverage({
    expectedByDoc,
    parsedDocs,
    diagnostics,
  })

  // Reverse check (Docs -> Code) & Single-Home Ownership
  const apiReferenceDocs = new Set<string>([
    ...publicEntries.map((entry) => entry.docPath),
    hooksDocPath,
  ])
  const symbolHomes = new Map<
    string,
    Array<{ readonly docPath: string; readonly line: number }>
  >()

  for (const docPath of apiReferenceDocs) {
    const doc = parsedDocs.get(docPath)
    if (!doc) {
      continue
    }
    const allowedSymbols =
      expectedByDoc.get(docPath) ?? new Map<string, string>()

    for (const heading of doc.symbolHeadings) {
      let homes = symbolHomes.get(heading.symbol)
      if (!homes) {
        homes = []
        symbolHomes.set(heading.symbol, homes)
      }
      homes.push({ docPath, line: heading.line })

      if (!allowedSymbols.has(heading.symbol)) {
        diagnostics.push({
          kind: "stale-export-heading",
          docPath,
          symbol: heading.symbol,
          line: heading.line,
          message: `Reference heading \`${heading.symbol}\` in "${docPath}" does not resolve to an owned public value export (renamed, deleted, plumbing, or canonically documented elsewhere).`,
        })
      }
    }
  }

  for (const [symbol, homes] of symbolHomes) {
    if (homes.length > 1) {
      const locations = homes
        .map((home) => `${home.docPath}:${home.line}`)
        .join(", ")
      diagnostics.push({
        kind: "duplicate-home",
        docPath: homes[1]?.docPath,
        symbol,
        line: homes[1]?.line,
        message: `Public export "${symbol}" has Reference entry headings in multiple locations (${locations}); each export must have exactly one canonical Reference home.`,
      })
    }
  }

  // <auto-type-table> ownership & live symbol verification
  const autoTypeTablesChecked = checkAutoTypeTableOwnership({
    publicEntries,
    hookEntryPathBySlug,
    hooksDocPath,
    parsedDocs,
    getExportsForRelPath,
    diagnostics,
  })

  // Non-export parity: registry:style manifests, CSS custom properties & data-* contracts
  const nonExportResult = validateNonExportContracts({
    rootDir,
    catalog,
    items,
    program,
    checker,
    parsedDocs,
    hooksDocPath,
    stylesDocPath,
    diagnostics,
  })

  return {
    publicEntryFilesChecked: publicEntries.length,
    publicUiCount: catalog.byKind["public-ui"].length,
    publicHookCount: catalog.byKind["hook"].length,
    consumerLibExportsChecked,
    publicValueExportsDocumented,
    plumbingExportsVerified,
    autoTypeTablesChecked,
    styleManifestsChecked: nonExportResult.styleManifestsChecked,
    publicCssTokensChecked: nonExportResult.publicCssTokensChecked,
    publicDataAttributesChecked: nonExportResult.publicDataAttributesChecked,
    hooksDocPath,
    stylesDocPath,
    diagnostics,
    formattedErrors: diagnostics.map(formatDiagnostic),
  }
}

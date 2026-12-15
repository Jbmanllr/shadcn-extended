import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import {
  SOURCE_EXTENSIONS_RE,
  collectModuleSpecifierSites,
  detectDependencyCycles,
  parseSourceFile,
  toPosixPath,
  unwrapTypeExpressions,
  walkFiles,
} from "./lib/registry-scan.mjs"

function workspaceFiles() {
  const names = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { encoding: "utf8" },
  ).split("\0")
  const generated = walkFiles("apps/docs/src/.generated").map(toPosixPath)
  return [...new Set([...names, ...generated])]
    .filter(
      (name) =>
        !name.startsWith(".") &&
        SOURCE_EXTENSIONS_RE.test(name) &&
        fs.lstatSync(name, { throwIfNoEntry: false })?.isFile(),
    )
    .sort()
}

function moduleResolver(configFile) {
  const root = process.cwd()
  const config = ts.getParsedCommandLineOfConfigFile(
    path.resolve(configFile),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(error) {
        throw new Error(
          ts.flattenDiagnosticMessageText(error.messageText, "\n"),
        )
      },
    },
  )
  const options = config.options
  const cache = ts.createModuleResolutionCache(
    root,
    ts.sys.useCaseSensitiveFileNames
      ? (name) => name
      : (name) => name.toLowerCase(),
    options,
  )

  return (source, specifier) => {
    if (specifier.includes("?")) return specifier
    const resolved = ts.resolveModuleName(
      specifier,
      source,
      options,
      ts.sys,
      cache,
    ).resolvedModule
    if (!resolved || resolved.isExternalLibraryImport) return specifier
    // TypeScript prefers declarations over the JavaScript implementation.
    const name = resolved.resolvedFileName
    const implementation = name.replace(/\.d\.([cm]?)ts$/, ".$1js")
    const target =
      implementation !== name && fs.existsSync(implementation)
        ? implementation
        : name
    return toPosixPath(path.relative(root, target))
  }
}

function option(object, key) {
  if (!object || !ts.isObjectLiteralExpression(object)) return
  const property = object.properties.findLast((entry) => {
    if (!ts.isPropertyAssignment(entry)) return false
    return ts.isComputedPropertyName(entry.name)
      ? ts.isStringLiteralLike(entry.name.expression) &&
          entry.name.expression.text === key
      : entry.name.text === key
  })
  return unwrapTypeExpressions(property?.initializer)
}

// Raw source and URL views read assets. An eager glob or an "import" option
// still executes the module and can close a cycle.
function readsAsset(options) {
  const query = option(options, "query") ?? option(options, "as")
  if (!query) return false
  if (ts.isStringLiteralLike(query)) {
    return /(?:^|[?&])(?:raw|url)(?:&|$)/.test(query.text)
  }
  // Vite encodes empty strings as bare flags, other values as key=value.
  return option(query, "raw")?.text === "" || option(query, "url")?.text === ""
}

function globImports(files, importer, [pattern, options]) {
  if (!pattern || readsAsset(options)) return []
  const root = importer.startsWith("apps/docs/") ? "apps/docs" : "."
  const resolve = (dir, spec) =>
    spec.startsWith("/")
      ? path.posix.join(root, spec)
      : path.posix.join(dir, spec)
  const base = option(options, "base")
  const dir = resolve(path.posix.dirname(importer), base?.text ?? ".")
  const patterns = ts.isArrayLiteralExpression(pattern)
    ? pattern.elements
    : [pattern]
  const include = []
  const exclude = []
  for (const literal of patterns) {
    if (!ts.isStringLiteralLike(literal)) continue
    const negative = literal.text.startsWith("!")
    const relative = negative ? literal.text.slice(1) : literal.text
    const target = resolve(dir, relative)
    if (negative) exclude.push(target)
    else include.push(target)
  }
  return files.filter(
    (file) =>
      file !== importer &&
      include.some((glob) => path.posix.matchesGlob(file, glob)) &&
      !exclude.some((glob) => path.posix.matchesGlob(file, glob)),
  )
}

function workspaceGraph() {
  const files = workspaceFiles()
  const resolveRoot = moduleResolver("tsconfig.json")
  const resolveDocs = moduleResolver("apps/docs/tsconfig.json")
  const imports = new Map()
  for (const name of files) {
    const source = parseSourceFile(fs.readFileSync(name, "utf8"), name)
    const resolve = name.startsWith("apps/docs/") ? resolveDocs : resolveRoot
    const file = path.resolve(name)
    const globs = []
    const sites = collectModuleSpecifierSites(source, (args) => {
      globs.push(...globImports(files, name, args))
    })
    const direct = sites.map(({ specifier }) => resolve(file, specifier))
    imports.set(name, [...new Set([...direct, ...globs])])
  }
  return {
    report: { imports: Object.fromEntries(imports) },
    errors: detectDependencyCycles(imports, "workspace imports"),
  }
}

if (import.meta.main) {
  const { report, errors } = workspaceGraph()
  process.stdout.write(JSON.stringify(report, null, 2) + "\n")
  if (errors.length > 0) {
    console.error(errors.join("\n"))
    process.exitCode = 1
  }
}

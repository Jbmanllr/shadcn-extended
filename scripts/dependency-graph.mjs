import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import picomatch from "picomatch"
import ts from "typescript"

import {
  INTERNAL_GITHUB_PREFIX,
  SOURCE_EXTENSIONS_RE,
  classifyRegistryDependency,
  collectModuleSpecifierSites,
  detectDependencyCycles,
  getNpmPackageName,
  getStaticPropertyName,
  parseSourceFile,
  stripSourceExtension,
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
  const property = object.properties.findLast(
    (entry) =>
      ts.isPropertyAssignment(entry) &&
      getStaticPropertyName(entry.name) === key,
  )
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

function globImports(files, importer, args) {
  const [pattern, options] = args.map(unwrapTypeExpressions)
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
  for (const element of patterns) {
    const literal = unwrapTypeExpressions(element)
    if (!ts.isStringLiteralLike(literal)) continue
    const negative = literal.text.startsWith("!")
    const relative = negative ? literal.text.slice(1) : literal.text
    const target = resolve(dir, relative)
    if (negative) exclude.push(target)
    else include.push(target)
  }
  // Match Vite's glob options against the workspace inventory, without crawling the disk.
  const exhaustive =
    option(options, "exhaustive")?.kind === ts.SyntaxKind.TrueKeyword
  if (!exhaustive) exclude.push("**/node_modules/**")
  const matchOptions = {
    dot: exhaustive,
    nocase:
      option(options, "caseSensitive")?.kind === ts.SyntaxKind.FalseKeyword,
    noextglob: true,
    posix: true,
    windows: false,
  }
  const matches = picomatch(include, matchOptions)
  const ignores = picomatch(exclude, matchOptions)
  return files.filter(
    (file) => file !== importer && matches(file) && !ignores(file),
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

export function stockUiInventory(rootDir) {
  const dir = path.join(rootDir, "src/components/ui")
  const basenames = []
  const sources = []
  const stockUiNames = new Set()
  if (fs.existsSync(dir)) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      basenames.push(entry.name)
      if (!SOURCE_EXTENSIONS_RE.test(entry.name)) continue
      const uiName = stripSourceExtension(entry.name)
      stockUiNames.add(uiName)
      sources.push({ fullPath: path.join(dir, entry.name), uiName })
    }
  }
  return { basenames, stockUiNames, sources }
}

const FORBIDDEN_HOST_REGISTRY_DEPENDENCIES = new Set(["command"])

// Checked-in dependencies require the repository prefix. Published builds
// support other addressing schemes in the capability isolation check.
export function buildInstallationGraph(items, stockUiNames) {
  const errors = []
  const itemByName = new Map()
  for (const item of items) {
    if (typeof item?.name !== "string" || !item.name) {
      errors.push('Manifest missing valid "name"')
      continue
    }
    if (itemByName.has(item.name)) {
      errors.push(`Duplicate registry item name "${item.name}"`)
    }
    itemByName.set(item.name, item)
  }
  const edges = new Map()
  const internalEdges = new Map()
  for (const item of itemByName.values()) {
    const internal = new Set()
    const host = new Set()

    for (const regDep of item.registryDependencies ?? []) {
      if (typeof regDep !== "string") {
        errors.push(
          `Manifest "${item.name}" declares a non-string registryDependency`,
        )
        continue
      }
      const classified = classifyRegistryDependency(regDep)
      if (classified.kind === "github" && regDep === classified.raw) {
        const targetName = classified.rawName
        if (!itemByName.has(targetName)) {
          errors.push(
            `Manifest "${item.name}" references unknown internal registryDependency "${regDep}"`,
          )
        } else {
          internal.add(targetName)
        }
      } else if (itemByName.has(regDep)) {
        errors.push(
          `Manifest "${item.name}" lists internal item "${regDep}" without "${INTERNAL_GITHUB_PREFIX}" prefix`,
        )
      } else if (classified.kind === "url") {
        errors.push(
          `Manifest "${item.name}" declares external URL registryDependency "${regDep}" (checked-in source manifests must use bare host names or "${INTERNAL_GITHUB_PREFIX}<item>")`,
        )
      } else if (classified.kind === "path") {
        errors.push(
          `Manifest "${item.name}" declares relative registryDependency "${regDep}" (checked-in source manifests must use bare host names or "${INTERNAL_GITHUB_PREFIX}<item>")`,
        )
      } else if (FORBIDDEN_HOST_REGISTRY_DEPENDENCIES.has(regDep)) {
        errors.push(
          `Manifest "${item.name}" declares forbidden host registryDependency "${regDep}" (pulls cmdk / @radix-ui/*)`,
        )
      } else {
        host.add(regDep)
      }
    }

    const packages = new Set(
      [...(item.dependencies ?? []), ...(item.devDependencies ?? [])].map(
        getNpmPackageName,
      ),
    )

    for (const hostDep of host) {
      if (!stockUiNames.has(hostDep)) {
        errors.push(
          `Manifest "${item.name}" declares unknown host registryDependency "${hostDep}" (not found in src/components/ui/)`,
        )
      }
    }
    edges.set(item.name, { internal, host, packages })
    internalEdges.set(item.name, internal)
  }
  errors.push(
    ...detectDependencyCycles(internalEdges, "internal registryDependencies"),
  )
  return { itemByName, edges, errors }
}

function installationReport() {
  const { items } = JSON.parse(fs.readFileSync("registry.json", "utf8"))
  const { stockUiNames } = stockUiInventory(process.cwd())
  const { edges, errors } = buildInstallationGraph(items, stockUiNames)
  return { report: { items: Object.fromEntries(edges) }, errors }
}

function main(args) {
  if (args.length > 1 || (args.length && args[0] !== "--installation")) {
    console.error("Usage: node scripts/dependency-graph.mjs [--installation]")
    process.exitCode = 1
    return
  }
  const { report, errors } = args.length
    ? installationReport()
    : workspaceGraph()
  const json = JSON.stringify(
    report,
    (_, value) => (value instanceof Set ? [...value] : value),
    2,
  )
  process.stdout.write(json + "\n")
  if (errors.length > 0) {
    console.error(errors.join("\n"))
    process.exitCode = 1
  }
}

if (import.meta.main) main(process.argv.slice(2))

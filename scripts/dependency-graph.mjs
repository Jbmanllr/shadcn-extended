import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import {
  INTERNAL_GITHUB_PREFIX,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  classifyRegistryDependency,
  collectModuleSpecifierSites,
  detectDependencyCycles,
  expandExecutableGlobImports,
  getNpmPackageName,
  parseSourceFile,
  stripSourceExtension,
  toPosixPath,
  walkFiles,
} from "./lib/registry-scan.mjs"

const GIT_ENV_OVERRIDES = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_PREFIX",
]

function cleanGitEnv() {
  const env = { ...process.env }
  for (const key of GIT_ENV_OVERRIDES) {
    delete env[key]
  }
  return env
}

function workspaceFiles(rootDir) {
  const resolvedRoot = path.resolve(rootDir)
  const names = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: resolvedRoot, env: cleanGitEnv(), encoding: "utf8" },
  ).split("\0")
  const generatedDir = path.join(
    resolvedRoot,
    "apps",
    "docs",
    "src",
    ".generated",
  )
  const generated = walkFiles(generatedDir).map((filePath) =>
    toPosixPath(path.relative(resolvedRoot, filePath)),
  )
  return [...new Set([...names, ...generated])]
    .filter(
      (name) =>
        !name.startsWith(".") &&
        SOURCE_EXTENSIONS_RE.test(name) &&
        fs
          .lstatSync(path.join(resolvedRoot, name), { throwIfNoEntry: false })
          ?.isFile(),
    )
    .sort()
}

function moduleResolver(configFile, rootDir) {
  const root = path.resolve(rootDir)
  const config = ts.getParsedCommandLineOfConfigFile(
    path.resolve(root, configFile),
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

export function analyzeWorkspaceGraph({ rootDir = ROOT_DIR } = {}) {
  const resolvedRoot = path.resolve(rootDir)
  const files = workspaceFiles(resolvedRoot)
  const resolveRoot = moduleResolver("tsconfig.json", resolvedRoot)
  const resolveDocs = moduleResolver("apps/docs/tsconfig.json", resolvedRoot)
  const imports = new Map()
  for (const name of files) {
    const file = path.resolve(resolvedRoot, name)
    const source = parseSourceFile(fs.readFileSync(file, "utf8"), name)
    const resolve = name.startsWith("apps/docs/") ? resolveDocs : resolveRoot
    const globs = []
    const sites = collectModuleSpecifierSites(source, (args) => {
      globs.push(...expandExecutableGlobImports(files, name, args))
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

export function analyzeInstallationGraph({ rootDir = ROOT_DIR } = {}) {
  const resolvedRoot = path.resolve(rootDir)
  const { items } = JSON.parse(
    fs.readFileSync(path.join(resolvedRoot, "registry.json"), "utf8"),
  )
  const { stockUiNames } = stockUiInventory(resolvedRoot)
  const { edges, errors } = buildInstallationGraph(items, stockUiNames)
  const serializedItems = Object.fromEntries(
    [...edges.entries()].map(([name, edge]) => [
      name,
      {
        internal: [...edge.internal],
        host: [...edge.host],
        packages: [...edge.packages],
      },
    ]),
  )
  return { report: { items: serializedItems }, edges, errors }
}

function main(args) {
  if (args.length > 1 || (args.length && args[0] !== "--installation")) {
    console.error("Usage: node scripts/dependency-graph.mjs [--installation]")
    process.exitCode = 1
    return
  }
  const rootDir = process.cwd()
  const { report, errors } = args.length
    ? analyzeInstallationGraph({ rootDir })
    : analyzeWorkspaceGraph({ rootDir })
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  if (errors.length > 0) {
    console.error(errors.join("\n"))
    process.exitCode = 1
  }
}

if (import.meta.main) main(process.argv.slice(2))

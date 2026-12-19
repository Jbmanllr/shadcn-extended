import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { validateRegistryPrefix } from "./lib/registry-addressing.mjs"
import { syncRootLlmsTxt } from "./lib/llms-catalog.mjs"
import {
  classifyRegistryDependency,
  isShadcnRegistrySchema,
  loadBuiltRegistryDirectory,
  ROOT_DIR,
  ROOT_REGISTRY_PATH,
  SHADCN_REGISTRY_SCHEMA,
  walkFiles,
} from "./lib/registry-scan.mjs"

const MANIFEST_CATEGORY_SUBDIRS = Object.freeze([
  Object.freeze({
    category: "lib",
    relDir: path.join("registry", "core", "lib"),
  }),
  Object.freeze({
    category: "hooks",
    relDir: path.join("registry", "core", "hooks"),
  }),
  Object.freeze({
    category: "providers",
    relDir: path.join("registry", "core", "providers"),
  }),
  Object.freeze({
    category: "styles",
    relDir: path.join("registry", "shadcn", "styles"),
  }),
  Object.freeze({
    category: "ui",
    relDir: path.join("registry", "shadcn", "ui"),
  }),
  Object.freeze({
    category: "examples",
    relDir: path.join("registry", "shadcn", "examples"),
  }),
])
const DEFAULT_REGISTRY_HOMEPAGE = "https://github.com/Jbmanllr/shadcn-extended"

export function discoverManifestPaths(rootDir = ROOT_DIR) {
  const manifestPaths = []
  for (const { category, relDir } of MANIFEST_CATEGORY_SUBDIRS) {
    const dir = path.join(rootDir, relDir)
    if (!fs.existsSync(dir)) {
      continue
    }
    const entries = walkFiles(dir)
      .filter((fullPath) => path.basename(fullPath).endsWith(".manifest.json"))
      .sort((a, b) => {
        const byBase = path.basename(a).localeCompare(path.basename(b), "en")
        return byBase !== 0 ? byBase : a.localeCompare(b, "en")
      })

    for (const fullPath of entries) {
      manifestPaths.push({
        category,
        fullPath,
      })
    }
  }
  return manifestPaths
}

export function assembleRegistryObject(options = {}) {
  const rawHomepage = options?.homepage
  if (
    rawHomepage !== undefined &&
    (typeof rawHomepage !== "string" || rawHomepage.trim().length === 0)
  ) {
    throw new Error("Registry homepage must be a non-empty string.")
  }
  const homepage =
    rawHomepage !== undefined ? rawHomepage.trim() : DEFAULT_REGISTRY_HOMEPAGE
  const rootDir = options?.rootDir ?? ROOT_DIR

  const manifestPaths =
    options?.manifestEntries ?? discoverManifestPaths(rootDir)
  const items = []
  const seenNames = new Map()

  for (const entry of manifestPaths) {
    const { fullPath } = entry
    const item =
      entry.item !== undefined
        ? entry.item
        : JSON.parse(fs.readFileSync(fullPath, "utf8"))
    if (typeof item.name !== "string" || item.name.length === 0) {
      throw new Error(`Manifest missing valid "name": ${fullPath}`)
    }
    if (seenNames.has(item.name)) {
      throw new Error(
        `Duplicate registry item name "${item.name}" in ${fullPath} and ${seenNames.get(item.name)}`,
      )
    }
    seenNames.set(item.name, fullPath)
    items.push(item)
  }

  return {
    $schema: SHADCN_REGISTRY_SCHEMA,
    name: "shadcn-extended",
    homepage,
    items,
  }
}

export function serializeRegistry(registryObj) {
  return `${JSON.stringify(registryObj, null, 2)}\n`
}

export function validateRegistryJsonFreshness(
  scanRootDir = ROOT_DIR,
  { assembledRegistry, registryPath } = {},
) {
  const targetRegistryPath =
    registryPath ??
    (scanRootDir === ROOT_DIR
      ? ROOT_REGISTRY_PATH
      : path.join(scanRootDir, "registry.json"))
  const expected = serializeRegistry(
    assembledRegistry ?? assembleRegistryObject({ rootDir: scanRootDir }),
  )
  if (!fs.existsSync(targetRegistryPath)) {
    return ["Missing root registry.json (run `pnpm registry:sync` to generate)"]
  }
  const actual = fs.readFileSync(targetRegistryPath, "utf8")
  if (actual !== expected) {
    return [
      "Root registry.json is out of sync with per-item manifests (run `pnpm registry:sync`)",
    ]
  }
  return []
}

export function createDependencyRewriter(prefix) {
  const kind = validateRegistryPrefix(prefix)
  const base = prefix.replace(/\/+$/, "")
  const suffix = kind === "namespace" ? "" : ".json"
  return (dep) => {
    const classified = classifyRegistryDependency(dep)
    if (classified.kind !== "github") return dep
    return `${base}/${classified.rawName}${suffix}`
  }
}

function rewriteItemRegistryDependencies(target, rewrite) {
  if (!Array.isArray(target.registryDependencies)) {
    return false
  }
  const next = target.registryDependencies.map(rewrite)
  if (next.every((dep, idx) => dep === target.registryDependencies[idx])) {
    return false
  }
  target.registryDependencies = next
  return true
}

function rewriteStagedRegistryFiles(files, rewrite) {
  for (const { filePath, parsed: json } of files) {
    if (!isShadcnRegistrySchema(json)) {
      continue
    }
    let changed = rewriteItemRegistryDependencies(json, rewrite)

    if (Array.isArray(json.items)) {
      for (const item of json.items) {
        if (rewriteItemRegistryDependencies(item, rewrite)) {
          changed = true
        }
      }
    }

    if (changed) {
      fs.writeFileSync(filePath, `${JSON.stringify(json, null, 2)}\n`, "utf8")
    }
  }
}

function assertNoUnrewrittenGithubDeps(files) {
  for (const { fileName, parsed } of files) {
    const targets = [
      parsed,
      ...(Array.isArray(parsed?.items) ? parsed.items : []),
    ]
    for (const target of targets) {
      if (!Array.isArray(target?.registryDependencies)) {
        continue
      }
      for (const dep of target.registryDependencies) {
        if (classifyRegistryDependency(dep).kind === "github") {
          throw new Error(
            `Unrewritten GitHub registryDependency "${dep}" found in built artifact ${fileName}`,
          )
        }
      }
    }
  }
}

const UNSAFE_OUTPUT_MARKER_FILES = new Set([
  "package.json",
  "components.json",
  "tsconfig.json",
  ".git",
])

function isSameOrSubPath(candidate, parent) {
  const rel = path.relative(parent, candidate)
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))
}

function assertSafeOutputDir(outputDir, rootDir = ROOT_DIR) {
  const resolvedOut = path.resolve(outputDir)
  const resolvedRoot = path.resolve(rootDir)
  const resolvedRegistryDir = path.resolve(resolvedRoot, "registry")

  if (
    resolvedOut === resolvedRoot ||
    isSameOrSubPath(resolvedRoot, resolvedOut) ||
    isSameOrSubPath(resolvedOut, resolvedRegistryDir)
  ) {
    throw new Error(
      `Refusing unsafe --output directory "${resolvedOut}": cannot target repository root, an ancestor, or registry/.`,
    )
  }

  if (fs.existsSync(resolvedOut)) {
    const entries = fs.readdirSync(resolvedOut, { withFileTypes: true })
    for (const entry of entries) {
      if (
        UNSAFE_OUTPUT_MARKER_FILES.has(entry.name) ||
        entry.name.endsWith(".manifest.json")
      ) {
        throw new Error(
          `Refusing unsafe --output directory "${resolvedOut}": contains project file "${entry.name}".`,
        )
      }
    }
  }

  return resolvedOut
}

function isShadcnRegistryJsonFile(filePath) {
  try {
    return isShadcnRegistrySchema(JSON.parse(fs.readFileSync(filePath, "utf8")))
  } catch (error) {
    if (error instanceof SyntaxError || error?.code === "ENOENT") {
      return false
    }
    throw error
  }
}

function scanPublishOutputDir(resolvedOut) {
  const existingEntriesByName = new Map()
  const ownedNames = []
  if (!fs.existsSync(resolvedOut)) {
    return { existingEntriesByName, ownedNames }
  }
  const entries = fs
    .readdirSync(resolvedOut, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
  for (const entry of entries) {
    if (!entry.isFile()) {
      existingEntriesByName.set(entry.name, "non-file")
      continue
    }
    if (!entry.name.endsWith(".json")) {
      existingEntriesByName.set(entry.name, "unowned")
      continue
    }
    if (isShadcnRegistryJsonFile(path.join(resolvedOut, entry.name))) {
      existingEntriesByName.set(entry.name, "owned")
      ownedNames.push(entry.name)
    } else {
      existingEntriesByName.set(entry.name, "unowned")
    }
  }
  return { existingEntriesByName, ownedNames }
}

function preflightPublishCollisions(
  resolvedOut,
  builtEntries,
  existingEntriesByName,
) {
  for (const entry of builtEntries) {
    const kind = existingEntriesByName.get(entry.name)
    if (kind === undefined || kind === "owned") {
      continue
    }
    if (kind === "non-file") {
      throw new Error(
        `Refusing to publish registry artifact "${entry.name}" into "${resolvedOut}": destination collision with existing non-file entry.`,
      )
    }
    throw new Error(
      `Refusing to publish registry artifact "${entry.name}" into "${resolvedOut}": destination collision with existing unowned file.`,
    )
  }
}

export function parseBuildRegistryArgs(argv) {
  let syncOnly = false
  let noSync = false
  let outputDir = path.join(ROOT_DIR, "public", "r")
  let homepage

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--sync-only") {
      syncOnly = true
    } else if (arg === "--no-sync") {
      noSync = true
    } else if (arg === "--output") {
      const next = argv[i + 1]
      if (!next || next.startsWith("-")) {
        throw new Error("Flag --output requires a directory path argument.")
      }
      outputDir = path.resolve(ROOT_DIR, next)
      i += 1
    } else if (arg.startsWith("--output=")) {
      const value = arg.slice("--output=".length)
      if (!value || value.startsWith("-")) {
        throw new Error("Flag --output requires a non-empty directory path.")
      }
      outputDir = path.resolve(ROOT_DIR, value)
    } else if (arg === "--homepage") {
      const next = argv[i + 1]
      if (!next || next.startsWith("-")) {
        throw new Error("Flag --homepage requires a URL argument.")
      }
      homepage = next
      i += 1
    } else if (arg.startsWith("--homepage=")) {
      const value = arg.slice("--homepage=".length)
      if (!value || value.startsWith("-")) {
        throw new Error("Flag --homepage requires a non-empty URL.")
      }
      homepage = value
    } else {
      throw new Error(`Unknown build-registry flag: "${arg}"`)
    }
  }

  return {
    syncOnly,
    noSync,
    outputDir,
    ...(homepage !== undefined ? { homepage } : {}),
  }
}

export function runRegistryBuild({
  rootDir = ROOT_DIR,
  serialized,
  outputDir,
  noSync = false,
  depPrefix,
  runCommand = (command, args, options) => spawnSync(command, args, options),
}) {
  const resolvedRoot = path.resolve(rootDir)
  const resolvedOut = assertSafeOutputDir(outputDir, resolvedRoot)
  const trimmedPrefix = typeof depPrefix === "string" ? depPrefix.trim() : ""
  const rewrite = trimmedPrefix
    ? createDependencyRewriter(trimmedPrefix)
    : undefined

  let tempRegistryDir = null
  let stagingOutputDir = null
  let backupOutputDir = null
  let registryInputPath = "./registry.json"
  try {
    if (noSync) {
      tempRegistryDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "shadcn-extended-registry-input-"),
      )
      registryInputPath = path.join(tempRegistryDir, "registry.json")
      fs.writeFileSync(registryInputPath, serialized, "utf8")
    }

    stagingOutputDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-registry-output-"),
    )

    const result = runCommand(
      "pnpm",
      [
        "exec",
        "shadcn",
        "build",
        registryInputPath,
        "--output",
        stagingOutputDir,
      ],
      {
        cwd: resolvedRoot,
        stdio: "inherit",
      },
    )
    if (result.error) {
      throw result.error
    }
    const status = result.status ?? 1
    if (status !== 0) {
      return {
        status,
        outputDir: resolvedOut,
        itemsByName: new Map(),
        registryIndex: null,
        builtFileNames: [],
      }
    }

    const staged = loadBuiltRegistryDirectory(stagingOutputDir, {
      ignoreInvalidJson: true,
      requireSchema: false,
    })

    if (rewrite) {
      rewriteStagedRegistryFiles(staged.files, rewrite)
      assertNoUnrewrittenGithubDeps(staged.files)
    }

    const schemaItemsByName = new Map()
    for (const { parsed } of staged.files) {
      if (!isShadcnRegistrySchema(parsed)) {
        continue
      }
      if (
        typeof parsed.name === "string" &&
        staged.itemsByName.get(parsed.name) === parsed
      ) {
        schemaItemsByName.set(parsed.name, parsed)
      }
    }

    const builtEntries = fs
      .readdirSync(stagingOutputDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .sort((a, b) => a.name.localeCompare(b.name, "en"))

    const { existingEntriesByName, ownedNames: priorOwnedNames } =
      scanPublishOutputDir(resolvedOut)
    preflightPublishCollisions(resolvedOut, builtEntries, existingEntriesByName)

    fs.mkdirSync(resolvedOut, { recursive: true })
    if (priorOwnedNames.length > 0) {
      backupOutputDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "shadcn-extended-registry-backup-"),
      )
      for (const name of priorOwnedNames) {
        fs.copyFileSync(
          path.join(resolvedOut, name),
          path.join(backupOutputDir, name),
        )
      }
    }

    const writtenNames = []
    try {
      for (const name of priorOwnedNames) {
        fs.rmSync(path.join(resolvedOut, name), { force: true })
      }
      for (const entry of builtEntries) {
        writtenNames.push(entry.name)
        fs.copyFileSync(
          path.join(stagingOutputDir, entry.name),
          path.join(resolvedOut, entry.name),
        )
      }
    } catch (publishError) {
      for (const name of writtenNames) {
        fs.rmSync(path.join(resolvedOut, name), { force: true })
      }
      if (backupOutputDir !== null) {
        for (const name of priorOwnedNames) {
          fs.copyFileSync(
            path.join(backupOutputDir, name),
            path.join(resolvedOut, name),
          )
        }
      }
      throw publishError
    }
    return {
      status: 0,
      outputDir: resolvedOut,
      itemsByName: schemaItemsByName,
      registryIndex: staged.registryIndex,
      builtFileNames: builtEntries.map((entry) => entry.name),
    }
  } finally {
    if (tempRegistryDir !== null) {
      fs.rmSync(tempRegistryDir, { recursive: true, force: true })
    }
    if (stagingOutputDir !== null) {
      fs.rmSync(stagingOutputDir, { recursive: true, force: true })
    }
    if (backupOutputDir !== null) {
      fs.rmSync(backupOutputDir, { recursive: true, force: true })
    }
  }
}

function main() {
  const { syncOnly, noSync, outputDir, homepage } = parseBuildRegistryArgs(
    process.argv.slice(2),
  )
  if (syncOnly && noSync) {
    throw new Error("Cannot combine --sync-only and --no-sync")
  }
  if (homepage !== undefined && !noSync) {
    throw new Error("Flag --homepage is only supported with --no-sync.")
  }

  const envHomepage = noSync
    ? process.env.REGISTRY_HOMEPAGE?.trim() || undefined
    : undefined
  const effectiveHomepage = homepage ?? envHomepage
  const registryObj = assembleRegistryObject(
    effectiveHomepage !== undefined
      ? { homepage: effectiveHomepage }
      : undefined,
  )
  const serialized = serializeRegistry(registryObj)

  if (!noSync) {
    fs.writeFileSync(ROOT_REGISTRY_PATH, serialized, "utf8")
    syncRootLlmsTxt(registryObj, { siteUrl: null })
    if (syncOnly) {
      return
    }
  }

  const depPrefix = process.env.REGISTRY_DEP_PREFIX?.trim() || undefined
  const { status } = runRegistryBuild({
    serialized,
    outputDir,
    noSync,
    depPrefix,
  })
  if (status !== 0) {
    process.exitCode = status
    return
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main()
}

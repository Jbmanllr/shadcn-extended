import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { syncRootLlmsTxt } from "./lib/llms-catalog.mjs"
import {
  INTERNAL_GITHUB_PREFIX,
  REGISTRY_CORE_DIR,
  REGISTRY_DIR,
  REGISTRY_SHADCN_DIR,
  ROOT_DIR,
  ROOT_REGISTRY_PATH,
  walkFiles,
} from "./lib/registry-scan.mjs"

export { syncRootLlmsTxt }

const MANIFEST_CATEGORY_DIRS = Object.freeze([
  Object.freeze({
    category: "lib",
    dir: path.join(REGISTRY_CORE_DIR, "lib"),
  }),
  Object.freeze({
    category: "hooks",
    dir: path.join(REGISTRY_CORE_DIR, "hooks"),
  }),
  Object.freeze({
    category: "providers",
    dir: path.join(REGISTRY_CORE_DIR, "providers"),
  }),
  Object.freeze({
    category: "ui",
    dir: path.join(REGISTRY_SHADCN_DIR, "ui"),
  }),
  Object.freeze({
    category: "examples",
    dir: path.join(REGISTRY_SHADCN_DIR, "examples"),
  }),
])
const DEFAULT_REGISTRY_HOMEPAGE = "https://github.com/Jbmanllr/systheme"

export function discoverManifestPaths() {
  const manifestPaths = []
  for (const { category, dir } of MANIFEST_CATEGORY_DIRS) {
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

  const manifestPaths = options?.manifestEntries ?? discoverManifestPaths()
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
    $schema: "https://ui.shadcn.com/schema/registry.json",
    name: "systheme",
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
    assembledRegistry ?? assembleRegistryObject(),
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

const NAMESPACE_PREFIX_RE = /^@[a-z0-9][a-z0-9-]*$/i

function assertValidBuildDepPrefix(prefix) {
  if (typeof prefix !== "string" || prefix.length === 0) {
    throw new Error("REGISTRY_DEP_PREFIX must be a non-empty string.")
  }
  if (/[\s?#]/.test(prefix)) {
    throw new Error(
      `Invalid REGISTRY_DEP_PREFIX "${prefix}": whitespace, query strings ("?"), and fragments ("#") are not permitted.`,
    )
  }
  if (prefix.startsWith("http://") || prefix.startsWith("https://")) {
    let parsed
    try {
      parsed = new URL(prefix)
    } catch {
      throw new Error(
        `Invalid REGISTRY_DEP_PREFIX "${prefix}": expected a valid http(s) URL.`,
      )
    }
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      parsed.search !== "" ||
      parsed.hash !== ""
    ) {
      throw new Error(
        `Invalid REGISTRY_DEP_PREFIX "${prefix}": expected a clean http(s) URL without query or fragment.`,
      )
    }
    return prefix
  }
  if (prefix.startsWith("@")) {
    if (!NAMESPACE_PREFIX_RE.test(prefix)) {
      throw new Error(
        `Invalid REGISTRY_DEP_PREFIX "${prefix}": @namespace prefixes must match /^@[a-z0-9][a-z0-9-]*$/i.`,
      )
    }
    return prefix
  }
  if (
    (prefix.startsWith("/") && !prefix.startsWith("//")) ||
    prefix.startsWith("./")
  ) {
    return prefix
  }
  throw new Error(
    `Invalid REGISTRY_DEP_PREFIX "${prefix}": expected an http(s):// URL, @namespace, or "/" / "./" path prefix.`,
  )
}

export function rewriteDependency(dep, prefix) {
  assertValidBuildDepPrefix(prefix)
  if (!dep.startsWith(INTERNAL_GITHUB_PREFIX)) {
    return dep
  }
  const itemName = dep.slice(INTERNAL_GITHUB_PREFIX.length)
  const isUrlOrPath =
    prefix.startsWith("http://") ||
    prefix.startsWith("https://") ||
    prefix.startsWith("/") ||
    prefix.startsWith("./")
  const cleanPrefix = prefix.replace(/\/+$/, "")

  if (isUrlOrPath) {
    return `${cleanPrefix}/${itemName}.json`
  }

  return `${cleanPrefix}/${itemName}`
}

function rewriteItemRegistryDependencies(target, prefix) {
  if (!Array.isArray(target.registryDependencies)) {
    return false
  }
  const next = target.registryDependencies.map((dep) =>
    rewriteDependency(dep, prefix),
  )
  if (
    next.length === target.registryDependencies.length &&
    next.every((dep, idx) => dep === target.registryDependencies[idx])
  ) {
    return false
  }
  target.registryDependencies = next
  return true
}

export function rewriteBuiltOutput(outputDir, prefix) {
  assertValidBuildDepPrefix(prefix)
  const itemsByName = new Map()
  if (!fs.existsSync(outputDir)) {
    return itemsByName
  }

  const files = fs
    .readdirSync(outputDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))

  for (const entry of files) {
    const filePath = path.join(outputDir, entry.name)
    let json
    try {
      json = JSON.parse(fs.readFileSync(filePath, "utf8"))
    } catch {
      continue
    }
    if (!isShadcnRegistryObject(json)) {
      continue
    }
    let changed = rewriteItemRegistryDependencies(json, prefix)

    if (Array.isArray(json.items)) {
      for (const item of json.items) {
        if (rewriteItemRegistryDependencies(item, prefix)) {
          changed = true
        }
      }
    }

    if (changed) {
      fs.writeFileSync(filePath, `${JSON.stringify(json, null, 2)}\n`, "utf8")
    }

    if (
      entry.name !== "registry.json" &&
      json.$schema !== "https://ui.shadcn.com/schema/registry.json" &&
      !Array.isArray(json.items) &&
      typeof json.name === "string" &&
      json.name.length > 0
    ) {
      itemsByName.set(json.name, json)
    }
  }

  return itemsByName
}

const UNSAFE_OUTPUT_MARKER_FILES = new Set([
  "package.json",
  "components.json",
  "tsconfig.json",
  ".git",
])

const SHADCN_REGISTRY_SCHEMAS = new Set([
  "https://ui.shadcn.com/schema/registry-item.json",
  "https://ui.shadcn.com/schema/registry.json",
])

function isSameOrSubPath(candidate, parent) {
  const rel = path.relative(parent, candidate)
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))
}

function assertSafeOutputDir(outputDir) {
  const resolvedOut = path.resolve(outputDir)
  const resolvedRoot = path.resolve(ROOT_DIR)
  const resolvedRegistryDir = path.resolve(REGISTRY_DIR)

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

function isShadcnRegistryObject(parsed) {
  return (
    typeof parsed === "object" &&
    parsed !== null &&
    typeof parsed.$schema === "string" &&
    SHADCN_REGISTRY_SCHEMAS.has(parsed.$schema)
  )
}

function isShadcnRegistryJsonFile(filePath) {
  try {
    return isShadcnRegistryObject(JSON.parse(fs.readFileSync(filePath, "utf8")))
  } catch {
    return false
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

export function cleanStaleRegistryOutputs(outputDir) {
  const resolvedOut = assertSafeOutputDir(outputDir)
  fs.mkdirSync(resolvedOut, { recursive: true })
  const staleJsonEntries = fs
    .readdirSync(resolvedOut, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  const removed = []
  for (const entry of staleJsonEntries) {
    const fullPath = path.join(resolvedOut, entry.name)
    if (!isShadcnRegistryJsonFile(fullPath)) {
      continue
    }
    fs.rmSync(fullPath, { force: true })
    removed.push(entry.name)
  }
  return removed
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
  serialized,
  outputDir,
  noSync = false,
  depPrefix,
  runCommand = (command, args, options) => spawnSync(command, args, options),
}) {
  const resolvedOut = assertSafeOutputDir(outputDir)
  const trimmedPrefix = typeof depPrefix === "string" ? depPrefix.trim() : ""
  if (trimmedPrefix.length > 0) {
    assertValidBuildDepPrefix(trimmedPrefix)
  }

  let tempRegistryDir = null
  let stagingOutputDir = null
  let backupOutputDir = null
  let registryInputPath = "./registry.json"
  try {
    if (noSync) {
      tempRegistryDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "systheme-registry-input-"),
      )
      registryInputPath = path.join(tempRegistryDir, "registry.json")
      fs.writeFileSync(registryInputPath, serialized, "utf8")
    }

    stagingOutputDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "systheme-registry-output-"),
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
        cwd: ROOT_DIR,
        stdio: "inherit",
      },
    )
    if (result.error) {
      throw result.error
    }
    const status = result.status ?? 1
    if (status !== 0) {
      return status
    }

    if (trimmedPrefix.length > 0) {
      rewriteBuiltOutput(stagingOutputDir, trimmedPrefix)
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
        path.join(os.tmpdir(), "systheme-registry-backup-"),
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
    return 0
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
  if (depPrefix !== undefined) {
    assertValidBuildDepPrefix(depPrefix)
  }
  const exitStatus = runRegistryBuild({
    serialized,
    outputDir,
    noSync,
    depPrefix,
  })
  if (exitStatus !== 0) {
    process.exit(exitStatus)
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main()
}

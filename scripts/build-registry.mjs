import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  INTERNAL_GITHUB_PREFIX,
  REGISTRY_BASE_DIR,
  ROOT_DIR,
  ROOT_REGISTRY_PATH,
  walkFiles,
} from "./lib/registry-scan.mjs"

const CATEGORY_ORDER = ["lib", "hooks", "ui", "examples"]

export function discoverManifestPaths() {
  const manifestPaths = []
  for (const category of CATEGORY_ORDER) {
    const categoryDir = path.join(REGISTRY_BASE_DIR, category)
    if (!fs.existsSync(categoryDir)) {
      continue
    }
    const entries = walkFiles(categoryDir)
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

export function assembleRegistryObject() {
  const manifestPaths = discoverManifestPaths()
  const items = []
  const seenNames = new Map()

  for (const { fullPath } of manifestPaths) {
    const raw = fs.readFileSync(fullPath, "utf8")
    const item = JSON.parse(raw)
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
    name: "shadcn-extended",
    homepage: "https://github.com/Jbmanllr/shadcn-extended",
    items,
  }
}

export function serializeRegistry(registryObj) {
  return `${JSON.stringify(registryObj, null, 2)}\n`
}

export function rewriteDependency(dep, prefix) {
  if (!dep.startsWith(INTERNAL_GITHUB_PREFIX)) {
    return dep
  }
  const itemName = dep.slice(INTERNAL_GITHUB_PREFIX.length)
  const cleanPrefix = prefix.replace(/\/+$/, "")

  if (
    cleanPrefix.startsWith("http://") ||
    cleanPrefix.startsWith("https://") ||
    cleanPrefix.startsWith("/") ||
    cleanPrefix.startsWith("./")
  ) {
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

function rewriteBuiltOutput(outputDir, prefix) {
  if (!fs.existsSync(outputDir)) {
    return
  }

  const files = fs
    .readdirSync(outputDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))

  for (const entry of files) {
    const filePath = path.join(outputDir, entry.name)
    const json = JSON.parse(fs.readFileSync(filePath, "utf8"))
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
  }
}

export function cleanStaleRegistryOutputs(outputDir) {
  fs.mkdirSync(outputDir, { recursive: true })
  const staleJsonEntries = fs
    .readdirSync(outputDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  const removed = []
  for (const entry of staleJsonEntries) {
    fs.rmSync(path.join(outputDir, entry.name), { force: true })
    removed.push(entry.name)
  }
  return removed
}

export function parseBuildRegistryArgs(argv) {
  let syncOnly = false
  let noSync = false
  let outputDir = path.join(ROOT_DIR, "public", "r")

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--sync-only") {
      syncOnly = true
    } else if (arg === "--no-sync") {
      noSync = true
    } else if (arg === "--output" && argv[i + 1]) {
      outputDir = path.resolve(ROOT_DIR, argv[i + 1])
      i += 1
    }
  }

  return { syncOnly, noSync, outputDir }
}

export function runRegistryBuild({
  serialized,
  outputDir,
  noSync = false,
  runCommand = (command, args, options) => spawnSync(command, args, options),
}) {
  cleanStaleRegistryOutputs(outputDir)

  let tempRegistryDir = null
  let registryInputPath = "./registry.json"
  try {
    if (noSync) {
      tempRegistryDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "shadcn-extended-registry-input-"),
      )
      registryInputPath = path.join(tempRegistryDir, "registry.json")
      fs.writeFileSync(registryInputPath, serialized, "utf8")
    }

    const result = runCommand(
      "pnpm",
      ["exec", "shadcn", "build", registryInputPath, "--output", outputDir],
      {
        cwd: ROOT_DIR,
        stdio: "inherit",
      },
    )
    if (result.error) {
      throw result.error
    }
    return result.status ?? 1
  } finally {
    if (tempRegistryDir !== null) {
      fs.rmSync(tempRegistryDir, { recursive: true, force: true })
    }
  }
}

function main() {
  const { syncOnly, noSync, outputDir } = parseBuildRegistryArgs(
    process.argv.slice(2),
  )
  if (syncOnly && noSync) {
    throw new Error("Cannot combine --sync-only and --no-sync")
  }

  const registryObj = assembleRegistryObject()
  const serialized = serializeRegistry(registryObj)

  if (!noSync) {
    fs.writeFileSync(ROOT_REGISTRY_PATH, serialized, "utf8")
    if (syncOnly) {
      return
    }
  }

  const exitStatus = runRegistryBuild({ serialized, outputDir, noSync })
  if (exitStatus !== 0) {
    process.exit(exitStatus)
  }

  const depPrefix = process.env.REGISTRY_DEP_PREFIX?.trim()
  if (depPrefix) {
    rewriteBuiltOutput(outputDir, depPrefix)
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main()
}

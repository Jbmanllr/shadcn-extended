import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const registryBaseDir = path.join(rootDir, "registry", "base")
const rootRegistryPath = path.join(rootDir, "registry.json")
const CATEGORY_ORDER = ["lib", "hooks", "ui", "examples"]
const INTERNAL_GITHUB_PREFIX = "Jbmanllr/shadcn-extended/"

function collectManifestFiles(dirPath) {
  const results = []
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectManifestFiles(fullPath))
    } else if (entry.isFile() && entry.name.endsWith(".manifest.json")) {
      results.push(fullPath)
    }
  }
  return results
}

export function discoverManifestPaths() {
  const manifestPaths = []
  for (const category of CATEGORY_ORDER) {
    const categoryDir = path.join(registryBaseDir, category)
    if (!fs.existsSync(categoryDir)) {
      continue
    }
    const entries = collectManifestFiles(categoryDir).sort((a, b) => {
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
    let changed = false

    if (Array.isArray(json.registryDependencies)) {
      const next = json.registryDependencies.map((dep) =>
        rewriteDependency(dep, prefix),
      )
      if (JSON.stringify(next) !== JSON.stringify(json.registryDependencies)) {
        json.registryDependencies = next
        changed = true
      }
    }

    if (Array.isArray(json.items)) {
      for (const item of json.items) {
        if (Array.isArray(item.registryDependencies)) {
          const next = item.registryDependencies.map((dep) =>
            rewriteDependency(dep, prefix),
          )
          if (
            JSON.stringify(next) !== JSON.stringify(item.registryDependencies)
          ) {
            item.registryDependencies = next
            changed = true
          }
        }
      }
    }

    if (changed) {
      fs.writeFileSync(filePath, `${JSON.stringify(json, null, 2)}\n`, "utf8")
    }
  }
}

function parseArgs(argv) {
  let syncOnly = false
  let outputDir = path.join(rootDir, "public", "r")

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--sync-only") {
      syncOnly = true
    } else if (arg === "--output" && argv[i + 1]) {
      outputDir = path.resolve(rootDir, argv[i + 1])
      i += 1
    }
  }

  return { syncOnly, outputDir }
}

function main() {
  const { syncOnly, outputDir } = parseArgs(process.argv.slice(2))
  const registryObj = assembleRegistryObject()
  const serialized = serializeRegistry(registryObj)
  fs.writeFileSync(rootRegistryPath, serialized, "utf8")

  if (syncOnly) {
    return
  }

  fs.mkdirSync(outputDir, { recursive: true })
  const result = spawnSync(
    "pnpm",
    ["exec", "shadcn", "build", "./registry.json", "--output", outputDir],
    {
      cwd: rootDir,
      stdio: "inherit",
    },
  )

  if (result.status !== 0) {
    process.exit(result.status ?? 1)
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

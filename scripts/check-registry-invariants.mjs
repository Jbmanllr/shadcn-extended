import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  assembleRegistryObject,
  discoverManifestPaths,
  serializeRegistry,
} from "./build-registry.mjs"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const registryBaseDir = path.join(rootDir, "registry", "base")
const stockUiDir = path.join(rootDir, "src", "components", "ui")
const rootRegistryPath = path.join(rootDir, "registry.json")
const packageJsonPath = path.join(rootDir, "package.json")

const FORBIDDEN_PACKAGES = [
  "@radix-ui/",
  "vaul",
  "motion/react",
  "motion",
  "framer-motion",
  "cmdk",
]

const BARREL_FILENAMES = new Set([
  "index.ts",
  "index.tsx",
  "index.js",
  "index.jsx",
  "index.mjs",
  "index.cjs",
])

const RESERVED_STOCK_FILENAMES = new Set(["utils.ts", "utils.tsx"])

function walkFiles(dir) {
  if (!fs.existsSync(dir)) {
    return []
  }
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath))
    } else if (entry.isFile()) {
      results.push(fullPath)
    }
  }
  return results
}

function isForbiddenSpecifier(specifier) {
  return FORBIDDEN_PACKAGES.some((pkg) =>
    pkg.endsWith("/")
      ? specifier.startsWith(pkg)
      : specifier === pkg || specifier.startsWith(`${pkg}/`),
  )
}

function extractImportSpecifiers(source) {
  const specifiers = []
  const staticRe =
    /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/gm
  const dynamicRe = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g

  for (const match of source.matchAll(staticRe)) {
    if (match[1]) {
      specifiers.push(match[1])
    }
  }
  for (const match of source.matchAll(dynamicRe)) {
    if (match[1]) {
      specifiers.push(match[1])
    }
  }
  return specifiers
}

function main() {
  const errors = []

  // 1. Check root package.json for forbidden dependencies.
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))
  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
  ]) {
    const deps = pkg[section] ?? {}
    for (const depName of Object.keys(deps)) {
      if (isForbiddenSpecifier(depName)) {
        errors.push(
          `Forbidden dependency "${depName}" in package.json (${section})`,
        )
      }
    }
  }

  // 2. Collect stock shadcn/ui primitive basenames for collision checks.
  const stockBasenames = new Set(RESERVED_STOCK_FILENAMES)
  if (fs.existsSync(stockUiDir)) {
    for (const entry of fs.readdirSync(stockUiDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        stockBasenames.add(entry.name)
      }
    }
  }

  // 3. Scan authored files under registry/base/.
  const registryFiles = walkFiles(registryBaseDir)
  for (const filePath of registryFiles) {
    const relPath = path.relative(rootDir, filePath)
    const baseName = path.basename(filePath)

    if (BARREL_FILENAMES.has(baseName)) {
      errors.push(`Barrel file forbidden under registry/base/: ${relPath}`)
    }

    if (/\.(ts|tsx|js|jsx|mjs)$/.test(baseName)) {
      if (stockBasenames.has(baseName)) {
        errors.push(
          `Authored file collides with stock shadcn/ui filename "${baseName}": ${relPath}`,
        )
      }

      const content = fs.readFileSync(filePath, "utf8")
      const specifiers = extractImportSpecifiers(content)
      for (const spec of specifiers) {
        if (isForbiddenSpecifier(spec)) {
          errors.push(`Forbidden import "${spec}" in ${relPath}`)
        }
        if (spec === "@base-ui/react") {
          errors.push(
            `Root "@base-ui/react" barrel import forbidden (use subpath imports like "@base-ui/react/dialog"): ${relPath}`,
          )
        }
      }
    }
  }

  // 4. Validate per-item manifests.
  const manifestEntries = discoverManifestPaths()
  if (manifestEntries.length === 0) {
    errors.push("No per-item *.manifest.json files found under registry/base/")
  }

  for (const { fullPath } of manifestEntries) {
    const relManifest = path.relative(rootDir, fullPath)
    const item = JSON.parse(fs.readFileSync(fullPath, "utf8"))

    if (item.type === "registry:example") {
      errors.push(
        `Manifest "${item.name}" uses forbidden type "registry:example" (use "registry:component"): ${relManifest}`,
      )
    }

    for (const depField of ["dependencies", "devDependencies"]) {
      for (const dep of item[depField] ?? []) {
        if (isForbiddenSpecifier(dep)) {
          errors.push(
            `Forbidden package "${dep}" in ${relManifest} (${depField})`,
          )
        }
      }
    }

    for (const regDep of item.registryDependencies ?? []) {
      if (regDep.startsWith("./") || regDep.startsWith("../")) {
        errors.push(
          `Relative registryDependency "${regDep}" is forbidden in ${relManifest}`,
        )
      }
    }

    for (const file of item.files ?? []) {
      const targetFullPath = path.join(rootDir, file.path)
      if (!fs.existsSync(targetFullPath)) {
        errors.push(
          `Manifest ${relManifest} references missing file: ${file.path}`,
        )
      }

      if (/\.(ts|tsx)$/.test(file.path)) {
        if (file.type === "registry:file" || file.type === "registry:item") {
          errors.push(
            `Forbidden type "${file.type}" on TypeScript/React file "${file.path}" in ${relManifest}`,
          )
        }
      }

      const fileBase = path.basename(file.path)
      if (BARREL_FILENAMES.has(fileBase)) {
        errors.push(
          `Manifest ${relManifest} emits forbidden barrel file: ${file.path}`,
        )
      }
      if (stockBasenames.has(fileBase)) {
        errors.push(
          `Manifest ${relManifest} collides with stock primitive filename "${fileBase}": ${file.path}`,
        )
      }
    }
  }

  // 5. Verify root registry.json matches deterministic assembly.
  const expected = serializeRegistry(assembleRegistryObject())
  if (!fs.existsSync(rootRegistryPath)) {
    errors.push(
      "Missing root registry.json (run `pnpm registry:sync` to generate)",
    )
  } else {
    const actual = fs.readFileSync(rootRegistryPath, "utf8")
    if (actual !== expected) {
      errors.push(
        "Root registry.json is out of sync with per-item manifests (run `pnpm registry:sync`)",
      )
    }
  }

  if (errors.length > 0) {
    console.error("Registry invariant check failed:\n")
    for (const err of errors) {
      console.error(`  - ${err}`)
    }
    process.exit(1)
  }

  console.log(
    `Registry invariants passed (${manifestEntries.length} item manifest(s) verified).`,
  )
}

main()

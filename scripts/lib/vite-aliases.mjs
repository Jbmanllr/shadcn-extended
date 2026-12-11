import fs from "node:fs"
import path from "node:path"

import { ROOT_DIR } from "./registry-scan.mjs"

const EXTENSIONS = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".css"]

function loadAliasRootsFromTsconfig(rootDir = ROOT_DIR) {
  const tsconfigPath = path.resolve(rootDir, "tsconfig.json")
  const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, "utf8"))
  const paths = tsconfig.compilerOptions?.paths ?? {}

  return Object.entries(paths)
    .filter(([pattern]) => pattern.endsWith("*"))
    .map(([pattern, targets]) =>
      Object.freeze({
        prefix: pattern.slice(0, -1),
        directories: Object.freeze(
          targets.map((target) =>
            path.resolve(
              rootDir,
              target.endsWith("/*")
                ? target.slice(0, -2)
                : target.replace(/\*$/, ""),
            ),
          ),
        ),
      }),
    )
    .sort((a, b) => b.prefix.length - a.prefix.length)
}

export const ALIAS_ROOTS = Object.freeze(loadAliasRootsFromTsconfig())

export const ROLLDOWN_CODE_SPLITTING_GROUPS = Object.freeze([
  Object.freeze({ name: "vendor-base-ui", test: /node_modules\/@base-ui\// }),
  Object.freeze({
    name: "vendor-date",
    test: /node_modules\/(date-fns|react-day-picker)\//,
  }),
  Object.freeze({ name: "vendor-icons", test: /node_modules\/lucide-react\// }),
  Object.freeze({
    name: "vendor-react",
    test: /node_modules\/(react|react-dom)\//,
  }),
  Object.freeze({
    name: "registry-foundation",
    test: /registry\/(?:core\/(?:providers|hooks\/(?!navigation\/)|lib\/(?!(?:navigation|pickers)\/))|shadcn\/(?:ui\/foundation|examples\/layout)\/)/,
  }),
  Object.freeze({
    name: "registry-overlays-menus",
    test: /registry\/shadcn\/(?:ui|examples)\/(?:overlays|menus)\//,
  }),
  Object.freeze({
    name: "registry-navigation",
    test: /registry\/(?:core\/(?:lib|hooks)|shadcn\/(?:ui|examples))\/navigation\//,
  }),
  Object.freeze({
    name: "registry-pickers",
    test: /registry\/(?:core\/lib|shadcn\/(?:ui|examples))\/pickers\//,
  }),
])

function resolveInDirectories(subpath, directories) {
  for (const dir of directories) {
    for (const ext of EXTENSIONS) {
      const candidate = path.join(dir, `${subpath}${ext}`)
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate
      }
    }
  }
  return null
}

export function registryAliasPlugin(options = {}) {
  const prependDirectories = options?.prependDirectories ?? {}
  const roots = ALIAS_ROOTS.map((mapping) => {
    const prepended = prependDirectories[mapping.prefix]
    const directories =
      Array.isArray(prepended) && prepended.length > 0
        ? [...prepended.map((dir) => path.resolve(dir)), ...mapping.directories]
        : [...mapping.directories]

    return {
      prefix: mapping.prefix,
      directories,
    }
  })

  return {
    name: "systheme-registry-alias",
    enforce: "pre",
    resolveId(source) {
      for (const mapping of roots) {
        if (source.startsWith(mapping.prefix)) {
          const subpath = source.slice(mapping.prefix.length)
          const resolved = resolveInDirectories(subpath, mapping.directories)
          if (resolved) {
            return resolved
          }
        }
      }
      return null
    },
  }
}

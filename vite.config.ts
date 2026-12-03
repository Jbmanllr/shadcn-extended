import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export const ALIAS_ROOTS: ReadonlyArray<{
  prefix: string
  directories: readonly string[]
}> = [
  {
    prefix: "@/components/ui/",
    directories: [
      path.resolve(rootDir, "src/components/ui"),
      path.resolve(rootDir, "registry/base/ui/foundation"),
      path.resolve(rootDir, "registry/base/ui/overlays"),
      path.resolve(rootDir, "registry/base/ui/menus"),
      path.resolve(rootDir, "registry/base/ui/pickers"),
      path.resolve(rootDir, "registry/base/ui/navigation"),
    ],
  },
  {
    prefix: "@/lib/",
    directories: [
      path.resolve(rootDir, "src/lib"),
      path.resolve(rootDir, "registry/base/lib"),
      path.resolve(rootDir, "registry/base/lib/navigation"),
    ],
  },
  {
    prefix: "@/hooks/",
    directories: [
      path.resolve(rootDir, "src/hooks"),
      path.resolve(rootDir, "registry/base/hooks"),
    ],
  },
  {
    prefix: "@/",
    directories: [path.resolve(rootDir, "src")],
  },
]

const EXTENSIONS = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".css"]

function resolveInDirectories(
  subpath: string,
  directories: readonly string[],
): string | null {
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

export function registryAliasPlugin(): Plugin {
  return {
    name: "shadcn-extended-registry-alias",
    enforce: "pre",
    resolveId(source) {
      for (const mapping of ALIAS_ROOTS) {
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

export default defineConfig({
  plugins: [registryAliasPlugin(), react(), tailwindcss()],
})

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

const rootDir = path.dirname(fileURLToPath(import.meta.url))

interface TsconfigPathsShape {
  readonly compilerOptions?: {
    readonly paths?: Record<string, readonly string[]>
  }
}

function loadAliasRootsFromTsconfig(): ReadonlyArray<{
  readonly prefix: string
  readonly directories: readonly string[]
}> {
  const tsconfigPath = path.resolve(rootDir, "tsconfig.json")
  const tsconfig = JSON.parse(
    fs.readFileSync(tsconfigPath, "utf8"),
  ) as TsconfigPathsShape
  const paths = tsconfig.compilerOptions?.paths ?? {}

  return Object.entries(paths)
    .filter(([pattern]) => pattern.endsWith("*"))
    .map(([pattern, targets]) => ({
      prefix: pattern.slice(0, -1),
      directories: targets.map((target) =>
        path.resolve(
          rootDir,
          target.endsWith("/*")
            ? target.slice(0, -2)
            : target.replace(/\*$/, ""),
        ),
      ),
    }))
    .sort((a, b) => b.prefix.length - a.prefix.length)
}

export const ALIAS_ROOTS: ReadonlyArray<{
  readonly prefix: string
  readonly directories: readonly string[]
}> = loadAliasRootsFromTsconfig()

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
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "vendor-base-ui", test: /node_modules\/@base-ui\// },
            {
              name: "vendor-date",
              test: /node_modules\/(date-fns|react-day-picker)\//,
            },
            { name: "vendor-icons", test: /node_modules\/lucide-react\// },
            {
              name: "vendor-react",
              test: /node_modules\/(react|react-dom)\//,
            },
            {
              name: "registry-foundation",
              test: /registry\/base\/(ui\/foundation|hooks|lib\/(?!(?:navigation|pickers)\/))/,
            },
            {
              name: "registry-overlays-menus",
              test: /registry\/base\/(ui|examples)\/(overlays|menus)\//,
            },
            {
              name: "registry-navigation",
              test: /registry\/base\/(ui|lib|examples)\/navigation\//,
            },
            {
              name: "registry-pickers",
              test: /registry\/base\/(ui|lib|examples)\/pickers\//,
            },
          ],
        },
      },
    },
  },
})

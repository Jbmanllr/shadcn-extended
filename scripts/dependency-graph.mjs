import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import {
  SOURCE_EXTENSIONS_RE,
  detectDependencyCycles,
  extractImportSpecifiers,
  parseSourceFile,
  toPosixPath,
  walkFiles,
} from "./lib/registry-scan.mjs"

const root = process.cwd()
const tracked = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { encoding: "utf8" },
).split("\0")
const files = [
  ...new Set([
    ...tracked,
    ...walkFiles("apps/docs/src/.generated").map(toPosixPath),
  ]),
]
  .filter(
    (name) =>
      !name.startsWith(".") &&
      SOURCE_EXTENSIONS_RE.test(name) &&
      fs.lstatSync(name, { throwIfNoEntry: false })?.isFile(),
  )
  .sort()

function moduleResolver(configFile) {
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
  // Follow the workspace package to source even before it has been built.
  const options = {
    ...config.options,
    paths: {
      ...config.options.paths,
      "@shadcn-extended/time/*": [path.resolve("packages/time/src/*")],
    },
  }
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

// Preview routes load executable recipes lazily. The source viewer's
// separate ?raw glob only reads text and cannot introduce an import cycle.
function lazyImports(source) {
  const matches = []
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      node.expression.getText(source) === "import.meta.glob"
    ) {
      const pattern = path.posix.join(
        path.posix.dirname(source.fileName),
        node.arguments[0].text,
      )
      matches.push(
        ...files.filter((file) => path.posix.matchesGlob(file, pattern)),
      )
    }
    ts.forEachChild(node, visit)
  }
  if (source.text.includes("import.meta.glob")) visit(source)
  return matches
}

const resolveRoot = moduleResolver("tsconfig.json")
const resolveDocs = moduleResolver("apps/docs/tsconfig.json")
const graph = new Map()
for (const name of files) {
  const file = path.resolve(name)
  const resolve = name.startsWith("apps/docs/") ? resolveDocs : resolveRoot
  const source = parseSourceFile(fs.readFileSync(file, "utf8"), name)
  const imports = extractImportSpecifiers(source).map((spec) =>
    resolve(file, spec),
  )
  graph.set(name, [...new Set([...imports, ...lazyImports(source)])])
}
const errors = detectDependencyCycles(graph, "workspace imports")
process.stdout.write(
  JSON.stringify({ imports: Object.fromEntries(graph) }, null, 2) + "\n",
)
if (errors.length > 0) {
  console.error(errors.join("\n"))
  process.exitCode = 1
}

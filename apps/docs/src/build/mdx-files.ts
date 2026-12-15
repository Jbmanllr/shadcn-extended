import fs from "node:fs"
import path from "node:path"

export function mdxRelativePaths(rootDir: string): string[] {
  if (!fs.existsSync(rootDir)) return []

  // Recursive readdir also descends through symlinks outside the docs tree.
  const paths: string[] = []
  function visit(dir: string, prefix: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        visit(path.join(dir, entry.name), prefix + entry.name + "/")
      } else if (entry.isFile() && entry.name.endsWith(".mdx")) {
        paths.push(prefix + entry.name)
      }
    }
  }

  visit(rootDir, "")
  return paths.sort((a, b) => a.localeCompare(b, "en"))
}

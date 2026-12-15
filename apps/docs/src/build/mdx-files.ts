import fs from "node:fs"
import path from "node:path"

export function mdxRelativePaths(rootDir: string): string[] {
  if (!fs.existsSync(rootDir)) return []

  return fs
    .readdirSync(rootDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".mdx"))
    .map((entry) =>
      path
        .relative(rootDir, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
    )
    .sort((a, b) => a.localeCompare(b, "en"))
}

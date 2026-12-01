import fs from "node:fs"
import path from "node:path"

export function walkFiles(dir) {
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

export function extractImportSpecifiers(source) {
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

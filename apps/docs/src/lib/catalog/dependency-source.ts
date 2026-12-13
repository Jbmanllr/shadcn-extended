import type { RegistrySourceFile } from "../../.generated/sources"
import { formatRegistryCssTree } from "./installation"

type DependencyFile = Pick<RegistrySourceFile, "path" | "target" | "content">

export interface DependencySource {
  readonly files: readonly DependencyFile[]
  readonly css: string
}

const sources = new Map<string, Promise<DependencySource>>()

function readFile(file: unknown): DependencyFile {
  if (
    !file ||
    typeof file !== "object" ||
    !("path" in file) ||
    typeof file.path !== "string" ||
    !("content" in file) ||
    typeof file.content !== "string"
  ) {
    throw new Error("Invalid registry source file.")
  }
  const target = "target" in file ? file.target : undefined
  if (target !== undefined && typeof target !== "string") {
    throw new Error("Invalid registry source target.")
  }
  return { path: file.path, content: file.content, target }
}

async function fetchSource(name: string): Promise<DependencySource> {
  const response = await fetch(`/r/${name}.json`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const item: unknown = await response.json()
  if (
    !item ||
    typeof item !== "object" ||
    !("name" in item) ||
    item.name !== name
  ) {
    throw new Error(`Expected registry item "${name}".`)
  }
  const styles = "css" in item ? item.css : undefined
  const css = formatRegistryCssTree(styles)
  // The registry omits files for a style-only dependency.
  const files = "files" in item ? item.files : undefined
  if (files === undefined && css) return { files: [], css }
  if (!Array.isArray(files) || (files.length === 0 && !css)) {
    throw new Error(`Invalid registry files for "${name}".`)
  }
  return { files: files.map(readFile), css }
}

export function loadDependencySource(name: string): Promise<DependencySource> {
  const cached = sources.get(name)
  if (cached) return cached
  const pending = fetchSource(name).catch((error: unknown) => {
    sources.delete(name)
    throw error
  })
  sources.set(name, pending)
  return pending
}

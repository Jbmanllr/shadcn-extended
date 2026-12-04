import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assembleRegistryObject } from "../../scripts/build-registry.mjs"

let cachedRegistryMap: ReadonlyMap<string, Record<string, unknown>> | null =
  null

export function getAssembledRegistryMap(): ReadonlyMap<
  string,
  Record<string, unknown>
> {
  if (cachedRegistryMap === null) {
    const registry = assembleRegistryObject()
    const map = new Map<string, Record<string, unknown>>()
    for (const item of registry.items) {
      if (typeof item.name === "string") {
        map.set(item.name, item)
      }
    }
    cachedRegistryMap = map
  }
  return cachedRegistryMap
}

export function withTempDir<T>(
  prefix: string,
  fn: (dir: string) => Promise<T>,
): Promise<T>
export function withTempDir<T>(prefix: string, fn: (dir: string) => T): T
export function withTempDir<T>(
  prefix: string,
  fn: (dir: string) => T | Promise<T>,
): T | Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  const cleanup = () => {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  try {
    const result = fn(dir)
    if (result instanceof Promise) {
      return result.finally(cleanup)
    }
    cleanup()
    return result
  } catch (error) {
    cleanup()
    throw error
  }
}

import fs from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"

import { REGISTRY_SOURCES } from "../../../src/.generated/sources"
import { loadDependencySource } from "../../../src/lib/catalog/dependency-source"
import { formatRegistryCssTree } from "../../../src/lib/catalog/installation"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("manual installation sources", () => {
  it("reads every published item in the same order and format as the MDX source catalog", async () => {
    vi.stubGlobal("fetch", async (path: string) => {
      const file = new URL(`../../../public${path}`, import.meta.url)
      return new Response(fs.readFileSync(file, "utf8"))
    })
    for (const [name, source] of Object.entries(REGISTRY_SOURCES)) {
      const item = await loadDependencySource(name)
      expect(item.files, name).toEqual(
        source.files.map(({ path, target, content }) => ({
          path,
          target,
          content,
        })),
      )
      expect(item.css, name).toBe(formatRegistryCssTree(source.css))
    }
  })

  it("shares pending reads, keeps successful responses and retries failed or malformed data", async () => {
    const name = "fixture"
    const file = { path: "demo.tsx", content: "export const example = 1" }
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(Response.json({ name: "other", files: [file] }))
      .mockResolvedValueOnce(
        Response.json({ name, files: [{ path: "missing.tsx" }] }),
      )
      .mockResolvedValueOnce(Response.json({ name, files: [], css: {} }))
      .mockResolvedValueOnce(Response.json({ name, files: [file] }))
    vi.stubGlobal("fetch", request)

    await expect(loadDependencySource(name)).rejects.toThrow("503")
    await expect(loadDependencySource(name)).rejects.toThrow()
    await expect(loadDependencySource(name)).rejects.toThrow()
    await expect(loadDependencySource(name)).rejects.toThrow()
    const first = loadDependencySource(name)
    const second = loadDependencySource(name)
    expect(await first).toEqual({ files: [file], css: "" })
    expect(await second).toEqual(await first)
    expect(await loadDependencySource(name)).toEqual(await first)
    expect(request).toHaveBeenCalledTimes(5)
  })
})

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  cleanStaleRegistryOutputs,
  rewriteDependency,
} from "../../../scripts/build-registry.mjs"

describe("build-registry REGISTRY_DEP_PREFIX rewriting", () => {
  it("rewrites internal GitHub dependencies for loopback CI and HTTPS URLs", () => {
    expect(
      rewriteDependency(
        "Jbmanllr/shadcn-extended/responsive-engine",
        "http://127.0.0.1:4123/r",
      ),
    ).toBe("http://127.0.0.1:4123/r/responsive-engine.json")

    expect(
      rewriteDependency(
        "Jbmanllr/shadcn-extended/responsive-overlay",
        "https://preview.shadcn-extended.dev/r/",
      ),
    ).toBe("https://preview.shadcn-extended.dev/r/responsive-overlay.json")
  })

  it("rewrites internal GitHub dependencies to canonical @namespace addresses", () => {
    expect(
      rewriteDependency(
        "Jbmanllr/shadcn-extended/responsive-engine",
        "@shadcn-extended",
      ),
    ).toBe("@shadcn-extended/responsive-engine")
  })

  it("leaves official bare shadcn registry dependencies untouched", () => {
    expect(rewriteDependency("dialog", "http://127.0.0.1:4123/r")).toBe(
      "dialog",
    )
    expect(rewriteDependency("drawer", "@shadcn-extended")).toBe("drawer")
  })
})

describe("build-registry stale output cleanup", () => {
  it("deterministically removes stale .json files in outputDir while preserving non-json files and creating missing directories", () => {
    const tmpBase = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-build-clean-"),
    )
    try {
      const missingOut = path.join(tmpBase, "nested", "r")
      expect(cleanStaleRegistryOutputs(missingOut)).toEqual([])
      expect(fs.existsSync(missingOut)).toBe(true)

      fs.writeFileSync(
        path.join(missingOut, "stale-item-b.json"),
        '{"name":"stale-item-b"}\n',
        "utf8",
      )
      fs.writeFileSync(
        path.join(missingOut, "stale-item-a.json"),
        '{"name":"stale-item-a"}\n',
        "utf8",
      )
      fs.writeFileSync(path.join(missingOut, ".gitkeep"), "", "utf8")
      fs.mkdirSync(path.join(missingOut, "subdir.json"), { recursive: true })

      const removed = cleanStaleRegistryOutputs(missingOut)
      expect(removed).toEqual(["stale-item-a.json", "stale-item-b.json"])
      expect(fs.existsSync(path.join(missingOut, "stale-item-a.json"))).toBe(
        false,
      )
      expect(fs.existsSync(path.join(missingOut, "stale-item-b.json"))).toBe(
        false,
      )
      expect(fs.existsSync(path.join(missingOut, ".gitkeep"))).toBe(true)
      expect(fs.existsSync(path.join(missingOut, "subdir.json"))).toBe(true)
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true })
    }
  })
})

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { withTempDir } from "../../setup/registry-test-helpers"
import {
  assembleRegistryObject,
  cleanStaleRegistryOutputs,
  parseBuildRegistryArgs,
  rewriteBuiltOutput,
  rewriteDependency,
  runRegistryBuild,
  serializeRegistry,
} from "../../../scripts/build-registry.mjs"
import {
  ROOT_DIR,
  ROOT_REGISTRY_PATH,
} from "../../../scripts/lib/registry-scan.mjs"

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
  it("deterministically removes stale registry .json files in outputDir while preserving non-registry json, non-json files, and creating missing directories", () => {
    withTempDir("shadcn-extended-build-clean-", (tmpBase) => {
      const missingOut = path.join(tmpBase, "nested", "r")
      expect(cleanStaleRegistryOutputs(missingOut)).toEqual([])
      expect(fs.existsSync(missingOut)).toBe(true)

      fs.writeFileSync(
        path.join(missingOut, "stale-item-b.json"),
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"stale-item-b"}\n',
        "utf8",
      )
      fs.writeFileSync(
        path.join(missingOut, "stale-item-a.json"),
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"stale-item-a"}\n',
        "utf8",
      )
      fs.writeFileSync(
        path.join(missingOut, "registry.json"),
        '{"$schema":"https://ui.shadcn.com/schema/registry.json","name":"shadcn-extended","items":[]}\n',
        "utf8",
      )
      fs.writeFileSync(
        path.join(missingOut, "unrelated.json"),
        '{"hello":"world"}\n',
        "utf8",
      )
      fs.writeFileSync(path.join(missingOut, ".gitkeep"), "", "utf8")
      fs.mkdirSync(path.join(missingOut, "subdir.json"), { recursive: true })

      const removed = cleanStaleRegistryOutputs(missingOut)
      expect(removed).toEqual([
        "registry.json",
        "stale-item-a.json",
        "stale-item-b.json",
      ])
      expect(fs.existsSync(path.join(missingOut, "stale-item-a.json"))).toBe(
        false,
      )
      expect(fs.existsSync(path.join(missingOut, "stale-item-b.json"))).toBe(
        false,
      )
      expect(fs.existsSync(path.join(missingOut, "unrelated.json"))).toBe(true)
      expect(fs.existsSync(path.join(missingOut, ".gitkeep"))).toBe(true)
      expect(fs.existsSync(path.join(missingOut, "subdir.json"))).toBe(true)
    })
  })

  it("refuses to clean repository root, registry/, or any directory containing project files", () => {
    expect(() => cleanStaleRegistryOutputs(ROOT_DIR)).toThrow(/unsafe/i)
    expect(() =>
      cleanStaleRegistryOutputs(path.join(ROOT_DIR, "registry")),
    ).toThrow(/unsafe/i)
    expect(() =>
      cleanStaleRegistryOutputs(path.join(ROOT_DIR, "registry", "core")),
    ).toThrow(/unsafe/i)
    expect(() =>
      cleanStaleRegistryOutputs(path.join(ROOT_DIR, "registry", "shadcn")),
    ).toThrow(/unsafe/i)

    withTempDir("shadcn-extended-build-unsafe-", (tmpBase) => {
      fs.writeFileSync(
        path.join(tmpBase, "package.json"),
        '{"name":"demo"}\n',
        "utf8",
      )
      expect(() => cleanStaleRegistryOutputs(tmpBase)).toThrow(/unsafe/i)
      expect(fs.existsSync(path.join(tmpBase, "package.json"))).toBe(true)
    })
  })
})

describe("build-registry CLI args and --no-sync mode", () => {
  it("parses --sync-only, --no-sync, and --output flags and rejects malformed or unknown flags", () => {
    expect(parseBuildRegistryArgs([])).toEqual({
      syncOnly: false,
      noSync: false,
      outputDir: path.join(ROOT_DIR, "public", "r"),
    })
    expect(parseBuildRegistryArgs(["--sync-only"])).toMatchObject({
      syncOnly: true,
      noSync: false,
    })
    expect(
      parseBuildRegistryArgs(["--no-sync", "--output", "/tmp/custom-r"]),
    ).toEqual({
      syncOnly: false,
      noSync: true,
      outputDir: path.resolve(ROOT_DIR, "/tmp/custom-r"),
    })
    expect(
      parseBuildRegistryArgs(["--no-sync", "--output=/tmp/custom-eq"]),
    ).toEqual({
      syncOnly: false,
      noSync: true,
      outputDir: path.resolve(ROOT_DIR, "/tmp/custom-eq"),
    })
    expect(() => parseBuildRegistryArgs(["--output"])).toThrow(/--output/i)
    expect(() => parseBuildRegistryArgs(["--output", "--no-sync"])).toThrow(
      /--output/i,
    )
    expect(() => parseBuildRegistryArgs(["--unknown-flag"])).toThrow(/unknown/i)
  })

  it("preserves existing built outputs when shadcn build fails", () => {
    withTempDir("shadcn-extended-atomic-fail-", (tmpOut) => {
      const existingFile = path.join(tmpOut, "existing.json")
      fs.writeFileSync(
        existingFile,
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"existing"}\n',
        "utf8",
      )

      const exitStatus = runRegistryBuild({
        serialized: '{"items":[]}\n',
        outputDir: tmpOut,
        noSync: true,
        runCommand: () => ({ status: 1 }),
      })

      expect(exitStatus).toBe(1)
      expect(fs.existsSync(existingFile)).toBe(true)
    })
  })

  it(
    "builds flat registry outputs with --no-sync without modifying root registry.json",
    { timeout: 30_000 },
    () => {
      withTempDir("shadcn-extended-no-sync-", (tmpOut) => {
        const beforeStat = fs.statSync(ROOT_REGISTRY_PATH)
        const beforeContent = fs.readFileSync(ROOT_REGISTRY_PATH, "utf8")

        const result = spawnSync(
          process.execPath,
          ["scripts/build-registry.mjs", "--no-sync", "--output", tmpOut],
          {
            cwd: ROOT_DIR,
            encoding: "utf8",
          },
        )
        expect(result.status, result.stderr).toBe(0)
        expect(fs.existsSync(path.join(tmpOut, "scroll-progress.json"))).toBe(
          true,
        )

        const afterStat = fs.statSync(ROOT_REGISTRY_PATH)
        const afterContent = fs.readFileSync(ROOT_REGISTRY_PATH, "utf8")
        expect(afterStat.mtimeMs).toBe(beforeStat.mtimeMs)
        expect(afterContent).toBe(beforeContent)
      })
    },
  )

  it("removes the temporary --no-sync registry directory even when shadcn build exits non-zero or throws", () => {
    withTempDir("shadcn-extended-no-sync-fail-", (tmpOut) => {
      let capturedInputDir: string | null = null
      const exitStatus = runRegistryBuild({
        serialized: '{"items":[]}\n',
        outputDir: tmpOut,
        noSync: true,
        runCommand: (_command, args) => {
          const inputPath = args[3]
          expect(typeof inputPath).toBe("string")
          capturedInputDir = path.dirname(String(inputPath))
          expect(fs.existsSync(String(inputPath))).toBe(true)
          return { status: 2 }
        },
      })
      expect(exitStatus).toBe(2)
      expect(capturedInputDir).not.toBeNull()
      expect(fs.existsSync(capturedInputDir ?? "")).toBe(false)

      let capturedThrowDir: string | null = null
      expect(() =>
        runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          runCommand: (_command, args) => {
            capturedThrowDir = path.dirname(String(args[3]))
            expect(fs.existsSync(String(args[3]))).toBe(true)
            return { status: null, error: new Error("spawn EACCES") }
          },
        }),
      ).toThrow(/spawn EACCES/)
      expect(capturedThrowDir).not.toBeNull()
      expect(fs.existsSync(capturedThrowDir ?? "")).toBe(false)
    })
  })
})

describe("build-registry rewriteBuiltOutput and homepage assembly", () => {
  it("rewrites built output once and returns Map<string, BuiltRegistryItem> excluding registry.json", () => {
    expect(
      rewriteBuiltOutput("/tmp/does-not-exist-shadcn-r", "https://x.test/r"),
    ).toEqual(new Map())

    withTempDir("shadcn-extended-rewrite-map-", (tmpOut) => {
      const alphaPath = path.join(tmpOut, "alpha.json")
      const betaPath = path.join(tmpOut, "beta.json")
      const indexPath = path.join(tmpOut, "registry.json")

      fs.writeFileSync(
        alphaPath,
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "alpha",
          type: "registry:ui",
          registryDependencies: ["dialog", "Jbmanllr/shadcn-extended/beta"],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(
        betaPath,
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "beta",
          type: "registry:lib",
          registryDependencies: [],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(
        indexPath,
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry.json",
          name: "shadcn-extended",
          homepage: "https://docs.example.com",
          items: [
            {
              name: "alpha",
              registryDependencies: ["dialog", "Jbmanllr/shadcn-extended/beta"],
            },
          ],
        }),
        "utf8",
      )

      const itemMap = rewriteBuiltOutput(tmpOut, "https://docs.example.com/r")
      expect(itemMap).toBeInstanceOf(Map)
      expect([...itemMap.keys()].sort()).toEqual(["alpha", "beta"])
      expect(itemMap.has("registry")).toBe(false)
      expect(itemMap.get("alpha")?.registryDependencies).toEqual([
        "dialog",
        "https://docs.example.com/r/beta.json",
      ])

      const diskAlpha = JSON.parse(fs.readFileSync(alphaPath, "utf8"))
      expect(diskAlpha.registryDependencies).toEqual([
        "dialog",
        "https://docs.example.com/r/beta.json",
      ])
      const diskIndex = JSON.parse(fs.readFileSync(indexPath, "utf8"))
      expect(diskIndex.items[0].registryDependencies).toEqual([
        "dialog",
        "https://docs.example.com/r/beta.json",
      ])
    })
  })

  it("keeps zero-arg assembleRegistryObject byte-identical to default GitHub homepage while allowing custom homepage", () => {
    const defaultRegistry = assembleRegistryObject()
    expect(defaultRegistry.homepage).toBe(
      "https://github.com/Jbmanllr/shadcn-extended",
    )
    expect(serializeRegistry(defaultRegistry)).toBe(
      serializeRegistry(
        assembleRegistryObject({
          homepage: "https://github.com/Jbmanllr/shadcn-extended",
        }),
      ),
    )

    const checkedInRaw = fs.readFileSync(ROOT_REGISTRY_PATH, "utf8")
    expect(serializeRegistry(JSON.parse(checkedInRaw))).toBe(checkedInRaw)

    const hostedRegistry = assembleRegistryObject({
      homepage: "https://docs.shadcn-extended.dev",
    })
    expect(hostedRegistry.homepage).toBe("https://docs.shadcn-extended.dev")
    expect(hostedRegistry.items).toEqual(defaultRegistry.items)
  })

  it(
    "supports --homepage with --no-sync without modifying root registry.json and rejects --homepage without --no-sync",
    { timeout: 30_000 },
    () => {
      expect(
        parseBuildRegistryArgs([
          "--no-sync",
          "--homepage",
          "https://docs.example.com",
        ]),
      ).toMatchObject({
        noSync: true,
        homepage: "https://docs.example.com",
      })
      expect(
        parseBuildRegistryArgs([
          "--no-sync",
          "--homepage=https://docs.example.com",
        ]),
      ).toMatchObject({
        noSync: true,
        homepage: "https://docs.example.com",
      })
      expect(() => parseBuildRegistryArgs(["--homepage"])).toThrow(
        /--homepage/i,
      )
      expect(() => parseBuildRegistryArgs(["--homepage="])).toThrow(
        /--homepage/i,
      )

      const rejectSync = spawnSync(
        process.execPath,
        [
          "scripts/build-registry.mjs",
          "--sync-only",
          "--homepage",
          "https://docs.example.com",
        ],
        { cwd: ROOT_DIR, encoding: "utf8" },
      )
      expect(rejectSync.status).not.toBe(0)

      withTempDir("shadcn-extended-no-sync-homepage-", (tmpOut) => {
        const beforeContent = fs.readFileSync(ROOT_REGISTRY_PATH, "utf8")
        const result = spawnSync(
          process.execPath,
          [
            "scripts/build-registry.mjs",
            "--no-sync",
            "--homepage",
            "https://docs.example.com",
            "--output",
            tmpOut,
          ],
          { cwd: ROOT_DIR, encoding: "utf8" },
        )
        expect(result.status, result.stderr).toBe(0)
        expect(fs.readFileSync(ROOT_REGISTRY_PATH, "utf8")).toBe(beforeContent)
        const builtIndex = JSON.parse(
          fs.readFileSync(path.join(tmpOut, "registry.json"), "utf8"),
        )
        expect(builtIndex.homepage).toBe("https://docs.example.com")
      })
    },
  )
})

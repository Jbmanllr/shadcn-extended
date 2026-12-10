import { spawnSync } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it, vi } from "vitest"

import { withTempDir } from "../../../setup/registry-test-helpers"
import {
  assembleRegistryObject,
  cleanStaleRegistryOutputs,
  parseBuildRegistryArgs,
  rewriteBuiltOutput,
  rewriteDependency,
  runRegistryBuild,
  serializeRegistry,
} from "../../../../scripts/build-registry.mjs"
import {
  parseWithParents,
  resolveLexicalBindings,
  unwrapTypeExpressions,
} from "../../../../scripts/lib/css-invariants-ast.mjs"
import {
  INTERNAL_UI_ITEMS,
  REGISTRY_SHADCN_DIR,
  ROOT_DIR,
  ROOT_REGISTRY_PATH,
  SOURCE_EXTENSIONS_RE,
  toPosixPath,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"

describe("build-registry REGISTRY_DEP_PREFIX rewriting", () => {
  it("rewrites internal GitHub dependencies for loopback CI and HTTPS URLs", () => {
    expect(
      rewriteDependency(
        "Jbmanllr/systheme/responsive-engine",
        "http://127.0.0.1:4123/r",
      ),
    ).toBe("http://127.0.0.1:4123/r/responsive-engine.json")

    expect(
      rewriteDependency(
        "Jbmanllr/systheme/responsive-overlay",
        "https://preview.systheme.dev/r/",
      ),
    ).toBe("https://preview.systheme.dev/r/responsive-overlay.json")
  })

  it("rewrites internal GitHub dependencies to canonical @namespace addresses", () => {
    expect(
      rewriteDependency("Jbmanllr/systheme/responsive-engine", "@systheme"),
    ).toBe("@systheme/responsive-engine")
  })

  it("preserves .json suffix for root ('/') and current-directory ('./') prefixes", () => {
    expect(rewriteDependency("Jbmanllr/systheme/navbar", "/")).toBe(
      "/navbar.json",
    )
    expect(rewriteDependency("Jbmanllr/systheme/navbar", "./")).toBe(
      "./navbar.json",
    )
    expect(rewriteDependency("Jbmanllr/systheme/navbar", "/r/")).toBe(
      "/r/navbar.json",
    )
    expect(rewriteDependency("Jbmanllr/systheme/navbar", "./r/")).toBe(
      "./r/navbar.json",
    )
  })

  it("leaves official bare shadcn registry dependencies untouched", () => {
    expect(rewriteDependency("dialog", "http://127.0.0.1:4123/r")).toBe(
      "dialog",
    )
    expect(rewriteDependency("drawer", "@systheme")).toBe("drawer")
  })

  it("rejects malformed REGISTRY_DEP_PREFIX values across rewriteDependency, rewriteBuiltOutput, and runRegistryBuild", () => {
    for (const valid of [
      "http://127.0.0.1:4123/r",
      "https://preview.systheme.dev/r/",
      "@systheme",
      "@my-reg-2",
      "/",
      "./",
      "/r/",
      "./r/",
    ]) {
      expect(() =>
        rewriteDependency("Jbmanllr/systheme/navbar", valid),
      ).not.toThrow()
    }

    const malformed = [
      "",
      "   ",
      "https://example.com/r?build=one",
      "https://example.com/r#frag",
      "https://example.com/r two",
      "https://",
      "http://",
      "ftp://example.com/r",
      "@",
      "@-bad",
      "@bad/sub",
      "@bad space",
      "@bad?x=1",
      "/r?a=1",
      "./r#hash",
      "/r with space",
      "//protocol-relative.example/r",
      "bare-prefix",
    ]
    for (const bad of malformed) {
      expect(
        () => rewriteDependency("Jbmanllr/systheme/navbar", bad),
        `expected rewriteDependency with ${JSON.stringify(bad)} to throw`,
      ).toThrow(/REGISTRY_DEP_PREFIX/i)
    }

    withTempDir("systheme-bad-prefix-", (tmpOut) => {
      expect(() =>
        rewriteBuiltOutput(tmpOut, "https://example.com/r?build=one"),
      ).toThrow(/REGISTRY_DEP_PREFIX/i)

      const runCommand = vi.fn(() => ({ status: 0 }))
      expect(() =>
        runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          depPrefix: "https://example.com/r?build=one",
          runCommand,
        }),
      ).toThrow(/REGISTRY_DEP_PREFIX/i)
      expect(runCommand).not.toHaveBeenCalled()
    })
  })
})

describe("build-registry stale output cleanup", () => {
  it("deterministically removes stale registry .json files in outputDir while preserving non-registry json, non-json files, and creating missing directories", () => {
    withTempDir("systheme-build-clean-", (tmpBase) => {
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
        '{"$schema":"https://ui.shadcn.com/schema/registry.json","name":"systheme","items":[]}\n',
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

    withTempDir("systheme-build-unsafe-", (tmpBase) => {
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
    withTempDir("systheme-atomic-fail-", (tmpOut) => {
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
      withTempDir("systheme-no-sync-", (tmpOut) => {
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
    withTempDir("systheme-no-sync-fail-", (tmpOut) => {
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

  it("refuses to overwrite colliding unowned JSON files or subdirectories and leaves prior outputs untouched", () => {
    withTempDir("systheme-collision-unowned-", (tmpOut) => {
      const priorOwned = path.join(tmpOut, "prior.json")
      const unownedNavbar = path.join(tmpOut, "navbar.json")
      const priorOwnedContent =
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"prior"}\n'
      const unownedContent =
        '{"custom":"keep-me","registryDependencies":["Jbmanllr/systheme/foo"]}\n'
      fs.writeFileSync(priorOwned, priorOwnedContent, "utf8")
      fs.writeFileSync(unownedNavbar, unownedContent, "utf8")

      expect(() =>
        runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          runCommand: (_command, args) => {
            const stagingDir = String(args[5])
            fs.writeFileSync(
              path.join(stagingDir, "navbar.json"),
              '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"navbar"}\n',
              "utf8",
            )
            return { status: 0 }
          },
        }),
      ).toThrow(/collision|unowned|navbar\.json/i)

      expect(fs.readFileSync(priorOwned, "utf8")).toBe(priorOwnedContent)
      expect(fs.readFileSync(unownedNavbar, "utf8")).toBe(unownedContent)
    })

    withTempDir("systheme-collision-dir-", (tmpOut) => {
      const priorOwned = path.join(tmpOut, "prior.json")
      const collidingDir = path.join(tmpOut, "navbar.json")
      const priorOwnedContent =
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"prior"}\n'
      fs.writeFileSync(priorOwned, priorOwnedContent, "utf8")
      fs.mkdirSync(collidingDir, { recursive: true })
      fs.writeFileSync(path.join(collidingDir, "keep.txt"), "safe", "utf8")

      expect(() =>
        runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          runCommand: (_command, args) => {
            const stagingDir = String(args[5])
            fs.writeFileSync(
              path.join(stagingDir, "navbar.json"),
              '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"navbar"}\n',
              "utf8",
            )
            return { status: 0 }
          },
        }),
      ).toThrow(/collision|directory|non-file|navbar\.json/i)

      expect(fs.readFileSync(priorOwned, "utf8")).toBe(priorOwnedContent)
      expect(fs.readFileSync(path.join(collidingDir, "keep.txt"), "utf8")).toBe(
        "safe",
      )
    })
  })

  it("rolls back to the prior complete registry when publication fails mid-copy", () => {
    withTempDir("systheme-rollback-", (tmpOut) => {
      const priorA = path.join(tmpOut, "alpha.json")
      const priorB = path.join(tmpOut, "beta.json")
      const unowned = path.join(tmpOut, "notes.json")
      const priorAContent =
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"alpha","title":"Old Alpha"}\n'
      const priorBContent =
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"beta","title":"Old Beta"}\n'
      const unownedContent = '{"owner":"external"}\n'
      fs.writeFileSync(priorA, priorAContent, "utf8")
      fs.writeFileSync(priorB, priorBContent, "utf8")
      fs.writeFileSync(unowned, unownedContent, "utf8")

      const realCopyFileSync = fs.copyFileSync
      let publishCopies = 0
      const copySpy = vi
        .spyOn(fs, "copyFileSync")
        .mockImplementation((src, dest, mode) => {
          if (path.dirname(String(dest)) === path.resolve(tmpOut)) {
            publishCopies += 1
            if (publishCopies === 2) {
              throw new Error("Simulated EIO during publish")
            }
          }
          return realCopyFileSync(src, dest, mode)
        })

      try {
        expect(() =>
          runRegistryBuild({
            serialized: '{"items":[]}\n',
            outputDir: tmpOut,
            noSync: true,
            runCommand: (_command, args) => {
              const stagingDir = String(args[5])
              fs.writeFileSync(
                path.join(stagingDir, "alpha.json"),
                '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"alpha","title":"New Alpha"}\n',
                "utf8",
              )
              fs.writeFileSync(
                path.join(stagingDir, "gamma.json"),
                '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"gamma","title":"New Gamma"}\n',
                "utf8",
              )
              return { status: 0 }
            },
          }),
        ).toThrow(/Simulated EIO/)
      } finally {
        copySpy.mockRestore()
      }

      expect(fs.readFileSync(priorA, "utf8")).toBe(priorAContent)
      expect(fs.readFileSync(priorB, "utf8")).toBe(priorBContent)
      expect(fs.readFileSync(unowned, "utf8")).toBe(unownedContent)
      expect(fs.existsSync(path.join(tmpOut, "gamma.json"))).toBe(false)
    })
  })

  it("classifies existing outputDir JSON files in a single scan/parse pass for collision preflight and priorOwnedNames", () => {
    withTempDir("systheme-single-pass-", (tmpOut) => {
      const priorA = path.join(tmpOut, "alpha.json")
      const priorB = path.join(tmpOut, "beta.json")
      const unowned = path.join(tmpOut, "notes.json")
      fs.writeFileSync(
        priorA,
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"alpha"}\n',
        "utf8",
      )
      fs.writeFileSync(
        priorB,
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"beta"}\n',
        "utf8",
      )
      fs.writeFileSync(unowned, '{"owner":"external"}\n', "utf8")

      const resolvedOut = path.resolve(tmpOut)
      const readCounts = new Map<string, number>()
      const realReadFileSync = fs.readFileSync
      const readSpy = vi
        .spyOn(fs, "readFileSync")
        .mockImplementation((filePath, ...rest) => {
          const normalized = path.resolve(String(filePath))
          if (path.dirname(normalized) === resolvedOut) {
            const base = path.basename(normalized)
            readCounts.set(base, (readCounts.get(base) ?? 0) + 1)
          }
          return (
            realReadFileSync as (
              ...args: unknown[]
            ) => ReturnType<typeof fs.readFileSync>
          )(filePath, ...rest)
        })

      try {
        const status = runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          runCommand: (_command, args) => {
            const stagingDir = String(args[5])
            fs.writeFileSync(
              path.join(stagingDir, "alpha.json"),
              '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"alpha","title":"Updated"}\n',
              "utf8",
            )
            return { status: 0 }
          },
        })
        expect(status).toBe(0)
      } finally {
        readSpy.mockRestore()
      }

      // Each existing JSON file in resolvedOut must be read/parsed exactly once (not twice).
      expect(readCounts.get("alpha.json")).toBe(1)
      expect(readCounts.get("beta.json")).toBe(1)
      expect(readCounts.get("notes.json")).toBe(1)
      expect(fs.existsSync(priorA)).toBe(true)
      expect(fs.existsSync(priorB)).toBe(false)
      expect(fs.existsSync(unowned)).toBe(true)
    })
  })
})

describe("build-registry rewriteBuiltOutput and homepage assembly", () => {
  it("rewrites built output once and returns Map<string, BuiltRegistryItem> excluding registry.json", () => {
    expect(
      rewriteBuiltOutput("/tmp/does-not-exist-shadcn-r", "https://x.test/r"),
    ).toEqual(new Map())

    withTempDir("systheme-rewrite-map-", (tmpOut) => {
      const alphaPath = path.join(tmpOut, "alpha.json")
      const betaPath = path.join(tmpOut, "beta.json")
      const indexPath = path.join(tmpOut, "registry.json")

      fs.writeFileSync(
        alphaPath,
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "alpha",
          type: "registry:ui",
          registryDependencies: ["dialog", "Jbmanllr/systheme/beta"],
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
          name: "systheme",
          homepage: "https://docs.example.com",
          items: [
            {
              name: "alpha",
              registryDependencies: ["dialog", "Jbmanllr/systheme/beta"],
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

  it("ignores unrelated malformed or registryDependencies-bearing JSON files in rewriteBuiltOutput and supports depPrefix staging rewrite", () => {
    withTempDir("systheme-rewrite-unowned-", (tmpOut) => {
      const ownedPath = path.join(tmpOut, "alpha.json")
      const unownedDepsPath = path.join(tmpOut, "unrelated-deps.json")
      const malformedPath = path.join(tmpOut, "broken.json")

      const unownedDepsRaw = `${JSON.stringify({
        name: "unrelated",
        registryDependencies: ["Jbmanllr/systheme/beta"],
      })}\n`
      const malformedRaw = "{not valid json"

      fs.writeFileSync(
        ownedPath,
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "alpha",
          type: "registry:ui",
          registryDependencies: ["Jbmanllr/systheme/beta"],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(unownedDepsPath, unownedDepsRaw, "utf8")
      fs.writeFileSync(malformedPath, malformedRaw, "utf8")

      const itemMap = rewriteBuiltOutput(tmpOut, "https://docs.example.com/r")
      expect([...itemMap.keys()]).toEqual(["alpha"])
      expect(itemMap.get("alpha")?.registryDependencies).toEqual([
        "https://docs.example.com/r/beta.json",
      ])
      expect(fs.readFileSync(unownedDepsPath, "utf8")).toBe(unownedDepsRaw)
      expect(fs.readFileSync(malformedPath, "utf8")).toBe(malformedRaw)
    })

    withTempDir("systheme-staged-dep-prefix-", (tmpOut) => {
      const unownedPath = path.join(tmpOut, "custom.json")
      const unownedRaw = '{"registryDependencies":["Jbmanllr/systheme/beta"]}\n'
      fs.writeFileSync(unownedPath, unownedRaw, "utf8")

      const status = runRegistryBuild({
        serialized: '{"items":[]}\n',
        outputDir: tmpOut,
        noSync: true,
        depPrefix: "https://cdn.example.com/r",
        runCommand: (_command, args) => {
          const stagingDir = String(args[5])
          fs.writeFileSync(
            path.join(stagingDir, "alpha.json"),
            JSON.stringify({
              $schema: "https://ui.shadcn.com/schema/registry-item.json",
              name: "alpha",
              type: "registry:ui",
              registryDependencies: ["Jbmanllr/systheme/beta"],
            }),
            "utf8",
          )
          return { status: 0 }
        },
      })
      expect(status).toBe(0)
      expect(
        JSON.parse(fs.readFileSync(path.join(tmpOut, "alpha.json"), "utf8"))
          .registryDependencies,
      ).toEqual(["https://cdn.example.com/r/beta.json"])
      expect(fs.readFileSync(unownedPath, "utf8")).toBe(unownedRaw)
    })
  })

  it("keeps zero-arg assembleRegistryObject byte-identical to default GitHub homepage while allowing custom homepage", () => {
    const defaultRegistry = assembleRegistryObject()
    expect(defaultRegistry.homepage).toBe(
      "https://github.com/Jbmanllr/systheme",
    )
    expect(serializeRegistry(defaultRegistry)).toBe(
      serializeRegistry(
        assembleRegistryObject({
          homepage: "https://github.com/Jbmanllr/systheme",
        }),
      ),
    )

    const checkedInRaw = fs.readFileSync(ROOT_REGISTRY_PATH, "utf8")
    expect(serializeRegistry(JSON.parse(checkedInRaw))).toBe(checkedInRaw)

    const hostedRegistry = assembleRegistryObject({
      homepage: "https://docs.systheme.dev",
    })
    expect(hostedRegistry.homepage).toBe("https://docs.systheme.dev")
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

      withTempDir("systheme-no-sync-homepage-", (tmpOut) => {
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

const RETIRED_COMPONENT_BASES = [
  "action-bar",
  "alert-dialog",
  "breadcrumb",
  "combobox",
  "command",
  "command-dialog",
  "context-menu",
  "date-picker",
  "date-range-picker",
  "date-time-picker",
  "dialog",
  "dropdown-menu",
  "faceted-filter",
  "filters",
  "hover-card",
  "inspector",
  "menubar",
  "navigation-menu",
  "popover",
  "select",
  "sheet",
  "time-picker",
  "time-range-picker",
] as const

const RETIRED_COMPONENT_SLUGS = [
  ...RETIRED_COMPONENT_BASES.map((base) => `responsive-${base}`),
  ...RETIRED_COMPONENT_BASES.map((base) => `systheme-${base}`),
] as const

const RETIRED_COMPONENT_SLUGS_BY_LEN = [...RETIRED_COMPONENT_SLUGS].sort(
  (a, b) => b.length - a.length,
)

const ALLOWED_2B_SHADCN_EXPORT_FILES = new Set([
  "registry/shadcn/ui/pickers/shared/responsive-picker-shell.tsx",
  "registry/shadcn/ui/pickers/shared/calendar-adapter.tsx",
])

const ALLOWED_2B_CORE_REEXPORTS = new Set([
  "ResponsiveFiltersContextValue",
  "ResponsiveFiltersSurface",
  "useResponsiveFilterSlice",
  "useResponsiveFilters",
])

const DATA_SLOT_PROP_NAMES = new Set([
  "data-slot",
  "innerDataSlot",
  "bodyDataSlot",
  "headerDataSlot",
  "dataSlot",
  "slotPrefix",
  "dataSlotPrefix",
])

const QUOTED_OR_UNQUOTED_SLOT_SELECTOR_RE =
  /(?:\[data-slot\s*=\s*|data-\[slot\s*=\s*)["']?((?:responsive|systheme)-[a-z0-9-]+)["']?\]/g

function isStaleComponentSlotToken(token: string): boolean {
  return RETIRED_COMPONENT_SLUGS_BY_LEN.some(
    (slug) => token === slug || token.startsWith(`${slug}-`),
  )
}

function isAllowed2BFoundationFile(relPath: string): boolean {
  return (
    relPath.startsWith("registry/shadcn/ui/foundation/") ||
    ALLOWED_2B_SHADCN_EXPORT_FILES.has(relPath)
  )
}

function findStaleResponsivePublicExports(
  source: string,
  relPath: string,
): string[] {
  if (isAllowed2BFoundationFile(relPath)) {
    return []
  }

  const sf = parseWithParents(source, relPath)
  const violations: string[] = []

  const checkSymbol = (
    name: string,
    node: ts.Node,
    reExportSource?: string,
  ): void => {
    if (!/^(?:use)?(?:Responsive|Systheme)[A-Z]/.test(name)) {
      return
    }
    if (
      reExportSource === "@/lib/responsive-filters-context" &&
      ALLOWED_2B_CORE_REEXPORTS.has(name)
    ) {
      return
    }
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
    violations.push(
      `${relPath}:${line} stale Responsive*/Systheme* public export "${name}"`,
    )
  }

  for (const stmt of sf.statements) {
    const modifiers = ts.canHaveModifiers(stmt)
      ? ts.getModifiers(stmt)
      : undefined
    const isExported = modifiers?.some(
      (mod) => mod.kind === ts.SyntaxKind.ExportKeyword,
    )
    if (isExported) {
      if (
        (ts.isFunctionDeclaration(stmt) ||
          ts.isClassDeclaration(stmt) ||
          ts.isInterfaceDeclaration(stmt) ||
          ts.isTypeAliasDeclaration(stmt)) &&
        stmt.name
      ) {
        checkSymbol(stmt.name.text, stmt.name)
      } else if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name)) {
            checkSymbol(decl.name.text, decl.name)
          }
        }
      }
      continue
    }

    if (
      ts.isExportDeclaration(stmt) &&
      stmt.exportClause &&
      ts.isNamedExports(stmt.exportClause)
    ) {
      const moduleSpec =
        stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)
          ? stmt.moduleSpecifier.text
          : undefined
      for (const spec of stmt.exportClause.elements) {
        checkSymbol(spec.name.text, spec.name, moduleSpec)
      }
    }
  }

  return violations
}

function collectStaticStringLiterals(
  expr: ts.Expression | undefined,
  seenIdentifiers = new Set<string>(),
): string[] {
  if (!expr) {
    return []
  }
  const unwrapped = unwrapTypeExpressions(expr)
  if (!unwrapped) {
    return []
  }
  if (
    ts.isStringLiteral(unwrapped) ||
    ts.isNoSubstitutionTemplateLiteral(unwrapped)
  ) {
    return [unwrapped.text]
  }
  if (ts.isTemplateExpression(unwrapped)) {
    const out: string[] = [unwrapped.head.text]
    for (const span of unwrapped.templateSpans) {
      out.push(
        ...collectStaticStringLiterals(span.expression, seenIdentifiers),
        span.literal.text,
      )
    }
    return out
  }
  if (ts.isConditionalExpression(unwrapped)) {
    return [
      ...collectStaticStringLiterals(unwrapped.whenTrue, seenIdentifiers),
      ...collectStaticStringLiterals(unwrapped.whenFalse, seenIdentifiers),
    ]
  }
  if (ts.isBinaryExpression(unwrapped)) {
    return [
      ...collectStaticStringLiterals(unwrapped.left, seenIdentifiers),
      ...collectStaticStringLiterals(unwrapped.right, seenIdentifiers),
    ]
  }
  if (ts.isIdentifier(unwrapped)) {
    if (seenIdentifiers.has(unwrapped.text)) {
      return []
    }
    const nextSeen = new Set(seenIdentifiers)
    nextSeen.add(unwrapped.text)
    const bindings = resolveLexicalBindings(unwrapped.text, unwrapped, {
      constOnly: true,
    })
    return bindings.flatMap((binding) =>
      collectStaticStringLiterals(binding.initializer, nextSeen),
    )
  }
  return []
}

function resolvePropertyKeyNames(
  nameNode: ts.PropertyName,
  sf: ts.SourceFile,
): string[] {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode)) {
    return [nameNode.text]
  }
  if (ts.isComputedPropertyName(nameNode)) {
    return collectStaticStringLiterals(nameNode.expression)
  }
  return [nameNode.getText(sf)]
}

function findStaleComponentDataSlots(
  source: string,
  relPath: string,
): string[] {
  const sf = parseWithParents(source, relPath)
  const violations: string[] = []

  const report = (node: ts.Node, token: string): void => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
    violations.push(
      `${relPath}:${line} stale component data-slot token "${token}"`,
    )
  }

  const checkSelectorStrings = (text: string, node: ts.Node): void => {
    QUOTED_OR_UNQUOTED_SLOT_SELECTOR_RE.lastIndex = 0
    for (const match of text.matchAll(QUOTED_OR_UNQUOTED_SLOT_SELECTOR_RE)) {
      const token = match[1] ?? ""
      if (isStaleComponentSlotToken(token)) {
        report(node, token)
      }
    }
  }

  const checkObjectProperties = (
    obj: ts.ObjectLiteralExpression,
    reportAt: ts.Node,
  ): void => {
    for (const prop of obj.properties) {
      if (ts.isPropertyAssignment(prop)) {
        const keys = resolvePropertyKeyNames(prop.name, sf)
        if (keys.some((key) => DATA_SLOT_PROP_NAMES.has(key))) {
          for (const val of collectStaticStringLiterals(prop.initializer)) {
            if (isStaleComponentSlotToken(val)) {
              report(reportAt, val)
            }
          }
        }
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        if (DATA_SLOT_PROP_NAMES.has(prop.name.text)) {
          for (const val of collectStaticStringLiterals(prop.name)) {
            if (isStaleComponentSlotToken(val)) {
              report(reportAt, val)
            }
          }
        }
      } else if (ts.isSpreadAssignment(prop)) {
        inspectSpreadExpression(prop.expression, reportAt)
      }
    }
  }

  const inspectSpreadExpression = (
    expr: ts.Expression,
    reportAt: ts.Node,
    seen = new Set<string>(),
  ): void => {
    const unwrapped = unwrapTypeExpressions(expr)
    if (!unwrapped) {
      return
    }
    if (ts.isObjectLiteralExpression(unwrapped)) {
      checkObjectProperties(unwrapped, reportAt)
      return
    }
    if (ts.isIdentifier(unwrapped) && !seen.has(unwrapped.text)) {
      const nextSeen = new Set(seen)
      nextSeen.add(unwrapped.text)
      for (const binding of resolveLexicalBindings(unwrapped.text, unwrapped, {
        constOnly: true,
      })) {
        if (binding.initializer) {
          inspectSpreadExpression(binding.initializer, reportAt, nextSeen)
        }
      }
    }
  }

  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node)) {
      const attrName = node.name.getText(sf)
      if (DATA_SLOT_PROP_NAMES.has(attrName) && node.initializer) {
        if (ts.isStringLiteral(node.initializer)) {
          if (isStaleComponentSlotToken(node.initializer.text)) {
            report(node, node.initializer.text)
          }
        } else if (
          ts.isJsxExpression(node.initializer) &&
          node.initializer.expression
        ) {
          for (const val of collectStaticStringLiterals(
            node.initializer.expression,
          )) {
            if (isStaleComponentSlotToken(val)) {
              report(node, val)
            }
          }
        }
      }
    } else if (ts.isJsxSpreadAttribute(node)) {
      inspectSpreadExpression(node.expression, node)
    } else if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      checkSelectorStrings(node.text, node)
    } else if (
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      checkSelectorStrings(node.text, node)
    }
    ts.forEachChild(node, visit)
  }

  visit(sf)
  return violations
}

interface FuzzysortResult<T> {
  readonly obj: T
  readonly score: number
}

interface FuzzysortModule {
  go<T>(
    search: string,
    targets: readonly T[],
    options: {
      readonly keys: readonly string[]
      readonly limit?: number
      readonly threshold?: number
    },
  ): readonly FuzzysortResult<T>[]
}

function loadShadcnFuzzysort(): {
  readonly fuzzysort: FuzzysortModule
  readonly version: string
} {
  const rootRequire = createRequire(path.join(ROOT_DIR, "package.json"))
  const shadcnEntry = fs.realpathSync(rootRequire.resolve("shadcn/registry"))
  const shadcnRequire = createRequire(shadcnEntry)
  const fuzzysort = shadcnRequire("fuzzysort") as FuzzysortModule
  const pkg = shadcnRequire("fuzzysort/package.json") as {
    readonly version: string
  }
  return { fuzzysort, version: pkg.version }
}

describe("Systheme rebrand governance: zero stale Responsive* exports/slots, 119-item assembly, and live fuzzysort ranking", () => {
  it("assembles exact 119-item registry under name 'systheme' with zero retired responsive-<comp> slugs", () => {
    const assembled = assembleRegistryObject()
    const checkedIn = JSON.parse(
      fs.readFileSync(ROOT_REGISTRY_PATH, "utf8"),
    ) as {
      readonly name: string
      readonly homepage: string
      readonly items: ReadonlyArray<{
        readonly name: string
        readonly type: string
      }>
    }

    expect(assembled.name).toBe("systheme")
    expect(checkedIn.name).toBe("systheme")
    expect(assembled.items).toHaveLength(119)
    expect(checkedIn.items).toHaveLength(119)

    const countsByType = new Map<string, number>()
    for (const item of assembled.items) {
      if (typeof item.type === "string") {
        countsByType.set(item.type, (countsByType.get(item.type) ?? 0) + 1)
      }
    }
    expect(countsByType.get("registry:lib")).toBe(19)
    expect(countsByType.get("registry:hook")).toBe(10)
    expect(countsByType.get("registry:ui")).toBe(56)
    expect(countsByType.get("registry:component")).toBe(34)

    const publicUiCount = assembled.items.filter(
      (item) =>
        item.type === "registry:ui" &&
        typeof item.name === "string" &&
        !INTERNAL_UI_ITEMS.has(item.name),
    ).length
    expect(publicUiCount).toBe(34)
    expect(INTERNAL_UI_ITEMS.size).toBe(22)

    const retiredSet = new Set<string>(RETIRED_COMPONENT_SLUGS)
    const retiredHits = assembled.items
      .map((item) => String(item.name))
      .filter((name) => {
        const base = name.endsWith("-demo") ? name.slice(0, -5) : name
        return retiredSet.has(base)
      })
    expect(retiredHits).toEqual([])
  })

  it("enforces zero stale Responsive* public component exports across registry/shadcn/ui/ with negative and 2B positive controls", () => {
    const staleInFixture = findStaleResponsivePublicExports(
      `
        export function ResponsiveDialog() { return null }
        export type ResponsiveSheetProps = { open?: boolean }
        export const ResponsivePopover = () => null
        export function useResponsiveCommand() { return null }
        const Internal = () => null
        export { Internal as ResponsiveCommand }
        export {
          useResponsiveFilters,
          type ResponsiveFiltersContextValue,
        } from "@/lib/responsive-filters-context"
      `,
      "registry/shadcn/ui/overlays/adaptive-dialog.tsx",
    )
    expect(staleInFixture).toHaveLength(5)
    expect(staleInFixture.some((v) => v.includes("ResponsiveDialog"))).toBe(
      true,
    )
    expect(staleInFixture.some((v) => v.includes("ResponsiveSheetProps"))).toBe(
      true,
    )
    expect(staleInFixture.some((v) => v.includes("ResponsivePopover"))).toBe(
      true,
    )
    expect(staleInFixture.some((v) => v.includes("useResponsiveCommand"))).toBe(
      true,
    )
    expect(staleInFixture.some((v) => v.includes("ResponsiveCommand"))).toBe(
      true,
    )
    expect(staleInFixture.some((v) => v.includes("useResponsiveFilters"))).toBe(
      false,
    )

    // 2B foundation modules are permitted to export Responsive* functional APIs
    expect(
      findStaleResponsivePublicExports(
        `export function ResponsiveOverlayProvider() { return null }`,
        "registry/shadcn/ui/foundation/responsive-overlay.tsx",
      ),
    ).toEqual([])
    expect(
      findStaleResponsivePublicExports(
        `export function ResponsivePickerShell() { return null }`,
        "registry/shadcn/ui/pickers/shared/responsive-picker-shell.tsx",
      ),
    ).toEqual([])

    const uiFiles = walkFiles(path.join(REGISTRY_SHADCN_DIR, "ui")).filter(
      (filePath) => SOURCE_EXTENSIONS_RE.test(path.basename(filePath)),
    )
    expect(uiFiles.length).toBeGreaterThanOrEqual(50)

    const liveViolations: string[] = []
    for (const fullPath of uiFiles) {
      const relPath = toPosixPath(path.relative(ROOT_DIR, fullPath))
      const source = fs.readFileSync(fullPath, "utf8")
      liveViolations.push(...findStaleResponsivePublicExports(source, relPath))
    }
    expect(liveViolations).toEqual([])
  })

  it("enforces zero stale component-scoped responsive-<comp>* data-slot tokens (quoted or unquoted) with lexical binding, shadowing, and 2B controls", () => {
    const badSlotsSource = `
      const STALE_SLOT = "responsive-dialog-body" as const
      const SLOT_KEY = "data-slot" satisfies string
      const SPREAD_PROPS = { [SLOT_KEY]: ("responsive-popover-inner" as string) }
      const hoisted = <div data-slot={STALE_SLOT} />

      export function BadSlots() {
        return (
          <div
            data-slot="responsive-command-list"
            className="[:where(&:not(:has([data-slot=responsive-dialog-body])))]:overflow-y-auto data-[slot=responsive-action-bar-content]:px-2 [data-slot='responsive-filters-trigger']:gap-2"
          >
            {hoisted}
            <section {...SPREAD_PROPS} />
            <span data-slot={STALE_SLOT} />
            <main innerDataSlot="responsive-sheet-inner" />
          </div>
        )
      }

      export function ShadowedParam(STALE_SLOT: string) {
        return <div data-slot={STALE_SLOT} />
      }

      export function CleanFunction() {
        const localSlot = "adaptive-dialog-body"
        return (
          <div
            data-slot={localSlot}
            className="[:where(&:not(:has([data-slot=adaptive-dialog-body])))]:overflow-y-auto"
          >
            <div data-slot="responsive-picker-frame" />
            <div data-slot="responsive-picker-scroll-body" />
          </div>
        )
      }
    `
    const fixtureViolations = findStaleComponentDataSlots(
      badSlotsSource,
      "registry/shadcn/ui/overlays/sample.tsx",
    )
    // Expect 8 violations: hoisted STALE_SLOT, direct responsive-command-list, 3 selector tokens (unquoted, tw data-[slot=...], single-quoted), SPREAD_PROPS, duplicate STALE_SLOT, innerDataSlot
    expect(fixtureViolations).toHaveLength(8)
    expect(
      fixtureViolations.some((v) => v.includes("responsive-picker-frame")),
    ).toBe(false)
    expect(
      fixtureViolations.some((v) => v.includes("adaptive-dialog-body")),
    ).toBe(false)

    const scannedFiles = [
      ...walkFiles(path.join(REGISTRY_SHADCN_DIR, "ui")),
      ...walkFiles(path.join(REGISTRY_SHADCN_DIR, "examples")),
    ].filter((filePath) => SOURCE_EXTENSIONS_RE.test(path.basename(filePath)))

    const liveViolations: string[] = []
    for (const fullPath of scannedFiles) {
      const relPath = toPosixPath(path.relative(ROOT_DIR, fullPath))
      const source = fs.readFileSync(fullPath, "utf8")
      liveViolations.push(...findStaleComponentDataSlots(source, relPath))
    }

    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    QUOTED_OR_UNQUOTED_SLOT_SELECTOR_RE.lastIndex = 0
    for (const match of indexCss.matchAll(
      QUOTED_OR_UNQUOTED_SLOT_SELECTOR_RE,
    )) {
      const token = match[1] ?? ""
      if (isStaleComponentSlotToken(token)) {
        liveViolations.push(`src/index.css stale data-slot token "${token}"`)
      }
    }

    expect(liveViolations).toEqual([])
  })

  it("ranks Systheme items #1 in live fuzzysort@3.1.0 across both CLI and MCP search keys against checked-in registry.json", () => {
    const { fuzzysort, version } = loadShadcnFuzzysort()
    expect(version).toBe("3.1.0")

    const registry = JSON.parse(
      fs.readFileSync(ROOT_REGISTRY_PATH, "utf8"),
    ) as {
      readonly items: ReadonlyArray<{
        readonly name: string
        readonly title?: string
        readonly description?: string
      }>
    }
    const items = registry.items.map((item) => ({
      name: item.name,
      title: item.title ?? "",
      description: item.description ?? "",
    }))
    const publicItems = items.filter(
      (item) => !INTERNAL_UI_ITEMS.has(item.name),
    )

    const searchProfiles = [
      {
        label: "CLI [name, description]",
        keys: ["name", "description"] as const,
      },
      {
        label: "MCP [name, title, description]",
        keys: ["name", "title", "description"] as const,
      },
    ] as const

    const topOneQueries = [
      ["adaptive", "adaptive"],
      ["by-input", "by-input"],
      ["adaptive dialog", "adaptive-dialog"],
      ["adaptive-dialog", "adaptive-dialog"],
      ["responsive dialog", "adaptive-dialog"],
      ["adaptive dropdown menu", "adaptive-dropdown-menu"],
      ["command panel", "command-panel"],
      ["adaptive date picker", "adaptive-date-picker"],
      ["adaptive date range picker", "adaptive-date-range-picker"],
      ["adaptive select", "adaptive-select"],
      ["adaptive combobox", "adaptive-combobox"],
      ["adaptive filters", "adaptive-filters"],
      ["adaptive command dialog", "adaptive-command-dialog"],
      ["adaptive-dialog-demo", "adaptive-dialog-demo"],
    ] as const

    const adaptiveVsStaticPickerPairs = [
      {
        adaptiveQuery: "adaptive time picker",
        responsiveQuery: "responsive time picker",
        staticQuery: "time picker",
        adaptiveSlug: "adaptive-time-picker",
        staticSlug: "time-picker",
      },
      {
        adaptiveQuery: "adaptive time range picker",
        responsiveQuery: "responsive time range picker",
        staticQuery: "time range picker",
        adaptiveSlug: "adaptive-time-range-picker",
        staticSlug: "time-range-picker",
      },
      {
        adaptiveQuery: "adaptive date time picker",
        responsiveQuery: "responsive date time picker",
        staticQuery: "date time picker",
        adaptiveSlug: "adaptive-date-time-picker",
        staticSlug: "date-time-picker",
      },
      {
        adaptiveQuery: "adaptive faceted filter",
        responsiveQuery: "responsive faceted filter",
        staticQuery: "faceted filter",
        adaptiveSlug: "adaptive-faceted-filter",
        staticSlug: "faceted-filter",
      },
    ] as const

    for (const profile of searchProfiles) {
      const rankAll = (
        query: string,
        pool: typeof items = items,
        limit?: number,
      ): string[] =>
        fuzzysort
          .go(query, pool, {
            keys: profile.keys,
            threshold: -10_000,
            ...(limit !== undefined ? { limit } : {}),
          })
          .map((hit) => hit.obj.name)

      // Bare "dialog" ranks adaptive-dialog #1 among public catalog items (excluding internal dialog-surface)
      expect(
        rankAll("dialog", publicItems, 3)[0],
        `${profile.label}: expected adaptive-dialog #1 for bare "dialog"`,
      ).toBe("adaptive-dialog")

      // Core, overlay, menu, command, and adaptive picker #1 queries
      for (const [query, expectedSlug] of topOneQueries) {
        const top = rankAll(query, items, 3)
        expect(
          top[0],
          `${profile.label}: expected ${expectedSlug} #1 for "${query}", got [${top.join(", ")}]`,
        ).toBe(expectedSlug)
      }

      // All four adaptive vs static picker query pairs rank #1 and outrank their counterpart
      for (const pair of adaptiveVsStaticPickerPairs) {
        for (const query of [pair.adaptiveQuery, pair.responsiveQuery]) {
          const ranked = rankAll(query)
          const adaptiveIdx = ranked.indexOf(pair.adaptiveSlug)
          const staticIdx = ranked.indexOf(pair.staticSlug)
          expect(
            adaptiveIdx,
            `${profile.label}: expected ${pair.adaptiveSlug} #1 for "${query}", got [${ranked.slice(0, 3).join(", ")}]`,
          ).toBe(0)
          if (staticIdx !== -1) {
            expect(
              adaptiveIdx,
              `${profile.label}: expected ${pair.adaptiveSlug} (${adaptiveIdx}) to outrank ${pair.staticSlug} (${staticIdx}) for "${query}"`,
            ).toBeLessThan(staticIdx)
          }
        }

        const staticRanked = rankAll(pair.staticQuery)
        const staticIdx = staticRanked.indexOf(pair.staticSlug)
        const adaptiveIdx = staticRanked.indexOf(pair.adaptiveSlug)
        expect(
          staticIdx,
          `${profile.label}: expected ${pair.staticSlug} #1 for "${pair.staticQuery}", got [${staticRanked.slice(0, 3).join(", ")}]`,
        ).toBe(0)
        if (adaptiveIdx !== -1) {
          expect(
            staticIdx,
            `${profile.label}: expected ${pair.staticSlug} (${staticIdx}) to outrank ${pair.adaptiveSlug} (${adaptiveIdx}) for "${pair.staticQuery}"`,
          ).toBeLessThan(adaptiveIdx)
        }
      }

      // "responsive sheet" and "responsive filters" rank within top 2
      expect(rankAll("responsive sheet", items, 2)).toContain("adaptive-sheet")
      expect(rankAll("responsive filters", items, 2)).toContain(
        "adaptive-filters",
      )
    }
  })
})

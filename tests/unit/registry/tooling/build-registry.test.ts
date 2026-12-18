import { spawnSync } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it, vi } from "vitest"

import {
  createMinimalCheckout,
  withTempDir,
} from "../../../setup/registry-test-helpers"
import {
  assembleRegistryObject,
  discoverManifestPaths,
  parseBuildRegistryArgs,
  createDependencyRewriter,
  runRegistryBuild,
  serializeRegistry,
} from "../../../../scripts/build-registry.mjs"
import { resolveLexicalBindings } from "../../../../scripts/lib/invariants/ast-inspector.mjs"
import {
  INTERNAL_UI_ITEMS,
  parseWithParents,
  REGISTRY_SHADCN_DIR,
  ROOT_DIR,
  ROOT_REGISTRY_PATH,
  SOURCE_EXTENSIONS_RE,
  toPosixPath,
  unwrapTypeExpressions,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"

function buildPath(args: readonly string[], after: "build" | "--output") {
  const index = args.indexOf(after)
  const value = args[index + 1]
  if (index < 0 || !value || value.startsWith("-"))
    throw new Error(`Missing path after ${after}`)
  return value
}

function buildNavbar(_command: string, args: readonly string[]) {
  fs.writeFileSync(
    path.join(buildPath(args, "--output"), "navbar.json"),
    '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"navbar"}\n',
    "utf8",
  )
  return { status: 0 }
}

describe("build-registry REGISTRY_DEP_PREFIX rewriting", () => {
  it("rewrites internal GitHub dependencies for loopback CI and HTTPS URLs", () => {
    expect(
      createDependencyRewriter("http://127.0.0.1:4123/r")(
        "Jbmanllr/shadcn-extended/responsive-engine",
      ),
    ).toBe("http://127.0.0.1:4123/r/responsive-engine.json")

    expect(
      createDependencyRewriter("https://preview.shadcn-extended.dev/r/")(
        "Jbmanllr/shadcn-extended/responsive-overlay",
      ),
    ).toBe("https://preview.shadcn-extended.dev/r/responsive-overlay.json")
  })

  it("rewrites internal GitHub dependencies to canonical @namespace addresses", () => {
    expect(
      createDependencyRewriter("@shadcn-extended")(
        "Jbmanllr/shadcn-extended/responsive-engine",
      ),
    ).toBe("@shadcn-extended/responsive-engine")
  })

  it("preserves .json suffix for root ('/') and current-directory ('./') prefixes", () => {
    expect(
      createDependencyRewriter("/")("Jbmanllr/shadcn-extended/navbar"),
    ).toBe("/navbar.json")
    expect(
      createDependencyRewriter("./")("Jbmanllr/shadcn-extended/navbar"),
    ).toBe("./navbar.json")
    expect(
      createDependencyRewriter("/r/")("Jbmanllr/shadcn-extended/navbar"),
    ).toBe("/r/navbar.json")
    expect(
      createDependencyRewriter("./r/")("Jbmanllr/shadcn-extended/navbar"),
    ).toBe("./r/navbar.json")
  })

  it("leaves official bare shadcn registry dependencies untouched", () => {
    expect(createDependencyRewriter("http://127.0.0.1:4123/r")("dialog")).toBe(
      "dialog",
    )
    expect(createDependencyRewriter("@shadcn-extended")("drawer")).toBe(
      "drawer",
    )
  })

  it("rejects malformed REGISTRY_DEP_PREFIX values across createDependencyRewriter and runRegistryBuild", () => {
    for (const valid of [
      "http://127.0.0.1:4123/r",
      "https://preview.shadcn-extended.dev/r/",
      "@shadcn-extended",
      "@my-reg-2",
      "/",
      "./",
      "/r/",
      "./r/",
    ]) {
      expect(() =>
        createDependencyRewriter(valid)("Jbmanllr/shadcn-extended/navbar"),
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
        () => createDependencyRewriter(bad)("Jbmanllr/shadcn-extended/navbar"),
        `expected createDependencyRewriter with ${JSON.stringify(bad)} to throw`,
      ).toThrow(/REGISTRY_DEP_PREFIX/i)
    }

    withTempDir("shadcn-extended-bad-prefix-", (tmpOut) => {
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

      const buildResult = runRegistryBuild({
        serialized: '{"items":[]}\n',
        outputDir: tmpOut,
        noSync: true,
        runCommand: () => ({ status: 1 }),
      })

      expect(buildResult.status).toBe(1)
      expect(buildResult.builtFileNames).toEqual([])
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
      const buildResult = runRegistryBuild({
        serialized: '{"items":[]}\n',
        outputDir: tmpOut,
        noSync: true,
        runCommand: (_command, args) => {
          const inputPath = buildPath(args, "build")
          capturedInputDir = path.dirname(inputPath)
          expect(fs.existsSync(inputPath)).toBe(true)
          return { status: 2 }
        },
      })
      expect(buildResult.status).toBe(2)
      expect(capturedInputDir).not.toBeNull()
      expect(fs.existsSync(capturedInputDir ?? "")).toBe(false)

      let capturedThrowDir: string | null = null
      expect(() =>
        runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          runCommand: (_command, args) => {
            const inputPath = buildPath(args, "build")
            capturedThrowDir = path.dirname(inputPath)
            expect(fs.existsSync(inputPath)).toBe(true)
            return { status: null, error: new Error("spawn EACCES") }
          },
        }),
      ).toThrow(/spawn EACCES/)
      expect(capturedThrowDir).not.toBeNull()
      expect(fs.existsSync(capturedThrowDir ?? "")).toBe(false)
    })
  })

  it("refuses to overwrite colliding unowned JSON files or subdirectories and leaves prior outputs untouched", () => {
    withTempDir("shadcn-extended-collision-unowned-", (tmpOut) => {
      const priorOwned = path.join(tmpOut, "prior.json")
      const unownedNavbar = path.join(tmpOut, "navbar.json")
      const priorOwnedContent =
        '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"prior"}\n'
      const unownedContent =
        '{"custom":"keep-me","registryDependencies":["Jbmanllr/shadcn-extended/foo"]}\n'
      fs.writeFileSync(priorOwned, priorOwnedContent, "utf8")
      fs.writeFileSync(unownedNavbar, unownedContent, "utf8")

      expect(() =>
        runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          runCommand: buildNavbar,
        }),
      ).toThrow(/collision|unowned|navbar\.json/i)

      expect(fs.readFileSync(priorOwned, "utf8")).toBe(priorOwnedContent)
      expect(fs.readFileSync(unownedNavbar, "utf8")).toBe(unownedContent)
    })

    withTempDir("shadcn-extended-collision-dir-", (tmpOut) => {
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
          runCommand: buildNavbar,
        }),
      ).toThrow(/collision|directory|non-file|navbar\.json/i)

      expect(fs.readFileSync(priorOwned, "utf8")).toBe(priorOwnedContent)
      expect(fs.readFileSync(path.join(collidingDir, "keep.txt"), "utf8")).toBe(
        "safe",
      )
    })
  })

  it("rolls back to the prior complete registry when publication fails mid-copy", () => {
    withTempDir("shadcn-extended-rollback-", (tmpOut) => {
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
              const stagingDir = buildPath(args, "--output")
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
    withTempDir("shadcn-extended-single-pass-", (tmpOut) => {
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
        const result = runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          runCommand: (_command, args) => {
            const stagingDir = buildPath(args, "--output")
            fs.writeFileSync(
              path.join(stagingDir, "alpha.json"),
              '{"$schema":"https://ui.shadcn.com/schema/registry-item.json","name":"alpha","title":"Updated"}\n',
              "utf8",
            )
            return { status: 0 }
          },
        })
        expect(result.status).toBe(0)
        expect(result.builtFileNames).toEqual(["alpha.json"])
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

describe("build-registry staged rewriting and homepage assembly", () => {
  it("rewrites staged output once with a single prefix URL parse and returns Map<string, BuiltRegistryItem> excluding registry.json", () => {
    withTempDir("shadcn-extended-rewrite-map-", (tmpOut) => {
      const prefix = "https://docs.example.com/r"
      const urls = vi.spyOn(globalThis, "URL")
      let result
      try {
        result = runRegistryBuild({
          serialized: '{"items":[]}\n',
          outputDir: tmpOut,
          noSync: true,
          depPrefix: prefix,
          runCommand: (_command, args) => {
            const stagingDir = buildPath(args, "--output")
            fs.writeFileSync(
              path.join(stagingDir, "alpha.json"),
              JSON.stringify({
                $schema: "https://ui.shadcn.com/schema/registry-item.json",
                name: "alpha",
                type: "registry:ui",
                registryDependencies: [
                  "dialog",
                  "Jbmanllr/shadcn-extended/beta",
                ],
                files: [],
              }),
              "utf8",
            )
            fs.writeFileSync(
              path.join(stagingDir, "beta.json"),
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
              path.join(stagingDir, "registry.json"),
              JSON.stringify({
                $schema: "https://ui.shadcn.com/schema/registry.json",
                name: "shadcn-extended",
                homepage: "https://docs.example.com",
                items: [
                  {
                    name: "alpha",
                    registryDependencies: [
                      "dialog",
                      "Jbmanllr/shadcn-extended/beta",
                    ],
                  },
                ],
              }),
              "utf8",
            )
            return { status: 0 }
          },
        })
        expect(urls.mock.calls.filter(([url]) => url === prefix)).toHaveLength(
          1,
        )
      } finally {
        urls.mockRestore()
      }
      expect(result.status).toBe(0)
      const itemMap = result.itemsByName
      expect(itemMap).toBeInstanceOf(Map)
      expect([...itemMap.keys()].sort()).toEqual(["alpha", "beta"])
      expect(itemMap.has("registry")).toBe(false)
      expect(itemMap.get("alpha")?.registryDependencies).toEqual([
        "dialog",
        "https://docs.example.com/r/beta.json",
      ])

      const diskAlpha = JSON.parse(
        fs.readFileSync(path.join(tmpOut, "alpha.json"), "utf8"),
      )
      expect(diskAlpha.registryDependencies).toEqual([
        "dialog",
        "https://docs.example.com/r/beta.json",
      ])
      const diskIndex = JSON.parse(
        fs.readFileSync(path.join(tmpOut, "registry.json"), "utf8"),
      )
      expect(diskIndex.items[0].registryDependencies).toEqual([
        "dialog",
        "https://docs.example.com/r/beta.json",
      ])
    })
  })

  it("leaves unrelated unowned or malformed outputDir files untouched during staged depPrefix rewrite", () => {
    withTempDir("shadcn-extended-staged-dep-prefix-", (tmpOut) => {
      const unownedPath = path.join(tmpOut, "custom.json")
      const unownedRaw =
        '{"registryDependencies":["Jbmanllr/shadcn-extended/beta"]}\n'
      const malformedPath = path.join(tmpOut, "broken.json")
      const malformedRaw = "{not valid json"
      fs.writeFileSync(unownedPath, unownedRaw, "utf8")
      fs.writeFileSync(malformedPath, malformedRaw, "utf8")

      const result = runRegistryBuild({
        serialized: '{"items":[]}\n',
        outputDir: tmpOut,
        noSync: true,
        depPrefix: "https://cdn.example.com/r",
        runCommand: (_command, args) => {
          const stagingDir = buildPath(args, "--output")
          fs.writeFileSync(
            path.join(stagingDir, "alpha.json"),
            JSON.stringify({
              $schema: "https://ui.shadcn.com/schema/registry-item.json",
              name: "alpha",
              type: "registry:ui",
              registryDependencies: ["Jbmanllr/shadcn-extended/beta"],
            }),
            "utf8",
          )
          return { status: 0 }
        },
      })
      expect(result.status).toBe(0)
      expect([...result.itemsByName.keys()]).toEqual(["alpha"])
      expect(result.itemsByName.get("alpha")?.registryDependencies).toEqual([
        "https://cdn.example.com/r/beta.json",
      ])
      expect(
        JSON.parse(fs.readFileSync(path.join(tmpOut, "alpha.json"), "utf8"))
          .registryDependencies,
      ).toEqual(["https://cdn.example.com/r/beta.json"])
      expect(fs.readFileSync(unownedPath, "utf8")).toBe(unownedRaw)
      expect(fs.readFileSync(malformedPath, "utf8")).toBe(malformedRaw)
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

  it("discovers and assembles manifests from a parameterized rootDir without reading live ROOT_DIR", () => {
    withTempDir("shadcn-build-root-", (tmp) => {
      createMinimalCheckout(tmp)
      const discovered = discoverManifestPaths(tmp)
      expect(discovered.map((entry) => entry.category)).toEqual([
        "styles",
        "ui",
        "ui",
      ])
      expect(discovered.every((entry) => entry.fullPath.startsWith(tmp))).toBe(
        true,
      )

      const assembled = assembleRegistryObject({
        rootDir: tmp,
        homepage: "https://fixture.example.test",
      })
      expect(assembled.homepage).toBe("https://fixture.example.test")
      expect(assembled.items.map((item) => item.name)).toEqual([
        "adaptive-overlay-css",
        "alert-drawer",
        "drawer-keyboard-shell",
      ])
    })
  })

  it("parameterizes rootDir on runRegistryBuild, returns structured staging artifacts, and blocks unrewritten GitHub deps before publishing", () => {
    withTempDir("shadcn-build-staged-root-", (tmpRoot) => {
      createMinimalCheckout(tmpRoot)
      const safeOut = path.join(tmpRoot, "dist", "r")

      // Unsafe outputDir relative to custom rootDir is rejected before running shadcn
      const neverCalled = vi.fn(() => ({ status: 0 }))
      expect(() =>
        runRegistryBuild({
          rootDir: tmpRoot,
          serialized: '{"items":[]}\n',
          outputDir: tmpRoot,
          noSync: true,
          runCommand: neverCalled,
        }),
      ).toThrow(/unsafe --output/i)
      expect(() =>
        runRegistryBuild({
          rootDir: tmpRoot,
          serialized: '{"items":[]}\n',
          outputDir: path.join(tmpRoot, "registry"),
          noSync: true,
          runCommand: neverCalled,
        }),
      ).toThrow(/unsafe --output/i)
      expect(neverCalled).not.toHaveBeenCalled()

      // Successful build uses custom rootDir as cwd and returns rewritten itemsByName, registryIndex, and builtFileNames
      let observedCwd = ""
      const ok = runRegistryBuild({
        rootDir: tmpRoot,
        serialized: '{"items":[]}\n',
        outputDir: safeOut,
        noSync: true,
        depPrefix: "https://docs.example.test/r",
        runCommand: (_command, args, options) => {
          observedCwd = options.cwd
          const stagingDir = buildPath(args, "--output")
          fs.writeFileSync(
            path.join(stagingDir, "alpha.json"),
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
            path.join(stagingDir, "beta.json"),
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
            path.join(stagingDir, "registry.json"),
            JSON.stringify({
              $schema: "https://ui.shadcn.com/schema/registry.json",
              name: "shadcn-extended",
              homepage: "https://docs.example.test",
              items: [
                {
                  name: "alpha",
                  registryDependencies: [
                    "dialog",
                    "Jbmanllr/shadcn-extended/beta",
                  ],
                },
              ],
            }),
            "utf8",
          )
          return { status: 0 }
        },
      })

      expect(observedCwd).toBe(path.resolve(tmpRoot))
      expect(ok.status).toBe(0)
      expect(ok.outputDir).toBe(path.resolve(safeOut))
      expect(ok.builtFileNames).toEqual([
        "alpha.json",
        "beta.json",
        "registry.json",
      ])
      expect([...ok.itemsByName.keys()].sort()).toEqual(["alpha", "beta"])
      expect(ok.itemsByName.get("alpha")?.registryDependencies).toEqual([
        "dialog",
        "https://docs.example.test/r/beta.json",
      ])
      expect(ok.registryIndex).toMatchObject({
        name: "shadcn-extended",
        items: [
          {
            name: "alpha",
            registryDependencies: [
              "dialog",
              "https://docs.example.test/r/beta.json",
            ],
          },
        ],
      })

      // Unrewritten GitHub dep in a staged artifact throws BEFORE publishing, keeping prior safeOut untouched
      const priorAlpha = fs.readFileSync(
        path.join(safeOut, "alpha.json"),
        "utf8",
      )
      expect(() =>
        runRegistryBuild({
          rootDir: tmpRoot,
          serialized: '{"items":[]}\n',
          outputDir: safeOut,
          noSync: true,
          depPrefix: "https://docs.example.test/r",
          runCommand: (_command, args) => {
            const stagingDir = buildPath(args, "--output")
            fs.writeFileSync(
              path.join(stagingDir, "unrewritten.json"),
              JSON.stringify({
                name: "unrewritten",
                registryDependencies: ["Jbmanllr/shadcn-extended/beta"],
              }),
              "utf8",
            )
            return { status: 0 }
          },
        }),
      ).toThrow(/Unrewritten GitHub registryDependency/i)
      expect(fs.readFileSync(path.join(safeOut, "alpha.json"), "utf8")).toBe(
        priorAlpha,
      )
      expect(fs.existsSync(path.join(safeOut, "unrewritten.json"))).toBe(false)
    })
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
  ...RETIRED_COMPONENT_BASES.map((base) => `shadcn-extended-${base}`),
] as const

const RETIRED_COMPONENT_SLUGS_BY_LEN = [...RETIRED_COMPONENT_SLUGS].sort(
  (a, b) => b.length - a.length,
)

const ALLOWED_2B_SHADCN_EXPORT_FILES = new Set([
  "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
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
  /(?:\[data-slot\s*=\s*|data-\[slot\s*=\s*)["']?((?:responsive|shadcn-extended)-[a-z0-9-]+)["']?\]/g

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

  const checkSymbol = (name: string, node: ts.Node): void => {
    if (!/^(?:use)?(?:Responsive|shadcn-extended)[A-Z]/.test(name)) {
      return
    }
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
    violations.push(
      `${relPath}:${line} stale Responsive*/shadcn-extended* public export "${name}"`,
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
      for (const spec of stmt.exportClause.elements) {
        checkSymbol(spec.name.text, spec.name)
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

describe("shadcn-extended rebrand governance: zero stale Responsive* exports/slots, 89-item assembly, and live fuzzysort ranking", () => {
  it("assembles exact 89-item registry under name 'shadcn-extended' with zero retired responsive-<comp> or pruned adaptive-* slugs", () => {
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

    expect(assembled.name).toBe("shadcn-extended")
    expect(checkedIn.name).toBe("shadcn-extended")
    expect(assembled.items).toHaveLength(89)
    expect(checkedIn.items).toHaveLength(89)

    const countsByType = new Map<string, number>()
    for (const item of assembled.items) {
      if (typeof item.type === "string") {
        countsByType.set(item.type, (countsByType.get(item.type) ?? 0) + 1)
      }
    }
    expect(countsByType.get("registry:lib")).toBe(13)
    expect(countsByType.get("registry:hook")).toBe(13)
    expect(countsByType.get("registry:style")).toBe(2)
    expect(countsByType.get("registry:ui")).toBe(33)
    expect(countsByType.get("registry:component")).toBe(28)

    const publicUiCount = assembled.items.filter(
      (item) =>
        item.type === "registry:ui" &&
        typeof item.name === "string" &&
        !INTERNAL_UI_ITEMS.has(item.name),
    ).length
    expect(publicUiCount).toBe(28)
    expect(INTERNAL_UI_ITEMS.size).toBe(5)

    const prunedSlugs = new Set<string>([
      ...RETIRED_COMPONENT_SLUGS,
      "adaptive-action-bar",
      "adaptive-command-dialog",
      "adaptive-combobox",
      "adaptive-select",
      "adaptive-date-picker",
      "adaptive-date-range-picker",
      "adaptive-date-time-picker",
      "adaptive-time-picker",
      "adaptive-time-range-picker",
      "adaptive-faceted-filter",
      "adaptive-filters",
      "adaptive-picker-overlay",
      "date-picker-base",
      "drawer-surface",
      "responsive-drilldown",
      "responsive-picker-frame",
      "sheet-filters-surface",
      "sheet-surface",
      "overlay-surface-contract",
      "picker-overlay-helpers",
      "responsive-filters-context",
      "selection-commit",
      "selection-commit-core",
      "picker-form-field",
      "picker-shell",
      "roving-core",
      "nav-indicator-classes",
    ])
    const retiredHits = assembled.items
      .map((item) => String(item.name))
      .filter((name) => {
        const base = name.endsWith("-demo") ? name.slice(0, -5) : name
        return prunedSlugs.has(base)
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
      `,
      "registry/shadcn/ui/overlays/alert-drawer.tsx",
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

    // 2B foundation modules are permitted to export Responsive* functional APIs
    expect(
      findStaleResponsivePublicExports(
        `export function ResponsiveOverlayProvider() { return null }`,
        "registry/shadcn/ui/foundation/adaptive.tsx",
      ),
    ).toEqual([])
    expect(
      findStaleResponsivePublicExports(
        `export function ResponsiveCalendarAdapter() { return null }`,
        "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
      ),
    ).toEqual([])

    const uiFiles = walkFiles(path.join(REGISTRY_SHADCN_DIR, "ui")).filter(
      (filePath) => SOURCE_EXTENSIONS_RE.test(path.basename(filePath)),
    )
    expect(uiFiles.length).toBeGreaterThanOrEqual(40)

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

  it("ranks shadcn-extended items #1 in live fuzzysort@3.1.0 across both CLI and MCP search keys against checked-in registry.json", () => {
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
      ["action bar", "action-bar"],
      ["use breadcrumb collapse", "use-breadcrumb-collapse"],
      ["use staged value", "use-staged-value"],
      ["alert drawer", "alert-drawer"],
      ["drawer keyboard shell", "drawer-keyboard-shell"],
      ["drilldown", "drilldown"],
      ["menu list", "menu-list"],
      ["nav list", "nav-list"],
      ["navbar", "navbar"],
      ["scroll progress", "scroll-progress"],
      ["command panel", "command-panel"],
      ["faceted filter", "faceted-filter"],
      ["date field", "date-field"],
      ["time field", "time-field"],
      ["date picker", "date-picker"],
      ["date range picker", "date-range-picker"],
      ["time picker", "time-picker"],
      ["time range picker", "time-range-picker"],
      ["date time picker", "date-time-picker"],
      ["action-bar-demo", "action-bar-demo"],
      ["alert-drawer-demo", "alert-drawer-demo"],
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

      // All public UI, hook, and demo #1 queries
      for (const [query, expectedSlug] of topOneQueries) {
        const top = rankAll(query, items, 3)
        expect(
          top[0],
          `${profile.label}: expected ${expectedSlug} #1 for "${query}", got [${top.join(", ")}]`,
        ).toBe(expectedSlug)
      }
    }
  })
})

import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  assembleRegistryObject,
  runRegistryBuild,
  type BuiltRegistryItem,
  type RunRegistryBuildOptions,
} from "../../../../scripts/build-registry.mjs"
import { serializeManifestCssTree } from "../../../../scripts/lib/css-syntax.mjs"
import {
  classifyRegistryDependency,
  resolveTransitiveRegistryGraph,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"
import {
  runCliVerification,
  type CommandRunResult,
  type RunCliVerificationAdapters,
} from "../../../../scripts/verify-cli-install.mjs"

interface RecordedCommand {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string | undefined
  readonly stdinFeed: string | undefined
}

interface FixtureComponentsJson {
  readonly style: string
  readonly aliases: {
    readonly components: string
    readonly utils: string
    readonly ui: string
    readonly lib: string
    readonly hooks: string
  }
}

interface FixtureTsconfigJson {
  readonly compilerOptions: {
    readonly paths: Record<string, string[]>
  }
}

const OK_COMMAND_RESULT: CommandRunResult = {
  status: 0,
  stdout: "",
  stderr: "",
}

function createFakeShadcnBuildAdapter(options?: {
  readonly onBuildDir?: (outputDir: string) => void
  readonly mutateStagedItems?: (
    itemsByName: Map<string, BuiltRegistryItem>,
    depPrefix: string | undefined,
  ) => void
}) {
  return (buildOptions: RunRegistryBuildOptions) => {
    options?.onBuildDir?.(buildOptions.outputDir)
    const built = runRegistryBuild({
      ...buildOptions,
      runCommand: (_command, args) => {
        const inputPath = args[args.indexOf("build") + 1]
        const outputIdx = args.indexOf("--output")
        const stagingDir = args[outputIdx + 1]
        const parsedRegistry = JSON.parse(
          fs.readFileSync(inputPath, "utf8"),
        ) as {
          readonly name: string
          readonly homepage?: string
          readonly items: readonly Record<string, unknown>[]
        }

        fs.mkdirSync(stagingDir, { recursive: true })
        fs.writeFileSync(
          path.join(stagingDir, "registry.json"),
          `${JSON.stringify(
            {
              $schema: "https://ui.shadcn.com/schema/registry.json",
              name: parsedRegistry.name,
              homepage: parsedRegistry.homepage,
              items: parsedRegistry.items.map((item) => ({ ...item })),
            },
            null,
            2,
          )}\n`,
          "utf8",
        )

        for (const item of parsedRegistry.items) {
          const itemName = String(item.name)
          fs.writeFileSync(
            path.join(stagingDir, `${itemName}.json`),
            `${JSON.stringify(
              {
                $schema: "https://ui.shadcn.com/schema/registry-item.json",
                ...item,
              },
              null,
              2,
            )}\n`,
            "utf8",
          )
        }

        return { status: 0 }
      },
    })

    if (options?.mutateStagedItems) {
      options.mutateStagedItems(built.itemsByName, buildOptions.depPrefix)
    }

    return built
  }
}

function resolveAliasPath(fixtureDir: string, alias: string): string {
  if (alias.startsWith("@/") || alias.startsWith("~/")) {
    return path.join(fixtureDir, "src", alias.slice(2))
  }
  throw new Error(`Unsupported alias in test simulator: ${alias}`)
}

function resolveInstalledFileDestination(
  fixtureDir: string,
  componentsJson: FixtureComponentsJson,
  file: {
    readonly path: string
    readonly type: string
    readonly target?: string | undefined
  },
): string {
  const uiDir = resolveAliasPath(fixtureDir, componentsJson.aliases.ui)
  const libDir = resolveAliasPath(fixtureDir, componentsJson.aliases.lib)
  const hooksDir = resolveAliasPath(fixtureDir, componentsJson.aliases.hooks)
  const componentsDir = resolveAliasPath(
    fixtureDir,
    componentsJson.aliases.components,
  )

  if (typeof file.target === "string" && file.target.length > 0) {
    if (file.target.startsWith("@ui/")) {
      return path.join(uiDir, file.target.slice("@ui/".length))
    }
    if (file.target.startsWith("@lib/")) {
      return path.join(libDir, file.target.slice("@lib/".length))
    }
    if (file.target.startsWith("@hooks/")) {
      return path.join(hooksDir, file.target.slice("@hooks/".length))
    }
    if (file.target.startsWith("@components/")) {
      return path.join(componentsDir, file.target.slice("@components/".length))
    }
  }

  const baseName = path.basename(file.path)
  if (file.type === "registry:hook") {
    return path.join(hooksDir, baseName)
  }
  if (file.type === "registry:lib") {
    return path.join(libDir, baseName)
  }
  if (file.type === "registry:component") {
    return path.join(componentsDir, baseName)
  }
  return path.join(uiDir, baseName)
}

function simulateShadcnAdd(
  fixtureDir: string,
  itemUrls: readonly string[],
  builtItemsByName: ReadonlyMap<string, BuiltRegistryItem>,
): void {
  const componentsJson = JSON.parse(
    fs.readFileSync(path.join(fixtureDir, "components.json"), "utf8"),
  ) as FixtureComponentsJson
  const requestedNames = itemUrls.map(
    (url) => classifyRegistryDependency(url).name,
  )
  const graph = resolveTransitiveRegistryGraph(
    requestedNames,
    builtItemsByName,
    { includeSourceSpecifiers: false },
  )

  const uiDir = resolveAliasPath(fixtureDir, componentsJson.aliases.ui)
  for (const hostDep of graph.hostDependencies) {
    const destPath = path.join(uiDir, `${hostDep}.tsx`)
    if (!fs.existsSync(destPath)) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true })
      fs.writeFileSync(destPath, "export {}\n", "utf8")
    }
  }

  const pkgPath = path.join(fixtureDir, "package.json")
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
  let pkgChanged = false
  const cssPath = path.join(fixtureDir, "src", "index.css")
  let cssContent = fs.existsSync(cssPath)
    ? fs.readFileSync(cssPath, "utf8")
    : ""
  let cssChanged = false

  for (const itemName of graph.orderedInternal) {
    const item = builtItemsByName.get(itemName)
    if (!item) continue

    for (const file of item.files ?? []) {
      const destPath = resolveInstalledFileDestination(
        fixtureDir,
        componentsJson,
        file,
      )
      fs.mkdirSync(path.dirname(destPath), { recursive: true })
      fs.writeFileSync(destPath, "export {}\n", "utf8")
    }

    for (const dep of item.dependencies ?? []) {
      const deps = (pkg.dependencies ??= {})
      if (!Object.hasOwn(deps, dep)) {
        deps[dep] = "0.0.0-simulated"
        pkgChanged = true
      }
    }

    if (item.css && Object.keys(item.css).length > 0) {
      const serializedCss = serializeManifestCssTree(item.css)
      if (!cssContent.includes(serializedCss)) {
        cssContent = `${cssContent}\n${serializedCss}\n`
        cssChanged = true
      }
    }
  }

  if (pkgChanged) {
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8")
  }
  if (cssChanged) {
    fs.writeFileSync(cssPath, cssContent, "utf8")
  }
}

describe("runCliVerification injectable runner seam", () => {
  it("runs verifyIsolatedInstallOutcome strictly BEFORE installHostIconLibraryForTypecheck without spawning build-registry subprocesses", async () => {
    const commands: RecordedCommand[] = []
    let builtItemsByName: ReadonlyMap<string, BuiltRegistryItem> = new Map()

    const adapters: RunCliVerificationAdapters = {
      buildRegistry: (opts) => {
        const result = createFakeShadcnBuildAdapter()(opts)
        builtItemsByName = result.itemsByName
        return result
      },
      runCommand: async (command, args, options) => {
        commands.push({
          command,
          args,
          cwd: options?.cwd,
          stdinFeed: options?.stdinFeed,
        })
        if (args[0] === "add" && options?.cwd) {
          simulateShadcnAdd(options.cwd, args.slice(2), builtItemsByName)
        }
        if (args[0] === "--noEmit" && options?.cwd) {
          expect(
            fs.existsSync(path.join(options.cwd, "src/__consumer_smoke__.tsx")),
          ).toBe(true)
        }
        return OK_COMMAND_RESULT
      },
    }

    const summary = await runCliVerification(
      { mode: "t2", fixtures: ["menu-list-standard"] },
      adapters,
    )
    expect(summary.scenariosRun).toEqual([])
    expect(summary.isolatedFixturesRun).toEqual(["menu-list-standard"])

    // Zero nested `node scripts/build-registry.mjs` subprocess calls
    expect(
      commands.some((entry) =>
        entry.args.some((arg) => arg.includes("build-registry.mjs")),
      ),
    ).toBe(false)

    // Clean install order: validate -> pnpm install -> shadcn add ("n\n") -> pnpm add lucide-react -> tsc
    const summaries = commands.map((entry) => [
      path.basename(entry.command),
      entry.args[0],
      entry.args[1],
    ])
    expect(summaries).toEqual([
      ["shadcn", "registry", "validate"],
      ["pnpm", "install", "--prefer-offline"],
      ["shadcn", "add", "--yes"],
      ["pnpm", "add", "--prefer-offline"],
      ["tsc", "--noEmit", undefined],
    ])
    expect(commands[2]?.stdinFeed).toBe("n\n")
    expect(commands[3]?.args[2]).toMatch(/^lucide-react@/)

    // Poisoned `shadcn add` injecting a forbidden icon import into menu-list.tsx
    // must fail in verifyIsolatedInstallOutcome strictly BEFORE pnpm add lucide-react or tsc ever run
    const poisonedCommands: RecordedCommand[] = []
    await expect(
      runCliVerification(
        { mode: "t2", fixtures: ["menu-list-standard"] },
        {
          ...adapters,
          runCommand: async (command, args, options) => {
            poisonedCommands.push({
              command,
              args,
              cwd: options?.cwd,
              stdinFeed: options?.stdinFeed,
            })
            if (args[0] === "add" && options?.cwd) {
              simulateShadcnAdd(options.cwd, args.slice(2), builtItemsByName)
              fs.writeFileSync(
                path.join(
                  options.cwd,
                  "src",
                  "components",
                  "ui",
                  "shadcn-extended",
                  "menu-list.tsx",
                ),
                'import { Check } from "lucide-react"\nexport { Check }\n',
                "utf8",
              )
            }
            return OK_COMMAND_RESULT
          },
        },
      ),
    ).rejects.toThrow(/forbidden icon package "lucide-react"/)

    expect(
      poisonedCommands.some(
        (entry) =>
          path.basename(entry.command) === "pnpm" && entry.args[0] === "add",
      ),
    ).toBe(false)
    expect(
      poisonedCommands.some((entry) => path.basename(entry.command) === "tsc"),
    ).toBe(false)
  })

  it("enforces byte-exact preservation of pre-customized host primitives after shadcn add --yes and derives them dynamically by tier", async () => {
    let builtItemsByName: ReadonlyMap<string, BuiltRegistryItem> = new Map()
    let tier1PrecustomFiles: string[] = []
    let precustomStdinFeed: string | undefined

    const makeAdapters = (options?: {
      readonly mutatePrimitive?: string
    }): RunCliVerificationAdapters => ({
      buildRegistry: (opts) => {
        const result = createFakeShadcnBuildAdapter()(opts)
        builtItemsByName = result.itemsByName
        return result
      },
      runCommand: async (_command, args, runOptions) => {
        if (args[0] === "add" && runOptions?.cwd) {
          const fixtureDir = runOptions.cwd
          if (
            path
              .basename(fixtureDir)
              .startsWith("shadcn-extended-precustomized-host-primitives-")
          ) {
            precustomStdinFeed = runOptions.stdinFeed
            const uiDir = path.join(fixtureDir, "src", "components", "ui")
            tier1PrecustomFiles = fs
              .readdirSync(uiDir)
              .filter((name) => name.endsWith(".tsx"))
              .sort()
            for (const fileName of tier1PrecustomFiles) {
              const primitive = fileName.slice(0, -".tsx".length)
              const content = fs.readFileSync(
                path.join(uiDir, fileName),
                "utf8",
              )
              expect(content).toContain(
                `CUSTOM_HOST_${primitive.toUpperCase().replaceAll("-", "_")}_SENTINEL`,
              )
            }
            if (options?.mutatePrimitive) {
              const targetPath = path.join(
                uiDir,
                `${options.mutatePrimitive}.tsx`,
              )
              fs.appendFileSync(targetPath, " ")
            }
          }
          simulateShadcnAdd(fixtureDir, args.slice(2), builtItemsByName)
        }
        return OK_COMMAND_RESULT
      },
    })

    const tier1Summary = await runCliVerification(
      { mode: "t2", tier: 1 },
      makeAdapters(),
    )
    expect(tier1Summary.scenariosRun).toEqual([
      "standard-at-alias",
      "custom-tilde-alias",
      "precustomized-host-primitives",
    ])
    expect(precustomStdinFeed).toBe("n\n")
    expect(tier1PrecustomFiles).toContain("button.tsx")
    expect(tier1PrecustomFiles).toContain("command.tsx")
    expect(tier1PrecustomFiles).toContain("drawer.tsx")
    expect(tier1PrecustomFiles).toContain("sheet.tsx")
    expect(tier1PrecustomFiles).not.toContain("calendar.tsx")

    // Mutating a single byte of a pre-customized host primitive fails before tsc
    const tscDirs: string[] = []
    const mutatingAdapters = makeAdapters({ mutatePrimitive: "button" })
    await expect(
      runCliVerification(
        { mode: "t2", tier: 1 },
        {
          ...mutatingAdapters,
          runCommand: async (command, args, runOptions) => {
            if (args[0] === "--noEmit" && runOptions?.cwd) {
              tscDirs.push(path.basename(runOptions.cwd))
            }
            return mutatingAdapters.runCommand!(command, args, runOptions)
          },
        },
      ),
    ).rejects.toThrow(
      /Pre-customized host primitive was overwritten or modified/,
    )
    expect(
      tscDirs.some((dir) =>
        dir.startsWith("shadcn-extended-precustomized-host-primitives-"),
      ),
    ).toBe(false)

    // Full (untiered) catalog derives all host primitives (including input-group and card)
    const registry = assembleRegistryObject()
    const expectedAllHosts = new Set<string>(["command"])
    const itemNames = new Set(registry.items.map((item) => String(item.name)))
    for (const item of registry.items) {
      if (!Array.isArray(item.registryDependencies)) continue
      for (const dep of item.registryDependencies) {
        if (
          typeof dep === "string" &&
          !dep.includes("/") &&
          !dep.startsWith("@") &&
          !itemNames.has(dep)
        ) {
          expectedAllHosts.add(dep)
        }
      }
    }
    let fullPrecustomPrimitives: string[] = []
    await expect(
      runCliVerification(
        { mode: "t2" },
        {
          buildRegistry: createFakeShadcnBuildAdapter(),
          runCommand: async (_command, args, runOptions) => {
            if (
              args[0] === "add" &&
              runOptions?.cwd &&
              path
                .basename(runOptions.cwd)
                .startsWith("shadcn-extended-precustomized-host-primitives-")
            ) {
              const uiDir = path.join(runOptions.cwd, "src", "components", "ui")
              fullPrecustomPrimitives = fs
                .readdirSync(uiDir)
                .filter((name) => name.endsWith(".tsx"))
                .map((name) => name.slice(0, -".tsx".length))
                .sort((a, b) => a.localeCompare(b, "en"))
              throw new Error("STOP_AFTER_PRECUSTOM_INSPECT")
            }
            return OK_COMMAND_RESULT
          },
        },
      ),
    ).rejects.toThrow("STOP_AFTER_PRECUSTOM_INSPECT")

    expect(fullPrecustomPrimitives).toEqual(
      [...expectedAllHosts].sort((a, b) => a.localeCompare(b, "en")),
    )
    expect(fullPrecustomPrimitives).toContain("input-group")
    expect(fullPrecustomPrimitives).toContain("card")
    expect(fullPrecustomPrimitives).not.toContain("calendar")
  })

  it("routes mode, tier, and --fixture scenarios and writes standard @/ vs custom ~/ fixture configs accurately", async () => {
    let builtItemsByName: ReadonlyMap<string, BuiltRegistryItem> = new Map()
    const observedConfigs = new Map<
      string,
      {
        readonly componentsJson: FixtureComponentsJson
        readonly tsconfigJson: FixtureTsconfigJson
      }
    >()

    const adapters: RunCliVerificationAdapters = {
      buildRegistry: (opts) => {
        const result = createFakeShadcnBuildAdapter()(opts)
        builtItemsByName = result.itemsByName
        return result
      },
      runCommand: async (_command, args, runOptions) => {
        if (args[0] === "add" && runOptions?.cwd) {
          const base = path.basename(runOptions.cwd)
          const scenarioKey = base
            .replace(/^shadcn-extended-/, "")
            .replace(/-[^-]+$/, "")
          observedConfigs.set(scenarioKey, {
            componentsJson: JSON.parse(
              fs.readFileSync(
                path.join(runOptions.cwd, "components.json"),
                "utf8",
              ),
            ) as FixtureComponentsJson,
            tsconfigJson: JSON.parse(
              fs.readFileSync(
                path.join(runOptions.cwd, "tsconfig.json"),
                "utf8",
              ),
            ) as FixtureTsconfigJson,
          })
          simulateShadcnAdd(runOptions.cwd, args.slice(2), builtItemsByName)
        }
        return OK_COMMAND_RESULT
      },
    }

    const t2Tier3 = await runCliVerification({ mode: "t2", tier: 3 }, adapters)
    expect(t2Tier3.scenariosRun).toEqual([
      "standard-at-alias",
      "custom-tilde-alias",
      "precustomized-host-primitives",
    ])
    expect(t2Tier3.isolatedFixturesRun).toContain("navbar-standard")
    expect(t2Tier3.isolatedFixturesRun).not.toContain("patterns-standard")

    const standardCfg = observedConfigs.get("standard-at-alias")
    expect(standardCfg?.componentsJson.style).toBe("base-nova")
    expect(standardCfg?.componentsJson.aliases.ui).toBe("@/components/ui")
    expect(standardCfg?.tsconfigJson.compilerOptions.paths).toHaveProperty(
      "@/*",
    )

    const tildeCfg = observedConfigs.get("custom-tilde-alias")
    expect(tildeCfg?.componentsJson.style).toBe("base-nova")
    expect(tildeCfg?.componentsJson.aliases.ui).toBe("~/ui-kit/primitives")
    expect(tildeCfg?.componentsJson.aliases.lib).toBe("~/shared")
    expect(tildeCfg?.componentsJson.aliases.hooks).toBe("~/composables")
    expect(tildeCfg?.tsconfigJson.compilerOptions.paths).toHaveProperty("~/*")
    expect(tildeCfg?.tsconfigJson.compilerOptions.paths).not.toHaveProperty(
      "@/*",
    )

    observedConfigs.clear()
    const multiStyleTier3 = await runCliVerification(
      { mode: "multi-style", tier: 3 },
      adapters,
    )
    expect(multiStyleTier3.scenariosRun).toEqual([
      "multi-style-base-nova",
      "multi-style-base-vega",
    ])
    expect(multiStyleTier3.isolatedFixturesRun).toEqual([
      "navbar-nav-list-multi-style-base-nova",
      "navbar-nav-list-multi-style-base-vega",
    ])
    expect(
      observedConfigs.get("multi-style-base-vega")?.componentsJson.style,
    ).toBe("base-vega")

    const fixtureOnly = await runCliVerification(
      {
        mode: "t2",
        fixtures: ["patterns-standard", "use-staged-value-standard"],
      },
      adapters,
    )
    expect(fixtureOnly.scenariosRun).toEqual([])
    expect(fixtureOnly.isolatedFixturesRun).toEqual([
      "patterns-standard",
      "use-staged-value-standard",
    ])
  })

  it("serves built artifacts over live 127.0.0.1 loopback HTTP and tears down builtDir, fixtureDir, and server in finally on mid-run failure", async () => {
    let capturedBuiltDir: string | null = null
    let capturedFixtureDir: string | null = null
    let capturedUrlPrefix: string | null = null

    await expect(
      runCliVerification(
        { mode: "t2", fixtures: ["patterns-standard"] },
        {
          rootDir: ROOT_DIR,
          buildRegistry: createFakeShadcnBuildAdapter({
            onBuildDir: (dir) => {
              capturedBuiltDir = dir
            },
          }),
          runCommand: async (_command, args, runOptions) => {
            if (args[0] === "add" && runOptions?.cwd) {
              capturedFixtureDir = runOptions.cwd
              const itemUrl = args[2]
              capturedUrlPrefix = itemUrl.slice(0, itemUrl.lastIndexOf("/"))
              expect(capturedUrlPrefix).toMatch(
                /^http:\/\/127\.0\.0\.1:\d+\/r$/,
              )

              expect(capturedBuiltDir).not.toBeNull()
              expect(fs.existsSync(capturedBuiltDir!)).toBe(true)
              expect(fs.existsSync(capturedFixtureDir)).toBe(true)

              const okRes = await fetch(`${capturedUrlPrefix}/patterns.json`)
              expect(okRes.status).toBe(200)
              expect(await okRes.json()).toMatchObject({ name: "patterns" })

              const missingRes = await fetch(
                `${capturedUrlPrefix}/does-not-exist.json`,
              )
              expect(missingRes.status).toBe(404)

              const traversalRes = await fetch(
                `${new URL(capturedUrlPrefix).origin}/not-r/patterns.json`,
              )
              expect(traversalRes.status).toBe(404)

              throw new Error("simulated mid-run CLI crash")
            }
            return OK_COMMAND_RESULT
          },
        },
      ),
    ).rejects.toThrow("simulated mid-run CLI crash")

    expect(capturedBuiltDir).not.toBeNull()
    expect(capturedFixtureDir).not.toBeNull()
    expect(capturedUrlPrefix).not.toBeNull()
    expect(fs.existsSync(capturedFixtureDir!)).toBe(false)
    expect(fs.existsSync(capturedBuiltDir!)).toBe(false)
    await expect(fetch(`${capturedUrlPrefix!}/patterns.json`)).rejects.toThrow()
  })

  it("rejects poisoned built artifacts (capability isolation or disallowed URL prefix) before installing any fixture and still cleans up", async () => {
    let builtDir: string | null = null
    let fixtureInstallAttempted = false

    await expect(
      runCliVerification(
        { mode: "t2", fixtures: ["patterns-standard"] },
        {
          buildRegistry: createFakeShadcnBuildAdapter({
            onBuildDir: (dir) => {
              builtDir = dir
            },
            mutateStagedItems: (itemsByName) => {
              const byInput = itemsByName.get("by-input")!
              itemsByName.set("by-input", {
                ...byInput,
                registryDependencies: ["drawer"],
              })
            },
          }),
          runCommand: async (_command, args) => {
            if (args[0] === "add") {
              fixtureInstallAttempted = true
            }
            return OK_COMMAND_RESULT
          },
        },
      ),
    ).rejects.toThrow(/drawer/i)

    expect(fixtureInstallAttempted).toBe(false)
    expect(builtDir).not.toBeNull()
    expect(fs.existsSync(builtDir!)).toBe(false)

    // Mismatched loopback URL prefix fails capability isolation too
    await expect(
      runCliVerification(
        { mode: "t2", fixtures: ["patterns-standard"] },
        {
          buildRegistry: createFakeShadcnBuildAdapter({
            mutateStagedItems: (itemsByName) => {
              const byInput = itemsByName.get("by-input")!
              itemsByName.set("by-input", {
                ...byInput,
                registryDependencies: [
                  "http://127.0.0.1:9999/r/use-input-capability.json",
                ],
              })
            },
          }),
          runCommand: async () => OK_COMMAND_RESULT,
        },
      ),
    ).rejects.toThrow(/disallowed URL/i)

    // Non-zero buildRegistry exit status fails fast and cleans up builtDir
    let failedBuildDir: string | null = null
    await expect(
      runCliVerification(
        { mode: "t2", fixtures: ["patterns-standard"] },
        {
          buildRegistry: (opts) => {
            failedBuildDir = opts.outputDir
            return {
              status: 2,
              outputDir: opts.outputDir,
              itemsByName: new Map(),
              registryIndex: null,
              builtFileNames: [],
            }
          },
          runCommand: async () => OK_COMMAND_RESULT,
        },
      ),
    ).rejects.toThrow(/exit status 2/)
    expect(failedBuildDir).not.toBeNull()
    expect(fs.existsSync(failedBuildDir!)).toBe(false)
  })
})

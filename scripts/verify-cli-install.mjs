import { spawn } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { assembleRegistryObject } from "./build-registry.mjs"
import {
  ICON_LIBRARY_PACKAGES,
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "./lib/capability-isolation.mjs"
import { extractImportSpecifiers, walkFiles } from "./lib/registry-scan.mjs"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const repoPkg = JSON.parse(
  fs.readFileSync(path.join(rootDir, "package.json"), "utf8"),
)

const INTERNAL_UI_ITEMS = new Set([
  "responsive-overlay",
  "responsive-action-sheet",
  "responsive-picker-frame",
  "selection-commit",
  "date-picker-base",
])

export const PRECUSTOMIZED_HOST_PRIMITIVES = Object.freeze([
  "accordion",
  "alert-dialog",
  "badge",
  "breadcrumb",
  "calendar",
  "command",
  "context-menu",
  "drawer",
  "hover-card",
  "menubar",
  "navigation-menu",
  "popover",
  "select",
  "sheet",
  "tooltip",
])

const PRECUSTOMIZED_SYNTHETIC_HOST_FILES = {
  command: [
    'import type { ReactNode } from "react"',
    "",
    "export function Command({ children }: { readonly children?: ReactNode }) {",
    '  return <div data-slot="custom-host-command">{children}</div>',
    "}",
    "",
  ].join("\n"),
}

const BARREL_FILENAMES = new Set([
  "index.ts",
  "index.tsx",
  "index.js",
  "index.jsx",
  "index.mjs",
  "index.cjs",
])

const SHELL_ESCAPE_RE = /[^A-Za-z0-9_/:.,=-]/

function quoteShellArg(arg) {
  if (!SHELL_ESCAPE_RE.test(arg)) {
    return arg
  }
  return `'${arg.replaceAll("'", "'\\''")}'`
}

export function parseVerifyCliArgs(argv) {
  let mode = "t2"
  let tier

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--multi-style") {
      mode = "multi-style"
    } else if (arg === "--tier" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10)
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error(`Invalid --tier value: ${argv[i + 1]}`)
      }
      tier = parsed
      i += 1
    } else if (arg.startsWith("--tier=")) {
      const raw = arg.slice("--tier=".length)
      const parsed = Number.parseInt(raw, 10)
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error(`Invalid --tier value: ${raw}`)
      }
      tier = parsed
    }
  }

  return { mode, tier }
}

export function collectTargetRegistryItems(registryObj, { tier } = {}) {
  const overlays = []
  const hooks = []
  const demos = []

  for (const item of registryObj.items ?? []) {
    if (typeof item.name !== "string") {
      continue
    }
    if (tier !== undefined && item.meta?.tier !== tier) {
      continue
    }
    if (item.type === "registry:ui" && !INTERNAL_UI_ITEMS.has(item.name)) {
      overlays.push(item.name)
    } else if (item.type === "registry:hook") {
      hooks.push(item.name)
    } else if (
      item.type === "registry:component" &&
      item.name.endsWith("-demo")
    ) {
      demos.push(item.name)
    }
  }

  overlays.sort((a, b) => a.localeCompare(b, "en"))
  hooks.sort((a, b) => a.localeCompare(b, "en"))
  demos.sort((a, b) => a.localeCompare(b, "en"))

  return {
    overlays,
    hooks,
    demos,
    allTargetNames: [...overlays, ...hooks, ...demos],
  }
}

export function createFixtureConfig({ style, aliasMode }) {
  const aliases =
    aliasMode === "tilde"
      ? {
          components: "~/ui-kit",
          utils: "~/shared/utils",
          ui: "~/ui-kit/primitives",
          lib: "~/shared",
          hooks: "~/composables",
        }
      : {
          components: "@/components",
          utils: "@/lib/utils",
          ui: "@/components/ui",
          lib: "@/lib",
          hooks: "@/hooks",
        }

  const paths =
    aliasMode === "tilde" ? { "~/*": ["./src/*"] } : { "@/*": ["./src/*"] }

  const componentsJson = {
    $schema: "https://ui.shadcn.com/schema.json",
    style,
    rsc: false,
    tsx: true,
    tailwind: {
      config: "",
      css: "src/index.css",
      baseColor: "neutral",
      cssVariables: true,
      prefix: "",
    },
    iconLibrary: "lucide",
    rtl: false,
    aliases,
    menuColor: "default",
    menuAccent: "subtle",
    registries: {},
  }

  const tsconfigJson = {
    compilerOptions: {
      target: "ES2022",
      lib: ["ES2022", "DOM", "DOM.Iterable"],
      module: "ESNext",
      moduleResolution: "bundler",
      allowImportingTsExtensions: true,
      noEmit: true,
      jsx: "react-jsx",
      strict: true,
      skipLibCheck: true,
      paths,
    },
    include: ["src"],
  }

  return { componentsJson, tsconfigJson }
}

export function findUnrewrittenAliasImports(srcDir, forbiddenPrefix = "@/") {
  const violations = []
  for (const filePath of walkFiles(srcDir)) {
    if (!/\.(ts|tsx|js|jsx|mts|mjs)$/.test(filePath)) {
      continue
    }
    const content = fs.readFileSync(filePath, "utf8")
    for (const specifier of extractImportSpecifiers(content)) {
      if (specifier.startsWith(forbiddenPrefix)) {
        violations.push({
          file: path.relative(srcDir, filePath),
          specifier,
        })
      }
    }
  }
  return violations
}

export async function startLoopbackRegistryServer(outputDir) {
  const resolvedRoot = path.resolve(outputDir)

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1")
    if (!reqUrl.pathname.startsWith("/r/")) {
      res.writeHead(404, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: "Not found" }))
      return
    }

    const relFile = reqUrl.pathname.slice("/r/".length)
    if (
      relFile.length === 0 ||
      relFile.includes("..") ||
      relFile.includes("/") ||
      !relFile.endsWith(".json")
    ) {
      res.writeHead(404, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: "Not found" }))
      return
    }

    const fullPath = path.resolve(resolvedRoot, relFile)
    if (
      !fullPath.startsWith(`${resolvedRoot}${path.sep}`) ||
      !fs.existsSync(fullPath)
    ) {
      res.writeHead(404, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: "Not found" }))
      return
    }

    const payload = fs.readFileSync(fullPath, "utf8")
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" })
    res.end(payload)
  })

  await new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, "127.0.0.1", () => resolve())
  })

  const address = server.address()
  if (!address || typeof address === "string") {
    server.close()
    throw new Error("Failed to bind ephemeral 127.0.0.1 loopback server")
  }

  return {
    port: address.port,
    urlPrefix: `http://127.0.0.1:${address.port}/r`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => {
          if (err) {
            reject(err)
          } else {
            resolve()
          }
        })
      }),
  }
}

function runCommandOrThrow(command, args, options = {}) {
  const { timeout: timeoutMs = 180_000, ...spawnOptions } = options

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      ...spawnOptions,
    })

    let stdout = ""
    let stderr = ""
    let timedOut = false

    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk)
    })
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk)
    })

    const timer = setTimeout(() => {
      timedOut = true
      child.kill("SIGTERM")
      setTimeout(() => child.kill("SIGKILL"), 5_000).unref()
    }, timeoutMs)

    child.once("error", (error) => {
      clearTimeout(timer)
      reject(
        new Error(
          `Command failed to spawn (${command} ${args.join(" ")}): ${error.message}`,
        ),
      )
    })

    child.once("close", (code, signal) => {
      clearTimeout(timer)
      if (timedOut) {
        reject(
          new Error(
            [
              `Command timed out after ${timeoutMs}ms: ${command} ${args.join(" ")}`,
              stdout ? `--- stdout ---\n${stdout}` : "",
              stderr ? `--- stderr ---\n${stderr}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
          ),
        )
        return
      }
      if (code !== 0) {
        reject(
          new Error(
            [
              `Command failed (exit ${code ?? signal}): ${command} ${args.join(" ")}`,
              stdout ? `--- stdout ---\n${stdout}` : "",
              stderr ? `--- stderr ---\n${stderr}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
          ),
        )
        return
      }
      resolve({ status: code, stdout, stderr })
    })
  })
}

export function scaffoldPrecustomizedHostPrimitives(uiDir) {
  fs.mkdirSync(uiDir, { recursive: true })
  const sentinels = new Map()

  for (const primitive of PRECUSTOMIZED_HOST_PRIMITIVES) {
    const stockPath = path.join(
      rootDir,
      "src",
      "components",
      "ui",
      `${primitive}.tsx`,
    )
    const baseSource = fs.existsSync(stockPath)
      ? fs.readFileSync(stockPath, "utf8")
      : PRECUSTOMIZED_SYNTHETIC_HOST_FILES[primitive]

    if (typeof baseSource !== "string") {
      throw new Error(
        `Unable to scaffold pre-customized host primitive "${primitive}": missing stock file and synthetic template`,
      )
    }

    const sentinelTag = `CUSTOM_HOST_${primitive.toUpperCase().replaceAll("-", "_")}_SENTINEL`
    const destPath = path.join(uiDir, `${primitive}.tsx`)
    const customizedContent = `${baseSource}\n// ${sentinelTag}\n`
    fs.writeFileSync(destPath, customizedContent, "utf8")
    sentinels.set(destPath, customizedContent)
  }

  return sentinels
}

export function verifyBuiltCapabilityIsolation(builtDir) {
  const builtItemsMap = loadBuiltRegistryItemsMap(builtDir)
  const errors = validateCapabilityIsolation(builtItemsMap)
  if (errors.length > 0) {
    throw new Error(
      `Built registry capability isolation failed:\n${errors.map((err) => `  - ${err}`).join("\n")}`,
    )
  }
  return builtItemsMap.size
}

function resolveAliasToSrcPath(alias, fixtureDir) {
  if (alias.startsWith("@/")) {
    return path.join(fixtureDir, "src", alias.slice(2))
  }
  if (alias.startsWith("~/")) {
    return path.join(fixtureDir, "src", alias.slice(2))
  }
  throw new Error(`Unsupported test fixture alias: ${alias}`)
}

function scaffoldConsumerFixture({
  fixtureDir,
  style,
  aliasMode,
  precustomizeHostPrimitives,
}) {
  fs.mkdirSync(path.join(fixtureDir, "src"), { recursive: true })

  const { componentsJson, tsconfigJson } = createFixtureConfig({
    style,
    aliasMode,
  })

  const fixturePkg = {
    name: `consumer-fixture-${style}-${aliasMode}`,
    version: "0.0.0",
    private: true,
    type: "module",
    dependencies: {
      "class-variance-authority":
        repoPkg.dependencies["class-variance-authority"],
      clsx: repoPkg.dependencies.clsx,
      react: repoPkg.dependencies.react,
      "react-dom": repoPkg.dependencies["react-dom"],
      "tailwind-merge": repoPkg.dependencies["tailwind-merge"],
    },
    devDependencies: {
      "@types/react": repoPkg.devDependencies["@types/react"],
      "@types/react-dom": repoPkg.devDependencies["@types/react-dom"],
      tailwindcss: repoPkg.devDependencies.tailwindcss,
      "tw-animate-css": repoPkg.devDependencies["tw-animate-css"],
      typescript: repoPkg.devDependencies.typescript,
    },
  }

  fs.writeFileSync(
    path.join(fixtureDir, "package.json"),
    `${JSON.stringify(fixturePkg, null, 2)}\n`,
    "utf8",
  )
  fs.writeFileSync(
    path.join(fixtureDir, "components.json"),
    `${JSON.stringify(componentsJson, null, 2)}\n`,
    "utf8",
  )
  fs.writeFileSync(
    path.join(fixtureDir, "tsconfig.json"),
    `${JSON.stringify(tsconfigJson, null, 2)}\n`,
    "utf8",
  )
  fs.writeFileSync(
    path.join(fixtureDir, "src", "index.css"),
    `@import "tailwindcss";\n@import "tw-animate-css";\n`,
    "utf8",
  )

  const utilsBase = resolveAliasToSrcPath(
    componentsJson.aliases.utils,
    fixtureDir,
  )
  fs.mkdirSync(path.dirname(utilsBase), { recursive: true })
  fs.writeFileSync(
    `${utilsBase}.ts`,
    fs.readFileSync(path.join(rootDir, "src", "lib", "utils.ts"), "utf8"),
    "utf8",
  )

  let sentinels = new Map()
  if (precustomizeHostPrimitives) {
    const uiDir = resolveAliasToSrcPath(componentsJson.aliases.ui, fixtureDir)
    sentinels = scaffoldPrecustomizedHostPrimitives(uiDir)
  }

  return { componentsJson, sentinels }
}

function writeConsumerSmokeFile({
  fixtureDir,
  componentsJson,
  targets,
  includeBadgeImport,
}) {
  const lines = []
  let idx = 0

  for (const overlay of targets.overlays) {
    lines.push(
      `import * as Overlay${idx} from "${componentsJson.aliases.ui}/${overlay}"`,
    )
    idx += 1
  }

  for (const hook of targets.hooks) {
    lines.push(
      `import * as Hook${idx} from "${componentsJson.aliases.hooks}/${hook}"`,
    )
    idx += 1
  }

  for (const demo of targets.demos) {
    lines.push(
      `import * as Demo${idx} from "${componentsJson.aliases.components}/${demo}"`,
    )
    idx += 1
  }

  if (includeBadgeImport) {
    lines.push(`import { Badge } from "${componentsJson.aliases.ui}/badge"`)
    lines.push(
      `import { Command as CustomHostCommand } from "${componentsJson.aliases.ui}/command"`,
    )
  }

  const refs = Array.from({ length: idx }, (_, i) => {
    if (i < targets.overlays.length) {
      return `Overlay${i}`
    }
    if (i < targets.overlays.length + targets.hooks.length) {
      return `Hook${i}`
    }
    return `Demo${i}`
  })

  if (includeBadgeImport) {
    refs.push("Badge", "CustomHostCommand")
  }

  lines.push(`export const verifiedExports = [${refs.join(", ")}] as const`)

  fs.writeFileSync(
    path.join(fixtureDir, "src", "__consumer_smoke__.tsx"),
    `${lines.join("\n")}\n`,
    "utf8",
  )
}

function assertNoBarrelFiles(srcDir) {
  for (const filePath of walkFiles(srcDir)) {
    const baseName = path.basename(filePath)
    if (BARREL_FILENAMES.has(baseName)) {
      throw new Error(
        `Barrel file emitted inside consumer fixture: ${path.relative(srcDir, filePath)}`,
      )
    }
  }
}

async function verifyFixture({
  name,
  style,
  aliasMode,
  precustomizeHostPrimitives = false,
  urlPrefix,
  targets,
  shadcnBin,
  tscBin,
}) {
  const fixtureDir = fs.mkdtempSync(
    path.join(os.tmpdir(), `shadcn-extended-${name}-`),
  )

  try {
    console.log(
      `\n[verify-cli] Fixture: ${name} (style=${style}, alias=${aliasMode})`,
    )
    const { componentsJson, sentinels } = scaffoldConsumerFixture({
      fixtureDir,
      style,
      aliasMode,
      precustomizeHostPrimitives,
    })

    // Install base consumer dependencies cleanly from pnpm's local store.
    await runCommandOrThrow("pnpm", ["install", "--prefer-offline"], {
      cwd: fixtureDir,
      env: {
        ...process.env,
        npm_config_prefer_offline: "true",
      },
    })

    const itemUrls = targets.allTargetNames.map(
      (itemName) => `${urlPrefix}/${itemName}.json`,
    )

    // Pipe `yes n |` to `shadcn add --yes` per shadcn-guardrails known issue
    // `add-overwrite-prompt` so overwrite prompts on pre-customized host
    // primitives never hang in non-TTY runs.
    const addCommand = `yes n | ${quoteShellArg(shadcnBin)} add --yes ${itemUrls.map(quoteShellArg).join(" ")}`
    await runCommandOrThrow("sh", ["-c", addCommand], {
      cwd: fixtureDir,
      env: {
        ...process.env,
        npm_config_prefer_offline: "true",
      },
    })

    const srcDir = path.join(fixtureDir, "src")
    assertNoBarrelFiles(srcDir)

    if (aliasMode === "tilde") {
      const violations = findUnrewrittenAliasImports(srcDir, "@/")
      if (violations.length > 0) {
        throw new Error(
          `Found unrewritten "@/" imports in custom "~/" fixture:\n${violations.map((v) => `  - ${v.file}: ${v.specifier}`).join("\n")}`,
        )
      }
    }

    for (const [sentinelPath, expectedContent] of sentinels.entries()) {
      const actualContent = fs.readFileSync(sentinelPath, "utf8")
      if (actualContent !== expectedContent) {
        throw new Error(
          `Pre-customized host primitive was overwritten or modified: ${sentinelPath}`,
        )
      }
    }

    writeConsumerSmokeFile({
      fixtureDir,
      componentsJson,
      targets,
      includeBadgeImport: precustomizeHostPrimitives,
    })

    await runCommandOrThrow(tscBin, ["--noEmit"], {
      cwd: fixtureDir,
    })

    console.log(`[verify-cli] PASS: ${name}`)
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true })
  }
}

async function verifyIsolatedCapabilityInstall({
  name,
  itemName,
  urlPrefix,
  shadcnBin,
  tscBin,
  requiredBasenames,
  forbiddenBasenames,
  forbidIconImportsInBasenames = [],
  forbidPackageJsonDeps = [],
  installHostIconLibraryForTypecheck = false,
}) {
  const fixtureDir = fs.mkdtempSync(
    path.join(os.tmpdir(), `shadcn-extended-isolation-${name}-`),
  )

  try {
    console.log(
      `\n[verify-cli] Capability-isolation install fixture: ${name} (${itemName})`,
    )
    const { componentsJson } = scaffoldConsumerFixture({
      fixtureDir,
      style: "base-nova",
      aliasMode: "standard",
      precustomizeHostPrimitives: false,
    })

    await runCommandOrThrow("pnpm", ["install", "--prefer-offline"], {
      cwd: fixtureDir,
      env: {
        ...process.env,
        npm_config_prefer_offline: "true",
      },
    })

    const itemUrl = `${urlPrefix}/${itemName}.json`
    const addCommand = `yes n | ${quoteShellArg(shadcnBin)} add --yes ${quoteShellArg(itemUrl)}`
    await runCommandOrThrow("sh", ["-c", addCommand], {
      cwd: fixtureDir,
      env: {
        ...process.env,
        npm_config_prefer_offline: "true",
      },
    })

    if (forbidPackageJsonDeps.length > 0) {
      const installedPkg = JSON.parse(
        fs.readFileSync(path.join(fixtureDir, "package.json"), "utf8"),
      )
      const installedDeps = new Set([
        ...Object.keys(installedPkg.dependencies ?? {}),
        ...Object.keys(installedPkg.devDependencies ?? {}),
      ])
      for (const forbiddenPkg of forbidPackageJsonDeps) {
        if (installedDeps.has(forbiddenPkg)) {
          throw new Error(
            `Capability isolation violation on installed "${itemName}": forbidden npm package "${forbiddenPkg}" was added to package.json`,
          )
        }
      }
    }

    const srcDir = path.join(fixtureDir, "src")
    assertNoBarrelFiles(srcDir)

    const installedFiles = walkFiles(srcDir)
    const installedByBase = new Map(
      installedFiles.map((filePath) => [path.basename(filePath), filePath]),
    )

    for (const requiredBase of requiredBasenames) {
      if (!installedByBase.has(requiredBase)) {
        throw new Error(
          `Isolated install "${itemName}" missing expected file "${requiredBase}" (found: ${[...installedByBase.keys()].sort().join(", ")})`,
        )
      }
    }

    for (const forbiddenBase of forbiddenBasenames) {
      if (installedByBase.has(forbiddenBase)) {
        throw new Error(
          `Capability isolation violation on installed "${itemName}": forbidden file "${forbiddenBase}" was installed`,
        )
      }
    }

    for (const baseName of forbidIconImportsInBasenames) {
      const filePath = installedByBase.get(baseName)
      if (!filePath) {
        continue
      }
      const content = fs.readFileSync(filePath, "utf8")
      for (const specifier of extractImportSpecifiers(content)) {
        if (
          ICON_LIBRARY_PACKAGES.some(
            (pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`),
          )
        ) {
          throw new Error(
            `Capability isolation violation on installed "${itemName}": "${baseName}" imports forbidden icon package "${specifier}"`,
          )
        }
      }
    }

    if (installHostIconLibraryForTypecheck) {
      // Stock shadcn/ui host `sheet.tsx` uses the project's configured iconLibrary (`lucide-react`).
      // Install it strictly AFTER verifying that `shadcn add` itself added zero icon libraries.
      await runCommandOrThrow(
        "pnpm",
        [
          "add",
          "--prefer-offline",
          `lucide-react@${repoPkg.dependencies["lucide-react"]}`,
        ],
        {
          cwd: fixtureDir,
          env: {
            ...process.env,
            npm_config_prefer_offline: "true",
          },
        },
      )
    }

    writeConsumerSmokeFile({
      fixtureDir,
      componentsJson,
      targets: { overlays: [itemName], hooks: [], demos: [] },
      includeBadgeImport: false,
    })

    await runCommandOrThrow(tscBin, ["--noEmit"], {
      cwd: fixtureDir,
    })

    console.log(`[verify-cli] PASS: isolation-${name}`)
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true })
  }
}

async function runCliVerification({ mode, tier }) {
  const shadcnBin = path.join(rootDir, "node_modules", ".bin", "shadcn")
  const tscBin = path.join(rootDir, "node_modules", ".bin", "tsc")

  // 1. Validate full source registry.
  console.log("[verify-cli] Validating source registry.json...")
  await runCommandOrThrow("pnpm", ["registry:validate"], { cwd: rootDir })

  const registryObj = assembleRegistryObject()
  const targets = collectTargetRegistryItems(registryObj, { tier })
  if (targets.allTargetNames.length === 0) {
    throw new Error(
      `No target registry items discovered in registry.json${tier !== undefined ? ` for tier ${tier}` : ""}`,
    )
  }

  // 2. Start ephemeral 127.0.0.1 loopback server and build flat artifacts with REGISTRY_DEP_PREFIX.
  const builtDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "shadcn-extended-built-r-"),
  )
  const server = await startLoopbackRegistryServer(builtDir)

  try {
    console.log(
      `[verify-cli] Building flat registry artifacts for ${server.urlPrefix}...`,
    )
    await runCommandOrThrow(
      "node",
      ["scripts/build-registry.mjs", "--output", builtDir],
      {
        cwd: rootDir,
        env: {
          ...process.env,
          REGISTRY_DEP_PREFIX: server.urlPrefix,
        },
      },
    )

    // Verify internal GitHub deps were rewritten cleanly in built artifacts.
    for (const fileName of fs.readdirSync(builtDir)) {
      if (!fileName.endsWith(".json")) {
        continue
      }
      const raw = fs.readFileSync(path.join(builtDir, fileName), "utf8")
      if (raw.includes("Jbmanllr/shadcn-extended/")) {
        throw new Error(
          `Unrewritten GitHub registryDependency found in built artifact ${fileName}`,
        )
      }
    }

    // Verify strict Tier 2 + Tier 3 capability isolation across built flat dependency graphs.
    const verifiedBuiltCount = verifyBuiltCapabilityIsolation(builtDir)
    console.log(
      `[verify-cli] Built artifact capability isolation passed (${verifiedBuiltCount} built items verified).`,
    )

    const scenarios =
      mode === "multi-style"
        ? [
            {
              name: "multi-style-base-nova",
              style: "base-nova",
              aliasMode: "standard",
            },
            {
              name: "multi-style-base-vega",
              style: "base-vega",
              aliasMode: "standard",
            },
          ]
        : [
            {
              name: "standard-at-alias",
              style: "base-nova",
              aliasMode: "standard",
            },
            {
              name: "custom-tilde-alias",
              style: "base-nova",
              aliasMode: "tilde",
            },
            {
              name: "precustomized-host-primitives",
              style: "base-nova",
              aliasMode: "standard",
              precustomizeHostPrimitives: true,
            },
          ]

    for (const scenario of scenarios) {
      await verifyFixture({
        ...scenario,
        urlPrefix: server.urlPrefix,
        targets,
        shadcnBin,
        tscBin,
      })
    }

    // Verify real installed filesystem capability isolation for key Tier 3 items in T2 mode.
    if (mode === "t2") {
      const targetOverlaySet = new Set(targets.overlays)
      if (targetOverlaySet.has("hybrid-tooltip")) {
        await verifyIsolatedCapabilityInstall({
          name: "hybrid-tooltip",
          itemName: "hybrid-tooltip",
          urlPrefix: server.urlPrefix,
          shadcnBin,
          tscBin,
          requiredBasenames: [
            "hybrid-tooltip.tsx",
            "tooltip.tsx",
            "popover.tsx",
            "use-input-capability.ts",
            "media-query-store.ts",
            "input-capability-context.ts",
          ],
          forbiddenBasenames: [
            "drawer.tsx",
            "sheet.tsx",
            "responsive-engine.ts",
            "use-responsive-surface.ts",
            "responsive-overlay.tsx",
          ],
        })
      }

      if (targetOverlaySet.has("responsive-alert-dialog")) {
        await verifyIsolatedCapabilityInstall({
          name: "responsive-alert-dialog",
          itemName: "responsive-alert-dialog",
          urlPrefix: server.urlPrefix,
          shadcnBin,
          tscBin,
          requiredBasenames: [
            "responsive-alert-dialog.tsx",
            "responsive-overlay.tsx",
            "input-capability-context.ts",
            "alert-dialog.tsx",
            "drawer.tsx",
            "sheet.tsx",
          ],
          forbiddenBasenames: ["use-input-capability.ts"],
          forbidPackageJsonDeps: ICON_LIBRARY_PACKAGES,
          installHostIconLibraryForTypecheck: true,
          forbidIconImportsInBasenames: [
            "responsive-alert-dialog.tsx",
            "responsive-overlay.tsx",
            "use-responsive-surface.ts",
            "responsive-engine.ts",
            "media-query-store.ts",
            "input-capability-context.ts",
            "responsive-provider.tsx",
            "responsive-config.ts",
            "responsive-overlay-handle.ts",
          ],
        })
      }
    }

    console.log(
      `\n[verify-cli] All ${scenarios.length} hermetic CLI fixture(s) passed (${mode} mode${tier !== undefined ? `, tier ${tier}` : ""}, ${targets.allTargetNames.length} items installed per fixture).`,
    )
  } finally {
    await server.close()
    fs.rmSync(builtDir, { recursive: true, force: true })
  }
}

async function main() {
  const options = parseVerifyCliArgs(process.argv.slice(2))
  await runCliVerification(options)
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}

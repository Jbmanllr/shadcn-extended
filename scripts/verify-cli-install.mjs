import { spawn } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  assembleRegistryObject,
  validateRegistryJsonFreshness,
} from "./build-registry.mjs"
import {
  ICON_LIBRARY_PACKAGES,
  loadBuiltRegistryItemsMap,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "./lib/capability-isolation.mjs"
import { serializeManifestCssTree } from "./lib/css-syntax.mjs"
import { validateManifestCssMirrorSync } from "./lib/governance-invariants.mjs"
import { signalProcessGroup } from "./lib/process-group.mjs"
import {
  BARREL_FILENAMES,
  extractImportSpecifiers,
  INTERNAL_GITHUB_PREFIX,
  INTERNAL_UI_ITEMS,
  isPackageMatch,
  normalizeRegistryDependencyName,
  registryUiEntryName,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  walkFiles,
} from "./lib/registry-scan.mjs"
import {
  buildActionBarSmokeSource,
  buildAdaptiveDialogSheetCssSmokeSource,
  buildCornerMarksSmokeSource,
  buildDateTimePickerSmokeSource,
  buildDrawerKeyboardShellSmokeSource,
  buildGridIntersectionsSmokeSource,
  buildGridSmokeSource,
  buildIsolatedCapabilityFixtures as buildIsolatedCapabilityFixturesWithRegistry,
  buildMenuListSmokeSource,
  buildNavbarNavListSmokeSource,
  buildNavbarSmokeSource,
  buildNavListSmokeSource,
  buildPatternsSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
  createZeroDepBarHookSpecs,
  validateInstalledConsumerCss,
} from "./lib/verify-cli-fixtures.mjs"

const rootDir = ROOT_DIR

let cachedDefaultRegistryObj = null
let cachedRepoPkg = null

function getDefaultRegistryObj() {
  if (cachedDefaultRegistryObj === null) {
    cachedDefaultRegistryObj = assembleRegistryObject()
  }
  return cachedDefaultRegistryObj
}

function getRepoPkg() {
  if (cachedRepoPkg === null) {
    cachedRepoPkg = JSON.parse(
      fs.readFileSync(path.join(rootDir, "package.json"), "utf8"),
    )
  }
  return cachedRepoPkg
}

export function getZeroDepBarHookSpecs(registryObj = getDefaultRegistryObj()) {
  return createZeroDepBarHookSpecs(registryObj)
}

export function buildIsolatedCapabilityFixtures({
  targets,
  mode,
  tier,
  registryObj = getDefaultRegistryObj(),
}) {
  return buildIsolatedCapabilityFixturesWithRegistry({
    targets,
    mode,
    tier,
    registryObj,
  })
}

export {
  buildActionBarSmokeSource,
  buildAdaptiveDialogSheetCssSmokeSource,
  buildCornerMarksSmokeSource,
  buildDateTimePickerSmokeSource,
  buildDrawerKeyboardShellSmokeSource,
  buildGridIntersectionsSmokeSource,
  buildGridSmokeSource,
  buildMenuListSmokeSource,
  buildNavbarNavListSmokeSource,
  buildNavbarSmokeSource,
  buildNavListSmokeSource,
  buildPatternsSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
  validateInstalledConsumerCss,
}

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

export function collectPrecustomizedHostPrimitives(
  registryObj = getDefaultRegistryObj(),
  targets = undefined,
) {
  const itemsByName = new Map()
  for (const item of registryObj.items ?? []) {
    if (typeof item?.name === "string" && item.name.length > 0) {
      itemsByName.set(item.name, item)
    }
  }

  const queue =
    targets !== undefined
      ? [...(targets.allTargetNames ?? [])]
      : [...itemsByName.keys()]
  const visited = new Set(queue)
  const primitives = new Set(Object.keys(PRECUSTOMIZED_SYNTHETIC_HOST_FILES))

  while (queue.length > 0) {
    const currentName = queue.shift()
    const item = itemsByName.get(currentName)
    if (!item) {
      continue
    }
    for (const dep of item.registryDependencies ?? []) {
      if (typeof dep !== "string" || dep.length === 0) {
        continue
      }
      if (dep.startsWith(INTERNAL_GITHUB_PREFIX)) {
        const internalName = dep.slice(INTERNAL_GITHUB_PREFIX.length)
        if (itemsByName.has(internalName) && !visited.has(internalName)) {
          visited.add(internalName)
          queue.push(internalName)
        }
        continue
      }
      if (
        dep.startsWith("http://") ||
        dep.startsWith("https://") ||
        dep.includes("/") ||
        dep.startsWith("@")
      ) {
        const normalized = normalizeRegistryDependencyName(dep)
        if (itemsByName.has(normalized) && !visited.has(normalized)) {
          visited.add(normalized)
          queue.push(normalized)
        }
        continue
      }
      if (itemsByName.has(dep)) {
        if (!visited.has(dep)) {
          visited.add(dep)
          queue.push(dep)
        }
        continue
      }
      primitives.add(dep)
    }
  }

  return Object.freeze([...primitives].sort((a, b) => a.localeCompare(b, "en")))
}

function parseTierValue(raw) {
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw)) {
    throw new Error(`Invalid --tier value: ${JSON.stringify(raw)}`)
  }
  return Number.parseInt(raw, 10)
}

export function parseVerifyCliArgs(argv) {
  let mode = "t2"
  let tier
  const fixtures = []

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--multi-style") {
      mode = "multi-style"
    } else if (arg === "--tier") {
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-") || next.length === 0) {
        throw new Error("Flag --tier requires a positive integer argument.")
      }
      tier = parseTierValue(next)
      i += 1
    } else if (arg.startsWith("--tier=")) {
      tier = parseTierValue(arg.slice("--tier=".length))
    } else if (arg === "--fixture") {
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-") || next.length === 0) {
        throw new Error("Flag --fixture requires a non-empty fixture name.")
      }
      fixtures.push(next)
      i += 1
    } else if (arg.startsWith("--fixture=")) {
      const value = arg.slice("--fixture=".length)
      if (value.length === 0 || value.startsWith("-")) {
        throw new Error("Flag --fixture requires a non-empty fixture name.")
      }
      fixtures.push(value)
    } else {
      throw new Error(`Unknown verify-cli-install flag: "${arg}"`)
    }
  }

  return { mode, tier, fixtures }
}

export function collectTargetRegistryItems(registryObj, { tier } = {}) {
  const overlays = []
  const hooks = []
  const demos = []
  const styles = []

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
    } else if (item.type === "registry:style") {
      styles.push(item.name)
    }
  }

  overlays.sort((a, b) => a.localeCompare(b, "en"))
  hooks.sort((a, b) => a.localeCompare(b, "en"))
  demos.sort((a, b) => a.localeCompare(b, "en"))
  styles.sort((a, b) => a.localeCompare(b, "en"))

  return {
    overlays,
    hooks,
    demos,
    styles,
    allTargetNames: [...overlays, ...hooks, ...demos, ...styles],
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
    if (!SOURCE_EXTENSIONS_RE.test(filePath)) {
      continue
    }
    const content = fs.readFileSync(filePath, "utf8")
    for (const specifier of extractImportSpecifiers(content, filePath)) {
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

export function runCommandOrThrow(command, args, options = {}) {
  const { timeout: timeoutMs = 180_000, stdinFeed, ...spawnOptions } = options

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: [stdinFeed ? "pipe" : "ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
      ...spawnOptions,
    })

    let stdout = ""
    let stderr = ""
    let timedOut = false
    let killEscalationTimer = null

    let feeding = typeof stdinFeed === "string" && stdinFeed.length > 0
    const stopFeed = () => {
      feeding = false
      child.stdin?.off("drain", pumpFeed)
    }
    const pumpFeed = () => {
      if (
        !feeding ||
        !child.stdin ||
        child.stdin.destroyed ||
        !child.stdin.writable
      ) {
        return
      }
      const chunk = stdinFeed.repeat(256)
      while (feeding && child.stdin.writable && !child.stdin.destroyed) {
        if (!child.stdin.write(chunk)) {
          child.stdin.once("drain", pumpFeed)
          return
        }
      }
    }
    if (feeding && child.stdin) {
      child.stdin.on("error", stopFeed)
      child.stdin.once("close", stopFeed)
      child.once("exit", stopFeed)
      pumpFeed()
    }

    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk)
    })
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk)
    })

    const timer = setTimeout(() => {
      timedOut = true
      stopFeed()
      signalProcessGroup(child, "SIGTERM")
      killEscalationTimer = setTimeout(() => {
        signalProcessGroup(child, "SIGKILL")
      }, 2_000)
      killEscalationTimer.unref()
    }, timeoutMs)

    const clearTimers = () => {
      clearTimeout(timer)
      if (killEscalationTimer !== null) {
        clearTimeout(killEscalationTimer)
        killEscalationTimer = null
      }
    }

    child.once("error", (error) => {
      stopFeed()
      clearTimers()
      reject(
        new Error(
          `Command failed to spawn (${command} ${args.join(" ")}): ${error.message}`,
        ),
      )
    })

    child.once("close", (code, signal) => {
      stopFeed()
      clearTimers()
      if (timedOut) {
        signalProcessGroup(child, "SIGKILL")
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

export function scaffoldPrecustomizedHostPrimitives(
  uiDir,
  primitives = collectPrecustomizedHostPrimitives(),
) {
  fs.mkdirSync(uiDir, { recursive: true })
  const sentinels = new Map()

  for (const primitive of primitives) {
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

export function verifyBuiltCapabilityIsolation(
  builtDir,
  { strictRuleKeys = true, allowedRegistryDepUrlPrefix = null } = {},
) {
  const builtItemsMap = loadBuiltRegistryItemsMap(builtDir)
  const errors = validateCapabilityIsolation(builtItemsMap, {
    strictRuleKeys,
    allowedRegistryDepUrlPrefix,
  })
  if (errors.length > 0) {
    throw new Error(
      `Built registry capability isolation failed:\n${errors.map((err) => `  - ${err}`).join("\n")}`,
    )
  }
  return builtItemsMap.size
}

const SHADCN_EXTENDED_UI_TARGET_PREFIX = "@ui/shadcn-extended/"

export function collectAllowedHostExtendedBasenames(
  itemNames,
  registryObj = getDefaultRegistryObj(),
) {
  const itemsByName = new Map()
  for (const item of registryObj.items ?? []) {
    if (typeof item?.name === "string" && item.name.length > 0) {
      itemsByName.set(item.name, item)
    }
  }

  const hostUiBasenames = new Set()
  const extendedUiBasenames = new Set()
  for (const itemName of itemNames) {
    if (!itemsByName.has(itemName)) {
      continue
    }
    const graph = resolveTransitiveRegistryGraph(itemName, itemsByName)
    for (const depName of graph.registryDependencies) {
      if (!itemsByName.has(depName)) {
        hostUiBasenames.add(`${depName}.tsx`)
      }
    }
    for (const internalName of graph.visitedInternal) {
      for (const file of itemsByName.get(internalName)?.files ?? []) {
        if (
          typeof file?.target === "string" &&
          file.target.startsWith(SHADCN_EXTENDED_UI_TARGET_PREFIX)
        ) {
          const relTarget = file.target.slice(
            SHADCN_EXTENDED_UI_TARGET_PREFIX.length,
          )
          if (relTarget.length > 0 && !relTarget.includes("/")) {
            extendedUiBasenames.add(relTarget)
          }
        }
      }
    }
  }

  const coexistence = new Set()
  for (const base of extendedUiBasenames) {
    if (hostUiBasenames.has(base)) {
      coexistence.add(base)
    }
  }
  return coexistence
}

export function indexInstalledFilesByBasename({
  installedFiles,
  uiDir,
  itemLabel,
  allowedHostExtendedBasenames = new Set(),
}) {
  const filesByBase = new Map()
  for (const filePath of installedFiles) {
    const base = path.basename(filePath)
    const group = filesByBase.get(base)
    if (group) {
      group.push(filePath)
    } else {
      filesByBase.set(base, [filePath])
    }
  }

  const resolvedUiDir = path.resolve(uiDir)
  const resolvedExtendedUiDir = path.resolve(resolvedUiDir, "shadcn-extended")

  for (const [base, paths] of filesByBase.entries()) {
    if (paths.length <= 1) {
      continue
    }
    const resolvedPaths = new Set(
      paths.map((filePath) => path.resolve(filePath)),
    )
    const isAllowedHostExtendedPair =
      allowedHostExtendedBasenames.has(base) &&
      paths.length === 2 &&
      resolvedPaths.size === 2 &&
      resolvedPaths.has(path.join(resolvedUiDir, base)) &&
      resolvedPaths.has(path.join(resolvedExtendedUiDir, base))
    if (!isAllowedHostExtendedPair) {
      const formattedPaths =
        paths.length === 2 ? `${paths[0]} and ${paths[1]}` : paths.join(", ")
      throw new Error(
        `Isolated install "${itemLabel}" created duplicate file copies for "${base}": ${formattedPaths}`,
      )
    }
  }

  return filesByBase
}

export function findForbiddenInstalledPackages(
  installedDeps,
  forbidPackageJsonDeps,
) {
  const violations = []
  for (const installedDep of installedDeps) {
    for (const forbiddenPkg of forbidPackageJsonDeps) {
      if (isPackageMatch(installedDep, forbiddenPkg)) {
        violations.push({ installedDep, forbiddenPkg })
      }
    }
  }
  return violations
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
  precustomizedHostPrimitivesList = [],
  includeBaseShadcnDeps = true,
  initialCss = `@import "tailwindcss";\n@import "tw-animate-css";\n`,
}) {
  fs.mkdirSync(path.join(fixtureDir, "src"), { recursive: true })

  const repoPkg = getRepoPkg()
  const { componentsJson, tsconfigJson } = createFixtureConfig({
    style,
    aliasMode,
  })

  const fixturePkg = {
    name: `consumer-fixture-${style}-${aliasMode}`,
    version: "0.0.0",
    private: true,
    type: "module",
    dependencies: includeBaseShadcnDeps
      ? {
          "class-variance-authority":
            repoPkg.dependencies["class-variance-authority"],
          cn: repoPkg.dependencies.cn,
          react: repoPkg.dependencies.react,
          "react-dom": repoPkg.dependencies["react-dom"],
        }
      : {
          react: repoPkg.dependencies.react,
          "react-dom": repoPkg.dependencies["react-dom"],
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
    initialCss,
    "utf8",
  )

  if (includeBaseShadcnDeps) {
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
  }

  let sentinels = new Map()
  if (precustomizeHostPrimitives) {
    const uiDir = resolveAliasToSrcPath(componentsJson.aliases.ui, fixtureDir)
    sentinels = scaffoldPrecustomizedHostPrimitives(
      uiDir,
      precustomizedHostPrimitivesList,
    )
  }

  return { componentsJson, sentinels }
}

function writeConsumerSmokeFile({
  fixtureDir,
  componentsJson,
  targets,
  precustomizedHostPrimitivesList = [],
}) {
  const lines = []
  const refs = []
  let idx = 0

  for (const overlay of targets.overlays) {
    const sym = `Overlay${idx}`
    lines.push(
      `import * as ${sym} from "${componentsJson.aliases.ui}/shadcn-extended/${registryUiEntryName(overlay)}"`,
    )
    refs.push(sym)
    idx += 1
  }

  for (const hook of targets.hooks) {
    const sym = `Hook${idx}`
    lines.push(
      `import * as ${sym} from "${componentsJson.aliases.hooks}/${hook}"`,
    )
    refs.push(sym)
    idx += 1
  }

  for (const demo of targets.demos) {
    const sym = `Demo${idx}`
    lines.push(
      `import * as ${sym} from "${componentsJson.aliases.components}/${demo}"`,
    )
    refs.push(sym)
    idx += 1
  }

  for (const [
    hostIdx,
    primitive,
  ] of precustomizedHostPrimitivesList.entries()) {
    const sym = `HostPrimitive${hostIdx}`
    lines.push(
      `import * as ${sym} from "${componentsJson.aliases.ui}/${primitive}"`,
    )
    refs.push(sym)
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

async function installAndAddFixtureItems({
  fixtureDir,
  shadcnBin,
  itemUrls,
  installStepUrls,
}) {
  const offlineEnv = {
    ...process.env,
    npm_config_prefer_offline: "true",
  }

  await runCommandOrThrow("pnpm", ["install", "--prefer-offline"], {
    cwd: fixtureDir,
    env: offlineEnv,
  })

  // Feed "n\n" directly on stdin without a shell wrapper per shadcn-guardrails
  // known issue `add-overwrite-prompt` so overwrite prompts on pre-customized
  // host primitives never hang in non-TTY runs and timeouts kill cleanly.
  const steps =
    Array.isArray(installStepUrls) && installStepUrls.length > 0
      ? installStepUrls
      : [itemUrls]
  for (const stepUrls of steps) {
    await runCommandOrThrow(shadcnBin, ["add", "--yes", ...stepUrls], {
      cwd: fixtureDir,
      env: offlineEnv,
      stdinFeed: "n\n",
    })
  }
}

async function verifyFixture({
  name,
  style,
  aliasMode,
  precustomizeHostPrimitives = false,
  precustomizedHostPrimitivesList = [],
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
      precustomizedHostPrimitivesList,
    })

    const itemUrls = targets.allTargetNames.map(
      (itemName) => `${urlPrefix}/${itemName}.json`,
    )
    await installAndAddFixtureItems({ fixtureDir, shadcnBin, itemUrls })

    const srcDir = path.join(fixtureDir, "src")
    assertNoBarrelFiles(srcDir)
    assertNoUnrewrittenTildeAliases(srcDir, aliasMode, 'custom "~/" fixture')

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
      precustomizedHostPrimitivesList: precustomizeHostPrimitives
        ? precustomizedHostPrimitivesList
        : [],
    })

    await runCommandOrThrow(tscBin, ["--noEmit"], {
      cwd: fixtureDir,
    })

    console.log(`[verify-cli] PASS: ${name}`)
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true })
  }
}

function assertNoUnrewrittenTildeAliases(srcDir, aliasMode, label) {
  if (aliasMode !== "tilde") {
    return
  }
  const violations = findUnrewrittenAliasImports(srcDir, "@/")
  if (violations.length > 0) {
    throw new Error(
      `Found unrewritten "@/" imports in ${label}:\n${violations.map((v) => `  - ${v.file}: ${v.specifier}`).join("\n")}`,
    )
  }
}

async function verifyIsolatedCapabilityInstall({
  name,
  itemName,
  itemNames,
  sequentialSteps = false,
  installSteps,
  itemKind = "ui",
  style = "base-nova",
  aliasMode = "standard",
  urlPrefix,
  builtDir,
  registryObj = getDefaultRegistryObj(),
  shadcnBin,
  tscBin,
  requiredBasenames,
  forbiddenBasenames,
  forbidIconImportsInBasenames = [],
  forbidPackageJsonDeps = [],
  requiredPackageJsonDeps = [],
  requiredCssRules = [],
  forbiddenCssSelectors = [],
  includeBaseShadcnDeps = true,
  initialCss,
  expectZeroNewFiles = false,
  expectUnchangedPackages = false,
  expectManualCssParity = false,
  installHostIconLibraryForTypecheck = false,
  smokeSourceFactory,
}) {
  let resolvedItemNames = []
  if (Array.isArray(itemNames) && itemNames.length > 0) {
    resolvedItemNames = itemNames
  } else if (typeof itemName === "string" && itemName.length > 0) {
    resolvedItemNames = [itemName]
  }

  if (resolvedItemNames.length === 0) {
    throw new Error(
      `verifyIsolatedCapabilityInstall("${name}") requires itemName or non-empty itemNames`,
    )
  }

  const itemLabel = resolvedItemNames.join(" + ")
  const fixtureDir = fs.mkdtempSync(
    path.join(os.tmpdir(), `shadcn-extended-isolation-${name}-`),
  )

  try {
    console.log(
      `\n[verify-cli] Capability-isolation install fixture: ${name} (${itemLabel}, kind=${itemKind}, style=${style}, alias=${aliasMode})`,
    )
    const { componentsJson } = scaffoldConsumerFixture({
      fixtureDir,
      style,
      aliasMode,
      precustomizeHostPrimitives: false,
      includeBaseShadcnDeps,
      ...(initialCss !== undefined ? { initialCss } : {}),
    })

    const srcDir = path.join(fixtureDir, "src")
    const beforeSrcFiles = walkFiles(srcDir)
      .map((filePath) => path.relative(srcDir, filePath))
      .sort((a, b) => a.localeCompare(b, "en"))
    const beforePkg = JSON.parse(
      fs.readFileSync(path.join(fixtureDir, "package.json"), "utf8"),
    )

    const itemUrls = resolvedItemNames.map(
      (entry) => `${urlPrefix}/${entry}.json`,
    )
    const installStepUrls = Array.isArray(installSteps)
      ? installSteps.map((step) =>
          step.map((entry) => `${urlPrefix}/${entry}.json`),
        )
      : sequentialSteps
        ? resolvedItemNames.map((entry) => [`${urlPrefix}/${entry}.json`])
        : undefined
    await installAndAddFixtureItems({
      fixtureDir,
      shadcnBin,
      itemUrls,
      installStepUrls,
    })

    if (
      expectUnchangedPackages ||
      forbidPackageJsonDeps.length > 0 ||
      requiredPackageJsonDeps.length > 0
    ) {
      const installedPkg = JSON.parse(
        fs.readFileSync(path.join(fixtureDir, "package.json"), "utf8"),
      )
      if (
        expectUnchangedPackages &&
        (JSON.stringify(installedPkg.dependencies ?? {}) !==
          JSON.stringify(beforePkg.dependencies ?? {}) ||
          JSON.stringify(installedPkg.devDependencies ?? {}) !==
            JSON.stringify(beforePkg.devDependencies ?? {}))
      ) {
        throw new Error(
          `Isolated install "${itemLabel}" modified package.json dependencies`,
        )
      }
      for (const dep of requiredPackageJsonDeps) {
        if (!Object.hasOwn(installedPkg.dependencies ?? {}, dep)) {
          throw new Error(
            `Missing runtime dependency "${dep}" for installed "${itemLabel}"`,
          )
        }
      }
      const installedDeps = new Set([
        ...Object.keys(installedPkg.dependencies ?? {}),
        ...Object.keys(installedPkg.devDependencies ?? {}),
      ])
      const forbiddenHits = findForbiddenInstalledPackages(
        installedDeps,
        forbidPackageJsonDeps,
      )
      if (forbiddenHits.length > 0) {
        const { installedDep, forbiddenPkg } = forbiddenHits[0]
        throw new Error(
          `Capability isolation violation on installed "${itemLabel}": forbidden npm package "${installedDep}" (matched "${forbiddenPkg}") was added to package.json`,
        )
      }
    }

    assertNoBarrelFiles(srcDir)
    assertNoUnrewrittenTildeAliases(
      srcDir,
      aliasMode,
      `isolated "${itemLabel}" ("~/") fixture`,
    )

    const installedFiles = walkFiles(srcDir)
    if (expectZeroNewFiles) {
      const afterSrcFiles = installedFiles
        .map((filePath) => path.relative(srcDir, filePath))
        .sort((a, b) => a.localeCompare(b, "en"))
      if (JSON.stringify(afterSrcFiles) !== JSON.stringify(beforeSrcFiles)) {
        throw new Error(
          `Isolated install "${itemLabel}" added unexpected files: expected [${beforeSrcFiles.join(", ")}], got [${afterSrcFiles.join(", ")}]`,
        )
      }
    }
    const uiDir = resolveAliasToSrcPath(componentsJson.aliases.ui, fixtureDir)
    const allowedHostExtendedBasenames = collectAllowedHostExtendedBasenames(
      resolvedItemNames,
      registryObj,
    )
    const installedByBase = indexInstalledFilesByBasename({
      installedFiles,
      uiDir,
      itemLabel,
      allowedHostExtendedBasenames,
    })

    for (const requiredBase of requiredBasenames) {
      if (!installedByBase.has(requiredBase)) {
        throw new Error(
          `Isolated install "${itemLabel}" missing expected file "${requiredBase}" (found: ${[...installedByBase.keys()].sort().join(", ")})`,
        )
      }
    }

    for (const forbiddenBase of forbiddenBasenames) {
      if (installedByBase.has(forbiddenBase)) {
        throw new Error(
          `Capability isolation violation on installed "${itemLabel}": forbidden file "${forbiddenBase}" was installed`,
        )
      }
    }

    for (const baseName of forbidIconImportsInBasenames) {
      for (const filePath of installedByBase.get(baseName) ?? []) {
        const content = fs.readFileSync(filePath, "utf8")
        for (const specifier of extractImportSpecifiers(content, baseName)) {
          if (
            ICON_LIBRARY_PACKAGES.some((pkg) => isPackageMatch(specifier, pkg))
          ) {
            throw new Error(
              `Capability isolation violation on installed "${itemLabel}": "${baseName}" imports forbidden icon package "${specifier}"`,
            )
          }
        }
      }
    }

    if (
      requiredCssRules.length > 0 ||
      forbiddenCssSelectors.length > 0 ||
      expectManualCssParity
    ) {
      const consumerCss = fs.readFileSync(
        path.join(fixtureDir, "src", "index.css"),
        "utf8",
      )
      const cssErrors = validateInstalledConsumerCss(consumerCss, {
        requiredCssRules,
        forbiddenCssSelectors,
      })
      if (expectManualCssParity && builtDir) {
        if (/@theme\b/i.test(consumerCss)) {
          cssErrors.push(
            `Consumer CSS unexpectedly contains an @theme block after installing "${itemLabel}".`,
          )
        }
        const visitedBuilt = new Set()
        const queue = [...resolvedItemNames]
        const builtItems = []
        while (queue.length > 0) {
          const entryName = queue.shift()
          if (visitedBuilt.has(entryName)) continue
          const builtPath = path.join(builtDir, `${entryName}.json`)
          if (!fs.existsSync(builtPath)) continue
          visitedBuilt.add(entryName)
          const builtItem = JSON.parse(fs.readFileSync(builtPath, "utf8"))
          builtItems.push({ entryName, builtItem })
          for (const dep of builtItem.registryDependencies ?? []) {
            const depName = normalizeRegistryDependencyName(dep)
            if (depName && !visitedBuilt.has(depName)) {
              queue.push(depName)
            }
          }
        }
        const manualParts = [initialCss ?? ""]
        for (const { entryName, builtItem } of builtItems) {
          if (builtItem.cssVars && Object.keys(builtItem.cssVars).length > 0) {
            cssErrors.push(
              `Built artifact "${entryName}" unexpectedly declares cssVars.`,
            )
          }
          if (builtItem.css && Object.keys(builtItem.css).length > 0) {
            manualParts.push(serializeManifestCssTree(builtItem.css))
            cssErrors.push(
              ...validateManifestCssMirrorSync(
                [{ relPath: `${entryName}.json`, item: builtItem }],
                consumerCss,
                { indexCssPath: "src/index.css" },
              ),
            )
          }
        }
        const manualCombined = `${manualParts.join("\n")}\n`
        cssErrors.push(
          ...validateInstalledConsumerCss(manualCombined, {
            requiredCssRules,
            forbiddenCssSelectors,
          }),
        )
      }
      if (cssErrors.length > 0) {
        throw new Error(
          `Installed consumer CSS verification failed for "${itemLabel}":\n${cssErrors.map((err) => `  - ${err}`).join("\n")}`,
        )
      }
    }

    if (installHostIconLibraryForTypecheck) {
      // Stock shadcn/ui host `sheet.tsx` uses the project's configured iconLibrary (`lucide-react`).
      // Install it strictly AFTER verifying that `shadcn add` itself added zero icon libraries.
      const repoPkg = getRepoPkg()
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

    if (typeof smokeSourceFactory === "function") {
      fs.writeFileSync(
        path.join(fixtureDir, "src", "__consumer_smoke__.tsx"),
        smokeSourceFactory(componentsJson),
        "utf8",
      )
    } else {
      writeConsumerSmokeFile({
        fixtureDir,
        componentsJson,
        targets:
          itemKind === "hook"
            ? { overlays: [], hooks: resolvedItemNames, demos: [] }
            : { overlays: resolvedItemNames, hooks: [], demos: [] },
        precustomizedHostPrimitivesList: [],
      })
    }

    await runCommandOrThrow(tscBin, ["--noEmit"], {
      cwd: fixtureDir,
    })

    console.log(`[verify-cli] PASS: isolation-${name}`)
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true })
  }
}

async function runCliVerification({ mode, tier, fixtures = [] }) {
  const shadcnBin = path.join(rootDir, "node_modules", ".bin", "shadcn")
  const tscBin = path.join(rootDir, "node_modules", ".bin", "tsc")

  const registryObj = assembleRegistryObject()
  console.log("[verify-cli] Validating source registry.json...")
  const freshnessErrors = validateRegistryJsonFreshness(rootDir, {
    assembledRegistry: registryObj,
  })
  if (freshnessErrors.length > 0) {
    throw new Error(
      `Source registry.json freshness check failed:\n${freshnessErrors.map((err) => `  - ${err}`).join("\n")}`,
    )
  }
  await runCommandOrThrow(
    shadcnBin,
    ["registry", "validate", "./registry.json"],
    { cwd: rootDir },
  )

  const targets = collectTargetRegistryItems(registryObj, { tier })
  if (targets.allTargetNames.length === 0) {
    throw new Error(
      `No target registry items discovered in registry.json${tier !== undefined ? ` for tier ${tier}` : ""}`,
    )
  }
  const precustomizedHostPrimitivesList = collectPrecustomizedHostPrimitives(
    registryObj,
    targets,
  )

  let builtDir = null
  let server = null

  try {
    builtDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-built-r-"),
    )
    server = await startLoopbackRegistryServer(builtDir)

    console.log(
      `[verify-cli] Building flat registry artifacts for ${server.urlPrefix}...`,
    )
    await runCommandOrThrow(
      "node",
      ["scripts/build-registry.mjs", "--no-sync", "--output", builtDir],
      {
        cwd: rootDir,
        env: {
          ...process.env,
          REGISTRY_DEP_PREFIX: server.urlPrefix,
        },
      },
    )

    for (const fileName of fs.readdirSync(builtDir)) {
      if (!fileName.endsWith(".json")) {
        continue
      }
      const parsed = JSON.parse(
        fs.readFileSync(path.join(builtDir, fileName), "utf8"),
      )
      const builtTargets = [
        parsed,
        ...(Array.isArray(parsed.items) ? parsed.items : []),
      ]
      for (const target of builtTargets) {
        if (!Array.isArray(target?.registryDependencies)) {
          continue
        }
        for (const dep of target.registryDependencies) {
          if (
            typeof dep === "string" &&
            dep.startsWith(INTERNAL_GITHUB_PREFIX)
          ) {
            throw new Error(
              `Unrewritten GitHub registryDependency "${dep}" found in built artifact ${fileName}`,
            )
          }
        }
      }
    }

    const verifiedBuiltCount = verifyBuiltCapabilityIsolation(builtDir, {
      allowedRegistryDepUrlPrefix: server.urlPrefix,
    })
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
              precustomizedHostPrimitivesList,
            },
          ]

    const requestedFixtures = new Set(fixtures)
    const activeScenarios = requestedFixtures.size > 0 ? [] : scenarios
    for (const scenario of activeScenarios) {
      await verifyFixture({
        ...scenario,
        urlPrefix: server.urlPrefix,
        targets,
        shadcnBin,
        tscBin,
      })
    }

    const allIsolationFixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode,
      tier,
      registryObj,
    })
    const isolationFixtures =
      requestedFixtures.size > 0
        ? allIsolationFixtures.filter((fixture) =>
            requestedFixtures.has(fixture.name),
          )
        : allIsolationFixtures

    if (requestedFixtures.size > 0) {
      const matchedNames = new Set(isolationFixtures.map((f) => f.name))
      const unknown = [...requestedFixtures].filter(
        (name) => !matchedNames.has(name),
      )
      if (unknown.length > 0) {
        throw new Error(
          `Unknown --fixture name(s): ${unknown.join(", ")} (available: ${allIsolationFixtures.map((f) => f.name).join(", ")})`,
        )
      }
    }

    for (const fixture of isolationFixtures) {
      await verifyIsolatedCapabilityInstall({
        ...fixture,
        registryObj,
        urlPrefix: server.urlPrefix,
        builtDir,
        shadcnBin,
        tscBin,
      })
    }

    console.log(
      `\n[verify-cli] All ${activeScenarios.length} full + ${isolationFixtures.length} isolated hermetic CLI fixture(s) passed (${mode} mode${tier !== undefined ? `, tier ${tier}` : ""}, ${targets.allTargetNames.length} items installed per full fixture).`,
    )
  } finally {
    try {
      if (server !== null) {
        await server.close()
      }
    } finally {
      if (builtDir !== null) {
        fs.rmSync(builtDir, { recursive: true, force: true })
      }
    }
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

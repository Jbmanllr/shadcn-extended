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
import {
  BARREL_FILENAMES,
  extractImportSpecifiers,
  FORBIDDEN_PACKAGES,
  INTERNAL_GITHUB_PREFIX,
  isPackageMatch,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  walkFiles,
} from "./lib/registry-scan.mjs"

const rootDir = ROOT_DIR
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

function collectPrecustomizedHostPrimitives() {
  const registry = assembleRegistryObject()
  const primitives = new Set(Object.keys(PRECUSTOMIZED_SYNTHETIC_HOST_FILES))
  for (const item of registry.items ?? []) {
    if (item.type !== "registry:ui") {
      continue
    }
    for (const dep of item.registryDependencies ?? []) {
      if (
        typeof dep === "string" &&
        !dep.includes("/") &&
        !dep.startsWith("http://") &&
        !dep.startsWith("https://")
      ) {
        primitives.add(dep)
      }
    }
  }
  return Object.freeze([...primitives].sort((a, b) => a.localeCompare(b, "en")))
}

export const PRECUSTOMIZED_HOST_PRIMITIVES =
  collectPrecustomizedHostPrimitives()

const SHELL_ESCAPE_RE = /[^A-Za-z0-9_/:.,=-]/

function quoteShellArg(arg) {
  if (!SHELL_ESCAPE_RE.test(arg)) {
    return arg
  }
  return `'${arg.replaceAll("'", "'\\''")}'`
}

function parseTierValue(raw) {
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Invalid --tier value: ${raw}`)
  }
  return parsed
}

export function parseVerifyCliArgs(argv) {
  let mode = "t2"
  let tier

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--multi-style") {
      mode = "multi-style"
    } else if (arg === "--tier" && argv[i + 1]) {
      tier = parseTierValue(argv[i + 1])
      i += 1
    } else if (arg.startsWith("--tier=")) {
      tier = parseTierValue(arg.slice("--tier=".length))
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
  includeBaseShadcnDeps = true,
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
    `@import "tailwindcss";\n@import "tw-animate-css";\n`,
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
    sentinels = scaffoldPrecustomizedHostPrimitives(uiDir)
  }

  return { componentsJson, sentinels }
}

function writeConsumerSmokeFile({
  fixtureDir,
  componentsJson,
  targets,
  includePrecustomizedHostImports,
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

  if (includePrecustomizedHostImports) {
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

  if (includePrecustomizedHostImports) {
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

async function installAndAddFixtureItems({ fixtureDir, shadcnBin, itemUrls }) {
  const offlineEnv = {
    ...process.env,
    npm_config_prefer_offline: "true",
  }

  await runCommandOrThrow("pnpm", ["install", "--prefer-offline"], {
    cwd: fixtureDir,
    env: offlineEnv,
  })

  // Pipe `yes n |` to `shadcn add --yes` per shadcn-guardrails known issue
  // `add-overwrite-prompt` so overwrite prompts on pre-customized host
  // primitives never hang in non-TTY runs.
  const addCommand = `yes n | ${quoteShellArg(shadcnBin)} add --yes ${itemUrls.map(quoteShellArg).join(" ")}`
  await runCommandOrThrow("sh", ["-c", addCommand], {
    cwd: fixtureDir,
    env: offlineEnv,
  })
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
      includePrecustomizedHostImports: precustomizeHostPrimitives,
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

export function buildNavbarSmokeSource(componentsJson) {
  return [
    "import {",
    "  createNavbarHandle,",
    "  Navbar,",
    "  NavbarAccessory,",
    "  NavbarActions,",
    "  NavbarBadge,",
    "  NavbarBrand,",
    "  NavbarContent,",
    "  NavbarInset,",
    "  NavbarItem,",
    "  NavbarLabel,",
    "  NavbarLayout,",
    "  NavbarLink,",
    "  NavbarList,",
    "  NavbarNav,",
    "  NavbarProvider,",
    "  NavbarSeparator,",
    "  NavbarTrigger,",
    `} from "${componentsJson.aliases.ui}/navbar"`,
    "",
    "const mobileNavbarHandle = createNavbarHandle()",
    "",
    "export function NavbarSmoke() {",
    "  return (",
    "    <NavbarProvider",
    "      handle={mobileNavbarHandle}",
    '      edge={{ base: "bottom", md: "left" }}',
    '      preset={{ base: "floating-pill", md: "rail" }}',
    '      landmark="navigation"',
    "    >",
    "      <NavbarLayout>",
    '        <Navbar aria-label="Primary">',
    "          <NavbarContent>",
    "            <NavbarBrand>Brand</NavbarBrand>",
    "            <NavbarNav>",
    "              <NavbarList>",
    "                <NavbarItem>",
    '                  <NavbarLink href="#docs" active>',
    "                    <NavbarLabel>Docs</NavbarLabel>",
    '                    <NavbarBadge count={3} srLabel="3 unread updates" />',
    "                  </NavbarLink>",
    "                </NavbarItem>",
    "              </NavbarList>",
    "            </NavbarNav>",
    "            <NavbarSeparator />",
    "            <NavbarActions>",
    "              <NavbarTrigger handle={mobileNavbarHandle}>Menu</NavbarTrigger>",
    "            </NavbarActions>",
    "          </NavbarContent>",
    '          <NavbarAccessory placement="trailing">',
    '            <a href="#search">Search</a>',
    "          </NavbarAccessory>",
    "        </Navbar>",
    "        <NavbarInset>",
    "          <main>Main content</main>",
    "        </NavbarInset>",
    "      </NavbarLayout>",
    "    </NavbarProvider>",
    "  )",
    "}",
    "",
  ].join("\n")
}

export function buildNavbarNavigationMenuSmokeSource(componentsJson) {
  return [
    "import {",
    "  Navbar,",
    "  NavbarActions,",
    "  NavbarBrand,",
    "  NavbarContent,",
    "  NavbarInset,",
    "  NavbarLabel,",
    "  NavbarLayout,",
    "  NavbarProvider,",
    `} from "${componentsJson.aliases.ui}/navbar"`,
    "import {",
    "  ResponsiveNavigationMenu,",
    "  ResponsiveNavigationMenuContent,",
    "  ResponsiveNavigationMenuItem,",
    "  ResponsiveNavigationMenuLink,",
    "  ResponsiveNavigationMenuList,",
    "  ResponsiveNavigationMenuMobileTrigger,",
    "  ResponsiveNavigationMenuTrigger,",
    `} from "${componentsJson.aliases.ui}/responsive-navigation-menu"`,
    "",
    "export function NavbarNavigationMenuSmoke() {",
    "  return (",
    '    <NavbarProvider edge="top" landmark="banner">',
    "      <NavbarLayout>",
    "        <Navbar>",
    "          <NavbarContent>",
    "            <NavbarBrand>Brand</NavbarBrand>",
    '            <ResponsiveNavigationMenu aria-label="Primary">',
    "              <ResponsiveNavigationMenuMobileTrigger>",
    "                Menu",
    "              </ResponsiveNavigationMenuMobileTrigger>",
    "              <ResponsiveNavigationMenuList indicator>",
    '                <ResponsiveNavigationMenuItem value="product">',
    "                  <ResponsiveNavigationMenuTrigger>",
    "                    <NavbarLabel>Product</NavbarLabel>",
    "                  </ResponsiveNavigationMenuTrigger>",
    "                  <ResponsiveNavigationMenuContent>",
    '                    <ResponsiveNavigationMenuLink href="#overview">',
    "                      Overview",
    "                    </ResponsiveNavigationMenuLink>",
    "                  </ResponsiveNavigationMenuContent>",
    "                </ResponsiveNavigationMenuItem>",
    "              </ResponsiveNavigationMenuList>",
    "            </ResponsiveNavigationMenu>",
    "            <NavbarActions>",
    '              <a href="#signup">Sign up</a>',
    "            </NavbarActions>",
    "          </NavbarContent>",
    "        </Navbar>",
    "        <NavbarInset>",
    "          <main>Main content</main>",
    "        </NavbarInset>",
    "      </NavbarLayout>",
    "    </NavbarProvider>",
    "  )",
    "}",
    "",
  ].join("\n")
}

async function verifyIsolatedCapabilityInstall({
  name,
  itemName,
  itemNames,
  itemKind = "ui",
  style = "base-nova",
  aliasMode = "standard",
  urlPrefix,
  shadcnBin,
  tscBin,
  requiredBasenames,
  forbiddenBasenames,
  forbidIconImportsInBasenames = [],
  forbidPackageJsonDeps = [],
  includeBaseShadcnDeps = true,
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
    })

    const itemUrls = resolvedItemNames.map(
      (entry) => `${urlPrefix}/${entry}.json`,
    )
    await installAndAddFixtureItems({
      fixtureDir,
      shadcnBin,
      itemUrls,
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
            `Capability isolation violation on installed "${itemLabel}": forbidden npm package "${forbiddenPkg}" was added to package.json`,
          )
        }
      }
    }

    const srcDir = path.join(fixtureDir, "src")
    assertNoBarrelFiles(srcDir)
    assertNoUnrewrittenTildeAliases(
      srcDir,
      aliasMode,
      `isolated "${itemLabel}" ("~/") fixture`,
    )

    const installedFiles = walkFiles(srcDir)
    const installedByBase = new Map(
      installedFiles.map((filePath) => [path.basename(filePath), filePath]),
    )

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
      const filePath = installedByBase.get(baseName)
      if (!filePath) {
        continue
      }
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
        includePrecustomizedHostImports: false,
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

const FACETED_FILTER_REQUIRED_BASENAMES = [
  "faceted-filter.tsx",
  "faceted-filter-core.tsx",
  "faceted-filter-parts.tsx",
  "faceted-filter-helpers.ts",
  "facet-items.ts",
  "popover.tsx",
  "badge.tsx",
  "button.tsx",
  "input-group.tsx",
  "separator.tsx",
]

const FACETED_FILTER_FORBIDDEN_BASENAMES = [
  "drawer.tsx",
  "sheet.tsx",
  "responsive-engine.ts",
  "media-query-store.ts",
  "input-capability-context.ts",
  "use-responsive-surface.ts",
  "use-input-capability.ts",
  "responsive-overlay.tsx",
  "responsive-popover.tsx",
  "responsive-picker-frame.tsx",
  "selection-commit.tsx",
  "selection-commit-core.ts",
  "responsive-filters-context.ts",
  "responsive-filters.tsx",
  "responsive-faceted-filter.tsx",
  "use-async-facet-items.ts",
  "use-virtual-facet-list.ts",
]

const THIRD_PARTY_FORBIDDEN_PACKAGES = [
  "@tanstack/react-query",
  "@tanstack/react-virtual",
  "swr",
  ...FORBIDDEN_PACKAGES.filter(
    (pkg) => !pkg.endsWith("/") && pkg !== "motion/react",
  ),
]

const ZERO_DEP_HOOK_FORBIDDEN_PACKAGES = [
  "@base-ui/react",
  "cn",
  "class-variance-authority",
  ...ICON_LIBRARY_PACKAGES,
  ...THIRD_PARTY_FORBIDDEN_PACKAGES,
]

const ZERO_DEP_BAR_HOOK_COMMON_FORBIDDEN_BASENAMES = [
  "utils.ts",
  "navbar.tsx",
  "navbar-core.tsx",
  "navbar-content.tsx",
  "navbar-parts.tsx",
  "bar-axis-engine.ts",
  "bar-backdrop.ts",
  "bar-hiding.ts",
  "bar-scroll-padding.ts",
  "navbar-handle.ts",
  "use-bar-focus-guard.ts",
  "use-bar-keyboard-behavior.ts",
  "use-navbar-toggleable.ts",
  "responsive-action-bar.tsx",
  "responsive-navigation-menu.tsx",
  "responsive-navigation-menu-core.tsx",
  "navigation-menu.tsx",
  "drawer.tsx",
  "sheet.tsx",
  "sidebar.tsx",
  "popover.tsx",
  "dialog.tsx",
  "toolbar.tsx",
  "responsive-overlay.tsx",
  "responsive-action-sheet.tsx",
  "responsive-engine.ts",
  "use-responsive-surface.ts",
  "use-input-capability.ts",
  "bar-retraction-lock-context.ts",
  "keyboard-shortcut-store.ts",
]

const NAVBAR_REQUIRED_BASENAMES = [
  "navbar.tsx",
  "navbar-core.tsx",
  "navbar-content.tsx",
  "navbar-parts.tsx",
  "bar-axis-engine.ts",
  "bar-backdrop.ts",
  "bar-hiding.ts",
  "bar-scroll-padding.ts",
  "navbar-handle.ts",
  "use-bar-focus-guard.ts",
  "use-bar-keyboard-behavior.ts",
  "use-navbar-toggleable.ts",
  "keyboard-shortcut-store.ts",
  "responsive-engine.ts",
  "media-query-store.ts",
  "use-responsive-surface.ts",
  "use-scroll-state.ts",
  "scroll-state-store.ts",
  "bar-retraction-lock-context.ts",
  "use-nav-indicator.ts",
  "nav-indicator-engine.ts",
  "use-virtual-keyboard.ts",
  "virtual-keyboard.ts",
]

const NAVBAR_FORBIDDEN_BASENAMES = [
  "drawer.tsx",
  "sheet.tsx",
  "sidebar.tsx",
  "navigation-menu.tsx",
  "accordion.tsx",
  "responsive-overlay.tsx",
  "responsive-action-sheet.tsx",
  "responsive-navigation-menu.tsx",
  "responsive-navigation-menu-core.tsx",
  "use-input-capability.ts",
]

const NAVBAR_COMBINED_REQUIRED_BASENAMES = [
  ...NAVBAR_REQUIRED_BASENAMES,
  "responsive-navigation-menu.tsx",
  "responsive-navigation-menu-core.tsx",
  "navigation-menu.tsx",
  "accordion.tsx",
  "drawer.tsx",
  "sheet.tsx",
]

const NAVBAR_COMBINED_FIXTURE_BASE = {
  itemNames: ["navbar", "responsive-navigation-menu"],
  itemKind: "ui",
  requiredBasenames: NAVBAR_COMBINED_REQUIRED_BASENAMES,
  forbiddenBasenames: ["use-input-capability.ts", "sidebar.tsx"],
  forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
  smokeSourceFactory: buildNavbarNavigationMenuSmokeSource,
}

export const ZERO_DEP_BAR_HOOK_SPECS = Object.freeze([
  Object.freeze({
    itemName: "use-scroll-state",
    files: Object.freeze(["use-scroll-state.ts", "scroll-state-store.ts"]),
    peerFiles: Object.freeze([
      "use-nav-indicator.ts",
      "nav-indicator-engine.ts",
      "use-virtual-keyboard.ts",
      "virtual-keyboard.ts",
    ]),
  }),
  Object.freeze({
    itemName: "use-nav-indicator",
    files: Object.freeze(["use-nav-indicator.ts", "nav-indicator-engine.ts"]),
    peerFiles: Object.freeze([
      "use-scroll-state.ts",
      "scroll-state-store.ts",
      "use-virtual-keyboard.ts",
      "virtual-keyboard.ts",
    ]),
  }),
  Object.freeze({
    itemName: "use-virtual-keyboard",
    files: Object.freeze(["use-virtual-keyboard.ts", "virtual-keyboard.ts"]),
    peerFiles: Object.freeze([
      "use-scroll-state.ts",
      "scroll-state-store.ts",
      "use-nav-indicator.ts",
      "nav-indicator-engine.ts",
    ]),
  }),
])

export function buildIsolatedCapabilityFixtures({
  targets,
  mode,
  authoredBasenames = [],
}) {
  const targetOverlaySet = new Set(targets.overlays)
  const targetHookSet = new Set(targets.hooks)
  const fixtures = []

  if (mode === "t2") {
    if (targetOverlaySet.has("faceted-filter")) {
      for (const variant of [
        {
          name: "faceted-filter-base-nova-standard",
          style: "base-nova",
          aliasMode: "standard",
        },
        {
          name: "faceted-filter-base-nova-tilde",
          style: "base-nova",
          aliasMode: "tilde",
        },
        {
          name: "faceted-filter-base-vega-standard",
          style: "base-vega",
          aliasMode: "standard",
        },
      ]) {
        fixtures.push({
          ...variant,
          itemName: "faceted-filter",
          itemKind: "ui",
          requiredBasenames: FACETED_FILTER_REQUIRED_BASENAMES,
          forbiddenBasenames: FACETED_FILTER_FORBIDDEN_BASENAMES,
          forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
        })
      }
    }

    if (targetHookSet.has("use-async-facet-items")) {
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `use-async-facet-items-${aliasMode}`,
          itemName: "use-async-facet-items",
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredBasenames: ["use-async-facet-items.ts", "facet-items.ts"],
          forbiddenBasenames: [
            "faceted-filter.tsx",
            "responsive-faceted-filter.tsx",
            "use-virtual-facet-list.ts",
            "popover.tsx",
            "drawer.tsx",
            "sheet.tsx",
            "responsive-overlay.tsx",
          ],
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
        })
      }
    }

    if (targetHookSet.has("use-virtual-facet-list")) {
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `use-virtual-facet-list-${aliasMode}`,
          itemName: "use-virtual-facet-list",
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredBasenames: ["use-virtual-facet-list.ts", "facet-items.ts"],
          forbiddenBasenames: [
            "faceted-filter.tsx",
            "responsive-faceted-filter.tsx",
            "use-async-facet-items.ts",
            "popover.tsx",
            "drawer.tsx",
            "sheet.tsx",
            "responsive-overlay.tsx",
          ],
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
        })
      }
    }

    if (targetOverlaySet.has("responsive-faceted-filter")) {
      fixtures.push({
        name: "responsive-faceted-filter",
        itemName: "responsive-faceted-filter",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
        requiredBasenames: [
          "responsive-faceted-filter.tsx",
          "faceted-filter.tsx",
          "faceted-filter-core.tsx",
          "faceted-filter-parts.tsx",
          "faceted-filter-helpers.ts",
          "facet-items.ts",
          "media-query-store.ts",
          "responsive-engine.ts",
          "use-responsive-surface.ts",
          "input-capability-context.ts",
          "use-input-capability.ts",
          "responsive-overlay.tsx",
          "responsive-popover.tsx",
          "selection-commit.tsx",
          "selection-commit-core.ts",
          "responsive-picker-frame.tsx",
          "responsive-filters-context.ts",
          "popover.tsx",
          "drawer.tsx",
          "sheet.tsx",
        ],
        forbiddenBasenames: [
          "responsive-filters.tsx",
          "responsive-filters-root.tsx",
          "responsive-action-sheet.tsx",
          "responsive-command.tsx",
          "use-async-facet-items.ts",
          "use-virtual-facet-list.ts",
        ],
        forbidPackageJsonDeps: THIRD_PARTY_FORBIDDEN_PACKAGES,
      })
    }

    if (targetOverlaySet.has("hybrid-tooltip")) {
      fixtures.push({
        name: "hybrid-tooltip",
        itemName: "hybrid-tooltip",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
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
      fixtures.push({
        name: "responsive-alert-dialog",
        itemName: "responsive-alert-dialog",
        itemKind: "ui",
        style: "base-nova",
        aliasMode: "standard",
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
        forbidIconImportsInBasenames: [...authoredBasenames],
      })
    }

    for (const spec of ZERO_DEP_BAR_HOOK_SPECS) {
      if (!targetHookSet.has(spec.itemName)) {
        continue
      }
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `${spec.itemName}-${aliasMode}`,
          itemName: spec.itemName,
          itemKind: "hook",
          style: "base-nova",
          aliasMode,
          includeBaseShadcnDeps: false,
          requiredBasenames: spec.files,
          forbiddenBasenames: [
            ...ZERO_DEP_BAR_HOOK_COMMON_FORBIDDEN_BASENAMES,
            ...spec.peerFiles,
          ],
          forbidPackageJsonDeps: ZERO_DEP_HOOK_FORBIDDEN_PACKAGES,
          forbidIconImportsInBasenames: spec.files,
        })
      }
    }

    if (targetOverlaySet.has("navbar")) {
      for (const aliasMode of ["standard", "tilde"]) {
        fixtures.push({
          name: `navbar-${aliasMode}`,
          itemName: "navbar",
          itemKind: "ui",
          style: "base-nova",
          aliasMode,
          requiredBasenames: NAVBAR_REQUIRED_BASENAMES,
          forbiddenBasenames: NAVBAR_FORBIDDEN_BASENAMES,
          forbidPackageJsonDeps: [
            ...ICON_LIBRARY_PACKAGES,
            ...THIRD_PARTY_FORBIDDEN_PACKAGES,
          ],
          forbidIconImportsInBasenames: NAVBAR_REQUIRED_BASENAMES,
          smokeSourceFactory: buildNavbarSmokeSource,
        })
      }
    }

    if (
      targetOverlaySet.has("navbar") &&
      targetOverlaySet.has("responsive-navigation-menu")
    ) {
      for (const variant of [
        {
          name: "navbar-nav-menu-base-nova-standard",
          style: "base-nova",
          aliasMode: "standard",
        },
        {
          name: "navbar-nav-menu-base-nova-tilde",
          style: "base-nova",
          aliasMode: "tilde",
        },
        {
          name: "navbar-nav-menu-base-vega-standard",
          style: "base-vega",
          aliasMode: "standard",
        },
      ]) {
        fixtures.push({
          ...variant,
          ...NAVBAR_COMBINED_FIXTURE_BASE,
        })
      }
    }
  } else if (
    mode === "multi-style" &&
    targetOverlaySet.has("navbar") &&
    targetOverlaySet.has("responsive-navigation-menu")
  ) {
    for (const variant of [
      {
        name: "navbar-nav-menu-multi-style-base-nova",
        style: "base-nova",
        aliasMode: "standard",
      },
      {
        name: "navbar-nav-menu-multi-style-base-vega",
        style: "base-vega",
        aliasMode: "standard",
      },
    ]) {
      fixtures.push({
        ...variant,
        ...NAVBAR_COMBINED_FIXTURE_BASE,
      })
    }
  }

  return fixtures
}

async function runCliVerification({ mode, tier }) {
  const shadcnBin = path.join(rootDir, "node_modules", ".bin", "shadcn")
  const tscBin = path.join(rootDir, "node_modules", ".bin", "tsc")

  console.log("[verify-cli] Validating source registry.json...")
  await runCommandOrThrow("pnpm", ["registry:validate"], { cwd: rootDir })

  const registryObj = assembleRegistryObject()
  const targets = collectTargetRegistryItems(registryObj, { tier })
  if (targets.allTargetNames.length === 0) {
    throw new Error(
      `No target registry items discovered in registry.json${tier !== undefined ? ` for tier ${tier}` : ""}`,
    )
  }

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

    for (const fileName of fs.readdirSync(builtDir)) {
      if (!fileName.endsWith(".json")) {
        continue
      }
      const raw = fs.readFileSync(path.join(builtDir, fileName), "utf8")
      if (raw.includes(INTERNAL_GITHUB_PREFIX)) {
        throw new Error(
          `Unrewritten GitHub registryDependency found in built artifact ${fileName}`,
        )
      }
    }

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

    const authoredBasenames = new Set()
    for (const item of registryObj.items ?? []) {
      for (const file of item.files ?? []) {
        if (typeof file?.path === "string") {
          authoredBasenames.add(path.basename(file.path))
        }
      }
    }

    const isolationFixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode,
      authoredBasenames: [...authoredBasenames],
    })

    for (const fixture of isolationFixtures) {
      await verifyIsolatedCapabilityInstall({
        ...fixture,
        urlPrefix: server.urlPrefix,
        shadcnBin,
        tscBin,
      })
    }

    console.log(
      `\n[verify-cli] All ${scenarios.length} full + ${isolationFixtures.length} isolated hermetic CLI fixture(s) passed (${mode} mode${tier !== undefined ? `, tier ${tier}` : ""}, ${targets.allTargetNames.length} items installed per full fixture).`,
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

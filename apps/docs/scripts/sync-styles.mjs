import crypto from "node:crypto"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

import prettier from "prettier"
import { transformIcons, transformMenu, transformStyle } from "shadcn/utils"

const requireFromScript = createRequire(import.meta.url)

export const DOCS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
)
export const ROOT_DIR = path.resolve(DOCS_DIR, "..", "..")

export const SUPPORTED_STYLES = Object.freeze([
  "nova",
  "vega",
  "maia",
  "lyra",
  "mira",
])

const UPSTREAM_REPO_RAW_BASE = "https://raw.githubusercontent.com/shadcn-ui/ui"
const MANIFEST_FILENAME = ".sync-manifest.json"
const CN_CLASS_TOKEN_RE = /\bcn-[a-z0-9-]+\b/g
const CN_SELECTOR_TOKEN_RE = /\.cn-[a-z0-9-]+/g
const CLOSE_RIGHT_CLASS_RE = /\bright-([0-9]+(?:\.[0-9]+)?|px)\b/g
const TRANSLUCENT_TOKEN_RE = /\bcn-menu-translucent(?:-[a-z0-9-]+)?\b/g
const EXACT_SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+].+)?$/
const CONDITIONAL_AT_RULE_RE = /^@(?:media|supports|container)\b/i

export function sha256(content) {
  return crypto
    .createHash("sha256")
    .update(content.replaceAll("\r\n", "\n"), "utf8")
    .digest("hex")
}

function readPackageVersionAt(pkgPath) {
  if (!fs.existsSync(pkgPath)) {
    return undefined
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"))
  return typeof pkg.version === "string" && pkg.version.length > 0
    ? pkg.version
    : undefined
}

function resolveRuntimeShadcnVersion() {
  let dir = path.dirname(requireFromScript.resolve("shadcn/utils"))
  while (true) {
    const candidate = path.join(dir, "package.json")
    if (fs.existsSync(candidate)) {
      const pkg = JSON.parse(fs.readFileSync(candidate, "utf8"))
      if (pkg.name === "shadcn" && typeof pkg.version === "string") {
        return pkg.version
      }
    }
    const parent = path.dirname(dir)
    if (parent === dir) {
      return undefined
    }
    dir = parent
  }
}

function resolveInstalledShadcnVersion(rootDir) {
  const localVersion = readPackageVersionAt(
    path.join(rootDir, "node_modules", "shadcn", "package.json"),
  )
  if (localVersion !== undefined) {
    return localVersion
  }
  return resolveRuntimeShadcnVersion()
}

export function getPinnedShadcnVersion(rootDir = ROOT_DIR) {
  const pkgPath = path.join(rootDir, "package.json")
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"))
  const raw =
    pkg.devDependencies?.shadcn ?? pkg.dependencies?.shadcn ?? undefined
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new Error(`Missing pinned "shadcn" dependency in ${pkgPath}`)
  }
  const exactVersion = raw.trim()
  if (!EXACT_SEMVER_RE.test(exactVersion)) {
    throw new Error(
      `Invalid pinned "shadcn" version "${raw}" in ${pkgPath}: expected an exact semver version without range operators.`,
    )
  }
  const installedVersion = resolveInstalledShadcnVersion(rootDir)
  if (installedVersion !== exactVersion) {
    throw new Error(
      `Pinned "shadcn" version (${exactVersion}) in ${pkgPath} does not match installed "shadcn" package version (${installedVersion ?? "unknown"}).`,
    )
  }
  if (path.resolve(rootDir) === path.resolve(ROOT_DIR)) {
    const runtimeVersion = resolveRuntimeShadcnVersion()
    if (runtimeVersion !== exactVersion) {
      throw new Error(
        `Pinned "shadcn" version (${exactVersion}) in ${pkgPath} does not match docs transformer "shadcn" version (${runtimeVersion ?? "unknown"}).`,
      )
    }
  }
  return exactVersion
}

export function getStockUiFilenames(rootDir = ROOT_DIR) {
  const stockUiDir = path.join(rootDir, "src", "components", "ui")
  if (!fs.existsSync(stockUiDir)) {
    throw new Error(`Missing stock UI directory: ${stockUiDir}`)
  }
  return fs
    .readdirSync(stockUiDir)
    .filter((file) => file.endsWith(".tsx"))
    .sort((a, b) => a.localeCompare(b, "en"))
}

export function collectUsedCnClasses(sources) {
  const used = new Set(["cn-font-heading"])
  for (const source of sources) {
    for (const match of source.matchAll(CN_CLASS_TOKEN_RE)) {
      used.add(match[0])
    }
  }
  return used
}

function rewriteUpstreamImports(source) {
  return source
    .replaceAll("@/registry/bases/base/ui/", "@/components/ui/")
    .replaceAll("@/registry/bases/base/hooks/", "@/hooks/")
    .replaceAll("@/registry/bases/base/lib/", "@/lib/")
    .replaceAll("@/lib/utils", "cn")
}

export async function transformUpstreamTsx(rawSource, options = {}) {
  const iconLibrary = options.iconLibrary ?? "lucide"
  const config = {
    style: "base-nova",
    iconLibrary,
    menuColor: "default",
    menuAccent: "subtle",
    rtl: false,
    tsx: true,
  }

  const normalizedInput = rawSource.replaceAll("\r\n", "\n")
  const transformed = await transformStyle(normalizedInput, {
    styleMap: {},
    transformers: [
      async ({ sourceFile }) => {
        await transformIcons({ sourceFile, config })
        return sourceFile
      },
      async ({ sourceFile }) => {
        await transformMenu({ sourceFile, config })
        return sourceFile
      },
    ],
  })

  return rewriteUpstreamImports(transformed)
    .replace(TRANSLUCENT_TOKEN_RE, "")
    .replaceAll("\r\n", "\n")
}

function findMatchingBrace(input, openIndex) {
  let depth = 0
  let inSingle = false
  let inDouble = false
  let inComment = false
  for (let i = openIndex; i < input.length; i += 1) {
    const ch = input[i]
    const next = input[i + 1]

    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false
        i += 1
      }
      continue
    }

    if (!inSingle && !inDouble && ch === "/" && next === "*") {
      inComment = true
      i += 1
      continue
    }

    if (ch === "'" && !inDouble && input[i - 1] !== "\\") {
      inSingle = !inSingle
      continue
    }
    if (ch === '"' && !inSingle && input[i - 1] !== "\\") {
      inDouble = !inDouble
      continue
    }
    if (inSingle || inDouble) {
      continue
    }

    if (ch === "{") {
      depth += 1
    } else if (ch === "}") {
      depth -= 1
      if (depth === 0) {
        return i
      }
    }
  }
  return -1
}

function extractStyleBody(css, styleName) {
  const normalized = css.replaceAll("\r\n", "\n")
  const rootSelector = `.style-${styleName}`
  const startIdx = normalized.indexOf(rootSelector)
  if (startIdx < 0) {
    throw new Error(`Missing "${rootSelector}" root block in upstream CSS`)
  }
  const openBrace = normalized.indexOf("{", startIdx)
  if (openBrace < 0) {
    throw new Error(`Malformed "${rootSelector}" block in upstream CSS`)
  }
  const closeBrace = findMatchingBrace(normalized, openBrace)
  if (closeBrace < 0) {
    throw new Error(`Unclosed "${rootSelector}" block in upstream CSS`)
  }
  return normalized.slice(openBrace + 1, closeBrace)
}

function parseTopLevelRules(styleBody) {
  const rules = []
  let i = 0
  let bufferStart = 0

  while (i < styleBody.length) {
    const ch = styleBody[i]
    const next = styleBody[i + 1]

    if (ch === "/" && next === "*") {
      const endComment = styleBody.indexOf("*/", i + 2)
      if (endComment < 0) {
        break
      }
      i = endComment + 2
      continue
    }

    if (ch === "{") {
      const closeBrace = findMatchingBrace(styleBody, i)
      if (closeBrace < 0) {
        throw new Error("Unbalanced CSS brace inside style block")
      }
      const preamble = styleBody.slice(bufferStart, i)
      const selector = preamble.replace(/\/\*[\s\S]*?\*\//g, "").trim()
      const blockBody = styleBody.slice(i + 1, closeBrace)
      rules.push({ selector, blockBody })
      i = closeBrace + 1
      bufferStart = i
      continue
    }

    i += 1
  }

  return rules
}

function splitTopLevelSelectorList(selectorList) {
  const parts = []
  let parenDepth = 0
  let bracketDepth = 0
  let inSingle = false
  let inDouble = false
  let start = 0

  for (let i = 0; i < selectorList.length; i += 1) {
    const ch = selectorList[i]
    if (ch === "'" && !inDouble && selectorList[i - 1] !== "\\") {
      inSingle = !inSingle
      continue
    }
    if (ch === '"' && !inSingle && selectorList[i - 1] !== "\\") {
      inDouble = !inDouble
      continue
    }
    if (inSingle || inDouble) {
      continue
    }
    if (ch === "(") {
      parenDepth += 1
    } else if (ch === ")" && parenDepth > 0) {
      parenDepth -= 1
    } else if (ch === "[") {
      bracketDepth += 1
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth -= 1
    } else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const part = selectorList.slice(start, i).trim()
      if (part.length > 0) {
        parts.push(part)
      }
      start = i + 1
    }
  }

  const tail = selectorList.slice(start).trim()
  if (tail.length > 0) {
    parts.push(tail)
  }
  return parts
}

function shouldKeepRule(selector, usedCnClasses) {
  if (!selector) {
    return false
  }
  if (TRANSLUCENT_TOKEN_RE.test(selector)) {
    TRANSLUCENT_TOKEN_RE.lastIndex = 0
    return false
  }
  const cnTokens = selector.match(CN_SELECTOR_TOKEN_RE) ?? []
  if (cnTokens.length === 0) {
    return false
  }
  return cnTokens.every((token) => usedCnClasses.has(token.slice(1)))
}

function transformRuleBody(selector, blockBody) {
  let nextBody = blockBody.trim()
  if (
    selector.includes(".cn-dialog-close") ||
    selector.includes(".cn-sheet-close")
  ) {
    nextBody = nextBody.replace(CLOSE_RIGHT_CLASS_RE, "end-$1")
  }
  nextBody = nextBody.replace(TRANSLUCENT_TOKEN_RE, "")
  return nextBody
}

function pruneStyleRules(styleBody, usedCnClasses, indent = "    ") {
  const rules = parseTopLevelRules(styleBody)
  const keptBlocks = []

  for (const { selector, blockBody } of rules) {
    if (!selector) {
      continue
    }
    if (CONDITIONAL_AT_RULE_RE.test(selector)) {
      const nestedBlocks = pruneStyleRules(
        blockBody,
        usedCnClasses,
        `${indent}  `,
      )
      if (nestedBlocks.length > 0) {
        keptBlocks.push(
          `${indent}${selector} {\n${nestedBlocks.join("\n\n")}\n${indent}}`,
        )
      }
      continue
    }

    const keptSelectors = splitTopLevelSelectorList(selector).filter((part) =>
      shouldKeepRule(part, usedCnClasses),
    )
    if (keptSelectors.length === 0) {
      continue
    }

    const joinedSelector = keptSelectors.join(", ")
    const transformedBody = transformRuleBody(joinedSelector, blockBody)
    if (!transformedBody) {
      continue
    }
    keptBlocks.push(
      `${indent}${joinedSelector} {\n${indent}  ${transformedBody}\n${indent}}`,
    )
  }

  return keptBlocks
}

export function transformUpstreamStyleCss(
  rawCss,
  { styleName, usedCnClasses },
) {
  if (!SUPPORTED_STYLES.includes(styleName)) {
    throw new Error(`Unsupported style "${styleName}"`)
  }
  const body = extractStyleBody(rawCss, styleName)
  const keptBlocks = pruneStyleRules(body, usedCnClasses, "    ")

  return [
    '@reference "./theme.css";',
    "",
    "@layer base {",
    `  .style-${styleName} {`,
    keptBlocks.join("\n\n"),
    "  }",
    "}",
    "",
  ].join("\n")
}

async function defaultFetchText(url) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${response.status}`)
  }
  return response.text()
}

async function formatGeneratedFile(content, filepath) {
  const config = await prettier.resolveConfig(filepath)
  return prettier.format(content, { ...(config ?? {}), filepath })
}

export async function syncStyles(options = {}) {
  const rootDir = options.rootDir ?? ROOT_DIR
  const docsDir = options.docsDir ?? DOCS_DIR
  const fetchText = options.fetchText ?? defaultFetchText

  const shadcnVersion = getPinnedShadcnVersion(rootDir)
  const upstreamTag = `shadcn@${shadcnVersion}`
  const primitives = getStockUiFilenames(rootDir)

  const styledUiDir = path.join(docsDir, "src", "styled-ui")
  const stylesDir = path.join(docsDir, "src", "styles")

  const tsxOutputs = new Map()
  const fetchedPrimitives = await Promise.all(
    primitives.map(async (fileName) => {
      const url = `${UPSTREAM_REPO_RAW_BASE}/${upstreamTag}/apps/v4/registry/bases/base/ui/${fileName}`
      const raw = await fetchText(url)
      return { fileName, raw }
    }),
  )

  for (const { fileName, raw } of fetchedPrimitives) {
    const transformed = await transformUpstreamTsx(raw, { filename: fileName })
    const formatted = await formatGeneratedFile(
      transformed,
      path.join(styledUiDir, fileName),
    )
    tsxOutputs.set(fileName, formatted)
  }

  const usedCnClasses = collectUsedCnClasses(tsxOutputs.values())

  const fetchedStyles = await Promise.all(
    SUPPORTED_STYLES.map(async (styleName) => {
      const url = `${UPSTREAM_REPO_RAW_BASE}/${upstreamTag}/apps/v4/registry/styles/style-${styleName}.css`
      const raw = await fetchText(url)
      return { styleName, raw }
    }),
  )

  const cssOutputs = new Map()
  for (const { styleName, raw } of fetchedStyles) {
    const transformed = transformUpstreamStyleCss(raw, {
      styleName,
      usedCnClasses,
    })
    const formatted = await formatGeneratedFile(
      transformed,
      path.join(stylesDir, `style-${styleName}.css`),
    )
    cssOutputs.set(styleName, formatted)
  }

  const invariantErrors = []
  for (const fileName of primitives) {
    validateSyncedTsxInvariants(
      fileName,
      tsxOutputs.get(fileName) ?? "",
      invariantErrors,
    )
  }
  for (const styleName of SUPPORTED_STYLES) {
    validateSyncedCssInvariants(
      styleName,
      cssOutputs.get(styleName) ?? "",
      invariantErrors,
    )
  }
  if (invariantErrors.length > 0) {
    throw new Error(
      `Synced style invariant check failed; refusing to modify tracked mirror files:\n${invariantErrors.map((err) => `- ${err}`).join("\n")}`,
    )
  }

  fs.mkdirSync(styledUiDir, { recursive: true })
  fs.mkdirSync(stylesDir, { recursive: true })

  const existingStyledFiles = fs
    .readdirSync(styledUiDir)
    .filter((file) => file.endsWith(".tsx"))
  for (const existing of existingStyledFiles) {
    if (!tsxOutputs.has(existing)) {
      fs.unlinkSync(path.join(styledUiDir, existing))
    }
  }

  const checksums = {}
  for (const fileName of primitives) {
    const content = tsxOutputs.get(fileName)
    fs.writeFileSync(path.join(styledUiDir, fileName), content, "utf8")
    checksums[`styled-ui/${fileName}`] = sha256(content)
  }

  for (const styleName of SUPPORTED_STYLES) {
    const content = cssOutputs.get(styleName)
    const cssFile = `style-${styleName}.css`
    fs.writeFileSync(path.join(stylesDir, cssFile), content, "utf8")
    checksums[`styles/${cssFile}`] = sha256(content)
  }

  const manifest = {
    shadcnVersion,
    upstreamTag,
    styles: [...SUPPORTED_STYLES],
    primitives,
    checksums,
  }
  const manifestPath = path.join(styledUiDir, MANIFEST_FILENAME)
  const formattedManifest = await formatGeneratedFile(
    `${JSON.stringify(manifest, null, 2)}\n`,
    manifestPath,
  )
  fs.writeFileSync(manifestPath, formattedManifest, "utf8")

  return manifest
}

function validateSyncedTsxInvariants(fileName, content, errors) {
  if (content.includes("@radix-ui/")) {
    errors.push(`Forbidden @radix-ui import in styled-ui/${fileName}`)
  }
  if (content.includes("IconPlaceholder")) {
    errors.push(`Unresolved IconPlaceholder in styled-ui/${fileName}`)
  }
  if (content.includes("@/registry/bases/")) {
    errors.push(`Unrewritten upstream registry import in styled-ui/${fileName}`)
  }
  if (TRANSLUCENT_TOKEN_RE.test(content)) {
    TRANSLUCENT_TOKEN_RE.lastIndex = 0
    errors.push(`Forbidden translucent menu class in styled-ui/${fileName}`)
  }
}

function validateSyncedCssInvariants(styleName, content, errors) {
  if (!content.includes('@reference "./theme.css";')) {
    errors.push(
      `styles/style-${styleName}.css missing @reference "./theme.css"`,
    )
  }
  if (!content.includes("@layer base {")) {
    errors.push(`styles/style-${styleName}.css must wrap rules in @layer base`)
  }
  if (content.includes("translucent")) {
    errors.push(
      `styles/style-${styleName}.css must strip translucent menu classes`,
    )
  }
  for (const selector of [".cn-dialog-close", ".cn-sheet-close"]) {
    const ruleMatch = new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`, "m").exec(
      content,
    )
    if (!ruleMatch) {
      errors.push(`styles/style-${styleName}.css missing ${selector} rule`)
      continue
    }
    const ruleBody = ruleMatch[1]
    if (CLOSE_RIGHT_CLASS_RE.test(ruleBody)) {
      CLOSE_RIGHT_CLASS_RE.lastIndex = 0
      errors.push(
        `styles/style-${styleName}.css ${selector} contains physical right-* utility instead of logical end-*`,
      )
    }
    if (!/\bend-(?:[0-9]+(?:\.[0-9]+)?|px)\b/.test(ruleBody)) {
      errors.push(
        `styles/style-${styleName}.css ${selector} missing logical end-* positioning`,
      )
    }
  }
}

export function verifySyncedStyles(options = {}) {
  const rootDir = options.rootDir ?? ROOT_DIR
  const docsDir = options.docsDir ?? DOCS_DIR
  const errors = []

  const expectedVersion = getPinnedShadcnVersion(rootDir)
  const stockPrimitives = getStockUiFilenames(rootDir)
  const styledUiDir = path.join(docsDir, "src", "styled-ui")
  const stylesDir = path.join(docsDir, "src", "styles")
  const manifestPath = path.join(styledUiDir, MANIFEST_FILENAME)

  if (!fs.existsSync(manifestPath)) {
    return {
      ok: false,
      errors: [`Missing sync manifest at ${manifestPath}`],
    }
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"))

  if (manifest.shadcnVersion !== expectedVersion) {
    errors.push(
      `Manifest shadcnVersion (${manifest.shadcnVersion}) !== pinned root version (${expectedVersion})`,
    )
  }

  if (
    !Array.isArray(manifest.styles) ||
    manifest.styles.join(",") !== SUPPORTED_STYLES.join(",")
  ) {
    errors.push(
      `Manifest styles mismatch: expected ${SUPPORTED_STYLES.join(", ")}`,
    )
  }

  if (
    !Array.isArray(manifest.primitives) ||
    manifest.primitives.join(",") !== stockPrimitives.join(",")
  ) {
    errors.push(
      `Manifest primitives mismatch against root src/components/ui/ (${stockPrimitives.length} files)`,
    )
  }

  if (fs.existsSync(styledUiDir)) {
    const actualTsx = fs
      .readdirSync(styledUiDir)
      .filter((file) => file.endsWith(".tsx"))
      .sort((a, b) => a.localeCompare(b, "en"))
    if (actualTsx.join(",") !== stockPrimitives.join(",")) {
      errors.push(
        `styled-ui/*.tsx filename parity mismatch: expected ${stockPrimitives.length} files, found ${actualTsx.length}`,
      )
    }
  } else {
    errors.push(`Missing styled-ui directory: ${styledUiDir}`)
  }

  let checkedFiles = 0
  for (const fileName of stockPrimitives) {
    const filePath = path.join(styledUiDir, fileName)
    if (!fs.existsSync(filePath)) {
      errors.push(`Missing synced primitive: styled-ui/${fileName}`)
      continue
    }
    const content = fs.readFileSync(filePath, "utf8")
    const expectedHash = manifest.checksums?.[`styled-ui/${fileName}`]
    const actualHash = sha256(content)
    if (actualHash !== expectedHash) {
      errors.push(`Checksum mismatch for styled-ui/${fileName}`)
    }
    validateSyncedTsxInvariants(fileName, content, errors)
    checkedFiles += 1
  }

  for (const styleName of SUPPORTED_STYLES) {
    const cssFile = `style-${styleName}.css`
    const filePath = path.join(stylesDir, cssFile)
    if (!fs.existsSync(filePath)) {
      errors.push(`Missing synced stylesheet: styles/${cssFile}`)
      continue
    }
    const content = fs.readFileSync(filePath, "utf8")
    const expectedHash = manifest.checksums?.[`styles/${cssFile}`]
    const actualHash = sha256(content)
    if (actualHash !== expectedHash) {
      errors.push(`Checksum mismatch for styles/${cssFile}`)
    }
    validateSyncedCssInvariants(styleName, content, errors)
    checkedFiles += 1
  }

  return {
    ok: errors.length === 0,
    errors,
    checkedFiles,
    primitivesCount: stockPrimitives.length,
    stylesCount: SUPPORTED_STYLES.length,
    shadcnVersion: expectedVersion,
  }
}

async function runCli(argv) {
  const isCheck = argv.includes("--check")
  if (isCheck) {
    const result = verifySyncedStyles()
    if (!result.ok) {
      for (const error of result.errors) {
        console.error(`[sync:styles --check] ${error}`)
      }
      process.exitCode = 1
      return
    }
    console.log(
      `sync:styles --check passed (${result.primitivesCount} primitives, ${result.stylesCount} styles, shadcn@${result.shadcnVersion}).`,
    )
    return
  }

  const manifest = await syncStyles()
  const verification = verifySyncedStyles()
  if (!verification.ok) {
    for (const error of verification.errors) {
      console.error(`[sync:styles] ${error}`)
    }
    process.exitCode = 1
    return
  }
  console.log(
    `Synced ${manifest.primitives.length} primitives and ${manifest.styles.length} styles from ${manifest.upstreamTag}.`,
  )
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectExecution) {
  runCli(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}

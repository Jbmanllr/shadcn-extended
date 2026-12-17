import fs from "node:fs"
import path from "node:path"

import {
  classifyRegistryDependency,
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
} from "./registry-scan.mjs"

const DEFAULT_REPO_BLOB_BASE_URL =
  "https://github.com/Jbmanllr/shadcn-extended/blob/main"

const ROOT_LLMS_PATH = path.join(ROOT_DIR, "public", "llms.txt")

const TIER_ORDER = [1, 2, 3]

function collectHostPrimitiveNames(items) {
  const names = new Set()
  for (const item of items) {
    if (!item || !Array.isArray(item.registryDependencies)) {
      continue
    }
    for (const dep of item.registryDependencies) {
      const classified = classifyRegistryDependency(dep)
      if (classified.kind === "bare") {
        names.add(classified.raw)
      }
    }
  }
  return [...names].sort((a, b) => a.localeCompare(b, "en"))
}

function normalizeSingleLine(text) {
  return String(text ?? "")
    .replace(/\s+/g, " ")
    .trim()
}

function normalizeSiteUrl(siteUrl) {
  if (siteUrl === undefined || siteUrl === null) {
    return null
  }
  const trimmed = String(siteUrl).trim()
  if (trimmed.length === 0) {
    return null
  }
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    throw new Error(
      `Invalid siteUrl "${siteUrl}": expected an http:// or https:// URL.`,
    )
  }
  return trimmed.replace(/\/+$/, "")
}

export function parseGlossaryTerms(glossaryContent) {
  const lines = String(glossaryContent ?? "").split(/\r?\n/)
  const terms = []

  for (let i = 0; i < lines.length; i += 1) {
    const match = /^\*\*([^*]+)\*\*:\s*(.*)$/.exec(lines[i] ?? "")
    if (!match) {
      continue
    }
    const term = match[1].trim()
    let summary = match[2].trim()
    if (summary.length === 0 && i + 1 < lines.length) {
      const nextLine = (lines[i + 1] ?? "").trim()
      if (nextLine.length > 0 && !nextLine.startsWith("_Avoid_")) {
        summary = nextLine
      }
    }
    terms.push({
      term,
      summary: normalizeSingleLine(summary),
    })
  }

  return terms
}

export function extractAdrTitle(adrContent, fileName) {
  const headingMatch = /^#\s+(.+)$/m.exec(String(adrContent ?? ""))
  if (!headingMatch) {
    return fileName.replace(/\.md$/, "")
  }
  const rawHeading = normalizeSingleLine(headingMatch[1])
  return rawHeading.replace(/^ADR-\d{4}:\s*/i, "")
}

function formatAdrCode(fileName) {
  const numMatch = /^(\d{4})-/.exec(fileName)
  return numMatch ? `ADR-${numMatch[1]}` : fileName.replace(/\.md$/, "")
}

function getExtensionFromMap(slug, componentDocExtensions) {
  if (!componentDocExtensions) {
    return ".md"
  }
  if (componentDocExtensions instanceof Map) {
    return componentDocExtensions.get(slug) ?? ".md"
  }
  return componentDocExtensions[slug] ?? ".md"
}

function resolveComponentDocRelPath(slug, componentDocExtensions) {
  const ext = getExtensionFromMap(slug, componentDocExtensions)
  return `docs/components/${slug}${ext}`
}

export function discoverComponentDocExtensions(
  docsComponentsDir = path.join(ROOT_DIR, "docs", "components"),
) {
  const extensionsBySlug = new Map()
  if (!fs.existsSync(docsComponentsDir)) {
    return extensionsBySlug
  }

  const entries = fs
    .readdirSync(docsComponentsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  for (const entry of entries) {
    let ext = null
    let slug = null
    if (entry.name.endsWith(".mdx")) {
      ext = ".mdx"
      slug = entry.name.slice(0, -".mdx".length)
    } else if (entry.name.endsWith(".md")) {
      ext = ".md"
      slug = entry.name.slice(0, -".md".length)
    }
    if (!ext || !slug) {
      continue
    }
    const existing = extensionsBySlug.get(slug)
    if (existing !== undefined && existing !== ext) {
      throw new Error(
        `Duplicate component documentation for "${slug}": both ${slug}${existing} and ${slug}${ext} exist in ${docsComponentsDir}.`,
      )
    }
    extensionsBySlug.set(slug, ext)
  }

  return extensionsBySlug
}

export function collectLlmsCatalogInputs({
  rootDir = ROOT_DIR,
  registry,
} = {}) {
  const docsComponentsDir = path.join(rootDir, "docs", "components")
  const componentDocExtensions =
    discoverComponentDocExtensions(docsComponentsDir)

  const glossaryPath = path.join(rootDir, "GLOSSARY.md")
  const glossaryTerms = fs.existsSync(glossaryPath)
    ? parseGlossaryTerms(fs.readFileSync(glossaryPath, "utf8"))
    : []

  const adrDir = path.join(rootDir, "docs", "adr")
  const adrs = fs.existsSync(adrDir)
    ? fs
        .readdirSync(adrDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b, "en"))
        .map((fileName) => ({
          fileName,
          title: extractAdrTitle(
            fs.readFileSync(path.join(adrDir, fileName), "utf8"),
            fileName,
          ),
        }))
    : []

  return {
    registry,
    componentDocExtensions,
    glossaryTerms,
    adrs,
  }
}

function classifyRegistryItems(items) {
  const validItems = items.filter(
    (item) =>
      item && typeof item.name === "string" && typeof item.type === "string",
  )
  const sortedItems = [...validItems].sort((a, b) =>
    a.name.localeCompare(b.name, "en"),
  )

  const publicUiItems = []
  const publicHookItems = []
  const styleItems = []
  const demoItems = []
  const byTier = new Map(
    TIER_ORDER.map((tier) => [
      tier,
      {
        publicUi: [],
        publicHooks: [],
        styles: [],
        demos: [],
        internalFoundation: [],
      },
    ]),
  )

  for (const item of sortedItems) {
    const tier = TIER_ORDER.includes(item?.meta?.tier) ? item.meta.tier : 3
    const bucket = byTier.get(tier)

    if (item.type === "registry:ui") {
      if (INTERNAL_UI_ITEMS.has(item.name)) {
        bucket.internalFoundation.push(item)
      } else {
        publicUiItems.push(item)
        bucket.publicUi.push(item)
      }
    } else if (item.type === "registry:hook") {
      publicHookItems.push(item)
      bucket.publicHooks.push(item)
    } else if (item.type === "registry:style") {
      styleItems.push(item)
      bucket.styles.push(item)
    } else if (item.type === "registry:component") {
      demoItems.push(item)
      bucket.demos.push(item)
    } else if (item.type === "registry:lib") {
      bucket.internalFoundation.push(item)
    }
  }

  return {
    totalCount: sortedItems.length,
    publicUiCount: publicUiItems.length,
    publicHookCount: publicHookItems.length,
    styleCount: styleItems.length,
    demoCount: demoItems.length,
    byTier,
  }
}

function renderTierCatalogLines(tier, bucket, summary) {
  const tierTotal =
    bucket.publicUi.length +
    bucket.publicHooks.length +
    bucket.styles.length +
    bucket.demos.length +
    bucket.internalFoundation.length

  const styleSummarySegment =
    summary.styleCount > 0
      ? ` · ${summary.styleCount} Opt-in Functional ${summary.styleCount === 1 ? "Style" : "Styles"}`
      : ""

  const heading =
    tier === 3
      ? `## Tier ${tier} Registry Catalog (${tierTotal} Items — ${summary.totalCount} Registry Items · ${summary.publicUiCount} Public UI Components · ${summary.publicHookCount} Public Hooks${styleSummarySegment} · ${summary.demoCount} Runnable Demos Total)`
      : `## Tier ${tier} Registry Catalog (${tierTotal} Items)`

  const lines = [heading]

  if (bucket.publicUi.length > 0) {
    lines.push("", "### Public UI Components (`registry:ui`)", "")
    for (const item of bucket.publicUi) {
      lines.push(`- \`${item.name}\`: ${normalizeSingleLine(item.description)}`)
    }
  }

  if (bucket.publicHooks.length > 0) {
    lines.push("", "### Public Hooks (`registry:hook`)", "")
    for (const item of bucket.publicHooks) {
      lines.push(`- \`${item.name}\`: ${normalizeSingleLine(item.description)}`)
    }
  }

  if (bucket.styles.length > 0) {
    lines.push("", "### Opt-in Functional Styles (`registry:style`)", "")
    for (const item of bucket.styles) {
      lines.push(`- \`${item.name}\`: ${normalizeSingleLine(item.description)}`)
    }
  }

  if (bucket.demos.length > 0) {
    lines.push("", "### Runnable Demos (`registry:component`)", "")
    for (const item of bucket.demos) {
      lines.push(`- \`${item.name}\`: ${normalizeSingleLine(item.description)}`)
    }
  }

  if (bucket.internalFoundation.length > 0) {
    lines.push("", `### Internal Tier ${tier} Foundation`, "")
    for (const item of bucket.internalFoundation) {
      lines.push(
        `- \`${item.name}\` (\`${item.type}\`): ${normalizeSingleLine(item.description)}`,
      )
    }
  }

  return lines
}

function renderGlossaryAndAdrLines({ glossaryTerms, adrs, repoBlobBaseUrl }) {
  const lines = ["## Domain Glossary & Architecture Decisions", ""]
  const termList = glossaryTerms.map((entry) => `**${entry.term}**`).join(", ")
  lines.push(
    `- [Glossary](${repoBlobBaseUrl}/GLOSSARY.md): Canonical domain vocabulary (${termList}).`,
  )

  for (const adr of adrs) {
    lines.push(
      `- [${formatAdrCode(adr.fileName)}](${repoBlobBaseUrl}/docs/adr/${adr.fileName}): ${adr.title}`,
    )
  }

  return lines
}

export function renderLlmsCatalogAppendix({
  registry,
  glossaryTerms = [],
  adrs = [],
  repoBlobBaseUrl = DEFAULT_REPO_BLOB_BASE_URL,
  siteUrl,
} = {}) {
  const cleanRepoBase = String(repoBlobBaseUrl).replace(/\/+$/, "")
  const cleanSiteUrl = normalizeSiteUrl(siteUrl)
  const items = Array.isArray(registry?.items) ? registry.items : []
  const summary = classifyRegistryItems(items)

  const sections = []
  if (cleanSiteUrl !== null) {
    sections.push(
      `## Hosted Documentation & Registry Index\n\n- Hosted LLM index: [${cleanSiteUrl}/llms.txt](${cleanSiteUrl}/llms.txt)`,
    )
  }

  for (const tier of TIER_ORDER) {
    const bucket = summary.byTier.get(tier)
    sections.push(renderTierCatalogLines(tier, bucket, summary).join("\n"))
  }

  sections.push(
    renderGlossaryAndAdrLines({
      glossaryTerms,
      adrs,
      repoBlobBaseUrl: cleanRepoBase,
    }).join("\n"),
  )

  return `${sections.join("\n\n")}\n`
}

export function renderRootLlmsTxt({
  registry,
  componentDocExtensions,
  glossaryTerms = [],
  adrs = [],
  repoBlobBaseUrl = DEFAULT_REPO_BLOB_BASE_URL,
  siteUrl,
} = {}) {
  const cleanRepoBase = String(repoBlobBaseUrl).replace(/\/+$/, "")
  const cleanSiteUrl = normalizeSiteUrl(siteUrl)
  const items = Array.isArray(registry?.items) ? registry.items : []
  const summary = classifyRegistryItems(items)
  const hostPrimitives = collectHostPrimitiveNames(items)
  const hostPrimitivesText =
    hostPrimitives.length > 0
      ? `${hostPrimitives.map((name) => `\`${name}\``).join(", ")}, or any pre-existing host \`command\``
      : "or any pre-existing host `command`"

  const headerLines = [
    "# shadcn-extended",
    "",
    "> Open-source modular adaptive component registry (`shadcn-extended`) for `shadcn/ui` targeting `@base-ui/react` exclusively. Combines stateless **Breakpoint** (`Adaptive`) and **Input Capability** (`ByInput`) branch primitives, stock-overlay composition hooks & bricks (`useAdaptiveOverlay`, `useAdaptiveSelection`, `useDrilldown`, `useStagedValue`, `useBreadcrumbCollapse`, `DrawerKeyboardShell`, `AlertDrawer`, `Drilldown`, `MenuList`, `NavList`, `ActionBar`), and standalone domain pickers & 4-edge navigation bars—wrapping unmodified host `shadcn/ui` Base UI (`base-*`) primitives.",
    "",
    "## Requirements & Zero-Config Install",
    "",
    "- **Base UI only**. Use a `shadcn/ui` project configured with a `base-*` style and `@base-ui/react`. The docs use Nova (`base-nova`). Installed components use your existing Base UI style. Zero `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.",
    `- **Unmodified host primitives**: \`shadcn-extended\` never overwrites stock \`@/components/ui/*\` primitives (${hostPrimitivesText}) and inherits your project's \`shadcn/create\` style tokens automatically.`,
    "- **Install via CLI**:",
    "  ```bash",
    "  pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/<item>",
    "  ```",
  ]

  if (cleanSiteUrl !== null) {
    headerLines.push(
      `- **Hosted documentation & LLM index**: [${cleanSiteUrl}/llms.txt](${cleanSiteUrl}/llms.txt)`,
    )
  }

  headerLines.push(
    "- **Viewport safe area & Base UI Quick Start peer CSS** (recommended in your app's HTML & global CSS):",
    "  ```html",
    '  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
    "  ```",
    "  ```css",
    "  body { position: relative; }",
    "  .root { isolation: isolate; }",
    "  ```",
  )

  const sections = [headerLines.join("\n")]

  for (const tier of TIER_ORDER) {
    const bucket = summary.byTier.get(tier)

    if (bucket.publicUi.length > 0) {
      const docLines = [`## Tier ${tier} Component Documentation`, ""]
      for (const item of bucket.publicUi) {
        const title = normalizeSingleLine(item.title || item.name)
        const docRelPath = resolveComponentDocRelPath(
          item.name,
          componentDocExtensions,
        )
        docLines.push(
          `- [${title}](${cleanRepoBase}/${docRelPath}): ${normalizeSingleLine(item.description)} (\`${item.name}\`)`,
        )
      }
      sections.push(docLines.join("\n"))
    }
  }

  for (const tier of TIER_ORDER) {
    const bucket = summary.byTier.get(tier)
    sections.push(renderTierCatalogLines(tier, bucket, summary).join("\n"))
  }

  sections.push(
    renderGlossaryAndAdrLines({
      glossaryTerms,
      adrs,
      repoBlobBaseUrl: cleanRepoBase,
    }).join("\n"),
  )

  return `${sections.join("\n\n")}\n`
}

export function syncRootLlmsTxt(
  registry,
  {
    rootDir = ROOT_DIR,
    outputPath = ROOT_LLMS_PATH,
    siteUrl = process.env.SITE_URL,
    repoBlobBaseUrl = DEFAULT_REPO_BLOB_BASE_URL,
  } = {},
) {
  const inputs = collectLlmsCatalogInputs({ rootDir, registry })
  const content = renderRootLlmsTxt({
    ...inputs,
    siteUrl,
    repoBlobBaseUrl,
  })
  const previous = fs.existsSync(outputPath)
    ? fs.readFileSync(outputPath, "utf8")
    : null
  const changed = previous !== content
  if (changed) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true })
    fs.writeFileSync(outputPath, content, "utf8")
  }
  return {
    outputPath,
    content,
    changed,
  }
}

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
)

const PNPM_BUILTINS = new Set([
  "add",
  "approve-builds",
  "audit",
  "config",
  "create",
  "dlx",
  "env",
  "exec",
  "fetch",
  "help",
  "i",
  "init",
  "install",
  "link",
  "list",
  "ls",
  "outdated",
  "pack",
  "patch",
  "patch-commit",
  "prune",
  "publish",
  "rebuild",
  "remove",
  "rm",
  "self-update",
  "setup",
  "store",
  "unlink",
  "up",
  "update",
  "why",
])

function stripFencedCodeBlocks(markdown: string): string {
  const lines = markdown.split(/\r?\n/)
  let activeFence: { readonly char: string; readonly len: number } | null = null
  return lines
    .map((line) => {
      const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line)
      if (activeFence) {
        const closeMatch = new RegExp(
          `^\\s*${activeFence.char}{${String(activeFence.len)},}\\s*$`,
        )
        if (closeMatch.test(line)) {
          activeFence = null
        }
        return ""
      }
      if (fenceMatch) {
        const token = fenceMatch[1] ?? "```"
        activeFence = { char: token[0] ?? "`", len: token.length }
        return ""
      }
      return line
    })
    .join("\n")
}

function extractRelativeMarkdownLinks(markdown: string): string[] {
  const stripped = stripFencedCodeBlocks(markdown)
  const targets: string[] = []
  let i = 0

  while (i < stripped.length) {
    // Skip standalone inline code spans so `[foo](bar)` inside `` `...` `` is ignored.
    if (stripped[i] === "`") {
      let tickCount = 0
      while (stripped[i + tickCount] === "`") {
        tickCount += 1
      }
      const closeIndex = stripped.indexOf("`".repeat(tickCount), i + tickCount)
      if (closeIndex === -1) {
        i += tickCount
      } else {
        i = closeIndex + tickCount
      }
      continue
    }

    if (stripped[i] === "[") {
      // Find matching `]` while respecting inline code spans inside the link label.
      let j = i + 1
      let depth = 1
      while (j < stripped.length && depth > 0) {
        if (stripped[j] === "\\") {
          j += 2
          continue
        }
        if (stripped[j] === "`") {
          let tickCount = 0
          while (stripped[j + tickCount] === "`") {
            tickCount += 1
          }
          const closeIndex = stripped.indexOf(
            "`".repeat(tickCount),
            j + tickCount,
          )
          j = closeIndex === -1 ? j + tickCount : closeIndex + tickCount
          continue
        }
        if (stripped[j] === "[") {
          depth += 1
        } else if (stripped[j] === "]") {
          depth -= 1
        }
        j += 1
      }

      if (depth === 0 && stripped[j] === "(") {
        let k = j + 1
        let parenDepth = 1
        while (k < stripped.length && parenDepth > 0 && stripped[k] !== "\n") {
          if (stripped[k] === "\\") {
            k += 2
            continue
          }
          if (stripped[k] === "(") {
            parenDepth += 1
          } else if (stripped[k] === ")") {
            parenDepth -= 1
          }
          k += 1
        }

        if (parenDepth === 0) {
          const rawInside = stripped.slice(j + 1, k - 1).trim()
          const targetToken = rawInside.startsWith("<")
            ? rawInside.slice(1, rawInside.indexOf(">"))
            : (rawInside.split(/\s+/)[0] ?? "")
          if (targetToken && !/^(?:https?:|mailto:|#)/i.test(targetToken)) {
            targets.push(targetToken)
          }
          i = k
          continue
        }
      }
    }

    i += 1
  }

  return targets
}

function validateAgentDocLinks(filePath: string, content: string): string[] {
  const dir = path.dirname(filePath)
  const broken: string[] = []
  for (const rawTarget of extractRelativeMarkdownLinks(content)) {
    const cleanTarget = rawTarget.replace(/[?#].*$/, "")
    if (!cleanTarget) {
      continue
    }
    const resolved = path.resolve(dir, cleanTarget)
    if (!fs.existsSync(resolved)) {
      broken.push(
        `${rawTarget} (resolved: ${path.relative(REPO_ROOT, resolved)})`,
      )
    }
  }
  return broken
}

interface PnpmValidationContext {
  readonly rootScripts: ReadonlySet<string>
  readonly docsScripts: ReadonlySet<string>
  readonly binExists: (bin: string) => boolean
}

function validateAgentDocPnpmCommands(
  content: string,
  ctx: PnpmValidationContext,
): string[] {
  const unknown: string[] = []
  const tokenPattern =
    /\bpnpm\s+([^\s`",.);'\]}>]+)(?:\s+([^\s`",.);'\]}>]+))?(?:\s+([^\s`",.);'\]}>]+))?/g

  for (const match of content.matchAll(tokenPattern)) {
    const arg1 = match[1] ?? ""
    const arg2 = match[2] ?? ""
    const arg3 = match[3] ?? ""

    if (!arg1 || arg1.startsWith("<")) {
      continue
    }

    if (arg1 === "run") {
      if (arg2 && !arg2.startsWith("<") && !ctx.rootScripts.has(arg2)) {
        unknown.push(`pnpm run ${arg2}`)
      }
      continue
    }

    if (arg1 === "--filter") {
      if (
        arg2 === "@systheme/docs" &&
        arg3 &&
        !arg3.startsWith("-") &&
        !arg3.startsWith("<") &&
        arg3 !== "run" &&
        !PNPM_BUILTINS.has(arg3) &&
        !ctx.docsScripts.has(arg3) &&
        !ctx.binExists(arg3)
      ) {
        unknown.push(`pnpm --filter @systheme/docs ${arg3}`)
      }
      continue
    }

    if (arg1.startsWith("-") || PNPM_BUILTINS.has(arg1)) {
      continue
    }

    if (!ctx.rootScripts.has(arg1) && !ctx.binExists(arg1)) {
      unknown.push(`pnpm ${arg1}`)
    }
  }

  return unknown
}

const RETIRED_PATH_PATTERNS: ReadonlyArray<{
  readonly label: string
  readonly regex: RegExp
}> = [
  {
    label: "retired dev/ path",
    regex: /(?<![A-Za-z0-9._/-])(?:\.\/)?dev\//g,
  },
  {
    label: "retired root vite.config.ts path",
    regex: /(?<![A-Za-z0-9._/-])(?:\.\/)?vite\.config\.ts\b/g,
  },
  {
    label: "retired registry/base/ path",
    regex: /(?<![A-Za-z0-9._/-])(?:\.\/)?registry\/base\b\/?/g,
  },
  {
    label: "retired shadcn-extended brand",
    regex: /(?<!Jbmanllr\/)\bshadcn-extended\b/gi,
  },
]

function validateAgentDocRetiredPaths(content: string): string[] {
  const findings: string[] = []
  const lines = content.split(/\r?\n/)
  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? ""
    for (const { label, regex } of RETIRED_PATH_PATTERNS) {
      regex.lastIndex = 0
      const match = regex.exec(line)
      if (match) {
        findings.push(`line ${String(idx + 1)}: ${label} (${match[0]})`)
      }
    }
  }
  return findings
}

const RETIRED_WRAPPER_IDENTIFIER_RE =
  /\b(?:AdaptiveDialog|AdaptivePopover|AdaptiveSelect|AdaptiveCombobox|AdaptiveDropdownMenu|AdaptiveContextMenu|AdaptiveMenubar|AdaptiveNavigationMenu|AdaptiveAlertDialog|AdaptiveHoverCard|AdaptiveActionBar|AdaptiveBreadcrumb|AdaptiveCommand|AdaptiveCommandDialog|AdaptiveDatePicker|AdaptiveDateRangePicker|AdaptiveDateTimePicker|AdaptiveFacetedFilter|AdaptiveFilters|AdaptiveInspector|AdaptiveSheet|AdaptiveTimePicker|AdaptiveTimeRangePicker|HybridTooltip|sheetSurface|useFilterDraft|responsive-drilldown|responsive-picker-frame|hubMeta|hubState|activeFacet)\b|foundation\/(?:surfaces|action-sheet)\b/g

const REPO_BACKTICK_PATH_PREFIX_RE =
  /^(?:\.\/)?(?:scripts|registry|apps\/docs|docs|tests|packages|src|public|\.githooks|\.github)\/[^\s`]+$/

const GENERATED_BUILD_OUTPUT_PATHS = new Set([
  "apps/docs/build",
  "packages/time/dist",
  "public/r",
])

const STEM_EXTENSIONS = [".ts", ".tsx", ".mjs", ".js"]

function repoPathExists(cleanRelPath: string): boolean {
  if (GENERATED_BUILD_OUTPUT_PATHS.has(cleanRelPath)) {
    return true
  }
  const absPath = path.resolve(REPO_ROOT, cleanRelPath)
  if (fs.existsSync(absPath)) {
    return true
  }
  if (path.extname(cleanRelPath) === "") {
    return STEM_EXTENSIONS.some((ext) => fs.existsSync(`${absPath}${ext}`))
  }
  return false
}

function validateBacktickedRepoPaths(content: string): string[] {
  const stripped = stripFencedCodeBlocks(content)
  const lines = stripped.split(/\r?\n/)
  const missing: string[] = []

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? ""
    for (const match of line.matchAll(/`([^`]+)`/g)) {
      const token = (match[1] ?? "").trim()
      if (!REPO_BACKTICK_PATH_PREFIX_RE.test(token)) {
        continue
      }
      if (/[*<>{}$]/.test(token)) {
        continue
      }
      const clean = token
        .replace(/^\.\//, "")
        .replace(/[:#?].*$/, "")
        .replace(/\/+$/, "")
      if (!clean || repoPathExists(clean)) {
        continue
      }
      missing.push(`line ${String(idx + 1)}: ${token}`)
    }
  }

  return missing
}

function validateRetiredWrapperIdentifiers(content: string): string[] {
  const findings: string[] = []
  const lines = content.split(/\r?\n/)

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? ""
    RETIRED_WRAPPER_IDENTIFIER_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = RETIRED_WRAPPER_IDENTIFIER_RE.exec(line)) !== null) {
      findings.push(`line ${String(idx + 1)}: retired identifier (${match[0]})`)
    }
  }

  return findings
}

function walkMdxFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) {
    return []
  }
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkMdxFiles(fullPath))
    } else if (entry.isFile() && entry.name.endsWith(".mdx")) {
      results.push(fullPath)
    }
  }
  return results.sort()
}

function loadPackageScripts(pkgJsonPath: string): ReadonlySet<string> {
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
    readonly scripts?: Record<string, string>
  }
  return new Set(Object.keys(pkg.scripts ?? {}))
}

function getAgentDocFiles(): string[] {
  const agentsDir = path.join(REPO_ROOT, "docs", "agents")
  const agentDirFiles = fs
    .readdirSync(agentsDir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => path.join(agentsDir, name))

  return [
    path.join(REPO_ROOT, "AGENTS.md"),
    path.join(REPO_ROOT, "CLAUDE.md"),
    path.join(REPO_ROOT, "CODING_STANDARDS.md"),
    path.join(REPO_ROOT, "GLOSSARY.md"),
    path.join(REPO_ROOT, "README.md"),
    path.join(REPO_ROOT, "packages", "time", "README.md"),
    path.join(REPO_ROOT, "docs", "testing.md"),
    ...agentDirFiles,
  ]
}

function getPublicMdxDocFiles(): string[] {
  return [
    path.join(REPO_ROOT, "docs", "index.mdx"),
    ...walkMdxFiles(path.join(REPO_ROOT, "docs", "components")),
    ...walkMdxFiles(path.join(REPO_ROOT, "docs", "guides")),
    ...walkMdxFiles(path.join(REPO_ROOT, "docs", "packages")),
  ]
}

describe("agent-facing documentation invariants", () => {
  const rootScripts = loadPackageScripts(path.join(REPO_ROOT, "package.json"))
  const docsScripts = loadPackageScripts(
    path.join(REPO_ROOT, "apps", "docs", "package.json"),
  )
  const pnpmCtx: PnpmValidationContext = {
    rootScripts,
    docsScripts,
    binExists: (bin) =>
      fs.existsSync(path.join(REPO_ROOT, "node_modules", ".bin", bin)),
  }

  it("detects broken links, unknown pnpm commands, and retired paths while allowing valid references", () => {
    const syntheticDocPath = path.join(REPO_ROOT, "docs", "agents", "sample.md")

    // Links: broken file/dir rejected; valid relative file, directory, external URL, inline-code expression accepted
    expect(
      validateAgentDocLinks(
        syntheticDocPath,
        [
          "See [missing](./does-not-exist.md) and [missing dir](../nope/).",
          "Valid: [ADR-0017](../adr/0017-systheme-modular-architecture-and-rebrand.md), [ADRs](../adr/), [site](https://systheme.dev/docs), `#section`.",
          "Inline code `[not-a-link](./nope.md)` is ignored.",
          "```md",
          "[fenced](./also-ignored.md)",
          "```",
        ].join("\n"),
      ),
    ).toEqual([
      "./does-not-exist.md (resolved: docs/agents/does-not-exist.md)",
      "../nope/ (resolved: docs/nope)",
    ])

    // pnpm commands: bogus scripts rejected; real scripts, builtins, bins, and valid --filter commands accepted
    expect(
      validateAgentDocPnpmCommands(
        [
          "Run `pnpm check:t1`, `pnpm vitest run`, `pnpm exec playwright install chromium`, `pnpm --filter @systheme/docs test:e2e:dev`, and `pnpm <script>`.",
          "Bad: `pnpm bogus:script`, `pnpm run bogus:run`, `pnpm --filter @systheme/docs bogus:docs`.",
        ].join("\n"),
        pnpmCtx,
      ),
    ).toEqual([
      "pnpm bogus:script",
      "pnpm run bogus:run",
      "pnpm --filter @systheme/docs bogus:docs",
    ])

    // Retired paths & brand: dev/, root vite.config.ts, registry/base/, and shadcn-extended rejected; apps/docs/vite.config.ts, vitest.config.ts, .dev URLs, registry/core/, registry/shadcn/, Systheme accepted
    expect(
      validateAgentDocRetiredPaths(
        [
          "Keep https://systheme.dev/docs, `Systheme`, `shadcn-systheme`, `@systheme/docs`, `apps/docs/vite.config.ts`, `vitest.config.ts`, `registry/core/lib/`, `registry/shadcn/ui/`, `pnpm dev:clean`, and `wrangler dev`.",
          "Retired: `dev/App.tsx` and `./dev/` and `vite.config.ts` and `registry/base/ui/` and `@shadcn-extended/docs`.",
        ].join("\n"),
      ),
    ).toEqual([
      "line 2: retired dev/ path (dev/)",
      "line 2: retired root vite.config.ts path (vite.config.ts)",
      "line 2: retired registry/base/ path (registry/base/)",
      "line 2: retired shadcn-extended brand (shadcn-extended)",
    ])
    // Backticked repo paths: broken concrete paths rejected; real files, dirs, stems, globs, templates, brace sets, and build outputs accepted
    expect(
      validateBacktickedRepoPaths(
        [
          "Valid: `scripts/check-registry-invariants.mjs`, `registry/shadcn/ui/foundation/selection-commit`, `docs/agents/*.md`, `docs/<name>.mdx`, `registry/shadcn/ui/overlays/{drawer-keyboard-shell,alert-drawer}`, `apps/docs/build`.",
          "Broken: `scripts/does-not-exist.mjs` and `registry/shadcn/ui/nope.tsx` and `apps/docs/src/missing.ts`.",
          "```ts",
          "// `scripts/ignored-in-fence.mjs`",
          "```",
        ].join("\n"),
      ),
    ).toEqual([
      "line 2: scripts/does-not-exist.mjs",
      "line 2: registry/shadcn/ui/nope.tsx",
      "line 2: apps/docs/src/missing.ts",
    ])

    // Retired wrapper/plumbing identifiers: retired symbols rejected; live symbols (including useAdaptiveSelection) accepted
    expect(
      validateRetiredWrapperIdentifiers(
        [
          "Keep: `Adaptive`, `ByInput`, `useAdaptiveOverlay`, `useAdaptiveSelection`, `DrawerKeyboardShell`, `AlertDrawer`, `MenuList`, `NavList`, `Drilldown`, `FacetedFilter`, `CommandPanel`.",
          "Retired: `AdaptiveDialog`, `AdaptiveSelect`, `HybridTooltip`, `sheetSurface`, `foundation/surfaces`, `foundation/action-sheet`, `responsive-drilldown`, `responsive-picker-frame`, `data-responsive-picker-frame`, `useFilterDraft`, `hubMeta`, `hubState`, `activeFacet`.",
        ].join("\n"),
      ),
    ).toEqual([
      "line 2: retired identifier (AdaptiveDialog)",
      "line 2: retired identifier (AdaptiveSelect)",
      "line 2: retired identifier (HybridTooltip)",
      "line 2: retired identifier (sheetSurface)",
      "line 2: retired identifier (foundation/surfaces)",
      "line 2: retired identifier (foundation/action-sheet)",
      "line 2: retired identifier (responsive-drilldown)",
      "line 2: retired identifier (responsive-picker-frame)",
      "line 2: retired identifier (responsive-picker-frame)",
      "line 2: retired identifier (useFilterDraft)",
      "line 2: retired identifier (hubMeta)",
      "line 2: retired identifier (hubState)",
      "line 2: retired identifier (activeFacet)",
    ])
  })

  it("keeps relative links, pnpm scripts, backticked repo paths, and retired-path/wrapper references valid across all agent, root, and public MDX docs", () => {
    const docFiles = getAgentDocFiles()
    expect(docFiles.length).toBeGreaterThanOrEqual(9)

    for (const filePath of docFiles) {
      const rel = path.relative(REPO_ROOT, filePath)
      const content = fs.readFileSync(filePath, "utf8")

      expect(
        validateAgentDocLinks(filePath, content),
        `${rel} has broken relative markdown links`,
      ).toEqual([])

      expect(
        validateAgentDocPnpmCommands(content, pnpmCtx),
        `${rel} references unknown pnpm scripts or binaries`,
      ).toEqual([])

      expect(
        validateAgentDocRetiredPaths(content),
        `${rel} references retired dev/, root vite.config.ts, registry/base/ paths, or retired shadcn-extended brand`,
      ).toEqual([])

      expect(
        validateBacktickedRepoPaths(content),
        `${rel} references non-existent backticked repository paths`,
      ).toEqual([])

      expect(
        validateRetiredWrapperIdentifiers(content),
        `${rel} references retired wrapper or plumbing identifiers`,
      ).toEqual([])
    }

    const publicMdxFiles = getPublicMdxDocFiles()
    expect(publicMdxFiles.length).toBeGreaterThanOrEqual(20)
    for (const filePath of publicMdxFiles) {
      const rel = path.relative(REPO_ROOT, filePath)
      const content = fs.readFileSync(filePath, "utf8")
      expect(
        validateRetiredWrapperIdentifiers(content),
        `${rel} references retired wrapper or plumbing identifiers`,
      ).toEqual([])
    }

    const agentsMd = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8")
    expect(agentsMd).toContain("Systheme")
    expect(agentsMd).toContain("shadcn-systheme")
    expect(agentsMd).toContain(
      "0017-systheme-modular-architecture-and-rebrand.md",
    )

    const testingMd = fs.readFileSync(
      path.join(REPO_ROOT, "docs", "testing.md"),
      "utf8",
    )
    expect(testingMd).toContain("@systheme/docs")
  })
})

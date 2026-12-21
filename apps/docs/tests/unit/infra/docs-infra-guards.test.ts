import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

import { analyzeWorkspaceGraph } from "../../../../../scripts/dependency-graph.mjs"
import { findDuplicateIds } from "./html-helpers"

const DOCS_APP_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
)
const REPO_ROOT = path.resolve(DOCS_APP_DIR, "../..")
const PUBLISHED_DOCS_DIR = path.join(REPO_ROOT, "docs")

function walkMdxFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) {
    return out
  }
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
  for (const entry of entries) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkMdxFiles(abs, out)
    } else if (entry.isFile() && entry.name.endsWith(".mdx")) {
      out.push(abs)
    }
  }
  return out
}

function stripMarkdownCode(source: string): string {
  return source
    .replace(/^```[\s\S]*?^```/gm, "")
    .replace(/^~~~[\s\S]*?^~~~/gm, "")
    .replace(/`[^`\n]+`/g, "")
}

describe("infra/html-helpers findDuplicateIds (astra:F42)", () => {
  it("ignores repeated data-id / aria-id attributes and attribute values while catching real duplicate HTML id attributes", () => {
    const cleanHtml = [
      '<div data-id="row-1" aria-id="row-1" title=\'id="row-1"\'>First</div>',
      '<div data-id="row-1" aria-id="row-1" id="unique-a">Second</div>',
      '<span data-id="row-1" id="unique-b">Third</span>',
    ].join("")
    expect(findDuplicateIds(cleanHtml)).toEqual([])

    const duplicateHtml = [
      '<section id="panel-a" data-id="shared">',
      '  <div id="panel-a">Collision</div>',
      "  <span ID='panel-b'>Case-insensitive</span>",
      '  <p id="panel-b">Second collision</p>',
      "</section>",
    ].join("\n")
    expect(findDuplicateIds(duplicateHtml)).toEqual([
      "panel-a (2x)",
      "panel-b (2x)",
    ])
  })
})

describe("published MDX relative link hygiene (neon:F4)", () => {
  it("rejects relative ../ *.md links across published docs/**/*.mdx files", () => {
    const mdxFiles = [
      ...(fs.existsSync(path.join(PUBLISHED_DOCS_DIR, "index.mdx"))
        ? [path.join(PUBLISHED_DOCS_DIR, "index.mdx")]
        : []),
      ...walkMdxFiles(path.join(PUBLISHED_DOCS_DIR, "components")),
      ...walkMdxFiles(path.join(PUBLISHED_DOCS_DIR, "quick-start")),
      ...walkMdxFiles(path.join(PUBLISHED_DOCS_DIR, "learn")),
      ...walkMdxFiles(path.join(PUBLISHED_DOCS_DIR, "guides")),
      ...walkMdxFiles(path.join(PUBLISHED_DOCS_DIR, "reference")),
    ]
    expect(mdxFiles.length).toBeGreaterThan(0)

    const violations: string[] = []
    const relativeMdLinkRe =
      /\]\(\s*(\.\.\/[^)\s]*\.md(?:[?#][^)\s]*)?)\s*\)|href=["'](\.\.\/[^"']*\.md(?:[?#][^"']*)?)["']/gi

    for (const filePath of mdxFiles) {
      const content = stripMarkdownCode(fs.readFileSync(filePath, "utf8"))
      const rel = path.relative(REPO_ROOT, filePath).split(path.sep).join("/")
      for (const match of content.matchAll(relativeMdLinkRe)) {
        const target = match[1] ?? match[2] ?? ""
        violations.push(`${rel} -> ${target}`)
      }
    }

    expect(
      violations,
      "Published docs/**/*.mdx must not contain relative ../ *.md links (use canonical site routes or GitHub URLs)",
    ).toEqual([])
  })
})

describe("apps/docs ESLint DAG enforcement", () => {
  it("rejects upward and sideways cross-layer imports across src/{shared,lib,recipes,components,build,playgrounds}/", async () => {
    const eslint = new ESLint({ cwd: DOCS_APP_DIR })

    const forbiddenCases: ReadonlyArray<readonly [string, string]> = [
      ["src/shared/probe.ts", 'import "../lib/site-config"\n'],
      ["src/shared/probe.ts", 'import "../playgrounds/option-group"\n'],
      ["src/shared/probe.ts", 'import "../recipes/examples/choose-date"\n'],
      ["src/lib/probe.ts", 'import "../components/theme-toggle"\n'],
      ["src/lib/probe.ts", 'import "../build/markdown"\n'],
      ["src/lib/probe.ts", 'import "../routes/home"\n'],
      ["src/lib/probe.ts", 'import "../playgrounds/option-group"\n'],
      ["src/lib/probe.ts", 'import "../recipes/examples/choose-date"\n'],
      ["src/lib/probe.mjs", 'import "../components/theme-toggle"\n'],
      ["src/recipes/examples/probe.tsx", 'import "../../shared/catalog"\n'],
      ["src/recipes/examples/probe.tsx", 'import "../../lib/site-config"\n'],
      [
        "src/recipes/examples/probe.tsx",
        'import "../../components/theme-toggle"\n',
      ],
      ["src/recipes/examples/probe.tsx", 'import "../../.generated/catalog"\n'],
      [
        "src/recipes/examples/probe.tsx",
        'import { Link } from "react-router"\n',
      ],
      [
        "src/recipes/examples/probe.tsx",
        'import { llms } from "fumadocs-core/source"\n',
      ],
      ["src/components/probe.tsx", 'import "../build/markdown"\n'],
      ["src/components/probe.tsx", 'import "../routes/docs"\n'],
      ["src/build/probe.ts", 'import "../components/theme-toggle"\n'],
      ["src/build/probe.ts", 'import "../routes/docs"\n'],
      ["src/build/probe.ts", 'import "../playgrounds/option-group"\n'],
      ["src/playgrounds/probe.tsx", 'import "../build/markdown"\n'],
      ["src/playgrounds/probe.tsx", 'import "../routes/docs"\n'],
      ["src/playgrounds/probe.tsx", 'import "../components/theme-toggle"\n'],
    ]

    for (const [relPath, source] of forbiddenCases) {
      const results = await eslint.lintText(source, {
        filePath: path.join(DOCS_APP_DIR, relPath),
      })
      const ruleIds = results.flatMap((result) =>
        result.messages.map((message) => message.ruleId),
      )
      expect(ruleIds, `${relPath} should reject: ${source.trim()}`).toContain(
        "no-restricted-imports",
      )
    }

    const allowedResults = await eslint.lintText(
      'import { Button } from "@/components/ui/button"\nimport { BREAKPOINTS } from "../shared/breakpoints"\nexport const ok = [Button, BREAKPOINTS]\n',
      { filePath: path.join(DOCS_APP_DIR, "src/playgrounds/probe.tsx") },
    )
    const allowedImportErrors = allowedResults.flatMap((result) =>
      result.messages.filter((m) => m.ruleId === "no-restricted-imports"),
    )
    expect(allowedImportErrors).toEqual([])
  }, 15_000)

  it("forbids apps/docs/src/** from importing apps/docs/scripts/** at any nesting depth", () => {
    const { report, errors } = analyzeWorkspaceGraph({ rootDir: REPO_ROOT })
    expect(errors).toEqual([])
    const violations: string[] = []
    for (const [source, targets] of Object.entries(report.imports)) {
      if (!source.startsWith("apps/docs/src/")) continue
      for (const target of targets) {
        if (target.startsWith("apps/docs/scripts/")) {
          violations.push(`${source} -> ${target}`)
        }
      }
    }
    expect(violations).toEqual([])
  }, 15_000)
})

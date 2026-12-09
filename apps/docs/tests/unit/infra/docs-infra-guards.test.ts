import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { findDuplicateIds } from "../families/test-helpers"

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

describe("families/test-helpers findDuplicateIds (astra:F42)", () => {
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
      ...walkMdxFiles(path.join(PUBLISHED_DOCS_DIR, "guides")),
      ...walkMdxFiles(path.join(PUBLISHED_DOCS_DIR, "packages")),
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

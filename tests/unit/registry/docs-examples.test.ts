import { describe, expect, it } from "vitest"

import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import {
  checkMdxExamples,
  checkPublishedMdxExamples,
  discoverPublishedMdxFiles,
  extractFencedCodeBlocks,
} from "./docs/mdx-examples"

describe("Compiler-backed MDX code examples check", () => {
  it("extracts and classifies every fenced code block across published MDX docs and compiles all TS/TSX examples cleanly with tsc", () => {
    const publishedFiles = discoverPublishedMdxFiles(ROOT_DIR)
    expect(publishedFiles.length).toBeGreaterThanOrEqual(38)
    expect(publishedFiles).toContain("docs/index.mdx")
    expect(publishedFiles).toContain("docs/quick-start/vite.mdx")
    expect(publishedFiles).toContain("docs/learn/choosing-a-surface.mdx")
    expect(publishedFiles).toContain("docs/guides/index.mdx")
    expect(publishedFiles).toContain("docs/reference/hooks.mdx")
    expect(publishedFiles).toContain("docs/reference/styles.mdx")
    expect(publishedFiles).toContain("docs/components/faceted-filter.mdx")

    const result = checkPublishedMdxExamples(ROOT_DIR)
    expect(result.filesChecked).toBe(publishedFiles.length)
    expect(result.compiledTsBlocks).toBeGreaterThanOrEqual(120)
    expect(result.nonTsBlocks).toBeGreaterThan(0)
    expect(result.foldedBlocks).toBeGreaterThan(0)
    expect(
      result.formattedErrors,
      `MDX code example check failed:\n${result.formattedErrors.join("\n")}`,
    ).toEqual([])
  }, 30_000)

  it("rejects type errors, renamed/missing imports, errors inside folded lines, malformed folds, unlabeled blocks, and unrecognized languages while honoring explicit not-code/pseudo skips", () => {
    const syntheticDocs = [
      {
        filePath: "docs/guides/negative-type-error.mdx",
        content: [
          "---",
          "title: Type Error",
          "description: Negative fixture with a real TypeScript type error.",
          "---",
          "",
          "```tsx",
          'import { Section } from "@/components/ui/shadcn-extended/section"',
          "",
          "export function BrokenProp() {",
          '  return <Section rules="diagonal" />',
          "}",
          "```",
          "",
        ].join("\n"),
      },
      {
        filePath: "docs/guides/negative-renamed-import.mdx",
        content: [
          "---",
          "title: Renamed Import",
          "description: Negative fixture with a renamed export and missing module.",
          "---",
          "",
          "```tsx",
          'import { RenamedContainer } from "@/components/ui/shadcn-extended/container"',
          'import { MissingThing } from "@/components/ui/shadcn-extended/does-not-exist"',
          "",
          "export const used = [RenamedContainer, MissingThing]",
          "```",
          "",
        ].join("\n"),
      },
      {
        filePath: "docs/guides/negative-folded-error.mdx",
        content: [
          "---",
          "title: Folded Error",
          "description: Proves folded lines are still compiled by tsc.",
          "---",
          "",
          "```tsx",
          "// #fold",
          'import { Container } from "@/components/ui/shadcn-extended/container"',
          'const brokenCount: number = "not-a-number"',
          "// #endfold",
          "",
          "export function ValidUsage() {",
          "  return <Container>{brokenCount}</Container>",
          "}",
          "```",
          "",
        ].join("\n"),
      },
      {
        filePath: "docs/guides/negative-malformed-fold.mdx",
        content: [
          "---",
          "title: Malformed Fold",
          "description: Negative fixture with unclosed and stray fold markers.",
          "---",
          "",
          "```tsx",
          "// #fold",
          "export const ok = 1",
          "```",
          "",
          "```tsx",
          "export const ok2 = 2",
          "// #endfold",
          "```",
          "",
        ].join("\n"),
      },
      {
        filePath: "docs/guides/negative-fence-classification.mdx",
        content: [
          "---",
          "title: Fence Classification",
          "description: Negative fixture for unlabeled and unrecognized fences plus explicit skips.",
          "---",
          "",
          "```",
          "unlabeled block must fail",
          "```",
          "",
          "```unknownlang",
          "unrecognized language without not-code must fail",
          "```",
          "",
          "```tsx not-code",
          "const intentionallyInvalid: number = <NotImported />",
          "```",
          "",
          "```ts pseudo",
          "let x = pseudo syntax ???",
          "```",
          "",
          "```bash",
          "pnpm check:t1",
          "```",
          "",
        ].join("\n"),
      },
    ]

    const extracted = extractFencedCodeBlocks(
      syntheticDocs[4]!.filePath,
      syntheticDocs[4]!.content,
    )
    expect(extracted.map((block) => block.classification.kind)).toEqual([
      "invalid",
      "invalid",
      "skipped",
      "skipped",
      "non-ts",
    ])

    const result = checkMdxExamples({
      rootDir: ROOT_DIR,
      sources: syntheticDocs,
    })

    expect(result.skippedBlocks).toBe(2)
    expect(result.nonTsBlocks).toBe(1)

    const byFile = (filePath: string) =>
      result.diagnostics.filter((diag) => diag.filePath === filePath)

    // 1. Real type error on invalid prop literal
    const typeErrors = byFile("docs/guides/negative-type-error.mdx")
    expect(typeErrors.length).toBeGreaterThan(0)
    expect(
      typeErrors.some(
        (diag) => diag.kind === "typecheck" && diag.code === 2322,
      ),
    ).toBe(true)

    // 2. Renamed export (TS2305) + missing module (TS2307)
    const importErrors = byFile("docs/guides/negative-renamed-import.mdx")
    expect(
      importErrors.some(
        (diag) => diag.kind === "typecheck" && diag.code === 2305,
      ),
    ).toBe(true)
    expect(
      importErrors.some(
        (diag) => diag.kind === "typecheck" && diag.code === 2307,
      ),
    ).toBe(true)

    // 3. Error inside a // #fold region is still caught by tsc
    const foldedErrors = byFile("docs/guides/negative-folded-error.mdx")
    expect(
      foldedErrors.some(
        (diag) => diag.kind === "typecheck" && diag.code === 2322,
      ),
    ).toBe(true)

    // 4. Malformed fold markers fail cleanly
    const malformedFoldErrors = byFile(
      "docs/guides/negative-malformed-fold.mdx",
    )
    expect(
      malformedFoldErrors.filter((diag) => diag.kind === "malformed-fold"),
    ).toHaveLength(2)

    // 5. Unlabeled & unrecognized fences fail, while not-code/pseudo/bash do NOT fail
    const fenceErrors = byFile("docs/guides/negative-fence-classification.mdx")
    expect(fenceErrors.map((diag) => diag.kind)).toEqual([
      "unlabeled",
      "unrecognized-lang",
    ])
  }, 30_000)
})

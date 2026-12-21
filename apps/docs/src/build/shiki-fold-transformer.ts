import type { ShikiTransformer } from "shiki"

import {
  parseCodeFolds,
  type CodeFoldSummary,
  type ParsedCodeFolds,
} from "../shared/code-folds.ts"

export function transformerCodeFolds(): ShikiTransformer {
  const parsedByMeta = new WeakMap<object, ParsedCodeFolds>()

  return {
    name: "shadcn-extended:code-folds",
    preprocess(code) {
      const parsed = parseCodeFolds(code)
      if (parsed.errors.length > 0 || parsed.folds.length === 0) {
        return
      }
      parsedByMeta.set(this.meta, parsed)
      return parsed.cleanCode
    },
    code(node) {
      const parsed = parsedByMeta.get(this.meta)
      if (!parsed) {
        return
      }
      const lineElements = node.children.filter(
        (child) => child.type === "element",
      )
      for (const fold of parsed.folds) {
        for (
          let lineIdx = fold.startLine;
          lineIdx <= fold.endLine && lineIdx < lineElements.length;
          lineIdx += 1
        ) {
          const lineEl = lineElements[lineIdx]
          if (lineEl) {
            lineEl.properties["data-code-fold"] = String(fold.id)
          }
        }
      }
    },
    pre(node) {
      const parsed = parsedByMeta.get(this.meta)
      if (!parsed) {
        return
      }
      const summaries: readonly CodeFoldSummary[] = parsed.folds.map(
        ({ id, label, lineCount }) => ({ id, label, lineCount }),
      )
      node.properties["data-code-folds"] = JSON.stringify(summaries)
      node.properties["data-code-raw"] = parsed.cleanCode
    },
  }
}

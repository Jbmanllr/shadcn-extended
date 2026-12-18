import ts from "typescript"
import { assert, expect } from "vitest"

import { formatRegistryTarget } from "../../../src/lib/cli-command"
import {
  resolveStudio,
  type AdaptiveBuilderConfig,
} from "../../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { generateStudioRecipe } from "../../../src/playgrounds/adaptive-builder/codegen/recipe"

export function recipeCode(config: AdaptiveBuilderConfig): string {
  const { code } = generateStudioRecipe(
    resolveStudio(config),
    formatRegistryTarget,
  )
  const { diagnostics, outputText } = ts.transpileModule(code, {
    fileName: "AdaptiveExample.tsx",
    compilerOptions: {
      jsx: ts.JsxEmit.Preserve,
      target: ts.ScriptTarget.ESNext,
      removeComments: true,
    },
    reportDiagnostics: true,
  })
  expect(
    diagnostics?.map((error) => error.messageText),
    config.content.id,
  ).toEqual([])
  return outputText
}

// Follow the local returned by a specific hook or constructor. Its name is
// editable, while invoking the right controller is part of the copied recipe.
export function recipeBinding(code: string, factory: string): string {
  const source = ts.createSourceFile(
    "AdaptiveExample.tsx",
    code,
    ts.ScriptTarget.Latest,
  )
  function find(node: ts.Node): string | undefined {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const init = node.initializer
      if (
        init &&
        (ts.isCallExpression(init) || ts.isNewExpression(init)) &&
        init.expression.getText(source) === factory
      ) {
        return node.name.text
      }
    }
    return ts.forEachChild(node, find)
  }
  const name = find(source)
  assert.isDefined(name, `Missing result of ${factory}`)
  return name
}

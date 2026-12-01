import axe, { type ElementContext, type RunOptions } from "axe-core"

const DEFAULT_EXCLUDE: ReadonlyArray<readonly string[]> = [
  ["[data-base-ui-focus-guard]"],
]

/**
 * Shared axe-core accessibility helper for Vitest Browser Mode tests.
 * Always excludes `[data-base-ui-focus-guard]` (mui/base-ui#6340).
 */
export async function runAxe(
  target: Element | Document = document.body,
  options?: RunOptions,
) {
  const context: ElementContext =
    target instanceof Document
      ? {
          include: [target.documentElement],
          exclude: DEFAULT_EXCLUDE.map((selector) => [...selector]),
        }
      : {
          include: [target],
          exclude: DEFAULT_EXCLUDE.map((selector) => [...selector]),
        }

  return axe.run(context, options ?? {})
}

import axe, { type ElementContext, type RunOptions } from "axe-core"

const DEFAULT_EXCLUDE: ReadonlyArray<readonly string[]> = [
  ["[data-base-ui-focus-guard]"],
]

async function settleFiniteAnimations(): Promise<void> {
  if (typeof document.getAnimations !== "function") {
    return
  }
  const runningFinite = document
    .getAnimations()
    .filter(
      (animation) =>
        animation.playState === "running" &&
        animation.effect?.getTiming().iterations !== Infinity,
    )
  if (runningFinite.length > 0) {
    await Promise.allSettled(
      runningFinite.map((animation) => animation.finished),
    )
  }
}

/**
 * Shared axe-core accessibility helper for Vitest Browser Mode tests.
 * Always excludes `[data-base-ui-focus-guard]` (mui/base-ui#6340) and settles
 * running finite animations first so mid-fade-in overlays don't flake contrast.
 */
export async function runAxe(
  target: Element | Document = document.body,
  options?: RunOptions,
) {
  await settleFiniteAnimations()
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

/**
 * Runs axe-core with the `region` best-practice rule disabled for Base UI
 * portaled overlays mounted directly under `document.body` outside `<main>`.
 */
export function runPortalAxe(target: Element | Document = document.body) {
  return runAxe(target, { rules: { region: { enabled: false } } })
}

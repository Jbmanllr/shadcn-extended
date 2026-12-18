import type { ChildProcess } from "node:child_process"

export declare const GIT_REPO_ENV_VARS: readonly [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_PREFIX",
]

export declare function stripGitRepoEnv(
  env?: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv

export declare function sleepAbortable(
  ms: number,
  abortSignal?: AbortSignal,
): Promise<void>

export declare function signalProcessGroup(
  child: Pick<ChildProcess, "pid" | "kill">,
  signal: NodeJS.Signals | number,
  options?: { readonly fallbackOnMissingGroup?: boolean | undefined },
): void

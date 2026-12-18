import { debuglog } from "node:util"

const debug = debuglog("shadcn-extended")

export const GIT_REPO_ENV_VARS = Object.freeze([
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_PREFIX",
])

export function stripGitRepoEnv(env = process.env) {
  const sanitized = { ...process.env, ...env }
  for (const key of GIT_REPO_ENV_VARS) {
    delete sanitized[key]
  }
  return sanitized
}

export function sleepAbortable(ms, abortSignal) {
  if (ms <= 0 || abortSignal?.aborted) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      abortSignal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    abortSignal?.addEventListener("abort", onAbort, { once: true })
  })
}

// CLI and heavy-lock runners start a detached group on POSIX. Once that
// group disappears, cleanup is complete. The docs runner also accepts
// attached children, whose PID may never have named a process group.
export function signalProcessGroup(
  child,
  signal,
  { fallbackOnMissingGroup = false } = {},
) {
  if (process.platform !== "win32" && child.pid > 0) {
    try {
      process.kill(-child.pid, signal)
      return
    } catch (error) {
      if (error?.code === "ESRCH" && !fallbackOnMissingGroup) return
    }
  }
  try {
    child.kill(signal)
  } catch (error) {
    // Cleanup must not mask the command's original failure.
    debug("Failed to send %s to child %s: %s", signal, child.pid, error)
  }
}

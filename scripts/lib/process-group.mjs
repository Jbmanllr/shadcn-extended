import { debuglog } from "node:util"

const debug = debuglog("shadcn-extended")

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

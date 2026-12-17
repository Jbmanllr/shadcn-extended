export type HeavyLockBrowserKey = "chromium" | "webkit"

export interface HeavyLockChildHandle {
  readonly pid?: number
  kill(signal?: NodeJS.Signals | number): boolean
}

export interface HeavyLockChildInvocation {
  readonly command: string
  readonly args: readonly string[]
  readonly env: NodeJS.ProcessEnv
  readonly cwd: string
  readonly onChildSpawn: (child: HeavyLockChildHandle) => void
}

export interface HeavyLockProcessEvents {
  on(event: "SIGINT" | "SIGTERM" | "exit", listener: () => void): unknown
  off(event: "SIGINT" | "SIGTERM" | "exit", listener: () => void): unknown
}

export interface HeavyLockAdapters {
  readonly cwd?: string
  readonly env?: NodeJS.ProcessEnv
  readonly tmpDir?: string
  readonly pollIntervalMs?: number
  readonly loadavg?: () => readonly number[]
  readonly cpus?: () => readonly unknown[]
  readonly resolveBrowserExecutablePath?: (
    browserKey: HeavyLockBrowserKey,
  ) => Promise<string | undefined> | string | undefined
  readonly isProcessAlive?: (pid: number) => boolean
  readonly getProcessStartTime?: (pid: number) => string | null
  readonly writeLockFile?: (
    fd: number,
    payload: string,
    lockFile: string,
  ) => number
  readonly removeLockFile?: (lockFile: string) => void
  readonly runChild?: (
    invocation: HeavyLockChildInvocation,
  ) => Promise<number> | number
  readonly stderr?: (message: string) => void
  readonly processEvents?: HeavyLockProcessEvents
}

export function runWithHeavyLock(
  argv: readonly string[],
  adapters?: HeavyLockAdapters,
): Promise<number>

export interface ParsedHeavyLockArgs {
  readonly checkChromium: boolean
  readonly checkWebkit: boolean
  readonly command: string
  readonly args: readonly string[]
}

export function parseHeavyLockArgs(argv: readonly string[]): ParsedHeavyLockArgs

export function buildChildEnv(
  env?: NodeJS.ProcessEnv,
  cwd?: string,
): NodeJS.ProcessEnv

export function resolveLockFilePath(cwd?: string, tmpDir?: string): string

export function getProcessStartTime(pid: number): string | null

export function isLockStale(lockFile: string): boolean

export function tryReclaimStaleLock(lockFile: string): boolean

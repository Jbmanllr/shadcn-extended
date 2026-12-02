export interface ParsedHeavyLockArgs {
  readonly checkChromium: boolean
  readonly command: string
  readonly args: readonly string[]
}

export interface LockOwner {
  readonly pid: number
  readonly token: string
  readonly command: string
  readonly createdAt: string
}

export interface HeavyLockHandle {
  readonly lockFile: string
  readonly release: () => void
}

export type ChromiumCheckResult =
  | {
      readonly ok: true
      readonly executablePath: string
    }
  | {
      readonly ok: false
      readonly executablePath: string
      readonly message: string
    }

export function parseHeavyLockArgs(argv: readonly string[]): ParsedHeavyLockArgs

export function isCiEnvironment(env?: NodeJS.ProcessEnv): boolean

export function resolveRepoIdentity(cwd?: string): string

export function resolveLockFilePath(cwd?: string, tmpDir?: string): string

export function isProcessAlive(pid: number): boolean

export function acquireHeavyLock(
  lockFile: string,
  options?: {
    readonly command?: string | undefined
    readonly pollIntervalMs?: number | undefined
    readonly signal?: AbortSignal | undefined
    readonly onWait?: ((owner: LockOwner | null) => void) | undefined
  },
): Promise<HeavyLockHandle | null>

export function checkChromiumInstalled(): Promise<ChromiumCheckResult>

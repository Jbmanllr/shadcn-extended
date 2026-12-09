import type { ChildProcess } from "node:child_process"

export interface ServerE2eState {
  aborted: boolean
  abortSignal?: AbortSignal | undefined
  exited: boolean
  exitCode: number | null
  spawnError: Error | null
  stderr: string
}

export interface WaitForServerReadyOptions {
  readonly validateResponse?:
    ((response: Response) => boolean | Promise<boolean>) | undefined
}

export interface RunCommandOptions {
  readonly cwd: string
  readonly env: NodeJS.ProcessEnv
  readonly detached?: boolean | undefined
  readonly handleSignals?: boolean | undefined
  readonly onSpawn?: ((child: ChildProcess) => void) | undefined
}

export interface RunServerE2eOptions {
  readonly label: string
  readonly logPrefix: string
  readonly docsDir: string
  readonly bin: string
  readonly serverArgs: readonly string[]
  readonly baseUrl: string
  readonly env: NodeJS.ProcessEnv
  readonly defaultSpec: string
  readonly extraArgs?: readonly string[] | undefined
  readonly readyTimeoutMs?: number | undefined
  readonly validateResponse?:
    ((response: Response) => boolean | Promise<boolean>) | undefined
}

export function resolvePackageBinEntry(
  packageName: string,
  binName: string | undefined,
  fromDir: string,
): string

export function findDistinctFreePorts(
  count: number,
  host?: string,
): Promise<number[]>

export function findFreePort(host?: string): Promise<number>

export function isPortInUseError(error: unknown): boolean

export function runWithPortRetry<T>(
  runAttempt: (attempt: number) => Promise<T>,
  maxAttempts?: number,
): Promise<T>

export function buildVitestTestArgs(
  defaultSpec: string,
  extraArgs?: readonly string[],
): string[]

export function stopProcess(
  child: ChildProcess | null | undefined,
): Promise<void>

export function waitForServerReady(
  baseUrl: string,
  serverState: ServerE2eState,
  label: string,
  timeoutMs?: number,
  options?: WaitForServerReadyOptions,
): Promise<void>

export function runCommand(
  command: string,
  args: readonly string[],
  options: RunCommandOptions,
): Promise<number>

export function runServerE2e(options: RunServerE2eOptions): Promise<number>

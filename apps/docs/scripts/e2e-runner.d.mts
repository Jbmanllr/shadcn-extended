import type { ChildProcess } from "node:child_process"

export interface ServerE2eState {
  aborted: boolean
  exited: boolean
  exitCode: number | null
  spawnError: Error | null
  stderr: string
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
}

export function findFreePort(host?: string): Promise<number>

export function stopProcess(
  child: ChildProcess | null | undefined,
): Promise<void>

export function waitForServerReady(
  baseUrl: string,
  serverState: ServerE2eState,
  label: string,
  timeoutMs?: number,
): Promise<void>

export function runCommand(
  command: string,
  args: readonly string[],
  options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv },
): Promise<number>

export function runServerE2e(options: RunServerE2eOptions): Promise<number>

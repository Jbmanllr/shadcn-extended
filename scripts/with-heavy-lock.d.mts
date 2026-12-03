export interface ParsedHeavyLockArgs {
  readonly checkChromium: boolean
  readonly checkWebkit: boolean
  readonly command: string
  readonly args: readonly string[]
}

export function parseHeavyLockArgs(argv: readonly string[]): ParsedHeavyLockArgs

export function resolveLockFilePath(cwd?: string, tmpDir?: string): string

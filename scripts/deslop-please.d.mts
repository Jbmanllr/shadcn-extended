export const TIME_WORKSPACE_PACKAGE: "@shadcn-extended/time"

export function stageWorkspaceFreeRootTree(
  rootDir: string,
  stageDir: string,
): void

export interface RunDeslopPleaseOptions {
  readonly rootDir?: string | undefined
  readonly extraArgs?: readonly string[] | undefined
  readonly spawn?:
    | ((
        command: string,
        args: readonly string[],
        options: {
          readonly cwd: string
          readonly stdio: "inherit" | readonly ["inherit", "pipe", "inherit"]
          readonly encoding?: "utf8" | undefined
        },
      ) => {
        readonly status?: number | null | undefined
        readonly stdout?: string | Buffer | undefined
        readonly error?: Error | undefined
      })
    | undefined
  readonly tmpDir?: string | undefined
  readonly stagePrefix?: string | undefined
}

export function runDeslopPlease(options?: RunDeslopPleaseOptions): number

import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  GIT_REPO_ENV_VARS,
  stripGitRepoEnv,
} from "../../../../scripts/lib/process-group.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

export { GIT_REPO_ENV_VARS }

export const REPO_ROOT = ROOT_DIR
export const SCRIPT_PATH = path.join(
  REPO_ROOT,
  "scripts",
  "with-heavy-lock.mjs",
)
export const PRE_PUSH_HOOK_PATH = path.join(REPO_ROOT, ".githooks", "pre-push")

export function createCleanGitEnv(
  overrides: NodeJS.ProcessEnv = {},
): NodeJS.ProcessEnv {
  return { ...stripGitRepoEnv(), ...overrides }
}

export function runGit(args: readonly string[], cwd: string): void {
  execFileSync("git", args, {
    cwd,
    env: createCleanGitEnv(),
  })
}

export function initTempGitRepo(repoDir: string): void {
  fs.mkdirSync(repoDir, { recursive: true })
  runGit(["init", "-b", "main"], repoDir)
  runGit(
    [
      "-c",
      "user.email=test@example.com",
      "-c",
      "user.name=Test User",
      "commit",
      "--allow-empty",
      "-m",
      "init",
    ],
    repoDir,
  )
}

interface LockTestSandbox {
  readonly makeTempDir: (prefix: string) => string
}

export async function withLockTestSandbox<T>(
  run: (sandbox: LockTestSandbox) => Promise<T> | T,
): Promise<T> {
  const tempDirs: string[] = []
  try {
    return await run({
      makeTempDir(prefix) {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
        tempDirs.push(dir)
        return dir
      },
    })
  } finally {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
}

export function runHeavyLock(
  args: readonly string[],
  options: {
    readonly cwd: string
    readonly env?: NodeJS.ProcessEnv
  },
): Promise<{
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
  readonly stdout: string
  readonly stderr: string
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT_PATH, ...args], {
      cwd: options.cwd,
      env: {
        ...process.env,
        CI: "",
        ...options.env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    })

    let stdout = ""
    let stderr = ""

    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk)
    })
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk)
    })

    child.once("error", reject)
    child.once("close", (code, signal) => {
      resolve({ code, signal, stdout, stderr })
    })
  })
}

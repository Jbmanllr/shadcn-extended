import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { expect } from "vitest"
import { isMap, isSeq, parseDocument, type Document } from "yaml"

import {
  GIT_REPO_ENV_VARS,
  stripGitRepoEnv,
} from "../../../../scripts/lib/process-group.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"
import type { FixtureConfig } from "../../../../scripts/lib/verify-cli-fixtures.mjs"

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

export function makeTestComponentsJson({
  style,
  aliasMode,
}: {
  readonly style: string
  readonly aliasMode: "standard" | "tilde"
}): FixtureConfig["componentsJson"] {
  return {
    $schema: "https://ui.shadcn.com/schema.json",
    style,
    rsc: false,
    tsx: true,
    tailwind: {
      config: "",
      css: "src/index.css",
      baseColor: "neutral",
      cssVariables: true,
      prefix: "",
    },
    iconLibrary: "lucide",
    rtl: false,
    aliases:
      aliasMode === "tilde"
        ? {
            components: "~/ui-kit",
            utils: "~/shared/utils",
            ui: "~/ui-kit/primitives",
            lib: "~/shared",
            hooks: "~/composables",
          }
        : {
            components: "@/components",
            utils: "@/lib/utils",
            ui: "@/components/ui",
            lib: "@/lib",
            hooks: "@/hooks",
          },
    menuColor: "default",
    menuAccent: "subtle",
    registries: {},
  }
}

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`
}

export function commitTempFile(
  cwd: string,
  relPath: string,
  content: string,
  message: string,
): string {
  const fullPath = path.join(cwd, relPath)
  fs.mkdirSync(path.dirname(fullPath), { recursive: true })
  fs.writeFileSync(fullPath, content, "utf8")
  runGit(["add", relPath], cwd)
  runGit(
    [
      "-c",
      "user.email=test@example.com",
      "-c",
      "user.name=Test User",
      "commit",
      "-m",
      message,
    ],
    cwd,
  )
  return execFileSync("git", ["rev-parse", "HEAD"], {
    cwd,
    encoding: "utf8",
    env: createCleanGitEnv(),
  }).trim()
}

export interface LoadedCiWorkflow {
  readonly content: string
  readonly document: Document.Parsed
  readonly getStepRunScript: (job: string, id: string) => string
}

export function loadCiWorkflow(): LoadedCiWorkflow {
  const content = fs.readFileSync(
    path.join(REPO_ROOT, ".github", "workflows", "ci.yml"),
    "utf8",
  )
  const document = parseDocument(content, { stringKeys: true })
  if (document.errors.length) throw document.errors[0]

  function getStepRunScript(job: string, id: string): string {
    const steps = document.getIn(["jobs", job, "steps"])
    if (!isSeq(steps)) throw new Error(`Missing steps for ${job}`)
    const matches = steps.items.filter(
      (step) => isMap(step) && step.get("id") === id,
    )
    expect(matches, `Expected a unique step ${job}.${id}`).toHaveLength(1)
    const [step] = matches
    const run = isMap(step) && step.get("run")
    if (typeof run !== "string" || !run.trim())
      throw new Error(`Missing run script for ${job}.${id}`)
    return run
  }

  return { content, document, getStepRunScript }
}

import { execFile, execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"

const execFileAsync = promisify(execFile)

import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"
import {
  buildChildEnv,
  parseHeavyLockArgs,
  resolveLockFilePath,
} from "../../../scripts/with-heavy-lock.mjs"

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
)
const SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "with-heavy-lock.mjs")
const PRE_PUSH_HOOK_PATH = path.join(REPO_ROOT, ".githooks", "pre-push")

const GIT_REPO_ENV_VARS = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_PREFIX",
] as const

function createCleanGitEnv(
  overrides: NodeJS.ProcessEnv = {},
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of GIT_REPO_ENV_VARS) {
    delete env[key]
  }
  return { ...env, ...overrides }
}

function runGit(args: readonly string[], cwd: string): void {
  execFileSync("git", args, {
    cwd,
    env: createCleanGitEnv(),
  })
}

function initTempGitRepo(repoDir: string): void {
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
  readonly trackLockFile: (lockFile: string) => string
}

async function withLockTestSandbox<T>(
  run: (sandbox: LockTestSandbox) => Promise<T> | T,
): Promise<T> {
  const tempDirs: string[] = []
  const lockFiles: string[] = []
  try {
    return await run({
      makeTempDir(prefix) {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
        tempDirs.push(dir)
        return dir
      },
      trackLockFile(lockFile) {
        lockFiles.push(lockFile)
        return lockFile
      },
    })
  } finally {
    for (const lockFile of lockFiles) {
      fs.rmSync(lockFile, { force: true })
      fs.rmSync(`${lockFile}.reclaim`, { force: true })
    }
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
}

function runHeavyLock(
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

describe("with-heavy-lock", { timeout: 15_000 }, () => {
  it("parses flags and command arguments with or without -- separator", () => {
    expect(
      parseHeavyLockArgs([
        "--check-chromium",
        "--",
        "vitest",
        "run",
        "--project",
        "browser",
      ]),
    ).toEqual({
      checkChromium: true,
      checkWebkit: false,
      command: "vitest",
      args: ["run", "--project", "browser"],
    })

    expect(
      parseHeavyLockArgs([
        "--check-webkit",
        "--",
        "vitest",
        "run",
        "--project",
        "browser-webkit",
      ]),
    ).toEqual({
      checkChromium: false,
      checkWebkit: true,
      command: "vitest",
      args: ["run", "--project", "browser-webkit"],
    })

    expect(
      parseHeavyLockArgs([
        "node",
        "scripts/verify-cli-install.mjs",
        "--tier=1",
      ]),
    ).toEqual({
      checkChromium: false,
      checkWebkit: false,
      command: "node",
      args: ["scripts/verify-cli-install.mjs", "--tier=1"],
    })

    expect(() => parseHeavyLockArgs(["--check-chromium"])).toThrow(/command/i)
    expect(() => parseHeavyLockArgs(["--check-webkit"])).toThrow(/command/i)

    // Strips stray `--` injected by `pnpm test:browser -- <file>` before vitest filters
    expect(
      parseHeavyLockArgs([
        "--check-chromium",
        "--",
        "vitest",
        "run",
        "--project",
        "browser",
        "--",
        "tests/components/pickers/faceted-filter.test.tsx",
      ]),
    ).toEqual({
      checkChromium: true,
      checkWebkit: false,
      command: "vitest",
      args: [
        "run",
        "--project",
        "browser",
        "tests/components/pickers/faceted-filter.test.tsx",
      ],
    })

    // Preserves `--` for non-vitest commands
    expect(
      parseHeavyLockArgs(["--", "node", "script.mjs", "--", "--flag"]),
    ).toEqual({
      checkChromium: false,
      checkWebkit: false,
      command: "node",
      args: ["script.mjs", "--", "--flag"],
    })
  })

  it("prepends workspace node_modules/.bin ahead of global PATH entries in buildChildEnv", () => {
    const repoBin = path.join(REPO_ROOT, "node_modules", ".bin")
    const env = buildChildEnv(
      { PATH: `/opt/homebrew/bin${path.delimiter}${repoBin}` },
      REPO_ROOT,
    )
    const parts = (env.PATH ?? "").split(path.delimiter)
    expect(parts[0]).toBe(repoBin)
    expect(parts.indexOf(repoBin)).toBeLessThan(
      parts.indexOf("/opt/homebrew/bin"),
    )
    expect(parts.filter((entry) => entry === repoBin)).toHaveLength(1)
  })

  it("maps git worktrees sharing the same common dir to the exact same lockfile in os.tmpdir()", async () => {
    await withLockTestSandbox(({ makeTempDir }) => {
      const baseDir = makeTempDir("heavy-lock-git-")
      const mainRepo = path.join(baseDir, "main")
      const worktreeDir = path.join(baseDir, "wt")

      initTempGitRepo(mainRepo)
      runGit(
        ["worktree", "add", "-b", "feature", worktreeDir, "main"],
        mainRepo,
      )

      const mainLock = resolveLockFilePath(mainRepo)
      const worktreeLock = resolveLockFilePath(worktreeDir)

      expect(mainLock).toBe(worktreeLock)
      expect(path.dirname(mainLock)).toBe(os.tmpdir())
    })
  })

  it("ignores inherited GIT_* repository variables when resolving lockfile paths for another cwd", async () => {
    await withLockTestSandbox(({ makeTempDir }) => {
      const baseDir = makeTempDir("heavy-lock-git-env-")
      const hostRepo = path.join(baseDir, "host")
      const otherRepo = path.join(baseDir, "other")
      const otherWorktree = path.join(baseDir, "other-wt")
      const nonGitDir = path.join(baseDir, "non-git")

      initTempGitRepo(hostRepo)
      initTempGitRepo(otherRepo)
      runGit(
        ["worktree", "add", "-b", "feature", otherWorktree, "main"],
        otherRepo,
      )
      fs.mkdirSync(nonGitDir, { recursive: true })

      const hostGitDir = path.join(hostRepo, ".git")
      const previousEnv = new Map<string, string | undefined>()
      for (const key of GIT_REPO_ENV_VARS) {
        previousEnv.set(key, process.env[key])
      }

      try {
        process.env.GIT_DIR = hostGitDir
        process.env.GIT_COMMON_DIR = hostGitDir
        process.env.GIT_WORK_TREE = hostRepo
        process.env.GIT_INDEX_FILE = path.join(hostGitDir, "index")

        const hostLock = resolveLockFilePath(hostRepo)
        const otherLock = resolveLockFilePath(otherRepo)
        const otherWorktreeLock = resolveLockFilePath(otherWorktree)
        const nonGitLock = resolveLockFilePath(nonGitDir)

        expect(otherLock).toBe(otherWorktreeLock)
        expect(otherLock).not.toBe(hostLock)
        expect(nonGitLock).not.toBe(hostLock)
      } finally {
        for (const [key, value] of previousEnv) {
          if (value === undefined) {
            delete process.env[key]
          } else {
            process.env[key] = value
          }
        }
      }
    })
  })
})

describe.concurrent(
  "with-heavy-lock subprocess and CI workflow integration",
  { timeout: 15_000 },
  () => {
    const runPrePushWithStub = async (options: {
      readonly cwd: string
      readonly stdin: string
      readonly args?: readonly string[]
      readonly envOverrides?: NodeJS.ProcessEnv
      readonly makeTempDir: (prefix: string) => string
    }): Promise<
      ReadonlyArray<{
        readonly args: readonly string[]
        readonly gitEnv: Record<string, string | null>
      }>
    > => {
      const stubBinDir = options.makeTempDir("pre-push-stub-bin-")
      const stubPnpmPath = path.join(stubBinDir, "pnpm")
      const resultFile = path.join(stubBinDir, "results.jsonl")

      fs.writeFileSync(
        stubPnpmPath,
        [
          `#!${process.execPath}`,
          'const fs = require("node:fs");',
          `const keys = ${JSON.stringify(GIT_REPO_ENV_VARS)};`,
          "const gitEnv = Object.fromEntries(keys.map((key) => [key, process.env[key] ?? null]));",
          `fs.appendFileSync(${JSON.stringify(resultFile)}, JSON.stringify({ args: process.argv.slice(2), gitEnv }) + "\\n", "utf8");`,
        ].join("\n"),
        { mode: 0o755 },
      )

      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          "bash",
          [PRE_PUSH_HOOK_PATH, ...(options.args ?? [])],
          {
            cwd: options.cwd,
            env: createCleanGitEnv({
              PATH: `${stubBinDir}${path.delimiter}${process.env.PATH ?? ""}`,
              ...options.envOverrides,
            }),
            stdio: ["pipe", "ignore", "pipe"],
          },
        )
        let stderr = ""
        child.stderr?.on("data", (chunk) => {
          stderr += String(chunk)
        })
        child.once("error", reject)
        child.once("close", (code) => {
          if (code === 0) {
            resolve()
          } else {
            reject(
              new Error(`pre-push exited with code ${String(code)}: ${stderr}`),
            )
          }
        })
        child.stdin?.end(options.stdin)
      })

      if (!fs.existsSync(resultFile)) {
        return []
      }
      return fs
        .readFileSync(resultFile, "utf8")
        .split("\n")
        .filter(Boolean)
        .map(
          (line) =>
            JSON.parse(line) as {
              readonly args: readonly string[]
              readonly gitEnv: Record<string, string | null>
            },
        )
    }

    it("unsets inherited GIT_* variables and fails open to check:t1 + docs:check:t1 on unresolvable OIDs", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const calls = await runPrePushWithStub({
          cwd: REPO_ROOT,
          stdin:
            "refs/heads/test 1111111111111111111111111111111111111111 refs/heads/test 0000000000000000000000000000000000000000\n",
          envOverrides: {
            GIT_DIR: "/tmp/leaked-host/.git/worktrees/subagent",
            GIT_WORK_TREE: "/tmp/leaked-host",
            GIT_COMMON_DIR: "/tmp/leaked-host/.git",
            GIT_INDEX_FILE: "/tmp/leaked-host/.git/index",
            GIT_OBJECT_DIRECTORY: "/tmp/leaked-host/.git/objects",
            GIT_ALTERNATE_OBJECT_DIRECTORIES: "/tmp/leaked-host/.git/alt",
            GIT_PREFIX: "nested/",
          },
          makeTempDir,
        })

        const cleanGitEnv = Object.fromEntries(
          GIT_REPO_ENV_VARS.map((key) => [key, null]),
        )
        expect(calls).toEqual([
          { args: ["check:t1"], gitEnv: cleanGitEnv },
          { args: ["docs:check:t1"], gitEnv: cleanGitEnv },
        ])
      })
    })

    it("gates pnpm docs:check:t1 in .githooks/pre-push by pushed diff, main ref, deletions, tags, force-pushes, and worktrees", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const repoDir = makeTempDir("pre-push-repo-")
        initTempGitRepo(repoDir)
        const commitFile = (
          cwd: string,
          relPath: string,
          content: string,
          message: string,
        ): string => {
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

        const baseSha = commitFile(repoDir, "README.md", "# base\n", "base")
        const zeroSha = "0".repeat(40)

        // 1. Remote deletion only -> skips both gates
        expect(
          await runPrePushWithStub({
            cwd: repoDir,
            stdin: `(delete) ${zeroSha} refs/heads/old ${baseSha}\n`,
            makeTempDir,
          }),
        ).toEqual([])

        // 2. Non-docs feature branch (README.md only) -> check:t1 only
        runGit(["checkout", "-b", "feat/readme"], repoDir)
        const readmeSha = commitFile(
          repoDir,
          "README.md",
          "# updated\n",
          "readme",
        )
        const readmeOnlyCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${zeroSha}\n`,
          makeTempDir,
        })
        expect(readmeOnlyCalls.map((call) => call.args)).toEqual([["check:t1"]])

        // 3. Push to refs/heads/main (even markdown-only diff) -> both gates
        const mainPushCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/main ${readmeSha} refs/heads/main ${baseSha}\n`,
          makeTempDir,
        })
        expect(mainPushCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])

        // 4. Annotated tag pointing at main (empty diff vs main) -> check:t1 only
        runGit(
          [
            "-c",
            "user.email=test@example.com",
            "-c",
            "user.name=Test User",
            "tag",
            "-a",
            "v0.1.0",
            baseSha,
            "-m",
            "release tag",
          ],
          repoDir,
        )
        const tagOid = execFileSync("git", ["rev-parse", "v0.1.0"], {
          cwd: repoDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        }).trim()
        const tagCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/tags/v0.1.0 ${tagOid} refs/tags/v0.1.0 ${zeroSha}\n`,
          makeTempDir,
        })
        expect(tagCalls.map((call) => call.args)).toEqual([["check:t1"]])

        // 5. Docs-affecting branches (apps/docs/, docs/**/*.mdx, tsconfig.json, src/hooks/) -> both gates
        for (const [branch, relPath] of [
          ["feat/docs-app", "apps/docs/src/app.css"],
          ["feat/docs-mdx", "docs/components/dialog.mdx"],
          ["feat/tsconfig", "tsconfig.json"],
          ["feat/stock-hook", "src/hooks/use-highlighted-code.ts"],
        ] as const) {
          runGit(["checkout", "-b", branch, "main"], repoDir)
          const sha = commitFile(repoDir, relPath, "changed\n", branch)
          const calls = await runPrePushWithStub({
            cwd: repoDir,
            stdin: `refs/heads/${branch} ${sha} refs/heads/${branch} ${zeroSha}\n`,
            makeTempDir,
          })
          expect(
            calls.map((call) => call.args),
            `branch ${branch}`,
          ).toEqual([["check:t1"], ["docs:check:t1"]])
        }

        // 6. Mixed push (deletion + docs-affecting ref) -> must NOT stop at deletion or skip docs
        const docsAppSha = execFileSync(
          "git",
          ["rev-parse", "refs/heads/feat/docs-app"],
          { cwd: repoDir, encoding: "utf8", env: createCleanGitEnv() },
        ).trim()
        const mixedCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: [
            `(delete) ${zeroSha} refs/heads/stale ${baseSha}`,
            `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${zeroSha}`,
            `refs/heads/feat/docs-app ${docsAppSha} refs/heads/feat/docs-app ${zeroSha}`,
          ].join("\n"),
          makeTempDir,
        })
        expect(mixedCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])

        // 7. Force-push (non-ancestor remote OID) computes diff from merge-base with main
        const forceNonDocsCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${docsAppSha}\n`,
          makeTempDir,
        })
        expect(forceNonDocsCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
        ])
        const forceDocsCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/docs-app ${docsAppSha} refs/heads/feat/docs-app ${readmeSha}\n`,
          makeTempDir,
        })
        expect(forceDocsCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])

        // 8. Linked git worktree with leaked GIT_DIR still resolves worktree history accurately
        const wtDir = path.join(makeTempDir("pre-push-wt-"), "wt")
        runGit(
          ["worktree", "add", "-b", "feat/wt-readme", wtDir, "main"],
          repoDir,
        )
        const wtSha = commitFile(wtDir, "README.md", "# wt\n", "wt readme")
        const wtCalls = await runPrePushWithStub({
          cwd: wtDir,
          stdin: `refs/heads/feat/wt-readme ${wtSha} refs/heads/feat/wt-readme ${zeroSha}\n`,
          envOverrides: {
            GIT_DIR: "/tmp/bogus-leaked-git-dir",
            GIT_WORK_TREE: "/tmp/bogus-leaked-work-tree",
          },
          makeTempDir,
        })
        expect(wtCalls.map((call) => call.args)).toEqual([["check:t1"]])
      })
    })

    it("executes commands normally and propagates exact exit codes", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const okCwd = makeTempDir("heavy-lock-exit-ok-")
        const failCwd = makeTempDir("heavy-lock-exit-fail-")
        const okLockFile = trackLockFile(resolveLockFilePath(okCwd))
        const failLockFile = trackLockFile(resolveLockFilePath(failCwd))

        const [okResult, failResult] = await Promise.all([
          runHeavyLock(
            ["--", process.execPath, "-e", 'process.stdout.write("ok-output")'],
            { cwd: okCwd },
          ),
          runHeavyLock(["--", process.execPath, "-e", "process.exit(42)"], {
            cwd: failCwd,
          }),
        ])

        expect(okResult.code).toBe(0)
        expect(okResult.stdout).toBe("ok-output")
        expect(fs.existsSync(okLockFile)).toBe(false)

        expect(failResult.code).toBe(42)
        expect(fs.existsSync(failLockFile)).toBe(false)
      })
    })

    it("serializes two concurrent invocations without overlapping execution", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-serial-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))

        const logFile = path.join(cwd, "timeline.log")
        const workerScript = [
          'const fs = require("node:fs");',
          "const [logPath, id] = process.argv.slice(1);",
          "fs.appendFileSync(logPath, `start:${id}\\n`);",
          "setTimeout(() => { fs.appendFileSync(logPath, `end:${id}\\n`); }, 250);",
        ].join(" ")

        const [first, second] = await Promise.all([
          runHeavyLock(
            ["--", process.execPath, "-e", workerScript, logFile, "A"],
            {
              cwd,
            },
          ),
          runHeavyLock(
            ["--", process.execPath, "-e", workerScript, logFile, "B"],
            {
              cwd,
            },
          ),
        ])

        expect(first.code).toBe(0)
        expect(second.code).toBe(0)
        expect(fs.existsSync(lockFile)).toBe(false)

        const events = fs.readFileSync(logFile, "utf8").trim().split("\n")
        expect(events).toHaveLength(4)
        // Either A completed completely before B started, or B completed completely before A started.
        const firstId = events[0]?.split(":")[1]
        const secondId = firstId === "A" ? "B" : "A"
        expect(events).toEqual([
          `start:${firstId}`,
          `end:${firstId}`,
          `start:${secondId}`,
          `end:${secondId}`,
        ])
      })
    })

    it("reclaims a stale lock left behind by a dead PID", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-stale-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))

        // Spawn a short-lived process and wait for it to exit to obtain a guaranteed-dead PID.
        const deadPid = await new Promise<number>((resolve, reject) => {
          const child = spawn(process.execPath, ["-e", "process.exit(0)"], {
            stdio: "ignore",
          })
          const pid = child.pid
          child.once("error", reject)
          child.once("close", () => {
            if (typeof pid !== "number") {
              reject(new Error("Missing child PID"))
              return
            }
            resolve(pid)
          })
        })

        fs.writeFileSync(
          lockFile,
          `${JSON.stringify({
            pid: deadPid,
            token: "stale-token",
            command: "crashed-suite",
            createdAt: new Date(Date.now() - 60_000).toISOString(),
          })}\n`,
          "utf8",
        )

        const result = await runHeavyLock(
          ["--", process.execPath, "-e", 'process.stdout.write("recovered")'],
          { cwd },
        )

        expect(result.code).toBe(0)
        expect(result.stdout).toBe("recovered")
        expect(fs.existsSync(lockFile)).toBe(false)
      })
    })

    it("releases the lock cleanly when terminated by SIGTERM", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-sigterm-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))

        const readyFile = path.join(cwd, "ready")
        const child = spawn(
          process.execPath,
          [
            SCRIPT_PATH,
            "--",
            process.execPath,
            "-e",
            'require("node:fs").writeFileSync(process.argv[1], "1"); setInterval(() => {}, 1000);',
            readyFile,
          ],
          {
            cwd,
            env: { ...process.env, CI: "" },
            stdio: ["ignore", "pipe", "pipe"],
          },
        )

        // Wait until the wrapped command has started (meaning lock is held).
        const deadline = Date.now() + 5_000
        while (!fs.existsSync(readyFile)) {
          if (Date.now() > deadline) {
            child.kill("SIGKILL")
            throw new Error("Timed out waiting for child to acquire lock")
          }
          await new Promise((r) => setTimeout(r, 25))
        }

        expect(fs.existsSync(lockFile)).toBe(true)

        const exitResult = await new Promise<{
          readonly code: number | null
          readonly signal: NodeJS.Signals | null
        }>((resolve, reject) => {
          child.once("error", reject)
          child.once("close", (code, signal) => resolve({ code, signal }))
          child.kill("SIGTERM")
        })

        expect(exitResult.code).not.toBe(0)
        expect(fs.existsSync(lockFile)).toBe(false)
      })
    })

    it("checks Chromium and WebKit installations with --check-chromium and --check-webkit and fails immediately with install hints when missing", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const chromiumCwd = makeTempDir("heavy-lock-chromium-")
        const webkitCwd = makeTempDir("heavy-lock-webkit-")
        const chromiumLockFile = trackLockFile(resolveLockFilePath(chromiumCwd))
        const webkitLockFile = trackLockFile(resolveLockFilePath(webkitCwd))

        const emptyChromiumDir = makeTempDir("heavy-lock-pw-empty-")
        const emptyWebkitDir = makeTempDir("heavy-lock-pw-webkit-empty-")
        const chromiumMarker = path.join(chromiumCwd, "should-not-run")
        const webkitMarker = path.join(webkitCwd, "should-not-run-webkit")

        const [missingChromium, missingWebkit] = await Promise.all([
          runHeavyLock(
            [
              "--check-chromium",
              "--",
              process.execPath,
              "-e",
              'require("node:fs").writeFileSync(process.argv[1], "ran")',
              chromiumMarker,
            ],
            {
              cwd: chromiumCwd,
              env: { PLAYWRIGHT_BROWSERS_PATH: emptyChromiumDir },
            },
          ),
          runHeavyLock(
            [
              "--check-webkit",
              "--",
              process.execPath,
              "-e",
              'require("node:fs").writeFileSync(process.argv[1], "ran")',
              webkitMarker,
            ],
            {
              cwd: webkitCwd,
              env: { PLAYWRIGHT_BROWSERS_PATH: emptyWebkitDir },
            },
          ),
        ])

        expect(missingChromium.code).toBe(1)
        expect(missingChromium.stderr).toContain(
          "Run: pnpm exec playwright install chromium",
        )
        expect(fs.existsSync(chromiumMarker)).toBe(false)
        expect(fs.existsSync(chromiumLockFile)).toBe(false)

        expect(missingWebkit.code).toBe(1)
        expect(missingWebkit.stderr).toContain(
          "Run: pnpm exec playwright install webkit",
        )
        expect(fs.existsSync(webkitMarker)).toBe(false)
        expect(fs.existsSync(webkitLockFile)).toBe(false)

        // Extract the exact executable paths Playwright resolved from the diagnostic output
        // instead of spawning two additional cold `import("playwright")` probe processes.
        const extractExpectedPath = (stderr: string): string => {
          const match = /browser binary not found at ([^\n]+)\.\n/.exec(stderr)
          expect(
            match?.[1],
            `Missing executable path in stderr:\n${stderr}`,
          ).toBeTruthy()
          return match?.[1] ?? ""
        }

        const expectedChromiumPath = extractExpectedPath(missingChromium.stderr)
        const expectedWebkitPath = extractExpectedPath(missingWebkit.stderr)

        expect(expectedChromiumPath.startsWith(emptyChromiumDir)).toBe(true)
        expect(expectedWebkitPath.startsWith(emptyWebkitDir)).toBe(true)

        fs.mkdirSync(path.dirname(expectedChromiumPath), { recursive: true })
        fs.writeFileSync(expectedChromiumPath, "", "utf8")
        fs.mkdirSync(path.dirname(expectedWebkitPath), { recursive: true })
        fs.writeFileSync(expectedWebkitPath, "", "utf8")

        const [presentChromium, presentWebkit] = await Promise.all([
          runHeavyLock(
            [
              "--check-chromium",
              "--",
              process.execPath,
              "-e",
              'process.stdout.write("chromium-ok")',
            ],
            {
              cwd: chromiumCwd,
              env: { PLAYWRIGHT_BROWSERS_PATH: emptyChromiumDir },
            },
          ),
          runHeavyLock(
            [
              "--check-webkit",
              "--",
              process.execPath,
              "-e",
              'process.stdout.write("webkit-ok")',
            ],
            {
              cwd: webkitCwd,
              env: { PLAYWRIGHT_BROWSERS_PATH: emptyWebkitDir },
            },
          ),
        ])

        expect(presentChromium.code).toBe(0)
        expect(presentChromium.stdout).toBe("chromium-ok")
        expect(fs.existsSync(chromiumLockFile)).toBe(false)

        expect(presentWebkit.code).toBe(0)
        expect(presentWebkit.stdout).toBe("webkit-ok")
        expect(fs.existsSync(webkitLockFile)).toBe(false)
      })
    })

    it("emits a 1-line high host load advisory only locally when 1-minute load exceeds 2x cores", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const scriptUrl = pathToFileURL(SCRIPT_PATH).href
        const runWithMockedLoad = (options: {
          readonly prefix: string
          readonly loadAvg1m: number
          readonly cpuCount: number
          readonly ci: string
        }) => {
          const cwd = makeTempDir(options.prefix)
          trackLockFile(resolveLockFilePath(cwd))
          const driver = [
            'import os from "node:os";',
            `os.loadavg = () => [${String(options.loadAvg1m)}, 0, 0];`,
            `os.cpus = () => Array.from({ length: ${String(options.cpuCount)} }, () => ({}));`,
            `process.argv = [process.execPath, ${JSON.stringify(SCRIPT_PATH)}, "--", process.execPath, "-e", 'process.stdout.write("load-ok")'];`,
            `await import(${JSON.stringify(scriptUrl)});`,
          ].join(" ")
          return new Promise<{
            readonly code: number | null
            readonly stdout: string
            readonly stderr: string
          }>((resolve, reject) => {
            const child = spawn(
              process.execPath,
              ["--input-type=module", "-e", driver],
              {
                cwd,
                env: { ...process.env, CI: options.ci },
                stdio: ["ignore", "pipe", "pipe"],
              },
            )
            let stdout = ""
            let stderr = ""
            child.stdout?.on("data", (chunk) => {
              stdout += String(chunk)
            })
            child.stderr?.on("data", (chunk) => {
              stderr += String(chunk)
            })
            child.once("error", reject)
            child.once("close", (code) => resolve({ code, stdout, stderr }))
          })
        }

        const [highLocal, atThresholdLocal, highCi, zeroCoreHighLocal] =
          await Promise.all([
            runWithMockedLoad({
              prefix: "heavy-lock-load-high-",
              loadAvg1m: 16.05,
              cpuCount: 8,
              ci: "",
            }),
            runWithMockedLoad({
              prefix: "heavy-lock-load-ok-",
              loadAvg1m: 16,
              cpuCount: 8,
              ci: "",
            }),
            runWithMockedLoad({
              prefix: "heavy-lock-load-ci-",
              loadAvg1m: 99,
              cpuCount: 2,
              ci: "true",
            }),
            runWithMockedLoad({
              prefix: "heavy-lock-load-zero-cpu-",
              loadAvg1m: 3.5,
              cpuCount: 0,
              ci: "",
            }),
          ])

        expect(highLocal.code).toBe(0)
        expect(highLocal.stdout).toBe("load-ok")
        expect(highLocal.stderr).toContain(
          "[with-heavy-lock] High host load (16.05 on 8 cores); timings may be elevated.",
        )

        expect(atThresholdLocal.code).toBe(0)
        expect(atThresholdLocal.stdout).toBe("load-ok")
        expect(atThresholdLocal.stderr).not.toContain("High host load")

        expect(highCi.code).toBe(0)
        expect(highCi.stdout).toBe("load-ok")
        expect(highCi.stderr).not.toContain("High host load")

        expect(zeroCoreHighLocal.code).toBe(0)
        expect(zeroCoreHighLocal.stdout).toBe("load-ok")
        expect(zeroCoreHighLocal.stderr).toContain(
          "[with-heavy-lock] High host load (3.50 on 1 core); timings may be elevated.",
        )
      })
    })

    it("skips lock acquisition when CI=true", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-ci-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))

        // Pre-hold lock with current (live) PID.
        fs.writeFileSync(
          lockFile,
          `${JSON.stringify({
            pid: process.pid,
            token: "live-holder",
            command: "live-suite",
            createdAt: new Date().toISOString(),
          })}\n`,
          "utf8",
        )

        const result = await runHeavyLock(
          ["--", process.execPath, "-e", 'process.stdout.write("ci-bypassed")'],
          {
            cwd,
            env: { CI: "true" },
          },
        )

        expect(result.code).toBe(0)
        expect(result.stdout).toBe("ci-bypassed")
        // Live holder's lockfile must remain untouched.
        expect(fs.existsSync(lockFile)).toBe(true)
      })
    })

    it("wires conditional browser-webkit in .github/workflows/ci.yml across navigation, shared/time/datetime pickers, PickerTabs, and workflow_dispatch while excluding FacetedFilter", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const ciPath = path.join(REPO_ROOT, ".github", "workflows", "ci.yml")
        const ciContent = fs.readFileSync(ciPath, "utf8")

        expect(ciContent).toContain('NODE_VERSION: "22.22.0"')
        expect(ciContent).toContain("browser-webkit:")
        expect(ciContent).toContain(
          "pnpm exec playwright install --with-deps webkit",
        )
        expect(ciContent).toContain("pnpm test:browser:webkit")
        expect(ciContent).toContain("docs_affected")
        expect(ciContent).toContain("registry_tests_needed")
        expect(ciContent).toContain("shared_playgrounds")
        expect(ciContent).toContain("webkit_parity")
        expect(ciContent).toContain("docs-t1:")
        expect(ciContent).toContain("docs-t2:")
        expect(ciContent).toContain("deploy-docs:")
        expect(ciContent).toContain("cloudflare/wrangler-action@v4")

        const cleanupPath = path.join(
          REPO_ROOT,
          ".github",
          "workflows",
          "preview-cleanup.yml",
        )
        const cleanupContent = fs.readFileSync(cleanupPath, "utf8")
        expect(cleanupContent).toContain("cloudflare/wrangler-action@v4")
        expect(cleanupContent).toContain("preview delete")

        const classifyMatch =
          /- name: Classify changed paths[\s\S]*?run: \|\n([\s\S]*?)\n\n {2}t1:/.exec(
            ciContent,
          )
        expect(classifyMatch).not.toBeNull()
        const rawScript = (classifyMatch?.[1] ?? "")
          .split("\n")
          .map((line) =>
            line.startsWith("          ") ? line.slice(10) : line,
          )
          .join("\n")

        const stubDir = makeTempDir("ci-classify-stub-")
        const classifyScriptPath = path.join(stubDir, "classify.sh")
        const harnessScriptPath = path.join(stubDir, "run-cases.sh")
        const outFile = path.join(stubDir, ".gh-output")
        const reportFile = path.join(stubDir, ".report")
        fs.writeFileSync(classifyScriptPath, `${rawScript}\n`, "utf8")

        const registryMap = getAssembledRegistryMap()
        const collectManifestFilePaths = (itemName: string): string[] => {
          const manifest = registryMap.get(itemName) as
            | { readonly files?: ReadonlyArray<{ readonly path?: string }> }
            | undefined
          const paths = (manifest?.files ?? [])
            .map((entry) => entry.path)
            .filter((entry): entry is string => typeof entry === "string")
          expect(
            paths.length,
            `Missing manifest files for ${itemName}`,
          ).toBeGreaterThan(0)
          return paths
        }

        const webkitTriggerItems = [
          "navbar",
          "picker-shell",
          "responsive-picker-shell",
          "picker-tabs",
          "calendar-adapter",
          "picker-roving-navigation",
          "calendar-date-helpers",
          "time-picker-base",
          "time-picker",
          "responsive-time-picker",
          "time-range-picker-base",
          "time-range-picker",
          "responsive-time-range-picker",
          "date-time-picker-base",
          "date-time-picker",
          "responsive-date-time-picker",
        ] as const

        const webkitPaths = new Set([
          "registry/shadcn/examples/navigation/navbar-demo.tsx",
          "registry/shadcn/examples/pickers/time/time-picker-demo.tsx",
          "registry/shadcn/examples/pickers/datetime/date-time-picker-demo.tsx",
          "tests/components/navigation/navbar-layout-scroll.test.tsx",
          "tests/components/pickers/time/time-picker-webkit.test.tsx",
          "tests/components/pickers/time/time-picker-views.test.tsx",
          "tests/components/pickers/datetime/date-time-picker-webkit.test.tsx",
          "tests/components/pickers/datetime/responsive-date-time-picker.test.tsx",
          "registry/core/hooks/use-scroll-state.ts",
          "registry/core/hooks/use-nav-indicator.ts",
          "registry/core/hooks/use-virtual-keyboard.ts",
          "registry/shadcn/ui/foundation/selection-commit.tsx",
          "registry/core/lib/selection-commit-core.ts",
          ...webkitTriggerItems.flatMap(collectManifestFilePaths),
        ])

        const cases: ReadonlyArray<{
          readonly id: string
          readonly eventName: string
          readonly changedRelPaths: readonly string[]
        }> = [
          {
            id: "workflow_dispatch",
            eventName: "workflow_dispatch",
            changedRelPaths: ["docs/testing.md"],
          },
          {
            id: "faceted-filter-src-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "registry/shadcn/ui/pickers/facets/faceted-filter.tsx",
            ],
          },
          {
            id: "faceted-filter-test-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "tests/components/pickers/facets/faceted-filter.test.tsx",
            ],
          },
          {
            id: "docs-only-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "docs/adr/0016-static-docs-site-and-multi-style-preview.md",
            ],
          },
          {
            id: "repo-markdown-and-license-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/testing.md", "README.md", "LICENSE"],
          },
          {
            id: "site-mdx-component-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/components/responsive-dialog.mdx"],
          },
          {
            id: "site-mdx-guide-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/guides/getting-started.mdx"],
          },
          {
            id: "site-mdx-package-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/packages/time/dst.mdx"],
          },
          {
            id: "mixed-site-mdx-and-readme-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "docs/components/responsive-dialog.mdx",
              "README.md",
            ],
          },
          {
            id: "non-site-mdx-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/adr/sample.mdx"],
          },
          {
            id: "docs-app-route-pr",
            eventName: "pull_request",
            changedRelPaths: ["apps/docs/src/routes/home.tsx"],
          },
          {
            id: "shared-playground-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "apps/docs/src/playgrounds/navbar-playground.tsx",
            ],
          },
          {
            id: "stock-ui-pr",
            eventName: "pull_request",
            changedRelPaths: ["src/components/ui/dialog.tsx"],
          },
          {
            id: "stock-hook-pr",
            eventName: "pull_request",
            changedRelPaths: ["src/hooks/use-highlighted-code.ts"],
          },
          {
            id: "root-tsconfig-pr",
            eventName: "pull_request",
            changedRelPaths: ["tsconfig.json"],
          },
          {
            id: "root-prettier-pr",
            eventName: "pull_request",
            changedRelPaths: [".prettierrc"],
          },
          {
            id: "root-prettierignore-pr",
            eventName: "pull_request",
            changedRelPaths: [".prettierignore"],
          },
          {
            id: "time-package-pr",
            eventName: "pull_request",
            changedRelPaths: ["packages/time/src/grid.ts"],
          },
          ...[...webkitPaths].map((triggerPath) => ({
            id: `webkit:${triggerPath}`,
            eventName: "pull_request",
            changedRelPaths: [triggerPath],
          })),
        ]

        const shellQuote = (value: string): string =>
          `'${value.replace(/'/g, "'\\''")}'`

        // Execute every case in a single bash process using a shell-function `git` stub
        // and subshell sourcing so the verbatim CI classifier runs end-to-end without
        // spawning 60+ Node/bash subprocesses.
        const harnessLines = [
          "set -euo pipefail",
          "git() {",
          '  case "$1" in',
          "    cat-file) return 0 ;;",
          "    merge-base) printf 'base000\\n'; return 0 ;;",
          "    diff) printf '%s' \"$STUB_CHANGED_FILES\"; return 0 ;;",
          "    *) return 1 ;;",
          "  esac",
          "}",
          "run_case() {",
          '  local case_id="$1"',
          '  export EVENT_NAME="$2"',
          '  export BASE_SHA="base000"',
          '  export STUB_CHANGED_FILES="$3"',
          `  export GITHUB_OUTPUT=${shellQuote(outFile)}`,
          '  : > "$GITHUB_OUTPUT"',
          `  ( source ${shellQuote(classifyScriptPath)} ) >/dev/null`,
          `  printf '__CASE__=%s\\n' "$case_id" >> ${shellQuote(reportFile)}`,
          `  cat "$GITHUB_OUTPUT" >> ${shellQuote(reportFile)}`,
          "}",
          `: > ${shellQuote(reportFile)}`,
          ...cases.map(
            (entry) =>
              `run_case ${shellQuote(entry.id)} ${shellQuote(entry.eventName)} ${shellQuote(`${entry.changedRelPaths.join("\n")}\n`)}`,
          ),
        ]
        fs.writeFileSync(
          harnessScriptPath,
          `${harnessLines.join("\n")}\n`,
          "utf8",
        )

        await execFileAsync("bash", [harnessScriptPath], {
          cwd: stubDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        })

        const resultsByCase = new Map<string, Record<string, string>>()
        let currentCaseId: string | null = null
        for (const line of fs
          .readFileSync(reportFile, "utf8")
          .split("\n")
          .filter(Boolean)) {
          if (line.startsWith("__CASE__=")) {
            currentCaseId = line.slice("__CASE__=".length)
            resultsByCase.set(currentCaseId, {})
            continue
          }
          if (currentCaseId !== null) {
            const eq = line.indexOf("=")
            const current = resultsByCase.get(currentCaseId)
            if (eq > 0 && current) {
              current[line.slice(0, eq)] = line.slice(eq + 1)
            }
          }
        }

        // 1. workflow_dispatch always enables full pipeline outputs
        expect(resultsByCase.get("workflow_dispatch")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          shared_playgrounds: "true",
          webkit_parity: "true",
        })

        // 2. FacetedFilter source & test PRs skip webkit_parity; source triggers docs_affected + registry_tests_needed
        expect(resultsByCase.get("faceted-filter-src-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          shared_playgrounds: "false",
          webkit_parity: "false",
        })
        expect(resultsByCase.get("faceted-filter-test-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "false",
          registry_or_scripts: "false",
          registry_tests_needed: "true",
          shared_playgrounds: "false",
          webkit_parity: "false",
        })

        // 3. Repo/process markdown & LICENSE stay docs_only=true, docs_affected=false, registry_tests_needed=false
        expect(resultsByCase.get("docs-only-pr")).toMatchObject({
          docs_only: "true",
          docs_affected: "false",
          registry_or_scripts: "false",
          registry_tests_needed: "false",
          shared_playgrounds: "false",
          webkit_parity: "false",
        })
        expect(resultsByCase.get("repo-markdown-and-license-pr")).toMatchObject(
          {
            docs_only: "true",
            docs_affected: "false",
            registry_or_scripts: "false",
            registry_tests_needed: "false",
            shared_playgrounds: "false",
            webkit_parity: "false",
          },
        )

        // 4. Site MDX docs and docs app routes classify as docs_affected=true, registry_tests_needed=false
        for (const caseId of [
          "site-mdx-component-pr",
          "site-mdx-guide-pr",
          "site-mdx-package-pr",
          "mixed-site-mdx-and-readme-pr",
          "docs-app-route-pr",
        ]) {
          expect(
            resultsByCase.get(caseId),
            `Expected docs_affected=true, registry_tests_needed=false for ${caseId}`,
          ).toMatchObject({
            docs_only: "false",
            docs_affected: "true",
            registry_or_scripts: "false",
            registry_tests_needed: "false",
            shared_playgrounds: "false",
            webkit_parity: "false",
          })
        }

        // 5. Shared playgrounds trigger docs gates + Chromium/WebKit suites
        expect(resultsByCase.get("shared-playground-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "false",
          registry_tests_needed: "false",
          shared_playgrounds: "true",
          webkit_parity: "true",
        })

        // 6. Stock UI, stock hooks & @shadcn-extended/time edits trigger full registry + docs gates
        for (const caseId of ["stock-ui-pr", "stock-hook-pr"]) {
          expect(resultsByCase.get(caseId), caseId).toMatchObject({
            docs_only: "false",
            docs_affected: "true",
            registry_or_scripts: "true",
            registry_tests_needed: "true",
            webkit_parity: "false",
          })
        }
        expect(resultsByCase.get("time-package-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          webkit_parity: "true",
        })

        // Root tsconfig/prettier & non-site MDX trigger docs_affected=true and keep registry_tests_needed=true
        for (const caseId of [
          "root-tsconfig-pr",
          "root-prettier-pr",
          "root-prettierignore-pr",
          "non-site-mdx-pr",
        ]) {
          expect(resultsByCase.get(caseId), caseId).toMatchObject({
            docs_only: "false",
            docs_affected: "true",
            registry_or_scripts: "false",
            registry_tests_needed: "true",
            shared_playgrounds: "false",
            webkit_parity: "false",
          })
        }

        // 4. Every navigation, shared/time/datetime picker, picker lib, PickerTabs, and picker test path triggers webkit_parity
        for (const triggerPath of webkitPaths) {
          expect(
            resultsByCase.get(`webkit:${triggerPath}`),
            `Expected webkit_parity=true for ${triggerPath}`,
          ).toMatchObject({
            docs_only: "false",
            webkit_parity: "true",
          })
        }
      })
    })

    it("rejects GitHub Actions secrets context references in job-level and step-level if: conditions across all workflows", () => {
      const stripYamlComment = (line: string): string => {
        let inSingle = false
        let inDouble = false
        for (let i = 0; i < line.length; i += 1) {
          const ch = line[i]
          if (inSingle) {
            if (ch === "'") {
              if (line[i + 1] === "'") {
                i += 1
              } else {
                inSingle = false
              }
            }
            continue
          }
          if (inDouble) {
            if (ch === "\\") {
              i += 1
            } else if (ch === '"') {
              inDouble = false
            }
            continue
          }
          if (ch === "'") {
            inSingle = true
          } else if (ch === '"') {
            inDouble = true
          } else if (ch === "#" && (i === 0 || /\s/.test(line[i - 1] ?? ""))) {
            return line.slice(0, i)
          }
        }
        return line
      }

      const SECRETS_CONTEXT_RE = /\bsecrets(?:\.[A-Za-z_][A-Za-z0-9_]*|\s*\[)/
      const findSecretsInWorkflowIfConditions = (
        yamlContent: string,
      ): Array<{ readonly line: number; readonly expression: string }> => {
        const violations: Array<{
          readonly line: number
          readonly expression: string
        }> = []
        const lines = yamlContent.split(/\r?\n/)
        let blockMode: "none" | "skip" | "if" = "none"
        let blockParentIndent = -1
        let plainIfParentIndent: number | null = null

        for (let idx = 0; idx < lines.length; idx += 1) {
          const rawLine = lines[idx] ?? ""
          const trimmed = rawLine.trim()
          const indent = rawLine.length - rawLine.trimStart().length

          if (blockMode !== "none") {
            if (trimmed === "" || indent > blockParentIndent) {
              if (blockMode === "if" && trimmed !== "") {
                if (SECRETS_CONTEXT_RE.test(trimmed)) {
                  violations.push({ line: idx + 1, expression: trimmed })
                }
              }
              continue
            }
            blockMode = "none"
            blockParentIndent = -1
          }

          if (plainIfParentIndent !== null) {
            if (trimmed === "") {
              continue
            }
            if (indent > plainIfParentIndent) {
              const code = stripYamlComment(rawLine).trim()
              if (SECRETS_CONTEXT_RE.test(code)) {
                violations.push({ line: idx + 1, expression: code })
              }
              continue
            }
            plainIfParentIndent = null
          }

          if (trimmed === "" || trimmed.startsWith("#")) {
            continue
          }

          const ifMatch = /^(\s*)(?:-\s+)?if\s*:\s*(.*)$/.exec(rawLine)
          if (ifMatch) {
            const keyIndent = (ifMatch[1] ?? "").length
            const rest = stripYamlComment(ifMatch[2] ?? "").trim()
            if (/^[|>][+-]?\d*$/.test(rest)) {
              blockMode = "if"
              blockParentIndent = keyIndent
            } else {
              if (SECRETS_CONTEXT_RE.test(rest)) {
                violations.push({ line: idx + 1, expression: rest })
              }
              plainIfParentIndent = keyIndent
            }
            continue
          }

          const otherBlockMatch =
            /^(\s*)(?:-\s+)?[^:#\s][^:]*:\s*([|>][+-]?\d*)\s*(?:#.*)?$/.exec(
              rawLine,
            )
          if (otherBlockMatch) {
            blockMode = "skip"
            blockParentIndent = (otherBlockMatch[1] ?? "").length
          }
        }
        return violations
      }

      // Synthetic negatives: job-level single-line, job-level multiline block, step-level, bracket access
      expect(
        findSecretsInWorkflowIfConditions(
          [
            "jobs:",
            "  deploy:",
            "    if: secrets.CLOUDFLARE_API_TOKEN != ''",
            "    steps:",
            "      - name: Step",
            "        if: secrets['DEPLOY_KEY'] != ''",
          ].join("\n"),
        ),
      ).toHaveLength(2)

      expect(
        findSecretsInWorkflowIfConditions(
          [
            "jobs:",
            "  deploy:",
            "    if: >-",
            "      github.event_name == 'push' &&",
            "      secrets.CLOUDFLARE_API_TOKEN != ''",
            "    steps:",
            "      - if: |",
            "          secrets.FOO != ''",
          ].join("\n"),
        ),
      ).toHaveLength(2)

      // Synthetic positives: env/with secrets, comments, and shell scripts inside run: |
      expect(
        findSecretsInWorkflowIfConditions(
          [
            "jobs:",
            "  deploy:",
            "    # if: secrets.COMMENTED_OUT != ''",
            "    if: github.event_name == 'push' # secrets.TRAILING != ''",
            "    env:",
            "      TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}",
            "    steps:",
            "      - name: Run shell",
            "        run: |",
            "          if: secrets.NOT_A_YAML_IF",
            '          echo "secrets.CLOUDFLARE_API_TOKEN"',
          ].join("\n"),
        ),
      ).toEqual([])

      // Live scan across every workflow file in .github/workflows/
      const workflowsDir = path.join(REPO_ROOT, ".github", "workflows")
      const workflowFiles = fs
        .readdirSync(workflowsDir)
        .filter((name) => /\.(?:yml|yaml)$/i.test(name))
        .sort()
      expect(workflowFiles.length).toBeGreaterThan(0)

      for (const file of workflowFiles) {
        const content = fs.readFileSync(path.join(workflowsDir, file), "utf8")
        expect(
          findSecretsInWorkflowIfConditions(content),
          `Workflow ${file} must not reference secrets.* inside job/step if: conditions`,
        ).toEqual([])
      }
    })
  },
)

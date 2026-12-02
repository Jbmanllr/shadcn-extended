import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import {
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

const createdTempDirs: string[] = []
const createdLockFiles: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  createdTempDirs.push(dir)
  return dir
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

afterEach(() => {
  for (const lockFile of createdLockFiles.splice(0)) {
    fs.rmSync(lockFile, { force: true })
    fs.rmSync(`${lockFile}.reclaim`, { force: true })
  }
  for (const dir of createdTempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe("with-heavy-lock", () => {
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
      command: "vitest",
      args: ["run", "--project", "browser"],
    })

    expect(
      parseHeavyLockArgs([
        "node",
        "scripts/verify-cli-install.mjs",
        "--tier=1",
      ]),
    ).toEqual({
      checkChromium: false,
      command: "node",
      args: ["scripts/verify-cli-install.mjs", "--tier=1"],
    })

    expect(() => parseHeavyLockArgs(["--check-chromium"])).toThrow(/command/i)
  })

  it("maps git worktrees sharing the same common dir to the exact same lockfile in os.tmpdir()", () => {
    const baseDir = makeTempDir("heavy-lock-git-")
    const mainRepo = path.join(baseDir, "main")
    const worktreeDir = path.join(baseDir, "wt")
    fs.mkdirSync(mainRepo)

    execFileSync("git", ["init", "-b", "main"], { cwd: mainRepo })
    execFileSync("git", ["config", "user.email", "test@example.com"], {
      cwd: mainRepo,
    })
    execFileSync("git", ["config", "user.name", "Test User"], {
      cwd: mainRepo,
    })
    fs.writeFileSync(path.join(mainRepo, "README.md"), "hello\n", "utf8")
    execFileSync("git", ["add", "README.md"], { cwd: mainRepo })
    execFileSync("git", ["commit", "-m", "init"], { cwd: mainRepo })
    execFileSync(
      "git",
      ["worktree", "add", "-b", "feature", worktreeDir, "main"],
      { cwd: mainRepo },
    )

    const mainLock = resolveLockFilePath(mainRepo)
    const worktreeLock = resolveLockFilePath(worktreeDir)

    expect(mainLock).toBe(worktreeLock)
    expect(path.dirname(mainLock)).toBe(os.tmpdir())
  })

  it("executes commands normally and propagates exact exit codes", async () => {
    const cwd = makeTempDir("heavy-lock-exit-")
    const lockFile = resolveLockFilePath(cwd)
    createdLockFiles.push(lockFile)

    const okResult = await runHeavyLock(
      ["--", process.execPath, "-e", 'process.stdout.write("ok-output")'],
      { cwd },
    )
    expect(okResult.code).toBe(0)
    expect(okResult.stdout).toBe("ok-output")
    expect(fs.existsSync(lockFile)).toBe(false)

    const failResult = await runHeavyLock(
      ["--", process.execPath, "-e", "process.exit(42)"],
      { cwd },
    )
    expect(failResult.code).toBe(42)
    expect(fs.existsSync(lockFile)).toBe(false)
  })

  it("serializes two concurrent invocations without overlapping execution", async () => {
    const cwd = makeTempDir("heavy-lock-serial-")
    const lockFile = resolveLockFilePath(cwd)
    createdLockFiles.push(lockFile)

    const logFile = path.join(cwd, "timeline.log")
    const workerScript = [
      'const fs = require("node:fs");',
      "const [logPath, id] = process.argv.slice(1);",
      "fs.appendFileSync(logPath, `start:${id}\\n`);",
      "setTimeout(() => { fs.appendFileSync(logPath, `end:${id}\\n`); }, 250);",
    ].join(" ")

    const [first, second] = await Promise.all([
      runHeavyLock(["--", process.execPath, "-e", workerScript, logFile, "A"], {
        cwd,
      }),
      runHeavyLock(["--", process.execPath, "-e", workerScript, logFile, "B"], {
        cwd,
      }),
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

  it("reclaims a stale lock left behind by a dead PID", async () => {
    const cwd = makeTempDir("heavy-lock-stale-")
    const lockFile = resolveLockFilePath(cwd)
    createdLockFiles.push(lockFile)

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

  it("releases the lock cleanly when terminated by SIGTERM", async () => {
    const cwd = makeTempDir("heavy-lock-sigterm-")
    const lockFile = resolveLockFilePath(cwd)
    createdLockFiles.push(lockFile)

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

  it("checks Chromium installation with --check-chromium and fails immediately with install hint when missing", async () => {
    const cwd = makeTempDir("heavy-lock-chromium-")
    const lockFile = resolveLockFilePath(cwd)
    createdLockFiles.push(lockFile)
    const emptyBrowsersDir = makeTempDir("heavy-lock-pw-empty-")

    const markerFile = path.join(cwd, "should-not-run")
    const missingResult = await runHeavyLock(
      [
        "--check-chromium",
        "--",
        process.execPath,
        "-e",
        'require("node:fs").writeFileSync(process.argv[1], "ran")',
        markerFile,
      ],
      {
        cwd,
        env: { PLAYWRIGHT_BROWSERS_PATH: emptyBrowsersDir },
      },
    )

    expect(missingResult.code).toBe(1)
    expect(missingResult.stderr).toContain(
      "Run: pnpm exec playwright install chromium",
    )
    expect(fs.existsSync(markerFile)).toBe(false)
    expect(fs.existsSync(lockFile)).toBe(false)

    // Probe the exact Chromium path Playwright expects under emptyBrowsersDir in a fresh process
    // (Playwright caches PLAYWRIGHT_BROWSERS_PATH at module load time).
    const expectedExecutablePath = execFileSync(
      process.execPath,
      [
        "-e",
        'import("playwright").then(({ chromium }) => process.stdout.write(chromium.executablePath()))',
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
        env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: emptyBrowsersDir },
      },
    ).trim()

    expect(expectedExecutablePath.startsWith(emptyBrowsersDir)).toBe(true)
    fs.mkdirSync(path.dirname(expectedExecutablePath), { recursive: true })
    fs.writeFileSync(expectedExecutablePath, "", "utf8")

    const presentResult = await runHeavyLock(
      [
        "--check-chromium",
        "--",
        process.execPath,
        "-e",
        'process.stdout.write("chromium-ok")',
      ],
      {
        cwd,
        env: { PLAYWRIGHT_BROWSERS_PATH: emptyBrowsersDir },
      },
    )

    expect(presentResult.code).toBe(0)
    expect(presentResult.stdout).toBe("chromium-ok")
  })

  it("skips lock acquisition when CI=true", async () => {
    const cwd = makeTempDir("heavy-lock-ci-")
    const lockFile = resolveLockFilePath(cwd)
    createdLockFiles.push(lockFile)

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

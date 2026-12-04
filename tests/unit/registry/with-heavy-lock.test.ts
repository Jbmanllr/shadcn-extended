import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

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

const createdTempDirs: string[] = []
const createdLockFiles: string[] = []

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
  runGit(["config", "user.email", "test@example.com"], repoDir)
  runGit(["config", "user.name", "Test User"], repoDir)
  fs.writeFileSync(path.join(repoDir, "README.md"), "hello\n", "utf8")
  runGit(["add", "README.md"], repoDir)
  runGit(["commit", "-m", "init"], repoDir)
}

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

  it("maps git worktrees sharing the same common dir to the exact same lockfile in os.tmpdir()", () => {
    const baseDir = makeTempDir("heavy-lock-git-")
    const mainRepo = path.join(baseDir, "main")
    const worktreeDir = path.join(baseDir, "wt")

    initTempGitRepo(mainRepo)
    runGit(["worktree", "add", "-b", "feature", worktreeDir, "main"], mainRepo)

    const mainLock = resolveLockFilePath(mainRepo)
    const worktreeLock = resolveLockFilePath(worktreeDir)

    expect(mainLock).toBe(worktreeLock)
    expect(path.dirname(mainLock)).toBe(os.tmpdir())
  })

  it("ignores inherited GIT_* repository variables when resolving lockfile paths for another cwd", () => {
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

  it("unsets inherited GIT_* repository variables in .githooks/pre-push before running pnpm check:t1", () => {
    const stubBinDir = makeTempDir("pre-push-stub-bin-")
    const stubPnpmPath = path.join(stubBinDir, "pnpm")
    const resultFile = path.join(stubBinDir, "result.json")

    fs.writeFileSync(
      stubPnpmPath,
      [
        `#!${process.execPath}`,
        'const fs = require("node:fs");',
        `const keys = ${JSON.stringify(GIT_REPO_ENV_VARS)};`,
        "const gitEnv = Object.fromEntries(keys.map((key) => [key, process.env[key] ?? null]));",
        `fs.writeFileSync(${JSON.stringify(resultFile)}, JSON.stringify({ args: process.argv.slice(2), gitEnv }), "utf8");`,
      ].join("\n"),
      { mode: 0o755 },
    )

    execFileSync("bash", [PRE_PUSH_HOOK_PATH], {
      cwd: REPO_ROOT,
      input:
        "refs/heads/test 1111111111111111111111111111111111111111 refs/heads/test 0000000000000000000000000000000000000000\n",
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${stubBinDir}${path.delimiter}${process.env.PATH ?? ""}`,
        GIT_DIR: "/tmp/leaked-host/.git/worktrees/subagent",
        GIT_WORK_TREE: "/tmp/leaked-host",
        GIT_COMMON_DIR: "/tmp/leaked-host/.git",
        GIT_INDEX_FILE: "/tmp/leaked-host/.git/index",
        GIT_OBJECT_DIRECTORY: "/tmp/leaked-host/.git/objects",
        GIT_ALTERNATE_OBJECT_DIRECTORIES: "/tmp/leaked-host/.git/alt",
        GIT_PREFIX: "nested/",
      },
    })

    const captured: unknown = JSON.parse(fs.readFileSync(resultFile, "utf8"))

    expect(captured).toEqual({
      args: ["check:t1"],
      gitEnv: Object.fromEntries(GIT_REPO_ENV_VARS.map((key) => [key, null])),
    })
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

  it("checks WebKit installation with --check-webkit and fails immediately with install hint when missing", async () => {
    const cwd = makeTempDir("heavy-lock-webkit-")
    const lockFile = resolveLockFilePath(cwd)
    createdLockFiles.push(lockFile)
    const emptyBrowsersDir = makeTempDir("heavy-lock-pw-webkit-empty-")

    const markerFile = path.join(cwd, "should-not-run-webkit")
    const missingResult = await runHeavyLock(
      [
        "--check-webkit",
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
      "Run: pnpm exec playwright install webkit",
    )
    expect(fs.existsSync(markerFile)).toBe(false)
    expect(fs.existsSync(lockFile)).toBe(false)

    const expectedExecutablePath = execFileSync(
      process.execPath,
      [
        "-e",
        'import("playwright").then(({ webkit }) => process.stdout.write(webkit.executablePath()))',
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
        "--check-webkit",
        "--",
        process.execPath,
        "-e",
        'process.stdout.write("webkit-ok")',
      ],
      {
        cwd,
        env: { PLAYWRIGHT_BROWSERS_PATH: emptyBrowsersDir },
      },
    )

    expect(presentResult.code).toBe(0)
    expect(presentResult.stdout).toBe("webkit-ok")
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

  it("wires conditional browser-webkit in .github/workflows/ci.yml across nested navigation modules, flat navigation hooks, and workflow_dispatch", () => {
    const ciPath = path.join(REPO_ROOT, ".github", "workflows", "ci.yml")
    const ciContent = fs.readFileSync(ciPath, "utf8")

    expect(ciContent).toContain("browser-webkit:")
    expect(ciContent).toContain(
      "pnpm exec playwright install --with-deps webkit",
    )
    expect(ciContent).toContain("pnpm test:browser:webkit")
    expect(ciContent).toContain("navigation_webkit")

    const classifyMatch =
      /- name: Classify changed paths[\s\S]*?run: \|\n([\s\S]*?)\n\n {2}t1:/.exec(
        ciContent,
      )
    expect(classifyMatch).not.toBeNull()
    const rawScript = (classifyMatch?.[1] ?? "")
      .split("\n")
      .map((line) => (line.startsWith("          ") ? line.slice(10) : line))
      .join("\n")

    const stubDir = makeTempDir("ci-classify-stub-")
    const stubGitPath = path.join(stubDir, "git")
    fs.writeFileSync(
      stubGitPath,
      [
        `#!${process.execPath}`,
        "const args = process.argv.slice(2);",
        'if (args[0] === "cat-file") process.exit(0);',
        'if (args[0] === "merge-base") { process.stdout.write("base000\\n"); process.exit(0); }',
        'if (args[0] === "diff") { process.stdout.write(process.env.STUB_CHANGED_FILES ?? ""); process.exit(0); }',
        "process.exit(1);",
      ].join("\n"),
      { mode: 0o755 },
    )

    const outFile = path.join(stubDir, ".gh-output")
    const runClassify = (
      eventName: string,
      changedRelPaths: readonly string[],
    ): Record<string, string> => {
      fs.writeFileSync(outFile, "", "utf8")
      execFileSync("bash", ["-c", rawScript], {
        cwd: stubDir,
        encoding: "utf8",
        env: createCleanGitEnv({
          PATH: `${stubDir}${path.delimiter}${process.env.PATH ?? ""}`,
          EVENT_NAME: eventName,
          BASE_SHA: "base000",
          GITHUB_OUTPUT: outFile,
          STUB_CHANGED_FILES: `${changedRelPaths.join("\n")}\n`,
        }),
      })
      const entries = fs
        .readFileSync(outFile, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const eq = line.indexOf("=")
          return [line.slice(0, eq), line.slice(eq + 1)] as const
        })
      return Object.fromEntries(entries)
    }

    // 1. workflow_dispatch always enables navigation_webkit
    expect(runClassify("workflow_dispatch", ["docs/testing.md"])).toMatchObject(
      {
        docs_only: "false",
        registry_or_scripts: "true",
        navigation_webkit: "true",
      },
    )

    // 2. Unrelated picker PR skips navigation_webkit while enabling registry_or_scripts
    expect(
      runClassify("pull_request", [
        "registry/base/ui/pickers/faceted-filter.tsx",
      ]),
    ).toMatchObject({
      docs_only: "false",
      registry_or_scripts: "true",
      navigation_webkit: "false",
    })

    // 3. Docs-only PR skips T2, T3, and navigation_webkit
    expect(
      runClassify("pull_request", ["docs/components/navbar.md"]),
    ).toMatchObject({
      docs_only: "true",
      registry_or_scripts: "false",
      navigation_webkit: "false",
    })

    // 4. Nested navigation modules, shared nav hooks, and EVERY file in navbar.manifest.json trigger navigation_webkit
    const navbarManifest = getAssembledRegistryMap().get("navbar") as
      { readonly files?: ReadonlyArray<{ readonly path?: string }> } | undefined
    const navbarManifestPaths = (navbarManifest?.files ?? [])
      .map((entry) => entry.path)
      .filter((entry): entry is string => typeof entry === "string")
    expect(navbarManifestPaths.length).toBeGreaterThan(0)

    const navPaths = new Set([
      "registry/base/examples/navigation/navbar-demo.tsx",
      "tests/components/navigation/navbar-layout-scroll.test.tsx",
      "registry/base/hooks/use-scroll-state.ts",
      "registry/base/hooks/use-nav-indicator.ts",
      "registry/base/hooks/use-virtual-keyboard.ts",
      ...navbarManifestPaths,
    ])

    for (const navPath of navPaths) {
      expect(
        runClassify("pull_request", [navPath]),
        `Expected navigation_webkit=true for ${navPath}`,
      ).toMatchObject({
        docs_only: "false",
        navigation_webkit: "true",
      })
    }
  })
})

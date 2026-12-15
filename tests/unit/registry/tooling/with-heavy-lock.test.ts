import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"

import {
  buildChildEnv,
  getProcessStartTime,
  isLockStale,
  parseHeavyLockArgs,
  resolveLockFilePath,
  tryReclaimStaleLock,
} from "../../../../scripts/with-heavy-lock.mjs"
import {
  GIT_REPO_ENV_VARS,
  initTempGitRepo,
  REPO_ROOT,
  runGit,
  runHeavyLock,
  SCRIPT_PATH,
  withLockTestSandbox,
} from "./tooling-test-helpers"

async function writeStaleLock(lockFile: string) {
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
}

function runWithLockWriteFailure(cwd: string, failCleanup = false) {
  const preload = path.join(cwd, "fail-write.mjs")
  fs.writeFileSync(
    preload,
    `
      import fs from "node:fs"
      const write = fs.writeSync
      fs.writeSync = (fd, ...args) => {
        if (fd <= 2) return write(fd, ...args)
        fs.writeSync = write
        write(fd, "{")
        throw new Error("lock write failed")
      }
      if (${failCleanup}) {
        const remove = fs.rmSync
        fs.rmSync = (file, options) => {
          if (file.endsWith(".reclaim")) {
            fs.rmSync = remove
            throw new Error("reclaim cleanup failed")
          }
          return remove(file, options)
        }
      }
    `,
  )
  return runHeavyLock(
    ["--", process.execPath, "-e", 'process.stdout.write("started")'],
    {
      cwd,
      env: { NODE_OPTIONS: `--import=${pathToFileURL(preload).href}` },
    },
  )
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
  "with-heavy-lock subprocess integration",
  { timeout: 15_000 },
  () => {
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

    it("removes a partially written lock and reports the write failure without starting the command", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-write-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))
        const result = await runWithLockWriteFailure(cwd)
        expect(result.code).toBe(1)
        expect(result.stderr).toContain("lock write failed")
        expect(result.stdout).toBe("")
        expect(fs.existsSync(lockFile)).toBe(false)
      })
    })

    it.each([false, true])(
      "reports a failed reclaim write without starting the command (cleanup failure %s)",
      async (failCleanup) => {
        await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
          const cwd = makeTempDir("heavy-lock-reclaim-write-")
          const lockFile = trackLockFile(resolveLockFilePath(cwd))
          await writeStaleLock(lockFile)
          const result = await runWithLockWriteFailure(cwd, failCleanup)
          expect(result.code).toBe(1)
          expect(result.stderr).toContain("lock write failed")
          if (failCleanup)
            expect(result.stderr).toContain("reclaim cleanup failed")
          expect(result.stdout).toBe("")
          expect(fs.existsSync(lockFile)).toBe(true)
          expect(fs.existsSync(`${lockFile}.reclaim`)).toBe(failCleanup)
        })
      },
    )

    it("reclaims a stale lock left behind by a dead PID", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-stale-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))

        await writeStaleLock(lockFile)

        const result = await runHeavyLock(
          ["--", process.execPath, "-e", 'process.stdout.write("recovered")'],
          { cwd },
        )

        expect(result.code).toBe(0)
        expect(result.stdout).toBe("recovered")
        expect(fs.existsSync(lockFile)).toBe(false)
      })
    })

    it("releases the lock cleanly and terminates descendant subprocesses when terminated by SIGTERM", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-sigterm-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))

        const readyFile = path.join(cwd, "ready")
        const grandPidFile = path.join(cwd, "grandchild.pid")
        const childScript = [
          'const fs = require("node:fs");',
          'const { spawn } = require("node:child_process");',
          "const [readyPath, grandPath] = process.argv.slice(1);",
          "const grand = spawn(process.execPath, ['-e', 'setTimeout(() => process.exit(0), 30000);'], { stdio: 'ignore' });",
          "fs.writeFileSync(grandPath, String(grand.pid));",
          'fs.writeFileSync(readyPath, "1");',
          "setTimeout(() => process.exit(0), 30000);",
        ].join(" ")

        const child = spawn(
          process.execPath,
          [
            SCRIPT_PATH,
            "--",
            process.execPath,
            "-e",
            childScript,
            readyFile,
            grandPidFile,
          ],
          {
            cwd,
            env: { ...process.env, CI: "" },
            stdio: ["ignore", "pipe", "pipe"],
            detached: process.platform !== "win32",
          },
        )

        const exitPromise = new Promise<{
          readonly code: number | null
          readonly signal: NodeJS.Signals | null
        }>((resolve, reject) => {
          child.once("error", reject)
          child.once("close", (code, signal) => resolve({ code, signal }))
        })

        let grandPid: number | null = null
        try {
          // Wait until the wrapped command has started (meaning lock is held).
          const deadline = Date.now() + 5_000
          while (!fs.existsSync(readyFile)) {
            if (Date.now() > deadline) {
              throw new Error("Timed out waiting for child to acquire lock")
            }
            await new Promise((r) => setTimeout(r, 25))
          }

          grandPid = Number.parseInt(
            fs.readFileSync(grandPidFile, "utf8").trim(),
            10,
          )
          expect(Number.isInteger(grandPid) && grandPid > 0).toBe(true)
          expect(fs.existsSync(lockFile)).toBe(true)

          child.kill("SIGTERM")
          const exitResult = await exitPromise

          expect(exitResult.code).not.toBe(0)
          expect(fs.existsSync(lockFile)).toBe(false)

          // Verify grandchild subprocess was also terminated before lock release
          let grandAlive = true
          for (let i = 0; i < 20; i += 1) {
            try {
              process.kill(grandPid, 0)
              await new Promise((r) => setTimeout(r, 25))
            } catch {
              grandAlive = false
              break
            }
          }
          expect(grandAlive).toBe(false)
        } finally {
          if (
            typeof child.pid === "number" &&
            child.exitCode === null &&
            child.signalCode === null
          ) {
            try {
              if (process.platform !== "win32") {
                process.kill(-child.pid, "SIGKILL")
              } else {
                child.kill("SIGKILL")
              }
            } catch {
              // Process group already exited.
            }
            await exitPromise.catch(() => {})
          }
          if (grandPid !== null && grandPid > 0) {
            try {
              process.kill(grandPid, "SIGKILL")
            } catch {
              // Grandchild already terminated.
            }
          }
        }
      })
    })

    it("reclaims a lock whose PID is live but has a mismatched startTime (PID reuse) and preserves live reclaim sidecars", async () => {
      await withLockTestSandbox(async ({ makeTempDir, trackLockFile }) => {
        const cwd = makeTempDir("heavy-lock-pid-reuse-")
        const lockFile = trackLockFile(resolveLockFilePath(cwd))

        const currentStartTime = getProcessStartTime(process.pid)
        expect(
          typeof currentStartTime === "string" && currentStartTime.length > 0,
        ).toBe(true)

        // 1. Recycled PID (alive process.pid with an old startTime) is detected as stale and reclaimed
        fs.writeFileSync(
          lockFile,
          `${JSON.stringify({
            pid: process.pid,
            startTime: "Mon Jan  1 00:00:00 1990",
            token: "recycled-pid-token",
            command: "old-crashed-suite",
            createdAt: new Date(Date.now() - 60_000).toISOString(),
          })}\n`,
          "utf8",
        )
        expect(isLockStale(lockFile)).toBe(true)

        const result = await runHeavyLock(
          [
            "--",
            process.execPath,
            "-e",
            'process.stdout.write("reclaimed-recycled")',
          ],
          { cwd },
        )
        expect(result.code).toBe(0)
        expect(result.stdout).toBe("reclaimed-recycled")
        expect(fs.existsSync(lockFile)).toBe(false)

        // 2. Live owner with matching startTime is NOT stale
        const liveContent = `${JSON.stringify({
          pid: process.pid,
          startTime: currentStartTime,
          token: "live-owner-token",
          command: "active-suite",
          createdAt: new Date().toISOString(),
        })}\n`
        fs.writeFileSync(lockFile, liveContent, "utf8")
        expect(isLockStale(lockFile)).toBe(false)
        expect(tryReclaimStaleLock(lockFile)).toBe(false)
        expect(fs.readFileSync(lockFile, "utf8")).toBe(liveContent)

        // 3. Live reclaim sidecar (even with old mtime > 2s) is NOT expired or deleted by a competing reclaimer
        const reclaimFile = `${lockFile}.reclaim`
        const liveSidecarContent = `${JSON.stringify({
          pid: process.pid,
          startTime: currentStartTime,
          token: "active-reclaimer-token",
          createdAt: new Date(Date.now() - 10_000).toISOString(),
        })}\n`
        fs.writeFileSync(reclaimFile, liveSidecarContent, "utf8")
        const oldDate = new Date(Date.now() - 10_000)
        fs.utimesSync(reclaimFile, oldDate, oldDate)

        expect(tryReclaimStaleLock(lockFile)).toBe(false)
        expect(fs.readFileSync(reclaimFile, "utf8")).toBe(liveSidecarContent)
        expect(fs.readFileSync(lockFile, "utf8")).toBe(liveContent)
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
  },
)

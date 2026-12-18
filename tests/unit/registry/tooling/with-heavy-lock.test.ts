import { spawn } from "node:child_process"
import { EventEmitter } from "node:events"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  runWithHeavyLock,
  type HeavyLockAdapters,
  type HeavyLockBrowserKey,
  type HeavyLockChildInvocation,
} from "../../../../scripts/with-heavy-lock.mjs"
import {
  initTempGitRepo,
  REPO_ROOT,
  runGit,
  runHeavyLock,
  SCRIPT_PATH,
  withLockTestSandbox,
} from "./tooling-test-helpers"

const TEST_LIVE_START_TIME = "Tue Jan  2 00:00:00 2026"
const TEST_STALE_START_TIME = "Mon Jan  1 00:00:00 1990"
const TEST_DEAD_PID = 999_999
const TEST_OTHER_LIVE_PID = 424_242

function listLockEntries(lockDir: string): string[] {
  return fs
    .readdirSync(lockDir)
    .filter((name) => name.startsWith("shadcn-extended-heavy-"))
    .sort()
}

function listLockFiles(lockDir: string): string[] {
  return listLockEntries(lockDir).filter((name) => name.endsWith(".lock"))
}

function createTmpEnv(lockDir: string): NodeJS.ProcessEnv {
  return {
    TMPDIR: lockDir,
    TEMP: lockDir,
    TMP: lockDir,
  }
}

function tryKillProcess(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(pid, signal)
    return true
  } catch {
    return false
  }
}

type FastHeavyLockAdapters = Omit<HeavyLockAdapters, "processEvents"> & {
  readonly processEvents?: EventEmitter
}

function createFastAdapters(overrides: FastHeavyLockAdapters = {}): Omit<
  HeavyLockAdapters,
  "processEvents"
> & {
  readonly stderrLines: string[]
  readonly processEvents: EventEmitter
} {
  const stderrLines: string[] = []
  const processEvents = overrides.processEvents ?? new EventEmitter()
  return {
    env: { CI: "" },
    pollIntervalMs: 5,
    loadavg: () => [0, 0, 0],
    cpus: () => [{}],
    isProcessAlive: (pid) => pid === process.pid,
    getProcessStartTime: (pid) =>
      pid === process.pid ? TEST_LIVE_START_TIME : null,
    stderr: (message) => {
      stderrLines.push(message)
    },
    ...overrides,
    processEvents,
    stderrLines,
  }
}

async function discoverLockFile(
  cwd: string,
  tmpDir: string,
  env: NodeJS.ProcessEnv = { CI: "" },
): Promise<string> {
  let observedLockFile: string | undefined
  const adapters = createFastAdapters({
    cwd,
    tmpDir,
    env,
    runChild: () => {
      const files = listLockFiles(tmpDir)
      expect(files).toHaveLength(1)
      observedLockFile = path.join(tmpDir, files[0])
      return 0
    },
  })
  const code = await runWithHeavyLock(["--", "noop"], adapters)
  expect(code).toBe(0)
  expect(listLockEntries(tmpDir)).toEqual([])
  if (!observedLockFile) {
    throw new Error("Expected lockfile to exist while child ran")
  }
  return observedLockFile
}

function writeLockRecord(
  filePath: string,
  record: {
    readonly pid: number
    readonly startTime?: string
    readonly token: string
    readonly command?: string
    readonly createdAt?: string
  },
): string {
  const { pid, startTime, token, command, createdAt } = record
  const content = `${JSON.stringify({
    pid,
    ...(startTime !== undefined ? { startTime } : {}),
    token,
    ...(command !== undefined ? { command } : {}),
    createdAt: createdAt ?? new Date().toISOString(),
  })}\n`
  fs.writeFileSync(filePath, content, "utf8")
  return content
}

describe("with-heavy-lock", { timeout: 15_000 }, () => {
  it("parses flags, strips stray vitest -- separators, preserves non-vitest --, and rejects invalid arguments with exit code 2", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const tmpDir = makeTempDir("heavy-lock-args-")
      const chromiumBin = path.join(tmpDir, "chromium-bin")
      const webkitBin = path.join(tmpDir, "webkit-bin")
      fs.writeFileSync(chromiumBin, "", "utf8")
      fs.writeFileSync(webkitBin, "", "utf8")

      const checkedBrowsers: HeavyLockBrowserKey[] = []
      const invocations: HeavyLockChildInvocation[] = []

      const invoke = async (argv: readonly string[]) => {
        const adapters = createFastAdapters({
          cwd: tmpDir,
          tmpDir,
          env: { CI: "true" },
          resolveBrowserExecutablePath: (browserKey) => {
            checkedBrowsers.push(browserKey)
            return browserKey === "chromium" ? chromiumBin : webkitBin
          },
          runChild: (invocation) => {
            invocations.push(invocation)
            return 0
          },
        })
        const code = await runWithHeavyLock(argv, adapters)
        return { code, stderrLines: adapters.stderrLines }
      }

      expect(
        (
          await invoke([
            "--check-chromium",
            "--",
            "vitest",
            "run",
            "--project",
            "browser",
          ])
        ).code,
      ).toBe(0)
      expect(
        (
          await invoke([
            "--check-webkit",
            "--",
            "vitest",
            "run",
            "--project",
            "browser-webkit",
          ])
        ).code,
      ).toBe(0)
      expect(
        (await invoke(["node", "scripts/verify-cli-install.mjs", "--tier=1"]))
          .code,
      ).toBe(0)
      // Strips stray `--` injected by `pnpm test:browser -- <file>` before vitest filters
      expect(
        (
          await invoke([
            "--check-chromium",
            "--",
            "vitest",
            "run",
            "--project",
            "browser",
            "--",
            "tests/components/pickers/faceted-filter.test.tsx",
          ])
        ).code,
      ).toBe(0)
      // Preserves `--` for non-vitest commands
      expect(
        (await invoke(["--", "node", "script.mjs", "--", "--flag"])).code,
      ).toBe(0)

      expect(checkedBrowsers).toEqual(["chromium", "webkit", "chromium"])
      expect(
        invocations.map(({ command, args }) => ({ command, args })),
      ).toEqual([
        { command: "vitest", args: ["run", "--project", "browser"] },
        { command: "vitest", args: ["run", "--project", "browser-webkit"] },
        {
          command: "node",
          args: ["scripts/verify-cli-install.mjs", "--tier=1"],
        },
        {
          command: "vitest",
          args: [
            "run",
            "--project",
            "browser",
            "tests/components/pickers/faceted-filter.test.tsx",
          ],
        },
        { command: "node", args: ["script.mjs", "--", "--flag"] },
      ])

      const missingChromiumCmd = await invoke(["--check-chromium"])
      expect(missingChromiumCmd.code).toBe(2)
      expect(missingChromiumCmd.stderrLines.join("\n")).toMatch(/command/i)

      const missingWebkitCmd = await invoke(["--check-webkit"])
      expect(missingWebkitCmd.code).toBe(2)
      expect(missingWebkitCmd.stderrLines.join("\n")).toMatch(/command/i)

      const unknownOption = await invoke(["--unknown-flag", "node", "x.mjs"])
      expect(unknownOption.code).toBe(2)
      expect(unknownOption.stderrLines).toEqual([
        "Unknown option for with-heavy-lock: --unknown-flag",
      ])

      expect(invocations).toHaveLength(5)
    })
  })

  it("prepends workspace node_modules/.bin ahead of global PATH entries and forwards cwd to child", async () => {
    const repoBin = path.join(REPO_ROOT, "node_modules", ".bin")
    let capturedInvocation: HeavyLockChildInvocation | undefined

    const code = await runWithHeavyLock(
      ["--", "vitest", "run"],
      createFastAdapters({
        cwd: REPO_ROOT,
        env: {
          CI: "true",
          PATH: `/opt/homebrew/bin${path.delimiter}${repoBin}`,
        },
        runChild: (invocation) => {
          capturedInvocation = invocation
          return 0
        },
      }),
    )

    expect(code).toBe(0)
    expect(capturedInvocation?.cwd).toBe(REPO_ROOT)
    const parts = (capturedInvocation?.env.PATH ?? "").split(path.delimiter)
    expect(parts[0]).toBe(repoBin)
    expect(parts.indexOf(repoBin)).toBeLessThan(
      parts.indexOf("/opt/homebrew/bin"),
    )
    expect(parts.filter((entry) => entry === repoBin)).toHaveLength(1)
  })

  it("acquires and releases a real lockfile, records POSIX startTime, and propagates child exit codes and spawn ENOENT", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const cwd = makeTempDir("heavy-lock-exec-")
      const tmpDir = makeTempDir("heavy-lock-exec-tmp-")

      let heldPayload: unknown
      const okAdapters = createFastAdapters({
        cwd,
        tmpDir,
        getProcessStartTime: undefined,
        runChild: () => {
          const files = listLockFiles(tmpDir)
          expect(files).toHaveLength(1)
          heldPayload = JSON.parse(
            fs.readFileSync(path.join(tmpDir, files[0]), "utf8"),
          )
          return 0
        },
      })
      const okCode = await runWithHeavyLock(
        ["--", "vitest", "run", "--project", "browser"],
        okAdapters,
      )
      expect(okCode).toBe(0)
      expect(heldPayload).toMatchObject({
        pid: process.pid,
        command: "vitest run --project browser",
        token: expect.any(String),
      })
      if (process.platform !== "win32") {
        expect(heldPayload).toMatchObject({
          startTime: expect.stringMatching(/\S/),
        })
      }
      expect(listLockEntries(tmpDir)).toEqual([])
      expect(okAdapters.processEvents.listenerCount("SIGINT")).toBe(0)
      expect(okAdapters.processEvents.listenerCount("SIGTERM")).toBe(0)
      expect(okAdapters.processEvents.listenerCount("exit")).toBe(0)

      const failCode = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          cwd,
          tmpDir,
          runChild: () => 42,
        }),
      )
      expect(failCode).toBe(42)
      expect(listLockEntries(tmpDir)).toEqual([])

      const missingBinary = path.join(cwd, "does-not-exist-binary")
      const enoentAdapters = createFastAdapters({
        cwd,
        tmpDir,
        env: { CI: "true" },
      })
      const enoentCode = await runWithHeavyLock(
        ["--", missingBinary],
        enoentAdapters,
      )
      expect(enoentCode).toBe(127)
      expect(enoentAdapters.stderrLines.join("\n")).toContain(
        `Failed to spawn "${missingBinary}"`,
      )
    })
  })

  it("maps git worktrees sharing the same common dir to the exact same lockfile and ignores inherited GIT_* env vars", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const baseDir = makeTempDir("heavy-lock-git-")
      const tmpDir = makeTempDir("heavy-lock-git-tmp-")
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
      const leakedGitEnv: NodeJS.ProcessEnv = {
        CI: "",
        GIT_DIR: hostGitDir,
        GIT_COMMON_DIR: hostGitDir,
        GIT_WORK_TREE: hostRepo,
        GIT_INDEX_FILE: path.join(hostGitDir, "index"),
      }

      const hostLock = await discoverLockFile(hostRepo, tmpDir, leakedGitEnv)
      const otherLock = await discoverLockFile(otherRepo, tmpDir, leakedGitEnv)
      const otherWorktreeLock = await discoverLockFile(
        otherWorktree,
        tmpDir,
        leakedGitEnv,
      )
      const nonGitLock = await discoverLockFile(nonGitDir, tmpDir, leakedGitEnv)

      expect(path.dirname(otherLock)).toBe(tmpDir)
      expect(otherLock).toBe(otherWorktreeLock)
      expect(otherLock).not.toBe(hostLock)
      expect(nonGitLock).not.toBe(hostLock)
      expect(nonGitLock).not.toBe(otherLock)
    })
  })

  it("removes a partially written or incomplete lock and rejects without starting the command", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const cwd = makeTempDir("heavy-lock-write-")
      const tmpDir = makeTempDir("heavy-lock-write-tmp-")
      let childRan = false

      const throwingAdapters = createFastAdapters({
        cwd,
        tmpDir,
        writeLockFile: (fd) => {
          fs.writeSync(fd, "{")
          throw new Error("lock write failed")
        },
        runChild: () => {
          childRan = true
          return 0
        },
      })

      await expect(
        runWithHeavyLock(
          ["--", "node", "-e", "process.exit(0)"],
          throwingAdapters,
        ),
      ).rejects.toThrow("lock write failed")
      expect(childRan).toBe(false)
      expect(listLockEntries(tmpDir)).toEqual([])
      expect(throwingAdapters.processEvents.listenerCount("SIGINT")).toBe(0)
      expect(throwingAdapters.processEvents.listenerCount("SIGTERM")).toBe(0)
      expect(throwingAdapters.processEvents.listenerCount("exit")).toBe(0)

      const shortWriteAdapters = createFastAdapters({
        cwd,
        tmpDir,
        writeLockFile: (fd) => fs.writeSync(fd, "{"),
        runChild: () => {
          childRan = true
          return 0
        },
      })

      await expect(
        runWithHeavyLock(
          ["--", "node", "-e", "process.exit(0)"],
          shortWriteAdapters,
        ),
      ).rejects.toThrow(/Incomplete write/)
      expect(childRan).toBe(false)
      expect(listLockEntries(tmpDir)).toEqual([])
    })
  })

  it.each([false, true])(
    "reports a failed reclaim sidecar write without starting the command (cleanup failure %s)",
    async (failCleanup) => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const cwd = makeTempDir("heavy-lock-reclaim-write-")
        const tmpDir = makeTempDir("heavy-lock-reclaim-write-tmp-")
        const lockFile = await discoverLockFile(cwd, tmpDir)
        writeLockRecord(lockFile, {
          pid: TEST_DEAD_PID,
          token: "stale-token",
          command: "crashed-suite",
          createdAt: new Date(Date.now() - 60_000).toISOString(),
        })

        let childRan = false
        let caughtError: unknown
        try {
          await runWithHeavyLock(
            ["--", "node", "-e", "process.exit(0)"],
            createFastAdapters({
              cwd,
              tmpDir,
              writeLockFile: (fd, payload, targetPath) => {
                if (targetPath.endsWith(".reclaim")) {
                  fs.writeSync(fd, "{")
                  throw new Error("lock write failed")
                }
                return fs.writeSync(fd, payload)
              },
              removeLockFile: (targetPath) => {
                if (failCleanup && targetPath.endsWith(".reclaim")) {
                  throw new Error("reclaim cleanup failed")
                }
                fs.rmSync(targetPath, { force: true })
              },
              runChild: () => {
                childRan = true
                return 0
              },
            }),
          )
        } catch (error) {
          caughtError = error
        }

        expect(childRan).toBe(false)
        expect(fs.existsSync(lockFile)).toBe(true)
        expect(fs.existsSync(`${lockFile}.reclaim`)).toBe(failCleanup)

        if (failCleanup) {
          if (!(caughtError instanceof AggregateError)) {
            throw new Error(
              `Expected AggregateError, received ${String(caughtError)}`,
            )
          }
          expect(caughtError.message).toContain("Could not initialize")
          const messages = caughtError.errors.map((entry) =>
            entry instanceof Error ? entry.message : String(entry),
          )
          expect(messages).toContain("lock write failed")
          expect(messages).toContain("reclaim cleanup failed")
        } else {
          if (!(caughtError instanceof Error)) {
            throw new Error(`Expected Error, received ${String(caughtError)}`)
          }
          expect(caughtError.message).toBe("lock write failed")
        }
      })
    },
  )

  it("reclaims stale dead-PID and expired corrupt locks while waiting on fresh corrupt locks", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const cwd = makeTempDir("heavy-lock-stale-")
      const tmpDir = makeTempDir("heavy-lock-stale-tmp-")
      const lockFile = await discoverLockFile(cwd, tmpDir)

      // 1. Dead PID lockfile is reclaimed immediately
      writeLockRecord(lockFile, {
        pid: TEST_DEAD_PID,
        token: "stale-token",
        command: "crashed-suite",
        createdAt: new Date(Date.now() - 60_000).toISOString(),
      })

      const deadResult = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          cwd,
          tmpDir,
          runChild: () => 0,
        }),
      )
      expect(deadResult).toBe(0)
      expect(listLockEntries(tmpDir)).toEqual([])

      // 2. Corrupt lockfile past the 5s grace window is reclaimed
      fs.writeFileSync(lockFile, "{corrupt", "utf8")
      const expiredTime = new Date(Date.now() - 10_000)
      fs.utimesSync(lockFile, expiredTime, expiredTime)

      const expiredResult = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          cwd,
          tmpDir,
          runChild: () => 0,
        }),
      )
      expect(expiredResult).toBe(0)
      expect(listLockEntries(tmpDir)).toEqual([])

      // 3. Fresh corrupt lockfile is NOT reclaimed; waits until signaled
      fs.writeFileSync(lockFile, "{partial", "utf8")
      let childRan = false
      const processEvents = new EventEmitter()
      const stderrLines: string[] = []
      const freshResult = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          cwd,
          tmpDir,
          processEvents,
          stderr: (message) => {
            stderrLines.push(message)
            if (message.includes("Waiting for heavy suite lock")) {
              processEvents.emit("SIGINT")
            }
          },
          runChild: () => {
            childRan = true
            return 0
          },
        }),
      )
      expect(freshResult).toBe(128 + os.constants.signals.SIGINT)
      expect(childRan).toBe(false)
      expect(stderrLines.join("\n")).toContain("held by another process")
      expect(fs.readFileSync(lockFile, "utf8")).toBe("{partial")
    })
  })

  it("reclaims recycled-PID locks, preserves live locks and live reclaim sidecars, cleans dead sidecars, and acquires after release", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const cwd = makeTempDir("heavy-lock-pid-reuse-")
      const tmpDir = makeTempDir("heavy-lock-pid-reuse-tmp-")
      const lockFile = await discoverLockFile(cwd, tmpDir)
      const reclaimFile = `${lockFile}.reclaim`

      const livePids = new Set([process.pid, TEST_OTHER_LIVE_PID])
      const startTimes = new Map<number, string>([
        [process.pid, TEST_LIVE_START_TIME],
        [TEST_OTHER_LIVE_PID, TEST_LIVE_START_TIME],
      ])
      const probeOverrides: FastHeavyLockAdapters = {
        cwd,
        tmpDir,
        isProcessAlive: (pid) => livePids.has(pid),
        getProcessStartTime: (pid) => startTimes.get(pid) ?? null,
      }

      // 1. Recycled PID (live PID with mismatched startTime) is reclaimed
      writeLockRecord(lockFile, {
        pid: TEST_OTHER_LIVE_PID,
        startTime: TEST_STALE_START_TIME,
        token: "recycled-id",
        command: "old-crashed-suite",
        createdAt: new Date(Date.now() - 60_000).toISOString(),
      })

      const recycledCode = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          ...probeOverrides,
          runChild: () => 0,
        }),
      )
      expect(recycledCode).toBe(0)
      expect(listLockEntries(tmpDir)).toEqual([])

      // 2. Live owner with matching startTime is NOT reclaimed; waiting aborts cleanly on SIGTERM
      const liveContent = writeLockRecord(lockFile, {
        pid: TEST_OTHER_LIVE_PID,
        startTime: TEST_LIVE_START_TIME,
        token: "live-owner",
        command: "active-suite",
      })
      const liveEvents = new EventEmitter()
      const liveStderr: string[] = []
      let liveChildRan = false
      const abortedCode = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          ...probeOverrides,
          processEvents: liveEvents,
          stderr: (message) => {
            liveStderr.push(message)
            if (message.includes("Waiting for heavy suite lock")) {
              liveEvents.emit("SIGTERM")
            }
          },
          runChild: () => {
            liveChildRan = true
            return 0
          },
        }),
      )
      expect(abortedCode).toBe(128 + os.constants.signals.SIGTERM)
      expect(liveChildRan).toBe(false)
      expect(liveStderr.join("\n")).toContain(
        `held by pid ${TEST_OTHER_LIVE_PID}`,
      )
      expect(fs.readFileSync(lockFile, "utf8")).toBe(liveContent)
      expect(liveEvents.listenerCount("SIGINT")).toBe(0)
      expect(liveEvents.listenerCount("SIGTERM")).toBe(0)
      expect(liveEvents.listenerCount("exit")).toBe(0)

      // 3. When the live holder releases while waiting, the next poll acquires and completes
      let waitedOnce = false
      const acquiredAfterRelease = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          ...probeOverrides,
          stderr: (message) => {
            if (message.includes("Waiting for heavy suite lock")) {
              waitedOnce = true
              fs.rmSync(lockFile, { force: true })
            }
          },
          runChild: () => 0,
        }),
      )
      expect(waitedOnce).toBe(true)
      expect(acquiredAfterRelease).toBe(0)
      expect(listLockEntries(tmpDir)).toEqual([])

      // 4. Live reclaim sidecar (even with old mtime > 2s) is NOT expired or deleted by a competing reclaimer
      const staleContent = writeLockRecord(lockFile, {
        pid: TEST_DEAD_PID,
        token: "stale-owner",
        command: "crashed-suite",
        createdAt: new Date(Date.now() - 60_000).toISOString(),
      })
      const liveSidecarContent = writeLockRecord(reclaimFile, {
        pid: TEST_OTHER_LIVE_PID,
        startTime: TEST_LIVE_START_TIME,
        token: "reclaim-id",
        createdAt: new Date(Date.now() - 10_000).toISOString(),
      })
      const oldDate = new Date(Date.now() - 10_000)
      fs.utimesSync(reclaimFile, oldDate, oldDate)

      const sidecarEvents = new EventEmitter()
      let sidecarChildRan = false
      const sidecarWaitCode = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          ...probeOverrides,
          processEvents: sidecarEvents,
          stderr: (message) => {
            if (message.includes("Waiting for heavy suite lock")) {
              sidecarEvents.emit("SIGTERM")
            }
          },
          runChild: () => {
            sidecarChildRan = true
            return 0
          },
        }),
      )
      expect(sidecarWaitCode).toBe(128 + os.constants.signals.SIGTERM)
      expect(sidecarChildRan).toBe(false)
      expect(fs.readFileSync(reclaimFile, "utf8")).toBe(liveSidecarContent)
      expect(fs.readFileSync(lockFile, "utf8")).toBe(staleContent)

      // 5. Dead reclaim sidecar is cleared and the stale primary lock is reclaimed
      writeLockRecord(reclaimFile, {
        pid: TEST_DEAD_PID,
        token: "dead-claim",
        createdAt: new Date(Date.now() - 10_000).toISOString(),
      })
      const recoveredCode = await runWithHeavyLock(
        ["--", "vitest", "run"],
        createFastAdapters({
          ...probeOverrides,
          runChild: () => 0,
        }),
      )
      expect(recoveredCode).toBe(0)
      expect(listLockEntries(tmpDir)).toEqual([])
    })
  })

  it("checks Chromium and WebKit installations via resolveBrowserExecutablePath and enforces preflight even when CI=true", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const cwd = makeTempDir("heavy-lock-pw-")
      const tmpDir = makeTempDir("heavy-lock-pw-tmp-")
      const browsersDir = makeTempDir("heavy-lock-pw-browsers-")
      const chromiumBin = path.join(browsersDir, "chromium", "chrome")
      const webkitBin = path.join(browsersDir, "webkit", "minibrowser")

      const resolver = (browserKey: HeavyLockBrowserKey) =>
        browserKey === "chromium" ? chromiumBin : webkitBin

      let childRuns = 0

      // 1. Missing Chromium binary fails immediately with install hint before lock or child
      const missingChromium = createFastAdapters({
        cwd,
        tmpDir,
        resolveBrowserExecutablePath: resolver,
        runChild: () => {
          childRuns += 1
          return 0
        },
      })
      expect(
        await runWithHeavyLock(
          ["--check-chromium", "--", "vitest"],
          missingChromium,
        ),
      ).toBe(1)
      expect(missingChromium.stderrLines.join("\n")).toContain(
        `error: Playwright Chromium browser binary not found at ${chromiumBin}.`,
      )
      expect(missingChromium.stderrLines.join("\n")).toContain(
        "Run: pnpm exec playwright install chromium",
      )
      expect(listLockEntries(tmpDir)).toEqual([])

      // 2. Missing WebKit binary fails immediately with install hint before lock or child
      const missingWebkit = createFastAdapters({
        cwd,
        tmpDir,
        resolveBrowserExecutablePath: resolver,
        runChild: () => {
          childRuns += 1
          return 0
        },
      })
      expect(
        await runWithHeavyLock(
          ["--check-webkit", "--", "vitest"],
          missingWebkit,
        ),
      ).toBe(1)
      expect(missingWebkit.stderrLines.join("\n")).toContain(
        `error: Playwright WebKit browser binary not found at ${webkitBin}.`,
      )
      expect(missingWebkit.stderrLines.join("\n")).toContain(
        "Run: pnpm exec playwright install webkit",
      )
      expect(listLockEntries(tmpDir)).toEqual([])

      // 3. Resolver exception reports unable-to-verify diagnostic and install hint
      const brokenResolver = createFastAdapters({
        cwd,
        tmpDir,
        resolveBrowserExecutablePath: () => {
          throw new Error("playwright module missing")
        },
        runChild: () => {
          childRuns += 1
          return 0
        },
      })
      expect(
        await runWithHeavyLock(
          ["--check-chromium", "--", "vitest"],
          brokenResolver,
        ),
      ).toBe(1)
      expect(brokenResolver.stderrLines.join("\n")).toContain(
        "error: Unable to verify Playwright Chromium installation (playwright module missing).",
      )
      expect(brokenResolver.stderrLines.join("\n")).toContain(
        "Run: pnpm exec playwright install chromium",
      )

      // 4. CI=true still runs browser preflight before skipping lock acquisition
      const ciMissing = createFastAdapters({
        cwd,
        tmpDir,
        env: { CI: "true" },
        resolveBrowserExecutablePath: resolver,
        runChild: () => {
          childRuns += 1
          return 0
        },
      })
      expect(
        await runWithHeavyLock(["--check-chromium", "--", "vitest"], ciMissing),
      ).toBe(1)
      expect(childRuns).toBe(0)

      // 5. Creating the binaries on disk allows both preflights to pass
      fs.mkdirSync(path.dirname(chromiumBin), { recursive: true })
      fs.writeFileSync(chromiumBin, "", "utf8")
      fs.mkdirSync(path.dirname(webkitBin), { recursive: true })
      fs.writeFileSync(webkitBin, "", "utf8")

      expect(
        await runWithHeavyLock(
          ["--check-chromium", "--", "vitest"],
          createFastAdapters({
            cwd,
            tmpDir,
            resolveBrowserExecutablePath: resolver,
            runChild: () => {
              childRuns += 1
              return 0
            },
          }),
        ),
      ).toBe(0)
      expect(
        await runWithHeavyLock(
          ["--check-webkit", "--", "vitest"],
          createFastAdapters({
            cwd,
            tmpDir,
            resolveBrowserExecutablePath: resolver,
            runChild: () => {
              childRuns += 1
              return 0
            },
          }),
        ),
      ).toBe(0)

      expect(childRuns).toBe(2)
      expect(listLockEntries(tmpDir)).toEqual([])
    })
  })

  it("emits a 1-line high host load advisory only locally when 1-minute load exceeds 2x cores", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const cwd = makeTempDir("heavy-lock-load-")
      const tmpDir = makeTempDir("heavy-lock-load-tmp-")

      const runLoadCase = async (options: {
        readonly loadAvg1m: number
        readonly cpuCount: number
        readonly ci: string
      }) => {
        const adapters = createFastAdapters({
          cwd,
          tmpDir,
          env: { CI: options.ci },
          loadavg: () => [options.loadAvg1m, 0, 0],
          cpus: () => Array.from({ length: options.cpuCount }, () => ({})),
          runChild: () => 0,
        })
        const code = await runWithHeavyLock(["--", "vitest", "run"], adapters)
        return { code, stderrLines: adapters.stderrLines }
      }

      const highLocal = await runLoadCase({
        loadAvg1m: 16.05,
        cpuCount: 8,
        ci: "",
      })
      const atThresholdLocal = await runLoadCase({
        loadAvg1m: 16,
        cpuCount: 8,
        ci: "",
      })
      const highCi = await runLoadCase({
        loadAvg1m: 99,
        cpuCount: 2,
        ci: "true",
      })
      const zeroCoreHighLocal = await runLoadCase({
        loadAvg1m: 3.5,
        cpuCount: 0,
        ci: "",
      })

      expect(highLocal.code).toBe(0)
      expect(highLocal.stderrLines).toEqual([
        "[with-heavy-lock] High host load (16.05 on 8 cores); timings may be elevated.",
      ])

      expect(atThresholdLocal.code).toBe(0)
      expect(atThresholdLocal.stderrLines).toEqual([])

      expect(highCi.code).toBe(0)
      expect(highCi.stderrLines).toEqual([])

      expect(zeroCoreHighLocal.code).toBe(0)
      expect(zeroCoreHighLocal.stderrLines).toEqual([
        "[with-heavy-lock] High host load (3.50 on 1 core); timings may be elevated.",
      ])
    })
  })

  it("skips lock acquisition when CI=true or CI=1 without disturbing a live lockfile", async () => {
    await withLockTestSandbox(async ({ makeTempDir }) => {
      const cwd = makeTempDir("heavy-lock-ci-")
      const tmpDir = makeTempDir("heavy-lock-ci-tmp-")
      const lockFile = await discoverLockFile(cwd, tmpDir)
      const liveContent = writeLockRecord(lockFile, {
        pid: process.pid,
        startTime: TEST_LIVE_START_TIME,
        token: "live-holder",
        command: "live-suite",
      })

      for (const ciValue of ["true", "1"] as const) {
        let ran = false
        const code = await runWithHeavyLock(
          ["--", "vitest", "run"],
          createFastAdapters({
            cwd,
            tmpDir,
            env: { CI: ciValue },
            runChild: () => {
              ran = true
              return 0
            },
          }),
        )
        expect(code).toBe(0)
        expect(ran).toBe(true)
        expect(fs.readFileSync(lockFile, "utf8")).toBe(liveContent)
      }
    })
  })
})

describe.concurrent(
  "with-heavy-lock OS subprocess integration",
  { timeout: 15_000 },
  () => {
    it("serializes two concurrent CLI processes via atomic O_EXCL lockfile without overlapping execution", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const cwd = makeTempDir("heavy-lock-serial-")
        const lockDir = makeTempDir("heavy-lock-serial-tmp-")
        const tmpEnv = createTmpEnv(lockDir)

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
            { cwd, env: tmpEnv },
          ),
          runHeavyLock(
            ["--", process.execPath, "-e", workerScript, logFile, "B"],
            { cwd, env: tmpEnv },
          ),
        ])

        expect(first.code).toBe(0)
        expect(second.code).toBe(0)
        expect(listLockEntries(lockDir)).toEqual([])

        const events = fs.readFileSync(logFile, "utf8").trim().split("\n")
        expect(events).toHaveLength(4)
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

    it("releases the lock cleanly and terminates detached process-group descendants on SIGTERM", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const cwd = makeTempDir("heavy-lock-sigterm-")
        const lockDir = makeTempDir("heavy-lock-sigterm-tmp-")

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
            env: {
              ...process.env,
              CI: "",
              ...createTmpEnv(lockDir),
            },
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
          const deadline = Date.now() + 5_000
          while (!fs.existsSync(readyFile)) {
            if (Date.now() > deadline) {
              throw new Error("Timed out waiting for child to acquire lock")
            }
            await new Promise((resolve) => setTimeout(resolve, 25))
          }

          grandPid = Number.parseInt(
            fs.readFileSync(grandPidFile, "utf8").trim(),
            10,
          )
          expect(Number.isInteger(grandPid) && grandPid > 0).toBe(true)
          expect(listLockFiles(lockDir)).toHaveLength(1)

          child.kill("SIGTERM")
          const exitResult = await exitPromise

          expect(exitResult.code).not.toBe(0)
          expect(listLockEntries(lockDir)).toEqual([])

          // Verify grandchild subprocess was also terminated before lock release
          let grandAlive = true
          for (let i = 0; i < 20; i += 1) {
            if (!tryKillProcess(grandPid, 0)) {
              grandAlive = false
              break
            }
            await new Promise((resolve) => setTimeout(resolve, 25))
          }
          expect(grandAlive).toBe(false)
        } finally {
          if (
            typeof child.pid === "number" &&
            child.exitCode === null &&
            child.signalCode === null
          ) {
            if (process.platform !== "win32") {
              tryKillProcess(-child.pid, "SIGKILL")
            } else {
              child.kill("SIGKILL")
            }
            await exitPromise.catch(() => undefined)
          }
          if (grandPid !== null && grandPid > 0) {
            tryKillProcess(grandPid, "SIGKILL")
          }
        }
      })
    })
  },
)

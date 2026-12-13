import { type ChildProcess, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  buildVitestTestArgs,
  findDistinctFreePorts,
  resolvePackageBinEntry,
  runCommand,
  runWithPortRetry,
  stopProcess,
  waitForServerReady,
} from "../../../scripts/e2e-runner.mjs"

const DOCS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
)
const SCRIPTS_DIR = path.join(DOCS_DIR, "scripts")
const tempDirs: string[] = []

function makeTempDir(prefix = "docs-e2e-runner-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe("e2e-runner cross-platform CLI resolution (F29)", () => {
  it("resolves vitest, react-router, and wrangler to concrete JS CLI entrypoints instead of extensionless .bin shims", () => {
    const entries = [
      resolvePackageBinEntry("vitest", "vitest", DOCS_DIR),
      resolvePackageBinEntry("@react-router/dev", "react-router", DOCS_DIR),
      resolvePackageBinEntry("wrangler", "wrangler", DOCS_DIR),
    ]

    for (const entryPath of entries) {
      expect(fs.existsSync(entryPath), `missing entrypoint ${entryPath}`).toBe(
        true,
      )
      expect(entryPath).not.toContain(`${path.sep}.bin${path.sep}`)
      expect(entryPath).toMatch(/\.(?:mjs|cjs|js)$/i)
    }
  })

  it("never spawns extensionless node_modules/.bin shims in e2e launcher scripts", () => {
    for (const scriptName of [
      "e2e-runner.mjs",
      "run-dev-e2e.mjs",
      "run-wrangler-e2e.mjs",
    ]) {
      const source = fs.readFileSync(path.join(SCRIPTS_DIR, scriptName), "utf8")
      expect(
        source,
        `${scriptName} must resolve JS bin entrypoints and spawn via process.execPath`,
      ).not.toContain('".bin"')
      expect(source).not.toContain("'.bin'")
    }
  })
})

describe("e2e-runner Vitest argument construction (F27)", () => {
  it("preserves defaultSpec when extraArgs contain only options or flag values", () => {
    const defaultSpec = "tests/browser/dev-smoke.spec.ts"

    expect(buildVitestTestArgs(defaultSpec, [])).toEqual([defaultSpec])
    expect(buildVitestTestArgs(defaultSpec, ["--reporter=verbose"])).toEqual([
      defaultSpec,
      "--reporter=verbose",
    ])
    expect(buildVitestTestArgs(defaultSpec, ["-t", "Landing"])).toEqual([
      defaultSpec,
      "-t",
      "Landing",
    ])
    expect(
      buildVitestTestArgs(defaultSpec, [
        "--reporter",
        "dot",
        "-t",
        "Hero section",
        "--bail",
        "1",
      ]),
    ).toEqual([
      defaultSpec,
      "--reporter",
      "dot",
      "-t",
      "Hero section",
      "--bail",
      "1",
    ])
    expect(
      buildVitestTestArgs(defaultSpec, ["--", "--reporter=verbose"]),
    ).toEqual([defaultSpec, "--reporter=verbose"])
    expect(
      buildVitestTestArgs(defaultSpec, [
        "tests/browser/site-e2e.spec.ts",
        "-t",
        "Search",
      ]),
    ).toEqual(["tests/browser/site-e2e.spec.ts", "-t", "Search"])
    expect(
      buildVitestTestArgs(defaultSpec, [
        "--bail",
        "tests/browser/site-e2e.spec.ts",
      ]),
    ).toEqual(["--bail", "tests/browser/site-e2e.spec.ts"])
  })
})

describe("e2e-runner port allocation and strictPort retry (F28)", () => {
  it("allocates multiple strictly distinct free ports while holding sockets open", async () => {
    const ports = await findDistinctFreePorts(4, "127.0.0.1")
    expect(ports).toHaveLength(4)
    expect(new Set(ports).size).toBe(4)
    for (const port of ports) {
      expect(port).toBeGreaterThan(0)
      expect(port).toBeLessThanOrEqual(65_535)
    }

    expect(await findDistinctFreePorts(0, "127.0.0.1")).toEqual([])
    await expect(findDistinctFreePorts(-1, "127.0.0.1")).rejects.toThrow()
  })

  it("retries port-in-use startup collisions without retrying unrelated failures", async () => {
    let attempts = 0
    const value = await runWithPortRetry(async () => {
      attempts += 1
      if (attempts < 2) {
        throw new Error(
          "react-router dev exited prematurely with code 1:\nError: Port 5173 is already in use",
        )
      }
      return 0
    }, 3)
    expect(value).toBe(0)
    expect(attempts).toBe(2)

    let nonPortAttempts = 0
    await expect(
      runWithPortRetry(async () => {
        nonPortAttempts += 1
        throw new Error("SyntaxError: unexpected token")
      }, 3),
    ).rejects.toThrow(/SyntaxError/)
    expect(nonPortAttempts).toBe(1)
  })

  it("configures --strictPort in run-dev-e2e.mjs and distinct ports in run-wrangler-e2e.mjs", () => {
    const devScript = fs.readFileSync(
      path.join(SCRIPTS_DIR, "run-dev-e2e.mjs"),
      "utf8",
    )
    const wranglerScript = fs.readFileSync(
      path.join(SCRIPTS_DIR, "run-wrangler-e2e.mjs"),
      "utf8",
    )

    expect(devScript).toContain("--strictPort")
    expect(wranglerScript).toContain("findDistinctFreePorts")
  })
})

describe("e2e-runner waitForServerReady timeout and abort handling (F26)", () => {
  it("passes an abort signal to fetch and does not hang past timeoutMs when fetch stalls", async () => {
    const observedSignals: AbortSignal[] = []
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        if (init?.signal) {
          observedSignals.push(init.signal)
        }
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason ?? new Error("aborted"))
          })
        })
      }),
    )

    const start = Date.now()
    await expect(
      waitForServerReady(
        "http://127.0.0.1:49999",
        {
          aborted: false,
          exited: false,
          exitCode: null,
          spawnError: null,
          stderr: "",
        },
        "test-server",
        120,
      ),
    ).rejects.toThrow(/Timed out waiting 120ms/)

    const elapsed = Date.now() - start
    expect(observedSignals.length).toBeGreaterThan(0)
    expect(elapsed).toBeLessThan(1_000)
  })

  it("rejects as timed out when a slow 200 response resolves after the deadline has elapsed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            setTimeout(() => {
              resolve(new Response("ok", { status: 200 }))
            }, 90)
          }),
      ),
    )

    await expect(
      waitForServerReady(
        "http://127.0.0.1:49998",
        {
          aborted: false,
          exited: false,
          exitCode: null,
          spawnError: null,
          stderr: "",
        },
        "slow-server",
        40,
      ),
    ).rejects.toThrow(/Timed out waiting 40ms/)
  })

  it("aborts immediately when serverState.abortSignal aborts during a stalled fetch", async () => {
    const abortController = new AbortController()
    const state = {
      aborted: false,
      exited: false,
      exitCode: null,
      spawnError: null,
      stderr: "",
      abortSignal: abortController.signal,
    }

    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason ?? new Error("aborted"))
          })
        })
      }),
    )

    setTimeout(() => {
      state.aborted = true
      abortController.abort()
    }, 30)

    const start = Date.now()
    await expect(
      waitForServerReady(
        "http://127.0.0.1:49997",
        state,
        "aborted-server",
        5_000,
      ),
    ).rejects.toThrow(/aborted by signal/)

    expect(Date.now() - start).toBeLessThan(1_000)
  })

  it("cancels unconsumed response bodies across status>=400, omitted validateResponse, and non-consuming validateResponse", async () => {
    const cancels: string[] = []
    const makeMockRes = (
      label: string,
      status: number,
      bodyUsed = false,
    ): Response =>
      ({
        status,
        bodyUsed,
        body: {
          cancel: vi.fn(async () => {
            cancels.push(label)
          }),
        },
      }) as unknown as Response

    let attempt = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        attempt += 1
        if (attempt === 1) return makeMockRes("503-retry", 503)
        if (attempt === 2) return makeMockRes("200-rejected", 200)
        return makeMockRes("200-ready", 200)
      }),
    )

    let validateCalls = 0
    await waitForServerReady(
      "http://127.0.0.1:49996",
      {
        aborted: false,
        exited: false,
        exitCode: null,
        spawnError: null,
        stderr: "",
      },
      "body-cancel-server",
      5_000,
      {
        validateResponse: async () => {
          validateCalls += 1
          return validateCalls >= 2
        },
      },
    )

    expect(cancels).toEqual(["503-retry", "200-rejected", "200-ready"])
  })
})

describe("e2e-runner child tracking and signal cleanup (F25)", () => {
  it("exposes spawned child handle from runCommand and terminates its process group via stopProcess", async () => {
    let spawnedChild: ChildProcess | null = null

    const runPromise = runCommand(
      process.execPath,
      ["-e", "setInterval(() => {}, 10_000)"],
      {
        cwd: DOCS_DIR,
        env: process.env,
        onSpawn: (child) => {
          spawnedChild = child
        },
      },
    )

    const waitStart = Date.now()
    while (!spawnedChild && Date.now() - waitStart < 2_000) {
      await new Promise((resolve) => setTimeout(resolve, 10))
    }

    expect(spawnedChild).not.toBeNull()
    expect(spawnedChild!.pid).toBeGreaterThan(0)

    await stopProcess(spawnedChild)
    const exitCode = await runPromise
    expect(exitCode).not.toBe(0)
    expect(
      spawnedChild!.exitCode !== null || spawnedChild!.signalCode !== null,
    ).toBe(true)
  })

  it("stops a child that shares the parent process group", async () => {
    const child = spawn(
      process.execPath,
      ["-e", "setTimeout(() => {}, 2500)"],
      {
        cwd: DOCS_DIR,
        detached: false,
        stdio: "ignore",
      },
    )
    await stopProcess(child)
    expect(child.killed).toBe(true)
    expect(child.exitCode).not.toBe(0)
  })

  it("terminates an active child process cleanly when parent receives SIGTERM with handleSignals: true", async () => {
    const tempDir = makeTempDir()
    const pidFile = path.join(tempDir, "grandchild.pid")
    const runnerUrl = pathToFileURL(
      path.join(SCRIPTS_DIR, "e2e-runner.mjs"),
    ).href

    const driverScript = `
      import fs from "node:fs"
      import { runCommand } from ${JSON.stringify(runnerUrl)}
      await runCommand(
        process.execPath,
        ["-e", "const fs = require('node:fs'); fs.writeFileSync(" + ${JSON.stringify(JSON.stringify(pidFile))} + ", String(process.pid)); setInterval(() => {}, 10_000);"],
        { cwd: process.cwd(), env: process.env, handleSignals: true },
      )
    `

    const parent = spawn(
      process.execPath,
      ["--input-type=module", "-e", driverScript],
      { cwd: DOCS_DIR, env: process.env, stdio: "ignore" },
    )

    let grandchildPid = 0
    const start = Date.now()
    while (Date.now() - start < 3_000) {
      if (fs.existsSync(pidFile)) {
        const raw = fs.readFileSync(pidFile, "utf8").trim()
        const parsed = Number.parseInt(raw, 10)
        if (Number.isFinite(parsed) && parsed > 0) {
          grandchildPid = parsed
          break
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 20))
    }

    expect(grandchildPid).toBeGreaterThan(0)
    expect(isProcessAlive(grandchildPid)).toBe(true)

    const parentClosed = new Promise<number | null>((resolve) => {
      parent.once("close", (code) => resolve(code))
    })

    parent.kill("SIGTERM")
    const parentExitCode = await parentClosed
    expect(parentExitCode).toBe(143)

    // Allow OS brief time to reap the terminated child.
    const reapStart = Date.now()
    while (isProcessAlive(grandchildPid) && Date.now() - reapStart < 1_000) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    expect(isProcessAlive(grandchildPid)).toBe(false)
  })
})

import { type ChildProcess, spawn } from "node:child_process"
import { once } from "node:events"
import { createInterface } from "node:readline"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  buildVitestTestArgs,
  createServerPlan,
  type ServerE2eState,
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

  it("launches each server through Node with its JS executable and default spec", async () => {
    for (const [mode, packageName, cli, spec] of [
      ["dev", "@react-router/dev", "react-router", "dev-smoke"],
      ["wrangler", "wrangler", "wrangler", "site-e2e"],
    ] as const) {
      const plan = await createServerPlan(mode, DOCS_DIR, ["-t", "Journey"])
      expect(plan.bin).toBe(process.execPath)
      expect(plan.serverArgs[0]).toBe(
        resolvePackageBinEntry(packageName, cli, DOCS_DIR),
      )
      expect(plan.docsDir).toBe(DOCS_DIR)
      expect(plan.defaultSpec).toBe(`tests/browser/${spec}.spec.ts`)
      expect(plan.extraArgs).toEqual(["-t", "Journey"])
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

  it("binds each server to the test URL with strict dev and separate inspector ports", async () => {
    const dev = await createServerPlan("dev", DOCS_DIR, [])
    const wrangler = await createServerPlan("wrangler", DOCS_DIR, [])
    for (const { baseUrl, serverArgs } of [dev, wrangler]) {
      const port = serverArgs[serverArgs.indexOf("--port") + 1]
      expect(Number(port)).toBeGreaterThan(0)
      expect(baseUrl).toBe(`http://127.0.0.1:${port}`)
    }
    expect(dev.serverArgs).toContain("--strictPort")
    const inspector =
      wrangler.serverArgs[wrangler.serverArgs.indexOf("--inspector-port") + 1]
    expect(Number(inspector)).toBeGreaterThan(0)
    expect(inspector).not.toBe(new URL(wrangler.baseUrl).port)
  })
})

describe("e2e-runner waitForServerReady timeout and abort handling (F26)", () => {
  function startingServer(): ServerE2eState {
    return {
      aborted: false,
      exited: false,
      exitCode: null,
      spawnError: null,
      stderr: "",
    }
  }

  function stalledRequest(start: (signal: AbortSignal) => void) {
    vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => {
      const signal = init?.signal
      if (!signal) throw new Error("Missing startup abort signal")
      return new Promise<Response>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        })
        start(signal)
      })
    })
  }

  it("passes an abort signal to fetch and does not hang past timeoutMs when fetch stalls", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(0)
    const signals: AbortSignal[] = []
    stalledRequest((signal) => {
      signals.push(signal)
      clock.mockReturnValue(120)
    })
    await expect(
      waitForServerReady(
        "http://127.0.0.1:49999",
        startingServer(),
        "test-server",
        120,
      ),
    ).rejects.toThrow(/Timed out waiting 120ms/)
    expect(signals).toHaveLength(1)
    expect(signals[0].reason).toMatchObject({ name: "TimeoutError" })
  })

  it("rejects as timed out when a slow 200 response resolves after the deadline has elapsed", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(0)
    const response = new Response("late")
    vi.stubGlobal("fetch", async () => {
      clock.mockReturnValue(41)
      return response
    })
    await expect(
      waitForServerReady(
        "http://127.0.0.1:49998",
        startingServer(),
        "slow-server",
        40,
      ),
    ).rejects.toThrow(/Timed out waiting 40ms/)
    expect(response.bodyUsed).toBe(true)
  })

  it("aborts immediately when serverState.abortSignal aborts during a stalled fetch", async () => {
    const controller = new AbortController()
    const state = { ...startingServer(), abortSignal: controller.signal }
    const reason = new Error("server shutdown")
    stalledRequest(() => {
      state.aborted = true
      controller.abort(reason)
    })
    await expect(
      waitForServerReady(
        "http://127.0.0.1:49997",
        state,
        "aborted-server",
        5_000,
      ),
    ).rejects.toMatchObject({
      message: "aborted-server startup aborted by signal",
      cause: reason,
    })
  })

  it("cancels unconsumed bodies on retry and successful startup", async () => {
    const canceled: number[] = []
    const response = (status: number) =>
      new Response(
        new ReadableStream({
          cancel() {
            canceled.push(status)
          },
        }),
        { status },
      )
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(response(503))
        .mockResolvedValueOnce(response(200)),
    )
    await waitForServerReady(
      "http://127.0.0.1:49996",
      startingServer(),
      "body-cancel-server",
      5_000,
    )
    expect(canceled).toEqual([503, 200])
  })
})

describe("e2e-runner child tracking and signal cleanup (F25)", () => {
  it("exposes spawned child handle from runCommand and terminates its process group via stopProcess", async ({
    onTestFinished,
  }) => {
    const onSpawn = vi.fn<(child: ChildProcess) => void>()
    const runPromise = runCommand(
      process.execPath,
      ["-e", "setInterval(() => {}, 10_000)"],
      {
        cwd: DOCS_DIR,
        env: process.env,
        onSpawn,
      },
    )
    const child = onSpawn.mock.calls[0]?.[0]
    onTestFinished(() => stopProcess(child))
    expect(child.pid).toBeGreaterThan(0)
    await stopProcess(child)
    expect(await runPromise).not.toBe(0)
    expect(child.exitCode !== null || child.signalCode !== null).toBe(true)
  })

  it("stops a child that shares the parent process group", async ({
    onTestFinished,
  }) => {
    const child = spawn(
      process.execPath,
      ["-e", "setTimeout(() => {}, 2500)"],
      {
        cwd: DOCS_DIR,
        detached: false,
        stdio: "ignore",
      },
    )
    onTestFinished(() => stopProcess(child))
    await stopProcess(child)
    expect(child.killed).toBe(true)
    expect(child.exitCode).not.toBe(0)
  })

  it("terminates an active child process cleanly when parent receives SIGTERM with handleSignals: true", async ({
    onTestFinished,
  }) => {
    const runnerUrl = pathToFileURL(
      path.join(SCRIPTS_DIR, "e2e-runner.mjs"),
    ).href
    const driverScript = `
      import { runCommand } from ${JSON.stringify(runnerUrl)}
      await runCommand(
        process.execPath,
        ["-e", "console.log(process.pid); setInterval(() => {}, 10_000)"],
        { cwd: process.cwd(), env: process.env, handleSignals: true },
      )
    `
    const parent = spawn(
      process.execPath,
      ["--input-type=module", "-e", driverScript],
      { cwd: DOCS_DIR, stdio: ["ignore", "pipe", "inherit"] },
    )
    const lines = createInterface({ input: parent.stdout })
    let grandchildPid = 0
    onTestFinished(async () => {
      lines.close()
      await stopProcess(parent)
      if (grandchildPid > 0 && isProcessAlive(grandchildPid))
        process.kill(grandchildPid, "SIGKILL")
    })
    const [line] = await once(lines, "line", {
      signal: AbortSignal.timeout(3000),
    })
    grandchildPid = Number(line)
    expect(grandchildPid).toBeGreaterThan(0)
    expect(isProcessAlive(grandchildPid)).toBe(true)
    const closed = once(parent, "close")
    parent.kill("SIGTERM")
    const [code] = await closed
    expect(code).toBe(143)
    // The OS may reap the grandchild after the driver exits.
    await expect
      .poll(() => isProcessAlive(grandchildPid), {
        timeout: 1000,
        interval: 20,
      })
      .toBe(false)
  })
})

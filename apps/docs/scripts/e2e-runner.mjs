import { spawn } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import net from "node:net"
import path from "node:path"

import { signalProcessGroup } from "../../../scripts/lib/process-group.mjs"

const MAX_STDERR_BYTES = 64 * 1024

const VITEST_VALUE_FLAGS = new Set([
  "-t",
  "--testNamePattern",
  "-r",
  "--root",
  "-c",
  "--config",
  "--reporter",
  "--outputFile",
  "--environment",
  "--project",
  "--pool",
  "--maxWorkers",
  "--minWorkers",
  "--maxConcurrency",
  "--testTimeout",
  "--hookTimeout",
  "--teardownTimeout",
  "--bail",
  "--retry",
  "--shard",
  "--dir",
  "--mode",
  "--exclude",
  "--include",
  "--setupFiles",
  "--merge-reports",
  "--changed",
  "--blob-directory",
])

const SPEC_PATH_HINT_RE = /[\\/]|\.(?:spec|test)\.[cm]?[jt]sx?$/i

export function resolvePackageBinEntry(packageName, binName, fromDir) {
  let pkgJsonPath = path.join(
    fromDir,
    "node_modules",
    ...packageName.split("/"),
    "package.json",
  )

  if (!fs.existsSync(pkgJsonPath)) {
    const req = createRequire(path.join(fromDir, "package.json"))
    let dir = path.dirname(req.resolve(packageName))
    pkgJsonPath = ""
    while (true) {
      const candidate = path.join(dir, "package.json")
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"))
        if (parsed.name === packageName) {
          pkgJsonPath = candidate
          break
        }
      }
      const parent = path.dirname(dir)
      if (parent === dir) {
        break
      }
      dir = parent
    }
  }

  if (!pkgJsonPath || !fs.existsSync(pkgJsonPath)) {
    throw new Error(
      `Could not locate package.json for "${packageName}" from ${fromDir}.`,
    )
  }

  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"))
  const binRel =
    typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.[binName ?? packageName]
  if (typeof binRel !== "string" || binRel.length === 0) {
    throw new Error(
      `Package "${packageName}" does not declare a "${binName ?? packageName}" bin entrypoint in ${pkgJsonPath}.`,
    )
  }

  const entryPath = path.resolve(path.dirname(pkgJsonPath), binRel)
  if (!fs.existsSync(entryPath)) {
    throw new Error(
      `Resolved bin entrypoint "${entryPath}" for "${packageName}" does not exist.`,
    )
  }
  return entryPath
}

function listenEphemeralServer(host) {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.once("error", reject)
    server.listen(0, host, () => {
      const addr = server.address()
      const port = typeof addr === "object" && addr ? addr.port : 0
      if (port <= 0) {
        server.close(() => reject(new Error("Failed to bind ephemeral port.")))
        return
      }
      resolve({ server, port })
    })
  })
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) {
        reject(err)
        return
      }
      resolve()
    })
  })
}

export async function findDistinctFreePorts(count, host = "127.0.0.1") {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(
      `findDistinctFreePorts requires a non-negative integer count (got ${String(count)}).`,
    )
  }
  if (count === 0) {
    return []
  }

  const held = []
  try {
    for (let i = 0; i < count; i += 1) {
      held.push(await listenEphemeralServer(host))
    }
    return held.map((entry) => entry.port)
  } finally {
    await Promise.allSettled(held.map((entry) => closeServer(entry.server)))
  }
}

export async function createServerPlan(mode, docsDir, extraArgs) {
  const host = "127.0.0.1"
  const [port, inspectorPort] = await findDistinctFreePorts(
    mode === "dev" ? 1 : 2,
    host,
  )
  const common = {
    docsDir,
    bin: process.execPath,
    baseUrl: `http://${host}:${port}`,
    env: { ...process.env, NO_COLOR: "1" },
    extraArgs,
  }
  if (mode === "dev") {
    return {
      ...common,
      label: "react-router dev",
      logPrefix: "[dev-e2e]",
      serverArgs: [
        resolvePackageBinEntry("@react-router/dev", "react-router", docsDir),
        "dev",
        "--force",
        "--host",
        host,
        "--port",
        String(port),
        "--strictPort",
      ],
      defaultSpec: "tests/browser/dev-smoke.spec.ts",
    }
  }
  return {
    ...common,
    label: "wrangler dev",
    logPrefix: "[wrangler-e2e]",
    serverArgs: [
      resolvePackageBinEntry("wrangler", "wrangler", docsDir),
      "dev",
      "--local",
      "--ip",
      host,
      "--port",
      String(port),
      "--inspector-port",
      String(inspectorPort),
      "--show-interactive-dev-session=false",
      "--log-level",
      "error",
    ],
    env: { ...common.env, WRANGLER_SEND_METRICS: "false" },
    defaultSpec: "tests/browser/site-e2e.spec.ts",
    readyTimeoutMs: 30_000,
  }
}

export function isPortInUseError(error) {
  const message = error instanceof Error ? error.message : String(error)
  return (
    /EADDRINUSE/i.test(message) ||
    /port\s+\d+\s+is\s+already\s+in\s+use/i.test(message) ||
    /address\s+already\s+in\s+use/i.test(message)
  )
}

export async function runWithPortRetry(runAttempt, maxAttempts = 3) {
  let lastError
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await runAttempt(attempt)
    } catch (error) {
      lastError = error
      if (!isPortInUseError(error) || attempt >= maxAttempts) {
        throw error
      }
    }
  }
  throw lastError
}

export function buildVitestTestArgs(defaultSpec, extraArgs = []) {
  const normalized =
    extraArgs.length > 0 && extraArgs[0] === "--"
      ? extraArgs.slice(1)
      : [...extraArgs]

  let hasPositionalSpec = false
  for (let i = 0; i < normalized.length; i += 1) {
    const token = normalized[i]
    if (token === "--") {
      if (i + 1 < normalized.length) {
        hasPositionalSpec = true
      }
      break
    }
    if (token.startsWith("-")) {
      if (!token.includes("=") && VITEST_VALUE_FLAGS.has(token)) {
        const next = normalized[i + 1]
        if (
          next !== undefined &&
          !next.startsWith("-") &&
          !SPEC_PATH_HINT_RE.test(next)
        ) {
          i += 1
        }
      }
      continue
    }
    hasPositionalSpec = true
    break
  }

  return hasPositionalSpec ? normalized : [defaultSpec, ...normalized]
}

export function stopProcess(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      resolve()
      return
    }

    const sendSignal = (signal) =>
      signalProcessGroup(child, signal, { fallbackOnMissingGroup: true })

    const forceTimer = setTimeout(() => {
      sendSignal("SIGKILL")
    }, 2_000)
    forceTimer.unref()

    child.once("close", () => {
      clearTimeout(forceTimer)
      resolve()
    })
    sendSignal("SIGTERM")
  })
}

function sleepAbortable(ms, abortSignal) {
  if (ms <= 0 || abortSignal?.aborted) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      abortSignal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    abortSignal?.addEventListener("abort", onAbort, { once: true })
  })
}

export async function waitForServerReady(
  baseUrl,
  serverState,
  label,
  timeoutMs = 45_000,
) {
  const deadline = Date.now() + timeoutMs
  while (true) {
    if (serverState.aborted) {
      throw new Error(`${label} startup aborted by signal`)
    }
    if (serverState.spawnError) {
      throw new Error(
        `${label} failed to spawn: ${serverState.spawnError.message}`,
      )
    }
    if (serverState.exited) {
      throw new Error(
        `${label} exited prematurely with code ${String(serverState.exitCode)}:\n${serverState.stderr}`,
      )
    }

    const remainingMs = deadline - Date.now()
    if (remainingMs <= 0) {
      break
    }

    const timeoutSignal = AbortSignal.timeout(remainingMs)
    const signal = serverState.abortSignal
      ? AbortSignal.any([timeoutSignal, serverState.abortSignal])
      : timeoutSignal

    let res
    try {
      res = await fetch(baseUrl, { redirect: "manual", signal })
      if (serverState.aborted) {
        throw new Error(`${label} startup aborted by signal`)
      }
      if (Date.now() > deadline) {
        break
      }
      if (res.status >= 200 && res.status < 400) {
        return
      }
    } catch (error) {
      if (serverState.aborted) {
        throw new Error(`${label} startup aborted by signal`, { cause: error })
      }
      // Server not listening yet or attempt timed out.
    } finally {
      if (res && !res.bodyUsed) {
        await res.body?.cancel().catch(() => {})
      }
    }

    const pauseMs = Math.min(250, deadline - Date.now())
    if (pauseMs <= 0) {
      break
    }
    await sleepAbortable(pauseMs, serverState.abortSignal)
  }

  throw new Error(
    `Timed out waiting ${timeoutMs}ms for ${label} at ${baseUrl}:\n${serverState.stderr}`,
  )
}

export function runCommand(
  command,
  args,
  {
    cwd,
    env,
    detached = process.platform !== "win32",
    handleSignals = false,
    onSpawn,
  },
) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      detached,
      stdio: "inherit",
    })
    onSpawn?.(child)

    let signalTriggered = false
    const handleSignal = (signal) => {
      if (signalTriggered) {
        return
      }
      signalTriggered = true
      cleanupSignals()
      void stopProcess(child).finally(() => {
        process.exit(signal === "SIGINT" ? 130 : 143)
      })
    }
    const handleSigint = () => handleSignal("SIGINT")
    const handleSigterm = () => handleSignal("SIGTERM")
    const cleanupSignals = () => {
      if (handleSignals) {
        process.off("SIGINT", handleSigint)
        process.off("SIGTERM", handleSigterm)
      }
    }

    if (handleSignals) {
      process.on("SIGINT", handleSigint)
      process.on("SIGTERM", handleSigterm)
    }

    child.once("error", (error) => {
      cleanupSignals()
      reject(error)
    })
    child.once("close", (code, signal) => {
      cleanupSignals()
      if (typeof code === "number") {
        resolve(code)
      } else {
        resolve(signal ? 1 : 0)
      }
    })
  })
}

export async function runServerE2e({
  label,
  logPrefix,
  docsDir,
  bin,
  serverArgs,
  baseUrl,
  env,
  defaultSpec,
  extraArgs = [],
  readyTimeoutMs = 45_000,
}) {
  const vitestEntry = resolvePackageBinEntry("vitest", "vitest", docsDir)
  const abortController = new AbortController()

  const serverState = {
    aborted: false,
    abortSignal: abortController.signal,
    exited: false,
    exitCode: null,
    spawnError: null,
    stderr: "",
  }

  const serverChild = spawn(bin, serverArgs, {
    cwd: docsDir,
    env,
    detached: process.platform !== "win32",
    stdio: ["ignore", "ignore", "pipe"],
  })

  serverChild.once("error", (error) => {
    serverState.spawnError = error
    serverState.exited = true
  })
  serverChild.stderr?.on("data", (chunk) => {
    const combined = serverState.stderr + String(chunk)
    serverState.stderr =
      combined.length > MAX_STDERR_BYTES
        ? combined.slice(-MAX_STDERR_BYTES)
        : combined
  })
  serverChild.once("close", (code) => {
    serverState.exited = true
    serverState.exitCode = code
  })

  let activeTestChild = null
  let signalTriggered = false
  const handleSignal = (signal) => {
    if (signalTriggered) {
      return
    }
    signalTriggered = true
    serverState.aborted = true
    abortController.abort()
    process.off("SIGINT", handleSigint)
    process.off("SIGTERM", handleSigterm)
    void Promise.allSettled([
      stopProcess(activeTestChild),
      stopProcess(serverChild),
    ]).finally(() => {
      process.exit(signal === "SIGINT" ? 130 : 143)
    })
  }
  const handleSigint = () => handleSignal("SIGINT")
  const handleSigterm = () => handleSignal("SIGTERM")
  process.on("SIGINT", handleSigint)
  process.on("SIGTERM", handleSigterm)

  try {
    await waitForServerReady(baseUrl, serverState, label, readyTimeoutMs)
    console.log(`${logPrefix} Serving ${label} at ${baseUrl}`)
    const testArgs = buildVitestTestArgs(defaultSpec, extraArgs)
    return await runCommand(
      process.execPath,
      [vitestEntry, "run", "--config", "vitest.e2e.config.ts", ...testArgs],
      {
        cwd: docsDir,
        env: {
          ...env,
          E2E_BASE_URL: baseUrl,
        },
        onSpawn: (child) => {
          activeTestChild = child
        },
      },
    )
  } finally {
    process.off("SIGINT", handleSigint)
    process.off("SIGTERM", handleSigterm)
    await Promise.allSettled([
      stopProcess(activeTestChild),
      stopProcess(serverChild),
    ])
  }
}

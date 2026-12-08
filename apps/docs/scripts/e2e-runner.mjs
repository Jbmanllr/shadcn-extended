import { spawn } from "node:child_process"
import net from "node:net"
import path from "node:path"

const MAX_STDERR_BYTES = 64 * 1024

export function findFreePort(host = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.once("error", reject)
    server.listen(0, host, () => {
      const addr = server.address()
      const port = typeof addr === "object" && addr ? addr.port : 0
      server.close((closeErr) => {
        if (closeErr) {
          reject(closeErr)
          return
        }
        resolve(port)
      })
    })
  })
}

export function stopProcess(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      resolve()
      return
    }

    const sendSignal = (signal) => {
      if (child.pid) {
        try {
          process.kill(-child.pid, signal)
          return
        } catch {
          // Fall back to direct child kill when process-group signaling is unavailable.
        }
      }
      try {
        child.kill(signal)
      } catch {
        // Ignore already-exited child.
      }
    }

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

export async function waitForServerReady(
  baseUrl,
  serverState,
  label,
  timeoutMs = 45_000,
) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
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
    try {
      const res = await fetch(baseUrl, { redirect: "manual" })
      if (res.status >= 200 && res.status < 400) {
        return
      }
    } catch {
      // Server not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(
    `Timed out waiting ${timeoutMs}ms for ${label} at ${baseUrl}:\n${serverState.stderr}`,
  )
}

export function runCommand(command, args, { cwd, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: "inherit",
    })
    child.once("error", reject)
    child.once("close", (code, signal) => {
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
  const vitestBin = path.join(docsDir, "node_modules", ".bin", "vitest")

  const serverState = {
    aborted: false,
    exited: false,
    exitCode: null,
    spawnError: null,
    stderr: "",
  }

  const serverChild = spawn(bin, serverArgs, {
    cwd: docsDir,
    env,
    detached: true,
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

  let signalTriggered = false
  const handleSignal = (signal) => {
    if (signalTriggered) {
      return
    }
    signalTriggered = true
    serverState.aborted = true
    process.off("SIGINT", handleSigint)
    process.off("SIGTERM", handleSigterm)
    void stopProcess(serverChild).finally(() => {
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
    const testArgs = extraArgs.length > 0 ? extraArgs : [defaultSpec]
    return await runCommand(
      vitestBin,
      ["run", "--config", "vitest.e2e.config.ts", ...testArgs],
      {
        cwd: docsDir,
        env: {
          ...env,
          E2E_BASE_URL: baseUrl,
        },
      },
    )
  } finally {
    process.off("SIGINT", handleSigint)
    process.off("SIGTERM", handleSigterm)
    await stopProcess(serverChild)
  }
}

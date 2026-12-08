import { spawn } from "node:child_process"
import net from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")

function findFreePort(host = "127.0.0.1") {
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

async function waitForServerReady(baseUrl, devState, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (devState.exited) {
      throw new Error(
        `react-router dev exited prematurely with code ${String(devState.exitCode)}:\n${devState.stderr}`,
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
    `Timed out waiting ${timeoutMs}ms for react-router dev at ${baseUrl}:\n${devState.stderr}`,
  )
}

function stopProcess(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      resolve()
      return
    }
    const forceTimer = setTimeout(() => {
      try {
        if (child.pid) {
          process.kill(-child.pid, "SIGKILL")
        } else {
          child.kill("SIGKILL")
        }
      } catch {
        // Ignore already-exited child.
      }
    }, 2_000)
    forceTimer.unref()

    child.once("close", () => {
      clearTimeout(forceTimer)
      resolve()
    })
    try {
      if (child.pid) {
        process.kill(-child.pid, "SIGTERM")
      } else {
        child.kill("SIGTERM")
      }
    } catch {
      clearTimeout(forceTimer)
      resolve()
    }
  })
}

function runCommand(command, args, { cwd, env }) {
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

async function main() {
  const prepareExitCode = await runCommand(
    process.execPath,
    [path.join(SCRIPT_DIR, "prepare-registry.mjs")],
    {
      cwd: DOCS_DIR,
      env: process.env,
    },
  )
  if (prepareExitCode !== 0) {
    process.exitCode = prepareExitCode
    return
  }

  const port = await findFreePort("127.0.0.1")
  const baseUrl = `http://127.0.0.1:${port}`

  const reactRouterBin = path.join(
    DOCS_DIR,
    "node_modules",
    ".bin",
    "react-router",
  )
  const vitestBin = path.join(DOCS_DIR, "node_modules", ".bin", "vitest")

  const childEnv = {
    ...process.env,
    NO_COLOR: "1",
  }

  const MAX_STDERR_BYTES = 64 * 1024
  const devState = {
    exited: false,
    exitCode: null,
    stderr: "",
  }

  const devChild = spawn(
    reactRouterBin,
    ["dev", "--host", "127.0.0.1", "--port", String(port)],
    {
      cwd: DOCS_DIR,
      env: childEnv,
      detached: true,
      stdio: ["ignore", "ignore", "pipe"],
    },
  )

  devChild.stderr?.on("data", (chunk) => {
    const combined = devState.stderr + String(chunk)
    devState.stderr =
      combined.length > MAX_STDERR_BYTES
        ? combined.slice(-MAX_STDERR_BYTES)
        : combined
  })
  devChild.once("close", (code) => {
    devState.exited = true
    devState.exitCode = code
  })

  try {
    await waitForServerReady(baseUrl, devState)
    console.log(`[dev-e2e] Serving react-router dev at ${baseUrl}`)
    const extraArgs = process.argv.slice(2)
    const testArgs =
      extraArgs.length > 0 ? extraArgs : ["tests/browser/dev-smoke.spec.ts"]
    const exitCode = await runCommand(
      vitestBin,
      ["run", "--config", "vitest.e2e.config.ts", ...testArgs],
      {
        cwd: DOCS_DIR,
        env: {
          ...childEnv,
          E2E_BASE_URL: baseUrl,
        },
      },
    )
    process.exitCode = exitCode
  } finally {
    await stopProcess(devChild)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})

import { spawn } from "node:child_process"
import fs from "node:fs"
import net from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")
export const CLIENT_INDEX_PATH = path.join(
  DOCS_DIR,
  "build",
  "client",
  "index.html",
)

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

async function waitForServerReady(baseUrl, wranglerState, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (wranglerState.exited) {
      throw new Error(
        `wrangler dev exited prematurely with code ${String(wranglerState.exitCode)}:\n${wranglerState.stderr}`,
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
    `Timed out waiting ${timeoutMs}ms for wrangler dev at ${baseUrl}:\n${wranglerState.stderr}`,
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
        child.kill("SIGKILL")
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
      child.kill("SIGTERM")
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
  if (!fs.existsSync(CLIENT_INDEX_PATH)) {
    console.error(
      `[wrangler-e2e] Missing built static site at ${CLIENT_INDEX_PATH}. Run "pnpm build" first.`,
    )
    process.exitCode = 1
    return
  }

  const port = await findFreePort("127.0.0.1")
  const inspectorPort = await findFreePort("127.0.0.1")
  const baseUrl = `http://127.0.0.1:${port}`

  const wranglerBin = path.join(DOCS_DIR, "node_modules", ".bin", "wrangler")
  const vitestBin = path.join(DOCS_DIR, "node_modules", ".bin", "vitest")

  const childEnv = {
    ...process.env,
    WRANGLER_SEND_METRICS: "false",
    NO_COLOR: "1",
  }

  const MAX_STDERR_BYTES = 64 * 1024
  const wranglerState = {
    exited: false,
    exitCode: null,
    stderr: "",
  }

  const wranglerChild = spawn(
    wranglerBin,
    [
      "dev",
      "--local",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--inspector-port",
      String(inspectorPort),
      "--show-interactive-dev-session=false",
      "--log-level",
      "error",
    ],
    {
      cwd: DOCS_DIR,
      env: childEnv,
      stdio: ["ignore", "ignore", "pipe"],
    },
  )

  wranglerChild.stderr?.on("data", (chunk) => {
    const combined = wranglerState.stderr + String(chunk)
    wranglerState.stderr =
      combined.length > MAX_STDERR_BYTES
        ? combined.slice(-MAX_STDERR_BYTES)
        : combined
  })
  wranglerChild.once("close", (code) => {
    wranglerState.exited = true
    wranglerState.exitCode = code
  })

  try {
    await waitForServerReady(baseUrl, wranglerState)
    console.log(`[wrangler-e2e] Serving static build at ${baseUrl}`)
    const extraArgs = process.argv.slice(2)
    const testArgs =
      extraArgs.length > 0 ? extraArgs : ["tests/browser/site-e2e.spec.ts"]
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
    await stopProcess(wranglerChild)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})

import { execFileSync, spawn } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { signalProcessGroup } from "./lib/process-group.mjs"

const DEFAULT_POLL_INTERVAL_MS = 200
const STALE_CORRUPT_GRACE_MS = 5_000
const RECLAIM_STALE_MS = 2_000
const GIT_REPO_ENV_VARS = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_PREFIX",
]

function stripGitRepoEnv(env = process.env) {
  const sanitized = { ...env }
  for (const key of GIT_REPO_ENV_VARS) {
    delete sanitized[key]
  }
  return sanitized
}

function safeRealpath(targetPath) {
  const resolved = path.resolve(targetPath)
  try {
    return fs.realpathSync(resolved)
  } catch {
    return resolved
  }
}

export function parseHeavyLockArgs(argv) {
  let checkChromium = false
  let checkWebkit = false
  let commandIndex = -1

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--") {
      commandIndex = i + 1
      break
    }
    if (arg === "--check-chromium") {
      checkChromium = true
      continue
    }
    if (arg === "--check-webkit") {
      checkWebkit = true
      continue
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown option for with-heavy-lock: ${arg}`)
    }
    commandIndex = i
    break
  }

  if (commandIndex < 0 || commandIndex >= argv.length) {
    throw new Error(
      "Missing command. Usage: node scripts/with-heavy-lock.mjs [--check-chromium] [--check-webkit] [--] <command> [args...]",
    )
  }

  const command = argv[commandIndex]
  const rawArgs = argv.slice(commandIndex + 1)
  // `pnpm test:browser -- <file>` forwards a literal `--` after `vitest run --project browser`,
  // which causes Vitest's CLI parser (`cac`) to ignore trailing file filters and run every suite.
  const args =
    path.basename(command) === "vitest"
      ? rawArgs.filter((arg) => arg !== "--")
      : rawArgs

  return {
    checkChromium,
    checkWebkit,
    command,
    args,
  }
}

export function buildChildEnv(env = process.env, cwd = process.cwd()) {
  const scriptRepoBin = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "node_modules",
    ".bin",
  )
  const cwdBin = path.resolve(cwd, "node_modules", ".bin")
  const candidateBins = [cwdBin, scriptRepoBin].filter(
    (dir, index, list) => list.indexOf(dir) === index && fs.existsSync(dir),
  )
  if (candidateBins.length === 0) {
    return env
  }
  const existingPath = env.PATH ?? ""
  const existingParts = existingPath.split(path.delimiter).filter(Boolean)
  const remainingParts = existingParts.filter(
    (dir) => !candidateBins.includes(dir),
  )
  const nextPath = [...candidateBins, ...remainingParts].join(path.delimiter)
  if (nextPath === existingPath) {
    return env
  }
  return {
    ...env,
    PATH: nextPath,
  }
}

function isCiEnvironment(env = process.env) {
  return env.CI === "true" || env.CI === "1"
}

function formatHighHostLoadAdvisory(
  loadAvg1m = os.loadavg()[0] ?? 0,
  cpuCount = os.cpus().length,
) {
  const safeCpuCount = Math.max(1, cpuCount)
  if (!Number.isFinite(loadAvg1m) || loadAvg1m <= safeCpuCount * 2) {
    return null
  }
  const coreLabel = safeCpuCount === 1 ? "core" : "cores"
  return `[with-heavy-lock] High host load (${loadAvg1m.toFixed(2)} on ${safeCpuCount} ${coreLabel}); timings may be elevated.`
}

function resolveRepoIdentity(cwd = process.cwd()) {
  try {
    const gitCommonDir = execFileSync(
      "git",
      ["rev-parse", "--git-common-dir"],
      {
        cwd,
        encoding: "utf8",
        env: stripGitRepoEnv(),
        stdio: ["ignore", "pipe", "ignore"],
      },
    ).trim()

    if (gitCommonDir.length > 0) {
      return safeRealpath(path.resolve(cwd, gitCommonDir))
    }
  } catch {
    // Non-git directories fall back to canonical cwd below.
  }

  return safeRealpath(cwd)
}

export function resolveLockFilePath(cwd = process.cwd(), tmpDir = os.tmpdir()) {
  const identity = resolveRepoIdentity(cwd)
  const hash = crypto
    .createHash("sha256")
    .update(identity)
    .digest("hex")
    .slice(0, 16)
  return path.join(tmpDir, `shadcn-extended-heavy-${hash}.lock`)
}

export function getProcessStartTime(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || process.platform === "win32") {
    return null
  }
  try {
    const out = execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
    return out.length > 0 ? out : null
  } catch {
    return null
  }
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false
  }
  try {
    process.kill(pid, 0)
    return true
  } catch {
    // Both ESRCH (dead) and EPERM (owned by another user, e.g. recycled PID)
    // mean this user's lock wrapper process is no longer live.
    return false
  }
}

function readLockOwner(lockFile) {
  try {
    const raw = fs.readFileSync(lockFile, "utf8")
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      typeof parsed === "object" &&
      Number.isInteger(parsed.pid) &&
      parsed.pid > 0
    ) {
      return {
        pid: parsed.pid,
        startTime: typeof parsed.startTime === "string" ? parsed.startTime : "",
        token: typeof parsed.token === "string" ? parsed.token : "",
        command: typeof parsed.command === "string" ? parsed.command : "",
        createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : "",
      }
    }
    return null
  } catch {
    return null
  }
}

function isLockOwnerAlive(owner) {
  if (!owner || !isProcessAlive(owner.pid)) {
    return false
  }
  if (owner.startTime.length > 0 && process.platform !== "win32") {
    const currentStartTime = getProcessStartTime(owner.pid)
    if (currentStartTime === null || currentStartTime !== owner.startTime) {
      return false
    }
  }
  return true
}

function isStale(lockFile, corruptGraceMs) {
  const owner = readLockOwner(lockFile)
  if (owner) {
    return !isLockOwnerAlive(owner)
  }

  try {
    const stat = fs.statSync(lockFile)
    return Date.now() - stat.mtimeMs > corruptGraceMs
  } catch {
    return false
  }
}

function tryRemoveDeadFile(filePath, stalePredicate, suffixToken) {
  const movedPath = `${filePath}.dead.${process.pid}.${suffixToken}`
  try {
    fs.renameSync(filePath, movedPath)
  } catch {
    return false
  }
  if (stalePredicate(movedPath)) {
    fs.rmSync(movedPath, { force: true })
    return true
  }
  // Defensive restore if a live owner raced onto filePath before rename.
  try {
    if (!fs.existsSync(filePath)) {
      fs.renameSync(movedPath, filePath)
    } else {
      fs.rmSync(movedPath, { force: true })
    }
  } catch {
    fs.rmSync(movedPath, { force: true })
  }
  return false
}

export function isLockStale(lockFile) {
  return isStale(lockFile, STALE_CORRUPT_GRACE_MS)
}

function isReclaimSidecarStale(sidecarPath) {
  return isStale(sidecarPath, RECLAIM_STALE_MS)
}

function createLock(lockFile, command) {
  const token = crypto.randomBytes(8).toString("hex")
  const payload = `${JSON.stringify({
    pid: process.pid,
    startTime: getProcessStartTime(process.pid) ?? "",
    token,
    command,
    createdAt: new Date().toISOString(),
  })}\n`

  function tryAcquire() {
    let fd
    try {
      fd = fs.openSync(lockFile, "wx")
    } catch (error) {
      if (error?.code === "EEXIST") return false
      throw error
    }

    const errors = []
    try {
      if (fs.writeSync(fd, payload) !== Buffer.byteLength(payload)) {
        throw new Error(`Incomplete write to ${lockFile}`)
      }
    } catch (error) {
      errors.push(error)
      // A partial record has no usable token. Only remove the file we opened.
      try {
        const opened = fs.fstatSync(fd)
        const current = fs.statSync(lockFile, { throwIfNoEntry: false })
        if (opened.dev === current?.dev && opened.ino === current.ino) {
          fs.rmSync(lockFile, { force: true })
        }
      } catch (cleanupError) {
        errors.push(cleanupError)
      }
    }
    try {
      fs.closeSync(fd)
    } catch (error) {
      errors.push(error)
      release()
    }
    if (errors.length > 1)
      throw new AggregateError(errors, `Could not initialize ${lockFile}`)
    if (errors.length) throw errors[0]
    return true
  }

  let released = false
  function release() {
    if (released) return
    released = true
    const owner = readLockOwner(lockFile)
    if (owner?.pid === process.pid && owner.token === token) {
      fs.rmSync(lockFile, { force: true })
    }
  }

  return { token, tryAcquire, release }
}

export function tryReclaimStaleLock(lockFile) {
  const reclaimFile = `${lockFile}.reclaim`
  const sidecar = createLock(reclaimFile)
  let acquired
  try {
    acquired = sidecar.tryAcquire()
  } catch {
    return false
  }
  if (!acquired) {
    if (isReclaimSidecarStale(reclaimFile)) {
      tryRemoveDeadFile(reclaimFile, isReclaimSidecarStale, sidecar.token)
    }
    return false
  }

  try {
    if (!fs.existsSync(lockFile)) return true
    return (
      isLockStale(lockFile) &&
      tryRemoveDeadFile(lockFile, isLockStale, sidecar.token)
    )
  } finally {
    sidecar.release()
  }
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve()
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

async function acquireHeavyLock(
  lockFile,
  {
    command = "",
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
    signal,
    onWait,
  } = {},
) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true })
  const lock = createLock(lockFile, command)
  let loggedWait = false

  while (!signal?.aborted) {
    if (lock.tryAcquire()) return lock
    if (isLockStale(lockFile) && tryReclaimStaleLock(lockFile)) continue

    if (!loggedWait) {
      loggedWait = true
      onWait?.(readLockOwner(lockFile))
    }

    await sleep(pollIntervalMs, signal)
  }

  return null
}

async function checkPlaywrightBrowserInstalled(browserKey, displayName) {
  try {
    const playwright = await import("playwright")
    const browserType = playwright[browserKey]
    const executablePath = browserType?.executablePath?.()
    if (typeof executablePath === "string" && fs.existsSync(executablePath)) {
      return { ok: true, executablePath }
    }
    return {
      ok: false,
      executablePath: executablePath ?? "",
      message:
        `error: Playwright ${displayName} browser binary not found${executablePath ? ` at ${executablePath}` : ""}.\n` +
        `Run: pnpm exec playwright install ${browserKey}`,
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      executablePath: "",
      message:
        `error: Unable to verify Playwright ${displayName} installation (${detail}).\n` +
        `Run: pnpm exec playwright install ${browserKey}`,
    }
  }
}

function signalExitCode(signal) {
  const num = os.constants.signals[signal]
  return typeof num === "number" ? 128 + num : 1
}

function runChild(command, args, env, onChildSpawn) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env,
      detached: process.platform !== "win32",
    })

    onChildSpawn(child)

    child.once("error", (error) => {
      const code =
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT"
          ? 127
          : 1
      console.error(
        `error: Failed to spawn "${command}": ${error instanceof Error ? error.message : String(error)}`,
      )
      resolve(code)
    })

    child.once("close", (code, signal) => {
      if (typeof code === "number") {
        resolve(code)
        return
      }
      if (signal) {
        resolve(signalExitCode(signal))
        return
      }
      resolve(1)
    })
  })
}

async function main() {
  let parsed
  try {
    parsed = parseHeavyLockArgs(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(2)
  }

  if (parsed.checkChromium) {
    const chromiumCheck = await checkPlaywrightBrowserInstalled(
      "chromium",
      "Chromium",
    )
    if (!chromiumCheck.ok) {
      console.error(chromiumCheck.message)
      process.exit(1)
    }
  }

  if (parsed.checkWebkit) {
    const webkitCheck = await checkPlaywrightBrowserInstalled(
      "webkit",
      "WebKit",
    )
    if (!webkitCheck.ok) {
      console.error(webkitCheck.message)
      process.exit(1)
    }
  }

  const commandLabel = [parsed.command, ...parsed.args].join(" ")
  const abortController = new AbortController()
  let activeChild = null
  let terminatingSignal = null
  let lockHandle = null

  const releaseLock = () => {
    lockHandle?.release()
  }

  let killEscalationTimer = null

  const onSignal = (signal) => {
    terminatingSignal = signal
    abortController.abort()
    if (activeChild) {
      signalProcessGroup(activeChild, signal)
      if (killEscalationTimer === null) {
        killEscalationTimer = setTimeout(() => {
          signalProcessGroup(activeChild, "SIGKILL")
        }, 5_000)
        killEscalationTimer.unref()
      }
    }
  }

  process.on("SIGINT", onSignal)
  process.on("SIGTERM", onSignal)
  process.on("exit", releaseLock)

  try {
    if (!isCiEnvironment(process.env)) {
      const lockFile = resolveLockFilePath(process.cwd())
      lockHandle = await acquireHeavyLock(lockFile, {
        command: commandLabel,
        signal: abortController.signal,
        onWait: (owner) => {
          const holder = owner ? `pid ${owner.pid}` : "another process"
          console.error(
            `[with-heavy-lock] Waiting for heavy suite lock (${lockFile}, held by ${holder})...`,
          )
        },
      })

      if (!lockHandle) {
        process.exitCode = terminatingSignal
          ? signalExitCode(terminatingSignal)
          : 1
        return
      }

      const loadAdvisory = formatHighHostLoadAdvisory()
      if (loadAdvisory) {
        console.error(loadAdvisory)
      }
    }

    const exitCode = await runChild(
      parsed.command,
      parsed.args,
      buildChildEnv(process.env, process.cwd()),
      (child) => {
        activeChild = child
      },
    )
    process.exitCode = exitCode
  } finally {
    if (killEscalationTimer !== null) {
      clearTimeout(killEscalationTimer)
      killEscalationTimer = null
    }
    if (terminatingSignal !== null && activeChild) {
      signalProcessGroup(activeChild, "SIGKILL")
    }
    releaseLock()
    process.off("SIGINT", onSignal)
    process.off("SIGTERM", onSignal)
    process.off("exit", releaseLock)
  }
}

const currentFilePath = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === currentFilePath) {
  await main()
}

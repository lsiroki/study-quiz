#!/usr/bin/env node
// Starts and stops the app of this workspace in the background, for agents and demos.
//
//   node scripts/app.mjs start [dev|preview]   start it; prints its address when it is up
//   node scripts/app.mjs stop                  stop it; does nothing when none runs
//
// `dev` (the default) is Vite's dev server with hot reload; `preview` builds the app and serves
// the production build, with the service worker, so it installs and opens offline. Either takes
// a free port. The address goes to `.app/url`, the log to `.app/log`, the process ID to `.app/pid`.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dir = join(root, '.app')
const pidFile = join(dir, 'pid')
const urlFile = join(dir, 'url')
const logFile = join(dir, 'log')

const [command, mode = 'dev'] = process.argv.slice(2)

if (command === 'start') await start(mode)
else if (command === 'stop') stop()
else {
  console.error('Usage: node scripts/app.mjs start [dev|preview] | stop')
  process.exit(2)
}

async function start(mode) {
  if (mode !== 'dev' && mode !== 'preview') throw new Error(`Unknown mode: ${mode}`)
  stop()
  mkdirSync(dir, { recursive: true })
  const vite = join(root, 'node_modules', '.bin', 'vite')
  // --port 5173 is only a start: Vite takes the next free port when it is in use.
  const args = mode === 'dev' ? ['--port', '5173', '--host', 'localhost'] : ['preview', '--port', '4173', '--host', 'localhost']
  const script =
    mode === 'preview'
      ? `"${vite}" build && exec "${vite}" ${args.join(' ')}`
      : `exec "${vite}" ${args.join(' ')}`
  const log = openSync(logFile, 'w')
  const child = spawn('sh', ['-c', script], { cwd: root, detached: true, stdio: ['ignore', log, log] })
  child.unref()
  writeFileSync(pidFile, String(child.pid))

  const deadline = Date.now() + 120_000
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 300))
    const text = readFileSync(logFile, 'utf8')
    const match = /Local:\s+(\S+)/.exec(text.replace(/\x1b\[[0-9;]*m/g, ''))
    if (match) {
      writeFileSync(urlFile, match[1])
      console.log(match[1])
      return
    }
    if (!isRunning(child.pid)) break
  }
  console.error(`The app did not start; see ${logFile}:\n${readFileSync(logFile, 'utf8')}`)
  stop()
  process.exit(1)
}

function stop() {
  if (!existsSync(pidFile)) return
  const pid = Number(readFileSync(pidFile, 'utf8'))
  if (pid > 0 && isRunning(pid)) {
    try {
      process.kill(-pid, 'SIGTERM') // the whole process group: sh and Vite
    } catch {
      process.kill(pid, 'SIGTERM')
    }
  }
  rmSync(pidFile, { force: true })
  rmSync(urlFile, { force: true })
}

function isRunning(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

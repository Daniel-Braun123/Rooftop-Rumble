import { spawn, spawnSync } from 'node:child_process'
import { existsSync, statSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
function modified(path) {
  if (!existsSync(path)) return 0
  const stat = statSync(path)
  if (!stat.isDirectory()) return stat.mtimeMs
  return Math.max(stat.mtimeMs, ...readdirSync(path).map((f) => modified(path + '/' + f)))
}
const built = modified('dist/index.html')
const inputs = ['src', 'index.html', 'public', 'package-lock.json', 'vite.config.ts', 'tsconfig.json']
if (!built || inputs.some((p) => modified(p) > built)) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], { stdio: 'inherit' })
  if (result.status !== 0) process.exit(1)
}
const stamp = Math.floor(Math.max(modified('dist/index.html'), modified('server.ts')))
let port = Number(process.env.PORT || 5188)
function address() {
  return 'http://localhost:' + port
}
function open() {
  spawn('explorer.exe', [address()], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
}
async function running() {
  try {
    const response = await fetch(address() + '/version', { signal: AbortSignal.timeout(1200) })
    return (await response.text()) === 'Rooftop Rumble ' + stamp
  } catch {
    return false
  }
}
const desktop = process.argv.includes('--open')
if (desktop) {
  for (let n = 0; n < 40; n++, port++) {
    if (await running()) {
      open()
      process.exit(0)
    }
    const free = await new Promise((resolve) => {
      const probe = createServer()
      probe.once('error', () => resolve(false))
      probe.listen(port, '0.0.0.0', () => probe.close(() => resolve(true)))
    })
    if (free) break
    console.log('Port ' + port + ' belegt oder ältere Version aktiv. Nächsten Port prüfen …')
  }
}
const server = spawn(process.execPath, ['--experimental-strip-types', 'server.ts'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: String(port) },
})
server.on('exit', (code) => process.exit(code ?? 0))
if (desktop) {
  for (let i = 0; i < 80; i++) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    if (await running()) {
      open()
      break
    }
  }
}

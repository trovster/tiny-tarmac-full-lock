// Regenerates the artwork from src/ui/logo.ts and the running game: node scripts/artwork.mjs (npm run artwork).
// Needs Chrome or Playwright's headless Chromium, and a graphics card or a little patience. It starts its own dev server. See docs/artwork.md.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'
import { ICON, LOGO } from '../src/ui/logo.ts'

const ROOT = resolve(import.meta.dirname, '..')
const OUT = join(ROOT, 'public/assets')
const BG = '#4a2616'
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
for (const d of [join(OUT, 'ui'), join(OUT, 'img'), join(ROOT, 'brand')]) mkdirSync(d, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'artwork-'))
const chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
const done = (code = 0) => { chrome.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true, maxRetries: 4 }); process.exit(code) }
for (let t = 0; !existsSync(join(profile, 'DevToolsActivePort')) || !readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').includes('\n'); t++) {
  if (t > 100) throw new Error('Chrome did not start')
  await new Promise(r => setTimeout(r, 100))
}
const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data)
  if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const run = async (expression) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}
const shot = async (file, format = 'png', quality) => writeFileSync(resolve(OUT, file), Buffer.from((await send('Page.captureScreenshot', { format, quality, fromSurface: true })).data, 'base64'))
const page = async (html, width, height, transparent = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {})
  const file = join(profile, 'page.html') // a scene is too big for a data: address
  writeFileSync(file, '<!doctype html><meta charset="utf-8">' + html)
  await send('Page.navigate', { url: 'file://' + file })
  await sleep(500)
  await run('document.fonts.ready.then(() => 1)'); await sleep(200)
}
await send('Runtime.enable'); await send('Page.enable')
const face = `@font-face{font-family:Barlow;font-weight:900;font-style:italic;src:url(data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules/@fontsource/barlow/files/barlow-latin-900-italic.woff2')).toString('base64')})}`

// 1. Icons: a sliding bike and the flag, on the brand background, square and full-bleed (iOS and Android apply their own corner masks).
for (const [file, size, fill] of [['favicon-32', 32, 1], ['apple-touch-icon', 180, 0.86], ['icon-192', 192, 0.86], ['icon-512', 512, 0.86]]) {
  await page(`<body style="margin:0;background:${BG};display:grid;place-items:center;height:100vh"><svg style="width:${fill * 100}%" viewBox="-54 -44 332 292">${ICON}</svg>`, size, size)
  await shot(`ui/${file}.png`)
}
// 2. Logo: the title lockup, on its own and transparent.
await page(`<style>${face}body{margin:0}svg{display:block;width:100vw}</style>${LOGO}`, 1500, 942, true)
await shot('ui/logo.webp', 'webp', 90)
// 3. The game itself, posed: six bikes sliding round the first bend of The Big Bowl, on the last lap. On its own, then as the social card with the logo over it.
const server = await createServer({ root: ROOT, logLevel: 'warn', server: { port: 0, hmr: false } })
await server.listen()
const TRACK = 5, BEND = 0
// Each bike: metres past the middle of the bend, metres to the right of the middle of the track, how far its tail is out, and how dirty it is.
const BIKES = [[0, 0, -3.4, 0.8, 0.5], [1, 3.6, 0.4, 0.72, 0.4], [2, -5, 0.4, 0.76, 0.6], [3, -1, 4, 0.66, 0.35], [4, -7, -4, 0.6, 0.7], [5, -9.5, 3.6, 0.5, 0.4]]
const capture = async (file, format, width, height, logo, view) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `http://localhost:${server.httpServer.address().port}/` })
  for (let t = 0; !(await run('!!window.game && !document.getElementById("splash")')); t++) { if (t > 80) throw new Error('The game did not load'); await sleep(250) }
  await run(`(async () => {
    game.hold(); game.ui.choice.track = ${TRACK}; game.ui.choice.bike = 0; game.start(); game.hold(); game.ui.root.style.display = 'none'
    const { race, view } = game, { track } = race, bend = track.bends[${BEND}], mid = (bend.from + bend.to) / 2
    race.auto = true; while (race.player.laps.length < 4) race.step(1 / 120) // so that the track looks used
    game.venue.surface.show(race.dirt, true); game.venue.tapes(1)
    for (const [i, along, d, tail, mud] of ${JSON.stringify(BIKES)}) {
      const { bike } = race.racers[i]
      bike.reset(mid + along, d); bike.yaw += tail; bike.v = 24; bike.steer = 1; bike.throttle = 1; bike.slide = 1; bike.slip = tail; bike.locked = true; bike.mud = mud; bike.settle?.()
      if (!i) bike.charge = 1
    }
    // The last half second of dirt, thrown up from where each bike just was.
    const { focus } = view, front = race.player.bike
    focus.set(front.x, 0, front.z)
    for (let k = 24; k >= 0; k--) {
      race.racers.forEach(({ bike }) => {
        const { x, z } = bike, back = k * 0.3
        bike.x -= Math.sin(bike.way) * back; bike.z -= Math.cos(bike.way) * back
        game.roost(bike, 1 / 45); bike.x = x; bike.z = z
      })
      game.puffs.update(1 / 60)
    }
    for (let k = 0; k < 60; k++) race.racers.forEach((r, i) => game.bikes[i].update(r.bike, 1 / 60, 1))
    game.venue.update(1.3); game.ratio = 2
    const { aside, lower, yaw, away } = ${JSON.stringify(view)}, { bike } = race.player
    view.update = function () {
      const back = Math.sin(0.72) * away, wide = away * 0.728 * this.camera.aspect * aside
      this.focus.set(bike.x + Math.cos(yaw) * wide + Math.sin(yaw) * lower, 0, bike.z - Math.sin(yaw) * wide + Math.cos(yaw) * lower)
      this.reach = away * 1.1
      this.camera.position.set(this.focus.x - Math.sin(yaw) * back, Math.cos(0.72) * away, this.focus.z - Math.cos(yaw) * back); this.camera.lookAt(this.focus)
    }
    game.resize()
    ${logo ? `const el = document.createElement('div'); el.innerHTML = ${JSON.stringify(LOGO)}; el.style.cssText = 'position:absolute;left:3.5%;top:50%;translate:0 -50%;width:50%;filter:drop-shadow(0 8px 0 #0004)'; document.getElementById('app').append(el)` : ''}
  })()`)
  await sleep(300); await shot(file, format, 88)
}
await capture(join(ROOT, 'brand/artwork.webp'), 'webp', 2400, 1200, false, { aside: 0.27, lower: 1.5, yaw: -0.4, away: 22 })
await capture('img/og-image.jpg', 'jpeg', 1200, 630, true, { aside: 0.31, lower: 1.5, yaw: -0.4, away: 22 })
await server.close(); ws.close()
done()

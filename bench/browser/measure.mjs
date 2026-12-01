// The browser side of the performance baseline (#367): opens each test graph
// in a Chromium driven over the DevTools protocol, headless or in a visible
// window (--window headed), replays its
// gesture, and reports what the page achieved: frame rate and frame
// intervals, the app's own evaluation and render measures (the performance
// monitor, #326), long animation frames, autosave writes, SVG nodes and heap.
// Node 22 or later, no dependency.
//
//   npm run build && npx vite preview --port 4173 --strictPort &
//   node bench/browser/measure.mjs --url http://localhost:4173/gamut/ [--browser /path/to/chromium]
//     [--graphs name,name] [--seconds 3] [--dir bench/graphs] [--set n=30;t=0.5] [--json out.json]
//     [--profile directory] [--gesture graph=drag:row,graph=slider:row,graph=pan,graph=zoom,graph=anchor:row]
//     [--window headless|headed] [--input paced|stream] [--allocation off|sampled]
//
// --input stream sends the moves of a drag at 60 Hz without waiting for each
// to be handled, as a mouse does; paced waits. Every drag reports its input
// to frame: from each pointer move to the frame painted after the change it
// caused (PAC-006). --allocation sampled records a heap profile of the
// gesture, collected objects included, and reports the megabytes allocated
// per update (PAC-009); it slows the gesture, so measure timings without it.
//
// A gesture lasts at least --seconds, and until it has made 30 changes, the
// window the monitor averages over (at most 60 s). A drag sends a pointer
// move every 16.7 ms, as a 60 Hz mouse does; a slider plays its animation; a
// keystroke gesture retypes the first coefficient of its row, one character
// per painted frame. A pan drags the canvas background, a zoom turns the
// wheel in and out, and an anchor gesture sweeps the base of a vector across
// the canvas (#382); these three last --seconds, since they need not change
// the document.
//
// --profile writes a CPU profile of each gesture (<graph>.cpuprofile), to open
// in the browser's DevTools; build with `npx vite build --minify false` first
// so that it names the application's functions.
//
// --dir measures the graphs of another directory, such as graphs kept out of
// the repository; their gesture is the one --gesture names for them, or else
// the first slider's playback. Every run starts a fresh browser profile and
// deletes it, so nothing of it outlives the run.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, platform, release, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { coefficientRange, gestureContinues, parseOptions, percentile, round, summarize } from './measurement.mjs'

const ACTIVE_DOCUMENT_KEY = 'multivector.document.active.v1'
const VIEWPORT = { width: 1600, height: 1000 }

const DEFAULTS = {
  url: 'http://localhost:4173/gamut/',
  browser: process.env.CHROME_PATH ?? '/opt/helium/helium',
  graphs: null,
  seconds: '3',
  dir: fileURLToPath(new URL('../graphs/', import.meta.url)),
  set: '',
  json: null,
  profile: null,
  gesture: '',
  // headless, or headed: a visible window, as the acceptance figures of 0.5.0 require (#397).
  window: 'headless',
  // paced: a drag waits for each move to be handled; stream: it sends moves at 60 Hz without waiting, as a mouse does.
  input: 'paced',
  // sampled: a heap profile of the gesture, collected objects included, gives the allocation per update (PAC-009).
  allocation: 'off',
}

/** A minimal DevTools protocol session over one page target. */
async function connect(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(`${message.error.message} ${message.error.data ?? ''}`))
      else resolve(message.result)
    } else if (message.method) {
      for (const listener of listeners.get(message.method) ?? []) listener(message.params)
    }
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  /** A promise of the next event of this kind: take it before sending what causes the event. */
  const once = (method) => new Promise((resolve) => {
    const listener = (params) => {
      listeners.get(method).delete(listener)
      resolve(params)
    }
    if (!listeners.has(method)) listeners.set(method, new Set())
    listeners.get(method).add(listener)
  })
  /** Evaluates an expression in the page and returns its value, awaiting a promise. */
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(`Page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`)
    return result.value
  }
  /** Calls the listener on every event of this kind. */
  const on = (method, listener) => {
    if (!listeners.has(method)) listeners.set(method, new Set())
    listeners.get(method).add(listener)
  }
  return { send, once, on, evaluate, close: () => socket.close() }
}

async function launch(browser, window) {
  if (!existsSync(browser)) throw new Error(`No browser at ${browser}: pass --browser or set CHROME_PATH to a Chromium.`)
  if (window !== 'headless' && window !== 'headed') throw new Error(`--window is headless or headed, not ${window}`)
  const profile = mkdtempSync(join(tmpdir(), 'gamut-bench-'))
  // A headed window is never throttled as hidden or occluded, which would cap
  // its frames at one per second, and runs under X11, where a background
  // window still receives synthetic input. Keep the real mouse off it.
  const display = window === 'headless' ? ['--headless=new'] : [
    '--ozone-platform=x11',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ]
  const child = spawn(browser, [
    ...display,
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
    '--enable-precise-memory-info',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const exited = new Promise((resolve) => child.once('exit', resolve))
  const close = async () => {
    // A browser that has already exited, such as after a crash, is not waited for.
    if (child.exitCode === null && child.signalCode === null) {
      child.kill()
      await exited
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let output = ''
      const timer = setTimeout(() => reject(new Error(`No DevTools endpoint from ${browser}:\n${output}`)), 15_000)
      child.stderr.on('data', (chunk) => {
        output += chunk
        const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(output)
        if (match) {
          clearTimeout(timer)
          resolve(new URL(match[1]))
        }
      })
      child.once('exit', (code) => reject(new Error(`${browser} exited with ${code}:\n${output}`)))
    })
    const targets = await (await fetch(`http://${endpoint.host}/json/list`)).json()
    const page = targets.find((target) => target.type === 'page')
    const version = await (await fetch(`http://${endpoint.host}/json/version`)).json()
    return { version: version.Browser, page: await connect(page.webSocketDebuggerUrl), close }
  } catch (error) {
    await close()
    throw error
  }
}

// Installed in the page before any of its scripts: frame timestamps, long
// animation frames, heap samples, the updates of the page (at most one per
// frame, from the DOM mutations a change of the document causes), and the
// duration and size of every autosave write, which a gesture makes only now
// and then (#387).
const INSTRUMENTATION = `
  window.__bench = { frames: [], longFrames: [], writes: [], heap: [], updates: [], latencies: [], input: [] };
  // Input to frame (PAC-006): each pointer move of a drag waits for the next
  // change of the page; the frame painted after that change ends it.
  document.addEventListener('pointermove', (event) => { if (event.buttons) window.__bench.input.push(event.timeStamp) }, true);
  let mutatedThisFrame = false;
  new MutationObserver((records) => {
    const input = window.__bench.input;
    // Only a change of the canvas answers a drag: the panel and the monitor also change.
    const canvasChanged = records.some((record) => record.target instanceof Element
      ? record.target.closest('svg[role="img"]') !== null
      : record.target.parentElement?.closest('svg[role="img"]') !== null);
    if (input.length && canvasChanged) {
      const latest = input[input.length - 1];
      input.length = 0;
      requestAnimationFrame(() => requestAnimationFrame((painted) => window.__bench.latencies.push({ at: painted, ms: painted - latest })));
    }
    if (mutatedThisFrame) return;
    mutatedThisFrame = true;
    window.__bench.updates.push(performance.now());
    requestAnimationFrame(() => { mutatedThisFrame = false });
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  if (performance.memory) setInterval(() => window.__bench.heap.push({ at: performance.now(), megabytes: performance.memory.usedJSHeapSize / 1048576 }), 250);
  (function tick(now) { window.__bench.frames.push(now); requestAnimationFrame(tick) })(performance.now());
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__bench.longFrames.push({
        start: entry.startTime, duration: entry.duration, blocking: entry.blockingDuration,
        scripts: (entry.scripts ?? []).map((script) => ({ duration: script.duration, invoker: script.invoker, source: script.sourceFunctionName })),
      })
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch {}
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    const started = performance.now();
    setItem.call(this, key, value);
    if (key === '${ACTIVE_DOCUMENT_KEY}') window.__bench.writes.push({ at: started, duration: performance.now() - started, bytes: value.length });
  };
`

/** What the page recorded between two instants, and the monitor's readings now. */
async function record(page, from, to) {
  return page.evaluate(`(() => {
    const b = window.__bench
    const within = (at) => at >= ${from} && at <= ${to}
    const monitor = Object.fromEntries([...document.querySelectorAll('.performance-monitor dl > div')]
      .map((row) => [row.querySelector('dt').textContent, row.querySelector('dd').textContent]))
    const heap = b.heap.filter((sample) => within(sample.at))
    return {
      frames: b.frames.filter(within),
      longFrames: b.longFrames.filter((frame) => within(frame.start)),
      writes: b.writes.filter((write) => within(write.at)),
      updates: b.updates.filter(within),
      latencies: b.latencies.filter((entry) => within(entry.at)).map((entry) => entry.ms),
      monitor,
      // The canvas is the largest drawing of the page.
      svgNodes: Math.max(0, ...[...document.querySelectorAll('svg')].map((svg) => svg.getElementsByTagName('*').length)),
      heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null,
      heapMax: Math.max(0, ...heap.map((sample) => sample.megabytes)) || null,
      // Allocation, from the rises of the heap between samples: a lower bound,
      // since what is allocated and collected between two samples is missed.
      allocated: heap.reduce((sum, sample, index) => index > 0 && sample.megabytes > heap[index - 1].megabytes
        ? sum + sample.megabytes - heap[index - 1].megabytes : sum, 0),
    }
  })()`)
}

/** The JavaScript heap after a full garbage collection, in megabytes. */
async function retainedHeap(page) {
  await page.send('HeapProfiler.collectGarbage')
  return round(await page.evaluate('performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null'))
}

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const now = (page) => page.evaluate('performance.now()')
const changesSince = (page, from) => page.evaluate(`window.__bench.updates.filter((at) => at >= ${from}).length`)
// The monitor refreshes every 500 ms: it is read once it has shown the last frames.
const MONITOR_REFRESH_WAIT_MS = 600

/**
 * Opens a graph as the stored active document, with the performance monitor
 * shown. The storage is written by a script that runs before any of the
 * app's, in the one navigation that opens the graph, so that the page of the
 * previous graph cannot autosave over it; the opened rows are then checked
 * against the graph.
 */
async function open(page, url, source) {
  const seed = `localStorage.clear();
    localStorage.setItem(${JSON.stringify(ACTIVE_DOCUMENT_KEY)}, ${JSON.stringify(source)});
    localStorage.setItem('gamut.performanceMonitor', 'on');`
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: seed })
  const expected = JSON.parse(source).items
    .filter((item) => item.kind !== 'annotation' && item.source.trim() !== '').map((item) => item.source)
  const started = Date.now()
  try {
    const loaded = page.once('Page.loadEventFired')
    await page.send('Page.navigate', { url })
    await loaded
    const ready = await page.evaluate(`new Promise((resolve, reject) => {
      const expected = new Set(${JSON.stringify(expected)})
      const deadline = performance.now() + 60000
      const check = () => {
        const shown = [...document.querySelectorAll('.expression-source')].map((input) => input.value)
        if (document.querySelector('.performance-monitor') && shown.some((value) => expected.has(value))) resolve(performance.now())
        else if (performance.now() > deadline) reject(new Error('The graph did not open within 60 s, or another graph opened'))
        else setTimeout(check, 10)
      }
      check()
    })`)
    await sleep(500)
    return { readyMs: round(ready), wallMs: Date.now() - started }
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier })
  }
}

/**
 * A point of the first element matching one of the selectors where a press
 * reaches that element, in CSS pixels: its centre, or the nearest point of
 * its box that no other object covers, since the handles of nearby points
 * overlap.
 */
async function pressPoint(page, selectors) {
  return page.evaluate(`(() => {
    for (const selector of ${JSON.stringify(selectors)}) {
      const element = document.querySelector(selector)
      if (!element) continue
      element.scrollIntoView?.({ block: 'center' })
      const box = element.getBoundingClientRect()
      const candidates = []
      for (let row = 0; row <= 8; row += 1) for (let column = 0; column <= 8; column += 1) {
        candidates.push({ x: box.left + (box.width * column) / 8, y: box.top + (box.height * row) / 8 })
      }
      const centre = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      candidates.sort((a, b) => Math.hypot(a.x - centre.x, a.y - centre.y) - Math.hypot(b.x - centre.x, b.y - centre.y))
      const reached = candidates.find(({ x, y }) => element.contains(document.elementFromPoint(x, y)))
      return reached ? { ...reached, selector } : null
    }
    return null
  })()`)
}

/**
 * Drags a handle around a circle at 60 moves per second, reading the page
 * before the release. Paced input waits for each move to be handled; a
 * stream does not, as a mouse does not (PAC-006).
 */
async function drag(page, row, seconds, input = 'paced') {
  const handle = await pressPoint(page, [`[aria-label="Move ${row}"]`, `[aria-label="Move base of ${row}"]`])
  if (!handle) throw new Error(`No drag handle for “${row}” that a press reaches`)
  const mouse = (type, x, y, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' })
  await mouse('mouseMoved', handle.x, handle.y, 0)
  await mouse('mousePressed', handle.x, handle.y, 1)
  const from = await now(page)
  const started = Date.now()
  let moves = 0
  const streamed = []
  while (gestureContinues({ elapsedMs: Date.now() - started, changes: moves % 30 === 0 ? await changesSince(page, from) : 0, minimumSeconds: seconds })) {
    const sent = Date.now()
    const angle = (moves / 60) * 2 * Math.PI
    const move = mouse('mouseMoved', handle.x + 40 * Math.sin(angle), handle.y + 40 * (1 - Math.cos(angle)), 1)
    if (input === 'stream') streamed.push(move)
    else await move
    moves += 1
    await sleep(Math.max(0, 1000 / 60 - (Date.now() - sent)))
  }
  await Promise.allSettled(streamed)
  const to = await now(page)
  if (await changesSince(page, from) === 0) throw new Error(`The drag of “${row}” changed nothing`)
  // Held still, the pointer changes nothing while the monitor refreshes.
  await sleep(MONITOR_REFRESH_WAIT_MS)
  const recorded = await record(page, from, to)
  await mouse('mouseReleased', handle.x, handle.y, 0)
  return { from, to, recorded, moves }
}

/**
 * A point of the canvas where a press reaches its background, not an object,
 * in CSS pixels, with the canvas box; null if the canvas is hidden.
 */
async function canvasBackground(page) {
  return page.evaluate(`(() => {
    const canvas = document.querySelector('[role="img"][aria-label^="Two-dimensional"]')
    if (!canvas) return null
    const box = canvas.getBoundingClientRect()
    for (let row = 1; row < 16; row += 1) for (let column = 1; column < 16; column += 1) {
      const x = box.left + (box.width * column) / 16
      const y = box.top + (box.height * row) / 16
      const hit = document.elementFromPoint(x, y)
      if (hit && canvas.contains(hit) && !hit.closest('[role="button"], button')) {
        return { x, y, left: box.left, top: box.top, width: box.width, height: box.height }
      }
    }
    return null
  })()`)
}

/**
 * Pans the viewport by dragging its background around a circle at 60 moves
 * per second, or zooms it with the wheel, in and out in turn, at 60 events per
 * second (#382). These gestures last --seconds, since the view moves on
 * every frame whatever it costs.
 */
async function navigate(page, kind, seconds) {
  const point = await canvasBackground(page)
  if (!point) throw new Error('No canvas background that a press reaches')
  const mouse = (type, x, y, buttons, extra = {}) => page.send('Input.dispatchMouseEvent', {
    type, x, y, button: type === 'mouseWheel' ? 'none' : 'left', buttons, clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0, pointerType: 'mouse', ...extra,
  })
  await mouse('mouseMoved', point.x, point.y, 0)
  if (kind === 'pan') await mouse('mousePressed', point.x, point.y, 1)
  const from = await now(page)
  const started = Date.now()
  let moves = 0
  while (Date.now() - started < seconds * 1000) {
    const sent = Date.now()
    if (kind === 'pan') {
      const angle = (moves / 60) * 2 * Math.PI
      await mouse('mouseMoved', point.x + 60 * Math.sin(angle), point.y + 60 * (1 - Math.cos(angle)), 1)
    } else {
      // Ten steps in, then ten out, so that the view stays near its start.
      await mouse('mouseWheel', point.x, point.y, 0, { deltaX: 0, deltaY: Math.floor(moves / 10) % 2 === 0 ? -40 : 40 })
    }
    moves += 1
    await sleep(Math.max(0, 1000 / 60 - (Date.now() - sent)))
  }
  const to = await now(page)
  await sleep(MONITOR_REFRESH_WAIT_MS)
  const recorded = await record(page, from, to)
  if (kind === 'pan') await mouse('mouseReleased', point.x, point.y, 0)
  return { from, to, recorded, moves }
}

/**
 * Drags the base of a vector back and forth across the canvas at 60 moves per
 * second, so that it comes near many anchor candidates (#382, #389), and
 * reads the page before the release.
 */
async function sweepAnchor(page, row, seconds) {
  const handle = await pressPoint(page, [`[aria-label="Move base of ${row}"]`])
  if (!handle) throw new Error(`No base handle for “${row}” that a press reaches`)
  const canvas = await canvasBackground(page)
  if (!canvas) throw new Error('No canvas to sweep across')
  const mouse = (type, x, y, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' })
  await mouse('mouseMoved', handle.x, handle.y, 0)
  await mouse('mousePressed', handle.x, handle.y, 1)
  const from = await now(page)
  const started = Date.now()
  let moves = 0
  // Across the middle 80 % of the canvas, there and back every four seconds.
  while (Date.now() - started < seconds * 1000) {
    const sent = Date.now()
    const phase = (moves % 240) / 240
    const across = phase < 0.5 ? phase * 2 : 2 - phase * 2
    await mouse('mouseMoved', canvas.left + canvas.width * (0.1 + 0.8 * across), canvas.top + canvas.height * (0.3 + 0.4 * across), 1)
    moves += 1
    await sleep(Math.max(0, 1000 / 60 - (Date.now() - sent)))
  }
  const to = await now(page)
  await sleep(MONITOR_REFRESH_WAIT_MS)
  const recorded = await record(page, from, to)
  // Released where it started, so that it links to nothing new.
  await mouse('mouseMoved', handle.x, handle.y, 1)
  await mouse('mouseReleased', handle.x, handle.y, 0)
  return { from, to, recorded, moves }
}

/** Plays a slider's animation, reading the page before pausing it. */
async function play(page, row, seconds) {
  const clicked = await page.evaluate(`(() => {
    const slider = document.querySelector(${JSON.stringify(row ? `[aria-label="Value for ${row}"]` : '[aria-label^="Value for "]')})
    const button = slider?.closest('.scalar-slider-row')?.querySelector('[aria-label="Play scalar animation"], [aria-label^="Play "]')
    if (!button) return null
    button.scrollIntoView({ block: 'center' })
    button.click()
    return slider.getAttribute('aria-label').replace(/^Value for /, '')
  })()`)
  if (!clicked) throw new Error(`No slider to play${row ? ` for “${row}”` : ''}`)
  const from = await now(page)
  const started = Date.now()
  do await sleep(250)
  while (gestureContinues({ elapsedMs: Date.now() - started, changes: await changesSince(page, from), minimumSeconds: seconds }))
  const to = await now(page)
  if (await changesSince(page, from) === 0) throw new Error(`The playback of “${clicked}” changed nothing`)
  // Still playing, so the monitor's window holds playback frames only.
  await sleep(MONITOR_REFRESH_WAIT_MS)
  const recorded = await record(page, from, to)
  await page.evaluate(`document.querySelector('[aria-label="Pause scalar animation"], [aria-label^="Pause "]')?.click(); true`)
  return { from, to, recorded, row: clicked }
}

/**
 * Retypes the first coefficient of a row, one character per painted frame:
 * the coefficient is selected, its new digits typed, and so again.
 */
async function type(page, row, seconds, digits = '1.57') {
  const index = await page.evaluate(`[...document.querySelectorAll('.expression-source')].findIndex((input) => input.value.split('=')[0].trim() === ${JSON.stringify(row)})`)
  if (index < 0) throw new Error(`No editor for “${row}”`)
  const input = `document.querySelectorAll('.expression-source')[${index}]`
  await page.evaluate(`(() => { ${input}.scrollIntoView({ block: 'center' }); ${input}.focus(); return true })()`)
  const latencies = []
  const from = await now(page)
  const started = Date.now()
  while (gestureContinues({ elapsedMs: Date.now() - started, changes: latencies.length, minimumSeconds: seconds })) {
    const range = coefficientRange(await page.evaluate(`${input}.value`))
    if (!range) throw new Error(`“${row}” has no coefficient to retype`)
    await page.evaluate(`(() => { ${input}.setSelectionRange(${range[0]}, ${range[1]}); return true })()`)
    for (const character of digits) {
      const sent = Date.now()
      await page.send('Input.insertText', { text: character })
      // A keystroke has landed once a frame has been painted after it.
      await page.evaluate('new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))')
      latencies.push(Date.now() - sent)
    }
  }
  const to = await now(page)
  if (await changesSince(page, from) === 0) throw new Error(`Typing in “${row}” changed nothing`)
  await sleep(MONITOR_REFRESH_WAIT_MS)
  const recorded = await record(page, from, to)
  return { from, to, recorded, keystrokes: latencies.length, latencyP50: percentile(latencies, 0.5), latencyMax: Math.max(...latencies) }
}

function gestureOf(graph) {
  const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../graphs/manifest.json', import.meta.url)), 'utf8'))
  return manifest.graphs.find((entry) => entry.file === graph)?.gesture ?? null
}

function commit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}

function applySet(source, set) {
  if (!set) return source
  const document = JSON.parse(source)
  for (const entry of set.split(';').filter(Boolean)) {
    const [name, ...value] = entry.split('=')
    const item = document.items.find((candidate) => candidate.kind !== 'annotation' && candidate.source.split('=')[0].trim() === name.trim())
    if (item) item.source = `${name.trim()} = ${value.join('=').trim()}`
  }
  return JSON.stringify(document)
}

async function main() {
  const settings = parseOptions(process.argv.slice(2), DEFAULTS)
  if (!['paced', 'stream'].includes(settings.input)) throw new Error(`--input is paced or stream, not ${settings.input}`)
  if (!['off', 'sampled'].includes(settings.allocation)) throw new Error(`--allocation is off or sampled, not ${settings.allocation}`)
  if (settings.profile) mkdirSync(settings.profile, { recursive: true })
  const files = readdirSync(settings.dir).filter((file) => file.endsWith('.gamut.json')).sort()
    .filter((file) => !settings.graphs || settings.graphs.includes(file.replace(/\.gamut\.json$/, '')))
  const browser = await launch(settings.browser, settings.window)
  const { page } = browser
  const results = []
  try {
    await page.send('Page.enable')
    await page.send('Runtime.enable')
    await page.send('Emulation.setDeviceMetricsOverride', { ...VIEWPORT, deviceScaleFactor: 1, mobile: false })
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENTATION })
    // A navigation of the page while a gesture runs would measure a page that
    // is not the graph's: it fails the run instead.
    let navigations = 0
    page.on('Page.frameNavigated', ({ frame }) => { if (!frame.parentId) navigations += 1 })
    // The first page of a new browser is navigated again after its first press
    // (seen with Helium 0.22): a first, unmeasured page takes that press.
    const warmed = page.once('Page.loadEventFired')
    await page.send('Page.navigate', { url: settings.url })
    await warmed
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1, y: 1, button: 'left', buttons: 1, clickCount: 1 })
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1, y: 1, button: 'left', buttons: 0, clickCount: 1 })
    await sleep(1500)
    const header = {
      commit: commit(), browser: `${browser.version} (${settings.window})`, url: settings.url,
      machine: `${cpus()[0]?.model ?? 'unknown CPU'} × ${cpus().length}, ${platform()} ${release()}`,
      node: process.version, date: new Date().toISOString(),
    }
    console.log(Object.values(header).join(' · '))
    for (const file of files) {
      const source = applySet(readFileSync(join(settings.dir, file), 'utf8'), settings.set)
      const named = settings.gesture.split(',').filter(Boolean).map((entry) => entry.split('='))
        .find(([graph]) => `${graph}.gamut.json` === file)?.[1]?.split(':')
      const gesture = named ? { kind: named[0], row: named[1] } : gestureOf(file) ?? { kind: 'slider', row: null }
      process.stdout.write(`${file}: opening… `)
      const opened = await open(page, settings.url, source)
      // The heap the graph retains before the gesture, garbage collected.
      const heapBefore = await retainedHeap(page)
      if (settings.allocation === 'sampled') {
        await page.send('HeapProfiler.enable')
        await page.send('HeapProfiler.collectGarbage')
        // A sample every 256 KB on average keeps the profile small enough to return;
        // the total it gives stays an unbiased estimate of what was allocated.
        await page.send('HeapProfiler.startSampling', { samplingInterval: 262144, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
      }
      if (settings.profile) {
        await page.send('Profiler.enable')
        await page.send('Profiler.setSamplingInterval', { interval: 200 })
        await page.send('Profiler.start')
      }
      const navigationsBefore = navigations
      let measured
      if (gesture.kind === 'drag') measured = await drag(page, gesture.row, settings.seconds, settings.input)
      else if (gesture.kind === 'slider') measured = await play(page, gesture.row, settings.seconds)
      else if (gesture.kind === 'keystroke') measured = await type(page, gesture.row, settings.seconds)
      else if (gesture.kind === 'pan' || gesture.kind === 'zoom') measured = await navigate(page, gesture.kind, settings.seconds)
      else if (gesture.kind === 'anchor') measured = await sweepAnchor(page, gesture.row, settings.seconds)
      else throw new Error(`Unknown gesture “${gesture.kind}” for ${file}`)
      if (navigations !== navigationsBefore) throw new Error(`The page navigated during the gesture on ${file}`)
      if (settings.profile) {
        const { profile } = await page.send('Profiler.stop')
        writeFileSync(join(settings.profile, file.replace(/\.gamut\.json$/, '.cpuprofile')), JSON.stringify(profile))
      }
      let sampledBytes = null
      if (settings.allocation === 'sampled') {
        const { profile } = await page.send('HeapProfiler.stopSampling')
        sampledBytes = 0
        const walk = (node) => { sampledBytes += node.selfSize; node.children.forEach(walk) }
        walk(profile.head)
      }
      const { from, to, recorded, ...details } = measured
      const summary = summarize({ ...recorded, sampledBytes }, to - from)
      // What the gesture left behind once garbage is collected: a growth that
      // stays is retained memory, not garbage waiting for a collection.
      const heapAfter = await retainedHeap(page)
      const result = {
        graph: file, gesture: { kind: gesture.kind, row: gesture.row ?? details.row, ...details }, opened, ...summary,
        heapRetainedBeforeMegabytes: heapBefore, heapRetainedAfterMegabytes: heapAfter,
      }
      results.push(result)
      console.log(`${gesture.kind}${result.gesture.row ? ` ${result.gesture.row}` : ""}: ${result.seconds} s, ${result.changes} changes, ${result.fps} fps, frame p50 ${result.frameP50} / p95 ${result.frameP95} / max ${result.frameMax} ms, evaluate ${result.monitorEvaluate ?? '–'}, render ${result.monitorRender ?? '–'}, ${result.longFrames} long frames (mean ${result.longFrameMean ?? '–'} ms), heap up to ${result.heapMaxMegabytes} MB, at least ${result.allocatedMegabytesPerSecond} MB/s allocated, retained ${heapBefore} → ${heapAfter} MB after GC${result.inputToFrameSamples ? `, input to frame p50 ${result.inputToFrameP50} / p95 ${result.inputToFrameP95} ms (${settings.input})` : ''}${result.allocatedMegabytesPerUpdate !== null ? `, ${result.allocatedMegabytesPerUpdate} MB allocated per update` : ''}`)
    }
    if (settings.json) writeFileSync(settings.json, `${JSON.stringify({ ...header, results }, null, 2)}\n`)
    console.log('\n| Graph | Gesture | Opened | Duration, changes | FPS | Frame p50 / p95 / max | Evaluate | Render | Long frames, mean | Autosave write | SVG nodes | Heap |')
    console.log('|---|---|---|---|---|---|---|---|---|---|---|---|')
    for (const r of results) {
      const extra = r.gesture.kind === 'keystroke' ? ` (keystroke to paint p50 ${r.gesture.latencyP50} ms, max ${r.gesture.latencyMax} ms)` : ''
      console.log(`| ${r.graph.replace('.gamut.json', '')} | ${r.gesture.kind}${r.gesture.row ? ` ${r.gesture.row}` : ""}${extra} | ${r.opened.readyMs} ms | ${r.seconds} s, ${r.changes} | ${r.fps} | ${r.frameP50} / ${r.frameP95} / ${r.frameMax} ms | ${r.monitorEvaluate ?? '–'} | ${r.monitorRender ?? '–'} | ${r.longFrames}, ${r.longFrameMean ?? '–'} ms | ${r.autosaveWriteMean ?? '–'} ms, ${r.autosaveBytes ?? '–'} B | ${r.svgNodes} | ${r.heapMegabytes} MB |`)
    }
  } finally {
    page.close()
    await browser.close()
  }
}

await main()

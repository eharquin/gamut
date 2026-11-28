// The browser side of the performance baseline (#367): opens each test graph
// in a headless Chromium driven over the DevTools protocol, replays its
// gesture at the cadence of a 60 Hz pointer, and reports what the page
// achieved: frame rate and frame intervals, the app's own evaluation and
// render measures (the performance monitor, #326), long animation frames,
// autosave writes, SVG nodes and heap. Node 22 or later, no dependency.
//
//   npm run build && npx vite preview --port 4173 --strictPort &
//   node bench/browser/measure.mjs --url http://localhost:4173/gamut/ [--browser /path/to/chromium]
//     [--graphs name,name] [--seconds 3] [--dir bench/graphs] [--set n=30;t=0.5] [--json out.json]
//     [--profile directory] [--gesture graph=drag:row,graph=slider:row]
//
// --profile writes a CPU profile of each gesture (<graph>.cpuprofile), to open
// in the browser's DevTools; build with `npx vite build --minify false` first
// so that it names the application's functions.
//
// --dir measures the graphs of another directory, such as graphs kept out of
// the repository; their gesture is the one --gesture names for them, or else
// the first slider's playback. Every
// run starts a fresh browser profile, so nothing of it outlives the run.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, platform, release, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ACTIVE_DOCUMENT_KEY = 'multivector.document.active.v1'
const VIEWPORT = { width: 1600, height: 1000 }

function options() {
  const values = {
    url: 'http://localhost:4173/gamut/',
    browser: process.env.CHROME_PATH ?? '/opt/helium/helium',
    graphs: null,
    seconds: 3,
    dir: fileURLToPath(new URL('../graphs/', import.meta.url)),
    set: '',
    json: null,
    profile: null,
    gesture: '',
  }
  const args = process.argv.slice(2)
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index].replace(/^--/, '')
    if (!(key in values)) throw new Error(`Unknown option --${key}`)
    values[key] = args[index + 1]
  }
  values.seconds = Number(values.seconds)
  values.graphs = values.graphs ? values.graphs.split(',') : null
  return values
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
  return { send, once, evaluate, close: () => socket.close() }
}

async function launch(browser) {
  const profile = mkdtempSync(join(tmpdir(), 'gamut-bench-'))
  const child = spawn(browser, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
    '--enable-precise-memory-info',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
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
    child.on('exit', (code) => reject(new Error(`${browser} exited with ${code}:\n${output}`)))
  })
  const targets = await (await fetch(`http://${endpoint.host}/json/list`)).json()
  const page = targets.find((target) => target.type === 'page')
  const version = await (await fetch(`http://${endpoint.host}/json/version`)).json()
  return {
    version: version.Browser,
    page: await connect(page.webSocketDebuggerUrl),
    async close() {
      const exited = new Promise((resolve) => child.once('exit', resolve))
      child.kill()
      await exited
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    },
  }
}

// Installed in the page before any of its scripts: frame timestamps, long
// animation frames, and the duration and size of every autosave write.
const INSTRUMENTATION = `
  window.__bench = { frames: [], longFrames: [], writes: [], heap: [] };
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

const percentile = (values, share) => {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]
}
const round = (value) => value === null || value === undefined ? null : Math.round(value * 10) / 10

/** What the page did between two instants: frames, long frames, writes, and the monitor's readings. */
async function window_(page, from, to) {
  return page.evaluate(`(() => {
    const b = window.__bench
    const frames = b.frames.filter((t) => t >= ${from} && t <= ${to})
    const monitor = Object.fromEntries([...document.querySelectorAll('.performance-monitor dl > div')]
      .map((row) => [row.querySelector('dt').textContent, row.querySelector('dd').textContent]))
    return {
      frames,
      longFrames: b.longFrames.filter((f) => f.start >= ${from} && f.start <= ${to}),
      writes: b.writes.filter((w) => w.at >= ${from} && w.at <= ${to}),
      monitor,
      // The canvas is the largest drawing of the page.
      svgNodes: Math.max(0, ...[...document.querySelectorAll('svg')].map((svg) => svg.getElementsByTagName('*').length)),
      heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null,
      heapMax: Math.max(0, ...b.heap.filter((h) => h.at >= ${from} && h.at <= ${to}).map((h) => h.megabytes)) || null,
      // Allocation rate, from the rises of the heap between samples: a lower
      // bound, since what is allocated and collected between two samples is missed.
      allocated: b.heap.filter((h) => h.at >= ${from} && h.at <= ${to})
        .reduce((sum, h, index, samples) => index > 0 && h.megabytes > samples[index - 1].megabytes ? sum + h.megabytes - samples[index - 1].megabytes : sum, 0),
    }
  })()`)
}

function summarize(measured, seconds) {
  const intervals = measured.frames.slice(1).map((t, index) => t - measured.frames[index])
  const elapsed = measured.frames.length > 1 ? measured.frames[measured.frames.length - 1] - measured.frames[0] : null
  const scriptTotals = new Map()
  for (const frame of measured.longFrames) for (const script of frame.scripts) {
    const key = `${script.invoker}${script.source ? ` → ${script.source}` : ''}`
    scriptTotals.set(key, (scriptTotals.get(key) ?? 0) + script.duration)
  }
  return {
    seconds,
    fps: elapsed ? round(((measured.frames.length - 1) * 1000) / elapsed) : null,
    frameP50: round(percentile(intervals, 0.5)),
    frameP95: round(percentile(intervals, 0.95)),
    frameMax: round(intervals.length ? Math.max(...intervals) : null),
    longFrames: measured.longFrames.length,
    longFrameMax: round(measured.longFrames.length ? Math.max(...measured.longFrames.map((f) => f.duration)) : null),
    topScripts: [...scriptTotals].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, total]) => `${name} (${Math.round(total)} ms)`),
    autosaveWrites: measured.writes.length,
    autosaveWriteMean: round(measured.writes.length ? measured.writes.reduce((s, w) => s + w.duration, 0) / measured.writes.length : null),
    autosaveBytes: measured.writes.at(-1)?.bytes ?? null,
    monitorEvaluate: measured.monitor.Evaluate ?? null,
    monitorRender: measured.monitor.Render ?? null,
    svgNodes: measured.svgNodes,
    heapMegabytes: round(measured.heap),
    heapMaxMegabytes: round(measured.heapMax),
    allocatedMegabytesPerSecond: round(measured.allocated / seconds),
  }
}

/** The JavaScript heap after a full garbage collection, in megabytes. */
async function retainedHeap(page) {
  await page.send('HeapProfiler.collectGarbage')
  return round(await page.evaluate('performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null'))
}

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const now = (page) => page.evaluate('performance.now()')

/** Opens a graph as the stored active document, with the performance monitor shown, and waits for its rows. */
async function open(page, url, source) {
  await page.send('Page.navigate', { url })
  await page.once('Page.loadEventFired')
  await page.evaluate(`localStorage.clear(); localStorage.setItem(${JSON.stringify(ACTIVE_DOCUMENT_KEY)}, ${JSON.stringify(source)}); localStorage.setItem('gamut.performanceMonitor', 'on'); true`)
  const started = Date.now()
  await page.send('Page.reload', { ignoreCache: true })
  await page.once('Page.loadEventFired')
  const ready = await page.evaluate(`new Promise((resolve, reject) => {
    const deadline = performance.now() + 60000
    const check = () => {
      if (document.querySelector('.performance-monitor') && document.querySelector('.expression-source, .annotation-source, textarea')) resolve(performance.now())
      else if (performance.now() > deadline) reject(new Error('The graph did not open within 60 s'))
      else setTimeout(check, 10)
    }
    check()
  })`)
  await sleep(500)
  return { readyMs: round(ready), wallMs: Date.now() - started }
}

/** The centre of the first element matching one of the selectors, in CSS pixels. */
async function centre(page, selectors) {
  return page.evaluate(`(() => {
    for (const selector of ${JSON.stringify(selectors)}) {
      const element = document.querySelector(selector)
      if (!element) continue
      element.scrollIntoView?.({ block: 'center' })
      const box = element.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, selector }
    }
    return null
  })()`)
}

/** Drags a handle around a circle at 60 moves per second for the given time. */
async function drag(page, row, seconds) {
  const handle = await centre(page, [`[aria-label="Move ${row}"]`, `[aria-label="Move base of ${row}"]`])
  if (!handle) throw new Error(`No drag handle for “${row}”`)
  const mouse = (type, x, y, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' })
  await mouse('mouseMoved', handle.x, handle.y, 0)
  await mouse('mousePressed', handle.x, handle.y, 1)
  const from = await now(page)
  const deadline = Date.now() + seconds * 1000
  let moves = 0
  while (Date.now() < deadline) {
    const sent = Date.now()
    const angle = (moves / 60) * 2 * Math.PI
    await mouse('mouseMoved', handle.x + 40 * Math.sin(angle), handle.y + 40 * (1 - Math.cos(angle)), 1)
    moves += 1
    await sleep(Math.max(0, 1000 / 60 - (Date.now() - sent)))
  }
  const to = await now(page)
  await mouse('mouseReleased', handle.x, handle.y, 0)
  return { from, to, moves }
}

/** Plays a slider's animation for the given time, then pauses it. */
async function play(page, row, seconds) {
  const clicked = await page.evaluate(`(() => {
    const slider = document.querySelector(${JSON.stringify(row ? `[aria-label="Value for ${row}"]` : '[aria-label^="Value for "]')})
    const container = slider?.closest('.scalar-slider-row')
    const button = container?.querySelector('[aria-label="Play scalar animation"], [aria-label^="Play "]')
    if (!button) return null
    button.scrollIntoView({ block: 'center' })
    button.click()
    return slider.getAttribute('aria-label')
  })()`)
  if (!clicked) throw new Error(`No slider to play${row ? ` for “${row}”` : ''}`)
  const from = await now(page)
  await sleep(seconds * 1000)
  const to = await now(page)
  await page.evaluate(`document.querySelector('[aria-label="Pause scalar animation"], [aria-label^="Pause "]')?.click(); true`)
  return { from, to, slider: clicked }
}

/** Types into a row's editor one character per frame, then restores it. */
async function type(page, row, frames) {
  const index = await page.evaluate(`[...document.querySelectorAll('.expression-source')].findIndex((input) => input.value.split('=')[0].trim() === ${JSON.stringify(row)})`)
  if (index < 0) throw new Error(`No editor for “${row}”`)
  const text = frames.at(-2) ?? frames.at(-1)
  const latencies = []
  await page.evaluate(`(() => { const input = document.querySelectorAll('.expression-source')[${index}]; input.scrollIntoView({ block: 'center' }); input.focus(); input.select(); return true })()`)
  const from = await now(page)
  for (const character of text) {
    const sent = Date.now()
    await page.send('Input.insertText', { text: character })
    // A keystroke has landed once a frame has been painted after it.
    await page.evaluate('new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))')
    latencies.push(Date.now() - sent)
  }
  const to = await now(page)
  return { from, to, keystrokes: text.length, latencyP50: percentile(latencies, 0.5), latencyMax: Math.max(...latencies) }
}

function gestureOf(graph) {
  const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../graphs/manifest.json', import.meta.url)), 'utf8'))
  return manifest.graphs.find((entry) => entry.file === graph)?.gesture ?? null
}

function frameSources(gesture) {
  // The keystroke gesture types the coefficient the definitions end on.
  return gesture.kind === 'keystroke' ? [`${gesture.row} = 1.57 * e1 + 0.5 * e2`] : []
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
  const settings = options()
  const files = readdirSync(settings.dir).filter((file) => file.endsWith('.gamut.json')).sort()
    .filter((file) => !settings.graphs || settings.graphs.includes(file.replace(/\.gamut\.json$/, '')))
  const browser = await launch(settings.browser)
  const { page } = browser
  const results = []
  try {
    await page.send('Page.enable')
    await page.send('Runtime.enable')
    await page.send('Emulation.setDeviceMetricsOverride', { ...VIEWPORT, deviceScaleFactor: 1, mobile: false })
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENTATION })
    const header = {
      commit: commit(), browser: browser.version, url: settings.url,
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
      const atRest = summarize(await window_(page, (await now(page)) - 400, await now(page)), 0.4)
      if (settings.profile) {
        await page.send('Profiler.enable')
        await page.send('Profiler.setSamplingInterval', { interval: 200 })
        await page.send('Profiler.start')
      }
      // The heap the graph retains before the gesture, garbage collected.
      const heapBefore = await retainedHeap(page)
      let measured
      if (gesture.kind === 'drag') measured = await drag(page, gesture.row, settings.seconds)
      else if (gesture.kind === 'slider') measured = await play(page, gesture.row, settings.seconds)
      else measured = await type(page, gesture.row, frameSources(gesture))
      if (settings.profile) {
        const { profile } = await page.send('Profiler.stop')
        writeFileSync(join(settings.profile, file.replace(/\.gamut\.json$/, '.cpuprofile')), JSON.stringify(profile))
      }
      // The monitor refreshes every 500 ms: let it catch the last frames.
      await sleep(600)
      const summary = summarize(await window_(page, measured.from, measured.to), settings.seconds)
      // What the gesture left behind once garbage is collected: a growth that
      // stays is retained memory, not garbage waiting for a collection.
      const heapAfter = await retainedHeap(page)
      const { from: _from, to: _to, ...details } = measured
      const result = {
        graph: file, gesture: { kind: gesture.kind, row: gesture.row ?? measured.slider, ...details }, opened, svgNodesAtRest: atRest.svgNodes, ...summary,
        heapRetainedBeforeMegabytes: heapBefore, heapRetainedAfterMegabytes: heapAfter,
      }
      results.push(result)
      console.log(`${gesture.kind} ${result.gesture.row}: ${result.fps} fps, frame p50 ${result.frameP50} / p95 ${result.frameP95} / max ${result.frameMax} ms, evaluate ${result.monitorEvaluate}, render ${result.monitorRender}, ${result.longFrames} long frames, heap up to ${result.heapMaxMegabytes} MB, at least ${result.allocatedMegabytesPerSecond} MB/s allocated, retained ${heapBefore} → ${heapAfter} MB after GC`)
    }
    if (settings.json) writeFileSync(settings.json, `${JSON.stringify({ ...header, results }, null, 2)}\n`)
    console.log('\n| Graph | Gesture | Opened | FPS | Frame p50 / p95 / max | Evaluate | Render | Long frames | Autosave write | SVG nodes | Heap |')
    console.log('|---|---|---|---|---|---|---|---|---|---|---|')
    for (const r of results) {
      const extra = r.gesture.kind === 'keystroke' ? ` (keystroke to paint p50 ${r.gesture.latencyP50} ms, max ${r.gesture.latencyMax} ms)` : ''
      console.log(`| ${r.graph.replace('.gamut.json', '')} | ${r.gesture.kind} ${r.gesture.row}${extra} | ${r.opened.readyMs} ms | ${r.fps} | ${r.frameP50} / ${r.frameP95} / ${r.frameMax} ms | ${r.monitorEvaluate} | ${r.monitorRender} | ${r.longFrames} (max ${r.longFrameMax ?? '–'} ms) | ${r.autosaveWrites} × ${r.autosaveWriteMean ?? '–'} ms, ${r.autosaveBytes ?? '–'} B | ${r.svgNodes} | ${r.heapMegabytes} MB |`)
    }
  } finally {
    page.close()
    await browser.close()
  }
}

await main()

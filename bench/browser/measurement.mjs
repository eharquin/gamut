// The pure parts of the browser protocol (#367), kept apart from the
// DevTools session so that the unit tests cover them.

/**
 * How many recent measures the performance monitor averages; it must equal
 * PERFORMANCE_SAMPLE_COUNT of src/presentation/performanceProbe.ts, which a
 * test checks. A gesture lasts until it has made at least this many changes,
 * so that the monitor's means cover the gesture and nothing before it.
 */
export const MONITOR_SAMPLES = 30

/** The longest a gesture runs to reach MONITOR_SAMPLES changes, in seconds. */
export const MAXIMUM_GESTURE_SECONDS = 60

/** Parses `--name value` pairs over the defaults; an unknown option or a missing value is an error. */
export function parseOptions(args, defaults) {
  const values = { ...defaults }
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index].replace(/^--/, '')
    if (!args[index].startsWith('--') || !(key in defaults)) throw new Error(`Unknown option ${args[index]}`)
    const value = args[index + 1]
    if (value === undefined || value.startsWith('--')) throw new Error(`Option --${key} needs a value`)
    values[key] = value
  }
  const seconds = Number(values.seconds)
  if (!(seconds > 0)) throw new Error(`--seconds must be a positive number, not ${values.seconds}`)
  return { ...values, seconds, graphs: values.graphs ? String(values.graphs).split(',') : null }
}

/**
 * Whether a gesture goes on: for at least its minimum time, then until it
 * has made enough changes for the monitor's means, but never past the maximum.
 */
export function gestureContinues({ elapsedMs, changes, minimumSeconds, maximumSeconds = MAXIMUM_GESTURE_SECONDS }) {
  if (elapsedMs < minimumSeconds * 1000) return true
  return changes < MONITOR_SAMPLES && elapsedMs < maximumSeconds * 1000
}

/** The span of the first number after the `=` of a declaration, to retype it. */
export function coefficientRange(source) {
  const equals = source.indexOf('=')
  // A number, not the digits of a name such as e1.
  const match = /(?<![\w.])[-+]?\d+(\.\d*)?/.exec(source.slice(equals + 1))
  if (equals < 0 || !match) return null
  const start = equals + 1 + match.index
  return [start, start + match[0].length]
}

export const percentile = (values, share) => {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]
}

export const round = (value) => value === null || value === undefined || !Number.isFinite(value) ? null : Math.round(value * 10) / 10

/**
 * The figures of one gesture from what the page recorded over it, `durationMs`
 * long: rates are per second of the gesture itself, and the monitor's means
 * count only when the gesture made at least MONITOR_SAMPLES changes.
 */
export function summarize(measured, durationMs) {
  const intervals = measured.frames.slice(1).map((t, index) => t - measured.frames[index])
  const elapsed = measured.frames.length > 1 ? measured.frames[measured.frames.length - 1] - measured.frames[0] : null
  const seconds = durationMs / 1000
  const scriptTotals = new Map()
  for (const frame of measured.longFrames) for (const script of frame.scripts) {
    const key = `${script.invoker}${script.source ? ` → ${script.source}` : ''}`
    scriptTotals.set(key, (scriptTotals.get(key) ?? 0) + script.duration)
  }
  // A change is a painted update of the page; autosave writes are counted
  // apart, since a gesture writes the document only now and then (#387).
  const changes = measured.updates.length
  const writes = measured.writes.length
  const monitorCovers = changes >= MONITOR_SAMPLES
  return {
    seconds: round(seconds),
    changes,
    fps: elapsed ? round(((measured.frames.length - 1) * 1000) / elapsed) : null,
    frameP50: round(percentile(intervals, 0.5)),
    frameP95: round(percentile(intervals, 0.95)),
    frameMax: round(intervals.length ? Math.max(...intervals) : null),
    longFrames: measured.longFrames.length,
    longFrameMean: round(measured.longFrames.length ? measured.longFrames.reduce((sum, frame) => sum + frame.duration, 0) / measured.longFrames.length : null),
    longFrameMax: round(measured.longFrames.length ? Math.max(...measured.longFrames.map((frame) => frame.duration)) : null),
    topScripts: [...scriptTotals].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, total]) => `${name} (${Math.round(total)} ms)`),
    autosaveWrites: writes,
    autosaveWriteMean: round(writes ? measured.writes.reduce((sum, write) => sum + write.duration, 0) / writes : null),
    autosaveBytes: measured.writes.at(-1)?.bytes ?? null,
    monitorEvaluate: monitorCovers ? measured.monitor.Evaluate ?? null : null,
    monitorRender: monitorCovers ? measured.monitor.Render ?? null : null,
    svgNodes: measured.svgNodes,
    heapMegabytes: round(measured.heap),
    heapMaxMegabytes: round(measured.heapMax),
    allocatedMegabytesPerSecond: seconds > 0 ? round(measured.allocated / seconds) : null,
    // Input to frame of a drag (PAC-006), from each pointer move to the frame painted after its change.
    inputToFrameP50: round(percentile(measured.latencies ?? [], 0.5)),
    inputToFrameP95: round(percentile(measured.latencies ?? [], 0.95)),
    inputToFrameSamples: (measured.latencies ?? []).length,
    // From a sampled heap profile with collected objects (PAC-009): every allocation, not a lower bound.
    allocatedMegabytesPerUpdate: measured.sampledBytes != null && changes > 0 ? round(measured.sampledBytes / 1048576 / changes) : null,
  }
}

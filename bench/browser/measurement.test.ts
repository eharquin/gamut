// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PERFORMANCE_SAMPLE_COUNT } from '../../src/presentation/performanceProbe'
import {
  coefficientRange,
  gestureContinues,
  MAXIMUM_GESTURE_SECONDS,
  MONITOR_SAMPLES,
  parseOptions,
  summarize,
} from './measurement.mjs'

const recorded = (overrides: Record<string, unknown> = {}) => ({
  frames: [0, 100, 200],
  longFrames: [{ start: 0, duration: 90, scripts: [] }, { start: 100, duration: 70, scripts: [] }],
  updates: Array.from({ length: MONITOR_SAMPLES }, (_, index) => index),
  writes: [{ at: 0, duration: 2, bytes: 10 }, { at: 15, duration: 4, bytes: 12 }],
  monitor: { Evaluate: '40.0 ms', Render: '60.0 ms' },
  svgNodes: 5,
  heap: 20,
  heapMax: 80,
  allocated: 70,
  ...overrides,
})

describe('the browser protocol (#367)', () => {
  it('waits for as many changes as the performance monitor averages', () => {
    expect(MONITOR_SAMPLES).toBe(PERFORMANCE_SAMPLE_COUNT)
    // Past its minimum time, a gesture goes on until it has made enough changes…
    expect(gestureContinues({ elapsedMs: 5_000, changes: MONITOR_SAMPLES - 1, minimumSeconds: 3 })).toBe(true)
    expect(gestureContinues({ elapsedMs: 5_000, changes: MONITOR_SAMPLES, minimumSeconds: 3 })).toBe(false)
    // …always lasts its minimum time, and never runs past its maximum.
    expect(gestureContinues({ elapsedMs: 1_000, changes: 100, minimumSeconds: 3 })).toBe(true)
    expect(gestureContinues({ elapsedMs: MAXIMUM_GESTURE_SECONDS * 1000, changes: 0, minimumSeconds: 3 })).toBe(false)
  })

  it('reports the monitor only when the gesture filled its window', () => {
    expect(summarize(recorded(), 3_000)).toMatchObject({ changes: 30, monitorEvaluate: '40.0 ms', monitorRender: '60.0 ms' })
    const short = summarize(recorded({ updates: [0] }), 3_000)
    expect(short).toMatchObject({ changes: 1, monitorEvaluate: null, monitorRender: null })
  })

  it('counts painted updates as changes, and autosave writes apart (#387)', () => {
    expect(summarize(recorded(), 3_000)).toMatchObject({ changes: 30, autosaveWrites: 2, autosaveWriteMean: 3, autosaveBytes: 12 })
  })

  it('reports input to frame and the sampled allocation per update (PAC-006, PAC-009)', () => {
    const drag = summarize(recorded({ latencies: [40, 50, 60, 70, 200], sampledBytes: 30 * 1048576 * 30 }), 3_000)
    expect(drag).toMatchObject({ inputToFrameP50: 60, inputToFrameP95: 200, inputToFrameSamples: 5, allocatedMegabytesPerUpdate: 30 })
    expect(summarize(recorded(), 3_000)).toMatchObject({ inputToFrameP50: null, inputToFrameSamples: 0, allocatedMegabytesPerUpdate: null })
  })

  it('gives rates per second of the gesture itself', () => {
    // A keystroke gesture of 7 s allocating 70 MB allocates 10 MB/s.
    expect(summarize(recorded(), 7_000)).toMatchObject({ seconds: 7, allocatedMegabytesPerSecond: 10, longFrameMean: 80 })
  })

  it('finds the coefficient a keystroke gesture retypes', () => {
    const source = 'v123 = 1.57 * e1 + 0.5 * e2'
    const [start, end] = coefficientRange(source) ?? []
    expect(source.slice(start, end)).toBe('1.57')
    expect(coefficientRange('v = -0.415 * e1')).toEqual([4, 10])
    expect(coefficientRange('v = e1')).toBeNull()
  })

  it('refuses an option without a value and an unknown option', () => {
    const defaults = { seconds: '3', graphs: null, url: 'x' }
    expect(parseOptions(['--seconds', '5', '--graphs', 'a,b'], defaults)).toMatchObject({ seconds: 5, graphs: ['a', 'b'] })
    expect(() => parseOptions(['--graphs'], defaults)).toThrow('Option --graphs needs a value')
    expect(() => parseOptions(['--graphs', '--seconds', '5'], defaults)).toThrow('Option --graphs needs a value')
    expect(() => parseOptions(['--frames', '5'], defaults)).toThrow('Unknown option --frames')
    expect(() => parseOptions(['--seconds', 'soon'], defaults)).toThrow('--seconds must be a positive number')
  })
})

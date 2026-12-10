import type { DisplayFrame, DisplayFrames } from '../algebra/algebraDefinition'
import type { AlgebraBasis } from '../domain/algebraBasis'

/**
 * A display frame ready to write values in (ALG-038): the text of each of
 * its blades, and the conversion of canonical coefficients into coordinates
 * on those blades. A frame changes only how a value is written.
 */
export type FrameDisplay = Readonly<{
  id: string
  texts: readonly string[]
  toFrame(coefficients: readonly number[]): number[]
}>

/** The inverse of the matrix whose columns are `columns`, by Gauss–Jordan elimination with partial pivoting. */
function inverse(columns: readonly (readonly number[])[]): number[][] {
  const size = columns.length
  const rows = Array.from({ length: size }, (_, row) => [
    ...columns.map((column) => column[row]),
    ...Array.from({ length: size }, (_, index) => (index === row ? 1 : 0)),
  ])
  for (let pivot = 0; pivot < size; pivot += 1) {
    let best = pivot
    for (let row = pivot + 1; row < size; row += 1) {
      if (Math.abs(rows[row][pivot]) > Math.abs(rows[best][pivot])) best = row
    }
    if (rows[best][pivot] === 0) throw new RangeError('A display frame must be invertible.')
    ;[rows[pivot], rows[best]] = [rows[best], rows[pivot]]
    const scale = rows[pivot][pivot]
    rows[pivot] = rows[pivot].map((entry) => entry / scale)
    for (let row = 0; row < size; row += 1) {
      if (row === pivot || rows[row][pivot] === 0) continue
      const factor = rows[row][pivot]
      rows[row] = rows[row].map((entry, column) => entry - factor * rows[pivot][column])
    }
  }
  return rows.map((row) => row.slice(size))
}

const displays = new WeakMap<DisplayFrame, FrameDisplay>()

/** The display of a frame, built once: its blade texts and its conversion matrix. */
export function frameDisplay(frame: DisplayFrame): FrameDisplay {
  const kept = displays.get(frame)
  if (kept) return kept
  const matrix = inverse(frame.blades.map((blade) => blade.value))
  const display: FrameDisplay = Object.freeze({
    id: frame.id,
    texts: frame.blades.map((blade) => blade.text),
    toFrame: (coefficients: readonly number[]) => matrix.map((row) => {
      let sum = 0
      for (let index = 0; index < row.length; index += 1) {
        if (row[index] !== 0 && coefficients[index] !== 0) sum += row[index] * coefficients[index]
      }
      return sum
    }),
  })
  displays.set(frame, display)
  return display
}

/**
 * Whether a frame is the canonical basis, written with its own blade names:
 * values are then written exactly as without a frame.
 */
function isCanonical(frame: DisplayFrame, basis: AlgebraBasis): boolean {
  return frame.blades.length === basis.blades.length && frame.blades.every((blade, index) =>
    (blade.text === basis.blades[index].name) &&
    blade.value.every((coefficient, position) => coefficient === (position === index ? 1 : 0)))
}

/**
 * The display of the frame chosen for an algebra: `chosenId` when the
 * algebra declares it, else its default; `null` when the algebra declares no
 * frames or the frame is its canonical basis, so that values are written as
 * they always were (VGA(2), PGA(2), and the diagonal frame of CGA(2)).
 */
export function chosenFrameDisplay(
  frames: DisplayFrames | undefined,
  chosenId: string | null,
  basis: AlgebraBasis,
): FrameDisplay | null {
  if (!frames) return null
  const frame = frames.frames.find((candidate) => candidate.id === chosenId) ??
    frames.frames.find((candidate) => candidate.id === frames.defaultId)
  return frame && !isCanonical(frame, basis) ? frameDisplay(frame) : null
}

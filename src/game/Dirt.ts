import { clamp } from './Track.ts'
import type { Track } from './Track.ts'

/** Metres between the lanes that the track is divided into. */
const LANE = 0.6
/** How much one wheel cuts out of the track as it passes: on its own, and sliding at its most. And how much of that lands further out. */
const CUT = { roll: 0.13, slide: 0.27, lands: 0.62 }

/**
 * The top of the track, which every bike makes worse. `wear` is how cut up a spot is, 0 to 1: it grips less, is slower, and grabs the
 * wheels. What comes out of it lands further out as `loam`, 0 to 1, which grips better than anything until somebody uses that up as well.
 * So the quick way round moves out a little each lap.
 */
export class Dirt {
  readonly track: Track
  readonly rows: number
  readonly lanes: number
  /** Metres right of the middle of the first lane. */
  readonly edge: number
  readonly wear: Float32Array
  readonly loam: Float32Array
  /** Rows that have changed since they were last drawn. */
  readonly changed = new Set<number>()
  private cut = 0

  constructor(track: Track) {
    this.track = track; this.rows = track.points.length
    this.lanes = Math.floor(track.def.half * 2 / LANE) + 1; this.edge = -(this.lanes - 1) * LANE / 2
    this.wear = new Float32Array(this.rows * this.lanes); this.loam = new Float32Array(this.rows * this.lanes)
  }
  readonly lane = LANE
  /** How rough the whole track has got, 0 to 1. */
  get rough() { return Math.min(1, this.cut / (this.rows * 7.5)) }

  /** What is under a wheel, blended from the four spots nearest to it. */
  at(s: number, d: number) {
    const { rows, lanes } = this, u = this.track.lap(s) / this.track.step, v = clamp((d - this.edge) / LANE, 0, lanes - 1.001), i = Math.floor(u) % rows, j = Math.floor(v), a = u - Math.floor(u), b = v - j, k = ((i + 1) % rows) * lanes + j, h = i * lanes + j
    const mix = (f: Float32Array) => (f[h] * (1 - b) + f[h + 1] * b) * (1 - a) + (f[k] * (1 - b) + f[k + 1] * b) * a
    return { wear: mix(this.wear), loam: mix(this.loam) }
  }
  /** A wheel goes over it for `metres`. `slide` is 0 to 1, and `out` is the way that it throws the dirt: 1 right, -1 left. */
  pass(s: number, d: number, metres: number, slide: number, out: number) {
    const { lanes, wear, loam } = this, row = this.track.index(s), v = (d - this.edge) / LANE, cut = metres / this.track.step * (CUT.roll + CUT.slide * slide) * this.track.def.soft
    if (v < 0 || v > lanes - 1) return
    for (const [j, share] of [[Math.floor(v), 1 - v % 1], [Math.ceil(v), v % 1]]) {
      const k = row * lanes + j, dug = cut * share
      const used = Math.min(loam[k], dug * 1.4); loam[k] -= used // the loose stuff goes first
      const worn = Math.min(1 - wear[k], (dug - used / 1.4) * (1 - wear[k] * 0.4)); wear[k] += worn; this.cut += worn
      for (const [far, part] of [[3, 0.3], [5, 0.4], [7, 0.3]]) { // and lands in a fan
        const to = j + out * Math.round(far * (0.4 + slide * 0.8))
        if (to >= 0 && to < lanes) { const q = row * lanes + to; loam[q] = Math.min(1, loam[q] + dug * part * CUT.lands * (1 - wear[q] * 0.5)) }
      }
    }
    this.changed.add(row)
  }
}

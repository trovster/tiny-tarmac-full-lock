import { BIKE } from './Bike.ts'
import type { Bike, Drive } from './Bike.ts'
import type { Dirt } from './Dirt.ts'
import { clamp, wrap } from './Track.ts'
import type { RacingLine } from './Track.ts'

const WIDE = BIKE.halfWidth * 2, LONG = BIKE.halfLength * 2
/** How the rivals ride: how far ahead they aim (m, and s), how sharply they steer, how much of the grip they plan on, how far out they like the tail, and how hard they expect to slow down (m/s²). */
const STYLE = { reach: 5, look: 0.5, gain: 1.2, grip: 0.8, slip: 0.72, slow: 5 }
/** Other ways round to think about, in metres out from the shortest. */
const WAYS = [0, 1.5, 3, 4.5, 6, 8, 10]

/** Rides one bike: slides it round the corners, moves out as the short way round gets rough, pulls out to pass, and spends its boost on the straights. */
export class Driver {
  readonly bike: Bike
  private line: RacingLine
  private limits: Float32Array
  /** 0 keeps out of the way, 1 doesn't move over for anyone. */
  nerve = 0.5
  /** Multiplies its speed in the corners. */
  pace = 1
  /** Which way round it has settled on (m out from the shortest), and when it will think again (s). */
  wide = 0
  private think: number
  private aside = 0

  constructor(bike: Bike, line: RacingLine, turn = 0) {
    this.bike = bike; this.line = line; this.think = 0.5 + turn * 0.13
    const { track } = line, n = line.curve.length, most = bike.hold(0, 0) * (BIKE.grip + BIKE.drive * Math.sin(STYLE.slip)) * STYLE.grip
    this.limits = line.curve.map(k => Math.min(90, Math.sqrt(most / Math.max(k, 1e-4))))
    for (let i = 2 * n - 1; i >= 0; i--) this.limits[i % n] = Math.min(this.limits[i % n], Math.sqrt(this.limits[(i + 1) % n] ** 2 + 2 * STYLE.slow * track.step))
  }
  /** Where to be at one point of the lap, going round `wide` metres out. */
  private at(s: number, wide: number) { const { track } = this.line, room = track.def.half - 1.2; return clamp(this.line.offset[track.index(s)] - track.bends[0].side * wide, -room, room) }
  /** Looks for the best dirt over the next few seconds. */
  private choose(dirt: Dirt) {
    let best = -Infinity, pick = this.wide
    for (const wide of WAYS) {
      let score = -0.028 * wide - (wide === this.wide ? 0 : 0.03)
      for (let far = 6; far < 60; far += 6) { const { wear, loam } = dirt.at(this.bike.s + far, this.at(this.bike.s + far, wide)); score += (loam * 0.5 - wear) / 9 }
      if (score > best) { best = score; pick = wide }
    }
    this.wide = pick
  }

  drive(dt: number, others: readonly Bike[]): Drive {
    const { bike, line: { track } } = this
    if (bike.dirt && (this.think -= dt) < 0) { this.think = 0.5; this.choose(bike.dirt) }
    const aim = bike.s + STYLE.reach + Math.max(0, bike.v) * STYLE.look, room = track.def.half - BIKE.halfWidth, want = this.at(aim, this.wide)
    let limit = this.limits[track.index(bike.s)] * this.pace * Math.sqrt(1 - 0.24 * bike.wear), shift = 0
    const near = others.flatMap(o => o === bike ? [] : [{ v: o.v, d: o.d, gap: track.gap(bike.s, o.s) }])
    // Pull out to pass a slower bike ahead, or sit behind it if there's no room.
    for (const o of near) {
      if (o.gap <= 0 || o.gap > 10 + Math.max(0, bike.v - o.v) * 1.4 || o.v > bike.v + 2) continue
      if (Math.abs(o.d - (want + shift)) < WIDE + 0.5) {
        const side = o.d > room - 3 ? -1 : o.d < 3 - room ? 1 : bike.d >= o.d ? 1 : -1
        shift = clamp(o.d + side * (WIDE + 0.8), -room, room) - want
      }
      if (o.gap < LONG + 1.4 && Math.abs(o.d - bike.d) < WIDE - 0.2) limit = Math.min(limit, Math.max(5, o.v * (0.97 + this.nerve * 0.04)))
    }
    this.aside += clamp(shift - this.aside, -7 * dt, 7 * dt)
    let target = clamp(want + this.aside, -room, room)
    // Leave room for a bike alongside: a polite rider a lot, and a rude one a coat of paint.
    const space = WIDE + 0.8 - this.nerve * 0.6
    for (const o of near) if (Math.abs(o.gap) < LONG + 0.4) target = o.d > bike.d ? Math.min(target, o.d - space) : Math.max(target, o.d + space)
    target = clamp(target, -room, room)

    // How hard it has to turn to get there, and so how far out the tail has to be. Then steer in or on full lock until it is.
    const p = track.beside(aim, target), dx = p.x - bike.x, dz = p.z - bike.z, need = 2 * Math.sin(wrap(Math.atan2(dx, dz) - bike.way)) / Math.max(3, Math.hypot(dx, dz)) * bike.v ** 2
    const hold = bike.hold(bike.wear, bike.loam), grip = hold * BIKE.grip, hard = Math.abs(need), over = bike.v - limit
    const slip = hard < grip * 0.95 ? BIKE.loose * need / grip : Math.sign(need) * clamp(Math.asin(clamp((hard - grip) / (hold * BIKE.drive), 0, 0.88)), BIKE.loose, 0.95)
    const c = track.at(bike.s + bike.v * 0.22).curve, corner = Math.sign(-c) === Math.sign(need) && hard > grip * 0.8 // the throttle has to stay open to get round
    const far = bike.slip * Math.sign(-c), hang = corner && far > 0.25 && Math.abs(slip) - far < 0.12 && slip * Math.sign(-c) > 0.3 // near enough: full lock, and hang on
    const steer = bike.v < 4 ? clamp(-wrap(Math.atan2(dx, dz) - bike.yaw) * 2, -1, 1) : hang ? Math.sign(-c) : clamp(-(slip + (slip - bike.slip) * STYLE.gain) / (corner ? BIKE.bend : BIKE.straight), -1, 1)
    let slowest = 90
    for (let far = 0; far < 14 + bike.v * 0.7; far += 4) slowest = Math.min(slowest, this.limits[track.index(bike.s + far)])
    const boost = slowest > bike.v + 3 && over < -2 && Math.abs(bike.slip) < 0.3 && bike.v > 12 && (bike.boosting ? bike.charge > 0 : bike.charge > 0.7 - this.nerve * 0.4) ? 1 : 0
    return { steer, throttle: over < 0 ? 1 : clamp(0.9 - over * 0.45, corner ? 0.7 : 0, 1), boot: over > 4 ? 1 : 0, boost }
  }
}

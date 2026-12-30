import { clamp, VERGE, wrap } from './Track.ts'
import type { Track } from './Track.ts'
import type { Dirt } from './Dirt.ts'

export interface Drive { steer: number; throttle: number; boot: number; boost: number }
export const COAST: Drive = { steer: 0, throttle: 0, boot: 0, boost: 0 }

/** What every bike shares. Oversized for the track, like everything in Tiny Tarmac. */
export const BIKE = {
  halfWidth: 0.72, halfLength: 1.75,
  top: 34, // m/s
  accel: 17, // m/s² from rest, falling to nothing at top speed
  boot: 11, // there are no brakes: this is a steel shoe on the end of a leg
  reverse: 6,
  grip: 12.5, // the most the tyres turn the bike on their own (m/s²)
  drive: 15, // and what the back wheel adds, spinning, with the bike right across the track
  /** Sliding (rad): where the tail lets go, as far as steering swings it in a bend and on a straight, and the least and most that full lock holds it at. */
  loose: 0.22, bend: 0.98, straight: 0.42, hold: [0.3, 0.8] as [number, number],
  /** How quickly the tail goes out, comes back, and settles by itself (per second). */
  swing: 4.2, back: 3.4, settle: 2.2,
  /** Boost: more push and more speed. A full gauge lasts `lasts` seconds, and `fill` is what a slide on full lock adds each second. */
  boost: { push: 13, top: 1.17, lasts: 2.2, fill: 0.34 },
}
export type Model = 'shovel' | 'flo' | 'gaffer' | 'nonna'
/** `corner` is grip, and `rough` how little it minds the ruts. */
export interface BikeDef { id: Model; name: string; note: string; colour: number; number: number; top: number; accel: number; corner: number; rough: number }
/** A little better at one thing each, as a share of the standard bike. */
export const BIKES: BikeDef[] = [
  { id: 'shovel', name: 'Shovel', note: 'Built for this. No brakes, no regrets', colour: 0xff8a3a, number: 7, top: 1, accel: 1, corner: 1.02, rough: 1 },
  { id: 'flo', name: 'Flo', note: 'Big engine, wide bars, likes it flat', colour: 0xd8352c, number: 66, top: 1.045, accel: 0.97, corner: 0.97, rough: 0.92 },
  { id: 'gaffer', name: 'Gaffer', note: 'Older than the track, and less bothered', colour: 0x2f7d55, number: 1, top: 0.98, accel: 0.96, corner: 1, rough: 1.5 },
  { id: 'nonna', name: 'Nonna', note: 'A scooter. Nobody had the heart', colour: 0x7ccbd6, number: 82, top: 0.965, accel: 1.14, corner: 1.005, rough: 0.98 },
]

/** What the garage has in stock. Each bike comes in one of these. */
export const PAINTS: [name: string, colour: number][] = [
  ['Marmalade', 0xff8a3a], ['Post box', 0xd8352c], ['Custard', 0xffc23d], ['Racing green', 0x2f7d55],
  ['Duck egg', 0x7ccbd6], ['Council blue', 0x3f7fd0], ['Plum', 0x8d5bd1], ['Milk', 0xf3ead6],
]

/**
 * An arcade speedway bike. It has a speed, a way it is going and a way it is pointing, and the angle between those is the slide.
 * Steering into a bend throws the tail out, and the slide, with the back wheel spinning, is what turns the bike. Steering the other way,
 * on full lock, holds the slide where it is all the way round. Letting go picks the bike up again.
 */
export class Bike {
  readonly track: Track
  readonly def: BikeDef
  /** What it's riding on. Without one, the track is always fresh. */
  dirt?: Dirt
  x = 0; z = 0
  /** Where the bike points, and which way it is going. */
  yaw = 0; way = 0
  v = 0
  /** On the track: how far round (m) and how far right of the middle (m). */
  s = 0; d = 0
  /** Angle from the track's direction. */
  angle = 0
  curve = 0
  /** Half the width of the track here (m). */
  half = 0
  steer = 0; throttle = 0
  booted = false; boosting = false
  /** 0 to 1. */
  charge = 0
  /** How hard it is sliding, 0 to 1. */
  slide = 0
  /** Sliding one way and steering the other, which is the whole idea. */
  locked = false
  /** A wheel off the edge of the track. */
  off = false
  /** How cut up the track is under it, and how much loose dirt is on it, 0 to 1. */
  wear = 0; loam = 0
  /** How much dirt it is wearing, 0 to 1. */
  mud = 0
  /** Hardest knock since the game last read it (m/s). */
  hit = 0
  /** Share of the standard power: how rivals are made slower. */
  power = 1

  constructor(track: Track, def: BikeDef) { this.track = track; this.def = def }

  reset(s: number, d: number) {
    const p = this.track.beside(s, d)
    Object.assign(this, { x: p.x, z: p.z, yaw: p.yaw, way: p.yaw, v: 0, steer: 0, throttle: 0, slide: 0, hit: 0, off: false, locked: false, booted: false, boosting: false, s: this.track.lap(s) })
    this.settle()
  }
  get top() { return BIKE.top * this.def.top * this.power }
  /** Which way the tail is out, and how far (rad): positive when the bike points left of where it's going. */
  get slip() { return wrap(this.yaw - this.way) }
  /** How well a spot on the track grips, as a share of a fresh one. */
  hold(wear: number, loam: number) { return this.def.corner * this.track.def.grip * (1 - 0.3 * wear / this.def.rough + 0.15 * loam) }
  /** How far out the tail has to be to follow a bend from here, as near as full lock can hold it. */
  private balance(curve: number, grip: number) {
    const r = 1 / Math.abs(curve) + this.d * Math.sign(-curve), need = this.v ** 2 / Math.max(8, r) / grip
    return clamp(Math.asin(clamp((need - BIKE.grip) / BIKE.drive, 0, 0.99)), ...BIKE.hold)
  }
  /** How much of the bike reaches out sideways across the track (m). */
  private get reach() { return Math.abs(Math.cos(this.angle)) * BIKE.halfWidth + Math.abs(Math.sin(this.angle)) * BIKE.halfLength }

  step(dt: number, { steer, throttle, boot, boost }: Drive) {
    this.steer = steer; this.throttle = throttle
    this.boosting = boost > 0 && this.charge > 0 && this.v > 2
    if (this.boosting) this.charge = Math.max(0, this.charge - dt / BIKE.boost.lasts)
    this.booted = boot > 0 && this.v > 0.5
    const { wear, loam } = this.dirt?.at(this.s, this.d) ?? { wear: 0, loam: 0 }, rut = wear / this.def.rough
    this.wear = wear; this.loam = loam

    // Throttle, and boot.
    let slip = this.slip
    const drive = this.booted ? 0 : Math.max(throttle, this.boosting ? 1 : 0), top = this.top * (this.boosting ? BIKE.boost.top : 1) * (1 - 0.13 * rut) * (this.off ? 0.7 : 1), along = Math.cos(slip)
    if (boot > 0) this.v = this.v > 0.3 ? Math.max(0, this.v - BIKE.boot * boot * dt) : Math.max(-BIKE.reverse, this.v - BIKE.accel * 0.5 * dt)
    else if (drive > 0) {
      const push = BIKE.accel * this.def.accel * (0.55 + 0.45 * this.power) * throttle * Math.max(0, 1 - (Math.max(0, this.v) / top) ** 2) * 1.3 * along + (this.boosting ? BIKE.boost.push * Math.max(0, 1 - this.v / top) * 2 : 0)
      this.v += (this.v < 0 ? BIKE.boot * 2 : push) * dt
    } else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 5 * dt)
    if (this.v > top) this.v = Math.max(top, this.v - (this.off ? 20 : 8) * dt)
    this.v -= this.v * Math.sin(slip) ** 2 * 0.42 * dt // going sideways slows it down

    // Steering swings the tail, not the bike. Then the slide turns the bike, as hard as the dirt allows.
    const speed = Math.abs(this.v), left = -steer * Math.sign(this.v || 1)
    if (this.v < 4) { // too slow to slide
      this.yaw = wrap(this.yaw + left * 2.3 * Math.min(1, speed / 3) * dt)
      this.way = wrap(this.yaw - slip * Math.max(0, 1 - 8 * dt)); this.locked = false; this.slide = 0
    } else {
      const c = this.track.at(this.s + speed * 0.22).curve, bend = -Math.sign(c), out = Math.sign(slip) || 1, far = Math.abs(slip), grip = this.hold(wear, loam)
      this.locked = !!bend && bend === out && far > 0.16 && left * out < -0.15
      if (this.locked && drive > 0 && speed > 9) this.charge = Math.min(1, this.charge + BIKE.boost.fill * dt)
      const want = this.locked ? out * this.balance(c, grip) : left * (bend && bend === Math.sign(left) ? BIKE.bend : BIKE.straight)
      const rate = this.locked ? BIKE.swing : Math.abs(left) < 0.15 ? BIKE.settle : (want - slip) * out > 0 ? BIKE.swing : BIKE.back
      slip += (want - slip) * Math.min(1, rate * dt)
      slip += Math.sin(this.s * 0.9 + this.d * 2.1) * rut * Math.min(1, speed / 20) * 2.2 * dt // ruts grab the wheels
      const pull = grip * (BIKE.grip * Math.min(1, far / BIKE.loose) + BIKE.drive * drive * Math.sin(far)) / speed
      this.way = wrap(this.way + Math.min(pull * dt, far) * out)
      if (!bend && Math.abs(left) < 0.15 && Math.abs(this.angle) < 0.6) this.way = wrap(this.way - (this.angle - slip) * 0.9 * dt) // it wants to go straight on a straight
      this.yaw = wrap(this.way + slip)
      this.slide = clamp((Math.abs(slip) - 0.16) * 2, 0, 1)
    }

    this.x += Math.sin(this.way) * this.v * dt; this.z += Math.cos(this.way) * this.v * dt
    this.settle()
    if (speed > 1) this.dirt?.pass(this.s, this.d, speed * dt, this.slide * (0.4 + 0.6 * drive), slip < 0 ? -1 : 1)
    this.barrier(dt)
    this.off = Math.abs(this.d) + this.reach * 0.6 > this.half
  }

  /** Works out where on the track the bike is. */
  settle() {
    const at = this.track.locate(this.x, this.z, this.s)
    this.s = at.s; this.d = at.d; this.curve = at.frame.curve; this.half = at.frame.half; this.angle = wrap(this.yaw - at.frame.yaw)
  }
  /** Keeps the whole bike, not just its middle, inside the fence. A graze costs little, and head-on costs nearly everything. */
  private barrier(dt: number) {
    const limit = this.half + VERGE - this.reach
    if (Math.abs(this.d) <= limit) return
    const side = Math.sign(this.d), road = wrap(this.yaw - this.angle), rx = -Math.cos(road), rz = Math.sin(road), over = Math.abs(this.d) - limit
    this.x -= rx * side * over; this.z -= rz * side * over; this.d = side * limit
    let vx = Math.sin(this.way) * this.v, vz = Math.cos(this.way) * this.v
    const into = (vx * rx + vz * rz) * side
    if (into > 0) {
      this.hit = Math.max(this.hit, into)
      vx -= rx * side * into * 1.25; vz -= rz * side * into * 1.25
      this.head(vx, vz)
      this.v *= 1 - Math.min(0.35, into * 0.018)
    }
    this.v -= this.v * Math.min(1, 0.55 * dt) // scraping along it, which never quite stops you
    // Swing the front back towards the track.
    const along = Math.cos(this.angle) < 0 ? Math.PI : 0, turn = wrap(along - this.angle) * Math.min(1, 5 * dt)
    this.yaw = wrap(this.yaw + turn); this.angle = wrap(this.angle + turn)
  }
  /** Sets the speed and direction from a velocity, keeping reverse as reverse. */
  private head(vx: number, vz: number) {
    const back = vx * Math.sin(this.yaw) + vz * Math.cos(this.yaw) < 0 ? -1 : 1
    this.v = Math.hypot(vx, vz) * back
    if (Math.abs(this.v) > 0.5) this.way = Math.atan2(vx * back, vz * back)
  }
  get velocity(): [number, number] { return [Math.sin(this.way) * this.v, Math.cos(this.way) * this.v] }
  /** A bump from another bike: moved apart by (px, pz), and its velocity changed by (dx, dz). */
  knock(px: number, pz: number, dx: number, dz: number) {
    const [vx, vz] = this.velocity
    this.x += px; this.z += pz
    this.hit = Math.max(this.hit, Math.hypot(dx, dz))
    this.head(vx + dx, vz + dz)
    this.settle(); this.barrier(0)
  }
}

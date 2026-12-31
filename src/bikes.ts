import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roundel } from './roundel'
import { Batch, shade } from './Shapes'
import type { Colour, Place } from './Shapes'
import type { Bike, BikeDef, Model } from './game/Bike'
import { clamp } from './game/Track'

const DARK = 0x26272d, BLACK = 0x17181c, CHROME = 0xd3d8dd, STEEL = 0x8f959d, CREAM = 0xf3ead6, YELLOW = 0xffbe3d, LEATHER = 0x8a5533, BRASS = 0xd2a546, SKIN = 0xe3b48c, SUIT = 0x33353f
const BODY = 0xffffff // in the painted parts, white is whatever colour the bike is
const SIZE = 1.6 // everything is drawn life size, then made bigger, as everything in Tiny Tarmac is

/** Forwards is +z, and left is +x. */
type V = [x: number, y: number, z: number]
const pair = (f: (side: number) => void) => { f(-1); f(1) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const solid = (p: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g }

/** A few parts of a bike that move together, sorted by what they are made of. */
class Kit {
  /** Painted, and everything else. */
  paint = new Batch(); trim = new Batch()
  lamp = new Batch(); tail = new Batch()
  badges: { p: number[]; uv: number[] } = { p: [], uv: [] }

  /** A box with soft edges, with its middle at `y`, unlike Batch's boxes. */
  soft(b: Batch, colour: Colour, w: number, h: number, d: number, place: Place = {}, r = Math.min(w, h, d) * 0.32) { b.add(new RoundedBoxGeometry(w, h, d, 2, r), colour, place); return this }
  ring(b: Batch, colour: Colour, r: number, thick: number, place: Place = {}) { b.add(new TorusGeometry(r, thick, 8, 22), colour, place); return this }
  ball(b: Batch, colour: Colour, r: number, place: Place = {}) { b.add(new SphereGeometry(r, 18, 12), colour, place); return this }
  /** A tube from one point to another. */
  rod(a: V, b: V, r: number, colour: Colour = CHROME, to = this.trim, end = r) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z), l = Math.hypot(flat, y)
    to.add(new CylinderGeometry(end, r, l, 10).translate(0, l / 2, 0), colour, { x: a[0], y: a[1], z: a[2], ry: Math.atan2(x, z), rx: Math.atan2(flat, y) }); return this
  }
  /** Tubes joined end to end, with a ball in each joint. */
  pipe(points: V[], r: number, colour: Colour = CHROME, to = this.trim) { points.slice(1).forEach((p, i) => { this.rod(points[i], p, r, colour, to); if (i < points.length - 2) to.add(new SphereGeometry(r, 8, 6), colour, { x: p[0], y: p[1], z: p[2] }) }); return this }
  /** Something round lying across the bike, with its middle at x. */
  drum(b: Batch, colour: Colour, r: number, wide: number, [x, y, z]: V, sides = 20) { b.add(new CylinderGeometry(r, r, wide, sides), colour, { x, y, z, rz: Math.PI / 2 }); return this }
  /** A smooth skin over slices from back to front. The higher `square` is, the boxier. */
  loft(b: Batch, colour: Colour, slices: [z: number, y: number, wide: number, high: number][], square = 2, x = 0) {
    const n = 20, fine = slices.flatMap((s, i) => i ? [0.25, 0.5, 0.75, 1].map(t => s.map((v, k) => { const p = slices[Math.max(0, i - 2)][k], a = slices[i - 1][k], c = slices[Math.min(slices.length - 1, i + 1)][k]; return k ? Math.max(0.002, 0.5 * (2 * a + (v - p) * t + (2 * p - 5 * a + 4 * v - c) * t * t + (3 * a - p - 3 * v + c) * t ** 3)) : mix(a, v, t) })) : [s])
    const rings = fine.map(([z, y, w, h]) => Array.from({ length: n }, (_, j): V => { const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / square; return [x + Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(s) * Math.abs(s) ** e * h, z] })), p: number[] = []
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < n; j++) { const q = (j + 1) % n; p.push(...rings[k][j], ...rings[k][q], ...rings[k + 1][q], ...rings[k][j], ...rings[k + 1][q], ...rings[k + 1][j]) }
    for (const [ring, way] of [[rings[0], 1], [rings[rings.length - 1], -1]] as const) { const y = ring.reduce((a, r) => a + r[1], 0) / n; for (let j = 0; j < n; j++) { const a = ring[j], c = ring[(j + 1) % n]; p.push(x, y, a[2], ...(way > 0 ? [...c, ...a] : [...a, ...c])) } }
    b.add(solid(p), colour); return this
  }
  /** A mudguard round part of a wheel, from one angle to another: 0 is straight ahead, and it goes up and over the top. */
  guard(b: Batch, colour: Colour, [y, z]: [number, number], r: number, wide: number, from: number, to: number) {
    b.add(new TorusGeometry(r, 0.022, 8, 22, to - from).rotateZ(from).scale(1, 1, wide / 0.044).rotateY(-Math.PI / 2), colour, { y, z }); return this
  }
  /** The bike's number on a flat plate. Without any turning it faces forwards. */
  number([x, y, z]: V, r: number, turn: Place = {}) {
    const b = new Batch().add(new PlaneGeometry(r * 2, r * 2), 0xffffff, { x, y, z, ...turn }).geometry()
    this.badges.p.push(...b.attributes.position.array as Float32Array)
    this.badges.uv.push(...[0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1]); return this
  }
  /** A cylinder with cooling fins, and a head on the end of it. */
  barrel(foot: V, head: V, r = 0.085, fins = 8) {
    const x = head[0] - foot[0], y = head[1] - foot[1], z = head[2] - foot[2], turn = { rx: Math.atan2(Math.hypot(x, z), y), ry: Math.atan2(x, z) }
    this.rod(foot, head, r * 0.72, STEEL)
    for (let i = 0; i < fins; i++) { const [px, py, pz] = between(foot, head, (i + 0.8) / (fins + 0.6)); this.soft(this.trim, i > fins - 3 ? CHROME : 0xaab0b7, r * 2.2, 0.011, r * 2.2, { x: px, y: py, z: pz, ...turn }, 0.005) }
    this.soft(this.trim, DARK, r * 1.5, 0.05, r * 1.7, { x: head[0], y: head[1], z: head[2], ...turn }, 0.02)
  }
  /** A chain round two sprockets, on the side `x`. */
  chain(x: number, [y0, z0, r0]: [number, number, number], [y1, z1, r1]: [number, number, number]) {
    this.drum(this.trim, STEEL, r0, 0.012, [x, y0, z0]).drum(this.trim, STEEL, r1, 0.012, [x, y1, z1])
    for (const s of [-1, 1]) this.rod([x, y0 + s * r0, z0], [x, y1 + s * r1, z1], 0.011, 0x4a4c55)
  }
}

/** Where a bike's wheels, handlebars and rider go. */
interface Shape {
  /** Radius of the wheels, where the back and front ones are, and how fat the tyres are. */
  wheel: number; back: number; front: number; fat: number
  /** Middle of the steering head [y, z], and how far the fork leans back (rad). */
  head: [number, number]; rake: number
  /** The left grip, the hips [y, z], how far the rider leans forwards (rad), and the left foot when it is up. */
  grip: V; hips: [number, number]; crouch: number; peg: V
  spokes?: number; rim: number; wall?: number
}
const SHAPES: Record<Model, Shape> = {
  shovel: { wheel: 0.345, back: -0.68, front: 0.72, fat: 0.045, head: [0.83, 0.44], rake: 0.36, grip: [0.43, 0.99, 0.2], hips: [0.92, -0.3], crouch: 0.52, peg: [0.17, 0.38, -0.1], spokes: 18, rim: CHROME },
  flo: { wheel: 0.345, back: -0.7, front: 0.74, fat: 0.062, head: [0.84, 0.44], rake: 0.42, grip: [0.46, 1.02, 0.16], hips: [0.93, -0.32], crouch: 0.34, peg: [0.2, 0.4, -0.16], spokes: 18, rim: BRASS },
  gaffer: { wheel: 0.355, back: -0.68, front: 0.72, fat: 0.04, head: [0.8, 0.42], rake: 0.4, grip: [0.37, 0.98, 0.06], hips: [0.97, -0.34], crouch: 0.2, peg: [0.18, 0.37, 0], spokes: 20, rim: 0x3a3c46 },
  nonna: { wheel: 0.235, back: -0.56, front: 0.62, fat: 0.058, head: [0.86, 0.36], rake: 0.3, grip: [0.31, 1.03, 0.28], hips: [0.9, -0.3], crouch: 0.1, peg: [0.14, 0.33, 0.1], rim: CREAM, wall: CREAM },
}

/** The frame, engine, tank and seat of each. */
const FRAMES: Record<Model, (k: Kit, s: Shape) => void> = {
  /** A speedway bike: an engine lying down, a tank the size of a loaf, one gear and no brakes. */
  shovel(k, s) {
    const T = 0xc9ced4, r = 0.017
    k.pipe([[0, 0.86, 0.43], [0, 0.8, -0.16], [0, 0.72, -0.36]], 0.02, T).pipe([[0, 0.76, 0.46], [0, 0.34, 0.32], [0, 0.25, 0.1], [0, 0.25, -0.22]], 0.02, T)
    pair(x => k.pipe([[x * 0.04, 0.27, -0.2], [x * 0.09, s.wheel, s.back], [x * 0.07, 0.72, -0.36]], r, T).pipe([[x * 0.02, 0.74, -0.34], [x * 0.09, 0.83, -0.62], [x * 0.06, 0.72, -0.9]], 0.012, T).rod([x * 0.09, s.wheel, s.back], [x * 0.08, 0.76, -0.78], 0.01, T))
    k.drum(k.trim, 0x9aa0a8, 0.12, 0.19, [0, 0.36, -0.04]).drum(k.trim, STEEL, 0.085, 0.24, [0, 0.36, -0.04]); k.barrel([0, 0.41, 0.04], [0, 0.54, 0.3], 0.092, 9)
    k.soft(k.trim, 0x5a5d66, 0.12, 0.1, 0.12, { y: 0.62, z: 0.14, rx: -0.4 }).drum(k.trim, BRASS, 0.035, 0.1, [-0.02, 0.62, 0.06]).soft(k.trim, 0x2f3138, 0.11, 0.13, 0.16, { y: 0.6, z: -0.06 }) // carburettor and filter
    k.drum(k.trim, 0x6d717a, 0.1, 0.05, [0.12, 0.44, -0.24]).drum(k.trim, CHROME, 0.055, 0.07, [0.13, 0.44, -0.24]).chain(0.11, [0.36, -0.04, 0.045], [0.44, -0.24, 0.09]); k.chain(0.13, [0.44, -0.24, 0.045], [s.wheel, s.back, 0.12])
    k.soft(k.paint, BODY, 0.02, 0.09, 0.4, { x: 0.17, y: 0.46, z: -0.42, rx: 0.2 }, 0.009)
    k.pipe([[-0.04, 0.5, 0.34], [-0.12, 0.42, 0.38], [-0.17, 0.28, 0.26], [-0.18, 0.28, -0.1]], 0.026, 0xb08d6a).rod([-0.18, 0.28, -0.06], [-0.19, 0.36, -0.62], 0.055, 0xb9bec5).rod([-0.19, 0.36, -0.6], [-0.19, 0.38, -0.7], 0.034, DARK)
    k.loft(k.paint, BODY, [[-0.14, 0.86, 0.045, 0.035], [-0.04, 0.88, 0.085, 0.07], [0.14, 0.895, 0.11, 0.085], [0.28, 0.89, 0.09, 0.07], [0.35, 0.87, 0.045, 0.04]], 2.4)
    pair(x => k.soft(k.trim, CREAM, 0.012, 0.03, 0.26, { x: x * 0.103, y: 0.9, z: 0.12 }, 0.005)); k.drum(k.trim, CHROME, 0.032, 0.001, [0, 0.9, 0]).ball(k.trim, CHROME, 0.034, { y: 0.985, z: 0.17, sy: 0.5 })
    k.soft(k.trim, BLACK, 0.19, 0.05, 0.36, { y: 0.83, z: -0.34, rx: 0.1 }).guard(k.paint, BODY, [s.wheel, s.back], 0.42, 0.17, 0.95, 2.95).soft(k.trim, BLACK, 0.27, 0.3, 0.02, { y: 0.23, z: -1.13, rx: 0.1 }, 0.008) // the flap that saves the one behind
    pair(x => k.soft(k.trim, CREAM, 0.012, 0.22, 0.24, { x: x * 0.112, y: 0.68, z: -0.76 }, 0.005).number([x * 0.12, 0.68, -0.76], 0.105, { ry: x * Math.PI / 2 }))
    pair(x => k.drum(k.trim, STEEL, 0.016, 0.1, [x * 0.16, 0.33, -0.1]))
  },
  /** An American flat tracker: a big V-twin, two loud pipes, and handlebars wide enough to dry washing on. */
  flo(k, s) {
    const T = 0x2b2c33
    k.pipe([[0, 0.88, 0.42], [0, 0.82, -0.2], [0, 0.72, -0.42]], 0.024, T)
    pair(x => k.pipe([[x * 0.02, 0.8, 0.45], [x * 0.09, 0.36, 0.34], [x * 0.1, 0.24, 0.2], [x * 0.1, 0.24, -0.26], [x * 0.09, 0.6, -0.36], [x * 0.05, 0.8, -0.26]], 0.019, T).pipe([[x * 0.1, 0.34, -0.26], [x * 0.11, s.wheel, s.back]], 0.024, T).rod([x * 0.12, s.wheel + 0.02, s.back + 0.04], [x * 0.1, 0.72, -0.5], 0.018, CHROME).rod([x * 0.12, s.wheel + 0.1, s.back + 0.07], [x * 0.105, 0.66, -0.53], 0.034, YELLOW))
    k.soft(k.trim, 0x9aa0a8, 0.22, 0.2, 0.34, { y: 0.35, z: 0 }, 0.07).drum(k.trim, STEEL, 0.1, 0.27, [0, 0.35, 0.03]).drum(k.trim, CHROME, 0.055, 0.29, [0, 0.35, 0.03]).drum(k.trim, 0x6d717a, 0.09, 0.28, [0, 0.36, -0.2])
    k.barrel([0, 0.43, 0.07], [0, 0.68, 0.23], 0.095, 9); k.barrel([0, 0.43, -0.03], [0, 0.7, -0.13], 0.095, 9)
    for (const z of [0.05, 0.0]) k.drum(k.trim, 0x3a3c46, 0.052, 0.09, [-0.13, 0.62, z - 0.02])
    for (const [a, y] of [[0.26, 0.58], [-0.16, 0.66]]) k.pipe([[-0.09, 0.66, a], [-0.17, 0.62, a + 0.02], [-0.19, y, a - 0.12], [-0.19, y, -0.36]], 0.026, 0xc7a27a).rod([-0.19, y, -0.34], [-0.2, y + 0.03, -0.82], 0.028, CHROME, k.trim, 0.052).rod([-0.2, y + 0.03, -0.815], [-0.2, y + 0.031, -0.83], 0.045, BLACK)
    k.soft(k.trim, DARK, 0.02, 0.16, 0.36, { x: -0.235, y: 0.65, z: -0.3 }, 0.009); k.chain(0.14, [0.36, -0.2, 0.045], [s.wheel, s.back, 0.12])
    k.loft(k.paint, BODY, [[-0.18, 0.89, 0.06, 0.045], [-0.08, 0.9, 0.11, 0.075], [0.12, 0.93, 0.145, 0.1], [0.28, 0.93, 0.125, 0.095], [0.38, 0.92, 0.06, 0.055]], 2.5)
    pair(x => k.soft(k.trim, CREAM, 0.014, 0.05, 0.34, { x: x * 0.136, y: 0.94, z: 0.11, ry: x * 0.05 }, 0.006).soft(k.trim, BLACK, 0.016, 0.012, 0.34, { x: x * 0.139, y: 0.9, z: 0.11, ry: x * 0.05 }, 0.005)); k.ball(k.trim, CHROME, 0.04, { y: 1.03, z: 0.16, sy: 0.5 })
    k.loft(k.trim, BLACK, [[-0.52, 0.89, 0.1, 0.05], [-0.4, 0.845, 0.115, 0.045], [-0.22, 0.85, 0.09, 0.045], [-0.14, 0.87, 0.06, 0.03]], 3)
    k.loft(k.paint, BODY, [[-1.02, 0.94, 0.05, 0.02], [-0.92, 0.9, 0.11, 0.06], [-0.72, 0.84, 0.125, 0.085], [-0.48, 0.78, 0.115, 0.06], [-0.34, 0.76, 0.08, 0.03]], 2.8)
    pair(x => k.soft(k.trim, CREAM, 0.014, 0.24, 0.27, { x: x * 0.135, y: 0.8, z: -0.7 }, 0.006).number([x * 0.144, 0.8, -0.7], 0.115, { ry: x * Math.PI / 2 }))
    pair(x => k.drum(k.trim, STEEL, 0.018, 0.12, [x * 0.19, 0.35, -0.16]))
  },
  /** From about 1930: a flat tank, a sprung saddle, a brass lamp and a tin of sandwiches. */
  gaffer(k, s) {
    const T = 0x1f2025
    k.pipe([[0, 0.86, 0.4], [0, 0.82, -0.28]], 0.02, T).pipe([[0, 0.68, 0.45], [0, 0.65, -0.24]], 0.018, T).pipe([[0, 0.72, 0.45], [0, 0.26, 0.24], [0, 0.24, -0.22], [0, 0.82, -0.3]], 0.02, T)
    pair(x => k.pipe([[x * 0.03, 0.27, -0.22], [x * 0.09, s.wheel, s.back], [x * 0.03, 0.8, -0.32]], 0.015, T))
    k.loft(k.paint, BODY, [[-0.26, 0.745, 0.05, 0.058], [-0.2, 0.745, 0.075, 0.075], [0.3, 0.77, 0.08, 0.082], [0.4, 0.775, 0.035, 0.06]], 5)
    pair(x => { k.soft(k.trim, CREAM, 0.012, 0.085, 0.4, { x: x * 0.078, y: 0.758, z: 0.03, rx: -0.03 }, 0.005).soft(k.paint, BODY, 0.014, 0.05, 0.32, { x: x * 0.081, y: 0.758, z: 0.03, rx: -0.03 }, 0.005) }); for (const z of [-0.12, 0.2]) k.drum(k.trim, BRASS, 0.001, 0.001, [0, 0.8, z]).ball(k.trim, BRASS, 0.03, { y: 0.855, z, sy: 0.7 })
    k.drum(k.trim, 0x9aa0a8, 0.115, 0.14, [0, 0.35, 0.05]).drum(k.trim, BRASS, 0.04, 0.17, [0, 0.35, 0.05]).soft(k.trim, 0x7c828b, 0.12, 0.17, 0.2, { y: 0.36, z: -0.17 }, 0.05); k.barrel([0, 0.43, 0.06], [0, 0.6, 0.07], 0.08, 8)
    pair(x => k.rod([x * 0.07, 0.36, 0.13], [x * 0.055, 0.62, 0.1], 0.008, BRASS)); k.drum(k.trim, BRASS, 0.04, 0.09, [0, 0.57, -0.07]).soft(k.trim, BRASS, 0.05, 0.1, 0.05, { x: 0.05, y: 0.58, z: -0.12 }, 0.015)
    k.pipe([[-0.05, 0.6, 0.14], [-0.1, 0.52, 0.22], [-0.13, 0.27, 0.16], [-0.14, 0.27, -0.6]], 0.024, CHROME).rod([-0.14, 0.27, -0.4], [-0.14, 0.27, -0.78], 0.045, CHROME).soft(k.trim, CHROME, 0.02, 0.11, 0.2, { x: -0.14, y: 0.27, z: -0.87 }, 0.009) // the fishtail
    k.chain(0.1, [0.36, -0.17, 0.05], [s.wheel, s.back, 0.11]); k.soft(k.trim, T, 0.03, 0.05, 0.5, { x: 0.12, y: 0.47, z: -0.42, rx: 0.02 }, 0.012)
    k.loft(k.trim, LEATHER, [[-0.5, 0.9, 0.1, 0.03], [-0.4, 0.92, 0.135, 0.04], [-0.28, 0.905, 0.09, 0.035], [-0.14, 0.91, 0.035, 0.022]], 2.2)
    pair(x => { for (let i = 0; i < 5; i++) k.ring(k.trim, CHROME, 0.026, 0.006, { x: x * 0.08, y: 0.79 + i * 0.022, z: -0.45, rx: Math.PI / 2 }) })
    k.guard(k.paint, BODY, [s.wheel, s.back], 0.415, 0.13, 0.5, 3.3); pair(x => k.rod([x * 0.09, s.wheel, s.back], [x * 0.06, 0.64, -0.98], 0.008, T).rod([x * 0.09, 0.8, -0.44], [x * 0.09, 0.83, -0.96], 0.01, T).rod([x * 0.09, 0.83, -0.94], [x * 0.09, s.wheel, s.back], 0.008, T))
    k.soft(k.trim, LEATHER, 0.24, 0.15, 0.22, { y: 0.92, z: -0.83 }, 0.03); for (const x of [-0.06, 0.06]) k.soft(k.trim, 0x5d3820, 0.022, 0.158, 0.228, { x, y: 0.92, z: -0.83 }, 0.008)
    pair(x => k.soft(k.trim, CREAM, 0.012, 0.23, 0.23, { x: x * 0.12, y: 0.62, z: -0.72 }, 0.005).number([x * 0.128, 0.62, -0.72], 0.105, { ry: x * Math.PI / 2 }).drum(k.trim, STEEL, 0.018, 0.12, [x * 0.17, 0.32, 0]))
    k.tail.add(new SphereGeometry(0.026, 10, 8), 0xffffff, { y: 0.76, z: -1.02 })
  },
  /** A scooter with its shopping. */
  nonna(k) {
    k.loft(k.paint, BODY, [[-0.92, 0.5, 0.05, 0.05], [-0.86, 0.5, 0.15, 0.14], [-0.68, 0.51, 0.2, 0.2], [-0.42, 0.5, 0.19, 0.2], [-0.2, 0.47, 0.12, 0.17], [-0.12, 0.42, 0.07, 0.1]], 2.5) // the back
    pair(x => k.loft(k.paint, shade(BODY, 0.96), [[-0.86, 0.42, 0.02, 0.06], [-0.76, 0.42, 0.075, 0.13], [-0.56, 0.43, 0.1, 0.16], [-0.34, 0.43, 0.075, 0.13], [-0.22, 0.42, 0.02, 0.06]], 2.2, x * 0.17).pipe([[x * 0.245, 0.33, -0.76], [x * 0.275, 0.33, -0.56], [x * 0.245, 0.33, -0.34]], 0.01, CHROME))
    for (let i = 0; i < 4; i++) k.soft(k.trim, BLACK, 0.012, 0.012, 0.13, { x: -0.268, y: 0.42 + i * 0.03, z: -0.55 }, 0.004)
    k.soft(k.paint, BODY, 0.36, 0.05, 0.46, { y: 0.27, z: 0.08 }, 0.02); for (let i = -2; i <= 2; i++) k.soft(k.trim, BLACK, 0.022, 0.014, 0.4, { x: i * 0.065, y: 0.3, z: 0.07 }, 0.005)
    // The leg shield, bent round the knees, with a chrome edge.
    const at = (u: number, v: number): V => [u * mix(0.17, 0.27, Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.62)), 0.28 + v * 0.56, 0.31 + v * 0.05 - u * u * 0.09], sheet: number[] = [], thick = 0.018, N = 8
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q = (a: number, b: number, o: number): V => { const [x, y, z] = at(a / N * 2 - 1, b / N); return [x, y, z + o] }; for (const [o, way] of [[thick, 1], [0, -1]]) { const [a, b, c, d] = [q(i, j, o), q(i + 1, j, o), q(i + 1, j + 1, o), q(i, j + 1, o)]; sheet.push(...(way > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat()) } }
    k.paint.add(solid(sheet), BODY)
    pair(x => k.pipe(Array.from({ length: 10 }, (_, i) => { const p = at(x, i / 9); return [p[0], p[1], p[2] + 0.01] as V }), 0.013)); k.pipe(Array.from({ length: 7 }, (_, i) => { const p = at(i / 3 - 1, 1); return [p[0], p[1], p[2] + 0.01] as V }), 0.013)
    k.soft(k.paint, BODY, 0.1, 0.5, 0.05, { y: 0.58, z: 0.37, rx: -0.09 }, 0.02).soft(k.trim, DARK, 0.03, 0.09, 0.02, { y: 0.74, z: 0.415 }, 0.008).soft(k.trim, CREAM, 0.3, 0.17, 0.1, { y: 0.56, z: 0.24 }, 0.03) // horn, and a glovebox
    k.loft(k.trim, LEATHER, [[-0.72, 0.755, 0.1, 0.035], [-0.62, 0.77, 0.145, 0.05], [-0.36, 0.76, 0.14, 0.05], [-0.16, 0.765, 0.1, 0.045], [-0.1, 0.76, 0.05, 0.025]], 2.8).pipe([[0.14, 0.74, -0.62], [0.14, 0.74, -0.2]], 0.008, CREAM).pipe([[-0.14, 0.74, -0.62], [-0.14, 0.74, -0.2]], 0.008, CREAM)
    // The rack, with the shopping on it.
    pair(x => k.pipe([[x * 0.13, 0.66, -0.74], [x * 0.13, 0.76, -0.8], [x * 0.13, 0.77, -1.06]], 0.011)); for (const z of [-0.84, -0.94, -1.04]) k.rod([-0.13, 0.77, z], [0.13, 0.77, z], 0.008)
    k.soft(k.trim, 0xc99a5a, 0.32, 0.17, 0.27, { y: 0.87, z: -0.93 }, 0.03); for (let i = 0; i < 4; i++) k.soft(k.trim, 0xa87840, 0.33, 0.014, 0.28, { y: 0.81 + i * 0.04, z: -0.93 }, 0.005)
    k.rod([0.05, 0.86, -0.98], [0.13, 1.22, -1.06], 0.032, 0xd9a05a).rod([-0.01, 0.86, -0.93], [-0.02, 1.16, -0.96], 0.032, 0xe0ab66).ball(k.trim, 0xd8352c, 0.045, { x: -0.09, y: 0.97, z: -0.88 }).ball(k.trim, 0xd8352c, 0.045, { x: -0.1, y: 0.97, z: -0.98 }).ball(k.trim, 0x5f8a3f, 0.055, { x: 0.05, y: 0.97, z: -0.86 }).ball(k.trim, YELLOW, 0.04, { x: -0.03, y: 0.98, z: -0.83 })
    k.rod([-0.12, 0.24, -0.5], [-0.17, 0.23, -0.94], 0.034, CHROME); k.soft(k.trim, CHROME, 0.09, 0.075, 0.03, { y: 0.52, z: -0.92 }, 0.012); k.soft(k.tail, 0xffffff, 0.07, 0.05, 0.03, { y: 0.52, z: -0.94 }, 0.012)
    pair(x => k.number([x * 0.278, 0.47, -0.56], 0.095, { ry: x * Math.PI / 2 }))
  },
}

/** The fork, handlebars, and whatever is bolted to them. Drawn where they are when it's going straight. */
const FORKS: Record<Model, (k: Kit, s: Shape) => void> = {
  shovel(k, s) {
    pair(x => k.rod([x * 0.075, 0.93, 0.42], [x * 0.075, 0.46, 0.6], 0.018, CHROME).rod([x * 0.075, 0.6, 0.545], [x * 0.075, 0.4, 0.62], 0.024, DARK).rod([x * 0.075, 0.41, 0.615], [x * 0.075, s.wheel, s.front], 0.016, STEEL).rod([x * 0.07, 0.5, 0.52], [x * 0.075, s.wheel, s.front], 0.009, YELLOW))
    for (const [y, z] of [[0.92, 0.425], [0.76, 0.485]]) k.soft(k.trim, DARK, 0.2, 0.03, 0.07, { y, z, rx: s.rake * -0.6 }, 0.012)
    k.guard(k.paint, BODY, [s.wheel, s.front], 0.405, 0.1, 0.75, 2.2)
    k.soft(k.trim, CREAM, 0.22, 0.22, 0.014, { y: 0.88, z: 0.53, rx: -0.3 }, 0.006).number([0, 0.88, 0.541], 0.1, { rx: -0.3 })
    bars(k, s, 0.11, 0.05)
  },
  flo(k, s) {
    pair(x => k.rod([x * 0.09, 0.95, 0.4], [x * 0.09, 0.56, 0.62], 0.022, CHROME).rod([x * 0.09, 0.62, 0.585], [x * 0.09, s.wheel, s.front], 0.031, DARK))
    for (const y of [0, 1, 2, 3, 4]) pair(x => k.ring(k.trim, 0x3a3c46, 0.028, 0.007, { x: x * 0.09, y: 0.63 + y * 0.025, z: 0.58 - y * 0.0135, rx: Math.PI / 2 - 0.5 }))
    for (const [y, z] of [[0.94, 0.41], [0.78, 0.5]]) k.soft(k.trim, STEEL, 0.25, 0.035, 0.08, { y, z, rx: -0.3 }, 0.014)
    k.soft(k.trim, CREAM, 0.26, 0.24, 0.014, { y: 0.9, z: 0.56, rx: -0.25 }, 0.006).soft(k.paint, BODY, 0.28, 0.035, 0.018, { y: 1.02, z: 0.525, rx: -0.25 }, 0.008).number([0, 0.89, 0.572], 0.105, { rx: -0.25 })
    bars(k, s, 0.12, 0.06)
  },
  gaffer(k, s) {
    const T = 0x1f2025
    pair(x => k.pipe([[x * 0.05, 0.9, 0.44], [x * 0.075, 0.62, 0.55], [x * 0.075, s.wheel, s.front]], 0.014, T).pipe([[x * 0.05, 0.9, 0.44], [x * 0.075, 0.66, 0.61], [x * 0.075, s.wheel, s.front]], 0.012, T)) // girders
    for (let i = 0; i < 7; i++) k.ring(k.trim, CHROME, 0.032, 0.008, { y: 0.71 + i * 0.024, z: 0.515 - i * 0.004, rx: Math.PI / 2 })
    k.guard(k.paint, BODY, [s.wheel, s.front], 0.415, 0.12, 0.2, 2.5); pair(x => k.rod([x * 0.075, s.wheel, s.front], [x * 0.05, 0.42, s.front + 0.4], 0.007, T))
    k.drum(k.trim, BRASS, 0.001, 0.001, [0, 0.9, 0.6]).ball(k.trim, BRASS, 0.09, { y: 0.88, z: 0.6, sz: 0.8 }).ring(k.trim, BRASS, 0.088, 0.014, { y: 0.88, z: 0.63 }); k.lamp.add(new SphereGeometry(0.084, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1).rotateX(Math.PI / 2), 0xffffff, { y: 0.88, z: 0.63 })
    k.rod([0.12, 0.98, 0.38], [0.15, 1.0, 0.56], 0.012, BRASS, k.trim, 0.04).ball(k.trim, BLACK, 0.035, { x: 0.11, y: 0.98, z: 0.34 }) // a horn, for sheep
    bars(k, s, 0.05, -0.02)
  },
  nonna(k, s) {
    k.rod([0, 0.9, 0.35], [0, 0.36, 0.52], 0.028, STEEL).pipe([[0.09, 0.4, 0.5], [0.09, s.wheel, s.front]], 0.022, STEEL)
    k.loft(k.paint, BODY, [[0.32, 0.36, 0.05, 0.04], [0.42, 0.44, 0.09, 0.09], [0.6, 0.46, 0.105, 0.1], [0.78, 0.4, 0.095, 0.09], [0.88, 0.31, 0.05, 0.05]], 2.4).soft(k.trim, CHROME, 0.016, 0.03, 0.2, { y: 0.565, z: 0.62 }, 0.007)
    k.loft(k.paint, BODY, [[0.22, 1.01, 0.05, 0.03], [0.3, 1.02, 0.1, 0.055], [0.42, 1.0, 0.09, 0.075], [0.47, 0.99, 0.08, 0.075]], 2.3).ring(k.trim, CHROME, 0.078, 0.013, { y: 0.99, z: 0.475 }); k.lamp.add(new SphereGeometry(0.074, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(Math.PI / 2), 0xffffff, { y: 0.99, z: 0.475 })
    pair(x => k.rod([x * 0.06, 1.02, 0.31], [s.grip[0] * x * 0.8, s.grip[1], s.grip[2]], 0.026, BODY, k.paint).rod([s.grip[0] * x * 0.74, s.grip[1], s.grip[2]], [s.grip[0] * x * 1.2, s.grip[1], s.grip[2] - 0.02], 0.026, BLACK).rod([x * 0.16, 1.03, 0.33], [x * 0.24, 1.2, 0.32], 0.007).ball(k.trim, CHROME, 0.05, { x: x * 0.25, y: 1.22, z: 0.32, sz: 0.4 }))
    k.soft(k.trim, 0xffffff, 0.34, 0.2, 0.008, { y: 1.13, z: 0.44, rx: -0.35 }, 0.004) // a very small windscreen, and a tea towel
    k.number([0, 0.7, 0.45], 0.1)
  },
}
/** Handlebars: up from the clamp, out, and back to the grips, with a clutch lever and nothing at all on the other side. */
function bars(k: Kit, s: Shape, rise: number, brace: number) {
  const [x, y, z] = s.grip, foot = s.head[0] + 0.1, at = s.head[1] - 0.03
  pair(q => k.pipe([[0, foot, at], [q * 0.08, foot, at], [q * 0.17, foot + rise, at + 0.01], [q * x * 0.76, y, z + 0.06], [q * x * 1.16, y, z - 0.03]], 0.014, CHROME).rod([q * x * 0.8, y, z + 0.05], [q * x * 1.17, y, z - 0.032], 0.022, BLACK))
  if (brace > 0) k.rod([-0.16, foot + rise * 0.9, at + 0.01], [0.16, foot + rise * 0.9, at + 0.01], 0.01).soft(k.paint, BODY, 0.18, 0.05, 0.05, { y: foot + rise * 0.9, z: at + 0.01 }, 0.02)
  k.rod([x * 0.74, y, z + 0.08], [x * 1.1, y - 0.01, z + 0.05], 0.007)
}

/** Whoever is on it, from the hips up. Drawn sitting bolt upright, with the hips at 0. */
const RIDERS: Record<Model, (k: Kit) => void> = {
  shovel(k) { torso(k, SUIT); helmet(k, 0xffffff) },
  flo(k) { torso(k, 0xf3ead6); helmet(k, 0x26272d); k.loft(k.trim, 0xb5552c, [[-0.42, 0.4, 0.02, 0.025], [-0.34, 0.5, 0.045, 0.05], [-0.24, 0.6, 0.045, 0.05], [-0.14, 0.64, 0.03, 0.03]], 2) }, // and a ponytail
  gaffer(k) {
    torso(k, 0x6b4429); face(k)
    k.paint.add(new SphereGeometry(0.168, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), BODY, { y: 0.74 }); k.ring(k.trim, LEATHER, 0.166, 0.014, { y: 0.74, rx: Math.PI / 2 })
    pair(x => k.soft(k.trim, LEATHER, 0.03, 0.16, 0.13, { x: x * 0.142, y: 0.67, z: -0.01 }, 0.012).ring(k.trim, BRASS, 0.042, 0.012, { x: x * 0.055, y: 0.8, z: 0.15, rx: -0.4 }).ball(k.trim, 0x3a4a52, 0.036, { x: x * 0.055, y: 0.8, z: 0.148, sz: 0.4 }).ball(k.trim, 0xffffff, 0.034, { x: x * 0.032, y: 0.635, z: 0.148, sx: 1.5, sy: 0.7 })) // goggles, and a moustache
    k.loft(k.trim, 0xd8352c, [[-0.42, 0.44, 0.05, 0.012], [-0.3, 0.52, 0.045, 0.014], [-0.12, 0.54, 0.04, 0.03]], 2).ring(k.trim, 0xd8352c, 0.09, 0.034, { y: 0.545, rx: Math.PI / 2 }) // a scarf in the wind
  },
  nonna(k) {
    torso(k, 0x8d5bd1); face(k)
    k.paint.add(new SphereGeometry(0.17, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), BODY, { y: 0.725, z: -0.015, rx: -0.2 }); k.soft(k.trim, CREAM, 0.05, 0.02, 0.26, { y: 0.885, z: -0.02, rx: -0.1 }, 0.008)
    k.ball(k.trim, 0xd5d8dc, 0.07, { y: 0.62, z: -0.16 }).ball(k.trim, 0xd5d8dc, 0.05, { y: 0.66, z: -0.12 }) // a bun
    pair(x => k.ring(k.trim, BLACK, 0.036, 0.008, { x: x * 0.048, y: 0.71, z: 0.138 })); k.rod([-0.015, 0.71, 0.142], [0.015, 0.71, 0.142], 0.006, BLACK)
    k.soft(k.trim, CREAM, 0.3, 0.42, 0.03, { y: 0.2, z: 0.13, rx: -0.05 }, 0.012); for (let i = 0; i < 6; i++) k.ball(k.trim, i % 2 ? 0xd8352c : 0x5f8a3f, 0.018, { x: (i % 3 - 1) * 0.09, y: 0.1 + Math.floor(i / 3) * 0.16, z: 0.148, sz: 0.4 }) // she came straight from the kitchen
  },
}
function torso(k: Kit, suit: number) {
  k.loft(k.trim, suit, [[-0.13, 0.1, 0.13, 0.09], [-0.06, 0.12, 0.165, 0.15], [0.05, 0.12, 0.165, 0.15], [0.12, 0.1, 0.12, 0.08]], 2.4)
  k.soft(k.trim, suit, 0.33, 0.34, 0.225, { y: 0.31 }, 0.09).soft(k.trim, suit, 0.42, 0.13, 0.2, { y: 0.45 }, 0.06).rod([0, 0.46, 0], [0, 0.6, 0.015], 0.062, shade(suit, 0.8))
  k.soft(k.paint, BODY, 0.348, 0.3, 0.244, { y: 0.31 }, 0.07); pair(x => k.soft(k.trim, CREAM, 0.012, 0.24, 0.12, { x: x * 0.174, y: 0.3 }, 0.005)) // the bib, with a number on its back
  k.number([0, 0.325, -0.1265], 0.118, { ry: Math.PI }).number([0, 0.33, 0.1265], 0.085)
}
const face = (k: Kit) => k.ball(k.trim, SKIN, 0.146, { y: 0.7 }).ball(k.trim, shade(SKIN, 0.9), 0.024, { y: 0.685, z: 0.148 })
function helmet(k: Kit, stripe: number) {
  k.ball(k.paint, BODY, 0.172, { y: 0.72, sz: 1.08 }).loft(k.paint, BODY, [[0.0, 0.62, 0.12, 0.06], [0.1, 0.62, 0.115, 0.055], [0.19, 0.63, 0.06, 0.045]], 2.6) // with a chin guard
  k.trim.add(new SphereGeometry(0.176, 16, 7, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.39, Math.PI * 0.19), BLACK, { y: 0.72, sz: 1.09 }); k.trim.add(new SphereGeometry(0.179, 16, 5, Math.PI * 0.27, Math.PI * 0.46, Math.PI * 0.42, Math.PI * 0.13), 0xff9d2e, { y: 0.72, sz: 1.09 })
  k.trim.add(new TorusGeometry(0.176, 0.006, 6, 24, Math.PI).scale(1, 1, 7).rotateY(Math.PI / 2), stripe, { y: 0.725, sz: 1.06 }); k.soft(k.paint, BODY, 0.24, 0.018, 0.16, { y: 0.83, z: 0.2, rx: 0.12 }, 0.008)
}

function wheel(s: Shape) {
  const b = new Batch(), r = s.wheel, lay = { rz: Math.PI / 2 }, t = s.fat, hub = r - t * 2, turned = (c: Colour, p: [number, number][]) => b.add(new LatheGeometry(p.map(([a, x]) => new Vector2(a, x)), 36), c, lay)
  turned(0x232429, Array.from({ length: 11 }, (_, i) => { const a = -Math.PI * (0.62 - i * 0.124); return [r - t + Math.cos(a) * t, Math.sin(a) * t * 1.08] }))
  for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, y = Math.cos(a) * (r - 0.004), z = Math.sin(a) * (r - 0.004); for (const x of i % 2 ? [0] : [-0.55, 0.55]) b.box(0x2f3138, t * 0.75, 0.014, 0.034, { x: x * t, y: y * 0.985, z: z * 0.985, rx: a }) }
  if (s.wall) pair(x => b.add(new TorusGeometry(r - t, 0.012, 6, 30).rotateY(Math.PI / 2), s.wall!, { x: x * t * 1.02 }))
  turned(s.rim, [[hub + 0.02, -t * 0.62], [hub, -t * 0.6], [hub - 0.012, 0], [hub, t * 0.6], [hub + 0.02, t * 0.62]]); turned(s.rim, [[hub + 0.02, t * 0.62], [hub + 0.012, 0], [hub + 0.02, -t * 0.62]])
  b.add(new CylinderGeometry(0.03, 0.03, 0.16, 14), STEEL, lay)
  if (s.spokes) {
    pair(x => b.add(new CylinderGeometry(0.05, 0.05, 0.014, 16), CHROME, { ...lay, x: x * 0.055 }))
    for (let i = 0; i < s.spokes * 2; i++) { const a = i / s.spokes * Math.PI, side = i % 2 ? 1 : -1, l = hub - 0.035, bend = side * 0.0; b.add(new CylinderGeometry(0.0038, 0.0038, l, 5).translate(0, l / 2 + 0.035, 0), CHROME, { x: side * 0.05, rx: a, rz: side * 0.17 + bend }) }
  } else { b.add(new CylinderGeometry(hub, hub, 0.03, 26), s.rim, lay); pair(x => { b.add(new SphereGeometry(0.075, 16, 8), CHROME, { x: x * 0.02, sx: 0.55 }); for (let i = 0; i < 5; i++) b.add(new CylinderGeometry(0.014, 0.014, 0.012, 8), DARK, { ...lay, x: x * 0.02, y: Math.cos(i * 1.257) * hub * 0.72, z: Math.sin(i * 1.257) * hub * 0.72 }) }) }
  return toCreasedNormals(b.geometry(), 0.7)
}

/** Lengths of a rider's bones (m). */
const BONES = { arm: [0.31, 0.3], leg: [0.45, 0.45] }
/** Part of an arm or a leg, standing on its joint: [radius at the bottom, radius at the top]. */
function bone(l: number, [a, b]: [number, number], colour: Colour, extra?: (k: Kit) => void) {
  const k = new Kit(); k.rod([0, 0, 0], [0, l, 0], a, colour, k.trim, b).ball(k.trim, colour, a).ball(k.trim, colour, b, { y: l }); extra?.(k)
  return toCreasedNormals(k.trim.geometry(), 0.7)
}
const boot = (k: Kit, steel: boolean, colour: Colour = BLACK) => { k.soft(k.trim, colour, 0.1, 0.09, 0.26, { y: 0.03, z: 0.05 }, 0.035).rod([0, 0.04, -0.03], [0, 0.2, -0.03], 0.058, colour, k.trim, 0.068); for (const y of [0.1, 0.16]) k.soft(k.trim, STEEL, 0.125, 0.018, 0.1, { y, z: -0.02 }, 0.007); if (steel) k.soft(k.trim, CHROME, 0.112, 0.03, 0.275, { y: -0.018, z: 0.05 }, 0.013) }

interface Part { paint: BufferGeometry; trim: BufferGeometry; badges: BufferGeometry; lamp?: BufferGeometry; tail?: BufferGeometry }
interface Built { frame: Part; fork: Part; rider: Part; right: Part; wheel: BufferGeometry; upper: BufferGeometry; lower: BufferGeometry; thigh: BufferGeometry; shin: BufferGeometry; boot: BufferGeometry }
const built = new Map<Model, Built>() // each bike is only made once; its colour and number are added when it's drawn
const LEGS: Record<Model, number> = { shovel: SUIT, flo: 0x33353f, gaffer: 0x4c4a3f, nonna: 0x5a4a78 }, SLEEVES: Record<Model, number> = { shovel: SUIT, flo: 0xf3ead6, gaffer: 0x6b4429, nonna: 0x8d5bd1 }
function build(id: Model) {
  let c = built.get(id)
  if (!c) {
    const s = SHAPES[id], smooth = (b: Batch) => toCreasedNormals(b.geometry(), 0.62)
    const part = (make: (k: Kit) => void, y = 0, z = 0): Part => {
      const k = new Kit(); make(k)
      const badges = solid(k.badges.p); badges.setAttribute('uv', new BufferAttribute(new Float32Array(k.badges.uv), 2)); badges.computeVertexNormals()
      const p = { paint: smooth(k.paint), trim: smooth(k.trim), badges, lamp: k.lamp.geometry(), tail: k.tail.geometry() }
      for (const g of Object.values(p)) g.translate(0, -y, -z)
      return p
    }
    const [arm, fore] = BONES.arm, [thigh, shin] = BONES.leg, legs = LEGS[id], sleeve = SLEEVES[id]
    const right = part(k => { // the right foot never leaves its peg, so that leg is all one piece
      const hip: V = [-0.09, s.hips[0], s.hips[1]], foot: V = [-s.peg[0], s.peg[1] + 0.1, s.peg[2] - 0.03], knee = joint(new Vector3(...hip), new Vector3(...foot), thigh, shin, new Vector3(-0.35, 0.3, 1)), m: V = [knee.x, knee.y, knee.z]
      k.rod(hip, m, 0.092, legs, k.trim, 0.07).ball(k.trim, legs, 0.071, { x: m[0], y: m[1], z: m[2] }).rod(m, foot, 0.069, legs, k.trim, 0.055).ball(k.trim, STEEL, 0.05, { x: m[0] - 0.012, y: m[1] + 0.01, z: m[2] + 0.035 })
      const b = new Kit(); boot(b, false, id === 'nonna' ? 0xf27fb2 : id === 'gaffer' ? 0x4a2f1c : BLACK); k.trim.add(b.trim.geometry(), 0x26272d, { x: foot[0], y: foot[1] - 0.07, z: foot[2] + 0.02 })
    })
    const slippers = id === 'nonna' ? 0xf27fb2 : id === 'gaffer' ? 0x4a2f1c : BLACK, b = new Kit(); boot(b, id !== 'nonna', slippers)
    built.set(id, c = {
      frame: part(k => FRAMES[id](k, s)), right, fork: part(k => FORKS[id](k, s), ...s.head), rider: part(RIDERS[id]), wheel: wheel(s),
      upper: bone(arm, [0.066, 0.052], sleeve), lower: bone(fore, [0.052, 0.042], sleeve, k => k.soft(k.trim, id === 'gaffer' ? LEATHER : id === 'nonna' ? SKIN : BLACK, 0.09, 0.11, 0.1, { y: fore - 0.01 }, 0.035)),
      thigh: bone(thigh, [0.092, 0.07], legs), shin: bone(shin, [0.069, 0.055], legs, k => k.ball(k.trim, STEEL, 0.05, { y: 0.02, z: 0.035 })), boot: toCreasedNormals(b.trim.geometry(), 0.7),
    })
  }
  return c
}
/** Where a knee or an elbow goes: `a` to `c` through two bones, bending towards `pole`. */
const dir = new Vector3(), bend = new Vector3()
function joint(a: Vector3, c: Vector3, first: number, second: number, pole: Vector3, out = new Vector3()) {
  const far = clamp(dir.subVectors(c, a).length(), 0.05, first + second - 0.002); dir.normalize()
  const along = (first ** 2 - second ** 2 + far ** 2) / (2 * far), off = Math.sqrt(Math.max(0, first ** 2 - along ** 2))
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
  return out.copy(a).addScaledVector(dir, along).addScaledVector(bend, off)
}

const MUD = new Color(0x5a3a1e)
/** Paint that gets muddy, from the bottom up and in splodges. `level` is shared by every part of one bike. */
function muddy<T extends MeshPhongMaterial | MeshLambertMaterial>(m: T, level: { value: number }) {
  m.onBeforeCompile = shader => {
    shader.uniforms.uMud = level; shader.uniforms.uEarth = { value: MUD }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSpot; uniform float uMud; uniform vec3 uEarth;
      float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.);
        #define H(o) fract(sin(dot(i + o, vec3(12.99, 78.23, 37.72))) * 43758.55)
        return mix(mix(mix(H(e.xxx), H(e.yxx), f.x), mix(H(e.xyx), H(e.yyx), f.x), f.y), mix(mix(H(e.xxy), H(e.yxy), f.x), mix(H(e.xyy), H(e.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float splat = lump(vSpot * 5.) * .6 + lump(vSpot * 13.) * .4, reach = uMud * 1.55 - (vSpot.y - .2) * .62;
      diffuseColor.rgb = mix(diffuseColor.rgb, uEarth * (.8 + .4 * splat), smoothstep(-.05, .05, reach - splat) * step(.001, uMud) * .94);`)
  }
  return m
}
const lamps = new MeshBasicMaterial({ color: 0xfff2cf }), lift = new Color(0xffffff)
const trim = new MeshPhongMaterial({ vertexColors: true, specular: 0x6f6f6f, shininess: 60 })
const flames = (() => { let g: BufferGeometry | undefined; return () => g ??= new Batch().cone(0xffd27a, 0.06, 0.75, { rx: -Math.PI / 2 }, 9).cone(0xff7a3d, 0.09, 0.45, { rx: -Math.PI / 2 }, 9).geometry() })()
const fire = new MeshBasicMaterial({ vertexColors: true })
/** Bikes are lifted and warmed under floodlights, so that they still stand out. Goes for every bike made after it. */
export const vehicleMood = (glow: number) => { lift.setRGB(1 + glow * 1.5, 1 + glow * 1.15, 1 + glow * 0.65); trim.color.copy(lift) }

const UP = new Vector3(0, 1, 0), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), pole = new Vector3()
/** A bike and its rider: the tail hangs out, the bars go to the other lock, and a steel shoe goes down. */
export class BikeModel {
  readonly root = new Group()
  private lean = new Group()
  private fork = new Group()
  private rider = new Group()
  /** All of whoever is on it. */
  private crew = new Group()
  private wheels: Mesh[]
  private arms: [Mesh, Mesh][]
  private leg: [Mesh, Mesh]
  private boot: Mesh
  private flame: Mesh
  private mud = { value: 0 }
  private own: [MeshPhongMaterial, MeshLambertMaterial, MeshBasicMaterial]
  private shape: Shape
  private axis: Vector3
  private spin = 0; private tilt = 0; private lock = 0; private out = 1; private squat = 0; private last = 0; private y = 0.12
  constructor(def: BikeDef, colour: number, number: number) {
    const c = build(def.id), s = this.shape = SHAPES[def.id], coat = muddy(new MeshPhongMaterial({ vertexColors: true, color: new Color(colour).multiply(lift), specular: 0x8a8a8a, shininess: 65 }), this.mud), badge = muddy(new MeshLambertMaterial({ map: roundel(number), alphaTest: 0.5, color: lift }), this.mud), tail = new MeshBasicMaterial({ color: 0xc8322a })
    this.own = [coat, badge, tail]
    const add = (to: Group, g: BufferGeometry, m: Mesh['material'], cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = cast; to.add(o); return o }
    for (const [to, p] of [[this.lean, c.frame], [this.fork, c.fork], [this.rider, c.rider], [this.crew, c.right]] as const) { add(to, p.paint, coat); add(to, p.trim, trim); add(to, p.badges, badge, false); if (p.lamp?.attributes.position.count) add(to, p.lamp, lamps, false); if (p.tail?.attributes.position.count) add(to, p.tail, tail, false) }
    this.axis = new Vector3(0, Math.cos(s.rake), -Math.sin(s.rake))
    this.fork.position.set(0, ...s.head); this.rider.position.set(0, ...s.hips)
    this.wheels = [add(this.lean, c.wheel, trim), add(this.fork, c.wheel, trim)]
    this.wheels[0].position.set(0, s.wheel, s.back); this.wheels[1].position.set(0, s.wheel - s.head[0], s.front - s.head[1])
    this.arms = [-1, 1].map(() => [add(this.crew, c.upper, trim), add(this.crew, c.lower, trim)]) as [Mesh, Mesh][]
    this.leg = [add(this.crew, c.thigh, trim), add(this.crew, c.shin, trim)]; this.boot = add(this.crew, c.boot, trim)
    this.flame = add(this.lean, flames(), fire, false); this.flame.visible = false; this.flame.position.set(...({ shovel: [-0.19, 0.38, -0.72], flo: [-0.2, 0.65, -0.84], gaffer: [-0.14, 0.27, -0.97], nonna: [-0.17, 0.23, -0.95] } as Record<Model, V>)[def.id])
    this.crew.add(this.rider); this.lean.add(this.fork, this.crew); this.root.add(this.lean); this.root.scale.setScalar(SIZE)
  }
  /** On its stand, with nobody on it, for the garage. */
  park() { this.crew.visible = false; this.lean.rotation.z = 0.12; this.fork.quaternion.setFromAxisAngle(this.axis, 0.28) }
  /** Stretches two bones from one point to another. */
  private limb([a, b]: [Mesh, Mesh], from: Vector3, to: Vector3, [first, second]: number[]) {
    const mid = joint(from, to, first, second, pole, v3)
    a.position.copy(from); a.quaternion.setFromUnitVectors(UP, dir.subVectors(mid, from).normalize())
    b.position.copy(mid); b.quaternion.setFromUnitVectors(UP, dir.subVectors(to, mid).normalize())
  }
  update(c: Bike, dt: number, time: number) {
    const s = this.shape, ease = dt ? 1 - Math.exp(-10 * dt) : 1, pace = Math.min(1, Math.abs(c.v) / 20), slip = c.v > 3 ? c.slip : 0, rut = c.wear * pace
    // Its back wheel is near where the tail swings from, and it sits down in the ruts.
    this.y += (0.2 - c.wear * 0.1 + c.loam * 0.06 - this.y) * ease
    this.root.position.set(c.x, this.y + rut * (Math.sin(time * 31) + Math.sin(time * 47 + 1)) * 0.035, c.z); this.root.rotation.y = c.yaw
    const push = dt ? clamp((c.v - this.last) / dt, -20, 20) : 0; this.last = c.v
    const still = Math.abs(c.v) < 2.5, want = still ? 0.09 : clamp(slip * 0.72 - c.steer * 0.12 * pace, -0.68, 0.68)
    this.tilt += (want - this.tilt) * ease; this.lock += (clamp(-slip * 1.05 - c.steer * 0.22, -0.95, 0.95) - this.lock) * ease; this.squat += (push * 0.0028 - this.squat) * ease
    this.lean.rotation.set(-this.squat + rut * Math.sin(time * 29) * 0.012, 0, -this.tilt)
    this.fork.quaternion.setFromAxisAngle(this.axis, this.lock)
    this.rider.rotation.set(s.crouch - this.squat * 2 + (c.boosting ? 0.22 : 0), this.lock * 0.18, this.tilt * 0.62 + rut * Math.sin(time * 37) * 0.03) // stays more upright than the bike does
    this.spin += c.v * dt / (s.wheel * SIZE); this.wheels[1].rotation.x = this.spin; this.wheels[0].rotation.x += (c.v * (1 + c.slide * c.throttle) * dt) / (s.wheel * SIZE)
    this.rider.updateMatrix(); this.fork.updateMatrix()
    this.arms.forEach((arm, i) => {
      const x = i ? 1 : -1
      v1.set(x * 0.2, 0.455, 0).applyMatrix4(this.rider.matrix); v2.set(x * s.grip[0], s.grip[1] - s.head[0], s.grip[2] - s.head[1]).applyMatrix4(this.fork.matrix)
      pole.set(x, 0.35, -0.5); this.limb(arm, v1, v2, BONES.arm)
    })
    // The left foot: on its peg, or out and trailing along the ground, which stays level however far the bike leans.
    this.out += (Number(still || c.booted || slip > 0.3) - this.out) * (dt ? 1 - Math.exp(-8 * dt) : 1)
    const w = this.tilt, gx = 0.3 + s.hips[0] * Math.sin(w), gy = 0.1 + rut * 0.02, gz = s.hips[1] + 0.36
    v1.set(0.09, ...s.hips); v2.set(gx * Math.cos(w) - gy * Math.sin(w), gx * Math.sin(w) + gy * Math.cos(w), gz)
    v2.lerp(pole.set(s.peg[0], s.peg[1] + 0.1, s.peg[2] - 0.03), 1 - this.out)
    pole.set(0.35 + this.out * 0.25, 0.4, 1); this.limb(this.leg, v1, v2, BONES.leg)
    this.boot.position.copy(this.leg[1].position).add(v1.set(0, BONES.leg[1], 0).applyQuaternion(this.leg[1].quaternion)); this.boot.position.y -= 0.07
    this.boot.rotation.set(0, this.out * 0.3, w * this.out)
    this.mud.value = c.mud; this.flame.visible = c.boosting; if (c.boosting) this.flame.scale.set(1, 1, 1 + 0.15 * Math.sin(time * 70))
  }
  dispose() { for (const m of this.own) m.dispose() } // the shapes are shared, and stay
}

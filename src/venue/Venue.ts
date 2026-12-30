import { CanvasTexture, Color, ConeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import type { Material } from 'three'
import { glow } from '../game/Effects'
import { plot, VERGE } from '../game/Track'
import type { Track } from '../game/Track'
import type { Place } from '../game/Tracks'
import { Batch, flat, Grid, seeded, shade } from '../Shapes'
import { redTruck } from '../models'
import { Surface } from './Surface'
import { LAND, scatter } from './scenery'
import type { Kit, Pick, Plot } from './scenery'

const YELLOW = 0xffbe3d, INK = 0x24262c, MINT = 0xa5e08c, GREEN = 0x1f5a48, RED = 0xd8352c, WHITE = 0xf3ead6
const FLAGS = [MINT, YELLOW, 0x7fd8f5, WHITE, 0xff8f7a]
const CELL = 12, OUT = 6 // size of a plot of land (m), and how many of them are drawn outside the track
type XZ = [number, number]

/** Everything that stands still: the track, whatever is keeping people off it, and the place it was dug out of. */
export class Venue {
  readonly root = new Group()
  private leafMaterial = flat()
  private glassMaterial = new MeshLambertMaterial({ vertexColors: true })
  private pools?: InstancedMesh
  private crowd!: Crowd
  readonly surface: Surface
  /** Three bits of elastic across the start, which go up when the race does. */
  private tape = new Group()
  readonly track: Track
  /** Where the red truck from the delivery games is parked: beside the road, on every track. */
  truck?: { x: number; z: number; yaw: number }
  /** Beside the start, looking at it. */
  private stand?: { x: number; z: number; yaw: number }
  private lamps: { x: number; z: number }[] = []

  private constructor(track: Track) { this.track = track; this.surface = new Surface(track, LAND[track.def.place].earth) }
  /** Builds a venue in slices of a few milliseconds at most, so that it can go up while something else is on the screen. */
  static *build(track: Track): Generator<void, Venue> {
    yield* plot(track)
    const c = new Venue(track), rand = seeded(track.def.id.length * 977 + 13), pick: Pick = list => list[Math.floor(rand() * list.length)]
    const kit: Kit = { ground: new Grid(50), solid: new Grid(50), leaves: new Grid(50), glass: new Grid(50), rand, pick }
    c.stand = c.grandstand(kit); c.truck = c.space()
    if (c.truck) redTruck(kit.solid.put(c.truck, c.truck.yaw + 0.04))
    c.root.add(c.surface.mesh); c.start(kit); yield* c.verges(kit); yield* c.barriers(kit)
    yield* c.roadside(kit)
    yield* c.land(kit)
    c.crowd = new Crowd(c.stands(rand), rand); yield
    for (const [grid, material, cast] of [[kit.ground, flat(), false], [kit.solid, flat(), true], [kit.leaves, c.leafMaterial, true], [kit.glass, c.glassMaterial, false]] as const) for (const m of grid.meshes(material, cast)) { c.root.add(m); yield }
    c.root.add(c.crowd.root); c.lettering()
    return c
  }
  /** leaves: tint for every tree. glow: how brightly the windows and lamps are lit, 0 to 1. */
  mood(leaves: number, light: number) {
    this.leafMaterial.color.set(leaves).multiplyScalar(1 + light * 0.5)
    this.glassMaterial.color.set(light > 0.4 ? 0x6b5a48 : 0xffffff)
    this.glassMaterial.emissive.set(0xffc877).multiplyScalar(light)
    if (light < 0.4 || this.pools) return
    const m = new Matrix4()
    this.pools = new InstancedMesh(new PlaneGeometry(38, 38).rotateX(-Math.PI / 2), glow(128, 128, 0xffd9a0, (u, v) => 0.075 * light * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.5), this.lamps.length)
    this.lamps.forEach((l, i) => this.pools!.setMatrixAt(i, m.makeTranslation(l.x, 0.42, l.z)))
    this.pools.frustumCulled = false; this.root.add(this.pools)
  }
  update(time: number) { this.crowd.update(time) }
  /** Seconds since the start, or 0 if it hasn't yet. */
  tapes(time: number) { this.tape.position.y = Math.min(1, time / 0.16) * 3.1 }

  /** How far a place is outside the fences (m), on either side of the track. */
  private outside(x: number, z: number) { return this.track.outside(x, z) }
  /** Points along the track, `d` to the right of its middle. */
  private side(from: number, to: number, d: number): XZ[] {
    const { points } = this.track, n = points.length, out: XZ[] = []
    for (let i = from; i <= to; i++) { const p = points[(i + n) % n]; out.push([p.x - Math.cos(p.yaw) * d, p.z + Math.sin(p.yaw) * d]) }
    return out
  }
  /** The ground outside the fences, and the white line round the inside. */
  private *verges({ ground, solid, rand }: Kit) {
    const { track } = this, { half, place } = track.def, land = LAND[place], n = track.points.length, edge = half + VERGE
    for (let i = 0; i < n; i += 14) {
      const j = Math.min(n, i + 14), b = ground.at(track.points[i].x, track.points[i].z); b.offset = undefined
      for (const s of [-1, 1]) b.band(land.verge, this.side(i, j, s * (edge - 0.1)), this.side(i, j, s * (edge + 3)), 0.06)
      b.band(0xffffff, this.side(i, j, -half + 0.02), this.side(i, j, -half - 0.2), 0.29)
      for (let k = i; k < j; k += 2) if (rand() < 0.7) { // what the grader has pushed up against the fence
        const [[x, z]] = this.side(k, k, half + 0.4 + rand() * 0.6); solid.at(x, z).blob(shade(land.earth, 0.75 + rand() * 0.5), 0.16 + rand() * 0.4, { y: 0.06, sy: 0.4, ry: rand() * 6 }, 0)
      }
      yield
    }
  }
  /** The start: a line of chalk, six places to stand, and the tapes with a post at each end. */
  private start({ ground, solid }: Kit) {
    const { track } = this, { half } = track.def, f = track.at(0), b = ground.at(f.x, f.z), line = (s: number, d: number, l: number, w: number) => { const p = track.beside(s, d); b.quad(0xf7f1e2, w, l, p.x, p.z, 0.29, p.yaw) }
    b.offset = undefined
    line(-0.6, 0, 0.24, half * 2 - 0.2); for (let k = 0; k <= 6; k++) line(-2.6, (k - 3) * 2.7, 3.6, 0.1)
    const t = new Batch(), gate = track.beside(-0.5, 0)
    for (const s of [-1, 1]) {
      const p = track.beside(-0.5, s * (half + 0.55)), post = solid.put(p, p.yaw)
      for (let i = 0; i < 6; i++) post.cylinder(i % 2 ? WHITE : RED, 0.13, 0.75, { y: i * 0.75 }, 8)
      post.blob(YELLOW, 0.24, { y: 4.6 }); t.box(INK, 0.3, 1.1, 0.3, { x: s * (half + 0.55), y: 0.45 })
    }
    for (const y of [0.6, 0.98, 1.36]) t.box(0xffffff, half * 2 + 1, 0.05, 0.05, { y })
    this.tape.add(t.mesh(flat())); const g = new Group(); g.position.set(gate.x, 0, gate.z); g.rotation.y = gate.yaw; g.add(this.tape); this.root.add(g)
  }
  /** An air fence round the outside of the bends, walls along the straights, and something low round the inside. */
  private *barriers({ solid, rand }: Kit) {
    const { track } = this, { step, points, def } = track, n = points.length, every = 2
    for (const s of [-1, 1]) for (let i = 0; i < n; i += every) {
      if (i % 60 === 0) yield
      const at = s * (def.half + VERGE + 0.24), [a] = this.side(i, i, at), [c] = this.side(i + every, i + every, at), l = Math.hypot(c[0] - a[0], c[1] - a[1]) + 0.06, yaw = Math.atan2(c[0] - a[0], c[1] - a[1])
      const b = solid.put({ x: (a[0] + c[0]) / 2, z: (a[1] + c[1]) / 2 }, yaw), k = Math.floor(i / every)
      if (s === track.bends[0].side) b.box(Math.floor(k / 2) % 2 ? MINT : 0xffffff, 0.22, 0.34, l).box(0x8f959d, 0.34, 0.1, l)
      else if (track.bends.some(o => track.lap(i * step - o.from + 12) < o.to - o.from + 26)) { // it squashes, so that the rider doesn't
        const colour = [MINT, 0xffffff, INK][Math.floor(k / 3) % 3]
        for (const [y, r] of [[0.42, 0.46], [1.02, 0.4]]) b.cylinder(colour, r, l + 0.02, { y, z: -l / 2, rx: Math.PI / 2 }, 9)
        if (k % 3 === 0) b.box(0x59606b, 0.95, 1.5, 0.07, { z: -l / 2 })
      } else wall(b, def.place, k, l, rand)
    }
  }

  /** A stand full of people beside the start, on the outside of it. */
  private grandstand({ solid, rand }: Kit) {
    const { track } = this, side = -track.bends[0].side
    for (const s of [-12, 4, 20]) {
      const d = side * (track.at(0).half + VERGE + 8.6), p = track.beside(s, d)
      if ([-11, 0, 11].some(o => [-4, 4].some(q => { const e = track.beside(s + o, d + q); return this.outside(e.x, e.z) < 3 }))) continue
      const yaw = p.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2), b = solid.put(p, yaw), seats = [RED, WHITE, MINT, 0x3f7fd0] // looks at the road, which is along its +z
      for (let row = 0; row < 5; row++) {
        b.box(row % 2 ? 0x8f959d : 0x9da3aa, 21, 0.55 * (row + 1), 1.25, { z: 2.4 - row * 1.25 })
        for (let k = 0; k < 25; k++) {
          const x = -9.6 + k * 0.8, y = 0.55 * (row + 1), z = 2.3 - row * 1.25
          b.box(seats[Math.floor(k / 7) % 4], 0.6, 0.12, 0.5, { x, y, z })
          if (rand() < 0.74) b.cylinder([0xff8f7a, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470][Math.floor(rand() * 7)], 0.27, 0.62, { x, y: y + 0.12, z }, 6, 0.2).blob([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29][Math.floor(rand() * 4)], 0.2, { x, y: y + 0.92, z })
        }
      }
      for (const x of [-10.4, 10.4]) b.box(0x3b4048, 0.2, 5.8, 0.2, { x, z: -3.6 }).box(0x3b4048, 0.2, 5.2, 0.2, { x, z: -1.4 })
      for (let k = 0; k < 10; k++) b.box(k % 2 ? WHITE : GREEN, 2.14, 0.12, 4.2, { x: -9.63 + k * 2.14, y: 5.5, z: -2.9, rx: -0.12 })
      return { ...p, yaw }
    }
  }

  /** The first place with room for a truck beside a straight, a bit further round on each track. */
  private space() {
    const { track } = this, { def } = track, all = Math.floor((track.length - 22) / 11), from = Math.floor(all * (0.25 + def.id.length % 4 * 0.15))
    for (let i = 0; i < all; i++) for (const side of [1, -1]) {
      const s = 14 + ((from + i) % all + 0.5) * 11, edge = track.edge(s)
      if (s < 60 || s > track.length - 60 || [-6, 0, 6].some(o => track.at(s + o).curve) ) continue
      if ([-4.2, 0, 4.2].flatMap(o => [1.6, 4.8].map(d => track.beside(s + o, side * (edge + d)))).every(({ x, z }) => this.outside(x, z) > 1 && !this.near(this.stand, x, z, 15))) return track.beside(s, side * (edge + 3.4))
    }
  }
  /** Whether a place is in the middle of the oval. */
  private within(x: number, z: number) {
    const { points } = this.track; let odd = false
    points.forEach((a, i) => { const b = points[(i + 1) % points.length]; if ((a.z > z) !== (b.z > z) && x < a.x + (z - a.z) / (b.z - a.z) * (b.x - a.x)) odd = !odd })
    return odd
  }
  private near(p: { x: number; z: number } | undefined, x: number, z: number, room: number) { return !!p && Math.hypot(p.x - x, p.z - z) < room }
  private blocked(x: number, z: number, room: number) { return this.near(this.truck, x, z, room) || !!this.stand && this.near(this.stand, x, z, room + 7) }
  /** Lamps, trees, flags, bunting and the start arch. */
  private *roadside(kit: Kit) {
    const { track } = this, { def } = track, { solid, rand } = kit, land = LAND[def.place]
    let k = 0
    for (let s = 12; s < track.length - 8; s += 9, k++) for (const side of [-1, 1]) {
      if (side < 0) yield
      const edge = track.edge(s), lamp = (k + (side > 0 ? 1 : 0)) % 2 === 0, p = track.beside(s, side * (edge + (lamp ? 1.6 : 2.4))), yaw = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI // facing the road
      if (this.outside(p.x, p.z) < 1.2 || this.blocked(p.x, p.z, 7)) continue
      if (lamp) { // a floodlight on a mast
        const b = solid.put(p, yaw), g = kit.glass.put(p, yaw)
        b.box(0x9d9384, 0.8, 0.35, 0.8).cylinder(0x59606b, 0.14, 8.4, { y: 0.3 }, 7, 0.09).box(0x3b4048, 2.6, 0.12, 0.12, { y: 8.6, z: 0.1 }).box(0x3b4048, 2.6, 0.12, 0.12, { y: 9.3, z: 0.1 })
        for (const x of [-0.95, -0.32, 0.32, 0.95]) for (const y of [8.4, 9.1]) { b.box(0x3b4048, 0.56, 0.5, 0.26, { x, y, z: 0.18, rx: 0.7 }); g.box(0xfff3d6, 0.46, 0.38, 0.05, { x, y: y + 0.06, z: 0.33, rx: 0.7 }) }
        this.lamps.push(track.beside(s, side * (edge - 4)))
      } else if (rand() < 0.3) feather(solid.put(p, p.yaw + (rand() - 0.5) * 0.5), FLAGS[Math.floor(rand() * FLAGS.length)])
      else if (rand() < land.trees) land.tree(kit, p.x, p.z, 0.8 + rand() * 0.35)
    }
    // Bunting over the straights.
    for (let s = 50; s < track.length - 40; s += 58) {
      if ([-6, 0, 6].some(o => track.at(s + o).curve) ) continue
      const { yaw } = track.at(s), span = track.edge(s) + 0.8
      if ([-span, span].some(o => { const p = track.beside(s, o); return this.outside(p.x, p.z) < 0.5 })) continue
      for (const o of [-span, span]) { const p = track.beside(s, o); solid.at(p.x, p.z).cylinder(0xe9e2d2, 0.09, 6.4, {}, 6).blob(YELLOW, 0.2, { y: 6.5 }) }
      const count = Math.round(span * 2 / 0.95)
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count, p = track.beside(s, -span + 2 * span * u), y = 6.3 - Math.sin(Math.PI * u) * 1.1
        solid.at(p.x, p.z).add(FLAG, FLAGS[i % FLAGS.length], { x: 0, y: y - 0.35, z: 0, ry: yaw, rx: 0.9, sx: 0.36, sy: 0.75, sz: 0.05 })
        solid.at(p.x, p.z).box(0xe9e2d2, 1, 0.04, 0.04, { y, ry: yaw })
      }
    }
    // An inflatable arch over the start, just past the line so that it doesn't hide the grid.
    const s = 7, g = track.beside(s, 0), b = solid.put(g, g.yaw), w = track.edge(s) + 1.1, parts = 15
    for (let i = 0; i < parts; i++) {
      const a = i / parts * Math.PI, c = (i + 1) / parts * Math.PI, X = (v: number) => -Math.cos(v) * w, H = (v: number) => Math.sin(v) ** 0.55 * 5.6, l = Math.hypot(X(c) - X(a), H(c) - H(a))
      b.cylinder(i % 2 ? 0x2b2c33 : MINT, 0.62, l + 0.3, { x: X(a), y: H(a), rz: -Math.atan2(X(c) - X(a), H(c) - H(a)) }, 12)
    }
    for (const o of [-w, w]) b.box(0x6d717a, 1.7, 0.5, 1.7, { x: o })
  }

  /** Fills the map with whatever this place has, wherever the track isn't. */
  private *land(kit: Kit) {
    const { track } = this, all = track.points, xs = all.map(p => p.x), zs = all.map(p => p.z)
    const c0 = Math.floor(Math.min(...xs) / CELL) - OUT, c1 = Math.ceil(Math.max(...xs) / CELL) + OUT, r0 = Math.floor(Math.min(...zs) / CELL) - OUT, r1 = Math.ceil(Math.max(...zs) / CELL) + OUT
    const plots: Plot[] = [], kept = [this.truck && { ...this.truck, room: 7 }, this.stand && { ...this.stand, room: 13 }]
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      let gap = Infinity // from the barriers to the nearest edge of the plot (m)
      for (const p of all) { const dx = Math.max(Math.abs(p.x - c * CELL) - CELL / 2, 0), dz = Math.max(Math.abs(p.z - r * CELL) - CELL / 2, 0); gap = Math.min(gap, Math.hypot(dx, dz) - p.half - VERGE) }
      plots.push({ c, r, x: c * CELL, z: r * CELL, gap, inside: this.within(c * CELL, r * CELL), used: gap < 3.6 || kept.some(k => k && Math.max(Math.abs(k.x - c * CELL), Math.abs(k.z - r * CELL)) < k.room + CELL / 2) })
      if (plots.length % 40 === 0) yield
    }
    yield* scatter(kit, track.def.place, plots, CELL, (x, z) => this.outside(x, z) > 3 && !this.blocked(x, z, 6))
  }

  /** Where people stand: all along the start, and round the outside of the bends. The inside is for people with a clipboard. */
  private stands(rand: () => number) {
    const { track } = this, spots: { x: number; z: number; yaw: number }[] = [], out = -track.bends[0].side
    const row = (from: number, to: number, side: number, each: number, deep: number[]) => { for (let s = from; s < to; s += each) for (const back of deep) {
      if (rand() < 0.25) continue
      const p = track.beside(s + rand() * 0.5, side * (track.edge(s) + 1.5 + back + rand() * 0.3))
      if (!this.near(this.truck, p.x, p.z, 6) && this.outside(p.x, p.z) > 1) spots.push({ x: p.x, z: p.z, yaw: p.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) })
    } }
    row(-34, 30, out, 1.15, [0, 1.1]); row(-20, 6, -out, 3.2, [0])
    for (const b of track.bends) row(b.from + 4, b.to - 4, out, 1.4, [0, 1.1])
    return spots
  }
  /** Lettering on the grass, once the font has loaded. */
  private lettering() {
    const { track } = this, { side } = track.bends[0]
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      let k = 0
      for (let s = 16; s < track.length - 30; s += 8) {
        if ([-9, 0, 9].some(o => track.at(s + o).curve)) continue
        const t = ['FULL LOCK', 'NO BRAKES', 'LEFT AGAIN'][k++ % 3], p = track.beside(s, side * (track.edge(s) + 4.4))
        this.root.add(words(t, '#fff6e4', t.length * 1.25, p.x, p.z, p.yaw + Math.PI, 0.075)); s += 46
      }
    })
  }
  dispose() { dispose(this.root) }
}
/** One flag of the bunting, hanging point down. */
const FLAG = new ConeGeometry(1, 1, 3).rotateX(Math.PI)
/** A tall flag shaped like a feather, for somebody's sponsor. */
function feather(b: Batch, colour: number) {
  b.cylinder(0x3b4048, 0.05, 4.6, {}, 5).box(0x6d717a, 0.9, 0.08, 0.9)
  for (let i = 0; i < 6; i++) b.box(i % 5 === 3 ? WHITE : colour, 0.05, 0.62, [0.5, 0.95, 1.05, 1.05, 1, 0.7][i], { y: 0.9 + i * 0.6, z: [0.5, 0.95, 1.05, 1.05, 1, 0.7][i] / 2 })
}
/** What lines the straights, which depends on what the place had lying about. */
function wall(b: Batch, place: Place, k: number, l: number, rand: () => number) {
  switch (place) {
    case 'allotment': b.box(0x6d5138, 0.12, 1.25, 0.12, { z: -l / 2 }); for (let i = 0; i < 4; i++) b.box([0x7fa08a, 0xc9b48c, 0xa8785a, 0x9fb0b8][Math.floor(k / 5) % 4], 0.07, 1 + rand() * 0.16, l / 4 - 0.05, { z: (i - 1.5) * l / 4 }); break
    case 'fair': b.box(k % 2 ? RED : WHITE, 0.16, 0.95, l).box(YELLOW, 0.24, 0.12, l, { y: 0.93 }); if (k % 2) b.blob(YELLOW, 0.15, { y: 1.16 }); break
    case 'beach': b.cylinder(shade(0x8a6b4c, 0.85 + rand() * 0.3), 0.17, 1.1 + rand() * 0.3, { z: -l / 4 }, 7).cylinder(shade(0x8a6b4c, 0.85 + rand() * 0.3), 0.17, 1.1 + rand() * 0.3, { z: l / 4 }, 7); for (const y of [0.35, 0.8]) b.box(0xb99a72, 0.09, 0.2, l, { x: -0.14, y }); break
    case 'gasworks': for (let i = 0; i < 4; i++) b.box(shade(0x9c5140, 0.86 + rand() * 0.26), 0.36, 0.25, l - 0.02, { y: i * 0.26 }); b.box(0xb9b2a5, 0.5, 0.12, l, { y: 1.04 }); break
    case 'snow': b.taper(shade(0xe9eff8, 0.94 + rand() * 0.08), 1.1, 0.75 + rand() * 0.25, l + 0.1, 0.5, l, {}); if (k % 4 === 0) b.box(MINT, 0.08, 1.7, 0.08); break
    case 'stadium': { const ad = [MINT, INK, YELLOW, 0x3f7fd0][Math.floor(k / 4) % 4]; b.box(ad, 0.18, 0.95, l).box(0xe9e2d2, 0.26, 0.1, l, { y: 0.93 }).box(0x8f959d, 0.5, 0.14, l) }
  }
}

/** Everyone who came to watch. They bounce. */
class Crowd {
  readonly root = new Group()
  private bodies: InstancedMesh
  private heads: InstancedMesh
  private people: { x: number; z: number; yaw: number; size: number; beat: number; jump: number }[]
  constructor(spots: { x: number; z: number; yaw: number }[], rand: () => number) {
    const b = new Batch(), h = new Batch(), tint = new Color()
    b.cylinder(0xffffff, 0.32, 0.95, {}, 7, 0.24).box(0xffffff, 0.86, 0.2, 0.22, { y: 0.66, z: 0.12, rx: -0.3 })
    h.blob(0xffffff, 0.25, { y: 1.16 })
    this.bodies = new InstancedMesh(b.geometry(), flat(), spots.length); this.heads = new InstancedMesh(h.geometry(), flat(), spots.length)
    this.people = spots.map(s => ({ ...s, size: 0.9 + rand() * 0.3, beat: rand() * 6, jump: rand() < 0.5 ? 0.12 + rand() * 0.3 : 0 }))
    spots.forEach((_, i) => {
      this.bodies.setColorAt(i, tint.set([0xff8f7a, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470, 0xf27fb2][Math.floor(rand() * 8)]))
      this.heads.setColorAt(i, tint.set([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29, 0xe3b48c][Math.floor(rand() * 5)]))
    })
    this.bodies.castShadow = true
    for (const m of [this.bodies, this.heads]) m.frustumCulled = false
    this.root.add(this.bodies, this.heads); this.update(0)
  }
  private m = new Matrix4(); private q = new Quaternion(); private p = new Vector3(); private s = new Vector3()
  update(time: number) {
    const { m, q, p, s } = this
    this.people.forEach((o, i) => {
      m.compose(p.set(o.x, o.jump * Math.abs(Math.sin(time * 5 + o.beat)), o.z), q.setFromAxisAngle(UP, o.yaw), s.setScalar(o.size))
      this.bodies.setMatrixAt(i, m); this.heads.setMatrixAt(i, m)
    })
    this.bodies.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true
  }
}
const UP = new Vector3(0, 1, 0)

/** Worn painted lettering that lies on the ground. */
export function words(text: string, colour: string, width: number, x: number, z: number, ry: number, y = 0.02) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  ctx.globalCompositeOperation = 'destination-out'
  const rand = seeded(text.length * 97 + 5)
  for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map, transparent: true, depthWrite: false, opacity: 0.85 }))
  m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true
  return m
}

export const dispose = (root: Group) => root.traverse(o => {
  const m = o as Mesh
  if (!m.isMesh) return
  m.geometry.dispose()
  for (const x of [m.material].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() }
})

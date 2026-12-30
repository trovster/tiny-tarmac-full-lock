import { ConeGeometry, CylinderGeometry } from 'three'
import { Batch, Grid, shade } from '../Shapes'
import type { Colour } from '../Shapes'
import type { Place } from '../game/Tracks'
import { TRAFFIC } from '../models'

export type Pick = <T>(list: readonly T[]) => T
export interface Kit { ground: Grid; solid: Grid; leaves: Grid; glass: Grid; rand: () => number; pick: Pick }
/** One square of the map: its column and row, its middle, how far it is from the barriers (m), and whether something is on it. `inside` is the middle of the oval. */
export interface Plot { c: number; r: number; x: number; z: number; gap: number; used: boolean; inside: boolean }
/** Builds something with its middle at x, z, in a space `w` by `d` metres. `yaw` faces the nearest bit of road, to the nearest quarter turn. */
type Build = (kit: Kit, x: number, z: number, yaw: number, w: number, d: number) => void
/** How many plots something takes up, and how many of them there are. */
interface Piece { build: Build; w: number; d: number; count: number; /** Too tall to go in the middle, where it would be in the way. */ tall?: boolean }
type Tree = (kit: Kit, x: number, z: number, size?: number) => void

const INK = 0x24262c, YELLOW = 0xffbe3d, RED = 0xd8352c, WHITE = 0xf3ead6, STEEL = 0x8f959d, WOOD = 0x9a7550, DARK = 0x3b4048, WATER = 0x5f8fa0, STRAW = 0xd9b45f, MINT = 0xa5e08c
const pair = (f: (side: number) => void) => { f(-1); f(1) }

/** A leafy tree: a rough ball, with smaller ones round the crown, lighter towards the top. */
const oak: Tree = ({ solid, leaves, rand }, x, z, size = 1) => {
  const r = (1.9 + rand() * 0.9) * size, b = leaves.at(x, z), light = 0.74 + rand() * 0.16
  solid.at(x, z).cylinder(0x6b5140, 0.2, r * 1.3, {}, 6)
  b.blob(shade(0xffffff, light * 0.66), r, { y: r * 1.5, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 5; i++, a += 1.26 + rand() * 0.3) {
    const q = r * (0.42 + rand() * 0.16), high = rand()
    b.blob(shade(0xffffff, light * (0.8 + high * 0.24)), q, { x: Math.cos(a) * r * 0.62, y: r * (1.75 + high * 0.35), z: Math.sin(a) * r * 0.62, sy: 0.85, ry: rand() * 6, rx: rand() })
  }
  b.blob(shade(0xffffff, light * 1.12), r * 0.5, { x: -r * 0.1, y: r * 2.2, z: -r * 0.1, sy: 0.8, ry: rand() * 6 })
}
const rock = (b: Batch, colour: Colour, r: number, x: number, z: number, rand: () => number) => b.blob(shade(colour, 0.84 + rand() * 0.3), r, { x, z, y: r * 0.35, sy: 0.7 + rand() * 0.2, ry: rand() * 6, rx: rand() }, 0)
const wheels = (b: Batch, r: number, wide: number, at: [number, number][], hub: Colour = YELLOW) => { for (const [x, z] of at) b.cylinder(INK, r, wide, { x: x + wide / 2, y: r, z, rz: Math.PI / 2 }, 14).cylinder(hub, r * 0.5, wide + 0.06, { x: x + wide / 2 + 0.03, y: r, z, rz: Math.PI / 2 }, 10) }

/** A van with its side open, an awning, and somebody's bike in bits underneath. */
const paddock: Build = ({ solid, ground, pick }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), c = pick([0x3f8f86, 0x4b6fa5, 0xc98a3c, 0x7a6aa8, RED, MINT])
  ground.at(x, z).quad(0x8d8577, 11, 10.6, 0, 0, 0.026, yaw)
  b.box(WHITE, 2.5, 2.3, 6, { x: -3.4, y: 0.6 }).taper(c, 2.5, 1.1, 1.7, 2.5, 1.5, { x: -3.4, y: 0.6, z: 3.8 }).taper(0x2c3f4d, 2.4, 0.9, 1.4, 2.1, 0.7, { x: -3.4, y: 1.7, z: 3.6 }).box(c, 2.54, 0.5, 6.04, { x: -3.4, y: 1.5 })
  wheels(b, 0.45, 0.3, [[-4.6, -2], [-2.2, -2], [-4.6, 3.3], [-2.2, 3.3]], STEEL)
  for (let i = 0; i < 6; i++) b.box(i % 2 ? WHITE : c, 5.2, 0.08, 1.02, { x: 0.6, y: 2.75, z: -2.55 + i * 1.02, rz: -0.08 })
  for (const v of [-2.9, 2.9]) b.box(STEEL, 0.09, 2.6, 0.09, { x: 3.1, z: v })
  for (const u of [-0.5, 1.6]) { // two bikes, one of them in pieces
    const paint = pick([0x9fd13f, 0x3f7fd0, 0xff8f7a, YELLOW]); for (const v of u < 0 ? [-1.1, 1.1] : [1.1]) b.cylinder(INK, 0.55, 0.14, { x: u + 0.07, y: 0.62, z: v, rz: Math.PI / 2 }, 16).cylinder(STEEL, 0.4, 0.16, { x: u + 0.08, y: 0.62, z: v, rz: Math.PI / 2 }, 14)
    b.box(0x9aa0a8, 0.3, 0.5, 0.7, { x: u, y: 0.45 }).taper(paint, 0.34, 0.24, 0.7, 0.2, 0.5, { x: u, y: 1.25, z: 0.25 }).box(INK, 0.28, 0.1, 0.7, { x: u, y: 1.2, z: -0.45 }).box(DARK, 1.2, 0.07, 0.07, { x: u, y: 1.55, z: 0.7 }).box(DARK, 0.1, 1.1, 0.1, { x: u, y: 0.5, z: 0.95, rx: -0.3 })
  }
  for (const [u, v] of [[-0.9, -1.4], [2.1, -1.4]]) b.box(YELLOW, 0.4, 0.45, 0.4, { x: u, z: v })
  for (let i = 0; i < 3; i++) b.cylinder(0x2b2c33, 0.42, 0.3, { x: 3.6, y: i * 0.31, z: 1.6 }, 11)
  b.box(RED, 1, 0.95, 0.6, { x: 3.7, z: -1 }).box(DARK, 1.04, 0.06, 0.64, { x: 3.7, y: 0.95, z: -1 }).cylinder(0x3f6b4f, 0.4, 1.1, { x: 3.7, z: 3 }, 10)
}
/** Rows of whatever people came in. */
const cars: Build = ({ solid, ground, rand, pick }, x, z, yaw, w, d) => {
  ground.at(x, z).quad(0x7f7a68, w - 0.6, d - 0.6, 0, 0, 0.026)
  for (let u = -w / 2 + 2; u < w / 2 - 1; u += 3) for (let v = -d / 2 + 3; v < d / 2 - 2; v += 5.8) {
    if (rand() < 0.16) continue
    const t = TRAFFIC[0], b = solid.put({ x: x + u, z: z + v }, (rand() < 0.5 ? Math.PI : 0) + (rand() - 0.5) * 0.08)
    t.build(b, pick([...t.colours, RED, 0x3f7fd0, 0x37b78c])); wheels(b, 0.42, 0.28, [[-1, -1.3], [1, -1.3], [-1, 1.3], [1, 1.3]], STEEL)
  }
  void yaw
}
/** Chips, mostly. */
const van: Build = ({ solid, glass, rand, pick }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), c = pick([RED, 0x3f8f86, YELLOW])
  b.box(WHITE, 5, 2.3, 2.3, { y: 0.55 }).box(c, 5.04, 0.6, 2.34, { y: 0.7 }).box(DARK, 5, 0.12, 2.3, { y: 2.85 }); glass.put({ x, z }, yaw).box(0xffe2a8, 3.4, 0.95, 0.08, { y: 1.55, z: 1.14 })
  for (let i = 0; i < 8; i++) b.box(i % 2 ? 0xffffff : c, 0.5, 0.07, 1.3, { x: -1.75 + i * 0.5, y: 2.62, z: 1.7, rx: 0.3 })
  wheels(b, 0.4, 0.26, [[-1.2, 0.9], [1.2, 0.9], [-1.2, -0.9], [1.2, -0.9]], STEEL)
  b.cylinder(0xb5733c, 0.34, 1.3, { x: 1.4, y: 3, z: 0, rz: 0.1 }, 9).blob(0xd98b4a, 0.34, { x: 1.27, y: 4.3 }) // a big sausage
  for (const [u, v] of [[-2.6, 3.4], [0.2, 3.9], [2.8, 3.3]]) { b.cylinder(WHITE, 0.6, 0.07, { x: u, y: 0.8, z: v }, 10).cylinder(DARK, 0.06, 0.8, { x: u, z: v }, 6); if (rand() < 0.7) b.cylinder(pick([0x3f7fd0, 0xff8f7a, 0x37b78c]), 0.3, 0.95, { x: u + 0.9, z: v }, 7, 0.23).blob(0xc98f62, 0.24, { x: u + 0.9, y: 1.16, z: v }) }
}

const rows = (colours: Colour[], tall: number): Build => ({ ground, solid, rand }, x, z, yaw, w, d) => {
  const g = ground.at(x, z), turned = Math.abs(Math.sin(yaw)) > 0.5, long = (turned ? w : d) - 1, wide = (turned ? d : w) - 1, n = Math.floor(wide / 0.95)
  g.quad(shade(colours[0], 0.8), w - 0.4, d - 0.4, 0, 0, 0.024)
  for (let i = 0; i < n; i++) { const o = (i + 0.5) / n * wide - wide / 2, c = shade(colours[i % colours.length], 0.93 + rand() * 0.14), b = solid.at(x, z); if (tall) b.box(c, turned ? long : 0.62, tall * (0.85 + rand() * 0.3), turned ? 0.62 : long, turned ? { z: o } : { x: o }); else b.taper(c, turned ? long : 0.7, 0.2, turned ? 0.7 : long, turned ? long : 0.2, turned ? 0.2 : long, turned ? { z: o } : { x: o }) }
}
const tractor: Build = ({ solid, rand }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6), c = 0x3f8f4a
  b.box(DARK, 0.9, 0.5, 3.6, { y: 0.7 }).box(c, 1.1, 0.9, 2, { y: 1.1, z: 1 }).box(shade(c, 0.8), 0.9, 0.7, 0.08, { y: 1.15, z: 2.02 }).box(c, 1.5, 0.9, 1.5, { y: 1, z: -0.8 }).taper(0x2c3f4d, 1.4, 1.2, 1.4, 1.3, 1.2, { y: 1.9, z: -0.8 }).box(c, 1.6, 0.12, 1.6, { y: 3.1, z: -0.8 }).cylinder(DARK, 0.07, 1.2, { x: 0.35, y: 1.9, z: 1.2 }, 7)
  wheels(b, 0.95, 0.5, [[-1.05, -0.9], [1.05, -0.9]]); wheels(b, 0.55, 0.34, [[-0.85, 1.5], [0.85, 1.5]])
  b.box(0x8a5533, 2.1, 0.7, 3.6, { y: 0.8, z: -4.2 }).box(0x5d4029, 1.9, 0.12, 3.4, { y: 1.46, z: -4.2 }); wheels(b, 0.5, 0.3, [[-1.1, -4.4], [1.1, -4.4]], STEEL)
  for (let i = 0; i < 9; i++) b.blob(shade(0x5d4029, 0.9 + rand() * 0.4), 0.45, { x: (rand() - 0.5) * 1.3, y: 1.5, z: -5.4 + rand() * 2.6, sy: 0.6 })
}
const pond = (reeds: number): Build => (kit, x, z, _, w, d) => {
  const { ground, solid, rand } = kit, a0 = rand() * 6, edge = (k: number): [number, number][] => Array.from({ length: 26 }, (_, i) => { const a = i / 26 * Math.PI * 2, r = k * (1 + 0.1 * Math.sin(a * 3 + a0) + 0.05 * Math.sin(a * 5)); return [Math.cos(a) * r * (w / 2 - 1.6), Math.sin(a) * r * (d / 2 - 1.6)] }), g = ground.at(x, z)
  g.poly(0x6f6243, edge(1.12), { y: 0.026 }).poly(shade(WATER, 0.9), edge(1), { y: 0.03 }).poly(WATER, edge(0.72), { y: 0.034 })
  for (let i = 0; i < 6; i++) g.quad(shade(WATER, 1.35), 0.8 + rand() * 2, 0.12, (rand() - 0.5) * w * 0.5, (rand() - 0.5) * d * 0.5, 0.038)
  const rim = edge(1.04); for (let i = 0; i < reeds; i++) { const [u, v] = rim[Math.floor(rand() * 26)]; reed(solid.at(x + u + (rand() - 0.5) * 1.4, z + v + (rand() - 0.5) * 1.4), rand) }
  for (let i = 0; i < 3; i++) { const b = solid.put({ x: x + (rand() - 0.5) * w * 0.4, z: z + (rand() - 0.5) * d * 0.4 }, rand() * 6); b.blob(i ? 0xffffff : 0x8a6b4c, 0.34, { y: 0.2, sz: 1.5, sy: 0.7 }).blob(i ? 0xffffff : 0x2f6b4a, 0.17, { y: 0.6, z: 0.42 }).box(0xf08a2c, 0.1, 0.05, 0.2, { y: 0.56, z: 0.62 }) }
}
function reed(b: Batch, rand: () => number) { for (let k = 0; k < 5; k++) { const h = 1 + rand() * 1, u = (rand() - 0.5) * 0.9, v = (rand() - 0.5) * 0.9; b.cone(shade(0x8f9a4f, 0.8 + rand() * 0.4), 0.06, h, { x: u, z: v, rx: (rand() - 0.5) * 0.3 }, 4); if (k < 2) b.cylinder(0x6b4a2c, 0.075, 0.34, { x: u, y: h * 0.86, z: v }, 6) } }

const heap = (colour: number): Build => ({ solid, rand }, x, z, _, w, d) => {
  const r = Math.min(w, d) / 2 - 0.8, b = solid.put({ x, z }, rand() * 6)
  b.cone(colour, r, r * 0.86, {}, 13).cone(shade(colour, 1.1), r * 0.58, r * 0.52, { x: r * 0.05, y: r * 0.39, z: 0 }, 11)
  for (let i = 0; i < 12; i++) { const a = rand() * 6.28; rock(b, colour, 0.25 + rand() * 0.4, Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, rand) }
}
const copse = (tree: Tree, each: number, size = 1): Build => (kit, x, z, _, w, d) => { const n = Math.round(w * d / 144 * each); for (let i = 0; i < n; i++) tree(kit, x + ((i % 2 ? 0.25 : -0.25) + (kit.rand() - 0.5) * 0.36) * w, z + ((i % 4 > 1 ? 0.25 : -0.25) + (kit.rand() - 0.5) * 0.36) * d, size * (0.85 + kit.rand() * 0.35)) }
const lodge: Build = ({ solid, glass }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw)
  for (let i = 0; i < 7; i++) b.cylinder(shade(0x8a6040, i % 2 ? 1 : 0.9), 0.22, 7.4, { x: 3.7, y: 0.22 + i * 0.42, z: 2.6, rz: Math.PI / 2 }, 8).cylinder(shade(0x8a6040, i % 2 ? 1 : 0.9), 0.22, 7.4, { x: 3.7, y: 0.22 + i * 0.42, z: -2.6, rz: Math.PI / 2 }, 8)
  b.box(0x7a5438, 6.8, 3, 5).gable(0x4f6b4a, 0x8a6040, 8, 2.6, 6.8, { y: 3 }).box(0x9d9384, 1, 4.6, 1, { x: 2.4, y: 2, z: -1 }).box(0x5a3c28, 1.1, 2.1, 0.1, { z: 2.86 }); for (const u of [-2.2, 2.2]) glass.put({ x, z }, yaw).box(0xffd98a, 1.1, 1, 0.1, { x: u, y: 1.2, z: 2.86 })
}
const boxes: Build = ({ solid, rand, pick }, x, z) => {
  const yaw = rand() < 0.5 ? 0 : Math.PI / 2
  for (const [v, y] of [[-2.9, 0], [0, 0], [2.9, 0], [-1.4, 2.6]]) { const b = solid.put({ x, z }, yaw), c = pick([0xb5563c, 0x3f7f8f, 0x5b7d4f, 0xc98a3c, 0x4b6fa5]), off = (rand() - 0.5) * 1.2; b.box(c, 6.4, 2.55, 2.4, { x: off, y, z: v }); for (let i = 0; i < 12; i++) b.box(shade(c, 0.82), 0.12, 2.2, 2.46, { x: off - 2.9 + i * 0.53, y: y + 0.18, z: v }) }
}
const caravan: Build = ({ solid, glass, pick }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), c = pick([0x9fd8d0, 0xf2b8c6, STRAW])
  b.box(WHITE, 5, 1.9, 2.3, { y: 0.6 }).taper(WHITE, 5, 0.4, 2.3, 4.4, 1.8, { y: 2.5 }).box(c, 5.04, 0.5, 2.34, { y: 1 }).box(STEEL, 1.4, 0.12, 0.2, { x: 3, y: 0.6 }); wheels(b, 0.42, 0.24, [[0, 1.05], [0, -1.05]].map(([u, v]) => [u, v] as [number, number]), STEEL)
  for (const u of [-1.4, 0.4]) glass.put({ x, z }, yaw).box(0x9fc4cc, 1.2, 0.75, 0.08, { x: u, y: 1.6, z: 1.17 }); for (let i = 0; i < 6; i++) b.box(i % 2 ? 0xffffff : c, 0.6, 0.06, 1.8, { x: -1.5 + i * 0.6, y: 2.3, z: 2, rx: 0.2 })
  b.box(0x3f7fd0, 0.6, 0.45, 0.6, { x: -1, z: 2.4 }).box(RED, 0.6, 0.45, 0.6, { x: 0.6, z: 2.5 })
}

/* The stadium */
const terrace: Build = ({ solid, rand, pick }, x, z, yaw, w, d) => {
  const long = Math.max(w, d) - 0.6, b = solid.put({ x, z }, yaw), tiers = 7
  for (let row = 0; row < tiers; row++) {
    const y = 0.7 * (row + 1), v = 4.6 - row * 1.35; b.box(row % 2 ? 0x6b707a : 0x757a85, long, y, 1.4, { z: v })
    for (let u = -long / 2 + 0.6; u < long / 2 - 0.3; u += 0.92) { if (Math.abs(u % 9) < 0.5) continue; const seat = [MINT, 0x3f7fd0, WHITE, RED][Math.floor((u + 60) / 9) % 4]; b.box(seat, 0.66, 0.1, 0.55, { x: u, y, z: v }); if (rand() < 0.62) b.cylinder(pick([0xff8f7a, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470]), 0.29, 0.66, { x: u, y: y + 0.08, z: v }, 6, 0.2).box(pick([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29]), 0.3, 0.3, 0.3, { x: u, y: y + 0.76, z: v }) }
  }
  for (let u = -long / 2; u <= long / 2; u += long / 4) b.box(DARK, 0.3, 8.6, 0.3, { x: u, z: -5.2 }); b.box(0x3f4550, long, 0.3, 5.4, { y: 8.6, z: -2.9, rx: 0.08 }).box(MINT, long, 0.6, 0.2, { y: 8.3, z: -0.2 })
}
const screen: Build = ({ solid, glass }, x, z, yaw) => { const b = solid.put({ x, z }, yaw), g = glass.put({ x, z }, yaw); pair(s => b.box(DARK, 0.4, 8, 0.4, { x: s * 3.4 })); b.box(INK, 9, 5, 0.5, { y: 3.4 }); g.box(0x7fd8f5, 8.4, 4.4, 0.1, { y: 3.7, z: 0.26 }).box(MINT, 8.4, 1.3, 0.12, { y: 3.7, z: 0.27 }); for (let i = 0; i < 14; i++) b.box(i % 2 ? INK : 0xffffff, 0.6, 0.6, 0.14, { x: -3.9 + i * 0.6, y: 5.8, z: 0.28 }) }
const loos: Build = ({ solid }, x, z, yaw) => { const b = solid.put({ x, z }, yaw); for (let i = 0; i < 6; i++) b.box(0x3f7fd0, 1.2, 2.3, 1.2, { x: -3.6 + i * 1.44 }).box(0xdfe5ea, 1.24, 0.2, 1.24, { x: -3.6 + i * 1.44, y: 2.3 }).box(0x2f63a8, 0.8, 1.8, 0.06, { x: -3.6 + i * 1.44, y: 0.2, z: 0.62 }) }
const nothing: Build = () => {}

/* The allotments */
const shed: Build = ({ solid, glass, rand, pick }, x, z, yaw) => {
  for (const [u, turn] of [[-2.8, 0.05], [2.7, -0.08]]) {
    const b = solid.put({ x, z }, yaw + turn), c = pick([0x7fa08a, 0x9a7550, 0xb5653f, 0x6f8fa8, 0xd9b45f])
    for (let i = 0; i < 9; i++) b.box(shade(c, 0.86 + rand() * 0.24), 0.36, 2.2, 2.8, { x: u - 1.52 + i * 0.38 })
    b.gable(0x4a4d55, shade(c, 0.9), 3.9, 0.9, 3.5, { x: u, y: 2.2 }).box(shade(c, 0.6), 1, 1.9, 0.1, { x: u - 0.7, z: 1.42 }); glass.put({ x, z }, yaw + turn).box(0xffd98a, 0.9, 0.75, 0.08, { x: u + 0.8, y: 1.05, z: 1.42 })
    b.cylinder(0x3f7f6e, 0.5, 1.15, { x: u + 1.9, z: 1.9 }, 12).box(0xb5733c, 0.5, 0.4, 0.5, { x: u - 1.6, z: 2.2 }).blob(0x5f8a3f, 0.42, { x: u - 1.6, y: 0.55, z: 2.2 }, 0)
  }
}
const greenhouse: Build = ({ solid, glass, rand }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), g = glass.put({ x, z }, yaw)
  g.box(0xa9d6c4, 7, 1.8, 3.4, { y: 0.3 }).gable(0xbfe6d6, 0xa9d6c4, 7, 1.2, 3.4, { y: 2.1 }); b.box(0x9c5140, 7.2, 0.4, 3.6)
  for (let i = 0; i <= 7; i++) pair(s => b.box(WHITE, 0.07, 1.8, 0.07, { x: -3.5 + i, y: 0.35, z: s * 1.72 }).box(WHITE, 0.07, 0.07, 2.1, { x: -3.5 + i, y: 2.7, z: s * 0.86, rx: s * 0.61 })); b.box(WHITE, 7.1, 0.1, 0.1, { y: 3.28 })
  for (let i = 0; i < 6; i++) b.blob(i % 2 ? RED : 0xf08a2c, 0.24 + rand() * 0.1, { x: -3 + i * 1.2, y: 0.2, z: 2.6 }).blob(0x4f7f3a, 0.4, { x: -3.2 + i * 1.2, y: 0.2, z: 3.1 }, 0)
}
/** Cabbages, one of which has a scarecrow to look at. */
const cabbages: Build = ({ solid, ground, rand }, x, z, _, w, d) => {
  ground.at(x, z).quad(0x6b4a30, w - 1, d - 1, 0, 0, 0.024)
  for (let u = -w / 2 + 1.4; u < w / 2 - 1; u += 1.25) for (let v = -d / 2 + 1.4; v < d / 2 - 1; v += 1.25) { if (Math.hypot(u, v) < 1 || rand() < 0.06) continue; const b = solid.at(x, z), c = [0x7fb06a, 0x8fbf7a, 0x7a9a86][Math.floor((u + 60) / 3.7) % 3], r = 0.36 + rand() * 0.16; b.blob(shade(c, 0.8), r * 1.25, { x: u, y: 0.05, z: v, sy: 0.35, ry: rand() * 6 }, 0).blob(c, r, { x: u, y: 0.24, z: v, sy: 0.85, ry: rand() * 6 }, 1) }
  const b = solid.put({ x, z }, rand() * 6); b.box(WOOD, 0.12, 2.6, 0.12).box(WOOD, 2.2, 0.12, 0.12, { y: 1.7 }).taper(0x3f7fd0, 0.9, 1, 0.5, 0.7, 0.4, { y: 0.95 }).blob(STRAW, 0.32, { y: 2.35 }).cone(0x5d4029, 0.55, 0.5, { y: 2.5 }, 8); pair(s => b.box(0x3f7fd0, 0.9, 0.3, 0.3, { x: s * 0.6, y: 1.6 }))
}
const beans: Build = ({ solid, rand }, x, z, _, w, d) => { for (let u = -w / 2 + 2; u < w / 2 - 1; u += 2.1) for (let v = -d / 2 + 2; v < d / 2 - 1; v += 2.1) { const b = solid.at(x, z); for (let i = 0; i < 5; i++) b.cylinder(0xc9a878, 0.04, 2.6, { x: u + Math.cos(i * 1.257) * 0.5, z: v + Math.sin(i * 1.257) * 0.5, rx: -Math.sin(i * 1.257) * 0.2, rz: Math.cos(i * 1.257) * 0.2 }, 4); b.cone(shade(0x5f8f3f, 0.85 + rand() * 0.3), 0.55, 2.1, { x: u, z: v }, 7); for (let i = 0; i < 4; i++) b.blob(RED, 0.09, { x: u + Math.cos(i * 1.7) * 0.4, y: 0.6 + i * 0.25, z: v + Math.sin(i * 1.7) * 0.4 }, 0) } }

/* The fair */
const bigWheel: Build = ({ solid, glass }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), g = glass.put({ x, z }, yaw), r = 8.4, y = 10, n = 14
  pair(s => { for (const u of [-3.4, 3.4]) b.cylinder(WHITE, 0.2, Math.hypot(y, 3.4), { x: u, z: s * 1.5, rz: Math.atan2(u, y) }, 7); for (let i = 0; i < n * 2; i++) { const a = (i + 0.5) / n * Math.PI; b.box(i % 2 ? RED : WHITE, 2 * r * Math.sin(Math.PI / n / 2) + 0.1, 0.22, 0.16, { x: Math.sin(a) * r, y: y + Math.cos(a) * r - 0.11, z: s * 0.9, rz: -a }) } })
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, u = Math.sin(a), v = Math.cos(a); pair(s => b.box(STEEL, 0.1, r, 0.1, { x: 0, y, z: s * 0.9, rz: -a })); b.box([RED, YELLOW, 0x3f7fd0, 0x37b78c][i % 4], 1.5, 0.8, 1.4, { x: u * r, y: y + v * r - 1.5 }).cone([RED, YELLOW, 0x3f7fd0, 0x37b78c][i % 4], 1.1, 0.5, { x: u * r, y: y + v * r - 0.1 }, 10); g.blob(0xffe2a8, 0.2, { x: u * r, y: y + v * r, z: 1.1 })
    g.blob(0xffe2a8, 0.14, { x: u * r * 0.6, y: y + v * r * 0.6, z: 1.05 })
  }
  b.cylinder(YELLOW, 0.8, 2.4, { y, z: -1.2, rx: Math.PI / 2 }, 14).box(0x3b4048, 11, 0.4, 5)
}
const helter: Build = ({ solid, glass }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), n = 34
  for (let i = 0; i < 8; i++) b.cylinder(i % 2 ? WHITE : RED, 1.9 - i * 0.12, 1.1, { y: i * 1.1 }, 14, 1.9 - (i + 1) * 0.12); b.cone(YELLOW, 1.7, 1.9, { y: 9.6 }, 14); glass.put({ x, z }, yaw).cylinder(0xffe2a8, 0.95, 0.9, { y: 8.8 }, 12)
  for (let i = 0; i < n; i++) { const a = i * 0.36, y = 8.3 - i * 0.24, r = 2.6 - y * 0.09; b.box(i % 2 ? 0x3f7fd0 : 0x5a96e0, 1.15, 0.14, 1.15, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ry: -a }).box(YELLOW, 0.1, 0.4, 1.2, { x: Math.cos(a) * (r + 0.55), y, z: Math.sin(a) * (r + 0.55), ry: -a }) }
}
const carousel: Build = ({ solid, glass, rand }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6), g = glass.at(x, z), n = 12, coats = [WHITE, 0xf2b8c6, 0x9fd8d0, YELLOW]
  b.cylinder(0xb5563c, 4.6, 0.4, {}, 24).cylinder(YELLOW, 0.9, 4, {}, 12)
  for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI; b.add(new ConeGeometry(5, 1.7, 1, 1, true, a, Math.PI / n), i % 2 ? RED : WHITE, { y: 4.75 }); if (i % 2) g.blob(0xffe2a8, 0.16, { x: Math.cos(a) * 4.9, y: 3.85, z: Math.sin(a) * 4.9 }) }
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = i % 2 ? 3.7 : 2.5, h = 1.1 + (i % 3) * 0.35, c = coats[i % 4], at = { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: -a }; b.cylinder(BRASS, 0.05, 3.6, { ...at, y: 0.4 }, 5).box(c, 0.34, 0.42, 1.1, { ...at, y: h }).box(c, 0.24, 0.6, 0.28, { x: at.x - Math.sin(a) * 0.55, z: at.z + Math.cos(a) * 0.55, y: h + 0.3, ry: -a }).box(RED, 0.38, 0.12, 0.4, { ...at, y: h + 0.4 }) }
  b.blob(YELLOW, 0.35, { y: 5.8 })
}
const BRASS = 0xd2a546
const stall: Build = ({ solid, glass, rand, pick }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), c = pick([RED, 0x3f7fd0, 0x37b78c, 0x8d5bd1])
  for (let i = 0; i < 12; i++) b.box(i % 2 ? WHITE : c, 0.62, 0.95, 3.4, { x: -3.4 + i * 0.62 }).box(i % 2 ? WHITE : c, 0.62, 0.1, 4.6, { x: -3.4 + i * 0.62, y: 3.1, z: 0.4, rx: 0.16 }).box(i % 2 ? WHITE : c, 0.62, 0.4, 0.08, { x: -3.4 + i * 0.62, y: 2.35, z: 2.66 })
  for (const u of [-3.6, 3.6]) pair(s => b.box(WHITE, 0.12, 3, 0.12, { x: u, z: s * 1.6 })); b.box(INK, 7, 2, 0.1, { y: 0.95, z: -1.6 })
  for (let i = 0; i < 9; i++) b.blob(pick([0xf2b8c6, YELLOW, 0x9fd8d0, 0xb58a52]), 0.32, { x: -3 + i * 0.75, y: 1.3 + (i % 2) * 0.7, z: -1.2 }).blob(pick([RED, YELLOW]), 0.16, { x: -3 + i * 0.75, y: 1.1, z: 1.2 }, 0); for (let i = 0; i < 7; i++) glass.put({ x, z }, yaw).blob(0xffe2a8, 0.13, { x: -3 + i, y: 2.3, z: 2.75 }); void rand
}
const marquee: Build = ({ solid }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), n = 20
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = i % 2 ? RED : WHITE; b.add(new CylinderGeometry(5.4, 5.4, 2.6, 1, 1, true, a, Math.PI * 2 / n), c, { y: 1.3 }).add(new CylinderGeometry(1.2, 5.9, 2.6, 1, 1, true, a, Math.PI * 2 / n), c, { y: 3.9 }).add(new CylinderGeometry(0.05, 1.3, 1.6, 1, 1, true, a, Math.PI * 2 / n), c, { y: 5.9 }) }
  b.cylinder(WOOD, 0.08, 2, { y: 6.4 }, 6).box(YELLOW, 1.1, 0.6, 0.05, { x: 0.55, y: 7.7 })
}

/* The beach */
const huts: Build = ({ solid, rand, pick }, x, z, yaw, w, d) => {
  const long = Math.max(w, d) - 1, n = Math.floor(long / 2.6), b = solid.put({ x, z }, yaw)
  for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 2.6, c = [0xf2b8c6, 0x9fd8d0, YELLOW, 0x7fa8dc, 0xff8f7a][(i + Math.floor(rand() * 2)) % 5]; for (let k = 0; k < 5; k++) b.box(k % 2 ? WHITE : c, 0.44, 2.2, 2.6, { x: u - 0.88 + k * 0.44, y: 0.35 }); b.add(new ConeGeometry(1.62, 1.1, 4, 1).rotateY(Math.PI / 4), shade(c, 0.8), { x: u, y: 3.1, sz: 1.2 }).box(shade(c, 0.6), 0.9, 1.7, 0.08, { x: u, y: 0.4, z: 1.33 }).box(WOOD, 2.2, 0.2, 1.2, { x: u, y: 0.12, z: 1.8 }); if (rand() < 0.6) b.box(pick([RED, 0x3f7fd0]), 0.6, 0.45, 0.6, { x: u, y: 0.3, z: 2.6 }) }
}
const deckchairs: Build = ({ solid, ground, rand, pick }, x, z) => { for (let i = 0; i < 5; i++) {
  const at = { x: x + (i % 2 ? 2.6 : -2.6) + (rand() - 0.5) * 1.6, z: z + (i - 2) * 2.1 }, c = pick([RED, 0x3f7fd0, YELLOW, 0x37b78c]), b = solid.put(at, rand() * 6)
  ground.put(at, rand() * 6).quad(pick([0xff8f7a, 0x7fd8f5, WHITE]), 1.2, 2.2, 1.4, 0, 0.026); b.cylinder(WHITE, 0.05, 2.5, { rz: 0.1 }, 5); for (let k = 0; k < 8; k++) b.add(new ConeGeometry(1.5, 0.6, 1, 1, true, k / 8 * 6.283, 0.786), k % 2 ? WHITE : c, { x: -0.24, y: 2.6, rz: 0.1 })
  for (let k = 0; k < 4; k++) b.box(k % 2 ? WHITE : c, 0.17, 0.06, 1.3, { x: 1.1 + k * 0.17, y: 0.55, rx: -0.6 })
} }
const boats: Build = ({ solid, rand, pick }, x, z) => { for (const v of [-3.2, 0, 3.2]) { const b = solid.put({ x, z: z + v }, 1.57 + (rand() - 0.5) * 0.4); b.prism(pick([0x3f7f8f, RED, WHITE, 0x3f7fd0]), [[0.95, -2.2], [0.95, 1.1], [0, 2.7], [-0.95, 1.1], [-0.95, -2.2]].reverse() as [number, number][], 0.8, { rz: 0.12 }, 1.12, WOOD); for (const q of [-1.2, 0.2]) b.box(shade(WOOD, 0.8), 1.8, 0.08, 0.35, { y: 0.84, z: q, rz: 0.12 }) } }
const lighthouse: Build = ({ solid, glass, rand }, x, z) => { const b = solid.at(x, z); for (let i = 0; i < 6; i++) b.cylinder(i % 2 ? RED : WHITE, 2.1 - i * 0.18, 2, { y: 0.6 + i * 2 }, 16, 2.1 - (i + 1) * 0.18); b.cylinder(DARK, 1.6, 0.25, { y: 12.6 }, 16).cone(RED, 1.3, 1.2, { y: 14.4 }, 14); glass.at(x, z).cylinder(0xfff0c0, 0.85, 1.6, { y: 12.8 }, 12); for (let i = 0; i < 12; i++) rock(b, 0x8f8a86, 0.6 + rand() * 0.7, Math.cos(i * 0.52) * 3, Math.sin(i * 0.52) * 3, rand) }
const dunes: Build = ({ solid, rand }, x, z) => { for (let i = 0; i < 3; i++) solid.at(x, z).blob(shade(0xdcc18e, 0.94 + rand() * 0.12), 2 + rand() * 2, { x: (rand() - 0.5) * 7, y: -0.3, z: (rand() - 0.5) * 7, sy: 0.34, ry: rand() * 6 }); for (let i = 0; i < 6; i++) reed(solid.at(x + (rand() - 0.5) * 10, z + (rand() - 0.5) * 10), rand) }

/* The gasworks */
const gasholder: Build = ({ solid }, x, z) => {
  const b = solid.at(x, z), r = 8.6, n = 18, tall = 11
  b.cylinder(0x7f9086, r - 0.7, 4.4, {}, 30).cylinder(0x8da095, r - 1.1, 2.6, { y: 4.4 }, 30).cone(0x9aac9f, r - 1.1, 0.9, { y: 7 }, 30); for (const y of [1.4, 2.9, 4.3]) b.cylinder(0x6b7c72, r - 0.62, 0.16, { y }, 30)
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, at = { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: -a }; b.box(0x5f6b74, 0.35, tall, 0.35, at); for (const y of [3.6, 7.2, tall - 0.3]) b.box(0x6d7a84, 0.2, 0.26, 2 * r * Math.sin(Math.PI / n) + 0.1, { x: Math.cos(a + Math.PI / n) * r * 0.985, y, z: Math.sin(a + Math.PI / n) * r * 0.985, ry: -a - Math.PI / n }) }
}
const works: Build = ({ solid, glass, rand }, x, z, yaw, w, d) => {
  const long = Math.max(w, d) - 3, b = solid.put({ x, z }, yaw), c = 0x97503e
  b.box(c, long, 5.2, 7); for (let i = 0; i < 4; i++) { const u = -long / 2 + (i + 0.5) * long / 4; b.gable(0x5c626c, c, 7.1, 1.7, long / 4, { x: u, y: 5.2, ry: Math.PI / 2 }); glass.put({ x, z }, yaw).box(rand() < 0.7 ? 0xffd98a : 0x9fc4cc, long / 4 - 1.8, 1.7, 0.1, { x: u, y: 2.2, z: 3.52 }); b.box(0xb9b2a5, long / 4 - 1.4, 0.2, 0.3, { x: u, y: 1.9, z: 3.55 }) }
  b.cylinder(0x8c4838, 1.35, 15, { x: long / 2 - 2, z: -2 }, 14, 0.95); for (const y of [3, 7, 11, 14.4]) b.cylinder(0xd8cdb8, 1.42 - y * 0.026, 0.35, { x: long / 2 - 2, y, z: -2 }, 14)
}
const pipes: Build = ({ solid }, x, z, yaw, w, d) => { const long = Math.max(w, d), b = solid.put({ x, z }, yaw); [[RED, -1.2, 1.9, 0.42], [STEEL, 0, 1.9, 0.5], [YELLOW, 1.2, 1.9, 0.34], [0x5b7d8a, 0, 3.1, 0.45]].forEach(([c, v, y, r]) => { b.cylinder(c, r, long - 1, { x: long / 2 - 0.5, y, z: v, rz: Math.PI / 2 }, 12); for (let u = -long / 2 + 2; u < long / 2; u += 4) b.cylinder(shade(c, 0.75), r + 0.1, 0.2, { x: u, y, z: v, rz: Math.PI / 2 }, 12) }); for (let u = -long / 2 + 1.5; u < long / 2; u += 4) { pair(s => b.box(DARK, 0.2, 3.6, 0.2, { x: u, z: s * 1.8 })); b.box(DARK, 0.2, 0.2, 3.8, { x: u, y: 1.2 }) } }
const tanks: Build = ({ solid, rand, pick }, x, z) => { for (const [u, v] of [[-2.9, -2.7], [2.9, -2.4], [0, 3]]) { const c = pick([WHITE, 0x7f9086, 0xc98a3c]), h = 3 + rand() * 2.4, b = solid.at(x, z); b.cylinder(c, 2, h, { x: u, z: v }, 18).blob(shade(c, 1.05), 2, { x: u, y: h, z: v, sy: 0.3 }).cylinder(shade(c, 0.7), 2.06, 0.18, { x: u, y: h * 0.5, z: v }, 18); for (let i = 0; i < 8; i++) b.box(DARK, 0.5, 0.06, 0.06, { x: u, y: 0.4 + i * h / 9, z: v + 2.05 }) } }

/* The snow */
const fir: Tree = (kit, x, z, size = 1) => { const { solid, leaves, rand } = kit, tall = (5.4 + rand() * 3) * size, wide = tall * 0.27, b = leaves.at(x, z), w = solid.at(x, z), light = 0.44 + rand() * 0.12; w.cylinder(0x5e4432, 0.2, tall * 0.35, {}, 6); for (let i = 0; i < 5; i++) { const t = i / 5, y = tall * (0.14 + t * 0.64), r = wide * (1 - t * 0.74), ry = rand() * 6; b.cone(shade(0xffffff, light * (0.8 + t * 0.5)), r, tall * 0.36, { y, ry }, 9); w.cone(shade(0xeef4ff, 0.95 + rand() * 0.08), r * 0.8, tall * 0.29, { y: y + tall * 0.08, ry: ry + 0.3 }, 9) } }
const snowmen: Build = ({ solid, rand, pick }, x, z) => { for (let i = 0; i < 3; i++) {
  const b = solid.put({ x: x + (i - 1) * 3.4, z: z + (rand() - 0.5) * 6 }, rand() * 6), c = pick([RED, 0x3f7fd0, MINT]); b.blob(0xf4f8ff, 0.95, { y: 0.7 }).blob(0xf4f8ff, 0.68, { y: 1.95 }).blob(0xf4f8ff, 0.46, { y: 2.85 }).cone(0xf08a2c, 0.1, 0.55, { y: 2.85, z: 0.4, rx: Math.PI / 2 }, 6).cylinder(c, 0.52, 0.2, { y: 2.45 }, 12).box(c, 0.2, 0.8, 0.1, { x: 0.3, y: 1.75, z: 0.6, rx: -0.2 })
  b.cylinder(INK, 0.5, 0.07, { y: 3.2 }, 12).cylinder(INK, 0.34, 0.55, { y: 3.24 }, 12); pair(s => b.blob(INK, 0.07, { x: s * 0.17, y: 2.98, z: 0.4 }, 0).cylinder(0x6b4e38, 0.05, 1.1, { x: s * 0.6, y: 2, rz: s * -1 }, 5))
} }
const drifts: Build = ({ solid, rand }, x, z) => { for (let i = 0; i < 4; i++) solid.at(x, z).blob(shade(0xe9f0fb, 0.95 + rand() * 0.07), 1.4 + rand() * 2, { x: (rand() - 0.5) * 8, y: -0.3, z: (rand() - 0.5) * 8, sy: 0.42, ry: rand() * 6 }) }
const igloo: Build = ({ solid, rand }, x, z) => { const b = solid.put({ x, z }, rand() * 6); for (let row = 0; row < 6; row++) { const a = (row + 0.5) / 6 * Math.PI / 2, r = Math.cos(a) * 2.7, n = Math.max(4, Math.round(r * 5.4)); for (let i = 0; i < n; i++) { const t = (i + (row % 2) / 2) / n * Math.PI * 2; b.box(shade(0xe6effc, 0.9 + rand() * 0.12), 2 * Math.PI * r / n - 0.06, 0.62, 0.5, { x: Math.sin(t) * r, y: Math.sin(a) * 2.5 - 0.2, z: Math.cos(t) * r, ry: t, rx: -a * 0.8 }) } } b.box(0xdfe9f8, 1.7, 1.4, 1.5, { z: 3 }).box(0x2b3550, 1, 1, 0.1, { z: 3.75 }) }
/** A frozen pond with a hole in it, and someone who is hoping for a fish. */
const ice: Build = (kit, x, z, _, w, d) => { const ring = (k: number): [number, number][] => Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 6.283, r = k * (1 + 0.08 * Math.sin(a * 3)); return [Math.cos(a) * r * (w / 2 - 1.4), Math.sin(a) * r * (d / 2 - 1.4)] }), g = kit.ground.at(x, z), b = kit.solid.at(x, z); g.poly(0xcfdcee, ring(1.08), { y: 0.026 }).poly(0xa6c6e2, ring(1), { y: 0.03 }).poly(0xb9d6ec, ring(0.7), { y: 0.034 }); for (let i = 0; i < 8; i++) g.quad(0xe4f0fb, 1 + kit.rand() * 3, 0.07, (kit.rand() - 0.5) * w * 0.5, (kit.rand() - 0.5) * d * 0.5, 0.038, kit.rand() * 3); g.disc(0x2f4a68, 0.5, 0.4, 0, 0.042); b.box(RED, 0.5, 0.45, 0.5, { x: -0.8 }).cylinder(0x3f7fd0, 0.32, 0.9, { x: -0.8, y: 0.45 }, 8, 0.24).blob(0xf0c9a4, 0.24, { x: -0.8, y: 1.5 }).cylinder(WOOD, 0.03, 1.5, { x: -0.6, y: 1, rz: -1.1 }, 4) }
const chalet: Build = (kit, x, z, yaw) => { lodge(kit, x, z, yaw, 0, 0); kit.solid.put({ x, z }, yaw).gable(0xf0f5ff, 0xf0f5ff, 8.2, 2.7, 7.1, { y: 3.12 }) }

const everywhere: Piece[] = [{ build: paddock, w: 1, d: 1, count: 6 }, { build: van, w: 1, d: 1, count: 3 }, { build: tractor, w: 1, d: 1, count: 2 }]
/** The ground, the earth under it that the track is made of, the trees beside the track, what stands where, and what fills in the rest. */
export const LAND: Record<Place, { grass: number; stripes?: boolean; verge: number; earth: number; trees: number; tree: Tree; /** The south side is under water. */ sea?: boolean; pieces: Piece[]; filler: [number, Build][] }> = {
  allotment: { grass: 0x8aa84e, verge: 0x93954f, earth: 0xb87448, trees: 0.35, tree: oak, pieces: [
    { build: cabbages, w: 1, d: 1, count: 14 }, { build: shed, w: 1, d: 1, count: 14 }, { build: rows([0x5f8a3f, 0x6f9a48], 0.4), w: 1, d: 1, count: 8 }, { build: greenhouse, w: 1, d: 1, count: 9 }, { build: beans, w: 1, d: 1, count: 9 }, { build: rows([0x6b4a30, 0x7a5638], 0), w: 1, d: 1, count: 8 }, { build: pond(10), w: 1, d: 1, count: 2 }, { build: cars, w: 2, d: 1, count: 2 }, ...everywhere,
  ], filler: [[0.3, cabbages], [0.5, copse(oak, 1.4)], [0.66, rows([0x7a9a3f, 0x5f8a3f], 0.5)], [1, nothing]] },
  fair: { grass: 0x7f9a52, verge: 0x9a8a5c, earth: 0xc07a50, trees: 0.12, tree: oak, pieces: [
    { build: bigWheel, w: 2, d: 1, count: 4, tall: true }, { build: stall, w: 1, d: 1, count: 18 }, { build: carousel, w: 1, d: 1, count: 6 }, { build: helter, w: 1, d: 1, count: 5, tall: true }, { build: marquee, w: 1, d: 1, count: 6 }, { build: caravan, w: 1, d: 1, count: 6 }, { build: cars, w: 2, d: 1, count: 4 }, { build: loos, w: 1, d: 1, count: 2 }, ...everywhere,
  ], filler: [[0.2, stall], [0.34, copse(oak, 1.4)], [1, nothing]] },
  beach: { grass: 0xdcc18e, verge: 0xcfb17e, earth: 0xcc9c68, trees: 0, tree: oak, sea: true, pieces: [
    { build: huts, w: 2, d: 1, count: 12 }, { build: deckchairs, w: 1, d: 1, count: 14 }, { build: boats, w: 1, d: 1, count: 6 }, { build: lighthouse, w: 1, d: 1, count: 2, tall: true }, { build: caravan, w: 1, d: 1, count: 6 }, { build: stall, w: 1, d: 1, count: 3 }, { build: cars, w: 2, d: 1, count: 3 }, ...everywhere,
  ], filler: [[0.42, dunes], [0.56, deckchairs], [1, nothing]] },
  gasworks: { grass: 0x6f7f5c, verge: 0x7a7566, earth: 0x9a6446, trees: 0.12, tree: oak, pieces: [
    { build: gasholder, w: 2, d: 2, count: 4, tall: true }, { build: works, w: 2, d: 1, count: 8, tall: true }, { build: tanks, w: 1, d: 1, count: 9 }, { build: pipes, w: 2, d: 1, count: 6 }, { build: heap(0x3a3c44), w: 1, d: 1, count: 6 }, { build: heap(0xb5673f), w: 1, d: 1, count: 3 }, { build: boxes, w: 1, d: 1, count: 7 }, { build: cars, w: 2, d: 1, count: 2 }, { build: pond(12), w: 1, d: 1, count: 3 }, ...everywhere,
  ], filler: [[0.16, boxes], [0.36, copse(oak, 1.5)], [0.42, tanks], [1, nothing]] },
  snow: { grass: 0xdde7f5, verge: 0xc9d5e8, earth: 0x9c7a6c, trees: 0.7, tree: fir, pieces: [
    { build: chalet, w: 1, d: 1, count: 9 }, { build: snowmen, w: 1, d: 1, count: 8 }, { build: ice, w: 2, d: 1, count: 4 }, { build: igloo, w: 1, d: 1, count: 5 }, { build: cars, w: 2, d: 1, count: 2 }, ...everywhere,
  ], filler: [[0.55, copse(fir, 3)], [0.8, drifts], [0.86, snowmen], [1, nothing]] },
  stadium: { grass: 0x5f8a4c, stripes: true, verge: 0x7d7f78, earth: 0xb8683c, trees: 0, tree: oak, pieces: [
    { build: terrace, w: 2, d: 1, count: 30, tall: true }, { build: screen, w: 1, d: 1, count: 4, tall: true }, { build: loos, w: 1, d: 1, count: 3 }, { build: cars, w: 2, d: 1, count: 12, tall: true }, ...everywhere, ...everywhere,
  ], filler: [[0.1, copse(oak, 2)], [1, nothing]] },
}

/** Lays the ground, stands the big things where there's room, the nearest to the road first, and fills in between. `clear` says whether a tree could go there. */
export function* scatter(kit: Kit, place: Place, plots: Plot[], size: number, clear: (x: number, z: number) => boolean): Generator<void> {
  const land = LAND[place], { ground, rand } = kit, at = new Map(plots.map(p => [`${p.c},${p.r}`, p])), nearest = [...plots].sort((a, b) => a.gap - b.gap)
  const shore = land.sea ? Math.max(...plots.filter(p => p.gap < 0).map(p => p.r)) + 2 : Infinity
  for (const [i, p] of plots.entries()) {
    if (p.r >= shore) { // waves
      const g = ground.at(p.x, p.z); p.used = true; g.quad(shade(0x3f86a0, 1 - (p.r - shore) * 0.09), size, size, 0, 0, 0); if (p.r === shore) for (let k = 0; k < 6; k++) g.disc(0xe9f6f6, 1.2 + rand() * 0.4, -5 + k * 2, -size / 2 + 0.2, 0.01, 10)
      for (let k = 0; k < 4; k++) g.quad(0xbfe3ea, 1.5 + rand() * 4, 0.16, (rand() - 0.5) * 6, (k - 1.5) * 2.8, 0.02)
      continue
    }
    const g = ground.at(p.x, p.z), base = land.stripes ? shade(land.grass, p.c % 2 ? 1.05 : 0.95) : shade(land.grass, 0.97 + rand() * 0.06)
    g.quad(base, size, size, 0, 0, 0)
    for (let k = 0; k < 3; k++) g.disc(shade(land.grass, 0.88 + rand() * 0.26), 0.8 + rand() * 2.4, (rand() - 0.5) * (size - 5), (rand() - 0.5) * (size - 5), 0.008 + k * 0.004, 9)
    if (i % 30 === 0) yield
  }
  /** Which quarter turn faces the road: towards the plot next door that is closest to it. */
  const facing = (cells: Plot[]) => {
    const [first] = cells, last = cells[cells.length - 1], look = (dc: number, dr: number) => Math.min(...cells.map(p => at.get(`${p.c + dc * (last.c - first.c + 1)},${p.r + dr * (last.r - first.r + 1)}`)?.gap ?? 999))
    return ([[look(0, 1), 0], [look(1, 0), Math.PI / 2], [look(0, -1), Math.PI], [look(-1, 0), -Math.PI / 2]] as [number, number][]).reduce((a, b) => b[0] < a[0] ? b : a)[1]
  }
  const fits = (p: Plot, w: number, d: number, tall = false) => { const cells: Plot[] = []; for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) { const q = at.get(`${p.c + i},${p.r + j}`); if (!q || q.used || tall && q.inside) return; cells.push(q) } return cells }
  const put = (build: Build, cells: Plot[], w: number, d: number) => {
    const x = cells.reduce((a, p) => a + p.x, 0) / cells.length, z = cells.reduce((a, p) => a + p.z, 0) / cells.length; let yaw = facing(cells)
    if (w !== d) { const along = w > d ? 0 : Math.PI / 2; if (Math.abs(Math.sin(yaw - along)) > 0.5) yaw = along } // long things stand along their plots
    for (const p of cells) p.used = true
    build(kit, x, z, yaw, w * size, d * size)
  }
  // Take turns, so that the best places near the road aren't all given to the first thing on the list.
  const queue = land.pieces.map(p => ({ ...p, left: p.count, from: 0 }))
  for (let round = 0; queue.some(q => q.left > 0); round++) for (const q of queue) {
    if (q.left <= 0) continue
    q.left--
    const turned = q.w !== q.d && rand() < 0.5, tries = Math.floor(rand() * 14)
    let skipped = 0
    search: for (const p of nearest) for (const [w, d] of turned ? [[q.d, q.w], [q.w, q.d]] : [[q.w, q.d], [q.d, q.w]]) {
      const cells = fits(p, w, d, q.tall)
      if (!cells) continue
      if (skipped++ < tries) continue search
      put(q.build, cells, w, d); break search
    }
    yield
  }
  for (const p of plots) {
    if (p.used) { if (p.gap > -4 && p.gap < 3.6) for (let i = 0; i < 2; i++) { const x = p.x + (rand() - 0.5) * 9, z = p.z + (rand() - 0.5) * 9; if (rand() < land.trees && clear(x, z)) land.tree(kit, x, z, 0.8) } continue }
    const roll = rand(); land.filler.find(([to]) => roll < to)![1](kit, p.x, p.z, 0, size, size)
    if (Math.floor(p.x) % 5 === 0) yield
  }
}

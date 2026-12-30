import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshLambertMaterial } from 'three'
import type { Dirt } from '../game/Dirt'
import { VERGE } from '../game/Track'
import type { Track } from '../game/Track'
import { seeded } from '../Shapes'

/** Height of a fresh track (m). Ruts go down from it, and loose dirt piles up. */
const LEVEL = 0.2

/** The top of the track, drawn from what the bikes have done to it. It starts combed smooth, and does not stay that way. */
export class Surface {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>
  private track: Track
  private lanes = 0
  private half: number
  /** Something different for each spot, 0 to 1. */
  private noise: Float32Array
  private base: Color
  constructor(track: Track, earth: number) {
    this.track = track; this.half = track.def.half; this.base = new Color(earth)
    const rows = track.points.length, lanes = this.lanes = Math.floor(this.half * 2 / 0.6) + 3, rand = seeded(track.def.id.length * 131 + 7), g = new BufferGeometry(), index: number[] = [] // the lanes in Dirt, and one more on each side
    this.noise = Float32Array.from({ length: rows * lanes }, rand)
    for (let i = 0; i < rows; i++) for (let j = 0; j < lanes - 1; j++) { const a = i * lanes + j, b = a + 1, c = (i + 1) % rows * lanes + j, d = c + 1; index.push(a, b, d, a, d, c) }
    g.setIndex(index)
    for (const name of ['position', 'color']) g.setAttribute(name, new BufferAttribute(new Float32Array(rows * lanes * 3), 3).setUsage(DynamicDrawUsage))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(rows * lanes * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3))
    this.mesh = new Mesh(g, new MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    for (let i = 0; i < rows; i++) this.row(i)
  }
  private row(i: number, dirt?: Dirt) {
    const { lanes, noise, base, half } = this, p = this.track.points[i], { position, color } = this.mesh.geometry.attributes, rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw)
    for (let j = 0; j < lanes; j++) {
      const k = i * lanes + j, rim = j === 0 || j === lanes - 1, d = rim ? (j ? 1 : -1) * (half + VERGE + 0.1) : -half + (j - 1) * (2 * half / (lanes - 3)), n = noise[k], q = i * (lanes - 2) + j - 1
      const dug = rim || !dirt ? 0 : dirt.wear[q], piled = rim || !dirt ? 0 : dirt.loam[q]
      // It crumbles in patches, some spots long before others, so a little wear can be seen from up here.
      const wear = Math.min(1, dug * (1 + n * 3.2)), loam = Math.min(1, piled * (1 + n * 7))
      position.setXYZ(k, p.x + rx * d, LEVEL + (n - 0.5) * 0.02 - wear * (0.05 + n * 0.11) + loam * (0.03 + n * 0.16) - (rim ? 0.03 : 0), p.z + rz * d)
      // Fresh: combed into stripes. Worn: dark and damp from underneath. Loose: pale and crumbly.
      const comb = rim ? 0.8 : 1 + (j % 2 ? 0.07 : -0.07) + (n - 0.5) * 0.09, light = comb * (1 - Math.min(0.62, wear * (0.62 + n * 0.3))) * (1 + loam * (0.1 + n * 0.55))
      color.setXYZ(k, base.r * light, base.g * light * (1 - wear * 0.1), base.b * light * (1 - wear * 0.12))
    }
  }
  /** Draws whatever has changed, or all of it for a track that nobody has touched yet. */
  show(dirt: Dirt, all = false) {
    const rows = all ? this.track.points.map((_, i) => i) : dirt.changed
    if (!all && !dirt.changed.size) return
    const { position, color } = this.mesh.geometry.attributes as Record<string, BufferAttribute>
    for (const i of rows) this.row(i, dirt)
    // three.js clears these once it has sent them, so nothing is lost if a frame isn't drawn.
    for (const a of [position, color]) if (all) a.addUpdateRange(0, a.array.length); else for (const i of rows) a.addUpdateRange(i * this.lanes * 3, this.lanes * 3)
    position.needsUpdate = color.needsUpdate = true
    dirt.changed.clear()
  }
}

import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'
import type { Light as Name } from './Tracks'

interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; back: number; leaves: number; glow: number; haze: string }
/** One kind of light for each track. `from` is where the sun is; `haze` tints the edges of the picture (style.css). */
const MOODS: Record<Name, Mood> = {
  sunset: { sun: 0xffb87a, power: 3.2, from: [-0.95, 0.66, 0.4], sky: 0xa9a6dc, earth: 0x7a6474, fill: 1.35, back: 0x8a6a70, leaves: 0xa9924a, glow: 0.45, haze: '#c8643f' },
  dusk: { sun: 0xf29ac0, power: 2.1, from: [0.75, 0.85, -0.5], sky: 0x8f86d0, earth: 0x55456e, fill: 1.55, back: 0x4a3c62, leaves: 0x7f8a78, glow: 0.75, haze: '#4b2f6b' },
  evening: { sun: 0xa9c8f2, power: 1.9, from: [-0.6, 1, 0.5], sky: 0x7a9ad0, earth: 0x4a5470, fill: 1.5, back: 0x2f4a68, leaves: 0x6f9a8c, glow: 0.8, haze: '#17395c' },
  rain: { sun: 0xb9d2e2, power: 1.6, from: [-0.45, 1.1, -0.5], sky: 0x86a4b4, earth: 0x4d5a66, fill: 1.6, back: 0x46545e, leaves: 0x5d8a74, glow: 0.7, haze: '#26424f' },
  frost: { sun: 0xcfdcff, power: 1.9, from: [0.55, 0.9, 0.45], sky: 0x93a6da, earth: 0x6a6f96, fill: 1.5, back: 0x5a6690, leaves: 0x6f97a0, glow: 0.7, haze: '#2c3a6b' },
  night: { sun: 0x8fa8e8, power: 1.35, from: [-0.5, 1.1, -0.5], sky: 0x6474ac, earth: 0x3a3a5c, fill: 1.45, back: 0x182238, leaves: 0x55799a, glow: 1, haze: '#0a1330' },
}

export class Light {
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private from = new Vector3()
  private scene: Scene
  current: Mood = MOODS.sunset
  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 220
    scene.add(this.sun, this.sun.target, this.sky)
  }
  set(id: Name) {
    const m = this.current = MOODS[id]
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.from.set(...m.from).normalize()
    this.sky.color.set(m.sky); this.sky.groundColor.set(m.earth); this.sky.intensity = m.fill
    this.scene.background = new Color(m.back)
    document.documentElement.style.setProperty('--haze', m.haze); document.body.dataset.mood = id
    return m
  }
  /** Keeps the shadows sharp by covering only what can be seen. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 4) * 4, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.z / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 110)
  }
}

import { BIKE } from './Bike'
import type { Bike } from './Bike'

const MASTER = 0.7, IDLE = 38 // engine note at rest (Hz)
type Wave = OscillatorType

/** Everything is synthesised: one big cylinder, dirt, ruts, a steel shoe, the boost, and one-shot effects. Never changes the game. */
export class Sound {
  private ctx: AudioContext
  private master: GainNode
  private drive: GainNode
  private noise: AudioBuffer
  private voices: { osc: OscillatorNode; scale: number }[]
  private rattle: OscillatorNode
  private engineGain: GainNode
  private engineFilter: BiquadFilterNode
  private road: GainNode
  private spray: GainNode
  private shoe: GainNode
  private rumble: GainNode
  private rumbleOsc: OscillatorNode
  private whoosh: GainNode
  private sources: AudioScheduledSourceNode[] = []
  private wait: Record<string, number> = {}

  /** Construct inside a tap or key press, which iOS needs before it will play sound. */
  constructor(muted: boolean) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : MASTER; this.master.connect(ctx.destination)
    this.drive = this.gain(0, this.master)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    // Engine: a harmonic-rich note, clipped, with a fast flutter on its volume.
    this.engineGain = this.gain(0.1, this.drive)
    this.engineFilter = this.filter('lowpass', 300, 0.8, this.engineGain)
    const clip = ctx.createWaveShaper(), curve = new Float32Array(512)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 255.5 - 1) * 2)
    clip.curve = curve
    const clatter = this.gain(0.75, clip); clip.connect(this.engineFilter)
    const voice = (scale: number, level: number, type: Wave) => ({ osc: this.oscillator(type, IDLE * scale, this.gain(level, clatter)), scale })
    this.voices = [voice(1, 0.55, 'sawtooth'), voice(2, 0.2, 'square'), voice(0.5, 0.6, 'triangle')]
    this.rattle = this.oscillator('square', IDLE / 2, this.gain(0.38, clatter.gain)) // half speed: a thump for every other turn

    this.road = this.hiss('lowpass', 420, 0.8)
    this.spray = this.hiss('bandpass', 1250, 0.5)
    this.shoe = this.hiss('bandpass', 3400, 5)
    this.rumble = this.gain(0, this.drive)
    this.rumbleOsc = this.oscillator('square', 40, this.filter('lowpass', 420, 0.8, this.rumble))
    this.whoosh = this.hiss('bandpass', 900, 0.6)
    void ctx.resume()
  }
  private gain(value: number, to: AudioNode | AudioParam) { const g = this.ctx.createGain(); g.gain.value = value; g.connect(to as AudioNode); return g }
  private filter(type: BiquadFilterType, frequency: number, q: number, to: AudioNode) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f }
  private oscillator(type: Wave, frequency: number, to: AudioNode) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.connect(to); o.start(); this.sources.push(o); return o }
  private hiss(type: BiquadFilterType, frequency: number, q: number) {
    const g = this.gain(0, this.drive), s = this.ctx.createBufferSource()
    s.buffer = this.noise; s.loop = true; s.connect(this.filter(type, frequency, q, g)); s.start(); this.sources.push(s)
    return g
  }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.03) }
  setActive(active: boolean) { this.drive.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.12); if (active) void this.ctx.resume() }
  update(c: Bike) {
    const t = this.ctx.currentTime, set = (p: AudioParam, value: number, ease = 0.06) => p.setTargetAtTime(value, t, ease)
    const speed = Math.min(1.2, Math.abs(c.v) / BIKE.top), push = c.boosting ? 1 : c.throttle, spin = c.slide * push // one gear: the note follows the back wheel, not the road
    const note = IDLE + speed * 78 + spin * 26 + push * 8 + (c.boosting ? 16 : 0)
    for (const o of this.voices) set(o.osc.frequency, note * o.scale, 0.05)
    set(this.rattle.frequency, note / 2); set(this.engineFilter.frequency, 380 + note * 6 + push * 900, 0.08); set(this.engineGain.gain, 0.06 + push * 0.06 + speed * 0.02, 0.08)
    set(this.road.gain, speed * 0.12 + (c.off ? 0.08 : 0)); set(this.spray.gain, c.slide * speed * (0.1 + push * 0.14), 0.05); set(this.shoe.gain, (c.booted ? 0.09 : c.slide * 0.022) * Math.min(1, speed * 2), 0.05)
    set(this.rumble.gain, c.wear * speed * 0.22, 0.03); set(this.rumbleOsc.frequency, 12 + Math.abs(c.v) * 1.1)
    set(this.whoosh.gain, c.boosting ? 0.2 : 0, 0.05)
  }
  private tone(type: Wave, from: number, to: number, length: number, level: number, delay = 0) {
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.setValueAtTime(level, t + Math.max(0.01, length * 0.35)); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    o.connect(g).connect(this.master); o.start(t); o.stop(t + length + 0.02)
  }
  private crunch(frequency: number, length: number, level: number, delay = 0, type: BiquadFilterType = 'lowpass') {
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = frequency
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + length)
  }
  play(name: 'light' | 'go' | 'bump' | 'full' | 'lap' | 'finish' | 'star' | 'tap', power = 1) {
    const t = this.ctx.currentTime
    if (t < (this.wait[name] ?? 0)) return
    this.wait[name] = t + (name === 'bump' ? 0.18 : 0.04)
    switch (name) {
      case 'light': this.tone('square', 440, 440, 0.22, 0.09); break
      case 'go': this.tone('square', 880, 880, 0.6, 0.1); this.tone('triangle', 880, 880, 0.6, 0.14); break
      case 'bump': { const l = Math.min(0.5, 0.08 + power * 0.03); this.crunch(320, 0.2, l); this.tone('sine', 120, 45, 0.2, l); if (power > 9) this.crunch(1600, 0.16, 0.22) } break
      case 'full': [784, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.13, 0.13, i * 0.07)); break
      case 'lap': [659, 784, 988].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.16, i * 0.09)); break
      case 'finish': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { this.tone('triangle', f, f, i === 5 ? 0.6 : 0.17, 0.17, i * 0.12); this.tone('square', f / 2, f / 2, 0.14, 0.035, i * 0.12) }); break
      case 'star': this.tone('triangle', 784 * 2 ** (power / 5), 1175 * 2 ** (power / 5), 0.3, 0.18); break
      case 'tap': this.tone('triangle', 520, 640, 0.07, 0.09); break
    }
  }
  dispose() { for (const s of this.sources) s.stop(); void this.ctx.close() }
}

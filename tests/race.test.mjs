import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { modules } from './harness.mjs'
const { server, result: [{ TRACKS }, { Track, VERGE }, { Bike, BIKES, BIKE }, { Race, MANNERS, RIVALS, starsFor, ordinal }, { Dirt }, Storage] } = await modules(['game/Tracks', 'game/Track', 'game/Bike', 'game/Race', 'game/Dirt', 'game/Storage'])
after(() => server.close())
const DT = 1 / 120, tracks = TRACKS.map(def => new Track(def)), GO = { steer: 0, throttle: 1, boot: 0, boost: 0 }
/** A bike on a fresh track of its own. */
const ride = (t, def) => { const c = new Bike(t, def); c.dirt = new Dirt(t); return c }
const store = new Map()
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
beforeEach(() => store.clear())

test('every track joins up, turns left, and has room for the fence inside every corner', () => {
  for (const t of tracks) {
    t.points.forEach((p, i) => {
      const q = t.points[(i + 1) % t.points.length], gap = Math.hypot(q.x - p.x, q.z - p.z)
      assert.ok(Math.abs(gap - t.step) < 0.02, `${t.def.name}: ${gap} m between points at ${(i * t.step).toFixed(0)} m`)
    })
    for (const b of t.bends) assert.equal(b.side, -1)
    for (const b of t.bends) assert.ok(b.radius > t.edge((b.from + b.to) / 2) + 1, `${t.def.name}: corner at ${b.from.toFixed(0)} m is too tight`)
    assert.equal(t.at(0).curve, 0); assert.equal(t.at(-12).curve, 0, `${t.def.name}: the grid is on a corner`)
  }
})
test('no two parts of a track overlap', () => {
  for (const t of tracks) for (let i = 0; i < t.points.length; i += 3) for (let j = 0; j < i; j += 3) {
    const a = i * t.step, b = j * t.step
    if (Math.abs(t.gap(a, b)) < 60) continue
    const gap = Math.hypot(t.points[i].x - t.points[j].x, t.points[i].z - t.points[j].z)
    assert.ok(gap > t.edge(a) + t.edge(b) + 4, `${t.def.name}: ${a.toFixed(0)} m and ${b.toFixed(0)} m are ${gap.toFixed(0)} m apart`)
  }
})
test('a place on the track is found again', () => {
  for (const t of tracks) for (let s = 0; s < t.length; s += 13) for (const d of [-t.def.half, 0, t.def.half]) {
    const p = t.beside(s, d), at = t.locate(p.x, p.z, s + 4)
    assert.ok(Math.abs(t.gap(at.s, s)) < 0.4 && Math.abs(at.d - d) < 0.1, `${t.def.name} ${s} ${d}: ${at.s} ${at.d}`)
  }
})
test('all six start side by side, behind the tapes', () => {
  for (const t of tracks) {
    const { racers } = new Race(t, { manners: 0 }), places = racers.map(r => r.bike.d).sort((a, b) => a - b)
    assert.ok(racers.every(r => t.gap(0, r.bike.s) < -1 && Math.abs(r.bike.d) + BIKE.halfWidth <= t.def.half))
    assert.ok(places.every((d, i) => !i || d - places[i - 1] > BIKE.halfWidth * 2 + 0.3), places.join())
  }
})
test('steering right goes right', () => {
  const c = ride(tracks[0], BIKES[0]); c.reset(-30, 0); c.v = 12
  for (let i = 0; i < 60; i++) c.step(DT, { ...GO, steer: 1 })
  assert.ok(c.d > 0.5, String(c.d))
})
/** A bike going into the first bend at full speed, steering `steer` until `cut`, then `then`. */
const bend = (steer, then, seconds = 1.3, t = tracks[0]) => {
  const c = ride(t, BIKES[0]), b = t.bends[0]
  c.reset(b.from + 2, 2); c.v = 28
  for (let i = 0; i < 120 * seconds; i++) c.step(DT, { ...GO, steer: i < 40 ? steer : then })
  return c
}
test('turn left to start a slide, then right to hold it: you go left, and the boost fills', () => {
  const c = bend(-1, 1), t = tracks[0]
  assert.ok(c.locked && c.slip > 0.4 && c.slide > 0.5, `slip ${c.slip}, slide ${c.slide}`)
  assert.ok(c.charge > 0.1 && Math.abs(c.d) < t.def.half && c.v > 14, `charge ${c.charge}, at ${c.d}, ${c.v} m/s`)
  assert.ok(!bend(0, 0).charge)
})
test('no bike gets past the fences, whatever it does', () => {
  let seed = 7
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (const t of tracks) for (const def of BIKES) {
    const c = ride(t, def); c.reset(0, 0); c.charge = 1
    let drive = GO
    for (let i = 0; i < 120 * 40; i++) {
      if (i % 40 === 0) drive = { steer: Math.round(rand() * 2 - 1), throttle: rand() > 0.1 ? 1 : 0, boot: rand() > 0.85 ? 1 : 0, boost: rand() > 0.6 ? 1 : 0 }
      if (i % 900 === 0) c.charge = 1
      c.step(DT, drive)
      assert.ok(Number.isFinite(c.x + c.z + c.v + c.yaw) && t.distance(c.x, c.z) < c.half + VERGE + 0.05, `${t.def.name} ${def.name} at ${c.s}`)
      assert.ok(c.v < BIKE.top * 1.35)
    }
  }
})
test('nobody gets stuck against the fence, whichever way they steer', () => {
  for (const t of tracks) for (const side of [-1, 1]) for (const steer of [-1, 1]) {
    const c = ride(t, BIKES[0]); c.reset(t.bends[0].from - 10, side * (t.def.half + VERGE)); c.v = 5
    let far = 0
    for (let i = 0; i < 120 * 6; i++) { const s = c.s; c.step(DT, { ...GO, steer }); far += Math.abs(t.gap(s, c.s)) }
    assert.ok(far > 40, `${t.def.name} ${side} ${steer}: ${far.toFixed(0)} m in six seconds`)
  }
})
test('the track gets rougher every lap, and what comes out of it lands further out', () => {
  for (const t of tracks) {
    const race = new Race(t, { manners: 1, auto: true }), rough = [0]
    while (!race.player.finish) { race.step(DT); if (race.player.laps.length === rough.length) rough.push(race.dirt.rough) }
    assert.ok(rough.every((r, i) => !i || r > rough[i - 1] + 0.03) && rough.at(-1) > 0.3, `${t.def.name}: ${rough.map(r => r.toFixed(2))}`)
    const { rows, lanes, wear, loam } = race.dirt, middle = f => { let sum = 0, all = 0; for (let k = 0; k < rows * lanes; k++) { sum += f[k] * (k % lanes); all += f[k] } return sum / all }
    assert.ok(middle(loam) > middle(wear) + 0.5, `${t.def.name}: loose at ${middle(loam)}, worn at ${middle(wear)}`)
  }
})
test('ruts slow you down, the old one minds least, and each bike is best at something', () => {
  const run = (def, worn) => { const c = ride(tracks[2], def); if (worn) c.dirt.wear.fill(1); c.reset(-60, 0); c.v = 20; for (let i = 0; i < 200; i++) c.step(DT, GO); return c.v }
  const lost = BIKES.map(def => 1 - run(def, true) / run(def, false))
  assert.ok(lost.every(v => v > 0.01) && Math.min(...lost) === lost[BIKES.findIndex(b => b.id === 'gaffer')], lost.join())
  const best = key => BIKES.reduce((a, b) => b[key] > a[key] ? b : a).id
  assert.deepEqual(['top', 'accel', 'corner', 'rough'].map(best), ['flo', 'nonna', 'shovel', 'gaffer'])
})
test('no rival has your colour or your number', () => {
  for (const { colour, number } of RIVALS) {
    const [me, ...rest] = new Race(tracks[0], { manners: 0, colour, number }).racers
    assert.ok(me.colour === colour && me.number === number && rest.every(r => r.colour !== colour && r.number !== number))
  }
})
test('boost is faster, and runs out', () => {
  const t = tracks[2], run = charge => { const c = ride(t, BIKES[0]); c.reset(-60, 0); c.v = 28; c.charge = charge; for (let i = 0; i < 120; i++) c.step(DT, { ...GO, boost: 1 }); return c }
  assert.ok(run(1).v > run(0).v + 2.5, `${run(1).v} against ${run(0).v}`)
  assert.equal(run(0.15).charge, 0)
})
test('riding backwards over the line is not a lap', () => {
  const race = new Race(tracks[0], { manners: 0 }); race.racers.length = 1; race.countdown = 0
  for (let i = 0; i < 120 * 20; i++) { const r = Math.floor(i / 300) % 2; race.step(DT, { steer: 0, throttle: r ? 0 : 0.4, boot: r ? 1 : 0, boost: 0 }) }
  assert.equal(race.player.laps.length, 0)
})
test('everyone finishes every race, and ruder is faster', () => {
  for (const t of tracks) {
    let last = Infinity
    for (const manners of MANNERS.keys()) {
      const race = new Race(t, { manners, auto: true })
      let stuck = 0
      const recover = race.recover.bind(race); race.recover = r => { stuck++; recover(r) }
      while (!race.racers.every(r => r.finish) && race.time < 300) race.step(DT)
      assert.ok(race.racers.every(r => r.finish && r.laps.length === t.def.laps ), `${t.def.name} ${manners}`)
      assert.ok(stuck < 3, `${t.def.name} ${manners}: stuck ${stuck} times`)
      const best = Math.min(...race.racers.slice(1).map(r => r.finish))
      assert.ok(best < last, `${t.def.name}: ${manners} isn't faster`); last = best
    }
    for (const bike of BIKES) { // the same driver in the player's bike, on an empty track, beats the fastest rude rival
      const race = new Race(t, { manners: 2, bike, auto: true }); race.racers.length = 1
      while (!race.player.finish) race.step(DT)
      assert.ok(race.player.finish < last * 0.99, `${t.def.name} in ${bike.name}: ${race.player.finish} against ${last}`)
    }
  }
})
test('the same race runs the same way every time', () => {
  const run = () => { const race = new Race(tracks[1], { manners: 1, auto: true }); for (let i = 0; i < 4000; i++) race.step(DT); return race.racers.map(r => r.distance) }
  assert.deepEqual(run(), run())
})
test('a harder win counts for the easier stars', () => {
  assert.deepEqual(starsFor(1, 0), [true, false, false]); assert.deepEqual(starsFor(1, 2), [true, true, true]); assert.deepEqual(starsFor(2, 2), [false, false, false])
  assert.deepEqual([1, 2, 3, 4, 6].map(ordinal), ['1st', '2nd', '3rd', '4th', '6th'])
})
test('a podium opens the next track, bests are kept, and bad data starts fresh', () => {
  const ids = TRACKS.map(t => t.id), { saveRace, unlocked, loadBest } = Storage
  assert.ok(unlocked(ids, 0) && !unlocked(ids, 1))
  saveRace(ids[0], [false, false, false], 4, 90, 28); assert.ok(!unlocked(ids, 1))
  saveRace(ids[0], [true, false, false], 1, 80, 25); assert.ok(unlocked(ids, 1) && !unlocked(ids, 2))
  assert.ok(saveRace(ids[0], [false, false, false], 5, 99, 24).record)
  assert.deepEqual(loadBest(ids[0]), { stars: [true, false, false], place: 1, time: 80, lap: 24 })
  for (const bad of ['{', '{"stars":3}', '[]', '7']) { store.set('tt-lock:track:' + ids[0], bad); assert.equal(loadBest(ids[0]), null) }
})

// Lets the computer drive whole races and prints how it got on: node tests/play.mjs, or with a number for one track
import { modules } from './harness.mjs'
const { server, result: [{ TRACKS }, { Track }, { Race, MANNERS, ordinal }, { BIKES }] } = await modules(['game/Tracks', 'game/Track', 'game/Race', 'game/Bike'])
for (const def of process.argv[2] ? [TRACKS[process.argv[2] - 1]] : TRACKS) {
  const track = new Track(def)
  console.log(`\n${def.name}: ${track.length.toFixed(0)} m, ${track.bends.length} corners`)
  for (const bike of BIKES) { // an empty road: what the bike can do
    const race = new Race(track, { manners: 2, bike, auto: true }); race.racers.length = 1
    while (!race.player.finish) race.step(1 / 120)
    console.log(`  Alone   ${bike.name.padEnd(8)}      you ${race.player.finish.toFixed(1)}s, best lap ${race.bestLap.toFixed(2)}s`)
  }
  for (const [m, { name }] of MANNERS.entries()) for (const bike of m === 2 ? BIKES : [BIKES[0]]) {
    const race = new Race(track, { manners: m, bike, auto: true })
    let hits = 0, recovered = 0, top = 0, mud = 0
    const recover = race.recover.bind(race); race.recover = r => { recovered++; recover(r) }
    while (!race.racers.every(r => r.finish) && race.time < 400) {
      race.step(1 / 120)
      for (const { bike: c } of race.racers) { if (c.hit > 4) hits++; c.hit = 0 }
      top = Math.max(top, race.player.bike.v); mud = Math.max(mud, race.player.bike.mud)
    }
    const [first] = race.order
    console.log(`  ${name.padEnd(7)} ${bike.name.padEnd(8)} ${ordinal(race.place)}  you ${race.player.finish.toFixed(1)}s, best lap ${race.bestLap.toFixed(2)}s, top ${top.toFixed(0)} m/s, laps ${race.player.laps.map(l => l.toFixed(1)).join(' ')}, rough ${(race.dirt.rough * 100).toFixed(0)}%, wide ${race.racers.map(r => r.driver.wide).join(' ')}, dirty ${(mud * 100).toFixed(0)}% | rivals ${race.racers.slice(1).map(r => r.finish.toFixed(1)).join(' ')} | first ${first.name} | hard hits ${hits}, stuck ${recovered}`)
  }
}
await server.close()

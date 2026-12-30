![Tiny Tarmac: Full Lock. Six little speedway bikes sliding sideways round a floodlit dirt bend, with dirt flying off their back wheels.](public/assets/img/og-image.jpg)

# Tiny Tarmac: Full Lock

> **Turn right to go left.**

[![Play Tiny Tarmac: Full Lock](play-the-game.svg)](https://tiny-tarmac-full-lock.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/full-lock/)

Dirt oval racing: six bikes, no brakes, and nothing but left turns. Slide round floodlit ovals with the bars pointing the wrong way, on a track that gets rougher every lap.

One of the Tiny Tarmac **Two Wheels** games, set in the same small world as [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/), with no parcels.

## How to play

Finish in the top three to open the next track. **Steer left into a bend to swing the tail out, then steer right and hold it there.** The bike goes left anyway. Holding a slide on full lock fills the boost gauge, and holding Boost empties it.

**The track doesn't last.** Every wheel cuts it up, and sliding wheels cut deepest. Ruts are slow and slippery. What comes out of them lands further out as loose dirt, which grips better than anything until somebody uses that up as well. So the quick way round moves out a little each lap.

Choose a track and your rivals, then a bike. Each has its own colour and its own number, from 00 to 99. Drag the turntable to turn the bike round yourself.

| Track | | Laps |
| --- | --- | --- |
| 1. Cabbage Patch | A plain oval between the allotments, at sunset | 5 |
| 2. All the Fun | Wide at one end and tight at the other, round a fair at dusk | 5 |
| 3. Low Tide | Long, fast and soft, on the beach in the evening | 4 |
| 4. Wet Wednesday | Four corners behind the gasworks, in the rain | 5 |
| 5. Hard Frost | A bend where the back straight should be, in the snow | 5 |
| 6. The Big Bowl | The stadium, at night | 5 |

Each track has three stars, for winning against three kinds of rival. A harder win earns the easier stars as well.

| Rivals | |
| --- | --- |
| **Polite** | Slower, and they wait for you if you fall behind |
| **Pushy** | Quicker, and they'll use a gap |
| **Rude** | Nearly as quick as you, and they'll make a gap |

| Bike | |
| --- | --- |
| **Shovel** | A speedway bike, with the most grip in a slide |
| **Flo** | A flat tracker with the highest top speed, and the least grip |
| **Gaffer** | An old one that hardly notices the ruts |
| **Nonna** | A scooter that gets away quickest, but has the lowest top speed |

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Left thumb |
| Throttle | ↑ or W | Go |
| Boot down: slow, then reverse | ↓ or S | Boot |
| Boost | Space or B | Boost |
| Back to the middle of the track | R | ↻ |
| Pause / mute | P or Escape / M | Buttons |

It runs offline once it has loaded, and can be added to a phone's home screen.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the tracks, the riding, the dirt, the rivals, the rules, and the brand files
npm run build
npm run artwork      # icons, logo, artwork, social card and launch images: see docs/artwork.md
node tests/play.mjs  # the computer races every track at every difficulty, and prints the times
```

`?track=5` starts a race straight away, with `&manners=3` to choose the rivals, and `?unlock` opens every track.

`src/game/Tracks.ts` has the tracks: a list of corners, each with a radius, and what the dirt is like. `Track.ts` turns those into a loop. `Dirt.ts` is what the bikes have done to it so far, `Bike.ts` the riding, `Driver.ts` the rivals and `Race.ts` the rules, at a fixed 120 steps a second. None of those draw anything. `src/venue/Venue.ts` builds the place round whichever track it is given, a few milliseconds at a time so that the menus stay smooth, `Surface.ts` draws the dirt as it wears, and `scenery.ts` fills in the allotments, fair, beach, gasworks, snow or stadium. `src/bikes.ts` makes the bikes, their riders and the dirt on them, and `Showroom.ts` draws the garage. Three.js, TypeScript and Vite; every model and sound is made in code.

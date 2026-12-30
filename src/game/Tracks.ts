/** A track is a closed loop of corners: [x, z, radius of the middle of the road], in metres, east and south. They all turn left. */
export type Corner = [x: number, z: number, radius: number]
export type Light = 'sunset' | 'dusk' | 'evening' | 'rain' | 'frost' | 'night'
export type Place = 'allotment' | 'fair' | 'beach' | 'gasworks' | 'snow' | 'stadium'
export interface TrackDef {
  id: string; name: string
  place: Place
  light: Light
  laps: number
  /** From the middle of the track to its edge (m). */
  half: number
  /** Tyre grip, 1 = fresh shale. */
  grip: number
  /** How quickly it cuts up, 1 = as usual. */
  soft: number
  /** The start line, from the first corner along the first straight (m). */
  start: number
  corners: Corner[]
}

export const TRACKS: TrackDef[] = [
  { id: 'cabbage-patch', name: 'Cabbage Patch', place: 'allotment', light: 'sunset', laps: 5, half: 9, grip: 1, soft: 0.85, start: 72, // the plain one
    corners: [[-68, 33, 32.9], [68, 33, 32.9], [68, -33, 32.9], [-68, -33, 32.9]] },
  { id: 'all-the-fun', name: 'All the Fun', place: 'fair', light: 'dusk', laps: 5, half: 9, grip: 1, soft: 1, start: 78, // an egg: one wide end, and one tight
    corners: [[-78, 42, 37], [74, 28, 26], [74, -28, 26], [-78, -42, 37]] },
  { id: 'low-tide', name: 'Low Tide', place: 'beach', light: 'evening', laps: 4, half: 9.5, grip: 0.94, soft: 1.25, start: 100, // long and fast, on sand
    corners: [[-112, 34, 33.9], [112, 34, 33.9], [112, -34, 33.9], [-112, -34, 33.9]] },
  { id: 'wet-wednesday', name: 'Wet Wednesday', place: 'gasworks', light: 'rain', laps: 5, half: 9, grip: 0.88, soft: 1.2, start: 74, // four corners
    corners: [[-72, 48, 30], [72, 48, 30], [72, -48, 30], [-72, -48, 30]] },
  { id: 'hard-frost', name: 'Hard Frost', place: 'snow', light: 'frost', laps: 5, half: 9, grip: 0.86, soft: 0.95, start: 80, // a front straight with a bend in the middle of the back one
    corners: [[-84, 38, 31], [84, 38, 31], [70, -26, 28], [0, -52, 60], [-70, -26, 28]] },
  { id: 'big-bowl', name: 'The Big Bowl', place: 'stadium', light: 'night', laps: 5, half: 10, grip: 1, soft: 1.15, start: 88,
    corners: [[-90, 43, 42.9], [90, 43, 42.9], [90, -43, 42.9], [-90, -43, 42.9]] },
]

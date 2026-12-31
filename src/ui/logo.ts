const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** A waving chequered flag, 5 squares by 3: `at` is a point on the cloth, from 0 to 1 each way. */
const at = (u: number, v: number) => `${(-17 + 122 * u - 9 * v).toFixed(1)} ${(46 + 72 * v - 8 * Math.sin(2 * Math.PI * u)).toFixed(1)}`
const cloth = (u0: number, u1: number, v0: number, v1: number) => {
  const across = Array.from({ length: 9 }, (_, i) => u0 + (u1 - u0) * i / 8)
  return `M${[...across.map(u => at(u, v0)), ...across.reverse().map(u => at(u, v1))].join('L')}z`
}
const SQUARES = Array.from({ length: 15 }, (_, i) => [i % 5, Math.floor(i / 5)]).filter(([x, y]) => (x + y) % 2 === 0).map(([x, y]) => cloth(x / 5, (x + 1) / 5, y / 3, (y + 1) / 3)).join('')
const POLE = 'M-35 168L-16 42'
/** The chequered flag, the same on every racing game in the series. */
export const FLAG = `<path d="${POLE}" stroke="#1d1e23" stroke-width="18" stroke-linecap="round"/><path d="${POLE}" stroke="#7b8594" stroke-width="7" stroke-linecap="round"/>
    <path fill="#fff" d="${cloth(0, 1, 0, 1)}"/><path fill="#1d1e23" d="${SQUARES}"/><path fill="none" stroke="#1d1e23" stroke-width="7" stroke-linejoin="round" d="${cloth(0, 1, 0, 1)}"/>`
/** The app icon: a speedway bike with its front wheel just off the ground, its rider's boot out and dirt flying off the back, about 300 × 250 with its outline. */
const BODY = 'M4 92l62 12q18-24 58-26 28-2 44 10l-14 22-34 8-14 24-44-2-14-26q-24-4-44-22z', FRAME = 'M46 158L92 128L150 128L172 84', FORK = 'M172 82L214 146', BARS = 'M176 86L160 66L146 68'
const BACK = 'M76 78Q80 34 118 24', SLEEVE = 'M112 34L122 64L152 68', LEG = 'M82 88L142 112L164 176', SHOE = 'M156 184h30q12 2 12 12h-42z', HEAD = '<circle cx="142" cy="6" r="24"'
const DIRT = 'M-18 214q-12-22 10-28 12-16 36-10 20-10 40 0 24-8 44 4 26-8 46 2 24-8 44 2 24-8 36 6 18 6 12 24z', CLODS: [x: number, y: number, r: number][] = [[-14, 168, 11], [-26, 142, 8], [-4, 134, 7], [-32, 112, 6], [-14, 104, 5]]
const wheel = (x: number, y: number, r = 37) => `<circle cx="${x}" cy="${y}" r="${r}"`
/** A line with an ink edge. */
const limb = (d: string, colour: string, w: number) => `<path fill="none" stroke-linecap="round" stroke-width="${w + 14}" d="${d}"/><path fill="none" stroke="${colour}" stroke-linecap="round" stroke-width="${w}" d="${d}"/>`
/** The bike on its own, without the flag or the ground, and the white border that goes behind it: for the icon and the logo. */
const BIKE = `<g stroke="#1d1e23" stroke-width="8" stroke-linejoin="round">
    ${wheel(46, 158)} fill="#2f3138"/>${wheel(214, 146)} fill="#2f3138"/>${wheel(46, 158, 20)} fill="#f3ead6"/>${wheel(214, 146, 20)} fill="#f3ead6"/>${wheel(46, 158, 7)} fill="#2f3138"/>${wheel(214, 146, 7)} fill="#2f3138"/>
    ${limb(FRAME, '#7b8594', 7)}${limb(FORK, '#ffbe3d', 7)}${limb(BARS, '#7b8594', 5)}
    <path fill="#a5e08c" d="${BODY}"/><circle cx="106" cy="132" r="17" fill="#7b8594"/>
    ${limb(BACK, '#fff6e4', 28)}${limb(LEG, '#fff6e4', 18)}<path fill="#7b8594" d="${SHOE}"/>${limb(SLEEVE, '#fff6e4', 13)}
    ${HEAD} fill="#ffbe3d"/><path fill="#1d1e23" stroke="none" d="M144-4h21q5 9 0 18h-21z"/>
  </g>`
const clods = (extra: string) => CLODS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"${extra}/>`).join('')
const OUTLINE = `<g><path d="${BODY}"/>${wheel(46, 158)}/>${wheel(214, 146)}/><path stroke-linecap="round" stroke-width="66" fill="none" d="${BACK}"/><path stroke-linecap="round" stroke-width="54" fill="none" d="${LEG}"/><path d="${SHOE}M80 110h110v66H80z"/>${HEAD}/></g>`
export const ICON = `
  <g fill="#fff" stroke="#fff" stroke-width="26" stroke-linejoin="round"><path d="${DIRT}"/>${clods('')}${OUTLINE}<path transform="translate(150 -62) scale(1.02)" d="${cloth(0, 1, 0, 1)}"/></g>
  <g transform="translate(150 -62) scale(1.02)">${FLAG}</g>
  ${BIKE}
  <g fill="#a5502c" stroke="#1d1e23" stroke-width="8" stroke-linejoin="round"><path d="${DIRT}"/><g stroke-width="5">${clods('')}</g></g>`
/** Where they stand on the logo: the flag is in the same place on every racing game, and stays inside the end of the slab under it. */
const BIKE_AT = 'translate(566 22) scale(.94)', FLAG_AT = 'translate(860 34) scale(.95)'
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. The words are a little closer together than usual, or there would be more between them. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
/** The title lockup: Tiny Tarmac's road-sign slabs with the bike and the chequered flag, and a plate for the game's name. */
export const LOGO = `<svg class="logo-art" viewBox="0 -28 1000 628" role="img" aria-label="Tiny Tarmac: Full Lock">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="${FLAG_AT}"><path d="${cloth(0, 1, 0, 1)}"/><path d="${POLE}" stroke-width="50" stroke-linecap="round"/></g><g transform="${BIKE_AT}">${OUTLINE}</g><path d="M196 414h610l-14 102H182z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="${FLAG_AT}">${FLAG}</g>
    <g transform="${BIKE_AT}">${BIKE}</g>
    <path fill="#a5e08c" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M196 416h610l-14 100H182z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="90" fill="#26272d" textLength="430" lengthAdjust="spacingAndGlyphs">FULL LOCK</text>
    ${outlined(`<text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" word-spacing="-3" stroke-linejoin="round" paint-order="stroke">Turn right to go left.</text>`)}
  </g></svg>`

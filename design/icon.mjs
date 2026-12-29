/**
 * The app icon, defined once. Everything else (in-app logo, launcher icons,
 * splash, notification icon) is generated from these paths by render-icons.mjs.
 *
 * The glyph is a gift box that is also a ticket: the lid tears off along a
 * perforated line between two notches.
 */
export const SIZE = 1024;
export const BACKGROUND = { from: '#3D8BFF', to: '#0A4FE0' };
export const BRAND = '#0A66E8';

const L = 226, R = 798, T = 398, B = 822; // box
const SEAM = 530, NOTCH = 44, RADIUS = 72;
const CX = 512, RIBBON = 27; // half width of the ribbon gap

/** Half of the box; `s` is -1 for the left side and 1 for the right. */
function half(s) {
  const outer = s < 0 ? L : R;
  const inner = CX + s * RIBBON;
  const [cw, ccw] = s < 0 ? [0, 1] : [1, 0];
  return [
    `M${inner} ${T}`,
    `H${outer - s * RADIUS}`,
    `A${RADIUS} ${RADIUS} 0 0 ${cw} ${outer} ${T + RADIUS}`,
    `V${SEAM - NOTCH}`,
    `A${NOTCH} ${NOTCH} 0 0 ${ccw} ${outer} ${SEAM + NOTCH}`,
    `V${B - RADIUS}`,
    `A${RADIUS} ${RADIUS} 0 0 ${cw} ${outer - s * RADIUS} ${B}`,
    `H${inner}`,
    'Z'
  ].join('');
}

/** Perforation: rounded dashes cut out of the box. */
function dashes(s) {
  const width = 56, height = 22, r = height / 2;
  return [87, 177].map(offset => {
    const x = CX + s * offset - width / 2, y = SEAM - r;
    return `M${x + r} ${y}H${x + width - r}A${r} ${r} 0 0 1 ${x + width - r} ${y + height}H${x + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  }).join('');
}

/** One loop of the bow, with the hole cut out. */
function loop(s) {
  const x = value => CX + s * value;
  return `M${x(0)} 370C${x(-6)} 280 ${x(48)} 196 ${x(128)} 196C${x(182)} 196 ${x(214)} 236 ${x(214)} 280C${x(214)} 338 ${x(166)} 370 ${x(106)} 370Z`
    + `M${x(60)} 320H${x(108)}C${x(140)} 320 ${x(161)} 305 ${x(161)} 280C${x(161)} 260 ${x(148)} 248 ${x(128)} 248C${x(92)} 248 ${x(65)} 280 ${x(60)} 320Z`;
}

/** All white shapes, drawn with the even-odd rule. */
export const GLYPH = [half(-1) + dashes(-1), half(1) + dashes(1), loop(-1), loop(1)];

export function glyphSvg(fill = '#FFFFFF') {
  return GLYPH.map(d => `<path fill="${fill}" fill-rule="evenodd" d="${d}"/>`).join('');
}

export function backgroundSvg(id = 'g') {
  return {
    defs: `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${BACKGROUND.from}"/><stop offset="1" stop-color="${BACKGROUND.to}"/></linearGradient>`,
    fill: `url(#${id})`
  };
}

/** The complete icon on a continuous-corner tile. */
export function iconSvg({ radius = 230, id = 'g' } = {}) {
  const { defs, fill } = backgroundSvg(id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"><defs>${defs}</defs><rect width="${SIZE}" height="${SIZE}" rx="${radius}" fill="${fill}"/>${glyphSvg()}</svg>\n`;
}

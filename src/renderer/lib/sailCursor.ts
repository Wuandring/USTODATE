/**
 * Builds crisp pixel-art mouse cursors directly from the inner sail-atom emblem
 * of resources/logo.svg (excluding background badge, outer arch, arrow, and wordmark).
 * Reflected horizontally (x' = 40 - (x + w), y' = y - 11) so the sharp 1px sail peak
 * serves as the top-left pointer hotspot (6, 1) inside a 24x32 cursor canvas.
 */

type PxRect = readonly [x: number, y: number, w: number, h: number];

const UPPER_SAIL_RECTS: PxRect[] = [
  [33, 12, 1, 1],
  [32, 13, 2, 1],
  [30, 14, 4, 1],
  [29, 15, 5, 1],
  [28, 16, 6, 1],
  [26, 17, 7, 1],
  [25, 18, 8, 1],
  [23, 19, 10, 1],
  [22, 20, 11, 1],
  [21, 21, 12, 1],
  [20, 22, 12, 1],
  [19, 23, 13, 1],
  [18, 24, 14, 2],
  [19, 26, 13, 1],
  [20, 27, 12, 1],
  [22, 28, 9, 1],
  [25, 29, 6, 1],
  [28, 30, 3, 1],
];

const CHUNKY_ATOM_RECTS: PxRect[] = [
  [23, 21, 2, 2],
  [28, 21, 2, 2],
  [25, 23, 3, 3],
  [23, 26, 2, 2],
  [28, 26, 2, 2],
];

const MIDDLE_WAVE_RECTS: PxRect[] = [
  [18, 28, 1, 2],
  [19, 29, 1, 2],
  [20, 30, 2, 2],
  [22, 31, 3, 2],
  [25, 32, 3, 2],
  [28, 33, 3, 2],
  [31, 34, 2, 2],
  [33, 35, 2, 2],
  [35, 36, 1, 2],
  [36, 37, 1, 5],
  [37, 38, 1, 4],
];

const LOWER_SAIL_RECTS: PxRect[] = [
  [19, 33, 1, 4],
  [20, 34, 1, 6],
  [21, 34, 1, 8],
  [22, 35, 3, 7],
  [25, 36, 3, 6],
  [28, 37, 3, 5],
  [31, 38, 2, 4],
  [33, 39, 1, 3],
];

function mirrorRect([x, y, w, h]: PxRect, dx = 0, dy = 0): string {
  const mx = 40 - (x + w) + dx;
  const my = y - 11 + dy;
  return `<rect x="${mx}" y="${my}" width="${w}" height="${h}"/>`;
}

function buildSailCursorSvg(options: {
  sailFill: string;
  waveFill: string;
  atomFill: string;
  haloFill: string;
}): string {
  const silhouetteRects = [
    ...UPPER_SAIL_RECTS,
    ...MIDDLE_WAVE_RECTS,
    ...LOWER_SAIL_RECTS,
  ];
  const halo = [
    ...silhouetteRects.map((r) => mirrorRect(r, -1, 0)),
    ...silhouetteRects.map((r) => mirrorRect(r, 1, 0)),
    ...silhouetteRects.map((r) => mirrorRect(r, 0, -1)),
    ...silhouetteRects.map((r) => mirrorRect(r, 0, 1)),
  ].join('');

  const upper = UPPER_SAIL_RECTS.map((r) => mirrorRect(r)).join('');
  const lower = LOWER_SAIL_RECTS.map((r) => mirrorRect(r)).join('');
  const wave = MIDDLE_WAVE_RECTS.map((r) => mirrorRect(r)).join('');
  const atom = CHUNKY_ATOM_RECTS.map((r) => mirrorRect(r)).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="32" viewBox="0 0 24 32" shape-rendering="crispEdges"><g fill="${options.haloFill}">${halo}</g><g fill="${options.sailFill}">${upper}${lower}</g><g fill="${options.waveFill}">${wave}</g><g fill="${options.atomFill}">${atom}</g></svg>`;
}

function toEncodedCursorCss(svg: string, fallback: 'auto' | 'pointer'): string {
  const encoded = encodeURIComponent(svg)
    .replace(/%20/g, ' ')
    .replace(/%3D/g, '=')
    .replace(/%3A/g, ':')
    .replace(/%2F/g, '/')
    .replace(/%22/g, "'");
  return `url("data:image/svg+xml,${encoded}") 6 1, ${fallback}`;
}

export const SAIL_CURSOR_DEFAULT = toEncodedCursorCss(
  buildSailCursorSvg({
    haloFill: '#FFFFFF',
    sailFill: '#1D3668',
    waveFill: '#2563EB',
    atomFill: '#FFFFFF',
  }),
  'auto',
);

export const SAIL_CURSOR_POINTER = toEncodedCursorCss(
  buildSailCursorSvg({
    haloFill: '#FFFFFF',
    sailFill: '#1D3668',
    waveFill: '#E11D48',
    atomFill: '#FFFFFF',
  }),
  'pointer',
);

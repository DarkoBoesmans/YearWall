import type { SizeMm } from '../core/paper';

/** A box on the wall in cm: x from the wall's left edge, y up from the floor. */
export interface WallBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The room, drawn to scale (cm). The poster hangs centred over the sofa; the person stands beside it. */
export const WALL_CM = { width: 420, height: 270 } as const;
export const SOFA_CM = { width: 210, height: 85, seat: 45 } as const;
export const PERSON_CM = 175;
/** Gallery height: the poster's centre sits 150 cm above the floor. */
export const HANG_CENTRE_CM = 150;
/** The thin picture frame around the sheet (cm). */
export const FRAME_CM = 1.5;

const SOFA_X = 50;
const PERSON_GAP_CM = 45;
export const PERSON_WIDTH_CM = 48;

export interface WallScene {
  poster: WallBox;
  sofa: WallBox;
  person: WallBox;
}

/** Where everything sits for a sheet of this size (mm). */
export function wallScene(page: SizeMm): WallScene {
  const w = page.widthMm / 10;
  const h = page.heightMm / 10;
  const centreX = SOFA_X + SOFA_CM.width / 2;
  return {
    poster: { x: centreX - w / 2, y: HANG_CENTRE_CM - h / 2, w, h },
    sofa: { x: SOFA_X, y: 0, w: SOFA_CM.width, h: SOFA_CM.height },
    person: { x: SOFA_X + SOFA_CM.width + PERSON_GAP_CM, y: 0, w: PERSON_WIDTH_CM, h: PERSON_CM },
  };
}

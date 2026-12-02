// Midnight GP tuning: track geometry, car physics and scoring constants.

export const STEP = 1 / 60;
export const BEST_KEY = 'midnight-gp-best';

export const SEG_LEN = 200;
export const SEGMENTS = 240;
export const TRACK_LEN = SEG_LEN * SEGMENTS;
export const ROAD_HALF = 1; // player x is measured in road half-widths
export const DRAW_DIST = 92;
export const CAM_HEIGHT = 1150;
export const CAM_DEPTH = 0.84;
export const PLAYER_Z = CAM_HEIGHT * CAM_DEPTH;

export const MAX_SPEED = 12500; // world units per second at full throttle
export const ACCEL = 5200;
export const BRAKE = 9500;
export const DECEL = 1400;
export const OFFROAD_DRAG = 6200;
export const STEER_RATE = 3.4; // road half-widths per second at speed
export const CENTRIFUGAL = 0.31;

export const START_TIME = 48;
export const CHECKPOINT_BONUS = 8;
export const LAP_BONUS = 12;
export const START_LIVES = 3;
export const CHECKPOINTS = [60, 120, 180]; // segment indexes carrying a gantry

export const CAR_HALF = 0.26; // lateral half-width of a car, in road units (contact under 0.52)
export const NEAR_GAP = 0.88; // pass with a gap under this (but clear of contact) for a near-miss bonus
export const PASS_POINTS = 100;
export const NEAR_POINTS = 60;
export const COMBO_WINDOW = 6; // seconds before the combo chain lapses

export function speedKmh(speed) {
  return Math.round((speed / MAX_SPEED) * 318);
}

// House & Hammer — sheet geometry, teams and tuning for a top-down curling match.
// The sheet runs left to right: hack on the left, house on the right, so a full
// end (delivery, guards, house and scoreboard) reads in one desktop frame.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  left: 36,
  right: 1244,
  top: 118,
  bottom: 668,
  hackX: 150,
  hogX: 430,
  teeX: 1032,
  backX: 1196,
  centreY: 393,
  houseOuter: 152,
  houseMid: 102,
  houseInner: 52,
  button: 17,
  stoneR: 16,
};

export const TEAMS = [
  {
    id: 0,
    name: 'CRIMSON',
    short: 'CRI',
    colour: '#d7263d',
    dark: '#8f1428',
    light: '#ff7a8a',
    handle: '#e63950',
    jacket: '#b21e35',
  },
  {
    id: 1,
    name: 'GOLD',
    short: 'GLD',
    colour: '#f2b705',
    dark: '#9a7200',
    light: '#ffd94d',
    handle: '#f5c518',
    jacket: '#c99200',
  },
];

export const PHYSICS = {
  friction: 62, // px/s^2 of ice drag on a plain stone
  sweptFriction: 34, // drag while the sweepers are working hard
  curl: 11, // lateral px/s^2 at full turn as the stone slows
  restitution: 0.94, // stone-on-stone energy kept
  stopSpeed: 4,
  minPower: 170,
  maxPower: 585,
  drawSpeed: 326, // roughly hack-to-button weight on this sheet
};

export const DIFFICULTY = {
  club: { label: 'Club', aimError: 0.016, powerError: 16, sweepSkill: 0.45 },
  pro: { label: 'Pro', aimError: 0.008, powerError: 8, sweepSkill: 0.75 },
  skip: { label: 'World Skip', aimError: 0.0035, powerError: 4, sweepSkill: 0.95 },
};

export const SHOT_NAMES = [
  'Lead stone',
  'Second stone',
  'Third stone',
  'Fourth stone',
  'Fifth stone',
  'Sixth stone',
  'Seventh stone',
  'Skip stone',
];

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

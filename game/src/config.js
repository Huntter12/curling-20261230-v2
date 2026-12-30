// Golden Hour Granite — shared rink geometry, teams and tuning.
// The sheet runs left (hack) to right (house) so the whole end fits
// one 1280x720 frame with the scoreboard beside it.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const SHEET = {
  left: 56, right: 1006, top: 138, bottom: 652,
  centerY: 395,
  hackX: 148,
  hogX: 332,
  teeX: 838,
  backX: 992,
  houseR: 152,
};

export const STONE_R = 21;
export const STONES_PER_END = 8;
export const FREE_GUARD_STONES = 4;

export const TEAMS = {
  coral: {
    id: 'coral', name: 'CORAL', skip: 'You · Skip Wren',
    stone: '#e8483f', stoneDark: '#a8231c', handle: '#ffe9c9',
    ink: '#7c1d16', glow: '#ffb03a',
  },
  teal: {
    id: 'teal', name: 'TEAL', skip: 'Skip Marisol Vale',
    stone: '#0e7c86', stoneDark: '#084f57', handle: '#ffd94d',
    ink: '#063f45', glow: '#37d5c4',
  },
};

export const DIFFICULTIES = [
  { id: 'club', label: 'Club Night', aimError: 0.011, weightError: 13, sweepSkill: 0.35 },
  { id: 'league', label: 'League', aimError: 0.006, weightError: 8, sweepSkill: 0.65 },
  { id: 'champion', label: 'Champion', aimError: 0.0028, weightError: 4.5, sweepSkill: 0.92 },
];

// Weight is release speed in px/s. A draw to the button is about 285,
// a firm takeout about 430; the meter lets a player overthrow on purpose.
export const WEIGHT_MIN = 170;
export const WEIGHT_MAX = 485;
export const DRAW_WEIGHT = 288;
export const TAKEOUT_WEIGHT = 432;

export const SHOT_CALLS = [
  { id: 'draw', label: 'DRAW', key: '1', hint: 'to the button' },
  { id: 'guard', label: 'GUARD', key: '2', hint: 'front of house' },
  { id: 'freeze', label: 'FREEZE', key: '3', hint: 'touch theirs' },
  { id: 'takeout', label: 'TAKEOUT', key: '4', hint: 'remove theirs' },
  { id: 'double', label: 'DOUBLE', key: '5', hint: 'clear two' },
];

export function otherTeam(team) {
  return team === 'coral' ? 'teal' : 'coral';
}

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

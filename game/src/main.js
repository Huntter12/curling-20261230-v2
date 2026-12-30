// Golden Hour Granite — match flow and input. Eight stones a side, the
// hammer passing to whoever did not score, free guards protected early,
// and Marisol Vale calling her shots out loud before she throws them.

import {
  SHEET, TEAMS, DIFFICULTIES, SHOT_CALLS, STONES_PER_END, FREE_GUARD_STONES,
  WEIGHT_MIN, WEIGHT_MAX, DRAW_WEIGHT, otherTeam, clamp,
} from './config.js';
import {
  releaseStone, stepStone, collideStones, anyMoving, stoneSpeed,
  simulateShot, scoreEnd, inGuardZone, outOfPlay, makeStone,
} from './physics.js';
import { chooseAiShot, suggestPlayerCall } from './ai-skip.js';
import { drawScene, MENU_BUTTONS, DIFF_BUTTON, shotChipRect } from './render.js';
import { RinkAudio } from './audio.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const audio = new RinkAudio();
let nextStoneId = 1;

const state = {
  mode: 'match', phase: 'menu', stones: [], end: 1, endsTotal: 8,
  hammer: 'coral', turn: 'teal', score: { coral: 0, teal: 0 },
  history: [], thrown: { coral: 0, teal: 0 },
  aim: { angle: 0, weight: DRAW_WEIGHT, turn: 1, call: 'draw' },
  previewPath: null, trail: [], movingStone: null, sweepPower: 0,
  banner: null, callout: 'Pick a match and take the hammer.',
  difficultyIndex: 1, difficultyLabel: DIFFICULTIES[1].label,
  practice: { shot: 0, points: 0, best: 0 },
  mouse: { x: 640, y: 395 }, showHelp: false, paused: false,
  showcase: false, counting: [], aiTimer: 0, scoreTimer: 0,
  charging: false, chargeT: 0, chargeDir: 1, snapshot: null,
  deliveredId: null, aiCall: null, aimFromCall: false, callMouse: null,
  lastWiggleX: 640, spaceHeld: false,
};

function isHumanTurn() {
  return state.mode === 'practice' || state.mode === 'hotseat' || state.turn === 'coral';
}

function refreshPreview() {
  if (state.phase !== 'aim' || !isHumanTurn()) {
    state.previewPath = null;
    return;
  }
  const sim = simulateShot(state.stones, state.turn, state.aim.angle, state.aim.weight, state.aim.turn);
  state.previewPath = sim.path;
}

function startMatch(mode, endsTotal) {
  state.mode = mode;
  state.endsTotal = endsTotal;
  state.end = 1;
  state.score = { coral: 0, teal: 0 };
  state.history = [];
  state.hammer = 'coral';
  state.practice = { shot: 0, points: 0, best: state.practice.best };
  startEnd();
  state.banner = {
    text: mode === 'practice' ? 'DRAW PRACTICE' : 'END 1 — CORAL HOLDS THE HAMMER',
    sub: mode === 'practice' ? 'Ten draws. Rings pay 5 · 3 · 2 · 1' : 'Teal throws first',
    age: 0,
  };
}

function startEnd() {
  state.stones = [];
  state.thrown = { coral: 0, teal: 0 };
  state.trail = [];
  state.counting = [];
  state.turn = state.mode === 'practice' ? 'coral' : otherTeam(state.hammer);
  state.phase = 'aim';
  state.aim = { angle: 0, weight: DRAW_WEIGHT, turn: 1, call: 'draw' };
  state.callout = state.mode === 'practice'
    ? 'Draw to the gold button. Sweep it home.'
    : `${TEAMS[state.turn].skip} to open End ${state.end}.`;
  refreshPreview();
  maybeScheduleAi();
}

function maybeScheduleAi() {
  if (state.mode === 'match' && state.turn === 'teal' && state.phase === 'aim') {
    state.phase = 'ai';
    state.aiTimer = 1.05;
    state.previewPath = null;
    state.callout = 'Marisol studies the house…';
  }
}

function applyShotCall(callId) {
  if (state.phase !== 'aim' || !isHumanTurn()) return;
  const solved = suggestPlayerCall(state, callId);
  state.aim = { angle: solved.angle, weight: solved.weight, turn: solved.turn, call: callId };
  state.aimFromCall = true;
  state.callMouse = { ...state.mouse };
  const call = SHOT_CALLS.find((c) => c.id === callId);
  state.callout = `Shot call: ${call.label} — ${call.hint.toLowerCase()}. Hold to set weight, or press Enter to throw it as called.`;
  refreshPreview();
}

function deliver(angle, weight, turn, callType) {
  state.snapshot = state.stones.map((s) => ({ ...s }));
  const stone = releaseStone(state.turn, angle, weight, turn);
  stone.id = nextStoneId++;
  state.stones.push(stone);
  state.movingStone = stone;
  state.deliveredId = stone.id;
  state.phase = 'slide';
  state.trail = [];
  state.sweepPower = 0;
  state.previewPath = null;
  state.charging = false;
  state.callout = callType
    ? `${TEAMS[state.turn].name} throws the ${callType.toUpperCase()}…`
    : `${TEAMS[state.turn].name} stone away…`;
  audio.ensureStarted();
  audio.release();
}

function settleShot() {
  const delivered = state.stones.find((s) => s.id === state.deliveredId);
  const totalBefore = state.thrown.coral + state.thrown.teal;
  // Free-guard protection: an early guard knocked out of play restores
  // the house and the shot is replayed, as the rulebook demands.
  if (totalBefore < FREE_GUARD_STONES && state.snapshot) {
    const foe = otherTeam(state.turn);
    const protectedGuard = state.snapshot.find((s) => s.team === foe && inGuardZone(s));
    if (protectedGuard) {
      const now = state.stones.find((s) => s.id === protectedGuard.id);
      if (!now || outOfPlay(now)) {
        state.stones = state.snapshot;
        state.phase = 'aim';
        state.movingStone = null;
        state.banner = { text: 'FREE GUARD — STONES RESTORED', sub: 'That guard cannot be removed yet. Throw again.', age: 0 };
        state.callout = 'Free-guard rule: the guard is restored and the shot replays.';
        refreshPreview();
        maybeScheduleAi();
        return;
      }
    }
  }
  // Remove stones out of play; an untouched stone short of the hog line
  // never legally arrived.
  state.stones = state.stones.filter((s) => {
    if (outOfPlay(s)) return false;
    if (s.id === state.deliveredId && s.x < SHEET.hogX && !state.touchedStone) return false;
    return true;
  });
  state.movingStone = null;
  state.sweepPower = 0;
  audio.setRumble(0);
  audio.setSweep(0);

  if (state.mode === 'practice') {
    settlePractice(delivered);
    return;
  }
  state.thrown[state.turn]++;
  state.trail = [];
  if (state.thrown.coral >= STONES_PER_END && state.thrown.teal >= STONES_PER_END) {
    finishEnd();
    return;
  }
  state.turn = otherTeam(state.turn);
  state.phase = 'aim';
  state.aim = { angle: 0, weight: DRAW_WEIGHT, turn: 1, call: 'draw' };
  const live = scoreEnd(state.stones);
  state.callout = live.team
    ? `${TEAMS[live.team].name} sits ${live.points}. ${TEAMS[state.turn].skip} to answer.`
    : `House is open. ${TEAMS[state.turn].skip} to throw.`;
  refreshPreview();
  maybeScheduleAi();
}

function settlePractice(delivered) {
  let points = 0;
  if (delivered && state.stones.includes(delivered)) {
    const d = Math.hypot(delivered.x - SHEET.teeX, delivered.y - SHEET.centerY);
    points = d <= 38 ? 5 : d <= 74 ? 3 : d <= 112 ? 2 : d <= 152 ? 1 : 0;
  }
  state.practice.points += points;
  state.practice.shot++;
  state.banner = {
    text: points > 0 ? `+${points} — ${points === 5 ? 'ON THE BUTTON!' : 'IN THE RINGS'}` : 'NO SCORE — SWEEP IT HOME',
    sub: `Draw ${state.practice.shot} of 10 · ${state.practice.points} points`,
    age: 0,
  };
  if (points > 0) audio.score(points);
  if (state.practice.shot >= 10) {
    state.practice.best = Math.max(state.practice.best, state.practice.points);
    state.phase = 'over';
    state.callout = `Practice complete: ${state.practice.points} of 50. Click for the menu.`;
    return;
  }
  state.phase = 'aim';
  state.turn = 'coral';
  state.aim = { angle: 0, weight: DRAW_WEIGHT, turn: 1, call: 'draw' };
  refreshPreview();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.counting = result.counting;
  state.history.push({
    coral: result.team === 'coral' ? result.points : 0,
    teal: result.team === 'teal' ? result.points : 0,
  });
  if (result.team) state.score[result.team] += result.points;
  const nextHammer = result.team ? otherTeam(result.team) : state.hammer;
  state.banner = result.team
    ? {
      text: `${TEAMS[result.team].name} SCORES ${result.points}`,
      sub: `Hammer passes to ${TEAMS[nextHammer].name} · Coral ${state.score.coral} — ${state.score.teal} Teal`,
      age: 0,
    }
    : { text: 'BLANK END', sub: `${TEAMS[state.hammer].name} keeps the hammer`, age: 0 };
  state.callout = result.team
    ? `${TEAMS[result.team].skip} takes ${result.points}.`
    : 'Nobody scores. The hammer stays put.';
  if (result.points > 0) audio.score(result.points);
  state.phase = 'score';
  state.scoreTimer = 3.4;
  state.nextHammer = nextHammer;
}

function advanceAfterScore() {
  if (state.end >= state.endsTotal) {
    if (state.score.coral === state.score.teal) {
      state.endsTotal++;
      state.end++;
      state.hammer = state.nextHammer;
      state.banner = { text: 'TIED — EXTRA END', sub: 'One more end decides the championship', age: 0 };
      startEnd();
      return;
    }
    state.phase = 'over';
    const winner = state.score.coral > state.score.teal ? 'coral' : 'teal';
    state.banner = {
      text: `${TEAMS[winner].name} WINS ${Math.max(state.score.coral, state.score.teal)}—${Math.min(state.score.coral, state.score.teal)}`,
      sub: winner === 'coral' ? 'Golden hour belongs to you, skip.' : 'Marisol takes the night. Rematch?',
      age: 0,
    };
    state.callout = 'Match complete. Click anywhere for the menu.';
    audio.score(4);
    return;
  }
  state.end++;
  state.hammer = state.nextHammer;
  startEnd();
}

function updateSlide(dt) {
  const stone = state.movingStone;
  if (!stone) return;
  // Sweeping: the player's wiggle + held space, or Marisol's judgement.
  if (isHumanTurn() || state.mode === 'hotseat') {
    if (state.spaceHeld) state.sweepPower = clamp(state.sweepPower + dt * 1.5, 0, 1);
    else state.sweepPower = clamp(state.sweepPower - dt * 1.1, 0, 1);
  } else if (state.aiCall) {
    const wantsSweep = ['draw', 'guard', 'freeze'].includes(state.aiCall.type)
      && stone.x > 460 && stoneSpeed(stone) < 225;
    const target = wantsSweep ? state.aiCall.sweepSkill : 0;
    state.sweepPower += clamp(target - state.sweepPower, -dt * 2, dt * 2);
  }
  const steps = Math.max(1, Math.round(dt / (1 / 240)));
  const sub = dt / steps;
  for (let i = 0; i < steps; i++) {
    for (const s of state.stones) {
      if (s.moving) stepStone(s, sub, s.id === state.deliveredId ? state.sweepPower : 0);
    }
    collideStones(state.stones, (strength) => {
      state.touchedStone = true;
      audio.clack(0.25 + strength * 0.75);
    });
  }
  if (state.sweepPower > 0.14 && stoneSpeed(stone) > 30) {
    state.trail.push({ x: stone.x, y: stone.y });
    if (state.trail.length > 220) state.trail.shift();
  }
  audio.setRumble(stoneSpeed(stone) / 620);
  audio.setSweep(state.sweepPower * 0.3);
  if (!anyMoving(state.stones)) settleShot();
}

function update(dt) {
  if (state.banner) {
    state.banner.age += dt;
    if (state.banner.age > 3.6 && state.phase !== 'over') state.banner = null;
  }
  if (state.paused || state.showHelp || state.showcase) return;
  if (state.phase === 'ai') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) {
      const difficulty = DIFFICULTIES[state.difficultyIndex];
      state.aiCall = chooseAiShot(state, difficulty, Math.random);
      state.callout = `Marisol: “${state.aiCall.reason}”`;
      state.touchedStone = false;
      deliver(state.aiCall.angle, state.aiCall.weight, state.aiCall.turn, state.aiCall.type);
    }
  } else if (state.phase === 'slide') {
    updateSlide(dt);
  } else if (state.phase === 'score') {
    state.scoreTimer -= dt;
    if (state.scoreTimer <= 0) advanceAfterScore();
  } else if (state.phase === 'aim' && state.charging) {
    state.chargeT += dt * state.chargeDir * 0.72;
    if (state.chargeT >= 1) { state.chargeT = 1; state.chargeDir = -1; }
    if (state.chargeT <= 0) { state.chargeT = 0; state.chargeDir = 1; }
    state.aim.weight = WEIGHT_MIN + state.chargeT * (WEIGHT_MAX - WEIGHT_MIN);
    refreshPreview();
  }
}

function beginCharge() {
  if (state.phase !== 'aim' || !isHumanTurn() || state.charging) return;
  audio.ensureStarted();
  state.charging = true;
  state.chargeT = 0;
  state.chargeDir = 1;
  state.aim.weight = WEIGHT_MIN;
  refreshPreview();
}

function releaseCharge() {
  if (!state.charging) return;
  state.touchedStone = false;
  deliver(state.aim.angle, state.aim.weight, state.aim.turn, state.aim.call);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * 1280,
    y: (event.clientY - rect.top) / rect.height * 720,
  };
}

canvas.addEventListener('mousemove', (event) => {
  const p = canvasPoint(event);
  const wiggle = Math.abs(p.x - state.lastWiggleX);
  state.lastWiggleX = p.x;
  state.mouse = p;
  if (state.phase === 'slide' && wiggle > 3) {
    state.sweepPower = clamp(state.sweepPower + wiggle / 260, 0, 1);
  }
  if (state.phase === 'aim' && isHumanTurn() && !state.charging) {
    if (state.aimFromCall && state.callMouse
      && Math.hypot(p.x - state.callMouse.x, p.y - state.callMouse.y) < 7) return;
    state.aimFromCall = false;
    const dx = Math.max(140, p.x - SHEET.hackX);
    state.aim.angle = clamp(Math.atan2(p.y - SHEET.centerY, dx), -0.24, 0.24);
    state.aim.call = 'draw';
    refreshPreview();
  }
});

canvas.addEventListener('mousedown', (event) => {
  const p = canvasPoint(event);
  state.mouse = p;
  audio.ensureStarted();
  if (state.phase === 'menu') {
    const btn = MENU_BUTTONS.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (btn) {
      if (btn.id === 'match8') startMatch('match', 8);
      else if (btn.id === 'match4') startMatch('match', 4);
      else if (btn.id === 'hotseat') startMatch('hotseat', 8);
      else startMatch('practice', 8);
      return;
    }
    if (p.x >= DIFF_BUTTON.x && p.x <= DIFF_BUTTON.x + DIFF_BUTTON.w
      && p.y >= DIFF_BUTTON.y && p.y <= DIFF_BUTTON.y + DIFF_BUTTON.h) {
      state.difficultyIndex = (state.difficultyIndex + 1) % DIFFICULTIES.length;
      state.difficultyLabel = DIFFICULTIES[state.difficultyIndex].label;
    }
    return;
  }
  if (state.phase === 'over') {
    state.phase = 'menu';
    state.banner = null;
    state.callout = 'Pick a match and take the hammer.';
    return;
  }
  if (state.phase === 'score') {
    advanceAfterScore();
    return;
  }
  if (state.phase === 'aim' && isHumanTurn()) {
    for (let i = 0; i < SHOT_CALLS.length; i++) {
      const r = shotChipRect(i);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
        applyShotCall(SHOT_CALLS[i].id);
        return;
      }
    }
    beginCharge();
  }
});

window.addEventListener('mouseup', () => releaseCharge());

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'h') { state.showHelp = !state.showHelp; return; }
  if (key === 'p' || key === 'escape') { state.paused = !state.paused; return; }
  if (key === 'm') { audio.ensureStarted(); audio.toggleMute(); return; }
  if (key === 'r' && state.phase !== 'menu') { startMatch(state.mode, state.mode === 'practice' ? 8 : state.endsTotal); return; }
  if (state.phase !== 'aim' || !isHumanTurn()) {
    if (key === ' ' && state.phase === 'slide') {
      state.spaceHeld = true;
      event.preventDefault();
    }
    return;
  }
  const call = SHOT_CALLS.find((c) => c.key === key);
  if (call) applyShotCall(call.id);
  else if (key === 'q') { state.aim.turn = 1; refreshPreview(); }
  else if (key === 'e') { state.aim.turn = -1; refreshPreview(); }
  else if (key === 'arrowleft') { state.aim.angle -= 0.004; refreshPreview(); }
  else if (key === 'arrowright') { state.aim.angle += 0.004; refreshPreview(); }
  else if (key === 'arrowup') { state.aim.angle -= 0.004; refreshPreview(); }
  else if (key === 'arrowdown') { state.aim.angle += 0.004; refreshPreview(); }
  else if (key === 'enter') {
    state.touchedStone = false;
    deliver(state.aim.angle, state.aim.weight, state.aim.turn, state.aim.call);
  } else if (key === ' ') {
    state.spaceHeld = true;
    beginCharge();
    event.preventDefault();
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') {
    state.spaceHeld = false;
    releaseCharge();
  }
});

// Staged showcase scenes for screenshots: real game states, frozen at the
// dramatic instant, reached via #cover / #aim / #sweep / #score.
function showcaseStone(team, x, y, spin = 0.6) {
  const s = makeStone(team, x, y);
  s.id = nextStoneId++;
  s.spin = spin;
  return s;
}

function loadShowcase(name) {
  state.showcase = true;
  state.mode = 'match';
  state.endsTotal = 8;
  state.end = 7;
  state.hammer = 'coral';
  state.score = { coral: 6, teal: 4 };
  state.history = [
    { coral: 2, teal: 0 }, { coral: 0, teal: 1 }, { coral: 1, teal: 0 },
    { coral: 0, teal: 2 }, { coral: 2, teal: 0 }, { coral: 1, teal: 1 },
  ];
  state.thrown = { coral: 6, teal: 7 };
  state.turn = 'coral';
  const house = [
    showcaseStone('teal', 838, 382, 0.4),
    showcaseStone('coral', 792, 438, 1.2),
    showcaseStone('teal', 884, 448, 2.1),
    showcaseStone('coral', 906, 352, 0.9),
    showcaseStone('teal', 748, 330, 1.7),
    showcaseStone('coral', 700, 470, 2.6),
    showcaseStone('teal', 648, 392, 0.2),
  ];
  if (name === 'cover' || name === 'sweep') {
    state.phase = 'slide';
    state.stones = house;
    const moving = showcaseStone('coral', name === 'cover' ? 612 : 498, name === 'cover' ? 322 : 458, 1.1);
    moving.vx = 210; moving.vy = name === 'cover' ? 26 : -18; moving.moving = true;
    state.stones.push(moving);
    state.movingStone = moving;
    state.sweepPower = 0.95;
    state.trail = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      state.trail.push({
        x: moving.x - 330 * (1 - t),
        y: moving.y + Math.sin(t * 2.6) * 26 * (1 - t) + (name === 'cover' ? 34 : -30) * (1 - t),
      });
    }
    state.banner = name === 'cover'
      ? { text: 'SWEEP! SWEEP!', sub: 'Coral draws for two — hammer in hand, End 7', age: 1 }
      : { text: 'HARD SWEEPING', sub: 'Brush trail bends the curl · carry +38%', age: 1 };
    state.callout = 'Sweepers on it — the line is bending toward the button.';
    state.aim.weight = 292;
  } else if (name === 'aim') {
    state.phase = 'aim';
    state.stones = [
      showcaseStone('teal', 648, 392, 0.2),
      showcaseStone('teal', 884, 448, 2.1),
      showcaseStone('coral', 792, 438, 1.2),
      showcaseStone('coral', 906, 352, 0.9),
      showcaseStone('teal', 512, 492, 0.7),
      showcaseStone('coral', 470, 268, 2.4),
    ];
    state.callout = 'Shot call: DRAW — curl around the centre guard to the button.';
    const solved = suggestPlayerCall(state, 'draw');
    state.aim = { angle: solved.angle, weight: solved.weight, turn: solved.turn, call: 'draw' };
    refreshPreview();
  } else if (name === 'score') {
    state.phase = 'score';
    state.stones = [
      showcaseStone('coral', 842, 390, 0.5),
      showcaseStone('coral', 798, 430, 1.4),
      showcaseStone('teal', 884, 452, 2.2),
      showcaseStone('teal', 906, 348, 0.8),
      showcaseStone('coral', 736, 330, 1.9),
      showcaseStone('teal', 648, 392, 0.3),
    ];
    const result = scoreEnd(state.stones);
    state.counting = result.counting;
    state.score = { coral: 8, teal: 4 };
    state.history.push({ coral: 2, teal: 0 });
    state.thrown = { coral: 8, teal: 8 };
    state.banner = { text: 'CORAL SCORES 2', sub: 'Hammer passes to Teal for End 8', age: 1 };
    state.callout = 'Two counting stones, gold-ringed. One end to play.';
  }
}

const hash = window.location.hash.replace('#', '');
if (['cover', 'aim', 'sweep', 'score'].includes(hash)) loadShowcase(hash);
else {
  // Menu backdrop: a dressed house so the club feels alive behind the buttons.
  state.stones = [
    showcaseStone('teal', 838, 382, 0.4), showcaseStone('coral', 792, 438, 1.2),
    showcaseStone('teal', 884, 448, 2.1), showcaseStone('coral', 906, 352, 0.9),
    showcaseStone('teal', 648, 392, 0.2),
  ];
  state.trail = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    state.trail.push({ x: 300 + t * 330, y: 470 - t * 60 + Math.sin(t * 3) * 14 });
  }
}

window.__granite = state;

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  drawScene(ctx, state, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Stone physics: pebbled-ice friction, late-growing curl from the turn,
// equal-mass collisions, and the same simulator behind the aim preview,
// the shot-call solver and the AI skip — what you preview is what slides.

import { SHEET, STONE_R, clamp, dist } from './config.js';

const FRICTION = 57;          // px/s^2 on fresh pebble
const CURL_ACCEL = 13.5;      // lateral px/s^2 at full turn, slow stone
const RESTITUTION = 0.93;
const STOP_SPEED = 4.5;

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, turn: 1, spin: 0, moving: false, counted: false };
}

export function releaseStone(team, angle, weight, turn) {
  const stone = makeStone(team, SHEET.hackX, SHEET.centerY);
  stone.vx = Math.cos(angle) * weight;
  stone.vy = Math.sin(angle) * weight;
  stone.turn = turn;
  stone.moving = true;
  return stone;
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One physics step. sweepPower 0..1: sweeping melts the pebble ahead of
// the stone, cutting friction by up to 40% and letting the curl bite
// harder, so a swept stone both carries farther and bends more.
export function stepStone(stone, dt, sweepPower) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  // Curl grows as the stone slows: a fast takeout barely bends, a draw
  // hooks late, exactly when the house is watching.
  const slowFactor = clamp(1.25 - speed / 330, 0.08, 1.15);
  const curl = stone.turn * CURL_ACCEL * slowFactor * (1 + 0.3 * sweepPower);
  stone.vx += -uy * curl * dt;
  stone.vy += ux * curl * dt;
  const friction = FRICTION * (1 - 0.22 * sweepPower);
  const next = Math.max(0, stoneSpeed(stone) - friction * dt);
  const scale = next / Math.max(0.001, stoneSpeed(stone));
  stone.vx *= scale;
  stone.vy *= scale;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.spin += stone.turn * dt * (2.2 - speed / 260);
  if (next < STOP_SPEED) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
  }
}

// Elastic collisions between equal granite: momentum swaps along the
// line of centres, a little energy dies in the clack.
export function collideStones(stones, onClack) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d >= STONE_R * 2) continue;
      const nx = dx / d;
      const ny = dy / d;
      const overlap = (STONE_R * 2 - d) / 2 + 0.1;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = rel * RESTITUTION;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = stoneSpeed(a) > STOP_SPEED;
      b.moving = stoneSpeed(b) > STOP_SPEED;
      if (onClack) onClack(Math.min(1, rel / 260), (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving || stoneSpeed(s) > STOP_SPEED);
}

// Run a whole delivery without touching the live stones. Returns the
// resting stones, the delivered stone's path (for the dotted preview)
// and whether anything was touched.
export function simulateShot(stones, team, angle, weight, turn, sweepPower = 0, fast = false) {
  const sim = stones.map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));
  const delivered = releaseStone(team, angle, weight, turn);
  sim.push(delivered);
  const path = [{ x: delivered.x, y: delivered.y }];
  let touched = false;
  const dt = fast ? 1 / 120 : 1 / 240;
  const maxSteps = Math.round(14 / dt);
  for (let step = 0; step < maxSteps; step++) {
    for (const s of sim) if (s.moving) stepStone(s, dt, s === delivered ? sweepPower : 0);
    collideStones(sim, () => { touched = true; });
    if (!fast && step % 14 === 0) path.push({ x: delivered.x, y: delivered.y });
    if (!anyMoving(sim)) break;
    // Stones already beyond the back line or the side boards are gone;
    // no need to watch them slide into the lake.
    if (step % 90 === 89 && sim.every((s) => !s.moving || s.x > 1180 || s.y < 60 || s.y > 730)) break;
  }
  path.push({ x: delivered.x, y: delivered.y });
  return { stones: sim, delivered, path, touched };
}

// Search angle/weight/turn for a shot that rests nearest a target point.
// Used by the player's shot calls and by the AI's draw/guard/freeze.
export function solveDrawTo(stones, team, targetX, targetY, preferredTurn, polish = false) {
  let best = null;
  for (const turn of [preferredTurn, -preferredTurn]) {
    for (let weight = 218; weight <= 400; weight += 13) {
      for (let aim = -0.15; aim <= 0.15; aim += 0.025) {
        const base = Math.atan2(targetY - SHEET.centerY, targetX - SHEET.hackX);
        const result = simulateShot(stones, team, base + aim, weight, turn, 0, true);
        const err = dist(result.delivered.x, result.delivered.y, targetX, targetY)
          + (result.touched ? 26 : 0);
        if (!best || err < best.err) {
          best = { angle: base + aim, weight, turn, err, rest: result.delivered };
        }
      }
    }
  }
  // Refine around the winner so the called shot truly lands on the spot.
  for (let weight = best.weight - 9; weight <= best.weight + 9; weight += 3) {
    for (let aim = -0.018; aim <= 0.018; aim += 0.006) {
      const result = simulateShot(stones, team, best.angle + aim, weight, best.turn, 0, true);
      const err = dist(result.delivered.x, result.delivered.y, targetX, targetY)
        + (result.touched ? 26 : 0);
      if (err < best.err) best = { angle: best.angle + aim, weight, turn: best.turn, err, rest: result.delivered };
    }
  }
  if (polish) {
    // Final pass at full physics rate so a called shot rests where the
    // dotted preview says it will, collisions included.
    let polished = null;
    for (let weight = best.weight - 6; weight <= best.weight + 6; weight += 2) {
      for (let aim = -0.012; aim <= 0.012; aim += 0.004) {
        const result = simulateShot(stones, team, best.angle + aim, weight, best.turn);
        const err = dist(result.delivered.x, result.delivered.y, targetX, targetY)
          + (result.touched ? 26 : 0);
        if (!polished || err < polished.err) {
          polished = { angle: best.angle + aim, weight, turn: best.turn, err, rest: result.delivered };
        }
      }
    }
    return polished;
  }
  return best;
}

// Aim a takeout at a stone: line through its centre, firm weight, the
// turn that curls into the hit rather than away from it.
export function solveTakeout(stones, team, target, weight = 432) {
  let best = null;
  for (const turn of [1, -1]) {
    for (let aim = -0.05; aim <= 0.05; aim += 0.008) {
      const base = Math.atan2(target.y - SHEET.centerY, target.x - SHEET.hackX);
      const result = simulateShot(stones, team, base + aim, weight, turn, 0, true);
      const moved = result.stones
        .filter((s) => s.team === target.team)
        .reduce((sum, s) => sum + Math.max(0, dist(s.x, s.y, target.x, target.y) - 4), 0);
      const score = moved - (result.delivered.x > SHEET.backX ? 30 : 0);
      if (!best || score > best.score) best = { angle: base + aim, weight, turn, score };
    }
  }
  return best;
}

export function inHouse(stone) {
  return dist(stone.x, stone.y, SHEET.teeX, SHEET.centerY) - STONE_R <= SHEET.houseR;
}

export function inGuardZone(stone) {
  return stone.x > SHEET.hogX && stone.x < SHEET.teeX - SHEET.houseR && !inHouse(stone)
    && stone.y > SHEET.top && stone.y < SHEET.bottom;
}

export function outOfPlay(stone) {
  return stone.x - STONE_R > SHEET.backX
    || stone.y < SHEET.top + 14 || stone.y > SHEET.bottom - 14
    || stone.x < SHEET.left;
}

// Closest-stone scoring: only the team owning the shot stone scores,
// one point per stone nearer than the opponent's best.
export function scoreEnd(stones) {
  const inPlay = stones.filter(inHouse)
    .map((s) => ({ stone: s, d: dist(s.x, s.y, SHEET.teeX, SHEET.centerY) }))
    .sort((a, b) => a.d - b.d);
  for (const s of stones) s.counted = false;
  if (inPlay.length === 0) return { team: null, points: 0, counting: [] };
  const winner = inPlay[0].stone.team;
  const oppBest = inPlay.find((e) => e.stone.team !== winner);
  const counting = inPlay.filter(
    (e) => e.stone.team === winner && (!oppBest || e.d < oppBest.d),
  );
  for (const e of counting) e.stone.counted = true;
  return { team: winner, points: counting.length, counting: counting.map((e) => e.stone) };
}

// A position heuristic the AI skip maximises: live counting stones are
// gold, guards in front of your stones are silver, buried shot stone
// behind a guard is the whole plan of an end.
export function positionValue(stones, team) {
  const mine = scoreEnd(stones.map((s) => ({ ...s })));
  let value = 0;
  if (mine.team === team) value += mine.points * 46;
  if (mine.team && mine.team !== team) value -= mine.points * 46;
  for (const s of stones) {
    const d = dist(s.x, s.y, SHEET.teeX, SHEET.centerY);
    const sign = s.team === team ? 1 : -1;
    if (inHouse(s)) value += sign * Math.max(0, 30 - d / 6);
    if (inGuardZone(s)) {
      const protects = stones.some((o) => o.team === s.team && inHouse(o)
        && Math.abs(o.y - s.y) < 58 && o.x > s.x);
      value += sign * (protects ? 17 : 7);
    }
  }
  return value;
}

// Marisol Vale, the Teal skip. She reads the house the way a real skip
// does — shot stone, guards, hammer, stones left — then simulates every
// candidate call (draw, guard, freeze, takeout, double) through the same
// physics the player previews, and plays the line that leaves Teal best.

import { SHEET, otherTeam } from './config.js';
import {
  simulateShot, solveDrawTo, solveTakeout, scoreEnd, positionValue, inHouse, inGuardZone,
} from './physics.js';

const CALL_WORDS = {
  draw: ['Draw to the button — weight is everything.', 'Soft hands. Sit it on the pin.'],
  guard: ['Guard the shot stone. Make them come to us.', 'Centre guard. Nothing gets in free.'],
  freeze: ['Freeze onto theirs — steal the shot.', 'Touch it and stay. Frozen.'],
  takeout: ['Hit and roll. Clear the house.', 'Take it out, keep ours alive.'],
  double: ['Double is on — two birds, one granite.', 'Peel both. Watch the angle.'],
  raise: ['Raise our guard into the rings.', 'Tap it in. Promote the guard.'],
};

function candidateShots(stones, team, stonesLeft, hasHammer) {
  const foe = otherTeam(team);
  const calls = [];
  const house = stones.filter(inHouse)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y - SHEET.centerY)
      - Math.hypot(b.x - SHEET.teeX, b.y - SHEET.centerY));
  const foeBest = house.find((s) => s.team === foe);
  const myBest = house.find((s) => s.team === team);
  const late = stonesLeft <= 2;

  // Draws: button, and either side of it when the pin is occupied.
  for (const [tx, ty] of [[SHEET.teeX, SHEET.centerY], [SHEET.teeX - 34, SHEET.centerY - 52],
    [SHEET.teeX - 34, SHEET.centerY + 52], [SHEET.teeX + 44, SHEET.centerY]]) {
    const solved = solveDrawTo(stones, team, tx, ty, ty <= SHEET.centerY ? 1 : -1);
    calls.push({ type: 'draw', ...solved });
  }
  // Guard: in front of my best stone, or centre when I hold the shot.
  const guardY = myBest ? myBest.y : SHEET.centerY;
  calls.push({ type: 'guard', ...solveDrawTo(stones, team, SHEET.teeX - 238, guardY, 1) });
  calls.push({ type: 'guard', ...solveDrawTo(stones, team, SHEET.teeX - 196, guardY, -1) });
  // Freeze onto their shot stone.
  if (foeBest) {
    calls.push({
      type: 'freeze',
      ...solveDrawTo(stones, team, foeBest.x - 40, foeBest.y, foeBest.y <= SHEET.centerY ? 1 : -1),
    });
  }
  // Takeouts on every opposing stone in the house; doubles when two sit
  // close enough that one hit can clear both.
  for (const target of house.filter((s) => s.team === foe).slice(0, 3)) {
    calls.push({ type: 'takeout', ...solveTakeout(stones, team, target, late ? 452 : 432) });
    calls.push({ type: 'takeout', ...solveTakeout(stones, team, target, 392) });
  }
  const foeHouse = house.filter((s) => s.team === foe);
  if (foeHouse.length >= 2) {
    calls.push({ type: 'double', ...solveTakeout(stones, team, foeHouse[0], 468) });
  }
  // Raise my own guard into the house when it lines up.
  const myGuard = stones.find((s) => s.team === team && inGuardZone(s)
    && Math.abs(s.y - SHEET.centerY) < 70);
  if (myGuard && foeBest) {
    calls.push({ type: 'raise', ...solveTakeout(stones, team, myGuard, 372) });
  }
  // With hammer and the last stone, a blank can be worth more than one:
  // the skip still draws, but the value function knows the stakes.
  if (hasHammer && stonesLeft === 1 && !foeBest) {
    calls.push({ type: 'draw', ...solveDrawTo(stones, team, SHEET.teeX, SHEET.centerY, 1) });
  }
  return calls;
}

// Choose the call whose simulated rest position maximises Teal's value,
// with a small bonus for keeping the delivered stone in play.
export function chooseAiShot(state, difficulty, rng) {
  const team = 'teal';
  const stonesLeft = 8 - state.thrown.teal;
  const calls = candidateShots(state.stones, team, stonesLeft, state.hammer === team);
  let best = null;
  for (const call of calls) {
    const result = simulateShot(state.stones, team, call.angle, call.weight, call.turn);
    let value = positionValue(result.stones, team);
    if (result.delivered.x > SHEET.backX) value -= 14;
    if (call.type === 'guard' && scoreEnd(state.stones).team === team) value += 9;
    if (!best || value > best.value) best = { ...call, value };
  }
  // Execution error by difficulty — Champion Marisol rarely misses.
  const angle = best.angle + (rng() * 2 - 1) * difficulty.aimError;
  const weight = best.weight + (rng() * 2 - 1) * difficulty.weightError;
  const words = CALL_WORDS[best.type] || CALL_WORDS.draw;
  return {
    type: best.type,
    angle,
    weight,
    turn: best.turn,
    reason: words[Math.floor(rng() * words.length)],
    sweepSkill: difficulty.sweepSkill,
  };
}

// The player's shot-call buttons use the same reading of the house.
export function suggestPlayerCall(state, callId) {
  const team = state.turn;
  const foe = otherTeam(team);
  const house = state.stones.filter(inHouse)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y - SHEET.centerY)
      - Math.hypot(b.x - SHEET.teeX, b.y - SHEET.centerY));
  const foeBest = house.find((s) => s.team === foe);
  const myBest = house.find((s) => s.team === team);
  if (callId === 'guard') {
    return { type: 'guard', ...solveDrawTo(state.stones, team, SHEET.teeX - 222, myBest ? myBest.y : SHEET.centerY, 1, true) };
  }
  if (callId === 'freeze' && foeBest) {
    return { type: 'freeze', ...solveDrawTo(state.stones, team, foeBest.x - 40, foeBest.y, 1, true) };
  }
  if ((callId === 'takeout' || callId === 'double') && foeBest) {
    return { type: callId, ...solveTakeout(state.stones, team, foeBest, callId === 'double' ? 468 : 432) };
  }
  return { type: 'draw', ...solveDrawTo(state.stones, team, SHEET.teeX, SHEET.centerY, 1, true) };
}

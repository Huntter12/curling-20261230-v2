// Golden Hour Granite rendering: a lakeside club sheet at sunset, drawn
// entirely in code — pebbled ice, bold house rings, glossy granite,
// string lights over the boards, and a scoreboard in the sport's spirit.

import { SHEET, STONE_R, TEAMS, SHOT_CALLS, clamp } from './config.js';

const INK = '#38201c';
const CREAM = '#fff6e3';
const GOLD = '#ffb03a';

export const MENU_BUTTONS = [
  { id: 'match8', label: 'CHAMPIONSHIP · 8 ENDS', sub: 'You vs Marisol Vale', x: 118, y: 318, w: 430, h: 62 },
  { id: 'match4', label: 'QUICK MATCH · 4 ENDS', sub: 'Same duel, shorter night', x: 118, y: 392, w: 430, h: 62 },
  { id: 'hotseat', label: '2 PLAYERS · HOTSEAT', sub: 'Coral vs Teal, one mouse', x: 118, y: 466, w: 430, h: 62 },
  { id: 'practice', label: 'DRAW PRACTICE', sub: '10 draws, rings pay 5·3·2·1', x: 118, y: 540, w: 430, h: 62 },
];

export const DIFF_BUTTON = { x: 118, y: 614, w: 430, h: 40 };

export function shotChipRect(index) {
  return { x: 1036, y: 470 + index * 34, w: 214, h: 29 };
}

// Deterministic pebble + crowd so every frame is the same rink.
function seededDots(count, seed) {
  const dots = [];
  let s = seed;
  for (let i = 0; i < count; i++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const a = s / 2147483648;
    s = (s * 1103515245 + 12345) % 2147483648;
    dots.push({ a, b: s / 2147483648 });
  }
  return dots;
}
const PEBBLES = seededDots(1100, 987654321);
const CROWD = seededDots(90, 123456789);

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawScene(ctx, state, time) {
  drawBackdrop(ctx, time);
  drawSheet(ctx, state, time);
  drawBrushTrail(ctx, state);
  if (state.phase === 'aim' && state.previewPath) drawAimPreview(ctx, state, time);
  drawStones(ctx, state, time);
  if (state.phase === 'slide') drawSweepers(ctx, state, time);
  drawTopBar(ctx, state);
  drawSidePanel(ctx, state, time);
  drawBottomDeck(ctx, state, time);
  if (state.banner) drawBanner(ctx, state.banner, time);
  if (state.phase === 'menu') drawMenu(ctx, state, time);
  if (state.showHelp) drawHelp(ctx);
  if (state.paused && state.phase !== 'menu') drawPaused(ctx);
}

function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#5b2a3a');
  sky.addColorStop(0.32, '#b84a3c');
  sky.addColorStop(0.55, '#e8834f');
  sky.addColorStop(1, '#7a4632');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);
  // Low sun behind the far boards, pine silhouettes on the horizon.
  const sun = ctx.createRadialGradient(880, 128, 8, 880, 128, 190);
  sun.addColorStop(0, 'rgba(255,214,120,0.95)');
  sun.addColorStop(0.35, 'rgba(255,160,70,0.55)');
  sun.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(620, 0, 560, 320);
  ctx.fillStyle = '#ffd678';
  ctx.beginPath(); ctx.arc(880, 128, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(56,26,32,0.85)';
  for (let i = 0; i < 26; i++) {
    const x = i * 52 + ((i * 37) % 23);
    const h = 34 + ((i * 53) % 40);
    ctx.beginPath();
    ctx.moveTo(x, 140); ctx.lineTo(x + 13, 140 - h); ctx.lineTo(x + 26, 140);
    ctx.closePath(); ctx.fill();
  }
  // String lights sagging over the rink.
  for (let row = 0; row < 2; row++) {
    const y0 = 118 + row * 16;
    ctx.strokeStyle = 'rgba(40,20,20,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 30; x <= 1250; x += 10) {
      const sag = Math.sin((x - 30) / 1220 * Math.PI * 6) * 7;
      const y = y0 + Math.abs(sag);
      if (x === 30) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i < 34; i++) {
      const x = 48 + i * 36;
      const sag = Math.abs(Math.sin((x - 30) / 1220 * Math.PI * 6) * 7);
      const glow = 0.75 + 0.25 * Math.sin(time * 2.4 + i * 1.7);
      ctx.fillStyle = `rgba(255,190,80,${0.35 * glow})`;
      ctx.beginPath(); ctx.arc(x, y0 + sag + 5, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe2a0';
      ctx.beginPath(); ctx.arc(x, y0 + sag + 5, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawSheet(ctx, state, time) {
  const { left, right, top, bottom, centerY, teeX, houseR } = SHEET;
  // Wooden boards and deck shadow.
  ctx.fillStyle = 'rgba(30,14,12,0.45)';
  rr(ctx, left - 16, top - 8, right - left + 32, bottom - top + 30, 18); ctx.fill();
  ctx.fillStyle = '#8a5a38';
  rr(ctx, left - 14, top - 14, right - left + 28, bottom - top + 28, 16); ctx.fill();
  ctx.fillStyle = '#a06a40';
  rr(ctx, left - 8, top - 8, right - left + 16, bottom - top + 16, 12); ctx.fill();
  // Ice: warm cream with a sunset sheen sweeping across it.
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#fdf3dc');
  ice.addColorStop(0.45, '#fbeed2');
  ice.addColorStop(0.78, '#f7e3c2');
  ice.addColorStop(1, '#f3d9b4');
  ctx.fillStyle = ice;
  rr(ctx, left, top, right - left, bottom - top, 8); ctx.fill();
  ctx.save();
  rr(ctx, left, top, right - left, bottom - top, 8); ctx.clip();
  const sheen = ctx.createLinearGradient(left, top, right, top + 220);
  sheen.addColorStop(0, 'rgba(255,170,90,0.20)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(1, 'rgba(120,70,40,0.10)');
  ctx.fillStyle = sheen;
  ctx.fillRect(left, top, right - left, bottom - top);
  // Pebbled texture.
  for (const p of PEBBLES) {
    const x = left + p.a * (right - left);
    const y = top + p.b * (bottom - top);
    ctx.fillStyle = p.a > 0.5 ? 'rgba(190,150,105,0.16)' : 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill();
  }
  // Free-guard zone tint.
  ctx.fillStyle = 'rgba(14,124,134,0.07)';
  ctx.fillRect(SHEET.hogX, top, teeX - houseR - SHEET.hogX, bottom - top);
  // Club crest ghosted under the ice at centre sheet.
  ctx.save();
  ctx.translate(470, centerY);
  ctx.strokeStyle = 'rgba(168,90,50,0.20)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'GH', 0, -6, 44, 'rgba(168,90,50,0.22)', 'center', 900);
  text(ctx, 'EST. GOLDEN HOUR', 0, 30, 13, 'rgba(168,90,50,0.25)', 'center', 800);
  ctx.restore();
  drawHouse(ctx, time);
  // Lines: hog (coral, thick), tee, back, centre dashed.
  ctx.fillStyle = '#d63a2e';
  ctx.fillRect(SHEET.hogX - 4, top, 8, bottom - top);
  ctx.fillStyle = 'rgba(56,32,28,0.55)';
  ctx.fillRect(teeX - 1.5, top, 3, bottom - top);
  ctx.fillRect(SHEET.backX - 2, top, 4, bottom - top);
  ctx.strokeStyle = 'rgba(56,32,28,0.30)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath(); ctx.moveTo(left + 8, centerY); ctx.lineTo(right - 8, centerY); ctx.stroke();
  ctx.setLineDash([]);
  // Hacks at the delivery end.
  for (const dy of [-26, 26]) {
    ctx.fillStyle = '#5b3a2a';
    rr(ctx, SHEET.hackX - 30, centerY + dy - 7, 34, 14, 5); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(SHEET.hackX - 6, centerY + dy - 7, 4, 14);
  }
  text(ctx, 'HOG LINE', SHEET.hogX, bottom - 20, 15, 'rgba(168,35,28,0.75)', 'center', 900);
  text(ctx, 'FREE GUARD ZONE', (SHEET.hogX + teeX - houseR) / 2, bottom - 20, 14, 'rgba(8,79,87,0.55)', 'center', 900);
  ctx.restore();
  // Crowd heads along the near board.
  for (let i = 0; i < CROWD.length; i++) {
    const c = CROWD[i];
    const x = 70 + c.a * 920;
    const y = bottom + 26 + c.b * 12 + Math.sin(time * 3 + i) * 1.2;
    ctx.fillStyle = ['#7c3f35', '#94502f', '#5f4a63', '#37586b'][i % 4];
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath(); ctx.arc(x, y - 6, 4.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHouse(ctx, time) {
  const { teeX, centerY, houseR } = SHEET;
  const rings = [
    [houseR, '#e8483f'],
    [houseR * 0.72, '#fff6e3'],
    [houseR * 0.47, '#0e7c86'],
    [houseR * 0.24, '#fff6e3'],
  ];
  ctx.save();
  ctx.shadowColor = 'rgba(120,60,30,0.35)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#e8483f';
  ctx.beginPath(); ctx.arc(teeX, centerY, houseR, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(teeX, centerY, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(56,32,28,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(teeX, centerY, r, 0, Math.PI * 2); ctx.stroke();
  }
  const pulse = 1 + Math.sin(time * 3.2) * 0.12;
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(teeX, centerY, 13 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(teeX - 3, centerY - 3, 5, 0, Math.PI * 2); ctx.fill();
}

function drawBrushTrail(ctx, state) {
  if (!state.trail || state.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    state.trail.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = pass === 0 ? 'rgba(255,176,58,0.38)' : 'rgba(255,246,220,0.75)';
    ctx.lineWidth = pass === 0 ? 34 : 17;
    ctx.stroke();
  }
  // Bristle streaks inside the polished lane.
  ctx.strokeStyle = 'rgba(190,130,70,0.35)';
  ctx.lineWidth = 1.6;
  for (const off of [-11, -5, 2, 8]) {
    ctx.beginPath();
    state.trail.forEach((p, i) => {
      const x = p.x;
      const y = p.y + off;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.restore();
}

function drawAimPreview(ctx, state, time) {
  const path = state.previewPath;
  ctx.save();
  for (let i = 2; i < path.length; i++) {
    const p = path[i];
    const fade = 1 - i / path.length;
    ctx.fillStyle = `rgba(56,32,28,${0.20 + 0.5 * fade})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.4 + 2.4 * fade, 0, Math.PI * 2);
    ctx.fill();
  }
  const rest = path[path.length - 1];
  const team = TEAMS[state.turn];
  ctx.strokeStyle = team.stone;
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 6]);
  ctx.beginPath(); ctx.arc(rest.x, rest.y, STONE_R + 3 + Math.sin(time * 4) * 1.6, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Delivering stone waiting in the hack.
  drawStone(ctx, { team: state.turn, x: SHEET.hackX, y: SHEET.centerY, spin: state.aim.turn * 0.6 }, time, false);
  ctx.restore();
}

function drawStones(ctx, state, time) {
  const sorted = [...state.stones].sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, stone, time, stone.counted);
  // Number badges on counting stones during the score reveal.
  if (state.phase === 'score' && state.counting) {
    state.counting.forEach((stone, i) => {
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(stone.x + 17, stone.y - 17, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, String(i + 1), stone.x + 17, stone.y - 16, 15, INK, 'center', 900);
    });
  }
}

function drawStone(ctx, stone, time, counted) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(stone.x, stone.y);
  if (counted) {
    ctx.strokeStyle = `rgba(255,176,58,${0.75 + Math.sin(time * 5) * 0.25})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, STONE_R + 7, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(90,50,30,0.35)';
  ctx.beginPath(); ctx.ellipse(4, 7, STONE_R, STONE_R * 0.72, 0, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(-7, -8, 3, 0, 0, STONE_R + 2);
  body.addColorStop(0, '#f4ead8');
  body.addColorStop(0.55, '#cfc0aa');
  body.addColorStop(1, '#8d7c66');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, STONE_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(56,32,28,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Team band around the granite waist.
  ctx.fillStyle = team.stone;
  ctx.beginPath(); ctx.arc(0, 0, STONE_R * 0.78, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = team.stoneDark;
  ctx.beginPath(); ctx.arc(0, 0, STONE_R * 0.78, Math.PI * 0.15, Math.PI * 0.85); ctx.fill();
  ctx.fillStyle = '#e9dcc4';
  ctx.beginPath(); ctx.arc(0, 0, STONE_R * 0.52, 0, Math.PI * 2); ctx.fill();
  // Handle bar across the top, rotated by the stone's spin so the
  // curl reads on screen as the granite turns.
  ctx.rotate(stone.spin || 0);
  ctx.fillStyle = 'rgba(56,32,28,0.35)';
  rr(ctx, -12, -3, 24, 8, 4); ctx.fill();
  ctx.fillStyle = team.handle;
  rr(ctx, -12, -5, 24, 7, 3.5); ctx.fill();
  ctx.strokeStyle = 'rgba(56,32,28,0.45)';
  ctx.lineWidth = 1.4;
  rr(ctx, -12, -5, 24, 7, 3.5); ctx.stroke();
  ctx.fillStyle = team.stoneDark;
  ctx.fillRect(-9, 2, 4, 5);
  ctx.fillRect(5, 2, 4, 5);
  ctx.beginPath(); ctx.arc(0, -1.5, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSweepers(ctx, state, time) {
  const stone = state.movingStone;
  if (!stone) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 25) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const px = -uy;
  const py = ux;
  const team = TEAMS[stone.team];
  for (const side of [-1, 1]) {
    const bx = stone.x + ux * 34 + px * side * 30;
    const by = stone.y + uy * 34 + py * side * 30;
    const scrub = Math.sin(time * (state.sweepPower > 0.25 ? 26 : 7) + side * 2) * (4 + state.sweepPower * 9);
    // Broom head scrubbing the ice ahead of the stone.
    ctx.save();
    ctx.translate(bx + px * scrub * 0.4, by + py * scrub * 0.4);
    ctx.rotate(Math.atan2(uy, ux) + Math.PI / 2);
    ctx.fillStyle = state.sweepPower > 0.25 ? GOLD : '#c98d54';
    rr(ctx, -17, -5, 34, 10, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.85)';
    for (let i = -14; i <= 14; i += 4) ctx.fillRect(i, 4, 2, 5);
    ctx.restore();
    // Sweeper: top-down shoulders, head, team jacket.
    const sx = bx + px * side * 20 - ux * 8;
    const sy = by + py * side * 20 - uy * 8;
    ctx.fillStyle = 'rgba(90,50,30,0.30)';
    ctx.beginPath(); ctx.ellipse(sx + 3, sy + 6, 17, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.stone;
    ctx.beginPath(); ctx.ellipse(sx, sy, 16, 12.5, Math.atan2(uy, ux), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(56,32,28,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(bx + px * scrub * 0.4, by + py * scrub * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath(); ctx.arc(sx, sy, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.handle;
    ctx.beginPath(); ctx.arc(sx, sy - 1, 7.5, Math.PI, Math.PI * 2); ctx.fill();
  }
  // Ice spray while sweeping hard.
  if (state.sweepPower > 0.3) {
    for (let i = 0; i < 16; i++) {
      const a = Math.atan2(uy, ux) + (Math.sin(time * 31 + i * 2.4) * 0.9);
      const d = 30 + ((time * 160 + i * 17) % 42);
      ctx.fillStyle = 'rgba(255,252,240,0.85)';
      ctx.beginPath();
      ctx.arc(stone.x + Math.cos(a) * d, stone.y + Math.sin(a) * d, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTopBar(ctx, state) {
  ctx.fillStyle = 'rgba(43,22,24,0.92)';
  ctx.fillRect(0, 0, 1280, 104);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 104, 1280, 4);
  text(ctx, 'GOLDEN HOUR GRANITE', 34, 40, 37, CREAM, 'left', 900);
  text(ctx, 'LAKESIDE CHAMPIONSHIP CURLING', 36, 76, 16, GOLD, 'left', 800);
  // End + hammer, huge enough to read on a contact sheet.
  const endLabel = state.mode === 'practice'
    ? `DRAW ${Math.min(10, state.practice.shot + 1)} / 10`
    : `END ${state.end} OF ${state.endsTotal}`;
  rr(ctx, 512, 14, 256, 76, 14);
  ctx.fillStyle = 'rgba(255,246,227,0.12)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,176,58,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, endLabel, 640, 40, 30, CREAM, 'center', 900);
  const hammerTeam = TEAMS[state.hammer];
  text(ctx, `🔨 HAMMER: ${hammerTeam.name}`, 640, 74, 19, GOLD, 'center', 900);
  // Score, biggest numbers on the bar.
  text(ctx, 'CORAL', 838, 30, 17, '#ff8a7a', 'center', 900);
  text(ctx, 'TEAL', 1106, 30, 17, '#5fd8cc', 'center', 900);
  const leftScore = state.mode === 'practice' ? state.practice.points : state.score.coral;
  const rightScore = state.mode === 'practice' ? state.practice.best : state.score.teal;
  text(ctx, String(leftScore), 838, 70, 52, CREAM, 'center', 900);
  text(ctx, '—', 972, 68, 40, 'rgba(255,246,227,0.6)', 'center', 900);
  text(ctx, String(rightScore), 1106, 70, 52, CREAM, 'center', 900);
  if (state.mode === 'practice') {
    text(ctx, 'POINTS', 838, 96, 12, 'rgba(255,246,227,0.7)', 'center', 800);
    text(ctx, 'BEST', 1106, 96, 12, 'rgba(255,246,227,0.7)', 'center', 800);
  }
}

function drawSidePanel(ctx, state, time) {
  const x = 1022;
  ctx.fillStyle = 'rgba(43,22,24,0.90)';
  rr(ctx, x, 122, 242, 530, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,176,58,0.5)';
  ctx.lineWidth = 2;
  rr(ctx, x, 122, 242, 530, 16); ctx.stroke();
  text(ctx, 'SCOREBOARD', x + 121, 146, 19, GOLD, 'center', 900);
  // Per-end history in the sport's own grid.
  const cols = Math.max(4, state.endsTotal);
  const cw = 196 / cols;
  for (let i = 0; i < cols; i++) {
    const cx = x + 36 + i * cw + cw / 2;
    text(ctx, String(i + 1), cx, 172, 13, 'rgba(255,246,227,0.65)', 'center', 800);
    const h = state.history[i];
    text(ctx, h ? String(h.coral) : '·', cx, 196, 17, '#ff8a7a', 'center', 900);
    text(ctx, h ? String(h.teal) : '·', cx, 222, 17, '#5fd8cc', 'center', 900);
    if (i + 1 === state.end && state.mode !== 'practice') {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      rr(ctx, cx - cw / 2 + 2, 158, cw - 4, 78, 8); ctx.stroke();
    }
  }
  text(ctx, 'C', x + 18, 196, 14, '#ff8a7a', 'center', 900);
  text(ctx, 'T', x + 18, 222, 14, '#5fd8cc', 'center', 900);
  ctx.strokeStyle = 'rgba(255,246,227,0.25)';
  ctx.beginPath(); ctx.moveTo(x + 16, 244); ctx.lineTo(x + 226, 244); ctx.stroke();
  // Stones remaining, as little granite pips.
  text(ctx, 'STONES LEFT', x + 121, 264, 14, 'rgba(255,246,227,0.75)', 'center', 900);
  for (const [teamId, y] of [['coral', 290], ['teal', 322]]) {
    const left = state.mode === 'practice'
      ? (teamId === 'coral' ? 10 - state.practice.shot : 0)
      : 8 - state.thrown[teamId];
    text(ctx, TEAMS[teamId].name, x + 20, y, 14, TEAMS[teamId].stone === '#e8483f' ? '#ff8a7a' : '#5fd8cc', 'left', 900);
    for (let i = 0; i < 8; i++) {
      const px = x + 86 + i * 18;
      ctx.fillStyle = i < left ? TEAMS[teamId].stone : 'rgba(255,246,227,0.16)';
      ctx.beginPath(); ctx.arc(px, y, 7, 0, Math.PI * 2); ctx.fill();
      if (i < left) {
        ctx.fillStyle = TEAMS[teamId].handle;
        ctx.beginPath(); ctx.arc(px, y - 1, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Turn / callout box.
  rr(ctx, x + 14, 348, 214, 104, 12);
  ctx.fillStyle = 'rgba(255,246,227,0.10)'; ctx.fill();
  const turnTeam = TEAMS[state.turn];
  const headline = state.phase === 'menu' ? 'WELCOME TO THE CLUB'
    : state.phase === 'score' ? 'END COMPLETE'
      : state.phase === 'over' ? 'MATCH COMPLETE'
        : `${turnTeam.name} TO THROW`;
  text(ctx, headline, x + 121, 372, 18, CREAM, 'center', 900);
  wrapText(ctx, state.callout || '', x + 121, 398, 196, 15, 'rgba(255,246,227,0.88)');
  // Shot-call chips (clickable, keys 1-5).
  text(ctx, 'SHOT CALLS · KEYS 1–5', x + 121, 458, 13, GOLD, 'center', 900);
  SHOT_CALLS.forEach((call, i) => {
    const r = shotChipRect(i);
    const active = state.aim.call === call.id && state.phase === 'aim';
    rr(ctx, r.x, r.y, r.w, r.h, 9);
    ctx.fillStyle = active ? GOLD : 'rgba(255,246,227,0.12)';
    ctx.fill();
    text(ctx, `${call.key} ${call.label}`, r.x + 12, r.y + r.h / 2, 15, active ? INK : CREAM, 'left', 900);
    text(ctx, call.hint, r.x + r.w - 10, r.y + r.h / 2, 11.5, active ? INK : 'rgba(255,246,227,0.65)', 'right', 700);
  });
}

function wrapText(ctx, str, cx, y, maxWidth, size, color) {
  ctx.font = `700 ${size}px "Trebuchet MS", system-ui, sans-serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => text(ctx, l, cx, y + i * (size + 4), size, color, 'center', 700));
}

function drawBottomDeck(ctx, state, time) {
  ctx.fillStyle = 'rgba(43,22,24,0.92)';
  ctx.fillRect(0, 662, 1280, 58);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 662, 1280, 3);
  const hint = state.phase === 'aim'
    ? 'MOUSE aim · Q/E turn · HOLD SPACE or MOUSE for weight, release to deliver'
    : state.phase === 'slide'
      ? 'SWEEP! Wiggle the mouse + hold SPACE to carry and curl the stone'
      : 'P pause · H help · M mute · R restart';
  text(ctx, hint, 34, 691, 16.5, CREAM, 'left', 800);
  // Weight meter with draw/takeout landmarks.
  const mx = 700;
  const mw = 330;
  text(ctx, 'WEIGHT', mx, 680, 12, GOLD, 'left', 900);
  rr(ctx, mx, 690, mw, 16, 8);
  ctx.fillStyle = 'rgba(255,246,227,0.16)'; ctx.fill();
  const frac = clamp((state.aim.weight - 170) / (485 - 170), 0, 1);
  const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, '#37d5c4');
  grad.addColorStop(0.55, GOLD);
  grad.addColorStop(1, '#e8483f');
  rr(ctx, mx, 690, Math.max(16, mw * frac), 16, 8);
  ctx.fillStyle = grad; ctx.fill();
  for (const [w, label] of [[288, 'DRAW'], [432, 'HIT']]) {
    const lx = mx + mw * ((w - 170) / 315);
    ctx.fillStyle = CREAM;
    ctx.fillRect(lx - 1, 686, 2, 24);
    text(ctx, label, lx, 680, 11, CREAM, 'center', 900);
  }
  text(ctx, state.aim.turn > 0 ? '↻ IN-TURN' : '↺ OUT-TURN', 1106, 680, 15, GOLD, 'center', 900);
  // Sweep meter.
  rr(ctx, 1046, 690, 200, 16, 8);
  ctx.fillStyle = 'rgba(255,246,227,0.16)'; ctx.fill();
  if (state.sweepPower > 0.02) {
    rr(ctx, 1046, 690, Math.max(14, 200 * state.sweepPower), 16, 8);
    ctx.fillStyle = '#37d5c4'; ctx.fill();
  }
  text(ctx, 'SWEEP', 1146, 698, 11, INK, 'center', 900);
  if (state.phase === 'slide' && state.movingStone) {
    const speed = Math.hypot(state.movingStone.vx, state.movingStone.vy);
    text(ctx, `${(speed / 28).toFixed(1)} m/s`, 640, 691, 17, GOLD, 'center', 900);
  }
}

function drawBanner(ctx, banner, time) {
  const scale = 1 + Math.sin(Math.min(1, banner.age * 3) * Math.PI) * 0.04;
  ctx.save();
  ctx.translate(531, 196);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(43,22,24,0.88)';
  rr(ctx, -300, -38, 600, 76, 18); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  rr(ctx, -300, -38, 600, 76, 18); ctx.stroke();
  text(ctx, banner.text, 0, banner.sub ? -12 : 2, 36, CREAM, 'center', 900);
  if (banner.sub) text(ctx, banner.sub, 0, 20, 17, GOLD, 'center', 800);
  ctx.restore();
}

function drawMenu(ctx, state, time) {
  ctx.fillStyle = 'rgba(43,22,24,0.42)';
  ctx.fillRect(0, 108, 1014, 554);
  text(ctx, 'The last light on the lake.', 118, 196, 30, CREAM, 'left', 900);
  text(ctx, 'Eight stones, one hammer, no mercy.', 118, 232, 21, '#ffe2a0', 'left', 800);
  text(ctx, 'Draws curl late. Sweeping bends the line. Marisol is waiting.', 118, 264, 17, 'rgba(255,246,227,0.92)', 'left', 700);
  for (const btn of MENU_BUTTONS) {
    const hover = state.mouse.x >= btn.x && state.mouse.x <= btn.x + btn.w
      && state.mouse.y >= btn.y && state.mouse.y <= btn.y + btn.h;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = hover ? GOLD : 'rgba(255,246,227,0.94)';
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, btn.label, btn.x + 22, btn.y + 24, 21, INK, 'left', 900);
    text(ctx, btn.sub, btn.x + 22, btn.y + 47, 14.5, 'rgba(56,32,28,0.75)', 'left', 700);
  }
  const d = DIFF_BUTTON;
  rr(ctx, d.x, d.y, d.w, d.h, 12);
  ctx.fillStyle = 'rgba(43,22,24,0.85)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `MARISOL'S LEVEL: ${state.difficultyLabel.toUpperCase()}  (click to change)`,
    d.x + d.w / 2, d.y + d.h / 2, 16, GOLD, 'center', 900);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(30,15,16,0.88)';
  ctx.fillRect(0, 0, 1280, 720);
  rr(ctx, 290, 96, 700, 528, 20);
  ctx.fillStyle = CREAM; ctx.fill();
  text(ctx, 'HOW TO CURL AT GOLDEN HOUR', 640, 140, 30, INK, 'center', 900);
  const lines = [
    'Teams alternate throwing 8 stones each end. Closest stone to the',
    'gold button scores; every stone nearer than their best adds a point.',
    'The team that did not score holds the HAMMER (last stone) next end.',
    'A blank end keeps the hammer. Tied after the last end? Extra end.',
    '',
    'AIM: mouse sets the line, Q / E choose in-turn or out-turn.',
    'WEIGHT: hold SPACE or mouse, release at draw or hit weight.',
    'SHOT CALLS 1–5 solve a draw, guard, freeze, takeout or double.',
    'SWEEP: wiggle the mouse and hold SPACE while your stone slides —',
    'sweeping cuts friction and bends the curl, painting the brush trail.',
    '',
    'FREE GUARD: in the first 4 stones, a guard in the teal zone cannot',
    'be removed — knock it out and the stones are restored, shot replayed.',
    'Stones stopping short of the hog line or past the back line are out.',
    '',
    'P pause · M mute · R restart · H close help',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 188 + i * 27, 17.5, INK, 'center', 700));
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(30,15,16,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  text(ctx, 'PAUSED', 640, 340, 54, CREAM, 'center', 900);
  text(ctx, 'Press P to return to the ice', 640, 392, 20, GOLD, 'center', 800);
}

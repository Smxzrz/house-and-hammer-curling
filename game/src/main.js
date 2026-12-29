// House & Hammer — a complete championship curling match in the browser.
// Aim with the mouse, hold and release for weight, pick your turn with Q/E,
// then sweep the stone home. Play the AI skip or a friend on the same mouse.

import { VIEW, SHEET, TEAMS, PHYSICS, DIFFICULTY, clamp } from './config.js';
import {
  makeStone,
  stepStones,
  anyMoving,
  settleStones,
  scoreEnd,
  simulateShot,
  isGuard,
  stoneSpeed,
} from './physics.js';
import { planAiShot, describeShot } from './ai.js';
import { drawGame, roundRect } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const statusEl = document.getElementById('status');
const sound = new SoundBank();

const g = {
  phase: 'title',
  mode: 'ai', // 'ai' | '2p'
  difficulty: 'pro',
  totalEnds: 6,
  end: 1,
  hammer: 1,
  turn: 0,
  humanTeam: 0,
  stones: [],
  thrown: [0, 0],
  score: [0, 0],
  endScores: [],
  aimAngle: 0,
  spin: 1,
  powerLevel: 0.4,
  chargeDir: 1,
  previewPath: [],
  previewKey: '',
  runningStone: null,
  sweeping: false,
  sweepInput: 0,
  trail: [],
  particles: [],
  message: '',
  clock: 45,
  muted: false,
  aiTimer: 0,
  aiPlan: null,
  snapshot: null,
  thrownBeforeShot: 0,
  lastShotLabel: '',
  stats: { takeouts: [0, 0], draws: [0, 0], guards: [0, 0] },
  frozen: false,
  buttons: [],
};

const mouse = { x: SHEET.teeX, y: SHEET.centreY, down: false, lastX: 0, lastY: 0, wiggle: 0 };
const keys = new Set();
let lastTime = performance.now();
let trailTimer = 0;

function powerFromLevel(level) {
  return PHYSICS.minPower + clamp(level, 0, 1) * (PHYSICS.maxPower - PHYSICS.minPower);
}

function levelFromPower(power) {
  return clamp((power - PHYSICS.minPower) / (PHYSICS.maxPower - PHYSICS.minPower), 0, 1);
}

function say(text) {
  g.message = text;
  if (statusEl) statusEl.textContent = text;
}

function isHumanTurn() {
  return g.mode === '2p' || g.turn === g.humanTeam;
}

function startMatch() {
  g.end = 1;
  g.score = [0, 0];
  g.endScores = [];
  g.hammer = 1; // Gold throws last in the first end; Crimson opens.
  g.stats = { takeouts: [0, 0], draws: [0, 0], guards: [0, 0] };
  startEnd();
}

function startEnd() {
  g.stones = [];
  g.thrown = [0, 0];
  g.turn = 1 - g.hammer;
  g.trail = [];
  g.particles = [];
  g.runningStone = null;
  beginShot();
  say(
    `End ${g.end}: ${TEAMS[g.turn].name} to throw first, ${TEAMS[g.hammer].name} holds the hammer.`,
  );
}

function beginShot() {
  g.clock = 45;
  g.powerLevel = levelFromPower(PHYSICS.drawSpeed);
  g.spin = g.turn === 0 ? 1 : -1;
  g.aimAngle = Math.atan2(SHEET.centreY - 40 - SHEET.centreY, SHEET.teeX - SHEET.hackX);
  g.previewKey = '';
  if (isHumanTurn()) {
    g.phase = 'aim';
  } else {
    g.phase = 'ai-think';
    g.aiTimer = 1.15;
    g.aiPlan = planAiShot(g.stones, g.turn, 8 - g.thrown[g.turn], g.difficulty);
    say(`${TEAMS[g.turn].name} skip is reading the house…`);
  }
}

function deliver(angle, power, spin, label) {
  g.snapshot = g.stones.map((s) => ({ ...s }));
  g.thrownBeforeShot = g.thrown[0] + g.thrown[1];
  const stone = makeStone(g.turn, SHEET.hackX + 26, SHEET.centreY);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  g.stones.push(stone);
  g.runningStone = stone;
  g.thrown[g.turn]++;
  g.lastShotLabel = label || 'Delivery';
  g.phase = 'slide';
  g.sweeping = false;
  sound.unlock();
  sound.release();
  const kind = power > 470 ? 'takeouts' : power < 300 ? 'guards' : 'draws';
  g.stats[kind][g.turn]++;
  say(`${TEAMS[g.turn].name}: ${g.lastShotLabel}. ${spin > 0 ? 'In-turn' : 'Out-turn'} handle.`);
}

function finishShot() {
  const notes = settleStones(g.stones, g.runningStone);
  // Free-guard rule: before the sixth stone, a guard in the zone cannot be
  // removed by the opponent — restore the end and burn the thrown stone.
  if (g.thrownBeforeShot < 5 && g.snapshot) {
    const burnedGuard = g.snapshot.some(
      (before) =>
        before.team !== g.turn &&
        isGuard(before) &&
        !g.stones.some((s) => s.id === before.id && !s.removed),
    );
    if (burnedGuard) {
      g.stones = g.snapshot;
      say('Free-guard violation! The guard is restored and the thrown stone is burned.');
      sound.chime(false);
      advanceTurn();
      return;
    }
  }
  const verdict = describeShot(g.snapshot || [], g.stones, g.turn);
  const result = scoreEnd(g.stones);
  if (notes.length) say(notes[0]);
  else if (result.team !== -1) {
    say(`${verdict} — ${TEAMS[result.team].name} lying ${result.points} in end ${g.end}.`);
  } else {
    say(`${verdict}. The house is empty.`);
  }
  if (verdict.includes('takeout') || verdict.includes('Takeout')) sound.crowd(true);
  g.runningStone = null;
  g.sweeping = false;
  advanceTurn();
}

function advanceTurn() {
  if (g.thrown[0] >= 8 && g.thrown[1] >= 8) {
    finishEnd();
    return;
  }
  g.turn = 1 - g.turn;
  beginShot();
}

function finishEnd() {
  const result = scoreEnd(g.stones);
  const row = [0, 0];
  if (result.team !== -1) {
    row[result.team] = result.points;
    g.score[result.team] += result.points;
    g.hammer = 1 - result.team;
  }
  g.endScores[g.end - 1] = row;
  g.phase = g.end >= g.totalEnds ? 'match-over' : 'end-summary';
  g.endResult = result;
  if (result.team === -1) {
    say(`Blank end ${g.end}. ${TEAMS[g.hammer].name} keeps the hammer.`);
  } else {
    say(
      `${TEAMS[result.team].name} scores ${result.points} in end ${g.end}. ` +
        `Match: Crimson ${g.score[0]} — ${g.score[1]} Gold.`,
    );
    sound.chime(result.team === 0);
    sound.crowd(result.points >= 3);
  }
}

function nextEnd() {
  g.end++;
  startEnd();
}

function updatePreview() {
  const power = powerFromLevel(g.powerLevel);
  const key = [g.aimAngle.toFixed(4), power.toFixed(1), g.spin, g.stones.length].join('|');
  if (key === g.previewKey) return;
  g.previewKey = key;
  const sim = simulateShot(g.stones, g.turn, g.aimAngle, power, g.spin, 0);
  g.previewPath = sim.path;
}

function spawnParticles(x, y, count, colour, spread = 90) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = Math.random() * spread;
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 20,
      life: 0.5 + Math.random() * 0.6,
      size: 1.5 + Math.random() * 2.6,
      colour,
    });
  }
}

function updateSlide(dt, time) {
  const stone = g.runningStone;
  if (!stone) return;
  // Sweeping: hold SPACE, hold the mouse, or scrub the mouse fast.
  mouse.wiggle = Math.max(0, mouse.wiggle - dt * 2.4);
  let wantSweep = false;
  if (isHumanTurn() || g.mode === '2p') {
    wantSweep = keys.has(' ') || mouse.down || mouse.wiggle > 0.55;
  } else if (g.aiPlan) {
    const speed = stoneSpeed(stone);
    wantSweep =
      Math.random() < g.aiPlan.sweepSkill &&
      ((g.aiPlan.kind === 'draw' && speed < 210) || (g.aiPlan.kind === 'guard' && speed < 170));
  }
  g.sweeping = wantSweep && stoneSpeed(stone) > 26;
  const target = g.sweeping ? 1 : 0;
  stone.swept += (target - stone.swept) * Math.min(1, dt * 7);

  trailTimer -= dt;
  if (g.sweeping && trailTimer <= 0) {
    trailTimer = 0.045;
    const speed = Math.max(1, stoneSpeed(stone));
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    const bx = stone.x + ux * 46;
    const by = stone.y + uy * 46;
    g.trail.push({
      x1: bx - ux * 26 + Math.sin(time * 24) * 7,
      y1: by - uy * 26 + Math.cos(time * 24) * 7,
      x2: bx,
      y2: by,
      at: time,
      strength: 0.6 + stone.swept * 0.5,
    });
    if (g.trail.length > 90) g.trail.shift();
    spawnParticles(bx, by, 2, '#ffffff', 46);
  }

  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const events = stepStones(g.stones, dt / steps, stone.team);
    for (const event of events) {
      sound.clack(event.force);
      spawnParticles(event.x, event.y, Math.min(16, 4 + event.force / 22), '#eaf6ff', 120);
      if (event.force > 190) say('Granite on granite — that one is gone!');
    }
  }
  sound.update(stoneSpeed(stone), g.sweeping);
  if (!anyMoving(g.stones)) {
    sound.update(0, false);
    finishShot();
  }
}

function update(dt, time) {
  if (g.frozen) return;
  g.particles = g.particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 130 * dt;
    return p.life > 0;
  });
  g.trail = g.trail.filter((mark) => time - mark.at < 2.8);

  if (g.phase === 'aim') {
    g.clock -= dt;
    const fine = (keys.has('arrowdown') ? 1 : 0) - (keys.has('arrowup') ? 1 : 0);
    if (fine) g.aimAngle = clamp(g.aimAngle + fine * dt * 0.05, -0.17, 0.17);
    updatePreview();
    if (g.clock <= 0) deliver(g.aimAngle, powerFromLevel(g.powerLevel), g.spin, 'Shot clock delivery');
  } else if (g.phase === 'charge') {
    g.powerLevel += g.chargeDir * dt * 0.85;
    if (g.powerLevel >= 1) {
      g.powerLevel = 1;
      g.chargeDir = -1;
    }
    if (g.powerLevel <= 0.02) {
      g.powerLevel = 0.02;
      g.chargeDir = 1;
    }
    updatePreview();
  } else if (g.phase === 'ai-think') {
    g.aiTimer -= dt;
    if (g.aiTimer <= 0 && g.aiPlan) {
      deliver(g.aiPlan.angle, g.aiPlan.power, g.aiPlan.spin, g.aiPlan.label);
    }
  } else if (g.phase === 'slide') {
    updateSlide(dt, time);
  }
}

// ---------- overlays ----------
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(6,16,30,0.92)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,184,230,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function button(x, y, w, h, label, action, selected = false, colour = '#1d6fb8') {
  ctx.fillStyle = selected ? colour : 'rgba(255,255,255,0.10)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
  g.buttons.push({ x, y, w, h, action });
}

function drawTitle() {
  ctx.fillStyle = 'rgba(4,10,20,0.45)';
  ctx.fillRect(0, 84, VIEW.width, VIEW.height - 84);
  panel(330, 128, 620, 492);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText('HOUSE & HAMMER', 640, 196);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#9fc6e8';
  ctx.fillText('Championship curling — draw, guard, take out, sweep it home.', 640, 226);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#cfe6f7';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('OPPONENT', 386, 268);
  ctx.fillText('MATCH LENGTH', 386, 342);
  ctx.fillText('AI SKIP', 386, 416);
  button(386, 280, 240, 44, 'VS AI SKIP', () => (g.mode = 'ai'), g.mode === 'ai');
  button(654, 280, 240, 44, '2 PLAYERS', () => (g.mode = '2p'), g.mode === '2p');
  [4, 6, 8].forEach((ends, i) => {
    button(386 + i * 174, 354, 158, 44, `${ends} ENDS`, () => (g.totalEnds = ends), g.totalEnds === ends);
  });
  Object.entries(DIFFICULTY).forEach(([key, level], i) => {
    button(386 + i * 174, 428, 158, 44, level.label.toUpperCase(), () => (g.difficulty = key), g.difficulty === key, '#8f1428');
  });
  button(470, 500, 340, 58, '▶  THROW FIRST STONE', () => startMatch(), true, '#d7263d');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc6e8';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText('Mouse aim · hold & release for weight · Q/E handle turn · hold SPACE to sweep', 640, 592);
}

function drawEndSummary(matchOver) {
  ctx.fillStyle = 'rgba(4,10,20,0.42)';
  ctx.fillRect(0, 84, VIEW.width, VIEW.height - 84);
  panel(390, 170, 500, 360);
  ctx.textAlign = 'center';
  const result = g.endResult || scoreEnd(g.stones);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px system-ui, sans-serif';
  if (matchOver) {
    const winner = g.score[0] === g.score[1] ? -1 : g.score[0] > g.score[1] ? 0 : 1;
    ctx.fillText(winner === -1 ? 'MATCH DRAWN' : `${TEAMS[winner].name} WINS!`, 640, 240);
  } else {
    ctx.fillText(
      result.team === -1 ? `END ${g.end}: BLANK` : `END ${g.end}: ${TEAMS[result.team].name} +${result.points}`,
      640,
      240,
    );
  }
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].light;
  ctx.fillText(String(g.score[0]), 540, 330);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('—', 640, 322);
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[1].light;
  ctx.fillText(String(g.score[1]), 740, 330);
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].light;
  ctx.fillText('CRIMSON', 540, 362);
  ctx.fillStyle = TEAMS[1].light;
  ctx.fillText('GOLD', 740, 362);
  ctx.fillStyle = '#cfe6f7';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText(
    matchOver
      ? `Takeouts ${g.stats.takeouts[0]}–${g.stats.takeouts[1]} · Draws ${g.stats.draws[0]}–${g.stats.draws[1]} · Guards ${g.stats.guards[0]}–${g.stats.guards[1]}`
      : `${TEAMS[g.hammer].name} throws last next end — the hammer changes hands.`,
    640,
    402,
  );
  button(
    490,
    432,
    300,
    54,
    matchOver ? '▶  PLAY AGAIN' : `▶  END ${g.end + 1}`,
    () => (matchOver ? startMatch() : nextEnd()),
    true,
    '#d7263d',
  );
}

function drawPaused() {
  panel(490, 280, 300, 150);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 345);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#9fc6e8';
  ctx.fillText('Press P to resume · R to restart match', 640, 380);
}

// ---------- screenshot scenes (deterministic, real game state) ----------
function placeStone(team, x, y, angle = 0.6) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.angle = angle;
  g.stones.push(stone);
  return stone;
}

function setupShotScene(name) {
  g.mode = 'ai';
  g.totalEnds = 6;
  g.end = 3;
  g.score = [4, 3];
  g.endScores = [
    [2, 0],
    [0, 2],
    [2, 1],
  ];
  g.hammer = 0;
  g.frozen = true;
  const tee = SHEET.teeX;
  const cy = SHEET.centreY;
  if (name === 'cover' || name === 'sweep') {
    g.thrown = [5, 5];
    g.turn = 0;
    placeStone(1, tee - 12, cy - 26, 0.4); // gold shot stone
    placeStone(0, tee + 30, cy + 38, 1.9);
    placeStone(0, tee - 66, cy + 52, 2.6);
    placeStone(1, tee + 74, cy - 58, 1.1);
    placeStone(0, tee - 218, cy - 8, 0.9); // crimson centre guard
    placeStone(1, tee - 196, cy + 92, 2.2); // gold corner guard
    placeStone(1, tee + 112, cy + 66, 0.2);
    placeStone(0, tee - 96, cy - 96, 3.0);
    // A polished brush trail from the last delivery.
    for (let i = 0; i < 26; i++) {
      const x = 560 + i * 13;
      const y = cy - 96 + Math.sin(i * 0.55) * 6 + i * 1.6;
      g.trail.push({ x1: x - 38, y1: y, x2: x, y2: y, at: performance.now() / 1000 - i * 0.02, strength: 0.9 });
    }
    if (name === 'cover') {
      g.phase = 'aim';
      g.aimAngle = -0.13;
      g.spin = 1;
      g.powerLevel = levelFromPower(344);
      g.previewKey = '';
      updatePreview();
      say('End 3: Gold lying 1. Draw around the guard and bury it on the button!');
    } else {
      g.phase = 'slide';
      g.sweeping = true;
      const running = placeStone(0, 688, cy - 58, 0.8);
      running.vx = 168;
      running.vy = 22;
      running.moving = true;
      running.swept = 1;
      g.runningStone = running;
      g.thrown = [6, 5];
      for (let i = 0; i < 30; i++) {
        const x = 688 - i * 12;
        const y = cy - 58 - i * 1.7 + Math.sin(i * 0.8) * 8;
        g.trail.push({ x1: x - 38, y1: y, x2: x, y2: y, at: performance.now() / 1000 - i * 0.03, strength: 1 });
      }
      say('SWEEP! The sweepers are dragging it past the guard — Crimson for shot!');
    }
  } else if (name === 'house') {
    g.thrown = [7, 7];
    g.turn = 1;
    g.phase = 'aim';
    placeStone(0, tee - 6, cy + 10, 0.5);
    placeStone(0, tee + 42, cy - 34, 1.7);
    placeStone(1, tee - 48, cy - 44, 2.4);
    placeStone(1, tee + 18, cy + 68, 0.9);
    placeStone(0, tee - 214, cy + 6, 1.2);
    placeStone(1, tee - 178, cy - 88, 2.9);
    placeStone(1, tee + 96, cy + 30, 0.1);
    placeStone(0, tee - 88, cy + 104, 2.0);
    placeStone(1, tee - 120, cy - 118, 1.4);
    for (let i = 0; i < 22; i++) {
      const x = 600 + i * 14;
      const y = cy + 120 - i * 3.4;
      g.trail.push({ x1: x - 38, y1: y, x2: x, y2: y, at: performance.now() / 1000 - i * 0.02, strength: 0.85 });
    }
    g.aimAngle = Math.atan2(cy - 30 - cy, tee - SHEET.hackX);
    g.spin = -1;
    g.powerLevel = levelFromPower(472);
    g.previewKey = '';
    updatePreview();
    say('Skip stones: Crimson lying 2 behind the guard. Gold must hit and stick!');
  } else if (name === 'result') {
    g.thrown = [8, 8];
    g.turn = 0;
    placeStone(0, tee - 4, cy - 8, 0.5);
    placeStone(0, tee + 38, cy + 30, 1.8);
    placeStone(0, tee - 58, cy + 44, 2.5);
    placeStone(1, tee + 82, cy - 52, 1.0);
    placeStone(1, tee - 206, cy - 4, 0.8);
    placeStone(0, tee - 186, cy + 88, 2.1);
    g.endResult = scoreEnd(g.stones);
    g.endScores[2] = [3, 0];
    g.score = [5, 2];
    g.hammer = 1;
    g.phase = 'end-summary';
    say('Crimson scores 3 in end 3 — a hammer steal that turns the match!');
  }
}

// ---------- input ----------
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

canvas.addEventListener('pointermove', (event) => {
  const point = canvasPoint(event);
  const moved = Math.hypot(point.x - mouse.lastX, point.y - mouse.lastY);
  mouse.wiggle = clamp(mouse.wiggle + moved / 260, 0, 1.6);
  mouse.lastX = point.x;
  mouse.lastY = point.y;
  mouse.x = point.x;
  mouse.y = point.y;
  if (g.phase === 'aim') {
    const raw = Math.atan2(point.y - SHEET.centreY, Math.max(60, point.x - SHEET.hackX));
    g.aimAngle = clamp(raw, -0.17, 0.17);
  }
});

canvas.addEventListener('pointerdown', (event) => {
  sound.unlock();
  const point = canvasPoint(event);
  mouse.down = true;
  for (const b of g.buttons) {
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (g.phase === 'aim' && isHumanTurn()) {
    g.phase = 'charge';
    g.powerLevel = 0.02;
    g.chargeDir = 1;
  }
});

window.addEventListener('pointerup', () => {
  mouse.down = false;
  if (g.phase === 'charge') {
    const power = powerFromLevel(g.powerLevel);
    const label = power > 500 ? 'Peel weight' : power > 420 ? 'Takeout' : power < 300 ? 'Guard' : 'Draw';
    deliver(g.aimAngle, power, g.spin, label);
  }
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  sound.unlock();
  if (key === 'q') g.spin = -1;
  if (key === 'e') g.spin = 1;
  if (key === 'm') {
    g.muted = !g.muted;
    sound.setMuted(g.muted);
  }
  if (key === 'p' && g.phase !== 'title') g.paused = !g.paused;
  if (key === 'r' && g.phase !== 'title') startMatch();
  if (key === 'enter') {
    if (g.phase === 'title') startMatch();
    else if (g.phase === 'end-summary') nextEnd();
    else if (g.phase === 'match-over') startMatch();
  }
  if (key === ' ' && g.phase === 'aim' && isHumanTurn()) {
    g.phase = 'charge';
    g.powerLevel = 0.02;
    g.chargeDir = 1;
    event.preventDefault();
  }
});

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key);
  if (key === ' ' && g.phase === 'charge') {
    deliver(g.aimAngle, powerFromLevel(g.powerLevel), g.spin, 'Delivery');
  }
});

// ---------- boot ----------
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  setupShotScene(shot);
} else {
  // A dressed sheet behind the title: guards up, stones in the house.
  g.end = 1;
  g.hammer = 1;
  g.turn = 0;
  g.thrown = [4, 4];
  placeStone(0, SHEET.teeX - 14, SHEET.centreY + 18, 0.6);
  placeStone(1, SHEET.teeX + 44, SHEET.centreY - 40, 1.8);
  placeStone(0, SHEET.teeX - 216, SHEET.centreY - 6, 1.1);
  placeStone(1, SHEET.teeX - 188, SHEET.centreY + 92, 2.4);
  say('Welcome to House & Hammer — pick your match and throw first stone.');
}

function frame(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;
  if (!g.paused) update(dt, time);
  g.buttons = [];
  drawGame(ctx, g, time);
  if (g.phase === 'title') drawTitle();
  if (g.phase === 'end-summary') drawEndSummary(false);
  if (g.phase === 'match-over') drawEndSummary(true);
  if (g.paused) drawPaused();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

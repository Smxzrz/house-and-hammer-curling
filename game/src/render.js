// All drawing: pebbled ice, the house, granite stones with team handles,
// sweepers and their brush trail, HUD scoreboard, hammer and commentary.

import { VIEW, SHEET, TEAMS, clamp, formatClock } from './config.js';
import { inHouse, scoreEnd } from './physics.js';

let icePattern = null;

function makeIcePattern() {
  const tile = document.createElement('canvas');
  tile.width = 180;
  tile.height = 180;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#dceef7';
  ctx.fillRect(0, 0, 180, 180);
  // Pebble: thousands of frozen droplets catch the light.
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 180;
    const y = Math.random() * 180;
    const r = 0.6 + Math.random() * 1.5;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,190,215,0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint skate and broom scuffs.
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    const y = Math.random() * 180;
    ctx.moveTo(Math.random() * 60, y);
    ctx.lineTo(90 + Math.random() * 90, y + (Math.random() - 0.5) * 14);
    ctx.stroke();
  }
  return tile;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawArena(ctx, time) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#0a1626');
  bg.addColorStop(0.5, '#10233c');
  bg.addColorStop(1, '#081120');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Crowd banks top and bottom: rows of bobbing heads in team colours.
  for (const bankY of [86, 690]) {
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 92; i++) {
        const x = 14 + i * 13.8 + (row % 2) * 6;
        const bob = Math.sin(time * 2.2 + i * 1.7 + row) * 1.6;
        const palette = ['#d7263d', '#f2b705', '#7fb2d9', '#e8eef4', '#35506e', '#c96f4a'];
        ctx.fillStyle = palette[(i * 7 + row * 3) % palette.length];
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(x, bankY + row * 13 + bob, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // Boards with rink advertising (all names invented for this game).
  const boards = ['FROSTLINE ICE', 'HOUSE & HAMMER', 'PEBBLE PERFECT', 'SWEEP HARD', 'BUTTON CLUB'];
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  boards.forEach((text, i) => {
    const x = 60 + i * 248;
    ctx.fillStyle = i % 2 ? '#f4f7fa' : '#173a5e';
    roundRect(ctx, x, SHEET.top - 26, 228, 20, 4);
    ctx.fill();
    ctx.fillStyle = i % 2 ? '#173a5e' : '#cfe6f7';
    ctx.fillText(text, x + 114, SHEET.top - 12);
    ctx.fillStyle = i % 2 ? '#173a5e' : '#f4f7fa';
    roundRect(ctx, x, SHEET.bottom + 6, 228, 20, 4);
    ctx.fill();
    ctx.fillStyle = i % 2 ? '#cfe6f7' : '#173a5e';
    ctx.fillText(text, x + 114, SHEET.bottom + 20);
  });
}

function drawSheet(ctx) {
  if (!icePattern) icePattern = makeIcePattern();
  const { left, right, top, bottom, teeX, centreY } = SHEET;
  ctx.save();
  roundRect(ctx, left, top, right - left, bottom - top, 14);
  ctx.clip();
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#e8f4fb');
  ice.addColorStop(0.55, '#d7ebf6');
  ice.addColorStop(1, '#c9e2f1');
  ctx.fillStyle = ice;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = ctx.createPattern(icePattern, 'repeat');
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.globalAlpha = 1;

  // Free-guard zone tint between hog line and house.
  ctx.fillStyle = 'rgba(38,110,180,0.07)';
  ctx.fillRect(SHEET.hogX, top, teeX - SHEET.houseOuter - SHEET.hogX, bottom - top);

  // House rings: blue twelve-foot, white eight, red four, white button.
  const rings = [
    [SHEET.houseOuter, '#1d6fb8'],
    [SHEET.houseMid, '#f7fbff'],
    [SHEET.houseInner, '#d7263d'],
    [SHEET.button, '#f7fbff'],
  ];
  for (const [r, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(teeX, centreY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,80,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Lines: centre, tee, hog, back, sidelines.
  ctx.strokeStyle = 'rgba(30,80,130,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, centreY);
  ctx.lineTo(right, centreY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(215,38,61,0.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(SHEET.hogX, top + 4);
  ctx.lineTo(SHEET.hogX, bottom - 4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,80,130,0.7)';
  ctx.lineWidth = 3;
  for (const x of [teeX, SHEET.backX]) {
    ctx.beginPath();
    ctx.moveTo(x, top + 4);
    ctx.lineTo(x, bottom - 4);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,80,130,0.8)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', SHEET.hogX, top + 18);
  ctx.fillText('FREE GUARD ZONE', (SHEET.hogX + teeX - SHEET.houseOuter) / 2, top + 18);
  ctx.fillText('BACK LINE', SHEET.backX, top + 18);

  // Hack: two rubber footholds the thrower pushes from.
  ctx.fillStyle = '#233044';
  roundRect(ctx, SHEET.hackX - 26, centreY - 34, 34, 16, 5);
  ctx.fill();
  roundRect(ctx, SHEET.hackX - 26, centreY + 18, 34, 16, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(30,80,130,0.8)';
  ctx.fillText('HACK', SHEET.hackX - 9, centreY - 46);
  ctx.restore();

  ctx.strokeStyle = 'rgba(160,205,235,0.9)';
  ctx.lineWidth = 3;
  roundRect(ctx, left, top, right - left, bottom - top, 14);
  ctx.stroke();
}

export function drawStone(ctx, stone, highlighted) {
  const team = TEAMS[stone.team];
  const r = SHEET.stoneR;
  // Contact shadow sells the granite weight.
  ctx.fillStyle = 'rgba(15,45,75,0.28)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 5, r + 2, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r + 2);
  body.addColorStop(0, '#f2f4f6');
  body.addColorStop(0.55, '#aeb8c0');
  body.addColorStop(1, '#5d6873');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,50,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Granite speckle ring, rotating with the stone.
  ctx.fillStyle = 'rgba(40,52,64,0.5)';
  for (let i = 0; i < 9; i++) {
    const a = stone.angle + (i / 9) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(stone.x + Math.cos(a) * (r - 4), stone.y + Math.sin(a) * (r - 4), 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Coloured handle: a gooseneck arc the skip reads at a glance.
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r - 7.5, stone.angle + 0.5, stone.angle + Math.PI - 0.5);
  ctx.stroke();
  ctx.strokeStyle = team.handle;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r - 7.5, stone.angle + 0.5, stone.angle + Math.PI - 0.5);
  ctx.stroke();
  ctx.fillStyle = team.colour;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (highlighted) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// A top-down sweeper: jacket, head, and a broom working the ice ahead.
export function drawSweeper(ctx, x, y, facing, team, phase, working) {
  const t = TEAMS[team];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(facing);
  ctx.fillStyle = 'rgba(15,45,75,0.25)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 15, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Broom shaft and brush head, scrubbing side to side when sweeping.
  const scrub = working ? Math.sin(phase * 26) * 9 : Math.sin(phase * 3) * 2;
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2, 6);
  ctx.lineTo(30, scrub);
  ctx.stroke();
  ctx.fillStyle = working ? '#ffd94d' : '#c8a24a';
  roundRect(ctx, 28, scrub - 11, 9, 22, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,85,20,0.7)';
  ctx.lineWidth = 1.4;
  for (let i = -8; i <= 8; i += 4) {
    ctx.beginPath();
    ctx.moveTo(30, scrub + i);
    ctx.lineTo(37, scrub + i);
    ctx.stroke();
  }
  // Body and head.
  ctx.fillStyle = t.jacket;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-11, -2, 22, 4);
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(8, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.dark;
  ctx.beginPath();
  ctx.arc(8, 0, 6, Math.PI * 0.7, Math.PI * 1.7);
  ctx.fill();
  ctx.restore();
}

function drawBrushTrail(ctx, trail, time) {
  // Polished streaks the brooms leave behind — the visible sweep path.
  for (const mark of trail) {
    const age = time - mark.at;
    if (age > 2.6) continue;
    const alpha = clamp(0.34 - age * 0.12, 0, 0.34) * mark.strength;
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = 19;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(140,200,240,${alpha * 0.8})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTrajectory(ctx, path, team) {
  if (!path || path.length < 2) return;
  ctx.fillStyle = TEAMS[team].colour;
  path.forEach((point, i) => {
    if (i % 2 !== 0) return;
    ctx.globalAlpha = clamp(0.85 - i / path.length, 0.15, 0.85);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  const end = path[path.length - 1];
  ctx.strokeStyle = TEAMS[team].colour;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(end.x, end.y, SHEET.stoneR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function stonePips(ctx, x, y, thrown, team, active) {
  for (let i = 0; i < 8; i++) {
    const cx = x + i * 19;
    ctx.beginPath();
    ctx.arc(cx, y, 7, 0, Math.PI * 2);
    if (i < thrown) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
    } else {
      ctx.fillStyle = TEAMS[team].colour;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(cx, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (active && i === thrown) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawHammer(ctx, x, y, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.fillStyle = '#8a6a3b';
  ctx.fillRect(-2, -2, 4, 20);
  ctx.fillStyle = colour;
  roundRect(ctx, -10, -11, 20, 10, 3);
  ctx.fill();
  ctx.restore();
}

// Top bar: title, end, hammer, score, per-end board, clocks, stones left.
export function drawHud(ctx, g) {
  ctx.fillStyle = 'rgba(7,18,34,0.94)';
  ctx.fillRect(0, 0, VIEW.width, 84);
  ctx.fillStyle = '#1d6fb8';
  ctx.fillRect(0, 84, VIEW.width, 3);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText('HOUSE & HAMMER', 22, 36);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = '#9fc6e8';
  ctx.fillText('CHAMPIONSHIP CURLING', 23, 56);

  // End and hammer, impossible to miss.
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, 330, 10, 218, 64, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.fillText(`END ${g.end} OF ${g.totalEnds}`, 439, 40);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[g.hammer].light;
  ctx.fillText(`${TEAMS[g.hammer].name} HAS HAMMER`, 452, 63);
  drawHammer(ctx, 362, 52, TEAMS[g.hammer].colour);

  // Score blocks with stones remaining.
  TEAMS.forEach((team, i) => {
    const x = 566 + i * 252;
    const active = g.phase !== 'title' && g.turn === i && (g.phase === 'aim' || g.phase === 'charge' || g.phase === 'slide' || g.phase === 'deliver');
    ctx.fillStyle = active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.07)';
    roundRect(ctx, x, 10, 240, 64, 10);
    ctx.fill();
    ctx.fillStyle = team.colour;
    roundRect(ctx, x, 10, 10, 64, 5);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(team.name, x + 20, 35);
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(g.score[i]), x + 228, 44);
    stonePips(ctx, x + 27, 60, g.thrown[i], i, active);
    if (g.hammer === i) drawHammer(ctx, x + 196, 58, team.colour);
  });

  // Shot clock.
  ctx.textAlign = 'right';
  ctx.fillStyle = g.clock < 10 && g.phase === 'aim' ? '#ff7a8a' : '#cfe6f7';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(formatClock(g.clock), 1258, 34);
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = '#7fa8c9';
  ctx.fillText(g.muted ? 'MUTED · M' : 'SOUND · M', 1258, 54);
}

function drawEndBoard(ctx, g) {
  // Mini per-end scoreboard pinned under the HUD on the left.
  const x = 36;
  const y = 126;
  const cell = 27;
  ctx.fillStyle = 'rgba(7,18,34,0.82)';
  roundRect(ctx, x - 6, y - 6, 64 + g.totalEnds * cell + 12, 58, 8);
  ctx.fill();
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc6e8';
  ctx.fillText('END', x + 26, y + 12);
  for (let e = 0; e < g.totalEnds; e++) {
    ctx.fillStyle = e + 1 === g.end ? '#ffffff' : '#7fa8c9';
    ctx.fillText(String(e + 1), x + 64 + e * cell + cell / 2, y + 12);
  }
  TEAMS.forEach((team, row) => {
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(x + 10, y + 28 + row * 18, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(team.short, x + 20, y + 32 + row * 18);
    ctx.textAlign = 'center';
    for (let e = 0; e < g.totalEnds; e++) {
      const value = g.endScores[e] ? g.endScores[e][row] : null;
      ctx.fillStyle = value > 0 ? team.light : 'rgba(255,255,255,0.35)';
      ctx.fillText(value === null ? '·' : String(value), x + 64 + e * cell + cell / 2, y + 32 + row * 18);
    }
  });
}

function drawPowerMeter(ctx, g) {
  if (g.phase !== 'aim' && g.phase !== 'charge') return;
  const x = 64;
  const y = 438;
  const h = 138;
  ctx.fillStyle = 'rgba(7,18,34,0.82)';
  roundRect(ctx, x - 14, y - 42, 92, h + 98, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.fillText('WEIGHT', x + 32, y - 20);
  const zones = [
    [0.82, 1, '#d7263d', 'PEEL'],
    [0.55, 0.82, '#f28c28', 'HIT'],
    [0.34, 0.55, '#37b24d', 'DRAW'],
    [0.12, 0.34, '#1d6fb8', 'GUARD'],
    [0, 0.12, '#5b7a99', 'HOG'],
  ];
  for (const [lo, hi, colour, label] of zones) {
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x, y + h * (1 - hi), 26, h * (hi - lo));
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#cfe6f7';
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 32, y + h * (1 - (lo + hi) / 2) + 4);
    ctx.textAlign = 'center';
  }
  const level = clamp(g.powerLevel, 0, 1);
  const markerY = y + h * (1 - level);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x - 4, markerY);
  ctx.lineTo(x + 30, markerY - 7);
  ctx.lineTo(x + 30, markerY + 7);
  ctx.closePath();
  ctx.fill();
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[g.turn].light;
  ctx.fillText(g.phase === 'charge' ? 'RELEASE!' : 'HOLD CLICK', x + 32, y + h + 26);
  ctx.fillStyle = '#9fc6e8';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(g.spin > 0 ? 'IN-TURN ↷' : 'OUT-TURN ↶', x + 32, y + h + 44);
}

function drawCommentary(ctx, g) {
  if (!g.message) return;
  ctx.fillStyle = 'rgba(7,18,34,0.88)';
  const width = Math.min(760, 40 + g.message.length * 8.2);
  roundRect(ctx, VIEW.width / 2 - width / 2, 620, width, 34, 17);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,184,230,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(g.message, VIEW.width / 2, 642);
}

function drawShotBanner(ctx, g) {
  if (g.phase !== 'aim' && g.phase !== 'ai-think') return;
  const team = TEAMS[g.turn];
  ctx.fillStyle = 'rgba(7,18,34,0.82)';
  roundRect(ctx, 470, 126, 340, 40, 20);
  ctx.fill();
  ctx.fillStyle = team.colour;
  ctx.beginPath();
  ctx.arc(496, 146, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const who = g.mode === '2p' ? team.name : g.turn === 0 ? 'YOUR SHOT' : `${team.name} SKIP`;
  ctx.fillText(`${who} · STONE ${g.thrown[g.turn] + 1} OF 8`, 652, 152);
}

export function drawGame(ctx, g, time) {
  drawArena(ctx, time);
  drawSheet(ctx);
  drawBrushTrail(ctx, g.trail, time);

  const result = scoreEnd(g.stones);
  const shotId = result.shotStone ? result.shotStone.id : -1;
  const sorted = [...g.stones].filter((s) => !s.removed).sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, stone, stone.id === shotId && g.stones.length > 1);

  // Counting stones get a small ring so the score reads from the screenshots.
  if (result.team !== -1 && g.phase !== 'slide') {
    result.counting.slice(0, result.points).forEach((entry, i) => {
      ctx.fillStyle = TEAMS[entry.stone.team].colour;
      ctx.beginPath();
      ctx.arc(entry.stone.x + 15, entry.stone.y - 15, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), entry.stone.x + 15, entry.stone.y - 11);
    });
  }

  if (g.phase === 'aim' || g.phase === 'charge') {
    drawTrajectory(ctx, g.previewPath, g.turn);
    // The stone waiting in the hack, with its thrower crouched behind it.
    const waiting = { x: SHEET.hackX + 26, y: SHEET.centreY, team: g.turn, angle: g.spin * 0.7 };
    drawSweeper(ctx, SHEET.hackX - 34, SHEET.centreY + 4, 0.15, g.turn, time, false);
    drawStone(ctx, waiting, false);
  }

  // Sweepers chase the running stone.
  if (g.runningStone && !g.runningStone.removed) {
    const s = g.runningStone;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed > 8) {
      const facing = Math.atan2(s.vy, s.vx);
      const ahead = 34;
      const side = 30;
      const px = -Math.sin(facing);
      const py = Math.cos(facing);
      drawSweeper(ctx, s.x + Math.cos(facing) * ahead + px * side, s.y + Math.sin(facing) * ahead + py * side, facing, s.team, time, g.sweeping);
      drawSweeper(ctx, s.x + Math.cos(facing) * (ahead - 16) - px * side, s.y + Math.sin(facing) * (ahead - 16) - py * side, facing, s.team, time + 0.4, g.sweeping);
      if (g.sweeping) {
        ctx.fillStyle = 'rgba(7,18,34,0.85)';
        roundRect(ctx, s.x - 62, s.y - 74, 124, 28, 14);
        ctx.fill();
        ctx.fillStyle = '#ffd94d';
        ctx.font = '900 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SWEEP! SWEEP!', s.x, s.y - 55);
      }
    }
  }

  drawParticles(ctx, g.particles);
  drawHud(ctx, g);
  drawEndBoard(ctx, g);
  drawPowerMeter(ctx, g);
  drawShotBanner(ctx, g);
  drawCommentary(ctx, g);

  // Controls reminder, small but always there for a first-time player.
  if (g.phase === 'aim') {
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(10,35,60,0.78)';
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillText('Aim · hold & release · Q/E · SPACE sweep', 1246, 650);
  }
  if (g.phase === 'slide' && g.runningStone && g.runningStone.team === g.humanTeam) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText('HOLD SPACE / WIGGLE MOUSE TO SWEEP', 1252, 650);
  }
}

export { inHouse };

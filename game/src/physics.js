// Stone physics: ice friction, curl from handle turn, sweeping, collisions,
// hog/back/side lines, the free-guard zone and end scoring.

import { SHEET, PHYSICS, clamp, dist } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1 out-turn, +1 in-turn (sign bends the path)
    angle: Math.random() * Math.PI * 2,
    moving: false,
    delivered: false,
    touchedStone: false,
    swept: 0, // 0..1 how hard this stone is being swept right now
    removed: false,
    bornAt: performance.now(),
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function inHouse(stone) {
  return dist(stone.x, stone.y, SHEET.teeX, SHEET.centreY) <= SHEET.houseOuter + SHEET.stoneR;
}

export function inFreeGuardZone(stone) {
  return (
    !inHouse(stone) &&
    stone.x > SHEET.hogX &&
    stone.x < SHEET.teeX - SHEET.houseOuter &&
    Math.abs(stone.y - SHEET.centreY) < SHEET.houseOuter
  );
}

export function isGuard(stone) {
  return inFreeGuardZone(stone) && Math.abs(stone.y - SHEET.centreY) < 78;
}

// Advance every stone one fixed step. Returns collision events for sound/particles.
export function stepStones(stones, dt, sweepingTeam) {
  const events = [];
  for (const stone of stones) {
    if (stone.removed || !stone.moving) continue;
    const speed = stoneSpeed(stone);
    if (speed <= PHYSICS.stopSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
      continue;
    }
    const swept = sweepingTeam === stone.team ? stone.swept : 0;
    const drag = PHYSICS.friction + (PHYSICS.sweptFriction - PHYSICS.friction) * swept;
    // Curl grows as the stone slows: the classic late break toward the button.
    const lateBreak = clamp(1.25 - speed / 420, 0.25, 1.25);
    const curlAccel = PHYSICS.curl * stone.spin * lateBreak * (1 - 0.55 * swept);
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    // Perpendicular to travel; spin sign picks the bending side.
    stone.vx += (-uy * curlAccel - ux * drag) * dt;
    stone.vy += (ux * curlAccel - uy * drag) * dt;
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * (0.6 + speed / 260);
    if (stoneSpeed(stone) <= PHYSICS.stopSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
    }
  }

  // Equal-mass elastic collisions with a whisper of energy loss.
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = SHEET.stoneR * 2;
      if (d === 0 || d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along < 0) {
        const impulse = (-(1 + PHYSICS.restitution) * along) / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
        a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
        b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
        // A struck stone picks up a little rotation from the contact.
        b.spin = clamp(b.spin + (a.spin - b.spin) * 0.25, -1, 1);
        a.touchedStone = true;
        b.touchedStone = true;
        events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: Math.abs(along) });
      }
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.removed && s.moving);
}

// Remove stones that finished out of play; returns human-readable notes.
export function settleStones(stones, deliveredStone) {
  const notes = [];
  for (const stone of stones) {
    if (stone.removed || stone.moving) continue;
    const sideOut = stone.y < SHEET.top + 6 || stone.y > SHEET.bottom - 6;
    const backOut = stone.x - SHEET.stoneR > SHEET.backX;
    const hogged =
      stone === deliveredStone && !stone.touchedStone && stone.x + SHEET.stoneR < SHEET.hogX;
    if (sideOut || backOut || hogged) {
      stone.removed = true;
      if (stone === deliveredStone) {
        notes.push(hogged ? 'Hogged — it never crossed the hog line.' : 'Through the house and out the back.');
      }
    }
  }
  return notes;
}

// Score an end: the team owning the closest stone counts every stone of
// theirs that beats the opponent's best. Blank ends keep the hammer.
export function scoreEnd(stones) {
  const counting = stones
    .filter((s) => !s.removed && inHouse(s))
    .map((s) => ({ stone: s, d: dist(s.x, s.y, SHEET.teeX, SHEET.centreY) }))
    .sort((a, b) => a.d - b.d);
  if (counting.length === 0) return { team: -1, points: 0, shotStone: null, counting: [] };
  const winner = counting[0].stone.team;
  let points = 0;
  for (const entry of counting) {
    if (entry.stone.team !== winner) break;
    points++;
  }
  return { team: winner, points, shotStone: counting[0].stone, counting };
}

// Who is lying shot right now, and by how much — drives HUD and AI.
export function shotStone(stones) {
  const result = scoreEnd(stones);
  return result.shotStone;
}

// Simulate a delivery without touching the real stones: aim guide + AI brain.
export function simulateShot(stones, team, angle, power, spin, sweeping = 0) {
  const ghost = stones
    .filter((s) => !s.removed)
    .map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));
  const thrown = makeStone(team, SHEET.hackX + 26, SHEET.centreY);
  thrown.vx = Math.cos(angle) * power;
  thrown.vy = Math.sin(angle) * power;
  thrown.spin = spin;
  thrown.moving = true;
  thrown.delivered = true;
  thrown.swept = sweeping;
  ghost.push(thrown);
  const path = [{ x: thrown.x, y: thrown.y }];
  const dt = 1 / 120;
  for (let step = 0; step < 120 * 14 && anyMoving(ghost); step++) {
    stepStones(ghost, dt, sweeping > 0 ? team : -1);
    if (step % 6 === 0) path.push({ x: thrown.x, y: thrown.y });
    if (thrown.y < SHEET.top - 30 || thrown.y > SHEET.bottom + 30 || thrown.x > SHEET.right + 40) break;
  }
  settleStones(ghost, thrown);
  return { stones: ghost, thrown, path };
}

// Position value for one team: shot stone, counters, guards and hammer shape.
export function evaluatePosition(stones, team) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += 3 + result.points * 2.2;
  else if (result.team !== -1) value -= 3 + result.points * 2.2;
  for (const stone of stones) {
    if (stone.removed) continue;
    const d = dist(stone.x, stone.y, SHEET.teeX, SHEET.centreY);
    const sign = stone.team === team ? 1 : -1;
    if (inHouse(stone)) value += sign * clamp(2.4 - d / 90, 0.2, 2.4);
    else if (isGuard(stone)) value += sign * 0.85;
    else if (inFreeGuardZone(stone)) value += sign * 0.35;
  }
  return value;
}

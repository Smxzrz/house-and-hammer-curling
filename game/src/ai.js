// The opposing skip: reads the house, weighs draws, guards, freezes and
// takeouts by simulating each candidate on a cloned sheet, then throws with
// an error sized by the difficulty. No scripted shots — it reacts to the ice.

import { SHEET, PHYSICS, DIFFICULTY, clamp } from './config.js';
import { simulateShot, evaluatePosition, scoreEnd, inHouse, isGuard } from './physics.js';

function angleTo(x, y) {
  return Math.atan2(y - SHEET.centreY, x - (SHEET.hackX + 26));
}

function powerToReach(x) {
  const travel = Math.max(60, x - SHEET.hackX);
  return Math.sqrt(2 * PHYSICS.friction * travel) * 0.998;
}

// Candidate deliveries a human skip would call, as {kind, angle, power, spin, label}.
export function candidateShots(stones, team, stonesLeft) {
  const candidates = [];
  const mine = stones.filter((s) => !s.removed && s.team === team);
  const theirs = stones.filter((s) => !s.removed && s.team !== team);
  const result = scoreEnd(stones);
  const losing = result.team !== -1 && result.team !== team;

  // Draws: button, four-foot edge, and behind the tee for cover.
  for (const [tx, ty, label] of [
    [SHEET.teeX, SHEET.centreY, 'Draw to the button'],
    [SHEET.teeX + 34, SHEET.centreY - 30, 'Draw behind cover'],
    [SHEET.teeX + 18, SHEET.centreY + 44, 'Draw to the four-foot'],
    [SHEET.teeX - 58, SHEET.centreY, 'Draw to the top of the house'],
  ]) {
    for (const spin of [-1, 1]) {
      candidates.push({
        kind: 'draw',
        label,
        angle: angleTo(tx, ty - spin * 46),
        power: powerToReach(tx),
        spin,
      });
    }
  }

  // Guards: centre guard when ahead or setting up, corner guard for a come-around.
  const guardSpots = [
    [SHEET.teeX - SHEET.houseOuter - 74, SHEET.centreY, 'Centre guard'],
    [SHEET.teeX - SHEET.houseOuter - 52, SHEET.centreY - 86, 'Corner guard'],
    [SHEET.teeX - SHEET.houseOuter - 52, SHEET.centreY + 86, 'Corner guard'],
  ];
  for (const [tx, ty, label] of guardSpots) {
    for (const spin of [-1, 1]) {
      candidates.push({
        kind: 'guard',
        label,
        angle: angleTo(tx, ty - spin * 34),
        power: powerToReach(tx),
        spin,
      });
    }
  }

  // Takeouts and freezes on the stones that matter most.
  const targets = [...theirs]
    .filter((s) => inHouse(s) || isGuard(s))
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y - SHEET.centreY) - Math.hypot(b.x - SHEET.teeX, b.y - SHEET.centreY))
    .slice(0, 4);
  for (const target of targets) {
    for (const spin of [-1, 1]) {
      candidates.push({
        kind: 'takeout',
        label: isGuard(target) ? 'Peel the guard' : 'Takeout',
        angle: angleTo(target.x, target.y - spin * 30),
        power: clamp(powerToReach(target.x) + 150, PHYSICS.minPower, PHYSICS.maxPower),
        spin,
      });
      candidates.push({
        kind: 'hit-roll',
        label: 'Hit and roll',
        angle: angleTo(target.x - 8, target.y - spin * 44),
        power: clamp(powerToReach(target.x) + 92, PHYSICS.minPower, PHYSICS.maxPower),
        spin,
      });
    }
    // Freeze onto their shot stone when removing it is not on.
    candidates.push({
      kind: 'freeze',
      label: 'Freeze to shot stone',
      angle: angleTo(target.x - 34, target.y),
      power: powerToReach(target.x - 30),
      spin: target.y > SHEET.centreY ? -1 : 1,
    });
  }

  // With hammer and the last stone, a blank or a deuce shapes the call.
  if (stonesLeft === 1 && result.team === team && result.points === 1) {
    candidates.push({
      kind: 'blank',
      label: 'Blank the end, keep hammer',
      angle: angleTo(SHEET.teeX + 260, SHEET.centreY),
      power: PHYSICS.maxPower,
      spin: 1,
    });
  }
  if (losing && mine.length === 0) {
    candidates.push({
      kind: 'draw',
      label: 'Draw for shot',
      angle: angleTo(SHEET.teeX - 10, SHEET.centreY + 12),
      power: powerToReach(SHEET.teeX),
      spin: -1,
    });
  }
  return candidates;
}

// Pick the best simulated outcome, then blur it by difficulty.
export function planAiShot(stones, team, stonesLeft, difficultyKey, rng = Math.random) {
  const level = DIFFICULTY[difficultyKey] || DIFFICULTY.pro;
  const before = evaluatePosition(stones, team);
  let best = null;
  for (const candidate of candidateShots(stones, team, stonesLeft)) {
    const sim = simulateShot(stones, team, candidate.angle, candidate.power, candidate.spin, level.sweepSkill * 0.6);
    let value = evaluatePosition(sim.stones, team) - before;
    // Small taste bonuses: guards early, aggression late, no hogged stones.
    if (candidate.kind === 'guard' && stonesLeft > 4) value += 0.35;
    if (candidate.kind === 'takeout' && stonesLeft <= 3) value += 0.3;
    if (sim.thrown.removed) value -= 1.6;
    value += rng() * 0.12;
    if (!best || value > best.value) best = { ...candidate, value };
  }
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  return {
    ...best,
    angle: best.angle + gauss() * level.aimError,
    power: clamp(best.power + gauss() * level.powerError, PHYSICS.minPower, PHYSICS.maxPower),
    sweepSkill: level.sweepSkill,
  };
}

// Classify what a finished delivery achieved, for commentary and stats.
export function describeShot(before, after, team) {
  const was = scoreEnd(before);
  const now = scoreEnd(after);
  if (now.team === team && was.team !== team) return 'Steals shot stone';
  if (now.team === team && now.points > was.points) return `Lying ${now.points}`;
  if (now.team !== team && was.team === team) return 'Gives up shot stone';
  const removedTheirs = before.filter(
    (s) => s.team !== team && !s.removed && !after.some((a) => a.id === s.id && !a.removed),
  ).length;
  if (removedTheirs > 0) return removedTheirs > 1 ? 'Double takeout!' : 'Clean takeout';
  return 'Stone in play';
}

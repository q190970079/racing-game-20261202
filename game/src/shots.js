// Screenshot scenes for Midnight GP, staged by driving the real rules forward
// with a deterministic autopilot. The same seed always stages the same frame:
// title (race backdrop), mid (approaching a checkpoint gantry at speed),
// intense (lap-two curve traffic with a live near-miss combo), over (final score).
import { STEP, TRACK_LEN, SEG_LEN } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const LANES = [-0.62, 0, 0.62];

function nearestCars(state, horizon) {
  const found = [];
  for (const car of state.cars) {
    let dz = car.z - state.position;
    if (dz < 0) dz += TRACK_LEN;
    if (dz < horizon) found.push({ car, dz });
  }
  return found.sort((a, b) => a.dz - b.dz);
}

// Survival-first pilot: with a car close ahead it picks the line with the most
// clearance and brakes if boxed in; with room to spare, daring mode lines up a
// skim 0.72 road-widths beside the next car, inside the near-miss band.
export function autopilot(state, daring) {
  const ahead = nearestCars(state, 3400);
  if (ahead.length === 0) {
    return { steer: Math.max(-1, Math.min(1, -state.playerX * 2)), throttle: true, brake: false };
  }
  const nearest = ahead[0];
  let target;
  let brake = false;
  if (nearest.dz < 2600) {
    let bestScore = -Infinity;
    target = state.playerX;
    for (const cand of [-0.9, -0.62, -0.3, 0, 0.3, 0.62, 0.9]) {
      let minGap = 1.2;
      let penalty = 0;
      for (const { car, dz } of ahead) {
        const gap = Math.abs(cand - car.x);
        minGap = Math.min(minGap, gap);
        if (gap < 0.6) penalty += (0.6 - gap) * (1 - dz / 3400) * 10;
      }
      const score = minGap * 2.5 - penalty - Math.abs(cand - state.playerX) * 0.6;
      if (score > bestScore) { bestScore = score; target = cand; }
    }
    brake = nearest.dz < 1400 && Math.abs(nearest.car.x - state.playerX) < 0.6;
  } else if (daring) {
    // Skim line: beside some car ahead, clear of every other car.
    const candidates = new Set([-0.62, 0, 0.62]);
    for (const { car } of ahead) {
      candidates.add(Math.max(-0.95, Math.min(0.95, car.x - 0.72)));
      candidates.add(Math.max(-0.95, Math.min(0.95, car.x + 0.72)));
    }
    let bestScore = -Infinity;
    target = state.playerX;
    for (const cand of candidates) {
      let minGap = Infinity;
      for (const { car, dz } of ahead) {
        if (dz < 2600) minGap = Math.min(minGap, Math.abs(cand - car.x));
      }
      const nearGap = Math.abs(cand - nearest.car.x);
      let score = -Math.abs(cand - state.playerX) * 0.6;
      if (minGap < 0.55) score -= 8;
      else if (nearGap >= 0.55 && nearGap <= 0.88) score += 2.5;
      else score += minGap * 0.4;
      if (score > bestScore) { bestScore = score; target = cand; }
    }
  } else {
    let bestScore = -Infinity;
    target = 0;
    for (const lane of LANES) {
      let score = -Math.abs(lane - state.playerX) * 1.2;
      for (const { car, dz } of ahead) {
        if (Math.abs(lane - car.x) < 0.62) score -= (1 - dz / 3400) * 3;
      }
      if (score > bestScore) { bestScore = score; target = lane; }
    }
  }
  return { steer: Math.max(-1, Math.min(1, (target - state.playerX) * 3.2)), throttle: true, brake };
}

// Reckless pilot for the game-over scene: aims at the nearest car.
function reckless(state) {
  const ahead = nearestCars(state, 4000);
  const target = ahead.length ? ahead[0].car.x : 0;
  return { steer: Math.max(-1, Math.min(1, (target - state.playerX) * 2.6)), throttle: true, brake: false };
}

function drive(world, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps && !world.state.over; i += 1) {
    world.step(STEP, pilot(world.state));
  }
}

export function stageShot(name, world) {
  world.reset();
  const s = world.state;
  if (name === 'mid') {
    // Cruise lap one until the first checkpoint gantry looms ahead at speed.
    for (let i = 0; i < 60 * 90; i += 1) {
      world.step(STEP, autopilot(s, false));
      const segIdx = Math.floor(s.position / SEG_LEN);
      if (s.lap === 1 && segIdx >= 50 && s.speed > 7500) break;
    }
    return { screen: SCREEN_PLAY, best: s.score };
  }
  if (name === 'intense') {
    drive(world, 40, (st) => autopilot(st, false));
    for (let i = 0; i < 60 * 150 && !s.over; i += 1) {
      world.step(STEP, autopilot(s, true));
      const seg = world.segmentAt(s.position);
      const dense = nearestCars(s, 3000).length >= 3;
      if (s.lap >= 2 && s.combo >= 3 && s.speed > 6500 && (seg.curve !== 0 || dense)) break;
    }
    if (s.over) {
      // The daring line crashed out: restage on the safe line to a lap-two
      // curve with traffic in frame — still real gameplay, still intense.
      world.reset();
      for (let i = 0; i < 60 * 180 && !s.over; i += 1) {
        world.step(STEP, autopilot(s, false));
        const seg = world.segmentAt(s.position);
        const dense = nearestCars(s, 3200).length >= 3;
        if (s.lap >= 2 && seg.curve !== 0 && dense && s.speed > 7000) break;
      }
    }
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY, best: s.score };
  }
  if (name === 'over') {
    drive(world, 18, (st) => autopilot(st, true));
    for (let i = 0; i < 60 * 180 && !s.over; i += 1) world.step(STEP, reckless(s));
    if (!s.over) {
      s.timeLeft = Math.min(s.timeLeft, 0.05);
      world.step(STEP, autopilot(s, false));
    }
    return { screen: SCREEN_OVER, best: s.score };
  }
  // title: a few seconds of demo cruising behind the title panel
  for (let i = 0; i < 60 * 7; i += 1) world.step(STEP, { steer: 0, throttle: true, brake: false }, true);
  s.score = 0;
  return { screen: SCREEN_TITLE, best: 0 };
}

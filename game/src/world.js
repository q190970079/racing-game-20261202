// Midnight GP world: a looping segmented night circuit, traffic, and race rules.
// The player laps the circuit against a countdown. Checkpoint gantries add time,
// the chequered finish line completes a lap and adds more, overtakes score, close
// passes build a combo multiplier, and three crashes end the race.
import {
  ACCEL, BRAKE, CAR_HALF, CENTRIFUGAL, CHECKPOINT_BONUS, CHECKPOINTS, COMBO_WINDOW,
  DECEL, LAP_BONUS, MAX_SPEED, NEAR_GAP, NEAR_POINTS, OFFROAD_DRAG, PASS_POINTS,
  SEG_LEN, SEGMENTS, START_LIVES, START_TIME, STEER_RATE, TRACK_LEN,
} from './config.js';
import { lapRandom } from './random.js';

export const EVENT_PASS = 1;
export const EVENT_NEAR = 2;
export const EVENT_CRASH = 4;
export const EVENT_CHECKPOINT = 8;
export const EVENT_LAP = 16;
export const EVENT_OVER = 32;

const CAR_COLORS = ['#ff5d8f', '#ffd166', '#6ee7ff', '#b388ff', '#8dff6e', '#ff9f5a', '#e8ecff'];

function buildTrack() {
  const segments = [];
  const add = (count, curve, y0, y1) => {
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 1 : i / (count - 1);
      segments.push({ curve, y: y0 + (y1 - y0) * t, index: segments.length });
    }
  };
  add(28, 0, 0, 0); // start straight past the finish line
  add(26, 2.2, 0, 260); // rising right sweep
  add(20, 0, 260, 260);
  add(30, -3.4, 260, -140); // falling left hairpin approach
  add(22, 0, -140, -140);
  add(28, 4.1, -140, 320); // hard right climb
  add(18, 0, 320, 320);
  add(30, -2.4, 320, 40); // downhill left
  add(20, 0, 40, 40);
  add(18, 1.6, 40, 0); // gentle right onto the home straight
  while (segments.length < SEGMENTS) add(1, 0, 0, 0);
  return segments.slice(0, SEGMENTS);
}

export function createWorld(seed) {
  const track = buildTrack();
  const state = {
    seed,
    position: 0, // distance along the track this lap, 0..TRACK_LEN
    distance: 0, // total metres travelled this race (world units / 50)
    playerX: 0,
    speed: 0,
    steerVis: 0,
    lap: 1,
    timeLeft: START_TIME,
    lives: START_LIVES,
    score: 0,
    overtakes: 0,
    combo: 0,
    bestCombo: 0,
    comboTimer: 0,
    invuln: 0,
    over: false,
    overReason: '',
    flash: '',
    flashTimer: 0,
    lastGain: 0,
    cars: [],
    gatesHit: new Set(),
  };

  function spawnTraffic(lap) {
    const rng = lapRandom(seed, lap);
    const count = Math.min(16 + lap * 5, 36);
    const cars = [];
    // Reject spawns that would wall the road: no two cars within 1100 units
    // across neighbouring lanes, so a passable gap always exists.
    for (let i = 0; i < count * 4 && cars.length < count; i += 1) {
      const lane = [-0.62, 0, 0.62][Math.floor(rng() * 3)];
      const cand = {
        z: 2400 + rng() * (TRACK_LEN - 4800),
        x: lane + (rng() - 0.5) * 0.16,
        speed: 3000 + rng() * 2600,
        color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
        counted: false,
      };
      const walled = cars.some((car) => Math.abs(car.z - cand.z) < 1100 && Math.abs(car.x - cand.x) < 0.78);
      if (!walled) cars.push(cand);
    }
    cars.sort((a, b) => a.z - b.z);
    state.cars = cars;
  }

  function reset() {
    state.position = 0;
    state.distance = 0;
    state.playerX = 0;
    state.speed = 0;
    state.steerVis = 0;
    state.lap = 1;
    state.timeLeft = START_TIME;
    state.lives = START_LIVES;
    state.score = 0;
    state.overtakes = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.comboTimer = 0;
    state.invuln = 0;
    state.over = false;
    state.overReason = '';
    state.flash = '';
    state.flashTimer = 0;
    state.lastGain = 0;
    state.gatesHit = new Set();
    spawnTraffic(1);
  }

  function segmentAt(z) {
    const idx = Math.floor((((z % TRACK_LEN) + TRACK_LEN) % TRACK_LEN) / SEG_LEN);
    return track[idx];
  }

  function flash(text) {
    state.flash = text;
    state.flashTimer = 2.2;
  }

  function multiplier() {
    return Math.min(1 + Math.floor(state.combo / 3), 5);
  }

  function endRace(reason) {
    state.over = true;
    state.overReason = reason;
    return EVENT_OVER;
  }

  // Advance one fixed step. input: {steer: -1..1, throttle: bool, brake: bool}.
  // demo=true cruises the title-screen backdrop without scoring or timing out.
  function step(dt, input, demo = false) {
    let events = 0;
    const seg = segmentAt(state.position);
    const speedRatio = state.speed / MAX_SPEED;

    if (input.throttle || demo) state.speed += ACCEL * dt * (demo ? 0.55 : 1);
    else state.speed -= DECEL * dt;
    if (input.brake) state.speed -= BRAKE * dt;
    const offroad = Math.abs(state.playerX) > 1;
    if (offroad) state.speed -= OFFROAD_DRAG * dt;
    const lapCap = Math.min(MAX_SPEED, MAX_SPEED * (0.82 + state.lap * 0.06));
    state.speed = Math.max(0, Math.min(demo ? MAX_SPEED * 0.52 : lapCap, state.speed));

    const steer = demo
      ? Math.max(-1, Math.min(1, -state.playerX * 0.85 + Math.sin(state.distance * 0.004) * 0.22))
      : input.steer;
    state.steerVis += (steer - state.steerVis) * Math.min(1, dt * 10);
    state.playerX += steer * STEER_RATE * speedRatio * dt;
    state.playerX -= seg.curve * CENTRIFUGAL * speedRatio * speedRatio * dt * 2.2;
    state.playerX = Math.max(-2.1, Math.min(2.1, state.playerX));

    const prev = state.position;
    state.position += state.speed * dt;
    state.distance += (state.speed * dt) / 50;

    for (const car of state.cars) {
      car.z += car.speed * dt;
      if (car.z >= TRACK_LEN) car.z -= TRACK_LEN;
    }

    if (state.flashTimer > 0) state.flashTimer -= dt;
    if (state.invuln > 0) state.invuln -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (demo) {
      if (state.position >= TRACK_LEN) state.position -= TRACK_LEN;
      return events;
    }

    // Checkpoint gantries: crossing the gate line adds time once per lap.
    for (const gateSeg of CHECKPOINTS) {
      const gateZ = gateSeg * SEG_LEN;
      if (prev < gateZ && state.position >= gateZ && !state.gatesHit.has(gateSeg)) {
        state.gatesHit.add(gateSeg);
        state.timeLeft += CHECKPOINT_BONUS;
        state.lastGain = CHECKPOINT_BONUS;
        flash(`CHECKPOINT +${CHECKPOINT_BONUS}s`);
        events |= EVENT_CHECKPOINT;
      }
    }

    // Finish line: wrapping the track completes the lap.
    if (state.position >= TRACK_LEN) {
      state.position -= TRACK_LEN;
      state.lap += 1;
      state.timeLeft += LAP_BONUS;
      state.lastGain = LAP_BONUS;
      state.gatesHit = new Set();
      spawnTraffic(state.lap);
      flash(`LAP ${state.lap}  +${LAP_BONUS}s`);
      events |= EVENT_LAP;
    }

    // Traffic encounters: a car is judged when the player draws level with it.
    const pz = state.position;
    for (const car of state.cars) {
      let dz = car.z - pz;
      if (dz < -TRACK_LEN / 2) dz += TRACK_LEN;
      if (dz > TRACK_LEN / 2) dz -= TRACK_LEN;
      if (car.counted) {
        if (dz > 900) car.counted = false; // lapped traffic can be met again
        continue;
      }
      if (dz <= 0 && dz > -420) {
        car.counted = true;
        const gap = Math.abs(state.playerX - car.x);
        if (gap < CAR_HALF * 2 && state.speed > car.speed * 0.6) {
          if (state.invuln <= 0) {
            state.lives -= 1;
            state.combo = 0;
            state.comboTimer = 0;
            state.speed *= 0.22;
            state.invuln = 2;
            flash(state.lives > 0 ? `CRASH! ${state.lives} ${state.lives === 1 ? 'LIFE' : 'LIVES'} LEFT` : 'CRASH!');
            events |= EVENT_CRASH;
            if (state.lives <= 0) return events | endRace('Three crashes ended the race.');
          }
        } else if (state.speed > car.speed) {
          state.overtakes += 1;
          const mult = multiplier();
          if (gap < NEAR_GAP) {
            state.combo += 1;
            state.bestCombo = Math.max(state.bestCombo, state.combo);
            state.comboTimer = COMBO_WINDOW;
            const gain = (PASS_POINTS + NEAR_POINTS) * multiplier();
            state.score += gain;
            state.lastGain = gain;
            flash(`NEAR MISS +${gain}`);
            events |= EVENT_NEAR | EVENT_PASS;
          } else {
            const gain = PASS_POINTS * mult;
            state.score += gain;
            state.lastGain = gain;
            events |= EVENT_PASS;
          }
        }
      }
    }

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      return events | endRace('The clock ran out.');
    }
    return events;
  }

  reset();
  return { state, track, reset, step, segmentAt, multiplier };
}

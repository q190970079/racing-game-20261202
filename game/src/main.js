// Midnight GP boot and main loop. Fixed-step simulation, canvas rendering,
// title / play / pause / game-over screens, best-score persistence, and the
// ?shot=title|mid|intense|over scenes used for screenshots. A small test hook
// (window.__game) lets automated playtests drive the real rules and read state.
import { BEST_KEY, STEP, speedKmh } from './config.js';
import { createWorld, EVENT_CHECKPOINT, EVENT_CRASH, EVENT_LAP, EVENT_NEAR, EVENT_OVER, EVENT_PASS } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}

function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private window: best lasts this visit */ }
}

function snapshot(screen) {
  const s = world.state;
  return {
    screen,
    score: s.score,
    speed: Math.round(s.speed),
    speedKmh: speedKmh(s.speed),
    lap: s.lap,
    timeLeft: Math.round(s.timeLeft * 10) / 10,
    lives: s.lives,
    overtakes: s.overtakes,
    combo: s.combo,
    bestCombo: s.bestCombo,
    playerX: Math.round(s.playerX * 1000) / 1000,
    position: Math.round(s.position),
    distance: Math.round(s.distance),
    over: s.over,
    gatesHit: [...s.gatesHit],
    nearest: (() => {
      let best = null;
      for (const car of s.cars) {
        let dz = car.z - s.position;
        if (dz < 0) dz += 48000;
        if (best === null || dz < best.dz) best = { x: Math.round(car.x * 1000) / 1000, dz: Math.round(dz) };
      }
      return best;
    })(),
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  const paint = () => {
    renderer.draw(world, scene.screen, scene.best, 4200);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  window.__game = { snapshot: () => snapshot(scene.screen) };
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  const announce = (message) => { status.textContent = message; };

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Racing. Clear checkpoints for time.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) { best = world.state.score; saveBest(best); }
    announce(`Race over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
    else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Racing.'); }
  }

  function stepOnce() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { steer: 0, throttle: true, brake: false }, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input.read());
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_CRASH) announce(`Crash. ${world.state.lives} lives left.`);
    else if (events & EVENT_LAP) announce(`Lap ${world.state.lap}.`);
    else if (events & EVENT_CHECKPOINT) announce('Checkpoint. Time added.');
    else if (events & EVENT_NEAR) announce('Near miss bonus.');
    else if (events & EVENT_PASS) announce(`Overtake. Score ${world.state.score}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      stepOnce();
      accumulator -= STEP;
    }
    renderer.draw(world, screen, best, now);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
  });

  // Playtest hook: drive the real simulation with scripted inputs.
  window.__game = {
    snapshot: () => snapshot(screen),
    start: () => startGame(),
    drive: (seconds, script) => {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      const steps = Math.floor(seconds / STEP);
      let events = 0;
      for (let i = 0; i < steps; i += 1) {
        const s = world.state;
        const inputNow = typeof script === 'function'
          ? script(snapshot(screen), i)
          : { steer: 0, throttle: true, brake: false };
        events |= world.step(STEP, inputNow);
        if (s.over) { endGame(); break; }
      }
      renderer.draw(world, screen, best, performance.now());
      return { events, ...snapshot(screen) };
    },
  };

  announce('Midnight GP. Press Enter or tap to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// Keyboard and touch input for Midnight GP.
// Held keys drive steering and pedals; discrete presses become actions
// (confirm starts or restarts, pause toggles the pause screen).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let touchSteer = 0;
  let touchThrottle = false;

  const STEER_LEFT = ['ArrowLeft', 'KeyA'];
  const STEER_RIGHT = ['ArrowRight', 'KeyD'];
  const THROTTLE = ['ArrowUp', 'KeyW', 'Space'];
  const BRAKE = ['ArrowDown', 'KeyS'];

  window.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) {
      if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
      if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    }
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    touchSteer = x < 0.42 ? -1 : x > 0.58 ? 1 : 0;
    touchThrottle = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!touchThrottle) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    touchSteer = x < 0.42 ? -1 : x > 0.58 ? 1 : 0;
  });
  const release = () => { touchSteer = 0; touchThrottle = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  function read() {
    let steer = touchSteer;
    if (STEER_LEFT.some((code) => held.has(code))) steer -= 1;
    if (STEER_RIGHT.some((code) => held.has(code))) steer += 1;
    return {
      steer: Math.max(-1, Math.min(1, steer)),
      throttle: touchThrottle || THROTTLE.some((code) => held.has(code)),
      brake: BRAKE.some((code) => held.has(code)),
    };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { read, takeActions };
}

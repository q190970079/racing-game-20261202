// Midnight GP renderer: segmented pseudo-3D road at night, vector cars, canvas HUD.
// Every gameplay frame shows the track, the player car, lap and speed readouts,
// and the checkpoint or finish line the race is timed by.
import {
  CAM_DEPTH, CAM_HEIGHT, CHECKPOINTS, DRAW_DIST, PLAYER_Z, SEG_LEN, SEGMENTS,
  TRACK_LEN, speedKmh,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const W = 1280;
const H = 720;
const ROAD_W = 2100;

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function project(p, camX, camY, camZ) {
  const dz = Math.max(1, p.z - camZ);
  const scale = CAM_DEPTH / dz;
  return {
    scale,
    x: Math.round(W / 2 + scale * (p.x - camX) * (W / 2)),
    y: Math.round(H / 2 - scale * (p.y - camY) * (H / 2)),
    w: Math.round(scale * ROAD_W * (W / 2)),
  };
}

function drawCar(ctx, cx, cy, w, color, isPlayer, steerVis, blink) {
  const h = w * 0.52;
  ctx.save();
  ctx.translate(cx, cy);
  if (isPlayer) ctx.rotate(steerVis * 0.045);
  if (blink) ctx.globalAlpha = 0.45;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.42, w * 0.52, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  // body
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, color);
  grad.addColorStop(1, '#14142a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h * 0.34);
  ctx.lineTo(-w * 0.46, -h * 0.08);
  ctx.lineTo(-w * 0.3, -h * 0.3);
  ctx.lineTo(w * 0.3, -h * 0.3);
  ctx.lineTo(w * 0.46, -h * 0.08);
  ctx.lineTo(w / 2, h * 0.34);
  ctx.quadraticCurveTo(0, h * 0.48, -w / 2, h * 0.34);
  ctx.fill();
  // cabin
  ctx.fillStyle = '#0b1026';
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.28);
  ctx.lineTo(-w * 0.2, -h * 0.52);
  ctx.lineTo(w * 0.2, -h * 0.52);
  ctx.lineTo(w * 0.3, -h * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(140,220,255,0.5)';
  ctx.fillRect(-w * 0.18, -h * 0.48, w * 0.36, h * 0.12);
  // spoiler
  ctx.fillStyle = '#10101f';
  ctx.fillRect(-w * 0.5, -h * 0.34, w, h * 0.09);
  ctx.fillRect(-w * 0.42, -h * 0.26, w * 0.07, h * 0.16);
  ctx.fillRect(w * 0.35, -h * 0.26, w * 0.07, h * 0.16);
  // taillight bar
  ctx.shadowColor = '#ff2d55';
  ctx.shadowBlur = w * 0.08;
  ctx.fillStyle = '#ff2d55';
  ctx.fillRect(-w * 0.44, h * 0.08, w * 0.88, Math.max(2, h * 0.1));
  ctx.shadowBlur = 0;
  // wheels
  ctx.fillStyle = '#05050d';
  ctx.fillRect(-w * 0.52, h * 0.18, w * 0.12, h * 0.26);
  ctx.fillRect(w * 0.4, h * 0.18, w * 0.12, h * 0.26);
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = [];
  let starSeed = 987654321;
  const rand = () => { starSeed = (Math.imul(starSeed, 1103515245) + 12345) >>> 0; return starSeed / 4294967296; };
  for (let i = 0; i < 150; i += 1) stars.push({ x: rand() * W, y: rand() * 300, r: rand() * 1.6 + 0.4, tw: rand() * Math.PI * 2 });

  function drawSky(skyShift, timeMs) {
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.55);
    grad.addColorStop(0, '#05051a');
    grad.addColorStop(0.55, '#141038');
    grad.addColorStop(1, '#3a1450');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f4f6ff';
    for (const s of stars) {
      const x = ((s.x - skyShift * 0.35) % W + W) % W;
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(timeMs / 700 + s.tw);
      ctx.beginPath();
      ctx.arc(x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // moon
    ctx.fillStyle = '#eef1ff';
    ctx.beginPath();
    ctx.arc(W - 190 - skyShift * 0.12, 92, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#141038';
    ctx.beginPath();
    ctx.arc(W - 176 - skyShift * 0.12, 84, 29, 0, Math.PI * 2);
    ctx.fill();
    // skyline silhouette
    ctx.fillStyle = '#0a0a24';
    const base = H * 0.52;
    for (let i = 0; i < 26; i += 1) {
      const bw = 46 + ((i * 53) % 40);
      const bh = 40 + ((i * 97) % 120);
      const x = ((i * 71 - skyShift * 0.8) % (W + 120) + W + 120) % (W + 120) - 60;
      ctx.fillRect(x, base - bh, bw, bh);
      ctx.fillStyle = 'rgba(255,214,120,0.75)';
      for (let wy = 0; wy < 3; wy += 1) {
        if ((i + wy) % 2 === 0) ctx.fillRect(x + 8 + wy * 12, base - bh + 12 + wy * 18, 5, 7);
      }
      ctx.fillStyle = '#0a0a24';
    }
  }

  function drawRoad(world, timeMs) {
    const s = world.state;
    const baseSeg = Math.floor(s.position / SEG_LEN);
    const basePct = (s.position % SEG_LEN) / SEG_LEN;
    const playerSeg = world.track[(baseSeg + Math.floor(PLAYER_Z / SEG_LEN)) % SEGMENTS];
    const playerPct = ((s.position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
    const playerY = playerSeg.y + (world.track[(playerSeg.index + 1) % SEGMENTS].y - playerSeg.y) * playerPct;
    const camY = playerY + CAM_HEIGHT;
    const camZ = s.position;
    const camX = s.playerX * ROAD_W;

    let maxY = H;
    let x = 0;
    let dx = -(playerSeg.curve * basePct);
    const drawn = [];

    for (let n = 0; n < DRAW_DIST; n += 1) {
      const seg = world.track[(baseSeg + n) % SEGMENTS];
      const looped = seg.index < baseSeg;
      const segZ = seg.index * SEG_LEN + (looped ? TRACK_LEN : 0);
      const next = world.track[(seg.index + 1) % SEGMENTS];
      const p1 = project({ x: 0, y: seg.y, z: segZ }, camX - x, camY, camZ);
      const p2 = project({ x: 0, y: next.y, z: segZ + SEG_LEN }, camX - x - dx, camY, camZ);
      x += dx;
      dx += seg.curve;
      if (p1.y >= maxY || p2.y >= p1.y) continue;
      const band = Math.floor(seg.index / 3) % 2 === 0;
      const ground = band ? '#0d2b2e' : '#0a2226';
      const rumble = band ? '#ff2d95' : '#22d3ee';
      const road = band ? '#23233d' : '#1d1d33';
      ctx.fillStyle = ground;
      ctx.fillRect(0, p2.y, W, p1.y - p2.y);
      const r1 = p1.w * 0.14;
      const r2 = p2.w * 0.14;
      polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
      polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
      polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);
      // lane lines
      const lw1 = Math.max(1, p1.w * 0.012);
      const lw2 = Math.max(1, p2.w * 0.012);
      for (const lane of [-1 / 3, 1 / 3]) {
        polygon(ctx, p1.x + p1.w * lane - lw1, p1.y, p1.x + p1.w * lane + lw1, p1.y,
          p2.x + p2.w * lane + lw2, p2.y, p2.x + p2.w * lane - lw2, p2.y, 'rgba(220,235,255,0.55)');
      }
      // finish line: chequered band across segment 0
      if (seg.index === 0) {
        const cols = 10;
        for (let c = 0; c < cols; c += 1) {
          const fx1 = p1.x - p1.w + (2 * p1.w * c) / cols;
          const fx2 = p1.x - p1.w + (2 * p1.w * (c + 1)) / cols;
          const gx1 = p2.x - p2.w + (2 * p2.w * c) / cols;
          const gx2 = p2.x - p2.w + (2 * p2.w * (c + 1)) / cols;
          polygon(ctx, fx1, p1.y, fx2, p1.y, gx2, p2.y, gx1, p2.y, c % 2 ? '#0b0b18' : '#f5f7ff');
        }
      }
      // checkpoint line across the road
      if (CHECKPOINTS.includes(seg.index)) {
        polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, '#ffd166');
      }
      drawn.push({ seg, p1, p2, segZ });
      maxY = p1.y;
    }

    // roadside poles, gantries and traffic, far to near
    for (let i = drawn.length - 1; i >= 0; i -= 1) {
      const { seg, p1 } = drawn[i];
      if (seg.index % 6 === 0) {
        const side = Math.floor(seg.index / 6) % 2 === 0 ? -1 : 1;
        const px = p1.x + side * p1.w * 1.45;
        const ph = p1.w * 0.55;
        ctx.fillStyle = '#1b1b33';
        ctx.fillRect(px - Math.max(1, p1.w * 0.02), p1.y - ph, Math.max(2, p1.w * 0.04), ph);
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#a5f3fc';
        ctx.beginPath();
        ctx.arc(px, p1.y - ph, Math.max(2, p1.w * 0.05), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      if (CHECKPOINTS.includes(seg.index) || seg.index === 0) {
        const isFinish = seg.index === 0;
        const postH = p1.w * 0.85;
        const bannerH = Math.max(10, p1.w * 0.22);
        // Too close: the banner is overhead out of frame; the road line still marks the gate.
        if (p1.y - postH - bannerH >= 4) {
          const postW = Math.max(3, p1.w * 0.07);
          ctx.fillStyle = '#15152e';
          ctx.fillRect(p1.x - p1.w * 1.12 - postW / 2, p1.y - postH, postW, postH);
          ctx.fillRect(p1.x + p1.w * 1.12 - postW / 2, p1.y - postH, postW, postH);
          ctx.fillStyle = isFinish ? '#f5f7ff' : '#ffd166';
          ctx.fillRect(p1.x - p1.w * 1.12, p1.y - postH - bannerH, p1.w * 2.24, bannerH);
          ctx.fillStyle = '#10101f';
          ctx.font = `700 ${Math.max(9, bannerH * 0.62)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isFinish ? 'FINISH' : 'CHECKPOINT', p1.x, p1.y - postH - bannerH / 2);
        }
      }
      for (const car of s.cars) {
        let dz = car.z - s.position;
        if (dz < 0) dz += TRACK_LEN;
        if (Math.floor(dz / SEG_LEN) !== i) continue;
        const pct = (dz % SEG_LEN) / SEG_LEN;
        const cx = p1.x + (p1.w * car.x) + pct * 0;
        const scaleW = p1.w * 0.62;
        if (scaleW < 6) continue;
        drawCar(ctx, cx, p1.y - scaleW * 0.16, scaleW, car.color, false, 0, false);
      }
    }

    // player car with headlight glow
    const bounce = Math.sin(timeMs / 55) * (s.speed / 12500) * 2.2;
    const px = W / 2 + s.steerVis * 26;
    const py = H - 118 + bounce;
    const glow = ctx.createRadialGradient(px, py - 40, 10, px, py - 40, 340);
    glow.addColorStop(0, 'rgba(255,240,190,0.20)');
    glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 340, py - 380, 680, 380);
    drawCar(ctx, px, py, 300, '#22d3ee', true, s.steerVis, s.invuln > 0 && Math.floor(timeMs / 120) % 2 === 0);
    return playerSeg.curve;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,8,24,0.62)';
    ctx.strokeStyle = 'rgba(110,231,255,0.35)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
  }

  function drawHud(world, timeMs, screen) {
    const s = world.state;
    ctx.textBaseline = 'middle';
    // score panel
    panel(18, 16, 300, 86);
    ctx.fillStyle = '#8be9ff';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE', 36, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px system-ui, sans-serif';
    ctx.fillText(String(s.score).padStart(6, '0'), 34, 74);
    if (s.combo > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(`COMBO x${world.multiplier()}  (${s.combo})`, 190, 40);
    }
    // lap + checkpoint progress
    panel(440, 16, 400, 86);
    ctx.fillStyle = '#8be9ff';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`LAP ${s.lap}`, W / 2, 38);
    const lapPct = s.position / TRACK_LEN;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(470, 58, 340, 12);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(470, 58, 340 * lapPct, 12);
    for (const gate of CHECKPOINTS) {
      const gx = 470 + 340 * ((gate * SEG_LEN) / TRACK_LEN);
      ctx.fillStyle = s.gatesHit.has(gate) ? '#8dff6e' : '#ffd166';
      ctx.fillRect(gx - 2, 54, 4, 20);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('FINISH', 470 + 340, 86);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('CHECKPOINTS', W / 2, 86);
    // time + lives
    panel(962, 16, 300, 86);
    ctx.fillStyle = '#8be9ff';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('TIME', 1244, 38);
    const urgent = s.timeLeft < 10 && Math.floor(timeMs / 300) % 2 === 0;
    ctx.fillStyle = urgent ? '#ff5d5d' : '#ffffff';
    ctx.font = '800 36px system-ui, sans-serif';
    ctx.fillText(`${Math.ceil(s.timeLeft)}s`, 1244, 74);
    ctx.fillStyle = '#ff5d8f';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LIVES ' + '●'.repeat(Math.max(0, s.lives)) + '○'.repeat(Math.max(0, 3 - s.lives)), 980, 74);
    // speedometer
    panel(1030, 586, 232, 118);
    ctx.fillStyle = '#8be9ff';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('SPEED km/h', 1244, 608);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(String(speedKmh(s.speed)), 1244, 650);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(1048, 680, 196, 10);
    ctx.fillStyle = '#ff2d95';
    ctx.fillRect(1048, 680, 196 * (s.speed / 12500), 10);
    // distance + overtakes
    panel(18, 620, 300, 84);
    ctx.fillStyle = '#8be9ff';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DISTANCE', 36, 642);
    ctx.fillText('OVERTAKES', 190, 642);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText(`${Math.round(s.distance)}m`, 36, 676);
    ctx.fillText(String(s.overtakes), 190, 676);
    // centre flash (race events only; title and game-over screens stay clean)
    if (screen === SCREEN_PLAY && s.flashTimer > 0 && s.flash) {
      ctx.globalAlpha = Math.min(1, s.flashTimer);
      ctx.fillStyle = '#ffd166';
      ctx.font = '800 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 10;
      ctx.fillText(s.flash, W / 2, 170);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }

  function drawTitle(best) {
    ctx.fillStyle = 'rgba(4,4,18,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#eafcff';
    ctx.font = '900 96px system-ui, sans-serif';
    ctx.fillText('MIDNIGHT GP', W / 2, 240);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('Neon night racing against the clock', W / 2, 296);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('Steer: Left / Right or A / D      Accelerate: Up / W      Brake: Down / S', W / 2, 372);
    ctx.fillText('Overtake traffic for points. Near misses build your combo multiplier.', W / 2, 410);
    ctx.fillText('Clear CHECKPOINT gantries for +8s. Cross FINISH to complete the lap for +12s.', W / 2, 448);
    ctx.fillText('Three crashes or an empty clock ends the race.', W / 2, 486);
    ctx.fillStyle = '#8dff6e';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('Press ENTER or tap to race', W / 2, 560);
    if (best > 0) {
      ctx.fillStyle = '#c9d4ff';
      ctx.font = '600 20px system-ui, sans-serif';
      ctx.fillText(`Best score ${best}`, W / 2, 600);
    }
  }

  function drawOver(world, best) {
    const s = world.state;
    ctx.fillStyle = 'rgba(4,4,18,0.58)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5d8f';
    ctx.font = '900 72px system-ui, sans-serif';
    ctx.fillText('RACE OVER', W / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText(s.overReason, W / 2, 240);
    ctx.fillStyle = '#8be9ff';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('FINAL SCORE', W / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText(String(s.score), W / 2, 362);
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = '#eafcff';
    ctx.fillText(`Laps ${s.lap}      Distance ${Math.round(s.distance)}m      Overtakes ${s.overtakes}      Best combo ${s.bestCombo}`, W / 2, 448);
    ctx.fillStyle = '#c9d4ff';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(`Best score ${Math.max(best, s.score)}`, W / 2, 492);
    ctx.fillStyle = '#8dff6e';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText('Press ENTER or tap to race again', W / 2, 566);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4,4,18,0.5)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, 340);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('Press P or ENTER to resume', W / 2, 396);
  }

  function draw(world, screen, best, timeMs) {
    const seg = world.segmentAt(world.state.position);
    drawSky(world.state.distance * 2 + seg.curve * 40, timeMs);
    drawRoad(world, timeMs);
    drawHud(world, timeMs, screen);
    if (screen === SCREEN_TITLE) drawTitle(best);
    else if (screen === SCREEN_OVER) drawOver(world, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw };
}

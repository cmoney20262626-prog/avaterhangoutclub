import type { VideoItem, VideoVisualTheme } from '../../shared/types';

/**
 * Renders 60fps procedural motion-graphics short-form videos onto a 2D canvas.
 * Used identically for both the 9:16 Virtual Smartphone feed and 16:9 3D Billboards/TVs.
 */
export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  video: VideoItem,
  timeSec: number,
  isPlaying: boolean,
): void {
  const t = isPlaying ? timeSec % video.durationSec : 0;
  const beat = (timeSec * 2) % 1;
  const pulse = Math.pow(1 - beat, 2.5);

  ctx.save();

  switch (video.theme) {
    case 'midnight_drift':
      drawMidnightDrift(ctx, width, height, timeSec, pulse, video);
      break;
    case 'plaza_shuffle':
      drawPlazaShuffle(ctx, width, height, timeSec, pulse, video);
      break;
    case 'espresso_pour':
      drawEspressoPour(ctx, width, height, timeSec, pulse, video);
      break;
    case 'rooftop_skyline':
      drawRooftopSkyline(ctx, width, height, timeSec, pulse, video);
      break;
    case 'skate_prism':
      drawSkatePrism(ctx, width, height, timeSec, pulse, video);
      break;
    case 'rain_lofi':
    default:
      drawRainLofi(ctx, width, height, timeSec, pulse, video);
      break;
  }

  // Subtle progress bar along the bottom edge for 3D screens
  const progress = Math.min(1, Math.max(0, t / Math.max(1, video.durationSec)));
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, height - 4, width, 4);
  ctx.fillStyle = video.accentHex;
  ctx.fillRect(0, height - 4, width * progress, 4);

  ctx.restore();
}

function drawMidnightDrift(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  pulse: number,
  video: VideoItem,
) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#070b1a');
  grad.addColorStop(0.5, '#171236');
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const horizonY = h * 0.48;
  const cx = w * 0.5;

  // Retro sun
  const sunR = Math.min(w, h) * (0.16 + pulse * 0.015);
  const sunGrad = ctx.createLinearGradient(0, horizonY - sunR, 0, horizonY + sunR * 0.4);
  sunGrad.addColorStop(0, video.secondaryHex);
  sunGrad.addColorStop(1, '#ec4899');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(cx, horizonY - sunR * 0.25, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal scan slices over sun
  ctx.fillStyle = '#141030';
  for (let i = 0; i < 5; i++) {
    const sy = horizonY - sunR * 0.1 + i * (sunR * 0.17);
    ctx.fillRect(cx - sunR - 4, sy, sunR * 2 + 8, 2 + i * 1.1);
  }

  // Skyline silhouette
  ctx.fillStyle = '#090d1c';
  const bars = 14;
  for (let i = 0; i < bars; i++) {
    const bw = w / bars;
    const bh = (0.06 + ((Math.sin(i * 2.1) + 1) * 0.5) * 0.14) * h;
    ctx.fillRect(i * bw, horizonY - bh, bw + 1, bh);
  }

  // Perspective grid highway
  ctx.strokeStyle = video.accentHex;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.65;
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * (w * 0.03), horizonY);
    ctx.lineTo(cx + i * (w * 0.22), h);
    ctx.stroke();
  }

  const speed = (time * 1.6) % 1;
  for (let i = 0; i < 10; i++) {
    const p = ((i / 10) + speed * 0.1) % 1;
    const y = horizonY + Math.pow(p, 2.2) * (h - horizonY);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Audio equalizer arcs
  const eqBars = 18;
  const barW = (w * 0.7) / eqBars;
  const startX = w * 0.15;
  for (let i = 0; i < eqBars; i++) {
    const amp = 0.3 + 0.7 * Math.abs(Math.sin(time * 5 + i * 0.6)) * (0.6 + pulse * 0.4);
    const bh = amp * h * 0.09;
    ctx.fillStyle = i % 2 === 0 ? video.accentHex : video.secondaryHex;
    ctx.fillRect(startX + i * barW + 2, h * 0.88 - bh, barW - 4, bh);
  }
}

function drawPlazaShuffle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  pulse: number,
  video: VideoItem,
) {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.4, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  bg.addColorStop(0, '#1e1b4b');
  bg.addColorStop(1, '#09090b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.55;

  // Expanding beat rings on floor
  for (let i = 0; i < 4; i++) {
    const prog = (time * 0.7 + i * 0.25) % 1;
    ctx.strokeStyle = i % 2 === 0 ? video.accentHex : video.secondaryHex;
    ctx.globalAlpha = (1 - prog) * 0.65;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.18, prog * w * 0.45, prog * h * 0.12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Spotlight beams
  ctx.save();
  ctx.globalAlpha = 0.16 + pulse * 0.12;
  ctx.fillStyle = video.secondaryHex;
  ctx.beginPath();
  ctx.moveTo(w * 0.2, 0);
  ctx.lineTo(cx - w * 0.18, cy + h * 0.2);
  ctx.lineTo(cx + w * 0.18, cy + h * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Articulated dancing silhouette
  const bounce = Math.abs(Math.sin(time * 6)) * h * 0.025;
  const sway = Math.sin(time * 3) * w * 0.04;
  const px = cx + sway;
  const py = cy - bounce;
  const scale = Math.min(w, h) * 0.0026;

  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = video.accentHex;
  ctx.lineCap = 'round';
  ctx.lineWidth = 10 * scale;

  // Head
  ctx.beginPath();
  ctx.arc(px, py - 58 * scale, 16 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Torso
  ctx.beginPath();
  ctx.moveTo(px, py - 40 * scale);
  ctx.lineTo(px - sway * 0.3, py + 15 * scale);
  ctx.stroke();

  // Arms
  const armWave = Math.sin(time * 6) * 28 * scale;
  ctx.beginPath();
  ctx.moveTo(px - 2 * scale, py - 32 * scale);
  ctx.lineTo(px - 36 * scale, py - 18 * scale + armWave);
  ctx.moveTo(px + 2 * scale, py - 32 * scale);
  ctx.lineTo(px + 36 * scale, py - 18 * scale - armWave);
  ctx.stroke();

  // Legs shuffling
  const legSwing = Math.cos(time * 6) * 24 * scale;
  ctx.beginPath();
  ctx.moveTo(px - sway * 0.3, py + 15 * scale);
  ctx.lineTo(px - 18 * scale + legSwing, py + 62 * scale);
  ctx.moveTo(px - sway * 0.3, py + 15 * scale);
  ctx.lineTo(px + 18 * scale - legSwing, py + 62 * scale);
  ctx.stroke();
}

function drawEspressoPour(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  pulse: number,
  video: VideoItem,
) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#27150a');
  bg.addColorStop(0.6, '#432210');
  bg.addColorStop(1, '#180c06');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;
  const cupR = Math.min(w, h) * 0.25;

  // Saucer
  ctx.fillStyle = '#e7e5e4';
  ctx.beginPath();
  ctx.arc(cx, cy, cupR * 1.24, 0, Math.PI * 2);
  ctx.fill();

  // Cup rim
  ctx.fillStyle = '#fafaf9';
  ctx.beginPath();
  ctx.arc(cx, cy, cupR, 0, Math.PI * 2);
  ctx.fill();

  // Espresso crema
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.arc(cx, cy, cupR * 0.88, 0, Math.PI * 2);
  ctx.fill();

  // Animated latte art petals
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(time * 0.8) * 0.12);
  ctx.fillStyle = '#fef3c7';
  const petals = 6;
  for (let i = 0; i < petals; i++) {
    const offset = (i - petals / 2) * (cupR * 0.18);
    const r = cupR * (0.28 - Math.abs(i - 2.5) * 0.04) * (0.95 + pulse * 0.06);
    ctx.beginPath();
    ctx.ellipse(0, offset, r * 1.4, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Floating steam ribbons
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.28)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let s = -1; s <= 1; s++) {
    ctx.beginPath();
    for (let y = 0; y < 80; y += 6) {
      const sy = cy - cupR * 0.7 - y * (h / 450);
      const sx = cx + s * (cupR * 0.42) + Math.sin(time * 2.5 + y * 0.08 + s) * 12;
      if (y === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  ctx.fillStyle = video.secondaryHex;
  ctx.font = `600 ${Math.round(Math.min(w, h) * 0.04)}px "Outfit", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('ROAST & REVERB', cx, h * 0.16);
}

function drawRooftopSkyline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  pulse: number,
  video: VideoItem,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#3b0764');
  sky.addColorStop(0.45, '#be185d');
  sky.addColorStop(0.78, '#f59e0b');
  sky.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sunY = h * 0.56 + Math.sin(time * 0.6) * h * 0.02;
  ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
  ctx.beginPath();
  ctx.arc(w * 0.5, sunY, Math.min(w, h) * (0.14 + pulse * 0.01), 0, Math.PI * 2);
  ctx.fill();

  // Layered skyline silhouettes
  const count = 16;
  const bw = w / count;
  for (let i = 0; i < count; i++) {
    const bh = h * (0.16 + ((Math.cos(i * 1.7) + 1) * 0.5) * 0.24);
    ctx.fillStyle = i % 2 === 0 ? '#111827' : '#1e1b4b';
    ctx.fillRect(i * bw, h - bh, bw + 1, bh);

    // Lit windows
    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    for (let wy = h - bh + 10; wy < h - 16; wy += 16) {
      for (let wx = i * bw + 6; wx < (i + 1) * bw - 8; wx += 10) {
        if ((i + wy + wx) % 3 !== 0) {
          ctx.fillRect(wx, wy, 4, 7);
        }
      }
    }
  }

  // String light bokeh along top
  for (let i = 0; i < 9; i++) {
    const bx = (w / 10) * (i + 1);
    const by = h * 0.14 + Math.sin((i / 8) * Math.PI) * h * 0.06;
    ctx.fillStyle = i % 2 === 0 ? '#fde047' : video.accentHex;
    ctx.beginPath();
    ctx.arc(bx, by, 5 + pulse * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkatePrism(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  pulse: number,
  video: VideoItem,
) {
  ctx.fillStyle = '#051214';
  ctx.fillRect(0, 0, w, h);

  // Diagonal neon speed lines
  ctx.strokeStyle = video.accentHex;
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const offset = ((time * 240 + i * 90) % (w + h)) - h;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + h * 0.6, h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Rotating 3D wireframe prism projection
  const cx = w * 0.5;
  const cy = h * 0.48;
  const r = Math.min(w, h) * (0.2 + pulse * 0.03);
  const angle = time * 1.8;

  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = angle + (i * Math.PI) / 3;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.55]);
  }

  ctx.strokeStyle = video.secondaryHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  pts.forEach(([x, y], idx) => {
    if (idx === 0) ctx.moveTo(x, y - r * 0.5);
    else ctx.lineTo(x, y - r * 0.5);
  });
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = video.accentHex;
  ctx.beginPath();
  pts.forEach(([x, y], idx) => {
    if (idx === 0) ctx.moveTo(x, y + r * 0.5);
    else ctx.lineTo(x, y + r * 0.5);
  });
  ctx.closePath();
  ctx.stroke();

  for (const [x, y] of pts) {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.5);
    ctx.lineTo(x, y + r * 0.5);
    ctx.stroke();
  }
}

function drawRainLofi(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  pulse: number,
  video: VideoItem,
) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft city bokeh circles
  const bokehColors = ['#38bdf8', '#818cf8', '#f472b6', '#fbbf24'];
  for (let i = 0; i < 16; i++) {
    const bx = ((Math.sin(i * 4.3) + 1) * 0.5) * w;
    const by = ((Math.cos(i * 3.1) + 1) * 0.5) * h * 0.75;
    const br = (12 + (i % 4) * 9) * (0.9 + pulse * 0.12);
    ctx.fillStyle = bokehColors[i % bokehColors.length];
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Diagonal rain drops
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 42; i++) {
    const rx = ((i * 73 + time * 90) % (w + 60)) - 30;
    const ry = ((i * 119 + time * 420) % (h + 60)) - 30;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 6, ry + 20);
    ctx.stroke();
  }

  // Smooth lo-fi wave
  ctx.strokeStyle = video.secondaryHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 8) {
    const y =
      h * 0.78 +
      Math.sin(x * 0.025 + time * 3) * 12 +
      Math.cos(x * 0.05 - time * 2) * 8;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/**
 * Lightweight procedural Web Audio synthesizer for video feed & watch-together screens.
 */
export class VideoAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private intervalId: number | null = null;
  private step = 0;
  private activeTheme: VideoVisualTheme = 'midnight_drift';
  private volume = 0;

  setPlayback(enabled: boolean, volume: number, theme: VideoVisualTheme): void {
    this.activeTheme = theme;
    this.volume = enabled ? Math.max(0, Math.min(1, volume)) : 0;

    if (!enabled || this.volume <= 0.01) {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.16, this.ctx.currentTime, 0.08);
    }

    if (this.intervalId === null) {
      this.intervalId = window.setInterval(() => this.triggerBeat(), 260);
    }
  }

  private triggerBeat(): void {
    if (!this.ctx || !this.masterGain || this.volume <= 0.01) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const scales: Record<VideoVisualTheme, number[]> = {
      midnight_drift: [130.81, 155.56, 196.0, 233.08],
      plaza_shuffle: [146.83, 174.61, 220.0, 261.63],
      espresso_pour: [196.0, 246.94, 293.66, 329.63],
      rooftop_skyline: [174.61, 220.0, 261.63, 329.63],
      skate_prism: [164.81, 196.0, 246.94, 329.63],
      rain_lofi: [130.81, 164.81, 196.0, 246.94],
    };

    const notes = scales[this.activeTheme] || scales.midnight_drift;
    const freq = notes[this.step % notes.length] * (this.step % 8 >= 4 ? 1.5 : 1);

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = this.activeTheme === 'espresso_pour' || this.activeTheme === 'rain_lofi' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(0.35, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    this.step++;
  }

  dispose(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

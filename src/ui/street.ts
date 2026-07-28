/**
 * The shared 2D-canvas drawing kit — the STREET SIGNAL palette (electric
 * cyan, acid green, sodium orange: spray-can colour used only as light
 * against the dark) plus THE ARENA BOARD KIT below — the smoked black
 * scoreboard glass every surface wears: the goal HUD, the title banner, the
 * back-wall LED feed and the lobby menu. It reads like kit that's been
 * bolted to a wall for years and never once lied about a stat. One visual
 * language, one file (the same job aero.ts did when this was a leisure
 * centre — the optimism got painted over).
 */

export const SIGNAL = {
  // On the dark board, colour is ONLY signal: lime = live/go, sun = heat,
  // red = danger/letters, violet = shame aura, aqua = the neon the whole
  // street runs on.
  aqua: '#2fd9ff',
  lime: '#b4ff2e',
  sun: '#ffa41c',
  violet: '#a46bff',
  danger: '#ff3b30',
};

/**
 * Tall, hard, condensed type — stencil energy, zero softness. Quest's
 * Android browser resolves `sans-serif-condensed`; desktops pick up
 * Bahnschrift / Arial Narrow / Impact.
 */
export function hudFont(px: number, weight = 800): string {
  return `${weight} ${px}px 'Bahnschrift SemiBold Condensed', 'Bahnschrift', 'Arial Narrow', sans-serif-condensed, 'Impact', sans-serif`;
}

/** Fixed-width digits for the numbers we take deadly seriously. */
export function monoFont(px: number, weight = 700): string {
  return `${weight} ${px}px 'Roboto Mono', 'Consolas', 'Courier New', monospace`;
}

export function roundPath(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// THE ARENA BOARD KIT — the scoreboard's shared visual language: smoked black
// glass with a cold cyan rim, a whisper of LED scanlines, big white digits,
// dim slate labels, and colour used only as signal (lime = live, sodium =
// heat, red = letters/danger). Used by the goal-mounted HUD and the back-wall
// LED board so both read as one piece of kit.
// ---------------------------------------------------------------------------

export const BOARD = {
  bgTop: '#05070c',
  bgBottom: '#0b1119',
  rim: 'rgba(47,217,255,0.55)',
  hairline: 'rgba(255,255,255,0.10)',
  inset: 'rgba(255,255,255,0.05)',
  label: 'rgba(150,178,196,0.85)',
  value: '#eef6fa',
  slate: 'rgba(176,198,214,0.62)',
};

/**
 * The smoked-glass board face: near-black gradient, cold neon rim, and a
 * faint scanline raster — it's an LED panel someone wired up under a bridge,
 * not a leisure-centre lens.
 */
export function boardPanel(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  radius = 30,
): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, BOARD.bgTop);
  g.addColorStop(1, BOARD.bgBottom);
  roundPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  roundPath(ctx, x, y, w, h, radius);
  ctx.clip();
  // LED scanlines: a quiet horizontal raster across the whole face.
  ctx.fillStyle = 'rgba(255,255,255,0.028)';
  for (let sy = y + 3; sy < y + h; sy += 6) {
    ctx.fillRect(x, sy, w, 1);
  }
  // A cold top sheen — streetlight catching the glass, not sunshine.
  const lens = ctx.createLinearGradient(0, y, 0, y + h * 0.28);
  lens.addColorStop(0, 'rgba(140,220,255,0.07)');
  lens.addColorStop(1, 'rgba(140,220,255,0)');
  ctx.fillStyle = lens;
  ctx.fillRect(x, y, w, h * 0.28);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(47,217,255,0.7)';
  ctx.shadowBlur = 10;
  roundPath(ctx, x, y, w, h, radius);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = BOARD.rim;
  ctx.stroke();
  ctx.restore();
}

/** Dim small-caps section label. */
export function boardLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number, y: number,
  align: CanvasTextAlign = 'left',
  px = 21,
): void {
  ctx.font = hudFont(px, 800);
  ctx.textAlign = align;
  ctx.fillStyle = BOARD.label;
  ctx.fillText(text.toUpperCase(), x, y);
}

/** Bright glowing text — the board's "lit LED" treatment. */
export function boardGlow(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number, y: number,
  px: number,
  color: string,
  align: CanvasTextAlign = 'left',
  weight = 900,
): void {
  ctx.font = hudFont(px, weight);
  ctx.textAlign = align;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = px * 0.16;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * The T·W·O·T letter track: ONE quiet inset slot holding the whole word —
 * unlit letters are just dim glyphs resting in it (no per-letter boxes;
 * the old segmented cells read like a broken filing cabinet), and each
 * conceded letter LIGHTS as a red cell inside the slot.
 */
export function letterTrack(
  ctx: CanvasRenderingContext2D,
  rightX: number, topY: number,
  cellW: number, cellH: number, gap: number,
  lit: number,
): void {
  const word = ['T', 'W', 'O', 'T'];
  const totalW = cellW * 4 + gap * 3;
  const leftX = rightX - totalW;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  roundPath(ctx, leftX, topY, totalW, cellH, 8);
  ctx.fillStyle = BOARD.inset;
  ctx.fill();
  roundPath(ctx, leftX, topY, totalW, cellH, 8);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = BOARD.hairline;
  ctx.stroke();

  for (let i = 0; i < 4; i++) {
    const cx = leftX + i * (cellW + gap);
    ctx.font = hudFont(cellH * 0.62, 900);
    if (i < lit) {
      ctx.save();
      ctx.shadowColor = '#ff2617';
      ctx.shadowBlur = 8;
      roundPath(ctx, cx + 1, topY + 1, cellW - 2, cellH - 2, 6);
      ctx.fillStyle = '#e02b1d';
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
    }
    ctx.fillText(word[i], cx + cellW / 2, topY + cellH / 2 + 1);
  }
}

/** The LIVE lamp: a pill that burns acid green when the ball can be buried. */
export function liveLamp(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, w: number, h: number,
  on: boolean,
): void {
  roundPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.textBaseline = 'middle';
  if (on) {
    ctx.save();
    ctx.shadowColor = SIGNAL.lime;
    ctx.shadowBlur = 16;
    ctx.fillStyle = SIGNAL.lime;
    ctx.fill();
    ctx.restore();
    ctx.font = hudFont(h * 0.58, 900);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0a1a04';
    ctx.fillText('● LIVE', cx, cy + 1);
  } else {
    ctx.fillStyle = BOARD.inset;
    ctx.fill();
    roundPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = BOARD.hairline;
    ctx.stroke();
    ctx.font = hudFont(h * 0.52, 800);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    ctx.fillText('NOT LIVE', cx, cy + 1);
  }
}

/** Heat bar: an inset slot filling lime → sodium → red as the ball cooks. */
export function heatBar(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  t: number,
): void {
  roundPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = BOARD.inset;
  ctx.fill();
  roundPath(ctx, x, y, w, h, h / 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = BOARD.hairline;
  ctx.stroke();
  const k = Math.min(1, Math.max(0, t));
  if (k <= 0.02) return;
  const color = k < 0.45 ? SIGNAL.lime : k < 0.8 ? SIGNAL.sun : SIGNAL.danger;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  roundPath(ctx, x + 1.5, y + 1.5, Math.max(h - 3, (w - 3) * k), h - 3, (h - 3) / 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** Accent hex lifted toward white so team colours read on the dark board. */
export function boardAccent(accent: number, lift = 0.35): string {
  const r = Math.round(((accent >> 16) & 0xff) * (1 - lift) + 255 * lift);
  const g = Math.round(((accent >> 8) & 0xff) * (1 - lift) + 255 * lift);
  const b = Math.round((accent & 0xff) * (1 - lift) + 255 * lift);
  return `rgb(${r},${g},${b})`;
}

/**
 * A board-kit push control: an inset dark slot with a glowing accent label —
 * the interactive cousin of liveLamp. `hot` = a controller laser is on the
 * panel (panel-level hover, same contract the old candy pills had).
 */
export function boardButton(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  label: string,
  accent: string,
  hot: boolean,
): void {
  const r = Math.min(16, h / 2);
  roundPath(ctx, x, y, w, h, r);
  ctx.fillStyle = hot ? 'rgba(255,255,255,0.09)' : BOARD.inset;
  ctx.fill();
  if (hot) {
    // The laser wakes the slot: accent rim burning like the panel edge.
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    roundPath(ctx, x, y, w, h, r);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.restore();
  } else {
    roundPath(ctx, x, y, w, h, r);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = BOARD.hairline;
    ctx.stroke();
  }
  ctx.textBaseline = 'middle';
  boardGlow(ctx, label.toUpperCase(), x + w / 2, y + h / 2 + 1, Math.round(h * 0.42), accent, 'center');
}

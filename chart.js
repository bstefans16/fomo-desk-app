/* Hand-drawn <canvas> charts (STEP 10): devicePixelRatio aware, no library. */
window.DeskChart = (function () {
  function prep(canvas) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 340;
    const h = canvas.clientHeight || 180;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawBalance(canvas, points, marks, startVal) {
    const { ctx, w, h } = prep(canvas);
    const padT = 26, padB = 14, padX = 4;
    const pts = (points && points.length >= 2)
      ? points
      : [{ ts: Date.now() / 1000 - 3600, value: startVal || 100 }, { ts: Date.now() / 1000, value: startVal || 100 }];

    const vals = pts.map((p) => Number(p.value));
    if (startVal != null) vals.push(Number(startVal));
    let minV = Math.min.apply(null, vals);
    let maxV = Math.max.apply(null, vals);
    if (maxV - minV < 1e-6) { minV -= 1; maxV += 1; }
    const t0 = pts[0].ts, t1 = Math.max(pts[pts.length - 1].ts, t0 + 1);
    const xOf = (t) => padX + ((t - t0) / (t1 - t0)) * (w - padX * 2);
    const yOf = (v) => padT + (1 - (v - minV) / (maxV - minV)) * (h - padT - padB);

    // Dashed start line
    if (startVal != null) {
      const ys = yOf(Number(startVal));
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(235,235,245,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padX, ys); ctx.lineTo(w - padX, ys); ctx.stroke();
      ctx.restore();
    }

    // Line + gradient under line
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = xOf(p.ts), y = yOf(Number(p.value));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    const lastX = xOf(pts[pts.length - 1].ts);
    ctx.strokeStyle = '#00d35a';
    ctx.lineWidth = 2;
    ctx.stroke();

    const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
    grad.addColorStop(0, 'rgba(0, 211, 90, 0.22)');
    grad.addColorStop(1, 'rgba(0, 211, 90, 0.0)');
    ctx.lineTo(lastX, h - padB);
    ctx.lineTo(xOf(pts[0].ts), h - padB);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Trade marks above the line; later overlapping mark moves up a row
    const placed = [];
    ctx.font = '600 10px ui-monospace, Menlo, monospace';
    (marks || []).forEach((m) => {
      const x = Math.max(24, Math.min(w - 48, xOf(m.ts)));
      const color = m.kind === 'bought' ? '#0a84ff' : (m.kind === 'stopped' ? '#ff453a' : '#00d35a');
      const txt = m.label || m.value || m.kind;
      const tw = ctx.measureText(txt).width + 8;
      let row = 0;
      while (placed.some((p) => p.row === row && Math.abs(p.x - x) < (p.tw + tw) / 2 + 4)) row++;
      placed.push({ x, tw, row });
      const y = Math.max(12, padT - 6 - row * 14);
      ctx.fillStyle = color;
      ctx.fillText(txt, x - tw / 2 + 4, y);
    });
  }

  function drawCandles(canvas, candles, exitPrice) {
    const { ctx, w, h } = prep(canvas);
    const padT = 14, padB = 14, padX = 8;
    if (!candles || !candles.length) {
      ctx.fillStyle = 'rgba(235,235,245,0.45)';
      ctx.font = '13px -apple-system, system-ui, sans-serif';
      ctx.fillText('No candles yet', 12, h / 2);
      return;
    }
    const vals = [];
    candles.forEach((c) => { vals.push(c.h, c.l); });
    if (exitPrice != null) vals.push(Number(exitPrice));
    let minV = Math.min.apply(null, vals), maxV = Math.max.apply(null, vals);
    if (maxV - minV < 1e-12) { minV *= 0.95; maxV *= 1.05; }
    const yOf = (v) => padT + (1 - (v - minV) / (maxV - minV)) * (h - padT - padB);
    const step = (w - padX * 2) / Math.max(1, candles.length);
    const bw = Math.max(3, Math.min(12, step * 0.68));

    candles.forEach((c, i) => {
      const cx = padX + i * step + step / 2;
      const up = c.c >= c.o;
      const col = up ? '#00d35a' : '#ff453a';
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx, yOf(c.h)); ctx.lineTo(cx, yOf(c.l)); ctx.stroke();
      const top = yOf(Math.max(c.o, c.c)), bot = yOf(Math.min(c.o, c.c));
      ctx.fillRect(cx - bw / 2, top, bw, Math.max(1.5, bot - top));
    });

    if (exitPrice != null) {
      const ye = yOf(Number(exitPrice));
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#ff9f0a';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(padX, ye); ctx.lineTo(w - padX, ye); ctx.stroke();
      ctx.restore();
    }
  }

  return { drawBalance, drawCandles };
})();

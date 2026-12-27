/* Hand-drawn canvas charts, devicePixelRatio aware. */
(function (root) {
  function prep(canvas) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || 320;
    const cssH = canvas.clientHeight || 220;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: cssW, h: cssH };
  }

  function line(canvas, points, marks, opts) {
    if (!canvas) return;
    const { ctx, w, h } = prep(canvas);
    ctx.clearRect(0, 0, w, h);
    const pts = (points || []).filter((p) => p && p.v != null && Number.isFinite(Number(p.v)));
    if (!pts.length) return;
    const padL = 8, padR = 8, padT = 36, padB = 12;
    const vals = pts.map((p) => Number(p.v));
    let min = Math.min.apply(null, vals);
    let max = Math.max.apply(null, vals);
    if (min === max) { min -= 1; max += 1; }
    const xAt = (i) => padL + (pts.length === 1 ? 0 : (i / (pts.length - 1)) * (w - padL - padR));
    const yAt = (v) => padT + (1 - (v - min) / (max - min)) * (h - padT - padB);

    // dashed start line
    const y0 = yAt(vals[0]);
    ctx.save();
    ctx.strokeStyle = "rgba(235,235,245,0.3)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, y0);
    ctx.lineTo(w - padR, y0);
    ctx.stroke();
    ctx.restore();

    // gradient under the line (chart only, not a card)
    const grad = ctx.createLinearGradient(0, padT, 0, h);
    grad.addColorStop(0, "rgba(0,211,90,0.28)");
    grad.addColorStop(1, "rgba(0,211,90,0)");
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = xAt(i), y = yAt(Number(p.v));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(xAt(pts.length - 1), h - padB);
    ctx.lineTo(xAt(0), h - padB);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = xAt(i), y = yAt(Number(p.v));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#00d35a";
    ctx.lineWidth = 2;
    ctx.stroke();

    const placed = [];
    (marks || []).forEach((m) => {
      let idx = 0;
      if (m.t && pts[0].t) {
        const mt = Date.parse(m.t);
        let best = Infinity;
        pts.forEach((p, i) => {
          const d = Math.abs(Date.parse(p.t) - mt);
          if (d < best) { best = d; idx = i; }
        });
      }
      const x = xAt(idx);
      const label = m.label || m.title || "";
      ctx.font = "11px -apple-system, sans-serif";
      const tw = ctx.measureText(label).width;
      let row = 0;
      let y = 14;
      const overlaps = () => placed.some((q) => q.row === row && Math.abs(q.x - x) < (q.w + tw) / 2 + 6);
      while (overlaps() && row < 3) { row += 1; y = 14 + row * 12; }
      placed.push({ x, row, w: tw });
      const kind = String(m.kind || "").toLowerCase();
      let color = "#0a84ff";
      if (kind === "sold" || (m.value && String(m.value).indexOf("+") === 0)) color = "#00d35a";
      if (kind === "stopped" || (m.value && String(m.value).indexOf("-") === 0)) color = "#ff453a";
      if (kind === "bought") color = "#0a84ff";
      ctx.fillStyle = color;
      ctx.fillText(label, Math.max(2, Math.min(w - tw - 2, x - tw / 2)), y);
    });
  }

  function candles(canvas, rows, exitPrice) {
    if (!canvas) return;
    const { ctx, w, h } = prep(canvas);
    ctx.clearRect(0, 0, w, h);
    const data = (rows || []).filter((r) => r && r.p != null && Number.isFinite(Number(r.p)));
    if (!data.length) return;
    const vals = data.map((r) => Number(r.p));
    let min = Math.min.apply(null, vals);
    let max = Math.max.apply(null, vals);
    if (exitPrice != null && Number.isFinite(Number(exitPrice))) {
      min = Math.min(min, Number(exitPrice));
      max = Math.max(max, Number(exitPrice));
    }
    if (min === max) { min *= 0.98; max *= 1.02; if (min === max) { min -= 1; max += 1; } }
    const pad = 10;
    const yAt = (v) => pad + (1 - (v - min) / (max - min)) * (h - pad * 2);
    const slot = (w - pad * 2) / data.length;
    data.forEach((r, i) => {
      const p = Number(r.p);
      const prev = i ? Number(data[i - 1].p) : p;
      const up = p >= prev;
      const x = pad + i * slot + slot / 2;
      const y1 = yAt(prev);
      const y2 = yAt(p);
      ctx.strokeStyle = up ? "#00d35a" : "#ff453a";
      ctx.fillStyle = up ? "#00d35a" : "#ff453a";
      ctx.beginPath();
      ctx.moveTo(x, Math.min(y1, y2) - 2);
      ctx.lineTo(x, Math.max(y1, y2) + 2);
      ctx.stroke();
      const top = Math.min(y1, y2);
      const bh = Math.max(2, Math.abs(y2 - y1));
      ctx.fillRect(x - Math.max(1, slot * 0.28), top, Math.max(2, slot * 0.56), bh);
    });
    if (exitPrice != null && Number.isFinite(Number(exitPrice))) {
      const y = yAt(Number(exitPrice));
      ctx.save();
      ctx.strokeStyle = "#ff9f0a";
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
      ctx.restore();
    }
  }

  root.DeskChart = { line, candles };
})(typeof window !== "undefined" ? window : globalThis);

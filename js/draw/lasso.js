// التحديد الحر: الأصل لا يتغير إلا عند التثبيت، والمعاينة على لوحة مؤقتة
Animora.createLasso = ({ board, cel, width, height, record, onState }) => {
  const { el } = Animora;
  const blank = (w = width, h = height) => el('canvas', { width: w, height: h });
  let path = null, sel = null, drag = null, outline = null;
  const clear = () => { outline?.remove(); outline = null; };
  const pen = () => {
    if (!outline) board.append(outline = blank());
    const o = outline.getContext('2d');
    o.clearRect(0, 0, width, height);
    o.lineWidth = 2 * width / parseFloat(board.style.width);
    o.strokeStyle = o.fillStyle = '#1f5fd6';
    o.setLineDash([o.lineWidth * 3, o.lineWidth * 2]);
    return o;
  };
  const trace = (ctx, points) => { ctx.beginPath(); points.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x, p.y)); };
  const turn = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
  const half = () => ({ w: sel.piece.width * sel.sx / 2, h: sel.piece.height * sel.sy / 2 });
  const world = (x, y) => { const p = turn(x, y, sel.angle); return { x: sel.cx + p.x, y: sel.cy + p.y }; };
  const local = p => turn(p.x - sel.cx, p.y - sel.cy, -sel.angle);
  const radius = () => Math.max(6, Math.min(18 * width / parseFloat(board.style.width), Math.min(half().w, half().h) * .7));
  // 8 مقابض للتمطيط ومقبض علوي للتدوير
  const handles = () => {
    const { w, h } = half();
    const list = [];
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (i || j) list.push({ i, j, ...world(i * w, j * h) });
    list.push({ rotate: true, ...world(0, -h - radius() * 2.5) });
    return list;
  };
  const stamp = ctx => {
    const { w, h } = half();
    ctx.save();
    ctx.translate(sel.cx, sel.cy);
    ctx.rotate(sel.angle);
    ctx.drawImage(sel.piece, -w, -h, w * 2, h * 2);
    ctx.restore();
  };
  // المستطيل المحيط بالتحديد بعد التحويل
  const bounds = () => {
    const { w, h } = half();
    const c = [world(-w, -h), world(w, -h), world(w, h), world(-w, h)];
    const x = Math.min(...c.map(p => p.x)), y = Math.min(...c.map(p => p.y));
    return { x, y, w: Math.max(...c.map(p => p.x)) - x, h: Math.max(...c.map(p => p.y)) - y };
  };
  const show = () => {
    const p = sel.preview.getContext('2d');
    p.clearRect(0, 0, width, height);
    p.drawImage(sel.holed, 0, 0);
    stamp(p);
    const o = pen(), { w, h } = half(), r = radius();
    trace(o, [world(-w, -h), world(w, -h), world(w, h), world(-w, h)]); o.closePath(); o.stroke();
    for (const k of handles()) { o.beginPath(); o.arc(k.x, k.y, r / 2.5, 0, 7); o.fill(); }
    onState(true, sel);
  };
  const float = (piece, holed, cx, cy, pasted) => {
    const preview = blank();
    cel.canvas.after(preview);
    preview.style.opacity = cel.canvas.style.opacity;
    cel.canvas.style.display = 'none';
    sel = { piece, holed, preview, cx, cy, sx: 1, sy: 1, angle: 0, pasted, origin: { cx, cy, w: piece.width, h: piece.height } };
    show();
  };
  const select = points => {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const x = Math.max(0, Math.floor(Math.min(...xs))), y = Math.max(0, Math.floor(Math.min(...ys)));
    const w = Math.min(width, Math.ceil(Math.max(...xs))) - x, h = Math.min(height, Math.ceil(Math.max(...ys))) - y;
    if (points.length < 3 || w < 2 || h < 2) return clear();
    const piece = blank(w, h), c = piece.getContext('2d');
    c.translate(-x, -y); trace(c, points); c.clip(); c.drawImage(cel.canvas, 0, 0);
    const holed = blank(), o = holed.getContext('2d');
    o.drawImage(cel.canvas, 0, 0);
    o.globalCompositeOperation = 'destination-out';
    trace(o, points); o.fill();
    float(piece, holed, x + w / 2, y + h / 2, false);
  };
  const close = apply => {
    path = drag = null;
    if (sel) {
      const { origin: a, preview } = sel;
      const moved = sel.pasted || sel.cx !== a.cx || sel.cy !== a.cy || sel.sx !== 1 || sel.sy !== 1 || sel.angle !== 0;
      if (apply && moved) {
        const b = bounds();
        const x = Math.max(0, Math.floor(Math.min(b.x, a.cx - a.w / 2)) - 2), y = Math.max(0, Math.floor(Math.min(b.y, a.cy - a.h / 2)) - 2);
        const w = Math.min(width, Math.ceil(Math.max(b.x + b.w, a.cx + a.w / 2)) + 2) - x, h = Math.min(height, Math.ceil(Math.max(b.y + b.h, a.cy + a.h / 2)) + 2) - y;
        const before = blank(); before.getContext('2d').drawImage(cel.canvas, 0, 0);
        const c = cel.canvas.getContext('2d');
        c.clearRect(0, 0, width, height); c.drawImage(preview, 0, 0);
        if (w > 0 && h > 0) record(before, { x, y, w, h });
      }
      preview.remove();
      cel.canvas.style.display = '';
      sel = null;
      onState(false);
    }
    clear();
  };
  return {
    active: () => !!sel,
    close,
    set(key, value) { if (sel) { sel[key] = value; show(); } },
    // ينسخ الشكل كما يظهر الآن (بعد التدوير والتمطيط)
    copy() {
      if (!sel) return;
      const b = bounds(), c = blank(Math.max(1, Math.ceil(b.w)), Math.max(1, Math.ceil(b.h))), ctx = c.getContext('2d');
      ctx.translate(-b.x, -b.y);
      stamp(ctx);
      Animora.clipboard = { canvas: c, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
      show();
    },
    paste() {
      const clip = Animora.clipboard;
      if (!clip) return;
      close(true);
      const holed = blank();
      holed.getContext('2d').drawImage(cel.canvas, 0, 0);
      const piece = blank(clip.canvas.width, clip.canvas.height);
      piece.getContext('2d').drawImage(clip.canvas, 0, 0);
      // إزاحة بسيطة ليظهر أنها نسخة، مع بقائها داخل الرسم
      float(piece, holed, Math.min(width, Math.max(0, clip.cx + width * .04)), Math.min(height, Math.max(0, clip.cy + height * .04)), true);
    },
    down(p) {
      if (sel) {
        const hit = handles().find(k => Math.hypot(p.x - k.x, p.y - k.y) < radius());
        const q = local(p), { w, h } = half();
        if (hit || (Math.abs(q.x) <= w && Math.abs(q.y) <= h))
          return void (drag = { hit, p, start: { cx: sel.cx, cy: sel.cy, sx: sel.sx, sy: sel.sy, angle: sel.angle } });
        close(true);
      }
      path = [p];
    },
    move(p) {
      if (path) { path.push(p); const o = pen(); trace(o, path); o.stroke(); }
      if (!drag) return;
      const { hit, start } = drag;
      Object.assign(sel, start);
      if (!hit) { sel.cx += p.x - drag.p.x; sel.cy += p.y - drag.p.y; }
      else if (hit.rotate) sel.angle = Math.atan2(p.y - sel.cy, p.x - sel.cx) + Math.PI / 2;
      else {
        const { w, h } = half(), q = local(p), { i, j } = hit;
        // الجهة المقابلة للمقبض تبقى ثابتة
        let nw = i ? Math.max(4, (q.x + i * w) * i) : w * 2, nh = j ? Math.max(4, (q.y + j * h) * j) : h * 2;
        if (i && j) { const f = Math.max(nw / (w * 2), nh / (h * 2)); nw = w * 2 * f; nh = h * 2 * f; }
        const center = world(i * (nw / 2 - w), j * (nh / 2 - h));
        sel.sx = nw / sel.piece.width; sel.sy = nh / sel.piece.height; sel.cx = center.x; sel.cy = center.y;
      }
      show();
    },
    up() { if (path) select(path); path = drag = null; },
    abort() {
      if (drag) { Object.assign(sel, drag.start); show(); }
      else if (path) clear();
      path = drag = null;
    }
  };
};

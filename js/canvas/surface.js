// سطح الرسم: لوحة لكل طبقة ظاهرة، ويُحدَّث أثناء الرسم الجزء المتغير فقط
Animora.createSurface = project => {
  const { el, drawings, tools, cels } = Animora;
  const { width, height } = project;
  const board = el('div', { className: 'canvas' });
  const status = el('p', { className: 'status', role: 'status', textContent: 'جارٍ تحميل الرسم…' });
  const stage = el('div', { className: 'stage' }, board, status);
  const frame = project.frames[project.frame];
  const active = project.layers[project.layer];
  let stroke = null, ready = false, pending = 0, listener = () => {};
  let base, mask; // تُنشآن عند أول خط

  // خط ناعم عبر منتصفات النقاط، يرسم من النقطة from فقط
  const trace = (ctx, points, from, end) => {
    const mid = i => ({ x: (points[i - 1].x + points[i].x) / 2, y: (points[i - 1].y + points[i].y) / 2 });
    const start = from > 1 ? mid(from) : points[0];
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (let i = from; i < points.length - 1; i++) {
      const m = mid(i + 1);
      ctx.quadraticCurveTo(points[i].x, points[i].y, m.x, m.y);
    }
    if (end) ctx.lineTo(points.at(-1).x, points.at(-1).y);
    ctx.stroke();
  };
  const prepare = (ctx, size) => {
    ctx.strokeStyle = ctx.fillStyle = project.color || '#000000';
    ctx.lineWidth = size;
    ctx.lineCap = ctx.lineJoin = 'round';
  };
  const dot = (ctx, p, size) => { ctx.beginPath(); ctx.arc(p.x, p.y, size / 2, 0, Math.PI * 2); ctx.fill(); };

  // إعادة رسم خط كامل من سجل الطوارئ
  const paint = (canvas, s) => {
    const layer = el('canvas', { width, height }), ctx = layer.getContext('2d');
    prepare(ctx, s.size);
    ctx.strokeStyle = ctx.fillStyle = s.color;
    if (s.points.length === 1) dot(ctx, s.points[0], s.size);
    else trace(ctx, s.points, 1, true);
    const target = canvas.getContext('2d');
    target.save();
    target.globalAlpha = s.opacity;
    target.globalCompositeOperation = s.composite;
    target.drawImage(layer, 0, 0);
    target.restore();
  };

  let locked = false, alive = true, ghosts = 0;
  // قشرة البصل: لوحات عرض منفصلة لا تُحفظ ولا يُرسم عليها
  const onion = () => {
    const run = ++ghosts, s = Animora.onionSettings(project);
    board.querySelectorAll('.onion:not(.playback)').forEach(c => c.remove());
    if (!s.on) return;
    for (const [side, step] of [['prev', -1], ['next', 1]]) {
      // الأبعد أولاً حتى يظهر الأقرب فوقه وبوضوح أكبر
      for (let n = s[side] ? s[side + 'Count'] : 0; n > 0; n--) {
        const index = project.frame + step * n;
        if (!project.frames[index]) continue;
        const ghost = el('canvas', { className: 'onion ' + side, width: 1, height: 1 });
        ghost.dataset.distance = n;
        ghost.style.opacity = s[side + 'Opacity'] / n;
        board.append(ghost);
        Animora.renderFrame(project, index, paint).then(image => {
          if (!alive || run !== ghosts) return;
          ghost.width = image.width;
          ghost.height = image.height;
          const ctx = ghost.getContext('2d');
          ctx.drawImage(image, 0, 0);
          ctx.globalCompositeOperation = 'source-in';
          ctx.fillStyle = Animora.onionColors[side];
          ctx.fillRect(0, 0, image.width, image.height);
          cels.trim(new Set([...board.children, ...[...all.values()].map(c => c.canvas)]));
        }, () => status.textContent = 'تعذّر عرض الإطار المجاور');
      }
    }
  };

  Animora.paint = paint;
  const all = new Map(project.layers.map(l => [l.id, cels.load(drawings.key(project.id, frame.id, l.id), project, paint)]));
  cels.trim(new Set([...all.values()].map(c => c.canvas)));
  for (const l of project.layers) {
    const { canvas } = all.get(l.id);
    canvas.style.opacity = l.opacity; // عرض فقط: البكسلات لا تتغير
    if (l.visible) board.append(canvas);
  }
  const cel = all.get(active.id);
  let lassoActive = () => false;
  const changed = () => listener(ready && active.visible && (cel.undo.length > 0 || lassoActive()), ready && active.visible && cel.redo.length > 0);
  cels.onError(() => status.textContent = 'تعذّر حفظ الرسم على الجهاز');

  let view, tap = null, busy = false, current;
  const toProjectPoint = (event, map = view.mapper()) => map(event);

  // يضيف المقاطع الجديدة إلى القناع ثم يحدّث مستطيلها وحده
  const update = end => {
    cancelAnimationFrame(pending);
    pending = 0;
    if (!stroke) return;
    const { points, size } = stroke, m = mask.getContext('2d');
    const from = Math.max(1, stroke.drawn);
    if (points.length === 1) dot(m, points[0], size);
    else trace(m, points, from, end);
    const dirty = points.slice(from - 1);
    stroke.drawn = Math.max(1, points.length - 1);
    let x1 = width, y1 = height, x2 = 0, y2 = 0;
    for (const p of dirty) { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y); }
    const pad = size / 2 + 2;
    x1 = Math.max(0, Math.floor(x1 - pad)); y1 = Math.max(0, Math.floor(y1 - pad));
    x2 = Math.min(width, Math.ceil(x2 + pad)); y2 = Math.min(height, Math.ceil(y2 + pad));
    const w = x2 - x1, h = y2 - y1;
    if (w <= 0 || h <= 0) return;
    const b = stroke.bounds;
    stroke.bounds = b ? [Math.min(b[0], x1), Math.min(b[1], y1), Math.max(b[2], x2), Math.max(b[3], y2)] : [x1, y1, x2, y2];
    const ctx = cel.canvas.getContext('2d');
    ctx.save();
    ctx.clearRect(x1, y1, w, h);
    ctx.drawImage(base, x1, y1, w, h, x1, y1, w, h);
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.composite;
    ctx.drawImage(mask, x1, y1, w, h, x1, y1, w, h);
    ctx.restore();
  };

  const commit = () => {
    if (!stroke) return;
    update(true);
    const { bounds, drawn, map, ...saved } = stroke;
    stroke = null;
    if (!bounds) return;
    const [x, y, x2, y2] = bounds;
    cels.record(cel, base, { x, y, w: x2 - x, h: y2 - y }, saved);
    changed();
  };

  lassoActive = () => lasso.active();
  const lasso = Animora.createLasso({ board, cel, width, height,
    record: (before, rect) => { cels.record(cel, before, rect); changed(); },
    onState: (on, sel) => { syncSelection(on, sel); changed(); } });
  // أزرار وأشرطة التحديد، يضعها المحرر في شريط خيارات الأداة
  const { iconButton } = Animora;
  const copy = iconButton('copy', 'نسخ', () => lasso.copy());
  const paste = iconButton('paste', 'لصق', () => { if (ready && !locked && active.visible && active.opacity) lasso.paste(); });
  const apply = iconButton('check', 'تثبيت', () => lasso.close(true));
  const cancel = iconButton('cancel', 'إلغاء التحديد', () => lasso.close(false));
  const slider = (key, text, min, max, scale) => {
    const input = el('input', { type: 'range', min, max, ariaLabel: text, oninput: e => lasso.set(key, e.target.value / scale) });
    return { key, scale, input, row: el('label', {}, text, input) };
  };
  const sliders = [slider('sx', 'العرض', 10, 400, 100), slider('sy', 'الارتفاع', 10, 400, 100), slider('angle', 'التدوير', -180, 180, 180 / Math.PI)];
  const sliderBox = el('div', { className: 'selsliders' }, ...sliders.map(x => x.row));
  const syncSelection = (on, sel) => {
    copy.disabled = apply.disabled = cancel.disabled = !on;
    paste.disabled = !Animora.clipboard;
    sliderBox.hidden = !on;
    if (on) sliders.forEach(x => x.input.value = sel[x.key] * x.scale);
  };
  syncSelection(false);
  const selectionBar = el('div', { className: 'selbar' }, el('div', { className: 'row' }, copy, paste, apply, cancel), sliderBox);

  const fill = async point => {
    const x = Math.floor(point.x), y = Math.floor(point.y);
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    busy = true;
    status.textContent = 'جارٍ التعبئة…';
    try {
      const before = el('canvas', { width, height });
      before.getContext('2d').drawImage(cel.canvas, 0, 0);
      const pixels = before.getContext('2d').getImageData(0, 0, width, height);
      const rgb = [1, 3, 5].map(i => parseInt((project.color || '#000000').slice(i, i + 2), 16));
      const out = await Animora.fill([pixels.data, width, height, x, y, project.fillTolerance ?? 32, rgb, project.fillOpacity || 1]);
      const r = out.rect;
      cel.canvas.getContext('2d').putImageData(new ImageData(out.data, width, height), 0, 0, r.x, r.y, r.w, r.h);
      cels.record(cel, before, r);
      status.textContent = '';
    } catch { status.textContent = 'تعذّرت التعبئة'; }
    busy = false;
    changed();
  };

  let placer = null, shift = null;
  // أداة التحريك: تنقل رسم الطبقة الحالية في هذا الإطار
  const drawShift = () => {
    const ctx = cel.canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(shift.before, shift.dx, shift.dy);
  };
  const endShift = apply => {
    if (!shift) return;
    if (!apply) shift.dx = shift.dy = 0;
    drawShift();
    if (shift.dx || shift.dy) cels.record(cel, shift.before, { x: 0, y: 0, w: width, h: height });
    shift = null;
    changed();
  };
  const tools_ = {
    down(e) {
      if (placer) return placer.down(view.mapper()(e));
      current = tools.find(t => t.id === (Animora.tool || tools[0].id));
      if (!ready || busy || stroke || locked) return;
      if (!active.visible) return void (status.textContent = 'الطبقة المحددة مخفية، أظهرها لترسم عليها');
      if (!active.opacity) return void (status.textContent = 'شفافية الطبقة 0%، ارفعها لترسم عليها');
      status.textContent = '';
      const map = view.mapper(), point = map(e);
      if (current.id === 'fill') return void (tap = { map, point });
      if (current.id === 'select') return lasso.down(point);
      if (current.id === 'text') return void (tap = { map, point });
      if (current.id === 'move') {
        const before = el('canvas', { width, height });
        before.getContext('2d').drawImage(cel.canvas, 0, 0);
        return void (shift = { before, map, from: point, dx: 0, dy: 0 });
      }
      if (!current.composite) return;
      base ||= el('canvas', { width, height });
      mask ||= el('canvas', { width, height });
      const copy = base.getContext('2d');
      copy.clearRect(0, 0, width, height);
      copy.drawImage(cel.canvas, 0, 0);
      mask.getContext('2d').clearRect(0, 0, width, height);
      stroke = {
        map, drawn: 0, composite: current.composite, color: project.color || '#000000',
        size: project[current.size] || (current.id === 'eraser' ? 40 : 12), opacity: project[current.opacity] || 1,
        points: [point]
      };
      prepare(mask.getContext('2d'), stroke.size);
      update();
    },
    move(e) {
      if (placer) return placer.move(view.mapper()(e));
      const events = e.getCoalescedEvents?.(), list = events?.length ? events : [e];
      if (current?.id === 'select') return lasso.move(toProjectPoint(list.at(-1)));
      if (shift) {
        const q = shift.map(list.at(-1));
        shift.dx = Math.round(q.x - shift.from.x);
        shift.dy = Math.round(q.y - shift.from.y);
        return drawShift();
      }
      if (!stroke) return;
      for (const event of list) stroke.points.push(stroke.map(event));
      pending ||= requestAnimationFrame(() => update());
    },
    up() {
      if (placer) return placer.up();
      if (current?.id === 'select') return lasso.up();
      if (shift) return endShift(true);
      if (tap) { const { point } = tap; tap = null; return current.id === 'text' ? Animora.placeText(point) : fill(point); }
      commit();
    },
    // إصبع ثانٍ: تُلغى العملية الحالية لتبدأ إيماءة التكبير والدوران
    abort() {
      endShift(false);
      placer?.up();
      tap = null;
      lasso.abort();
      if (!stroke) return;
      cancelAnimationFrame(pending); pending = 0;
      const ctx = cel.canvas.getContext('2d');
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(base, 0, 0);
      stroke = null;
    }
  };
  view = Animora.createView(stage, board, project.id, width, tools_);

  const leave = () => { commit(); endShift(true); lasso.close(true); cels.flush(); };
  const hidden = () => { if (document.visibilityState === 'hidden') leave(); };
  addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', hidden);

  Promise.all([...all.values()].map(c => c.ready)).then(
    () => { ready = true; status.textContent = ''; changed(); },
    () => status.textContent = 'تعذّر تحميل الرسم، والرسم متوقف حتى لا يُستبدل المحفوظ');

  onion();

  const fit = () => {
    const scale = Math.max(0, Math.min((stage.clientWidth - 16) / width, (stage.clientHeight - 50) / height));
    board.style.width = width * scale + 'px';
    board.style.height = height * scale + 'px';
  };
  const observer = new ResizeObserver(fit);
  observer.observe(stage);
  return {
    element: stage, canvas: board, toProjectPoint,
    cel: id => all.get(id),
    selectionBar,
    // يدمج عنصراً جاهزاً في الطبقة الحالية مع إمكانية التراجع
    stamp(source) {
      const before = el('canvas', { width, height });
      before.getContext('2d').drawImage(cel.canvas, 0, 0);
      cel.canvas.getContext('2d').drawImage(source, 0, 0);
      cels.record(cel, before, { x: 0, y: 0, w: width, h: height });
      changed();
    },
    place: handlers => { commit(); lasso.close(true); placer = handlers; },
    message: text => status.textContent = text,
    board, paint, onion,
    lock(on) { if (on) { commit(); lasso.close(true); } locked = on; },
    setOpacity(id, value) {
      const { canvas } = all.get(id);
      canvas.style.opacity = value;
      if (value && status.textContent.startsWith('شفافية')) status.textContent = '';
      // معاينة التحديد تحل مؤقتاً محل لوحة الطبقة
      if (canvas.style.display === 'none') canvas.nextSibling.style.opacity = value;
    },
    onChange(f) { listener = f; changed(); },
    step(back) {
      if (lasso.active()) return lasso.close(false);
      if (ready && !stroke && !busy && active.visible) { cels.step(cel, back); changed(); } },
    // صورة مدمجة للطبقات الظاهرة (للاختبار، ولاحقاً للتصدير)
    composite() {
      const out = el('canvas', { width, height }), ctx = out.getContext('2d');
      for (const c of board.children) {
        if (c.style.display === 'none' || c.classList.contains('onion')) continue;
        ctx.globalAlpha = c.style.opacity === '' ? 1 : Number(c.style.opacity);
        ctx.drawImage(c, 0, 0);
      }
      return out;
    },
    destroy() {
      alive = false;
      commit();
      lasso.close(true);
      cels.flush();
      observer.disconnect();
      removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hidden);
    }
  };
};

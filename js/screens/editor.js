Animora.screens.editor = root => {
  const { el, go, store, tools, button, header, warning, iconButton } = Animora;
  const p = store.current();
  if (!p) return go('home');
  const change = fn => { store.update(fn); Animora.render(); };

  const toolButtons = tools.map(t => iconButton(t.id, t.label, () => {
    Animora.tool = t.id;
    Animora.render();
  }, { ariaPressed: String((Animora.tool || tools[0].id) === t.id) }));
  const color = el('input', { type: 'color', value: p.color || '#000000', ariaLabel: 'اختيار اللون',
    onchange: e => store.update(x => x.color = e.target.value) });

  const { drawings } = Animora;
  const key = (frame, layer) => drawings.key(p.id, frame.id, layer.id);
  const safe = job => job.catch(() => alertText.textContent = 'تعذّر تحديث الرسومات على الجهاز');
  const alertText = el('p', { className: 'status', role: 'alert' });
  const slider = (label, prop, min, max, value, scale) => {
    const out = el('bdi', { textContent: value });
    return el('label', {}, el('span', {}, label + ' ', out), el('input', { type: 'range', min, max, value, ariaLabel: label,
      oninput: e => out.textContent = e.target.value,
      onchange: e => store.update(x => x[prop] = e.target.value / scale) }));
  };
  const current = tools.find(t => t.id === Animora.tool) || tools[0];
  const sizeKey = current.size || 'size', opacityKey = current.opacity || 'opacity';
  const brush = el('div', { className: 'brush' },
    color,
    ...(current.id === 'fill'
      ? [slider('السماحية', 'fillTolerance', 0, 255, p.fillTolerance ?? 32, 1),
         slider('الشفافية %', 'fillOpacity', 5, 100, Math.round((p.fillOpacity || 1) * 100), 100)]
      : current.composite
        ? [slider('الحجم', sizeKey, 1, 100, p[sizeKey] || (current.id === 'eraser' ? 40 : 12), 1),
           slider('الشفافية %', opacityKey, 5, 100, Math.round((p[opacityKey] || 1) * 100), 100)]
        : [el('small', { textContent: current.id === 'select' ? 'ارسم حول الجزء، ثم اسحبه أو اسحب النقطة الزرقاء لتغيير حجمه' : current.id === 'text' ? 'اضغط على الرسم لإضافة نص' : 'اسحب لتحريك رسم الطبقة الحالية' })]));

  const surface = Animora.createSurface(p);
  Animora.surface = surface;

  const layers = el('div', { className: 'layers', hidden: !Animora.showLayers },
    Animora.createLayers({ project: p, surface, change }),
    el('div', { className: 'row' },
      iconButton('add', 'إضافة طبقة', () => change(x => { let n = x.layers.length + 1;
        while (x.layers.some(l => l.name === `الطبقة ${n}`)) n++;
        x.layers.push({ id: Animora.newId(), name: `الطبقة ${n}`, visible: true, opacity: 1 }); x.layer = x.layers.length - 1; })),
      iconButton('trash', 'حذف الطبقة', () => change(x => { x.frames.forEach(f => safe(drawings.remove(key(f, x.layers[x.layer])))); x.layers.splice(x.layer, 1); x.layer = Math.max(0, x.layer - 1); }),
        { disabled: p.layers.length === 1 })));

  const frames = el('div', { className: 'row frames' },
    ...p.frames.map((f, i) => button(String(i + 1), () => change(x => x.frame = i),
      { className: 'frame', ariaPressed: String(i === p.frame) })));

  const undo = iconButton('undo', 'تراجع', () => surface.step(true), { disabled: true });
  const redo = iconButton('redo', 'إعادة', () => surface.step(false), { disabled: true });
  surface.onChange((canUndo, canRedo) => { undo.disabled = !canUndo; redo.disabled = !canRedo; });

  const count = el('strong', { className: 'grow' });
  const onFrame = i => {
    count.textContent = `الإطار ${i + 1} من ${p.frames.length}`;
    [...frames.children].forEach((b, n) => b.ariaPressed = String(n === i));
    frames.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  let locks = [];
  const player = Animora.createPlayer({ project: p, board: surface.board, paint: surface.paint, onFrame,
    onState: on => {
      surface.lock(on);
      locks.forEach(n => n.inert = on);
      play.disabled = on;
      stop.disabled = !on;
    } });
  Animora.player = player;
  const play = iconButton('play', 'تشغيل', () => player.play());
  const stop = iconButton('stop', 'إيقاف', () => player.stop(), { disabled: true });
  const prev = iconButton('prev', 'الإطار السابق', () => change(x => x.frame--), { disabled: p.frame === 0 });
  const next = iconButton('next', 'الإطار التالي', () => change(x => x.frame++), { disabled: p.frame === p.frames.length - 1 });
  layers.querySelector('[aria-label="إضافة طبقة"]').after(el('label', { className: 'iconbtn filebtn', title: 'استيراد صورة' }, Animora.icon('image'),
    el('input', { type: 'file', ariaLabel: 'استيراد صورة', className: 'sr', accept: 'image/png,image/jpeg,image/webp', onchange: e => Animora.importImage(e.target.files[0]) })));
  if (current.id === 'select') brush.replaceChildren(color, surface.selectionBar);
  const fold = button('', () => {
    Animora.timelineClosed = !Animora.timelineClosed;
    syncFold();
  }, { className: 'foldarrow' });
  const syncFold = () => {
    const closed = !!Animora.timelineClosed, box = root.querySelector('.fold');
    fold.textContent = closed ? '▲' : '▼';
    fold.ariaLabel = closed ? 'إظهار خانة الأنيميشن' : 'طي خانة الأنيميشن';
    fold.ariaExpanded = String(!closed);
    const actions = root.querySelector('.frameactions');
    if (actions) actions.hidden = closed;
    if (box) { box.classList.toggle('closed', closed); box.inert = closed; }
  };
  root.append(
    header(p.name, 'home', undo, redo, iconButton('settings', 'الإعدادات', () => go('edit-project'))),
    el('div', { className: 'tools' }, ...toolButtons),
    brush, alertText,
    ...warning(),
    surface.element,
    el('section', { className: 'panel' },
      el('div', { className: 'row' },
        iconButton('panel', `الطبقات (${p.layers.length})`, () => { Animora.showLayers = !Animora.showLayers; Animora.render(); }, { ariaExpanded: String(!!Animora.showLayers) }),
        el('small', { textContent: `الطبقات: ${p.layers.length}` })),
      layers),
    el('section', { className: 'panel' },
      el('div', { className: 'row' }, count,
        el('div', { className: 'row frameactions' }, iconButton('add', 'إضافة إطار', () => change(x => x.frames.splice(++x.frame, 0, { id: Animora.newId() }))),
        iconButton('copy', 'تكرار الإطار', () => change(x => { Animora.cels.flush();
          const from = x.frames[x.frame], copy = { ...from, id: Animora.newId() };
          x.layers.forEach(l => safe(drawings.copy(key(from, l), key(copy, l))));
          x.frames.splice(++x.frame, 0, copy); })),
        iconButton('trash', 'حذف الإطار', () => change(x => { x.layers.forEach(l => safe(drawings.remove(key(x.frames[x.frame], l)))); Animora.removeThumb(x, x.frames[x.frame]); x.frames.splice(x.frame, 1); x.frame = Math.max(0, x.frame - 1); }),
          { disabled: p.frames.length === 1 })),
        fold),
      el('div', { className: 'fold' + (Animora.timelineClosed ? ' closed' : '') }, el('div', {},
      frames,
      el('div', { className: 'row playrow' }, el('div', { className: 'transport', dir: 'ltr' }, prev, play, stop, next))))));
  Animora.frameThumbs(p, [...frames.children], surface);
  onFrame(p.frame);
  syncFold();
  const timeline = root.lastElementChild;
  locks = [...root.querySelectorAll('header > :not(:first-child), .tools, .brush'), timeline.previousElementSibling,
    timeline.firstElementChild, root.querySelector('.frameactions'), frames, prev, next];
  frames.children[p.frame].scrollIntoView({ block: 'nearest', inline: 'nearest' });
};

// ذاكرة الرسومات: تخزين مؤقت، سجل تراجع، حفظ مؤجل، وسجل طوارئ
Animora.cels = (() => {
  const { el, drawings } = Animora;
  const JOURNAL = 'animora.journal', MAX_PIXELS = 40e6, MAX_UNDO = 24e6;
  const cache = new Map();
  let timer, seq = Date.now(), undoPixels = 0, onError = () => {}, listeners = {};

  const readJournal = () => { try { return JSON.parse(localStorage.getItem(JOURNAL)) || []; } catch { return []; } };
  const writeJournal = j => { try { localStorage.setItem(JOURNAL, JSON.stringify(j)); return true; } catch { return false; } };

  const canvasOf = (w, h) => el('canvas', { width: w, height: h });
  const copyRect = (source, r) => {
    const c = canvasOf(r.w, r.h);
    c.getContext('2d').drawImage(source, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    return c;
  };

  const save = (cel, now) => {
    if (!cel.dirty) return;
    cel.dirty = false;
    const saved = cel.seq;
    drawings.put(cel.key, cel.canvas, saved, now).then(
      () => writeJournal(readJournal().filter(e => e.key !== cel.key || e.seq > saved)),
      () => { cel.dirty = true; onError(); });
  };
  const flush = now => { clearTimeout(timer); cache.forEach(cel => save(cel, now === true)); };
  const touch = (cel, delay = 700) => {
    cel.dirty = true;
    cel.seq = ++seq;
    Object.values(listeners).forEach(f => f(cel));
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  };

  const trim = keep => {
    let pixels = 0;
    cache.forEach(c => pixels += c.canvas.width * c.canvas.height);
    for (const [id, c] of cache) {
      if (pixels <= MAX_PIXELS) break;
      if (c.dirty || keep.has(c.canvas)) continue;
      pixels -= c.canvas.width * c.canvas.height;
      cache.delete(id);
    }
  };

  async function read(cel, { width, height }, paint) {
    const record = await drawings.get(cel.key);
    const ctx = cel.canvas.getContext('2d');
    if (record) {
      const image = await createImageBitmap(record.blob);
      const s = Math.min(width / image.width, height / image.height);
      ctx.drawImage(image, (width - image.width * s) / 2, (height - image.height * s) / 2, image.width * s, image.height * s);
      image.close();
    }
    // استرجاع الخطوط التي أُغلق التطبيق قبل حفظها
    const lost = readJournal().filter(e => e.key === cel.key && e.seq > (record?.seq || 0));
    for (const e of lost) paint(cel.canvas, e);
    if (lost.length) touch(cel);
  }

  return {
    load(key, project, paint) {
      const id = `${key}@${project.width}x${project.height}`;
      let cel = cache.get(id);
      if (cel) cache.delete(id);
      else {
        cel = { key, canvas: canvasOf(project.width, project.height), undo: [], redo: [], seq: 0 };
        cel.ready = read(cel, project, paint).catch(e => { cache.delete(id); throw e; });
      }
      cache.set(id, cel); // الأحدث استخداماً في الآخر
      return cel;
    },
    trim, flush,
    onError: f => onError = f,
    onTouch: (f, name = 'layers') => listeners[name] = f,
    // يُستدعى بعد اكتمال الخط: سجل طوارئ فوري ثم تراجع ثم حفظ مؤجل
    record(cel, base, rect, stroke) {
      const patch = { ...rect, before: copyRect(base, rect), after: copyRect(cel.canvas, rect) };
      cel.redo = [];
      cel.undo.push(patch);
      undoPixels += rect.w * rect.h;
      for (const c of cache.values())
        while (undoPixels > MAX_UNDO && c.undo.length && c.undo[0] !== patch) {
          const old = c.undo.shift();
          undoPixels -= old.w * old.h;
        }
      touch(cel);
      if (!stroke) return flush(true);
      const journaled = writeJournal([...readJournal(), { key: cel.key, seq: cel.seq, ...stroke }]);
      if (!journaled) flush();
    },
    step(cel, back) {
      const patch = (back ? cel.undo : cel.redo).pop();
      if (!patch) return;
      (back ? cel.redo : cel.undo).push(patch);
      const ctx = cel.canvas.getContext('2d');
      ctx.clearRect(patch.x, patch.y, patch.w, patch.h);
      ctx.drawImage(back ? patch.before : patch.after, patch.x, patch.y);
      // احذف سجل الطوارئ لهذا الرسم حتى لا يعيد خطاً تم التراجع عنه
      writeJournal(readJournal().filter(e => e.key !== cel.key));
      touch(cel, 0);
    }
  };
})();

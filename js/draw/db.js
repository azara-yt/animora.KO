// رسومات كل (مشروع/إطار/طبقة) كصورة PNG في IndexedDB
Animora.drawings = (() => {
  const STORE = 'cels';
  let opening;
  const open = () => opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('animora', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }).catch(e => { opening = null; throw e; });
  const run = async (mode, work) => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(STORE, mode);
      const request = work(t.objectStore(STORE));
      t.oncomplete = () => ok(request.result);
      t.onabort = () => no(t.error);
    });
  };
  // طابور واحد يضمن ترتيب القراءة والكتابة
  let queue = Promise.resolve();
  const next = job => {
    const result = queue.then(job);
    queue = result.catch(() => {});
    return result;
  };
  return {
    key: (project, frame, layer) => `${project}/${frame}/${layer}`,
    get: key => next(async () => {
      const r = await run('readonly', s => s.get(key));
      // النسخة السابقة كانت تحفظ الصورة مباشرة
      return r instanceof Blob ? { blob: r, seq: 0 } : r;
    }),
    put(key, canvas, seq, now) {
      // now: ترميز فوري لعمليات لا يغطيها سجل الطوارئ
      const blob = now
        ? Promise.resolve(new Blob([Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), c => c.charCodeAt(0))], { type: 'image/png' }))
        : new Promise(ok => canvas.toBlob(ok));
      return next(async () => {
        const data = await blob;
        if (!data) throw new Error('toBlob');
        return run('readwrite', s => s.put({ blob: data, seq }, key));
      });
    },
    remove: key => next(() => run('readwrite', s => s.delete(key))),
    copy: (from, to) => next(async () => {
      const data = await run('readonly', s => s.get(from));
      if (data) await run('readwrite', s => s.put(data, to));
    })
  };
})();

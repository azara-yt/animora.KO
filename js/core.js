// النواة: التخزين، التنقل، وإنشاء العناصر
window.Animora = { screens: {} };

Animora.el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
Animora.go = name => { location.hash = name; };
// رجوع حقيقي في السجل، حتى لا يعيد زر الهاتف فتح الشاشة السابقة
Animora.back = fallback => {
  if (history.state?.depth > 0) return history.back();
  history.replaceState({ depth: 0 }, '', '#' + fallback);
  Animora.render();
};
Animora.newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

Animora.store = (() => {
  const KEY = 'animora.v1'; // المفتاح نفسه حتى لا تضيع المشاريع القديمة
  const num = (v, min, max, d) => Number(v) >= min && Number(v) <= max ? Math.round(v) : d;
  const list = (a, make) => {
    const items = Array.isArray(a) ? a.filter(Boolean) : [];
    return (items.length ? items : [{}]).map(make);
  };
  const settings = s => ({
    name: String(s.name || '').trim().slice(0, 40) || 'مشروع جديد',
    width: num(s.width, 16, 4096, 1080),
    height: num(s.height, 16, 4096, 1920),
    fps: num(s.fps, 1, 60, 12)
  });
  const normalize = p => {
    const layers = list(p.layers, (l, i) => ({ ...l, id: l.id || Animora.newId(), name: l.name || `الطبقة ${i + 1}`, visible: l.visible !== false,
      opacity: typeof l.opacity === 'number' && l.opacity >= 0 && l.opacity <= 1 ? l.opacity : 1 }));
    const frames = list(p.frames, f => ({ ...f, id: f.id || Animora.newId() }));
    const index = (v, items) => Math.min(num(v, 0, 1e6, 0), items.length - 1);
    return { ...p, ...settings(p), layers, frames,
      layer: index(p.layer, layers), frame: index(p.frame, frames),
      updated: p.updated || Date.now() };
  };

  let data = { projects: [], currentId: null };
  let failed = false;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      data = { ...saved, projects: saved.projects.filter(Boolean).map(normalize) };
    }
  } catch {
    failed = true;
    // احتفظ بنسخة من البيانات التالفة قبل أي حفظ جديد
    try { localStorage.setItem(KEY + '.backup', localStorage.getItem(KEY)); } catch {}
  }
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); failed = false; }
    catch { failed = true; }
  };
  if (!failed && data.projects.length) save();
  const current = () => data.projects.find(p => p.id === data.currentId);

  return {
    all: () => [...data.projects].sort((a, b) => b.updated - a.updated),
    current,
    failed: () => failed,
    open(id) { data.currentId = id; save(); },
    create(s) {
      const p = normalize({ id: Animora.newId(), ...s });
      data.projects.push(p);
      this.open(p.id);
    },
    update(change) {
      const p = current();
      if (!p) return;
      change(p);
      Object.assign(p, settings(p), { updated: Date.now() });
      save();
    }
  };
})();

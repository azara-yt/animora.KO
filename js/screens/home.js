Animora.screens.home = root => {
  const { el, go, store, button, header, warning } = Animora;
  const projects = store.all();
  const card = p => {
    const thumb = el('span', { className: 'thumb' });
    thumb.style.aspectRatio = p.width / p.height;
    return el('button', { type: 'button', className: 'project', onclick: () => { store.open(p.id); go('editor'); } },
      el('span', { className: 'thumbbox' }, thumb),
      el('span', {},
        el('strong', { textContent: p.name, dir: 'auto' }),
        el('small', {}, el('bdi', { textContent: `${p.width}×${p.height}` }), `، ${p.fps} إطار/ث`),
        el('small', { textContent: 'آخر تعديل: ' + new Date(p.updated).toLocaleDateString('ar') })));
  };
  root.append(
    header('Animora', null, Animora.iconButton('settings', 'إعدادات التطبيق', () => go('app-settings'))),
    el('div', { className: 'scroll' },
      ...warning(),
      el('h2', { textContent: `مشاريعي (${projects.length})` }),
      ...(projects.length ? projects.map(card)
        : [el('p', { className: 'muted', textContent: 'لا توجد مشاريع بعد. اضغط + لإنشاء أول مشروع.' })])),
    el('nav', { className: 'bar' },
      button('3D (قريباً)', () => go('three')),
      button('+', () => go('new'), { className: 'fab', ariaLabel: 'مشروع جديد' }),
      button('Editing (قريباً)', () => go('editing'))));
};

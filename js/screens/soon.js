const comingSoon = title => root => {
  const { el, go } = Animora;
  root.append(
    el('header', {}, el('button', { textContent: 'رجوع', onclick: () => go('home') }), el('h1', { textContent: title })),
    el('div', { className: 'scroll' }, el('p', { textContent: 'Coming Soon، هذا القسم قيد التخطيط.' })));
};
Animora.screens.three = comingSoon('قسم 3D');
Animora.screens.editing = comingSoon('قسم Editing');

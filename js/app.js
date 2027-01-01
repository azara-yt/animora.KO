// الموجّه: اسم الشاشة يؤخذ من رابط الصفحة، فيعمل زر الرجوع في الهاتف
Animora.render = () => {
  const root = document.getElementById('app');
  Animora.player?.stop();
  Animora.player = null;
  Animora.surface?.destroy();
  Animora.surface = null;
  root.replaceChildren();
  (Animora.screens[location.hash.slice(1)] || Animora.screens.home)(root);
};
let depth = history.state?.depth || 0;
history.replaceState({ depth }, '');
addEventListener('hashchange', () => {
  if (history.state) depth = history.state.depth;
  else history.replaceState({ depth: ++depth }, '');
  Animora.render();
});
Animora.render();

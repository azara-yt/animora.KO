// عناصر واجهة مشتركة بين الشاشات
Animora.button = (textContent, onclick, props = {}) =>
  Animora.el('button', { type: 'button', textContent, onclick, ...props });

Animora.header = (title, back, ...actions) => {
  const { el, button } = Animora;
  return el('header', {},
    ...(back ? [button('→', () => Animora.back(back), { ariaLabel: 'رجوع', className: 'icon' })] : []),
    el('h1', { textContent: title }), ...actions);
};

Animora.warning = () => Animora.store.failed()
  ? [Animora.el('p', { className: 'warn', role: 'alert', textContent: 'تعذّر الحفظ أو القراءة من الجهاز. قد لا تبقى التغييرات بعد الإغلاق.' })]
  : [];

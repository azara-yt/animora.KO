// إعدادات التطبيق، منفصلة عن إعدادات المشروع والأنيميشن
(() => {
  const { el, go, button, header } = Animora;
  const KEY = 'animora.app', root = document.documentElement;
  const originalTheme = root.getAttribute('data-theme');
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY))?.bg || null; } catch { return null; } };
  let bg = load();
  // يغيّر خلفية الواجهة فقط، ولون النص حسب سطوعها. مساحة الرسم تبقى بيضاء
  const apply = () => {
    const names = ['--bg', '--panel', '--ink', '--muted', '--line'];
    if (!/^#[0-9a-f]{6}$/i.test(bg || '')) {
      names.forEach(n => root.style.removeProperty(n));
      originalTheme ? root.setAttribute('data-theme', originalTheme) : root.removeAttribute('data-theme');
      return;
    }
    const [r, g, b] = [1, 3, 5].map(i => (parseInt(bg.slice(i, i + 2), 16) / 255) ** 2.2);
    const dark = .2126 * r + .7152 * g + .0722 * b < .18;
    const ink = dark ? '#ffffff' : '#000000';
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    [bg, `color-mix(in srgb, ${bg} 90%, ${dark ? '#000' : '#fff'})`, ink, ink, `color-mix(in srgb, ${ink} 35%, ${bg})`]
      .forEach((value, i) => root.style.setProperty(names[i], value));
  };
  const set = value => {
    bg = value;
    apply();
    try { localStorage.setItem(KEY, JSON.stringify({ bg })); return true; } catch { return false; }
  };
  apply();

  Animora.screens['app-settings'] = screen => {
    const status = el('p', { role: 'status', className: 'status' });
    const choose = value => {
      status.textContent = set(value) ? '' : 'تعذّر حفظ اللون على الجهاز';
      picker.value = value || '#d9dbde';
      swatches.forEach(([v, b]) => b.ariaPressed = String(v === bg));
    };
    const swatches = [['رمادي فاتح', '#d9dbde'], ['أبيض دافئ', '#f4efe6'], ['أزرق سماوي', '#cfe3f5'], ['أخضر نعناعي', '#d3ecdc'], ['وردي', '#f3d9e2'], ['بنفسجي', '#ded6f3'], ['كحلي', '#1f2a44'], ['فحمي', '#2b2d31'], ['أسود', '#101114']]
      .map(([label, value]) => {
        const b = button('', () => choose(value), { className: 'swatch', ariaLabel: label, title: label, ariaPressed: String(value === bg) });
        b.style.background = value;
        return [value, b];
      });
    const picker = el('input', { type: 'color', value: bg || '#d9dbde', ariaLabel: 'لون مخصص', onchange: e => choose(e.target.value) });
    const links = Animora.social.map(({ name, url, logo }) => button(logo ? '' : name, () => {
      if (/^https:\/\/[^\s]+$/.test(url)) window.open(url, '_blank', 'noopener');
      else status.textContent = `رابط ${name} سيُضاف قريباً`;
    }, { className: 'social', ariaLabel: name }));
    links.forEach((b, i) => { if (Animora.social[i].logo) b.append(el('img', { src: Animora.social[i].logo, alt: '' })); });
    const colors = el('div', { className: 'oniondetails', hidden: true },
      el('h2', { textContent: 'لون خلفية التطبيق' }),
      el('div', { className: 'swatches' }, ...swatches.map(s => s[1])),
      el('label', { className: 'optionrow' }, 'لون مخصص', picker),
      button('استعادة اللون الأصلي', () => choose(null)));
    screen.append(
      header('إعدادات التطبيق', 'home'),
      el('div', { className: 'scroll' },
        el('label', { className: 'optionrow' }, 'إعدادات الألوان', el('input', { type: 'checkbox', onchange: e => colors.hidden = !e.target.checked })),
        colors,
        status,
        el('footer', {}, el('h2', { textContent: 'تابعنا' }), el('div', { className: 'socials', dir: 'ltr' }, ...links))));
  };
})();

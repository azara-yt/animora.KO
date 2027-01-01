// نموذج واحد للإنشاء ولتعديل الإعدادات
const projectForm = editing => root => {
  const { el, go, store, button, header, warning } = Animora;
  const p = editing ? store.current() : { name: 'مشروع جديد', width: 1080, height: 1920, fps: 12 };
  if (!p) return go('home');
  const select = (options, value) => {
    if (!options.some(o => o[0] === value)) options.push([value, value]);
    const s = el('select', {}, ...options.map(([v, t]) => el('option', { value: v, textContent: t })));
    s.value = value;
    return s;
  };
  const name = el('input', { value: p.name, maxLength: 40, dir: 'auto' });
  const presets = [['1080x1920', 'طولي 9:16'], ['1920x1080', 'أفقي 16:9'], ['1080x1080', 'مربع 1:1'], ['720x1280', 'طولي HD'], ['1280x720', 'أفقي HD'], ['1080x1350', 'منشور 4:5'], ['1600x1200', 'أفقي 4:3'], ['custom', 'مخصص']];
  const size = select(presets, presets.some(o => o[0] === `${p.width}x${p.height}`) ? `${p.width}x${p.height}` : 'custom');
  const dimension = (label, value) => {
    const input = el('input', { type: 'number', min: 16, max: 4096, value, ariaLabel: label, oninput: () => size.value = 'custom' });
    return [input, el('label', {}, label, input)];
  };
  const [wide, wideField] = dimension('العرض (بكسل)', p.width), [tall, tallField] = dimension('الارتفاع (بكسل)', p.height);
  size.onchange = () => { if (size.value !== 'custom') [wide.value, tall.value] = size.value.split('x'); };
  const sizeRow = el('div', { className: 'row pair' }, wideField, tallField);
  const fps = select([['12', '12'], ['24', '24'], ['30', '30']], String(p.fps));
  const alert_ = el('p', { role: 'status', className: 'status' });
  const submit = async e => {
    e.preventDefault();
    const width = Math.round(wide.value), height = Math.round(tall.value);
    if (!(width >= 16 && height >= 16 && width <= 4096 && height <= 4096 && width * height <= 8.3e6))
      return alert_.textContent = 'الأبعاد من 16 إلى 4096، ومجموع البكسلات لا يتجاوز 8.3 مليون';
    // نسخة احتياطية كاملة قبل تغيير الحجم
    let drawn = false;
    if (editing && (width !== p.width || height !== p.height)) {
      Animora.cels.flush(true);
      for (const f of p.frames) for (const l of p.layers)
        drawn ||= !!await Animora.drawings.get(Animora.drawings.key(p.id, f.id, l.id));
    }
    if (drawn) {
      alert_.textContent = 'جارٍ حفظ نسخة احتياطية…';
      try {
        await Animora.formats.import(await Animora.formats.project(p));
        store.update(x => x.name = `${p.name.slice(0, 25)} (قبل تغيير الحجم)`);
        store.open(p.id);
      } catch { store.open(p.id); return alert_.textContent = 'تعذّرت النسخة الاحتياطية، فلم يتغير الحجم'; }
    }
    const values = { name: name.value, width, height, fps: Number(fps.value) };
    if (editing) {
      store.update(x => Object.assign(x, values));
      Animora.back('editor');
    } else {
      store.create(values);
      // المحرر يحل محل نموذج الإنشاء في السجل
      history.replaceState(history.state, '', '#editor');
      Animora.render();
    }
  };
  // تُحفظ خيارات قشر البصل فور تغييرها
  const onionSection = () => {
    const s = Animora.onionSettings(p);
    const set = (key, value) => { store.update(x => x.onion = { ...x.onion, [key]: value }); };
    const check = (key, text) => el('label', { className: 'check' },
      el('input', { type: 'checkbox', checked: s[key], onchange: e => set(key, e.target.checked) }), text);
    const side = (key, title) => {
      const out = el('bdi', { textContent: Math.round(s[key + 'Opacity'] * 100) + '%' });
      const count = el('select', { onchange: e => set(key + 'Count', Number(e.target.value)) },
        ...[1, 2, 3].map(v => el('option', { value: v, textContent: v })));
      count.value = s[key + 'Count'];
      return el('fieldset', {}, el('legend', { textContent: title }),
        check(key, `إظهار ${title}`),
        el('label', {}, el('span', {}, 'الشفافية ', out), el('input', { type: 'range', min: 5, max: 80, value: Math.round(s[key + 'Opacity'] * 100), ariaLabel: `شفافية ${title}`,
          oninput: e => out.textContent = e.target.value + '%', onchange: e => set(key + 'Opacity', e.target.value / 100) })),
        el('label', {}, `عدد الإطارات (${title})`, count));
    };
    const details = el('div', { className: 'oniondetails', hidden: !s.on }, side('prev', 'الإطار السابق'), side('next', 'الإطار التالي'),
      el('small', { textContent: 'السابق بالأحمر والتالي بالأخضر.' }));
    const master = el('label', { className: 'optionrow' }, 'قشر البصل (Onion Skin)',
      el('input', { type: 'checkbox', checked: s.on, onchange: e => {
        set('on', e.target.checked);
        details.hidden = !e.target.checked; // الإخفاء لا يمس القيم المحفوظة
      } }));
    return el('section', { className: 'onionbox' }, master, details);
  };
  // عند التعديل تكون الحقول مطوية، وتبقى قيمها كما هي عند الإخفاء
  const fields = () => {
    const items = [
      el('label', {}, 'اسم المشروع', name),
      el('label', {}, 'المقاس', size),
      sizeRow, alert_,
      el('label', {}, 'عدد الإطارات في الثانية', fps),
      el('button', { className: 'primary', textContent: editing ? 'حفظ التغييرات' : 'إنشاء المشروع' })];
    if (!editing) {
      const alertLine = el('p', { role: 'status', className: 'status' });
      return [...items, el('label', { className: 'optionrow' }, 'فتح ملف مشروع (.animora)',
        el('input', { type: 'file', accept: '.animora,application/json', hidden: true,
          onchange: e => Animora.formats.import(e.target.files[0]).then(() => { history.replaceState(history.state, '', '#editor'); Animora.render(); },
            err => alertLine.textContent = err.message || 'تعذّر فتح الملف') })), alertLine];
    }
    const box = el('div', { className: 'oniondetails', hidden: true }, ...items);
    const toggle = button('إعدادات المشروع', () => {
      box.hidden = !box.hidden;
      toggle.ariaExpanded = String(!box.hidden);
    }, { ariaExpanded: 'false' });
    return [toggle, box];
  };
  root.append(
    header(editing ? 'إعدادات المشروع' : 'مشروع جديد', editing ? 'editor' : 'home'),
    el('form', { className: 'scroll', onsubmit: submit },
      ...warning(),
      ...fields(),
      ...(editing ? [button('تصدير العمل', () => go('export'), { type: 'button' }), onionSection()] : [])));
};
Animora.screens.new = projectForm(false);
Animora.screens['edit-project'] = projectForm(true);

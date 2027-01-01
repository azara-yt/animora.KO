Animora.screens.export = root => {
  const { el, go, store, button, header, formats: X } = Animora;
  const p = store.current();
  if (!p) return go('home');
  // محرك الإطارات يحتاج رسّام سجل الطوارئ من المحرر
  if (!Animora.paint) return Animora.back('editor');
  const select = list => el('select', {}, ...list.map(([value, textContent]) => el('option', { value, textContent })));
  const number = (value, max) => el('input', { type: 'number', min: 1, max, value });
  const field = (text, input) => el('label', {}, text, input);
  const format = select([['gif', 'GIF متحرك'], ['mp4', 'فيديو MP4'], ['png', 'تسلسل PNG (ملف ZIP)'], ['sprite', 'Sprite Sheet'], ['project', 'مشروع Animora']]);
  const from = number(1, p.frames.length), to = number(p.frames.length, p.frames.length);
  const max = Math.max(p.width, p.height);
  const side = select([...new Set([max, 1080, 720, 480].filter(v => v <= max))].map(v => {
    const s = v / max;
    return [v, `${Math.round(p.width * s)}×${Math.round(p.height * s)}`];
  }));
  if (max > 720) side.value = 720;
  const transparent = el('input', { type: 'checkbox', checked: true }), color = el('input', { type: 'color', value: '#ffffff' });
  const layout = select([['grid', 'شبكة'], ['row', 'صف واحد'], ['column', 'عمود واحد']]), columns = number(4, 100);
  const name = el('input', { value: p.name, maxLength: 60, dir: 'auto' });
  const preview = el('canvas', { className: 'preview', width: 1, height: 1 });
  const status = el('p', { role: 'status', className: 'status' });
  const saveButton = button('حفظ الملف', null, { className: 'primary', hidden: true });
  const rangeField = el('div', { className: 'row pair' }, field('من إطار', from), field('إلى إطار', to));
  const sizeField = field('الأبعاد', side);
  const bgField = el('div', {}, el('label', { className: 'check' }, transparent, 'خلفية شفافة'), field('لون الخلفية', color));
  const spriteField = el('div', { className: 'row pair' }, field('الترتيب', layout), field('الأعمدة', columns));

  const options = () => {
    const clamp = v => Math.min(p.frames.length, Math.max(1, Math.round(v) || 1));
    const a = clamp(from.value), b = clamp(to.value);
    const clear = transparent.checked && format.value !== 'mp4';
    return { from: Math.min(a, b) - 1, to: Math.max(a, b) - 1, side: Number(side.value), bg: clear ? null : color.value, layout: layout.value, columns: Number(columns.value) };
  };

  let version = 0, timer = 0;
  const refresh = async () => {
    const mine = ++version, f = format.value;
    clearInterval(timer);
    saveButton.hidden = true;
    status.textContent = f === 'mp4' && !X.mp4Type() ? 'هذا الجهاز لا يدعم تسجيل MP4 (H.264)' : '';
    make.disabled = f === 'mp4' && !X.mp4Type();
    rangeField.hidden = sizeField.hidden = preview.hidden = bgField.hidden = f === 'project';
    spriteField.hidden = f !== 'sprite';
    transparent.parentElement.hidden = f === 'mp4';
    if (f === 'project') return;
    const o = { ...options(), side: 320 }, images = [];
    for (let i = o.from; i <= o.to && images.length < 60; i++) {
      images.push(await X.frame(p, i, o));
      if (mine !== version || !preview.isConnected) return;
    }
    let n = 0;
    const draw = () => {
      if (!preview.isConnected) return clearInterval(timer);
      const image = images[n++ % images.length];
      preview.width = image.width;
      preview.height = image.height;
      preview.getContext('2d').drawImage(image, 0, 0);
    };
    draw();
    timer = setInterval(draw, 1000 / p.fps);
  };

  const make = button('إنشاء الملف', async () => {
    const f = format.value, o = options();
    body.inert = true;
    saveButton.hidden = true;
    try {
      const blob = await X[f](p, o, i => status.textContent = `جارٍ تجهيز الإطار ${i + 1}…`);
      const extension = { gif: 'gif', mp4: 'mp4', png: 'zip', sprite: 'png', project: 'animora' }[f];
      const filename = `${name.value.trim().replace(/[\\/:*?"<>|]/g, '_') || 'animora'}.${extension}`;
      status.textContent = `جاهز: ${(blob.size / 1024).toFixed(0)} ك.ب`;
      saveButton.hidden = false;
      saveButton.onclick = () => Animora.saveFile(filename, blob).then(
        () => status.textContent = 'تم تسليم الملف للحفظ',
        e => status.textContent = e.name === 'AbortError' ? 'أُلغي الحفظ' : 'تعذّر حفظ الملف على هذا الجهاز');
    } catch (e) { status.textContent = e.message || 'فشل التصدير'; }
    body.inert = false;
  }, { className: 'primary' });

  const body = el('div', { className: 'scroll' },
    field('الصيغة', format), preview, el('small', { textContent: `السرعة: ${p.fps} إطار/ث` }),
    rangeField, sizeField, bgField, spriteField, field('اسم الملف', name), make, status, saveButton);
  body.onchange = e => { if (e.target !== name) refresh(); };
  root.append(header('تصدير', 'edit-project'), body);
  refresh();
};

// مكان الحفظ: نافذة النظام إن توفرت، وإلا التنزيل المعتاد
Animora.saveFile = async (name, blob) => {
  // داخل تطبيق Android: كتابة الملف ثم فتح نافذة المشاركة والحفظ
  if (window.Capacitor?.isNativePlatform?.()) {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    const base64 = part => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(part); });
    const write = async directory => {
      const path = `Animora/${name}`, step = 3 * 1024 * 1024; // مضاعف 3 لسلامة Base64
      await Filesystem.writeFile({ path, directory, data: await base64(blob.slice(0, step)), recursive: true });
      for (let i = step; i < blob.size; i += step) await Filesystem.appendFile({ path, directory, data: await base64(blob.slice(i, i + step)) });
      return (await Filesystem.getUri({ path, directory })).uri;
    };
    const uri = await write('CACHE');
    await write('DOCUMENTS').catch(() => {});
    return Share.share({ title: name, files: [uri] });
  }
  const downloads = await window.claude?.use?.('downloads');
  if (downloads) return downloads.save({ filename: name, data: blob });
  if (window.showSaveFilePicker) {
    const handle = await showSaveFilePicker({ suggestedName: name });
    const writer = await handle.createWritable();
    await writer.write(blob);
    return writer.close();
  }
  const a = Animora.el('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};

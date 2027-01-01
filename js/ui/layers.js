// لوحة الطبقات: صور مصغرة وسحب لإعادة الترتيب. الأعلى في القائمة هو الأمامي
(() => {
  const { el, button, store, drawings } = Animora;
  const SIDE = 96;

  // تُبنى المصغرة مرة لكل تعديل وتُحفظ مع الرسم في الذاكرة
  const thumbnail = cel => {
    if (cel.thumb?.version === cel.seq) return cel.thumb;
    let source = cel.canvas;
    const scale = SIDE / Math.max(source.width, source.height);
    const w = Math.max(1, Math.round(source.width * scale)), h = Math.max(1, Math.round(source.height * scale));
    const draw = (width, height, options) => {
      const c = el('canvas', { width, height }), ctx = c.getContext('2d', options);
      ctx.drawImage(source, 0, 0, width, height);
      return c;
    };
    // تصغير على مراحل حتى لا تختفي الخطوط الرفيعة
    while (source.width > w * 2) source = draw(Math.ceil(source.width / 2), Math.ceil(source.height / 2));
    const canvas = draw(w, h, { willReadFrequently: true });
    const empty = !canvas.getContext('2d').getImageData(0, 0, w, h).data.some((v, i) => i % 4 === 3 && v);
    return cel.thumb = { canvas, empty, version: cel.seq };
  };

  Animora.createLayers = ({ project: p, surface, change }) => {
    // إعادة التسمية مكان الاسم نفسه، دون إعادة رسم الشاشة
    const rename = (target, layer) => {
      const input = el('input', { value: layer.name, maxLength: 30, ariaLabel: 'اسم الطبقة المحددة', dir: 'auto', className: 'grow rename' });
      input.onkeydown = e => e.key === 'Enter' && input.blur();
      input.onblur = () => {
        const name = input.value.trim() || layer.name;
        store.update(x => x.layers.find(l => l.id === layer.id).name = name);
        target.textContent = name;
        input.replaceWith(target);
      };
      target.replaceWith(input);
      input.focus();
    };
    const rows = p.layers.map((l, i) => {
      const image = el('canvas', { width: 1, height: 1 });
      const note = el('small', { textContent: '…' });
      const handle = button('≡', null, { className: 'handle', ariaLabel: `ترتيب ${l.name}` });
      const row = el('div', { className: 'row layer' }, handle,
        el('span', { className: 'layerthumb' }, image, note),
        button(l.name, e => i === p.layer ? rename(e.currentTarget, l) : change(x => x.layer = i), { className: 'grow', ariaPressed: String(i === p.layer), title: i === p.layer ? 'اضغط لإعادة التسمية' : '' }),
        Animora.iconButton(l.visible ? 'eye' : 'eyeoff', l.visible ? 'ظاهرة' : 'مخفية', () => change(x => x.layers[i].visible = !l.visible)));
      row.dataset.id = l.id;
      const percent = Math.round(l.opacity * 100);
      const out = el('bdi', { textContent: percent + '%' });
      image.style.opacity = l.opacity;
      if (i === p.layer) row.append(button(Animora.layerSettings ? '▴' : '▾', () => {
        Animora.layerSettings = !Animora.layerSettings;
        Animora.render();
      }, { className: 'arrow', ariaLabel: 'إعدادات الطبقة', ariaExpanded: String(!!Animora.layerSettings) }));
      if (i === p.layer && Animora.layerSettings) row.append(el('label', { className: 'layeropacity' }, 'الشفافية', el('input', {
        type: 'range', min: 0, max: 100, value: percent, ariaLabel: `شفافية ${l.name}`,
        // أثناء السحب: تغيير CSS فقط. عند الإفلات: حفظ
        oninput: e => {
          const value = e.target.value / 100;
          out.textContent = e.target.value + '%';
          image.style.opacity = value;
          surface.setOpacity(l.id, value);
        },
        onchange: e => {
          store.update(x => x.layers[i].opacity = e.target.value / 100);
          surface.onion();
          if (store.failed()) Animora.render();
        }
      }), out));
      return row;
    }).reverse();
    const list = el('div', { className: 'layerlist' }, ...rows);

    const refresh = () => {
      if (!Animora.showLayers) return;
      for (const row of list.children) {
        const cel = surface.cel(row.dataset.id);
        cel.ready.then(() => {
          const t = thumbnail(cel), [image, note] = row.querySelector('.layerthumb').children;
          if (image.dataset.version === String(t.version)) return;
          image.dataset.version = t.version;
          image.width = t.canvas.width;
          image.height = t.canvas.height;
          image.getContext('2d').drawImage(t.canvas, 0, 0);
          note.textContent = t.empty ? 'فارغة' : '';
        }, () => row.querySelector('small').textContent = '!');
      }
    };

    // يحفظ ترتيب الصفوف. المعرفات ثابتة فلا تتأثر الرسومات ولا سجل التراجع
    const saveOrder = () => {
      const ids = [...list.children].map(r => r.dataset.id).reverse();
      if (ids.every((id, i) => id === p.layers[i].id)) return;
      const active = p.layers[p.layer].id;
      change(x => {
        x.layers = ids.map(id => x.layers.find(l => l.id === id));
        x.layer = ids.indexOf(active);
      });
    };

    for (const row of rows) {
      const handle = row.firstChild;
      handle.onpointerdown = down => {
        if (down.button !== 0) return;
        down.preventDefault();
        row.classList.add('dragging');
        const move = e => {
          if (e.pointerId !== down.pointerId) return;
          const panel = list.parentElement, box = panel.getBoundingClientRect();
          if (e.clientY < box.top + 24) panel.scrollTop -= 12;
          if (e.clientY > box.bottom - 24) panel.scrollTop += 12;
          const next = [...list.children].find(r => {
            const b = r.getBoundingClientRect();
            return r !== row && e.clientY < b.top + b.height / 2;
          });
          if (next !== row.nextElementSibling) list.insertBefore(row, next || null);
        };
        const end = e => {
          if (e.pointerId !== down.pointerId) return;
          removeEventListener('pointermove', move);
          removeEventListener('pointerup', end);
          removeEventListener('pointercancel', end);
          row.classList.remove('dragging');
          if (e.type === 'pointerup') saveOrder();
          else Animora.render();
        };
        addEventListener('pointermove', move);
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
      };
      // لوحة المفاتيح: سهم أعلى أو أسفل
      handle.onkeydown = e => {
        const other = e.key === 'ArrowUp' ? row.previousElementSibling : e.key === 'ArrowDown' ? row.nextElementSibling : null;
        if (!other) return;
        e.preventDefault();
        e.key === 'ArrowUp' ? other.before(row) : other.after(row);
        saveOrder();
      };
    }

    let timer;
    Animora.cels.onTouch(() => { clearTimeout(timer); timer = setTimeout(refresh, 60); });
    refresh();
    return list;
  };
})();

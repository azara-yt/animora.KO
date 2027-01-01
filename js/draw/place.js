// وضع عنصر (صورة أو نص) بالسحب والتحجيم والتدوير قبل تثبيته
(() => {
  const { el } = Animora;
  const start = ({ p, t, draw, fields = [], okText, cancelText, confirm }) => {
    const surface = Animora.surface;
    const overlay = el('canvas', { className: 'placing', width: p.width, height: p.height });
    const ctx = overlay.getContext('2d');
    let drag = null;
    const paint = () => {
      ctx.clearRect(0, 0, p.width, p.height);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle * Math.PI / 180);
      draw(ctx, t.size / 100);
      ctx.restore();
    };
    const slider = (text, key, min, max) => el('label', {}, text, el('input', { type: 'range', min, max, value: t[key], ariaLabel: text,
      oninput: e => { t[key] = Number(e.target.value); paint(); } }));
    const bar = el('div', { className: 'placebar' }, ...fields.map(f => f(paint)),
      slider('الحجم', 'size', 5, 300), slider('الدوران', 'angle', -180, 180),
      Animora.button(okText, async () => { bar.inert = true; await confirm(overlay); bar.inert = false; }, { className: 'primary' }),
      Animora.button(cancelText, () => Animora.render()));
    const root = document.getElementById('app');
    root.querySelectorAll('header > :not(:first-child), .tools, .brush, .panel').forEach(n => n.inert = true);
    root.querySelector('.brush').hidden = true;
    root.querySelector('.stage').before(bar);
    surface.board.append(overlay);
    surface.place({
      down: point => drag = { point, x: t.x, y: t.y },
      move: point => { if (!drag) return; t.x = drag.x + point.x - drag.point.x; t.y = drag.y + point.y - drag.point.y; paint(); },
      up: () => drag = null
    });
    paint();
  };

  Animora.importImage = async file => {
    if (!file) return;
    const image = new Image();
    image.src = URL.createObjectURL(file);
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error();
      await image.decode();
    } catch { return Animora.surface.message('تعذّر فتح الصورة. الصيغ المدعومة: PNG وJPG وWebP'); }
    finally { URL.revokeObjectURL(image.src); }
    Animora.showLayers = false;
    Animora.render();
    const p = Animora.store.current();
    const fit = Math.min(1, p.width / image.width, p.height / image.height);
    start({ p, t: { x: p.width / 2, y: p.height / 2, size: 100, angle: 0 }, okText: 'تثبيت الصورة', cancelText: 'إلغاء الصورة',
      draw: (ctx, s) => ctx.drawImage(image, -image.width * fit * s / 2, -image.height * fit * s / 2, image.width * fit * s, image.height * fit * s),
      confirm: async overlay => {
        const layer = { id: Animora.newId(), name: `صورة ${p.layers.length + 1}`, visible: true, opacity: 1 };
        try { await Animora.drawings.put(Animora.drawings.key(p.id, p.frames[p.frame].id, layer.id), overlay, 0); }
        catch { return Animora.surface.message('تعذّر حفظ الصورة على الجهاز'); }
        Animora.store.update(x => { x.layers.push(layer); x.layer = x.layers.length - 1; });
        Animora.render();
      } });
  };

  // النص يُرسم في الطبقة الحالية ويمكن التراجع عنه
  Animora.placeText = point => {
    const p = Animora.store.current();
    let text = '';
    const base = Math.max(16, Math.round(Math.min(p.width, p.height) / 12));
    start({ p, t: { x: point.x, y: point.y, size: 100, angle: 0 }, okText: 'تثبيت النص', cancelText: 'إلغاء النص',
      fields: [paint => el('textarea', { rows: 2, ariaLabel: 'النص', placeholder: 'اكتب النص هنا', dir: 'auto', className: 'textfield', oninput: e => { text = e.target.value; paint(); } })],
      draw: (ctx, s) => {
        const size = base * s, lines = text.split('\n');
        ctx.font = `${size}px system-ui, Tahoma, sans-serif`;
        ctx.fillStyle = p.color || '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.3));
      },
      confirm: overlay => { if (text.trim()) Animora.surface.stamp(overlay); Animora.render(); } });
  };
})();

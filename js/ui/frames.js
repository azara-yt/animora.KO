// صور مصغرة للإطارات، محفوظة في IndexedDB وتتحدث مع الرسم
(() => {
  const { el, drawings, cels } = Animora;
  const memory = new Map();
  let turn = 0, timer;
  const key = (p, frame) => `thumb/${p.id}/${frame.id}`;
  // أي تغيير في ترتيب الطبقات أو ظهورها أو شفافيتها يبطل المصغرة المحفوظة
  const signature = p => JSON.stringify([2, p.width, p.height, p.layers.map(l => [l.id, l.visible, l.opacity])]);

  const render = async (p, index) => {
    let source = await Animora.renderFrame(p, index, Animora.paint, 384);
    for (let step = 0; step < 2; step++) {
      const half = el('canvas', { width: Math.max(1, source.width >> 1), height: Math.max(1, source.height >> 1) });
      half.getContext('2d').drawImage(source, 0, 0, half.width, half.height);
      source = half;
    }
    const ctx = source.getContext('2d'), pixels = ctx.getImageData(0, 0, source.width, source.height), d = pixels.data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] = 255 * (d[i] / 255) ** .35;
    ctx.putImageData(pixels, 0, 0);
    return source;
  };
  const show = (target, source) => {
    target.width = source.width;
    target.height = source.height;
    target.getContext('2d').drawImage(source, 0, 0);
    target.dataset.ready = '1';
  };

  Animora.frameThumbs = (p, buttons, surface) => {
    const mine = ++turn, sig = signature(p);
    const images = buttons.map(b => {
      const image = el('canvas', { className: 'framethumb', width: 1, height: 1 });
      b.prepend(image);
      return image;
    });
    const update = async (index, fresh) => {
      const id = key(p, p.frames[index]);
      let thumb = !fresh && memory.get(id)?.sig === sig && memory.get(id).canvas;
      if (!thumb && !fresh) {
        const saved = await drawings.get(id);
        if (saved?.seq === sig) {
          const bitmap = await createImageBitmap(saved.blob);
          thumb = el('canvas', { width: bitmap.width, height: bitmap.height });
          thumb.getContext('2d').drawImage(bitmap, 0, 0);
        }
      }
      const rendered = !thumb && (thumb = await render(p, index));
      memory.set(id, { sig, canvas: thumb });
      // العرض أولاً، والحفظ لا يؤخر ظهور المصغرة
      if (mine === turn) show(images[index], thumb);
      if (rendered) drawings.put(id, thumb, sig).catch(() => {});
    };
    cels.onTouch(cel => {
      if (cel.key.split('/')[1] !== p.frames[p.frame].id) return;
      clearTimeout(timer);
      timer = setTimeout(() => mine === turn && update(p.frame, true).catch(() => {}), 120);
    }, 'frames');
    (async () => {
      // الإطار الحالي أولاً، ويُعاد رسمه دائماً ليبقى مطابقاً
      for (const i of [p.frame, ...p.frames.keys()].filter((v, n, a) => a.indexOf(v) === n)) {
        if (mine !== turn) return;
        await update(i, i === p.frame).catch(() => {});
        cels.trim(new Set([...surface.board.children]));
      }
    })();
  };
  Animora.removeThumb = (p, frame) => { memory.delete(key(p, frame)); drawings.remove(key(p, frame)).catch(() => {}); };
})();

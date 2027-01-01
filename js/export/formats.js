// صيغ التصدير. تقرأ الرسومات فقط ولا تعدّل المشروع
(() => {
  const { el, cels, drawings } = Animora;
  const X = Animora.formats = {};
  const pause = () => new Promise(ok => setTimeout(ok));
  const toBlob = c => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('الصورة أكبر من قدرة الجهاز'))));

  // إطار واحد بالمقاس المطلوب، دون قشر البصل. bg فارغة تعني شفافية
  X.frame = async (p, i, { side, bg }) => {
    const image = await Animora.renderFrame(p, i, Animora.paint, side);
    cels.trim(new Set());
    if (!bg) return image;
    const out = el('canvas', { width: image.width, height: image.height }), ctx = out.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(image, 0, 0);
    return out;
  };
  const range = o => Array.from({ length: o.to - o.from + 1 }, (_, n) => o.from + n);

  // ملف ZIP دون ضغط (صور PNG مضغوطة أصلاً)
  const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const le = (v, size) => Array.from({ length: size }, (_, i) => (v >>> (8 * i)) & 255);
  const zip = files => {
    const parts = [], central = [];
    let offset = 0;
    for (const [name, data] of files) {
      let crc = -1;
      for (const b of data) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
      const n = new TextEncoder().encode(name);
      const common = [...le(20, 2), ...le(0x800, 2), ...le(0, 2), ...le(0, 2), ...le(33, 2), ...le(~crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(n.length, 2), ...le(0, 2)];
      central.push(new Uint8Array([...le(0x02014b50, 4), ...le(20, 2), ...common, ...le(0, 10), ...le(offset, 4)]), n);
      parts.push(new Uint8Array([...le(0x04034b50, 4), ...common]), n, data);
      offset += 30 + n.length + data.length;
    }
    const size = central.reduce((s, c) => s + c.length, 0);
    const end = new Uint8Array([...le(0x06054b50, 4), ...le(0, 4), ...le(files.length, 2), ...le(files.length, 2), ...le(size, 4), ...le(offset, 4), ...le(0, 2)]);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  };

  X.png = async (p, o, progress) => {
    const files = [];
    for (const i of range(o)) {
      progress(i);
      const blob = await toBlob(await X.frame(p, i, o));
      files.push([`frame_${String(i + 1).padStart(4, '0')}.png`, new Uint8Array(await blob.arrayBuffer())]);
    }
    return zip(files);
  };

  X.sprite = async (p, o, progress) => {
    const list = range(o);
    const columns = o.layout === 'row' ? list.length : o.layout === 'column' ? 1 : Math.min(list.length, Math.max(1, o.columns));
    let sheet, ctx;
    for (const [n, i] of list.entries()) {
      progress(i);
      const f = await X.frame(p, i, o);
      if (!sheet) {
        const width = f.width * columns, height = f.height * Math.ceil(list.length / columns);
        if (width * height > 16e6 || Math.max(width, height) > 16000) throw new Error('الصورة المجمعة كبيرة جداً، صغّر المقاس أو قلّل الإطارات أو غيّر الترتيب');
        sheet = el('canvas', { width, height });
        ctx = sheet.getContext('2d');
      }
      ctx.drawImage(f, (n % columns) * f.width, Math.floor(n / columns) * f.height);
    }
    return toBlob(sheet);
  };

  // GIF89a: لوحة 255 لوناً لكل إطار + لون شفاف
  const lzw = pixels => {
    const out = [];
    let bits = 0, count = 0, size = 9, next = 258, table = new Map();
    const emit = code => {
      bits |= code << count;
      count += size;
      while (count >= 8) { out.push(bits & 255); bits >>>= 8; count -= 8; }
    };
    emit(256);
    let prefix = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
      const key = prefix << 8 | pixels[i], code = table.get(key);
      if (code !== undefined) { prefix = code; continue; }
      emit(prefix);
      prefix = pixels[i];
      if (next === 4096) { emit(256); table = new Map(); next = 258; size = 9; }
      else { if (next >= 1 << size) size++; table.set(key, next++); }
    }
    emit(prefix);
    emit(257);
    if (count) out.push(bits & 255);
    return out;
  };
  const indexed = data => {
    const keys = new Int32Array(data.length / 4), found = new Map();
    for (let i = 0; i < keys.length; i++) {
      const j = i * 4;
      const k = keys[i] = data[j + 3] < 128 ? -1 : (data[j] >> 3) << 10 | (data[j + 1] >> 3) << 5 | data[j + 2] >> 3;
      if (k >= 0) found.set(k, (found.get(k) || 0) + 1);
    }
    const rgb = k => [k >> 10, k >> 5 & 31, k & 31].map(v => v << 3 | v >> 2);
    const top = [...found].sort((a, b) => b[1] - a[1]).slice(0, 255).map(e => rgb(e[0]));
    const index = new Map([[-1, 0]]);
    for (const k of found.keys()) {
      const c = rgb(k);
      let best = 0, distance = Infinity;
      top.forEach((t, n) => { const d = (t[0] - c[0]) ** 2 + (t[1] - c[1]) ** 2 + (t[2] - c[2]) ** 2; if (d < distance) { distance = d; best = n; } });
      index.set(k, best + 1);
    }
    const palette = new Uint8Array(768);
    top.forEach((c, n) => palette.set(c, (n + 1) * 3));
    return { palette, pixels: Uint8Array.from(keys, k => index.get(k)) };
  };
  X.gif = async (p, o, progress) => {
    const parts = [], text = s => [...s].map(c => c.charCodeAt(0));
    for (const [n, i] of range(o).entries()) {
      progress(i);
      const f = await X.frame(p, i, o);
      if (!n) parts.push(new Uint8Array([...text('GIF89a'), ...le(f.width, 2), ...le(f.height, 2), 0, 0, 0, 33, 255, 11, ...text('NETSCAPE2.0'), 3, 1, 0, 0, 0]));
      const { palette, pixels } = indexed(f.getContext('2d').getImageData(0, 0, f.width, f.height).data);
      const delay = Math.round((n + 1) * 100 / p.fps) - Math.round(n * 100 / p.fps);
      parts.push(new Uint8Array([33, 249, 4, 9, ...le(delay, 2), 0, 0, 44, 0, 0, 0, 0, ...le(f.width, 2), ...le(f.height, 2), 135]), palette);
      const code = lzw(pixels), blocks = [8];
      for (let j = 0; j < code.length; j += 255) {
        const block = code.slice(j, j + 255);
        blocks.push(block.length, ...block);
      }
      parts.push(new Uint8Array([...blocks, 0]));
      await pause();
    }
    return new Blob([...parts, new Uint8Array([59])], { type: 'image/gif' });
  };

  X.mp4Type = () => ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1'].find(t => window.MediaRecorder?.isTypeSupported(t));
  // يُسجَّل بالزمن الحقيقي عبر مسجل المتصفح
  X.mp4 = async (p, o, progress) => {
    const images = [];
    for (const i of range(o)) { progress(i); images.push(await X.frame(p, i, { ...o, bg: o.bg || '#ffffff' })); }
    const canvas = el('canvas', { width: images[0].width & ~1, height: images[0].height & ~1 }), ctx = canvas.getContext('2d');
    ctx.drawImage(images[0], 0, 0);
    const stream = canvas.captureStream(p.fps);
    const recorder = new MediaRecorder(stream, { mimeType: X.mp4Type(), videoBitsPerSecond: 8e6 });
    const chunks = [];
    recorder.ondataavailable = e => chunks.push(e.data);
    const stopped = new Promise((ok, no) => { recorder.onstop = ok; recorder.onerror = () => no(new Error('فشل تسجيل الفيديو')); });
    recorder.start();
    const start = performance.now();
    for (let n = 0; n <= images.length; n++) {
      ctx.drawImage(images[Math.min(n, images.length - 1)], 0, 0);
      await new Promise(ok => setTimeout(ok, start + (n + 1) * 1000 / p.fps - performance.now()));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach(t => t.stop());
    return new Blob(chunks, { type: 'video/mp4' });
  };

  // ملف المشروع: كل الطبقات (حتى المخفية) بدقتها الأصلية
  X.project = async p => {
    const images = {};
    for (const f of p.frames) for (const l of p.layers) {
      const cel = cels.load(drawings.key(p.id, f.id, l.id), p, Animora.paint);
      await cel.ready;
      images[`${f.id}/${l.id}`] = cel.canvas.toDataURL('image/png');
      cels.trim(new Set());
    }
    return new Blob([JSON.stringify({ format: 'animora', version: 1, project: p, images })], { type: 'application/json' });
  };

  // استيراد كمشروع جديد، فلا يستبدل أي مشروع موجود
  X.import = async file => {
    const data = JSON.parse(await file.text());
    const p = data.project, safe = x => /^[a-z0-9]+$/i.test(x.id);
    if (data.format !== 'animora' || !p?.layers?.every(safe) || !p.frames?.every(safe)) throw new Error('ليس ملف مشروع Animora صالحاً');
    const id = Animora.newId();
    for (const f of p.frames) for (const l of p.layers) {
      const url = data.images?.[`${f.id}/${l.id}`];
      if (!url?.startsWith('data:image/png;base64,')) continue;
      const image = new Image();
      image.src = url;
      await image.decode();
      const c = el('canvas', { width: image.width, height: image.height });
      c.getContext('2d').drawImage(image, 0, 0);
      await drawings.put(drawings.key(id, f.id, l.id), c, 0);
    }
    Animora.store.create({ ...p, id });
  };
})();

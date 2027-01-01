// تعبئة المساحة المتصلة. تعمل في Web Worker حتى لا تتجمد الواجهة
Animora.fill = (() => {
  function flood(d, w, h, sx, sy, tol, rgb, alpha) {
    const seen = new Uint8Array(w * h), start = (sy * w + sx) * 4, t = d.slice(start, start + 4);
    const match = i => Math.abs(d[i*4]-t[0]) <= tol && Math.abs(d[i*4+1]-t[1]) <= tol && Math.abs(d[i*4+2]-t[2]) <= tol && Math.abs(d[i*4+3]-t[3]) <= tol;
    const stack = [sy * w + sx], edge = [];
    let x1 = w, y1 = h, x2 = 0, y2 = 0;
    const paint = (i, under) => {
      const j = i * 4, a = d[j+3] / 255;
      const top = under ? a : alpha, bottom = under ? alpha : a, out = top + bottom * (1 - top);
      for (let c = 0; c < 3; c++) d[j+c] = ((under ? d[j+c] : rgb[c]) * top + (under ? rgb[c] : d[j+c]) * bottom * (1 - top)) / (out || 1);
      d[j+3] = out * 255;
      const x = i % w, y = i / w | 0;
      if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
    };
    while (stack.length) {
      let i = stack.pop();
      if (seen[i] || !match(i)) continue;
      const row = i - i % w;
      while (i > row && !seen[i-1] && match(i-1)) i--;
      let up = false, down = false;
      if (i > row) edge.push(i - 1);
      for (; i < row + w && !seen[i] && match(i); i++) {
        seen[i] = 1; paint(i);
        for (const [n, key] of [[i - w, 0], [i + w, 1]]) {
          if (n < 0 || n >= w * h) continue;
          const open = !seen[n] && match(n);
          if (open && !(key ? down : up)) stack.push(n);
          if (!open && !seen[n]) edge.push(n);
          if (key) down = open; else up = open;
        }
      }
      if (i < row + w && !seen[i]) edge.push(i);
    }
    // بكسل واحد تحت الحواف الناعمة لمنع الهالة البيضاء
    for (const i of edge) if (!seen[i]) { seen[i] = 1; paint(i, true); }
    return { data: d, rect: { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 } };
  }
  const direct = args => new Promise(ok => setTimeout(() => ok(flood(...args))));
  return args => new Promise((ok, no) => {
    try {
      const url = URL.createObjectURL(new Blob([`const flood=${flood};onmessage=e=>{const r=flood(...e.data);postMessage(r,[r.data.buffer])}`]));
      const worker = new Worker(url);
      const done = () => { worker.terminate(); URL.revokeObjectURL(url); };
      worker.onmessage = e => { done(); ok(e.data); };
      worker.onerror = e => { e.preventDefault(); done(); direct(args).then(ok, no); };
      worker.postMessage(args);
    } catch { direct(args).then(ok, no); }
  });
})();

// تكبير وتدوير وتحريك العرض فقط (CSS)، دون لمس بيانات الرسم
Animora.views ||= {};
Animora.createView = (stage, board, projectId, width, tool) => {
  const { el, button } = Animora;
  const v = Animora.views[projectId] ||= { z: 1, r: 0, x: 0, y: 0 };
  const pointers = new Map();
  let drawing = null, gesture = null;
  const zoomReset = button('', () => { Object.assign(v, { z: 1, x: 0, y: 0 }); apply(); }, { ariaLabel: 'إعادة التكبير' });
  const turnReset = button('', () => { v.r = 0; apply(); }, { ariaLabel: 'إعادة الدوران' });
  stage.append(el('div', { className: 'viewbar' }, zoomReset, turnReset));
  function apply() {
    board.style.transform = `translate(${v.x}px,${v.y}px) rotate(${v.r}rad) scale(${v.z})`;
    zoomReset.textContent = `${Math.round(v.z * 100)}%`;
    turnReset.textContent = `${Math.round(v.r * 180 / Math.PI)}°`;
  }
  const turn = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
  // يحوّل موضع الشاشة إلى إحداثيات المشروع (عكس التحويل أعلاه)
  const mapper = () => {
    const b = board.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const w = parseFloat(board.style.width), h = parseFloat(board.style.height), k = width / w, { z, r } = v;
    return e => {
      const p = turn(e.clientX - cx, e.clientY - cy, -r);
      return { x: Math.round((p.x / z + w / 2) * k * 10) / 10, y: Math.round((p.y / z + h / 2) * k * 10) / 10 };
    };
  };
  // يغيّر التكبير والدوران مع تثبيت النقطة الواقعة تحت from ونقلها إلى to
  const transform = (start, from, to, factor, angle) => {
    const s = stage.getBoundingClientRect(), cx = s.left + s.width / 2, cy = s.top + s.height / 2 + 21; // 21: نصف شريط أزرار العرض
    const z = Math.min(8, Math.max(.25, start.z * factor)), k = z / start.z;
    const p = turn((from.x - cx - start.x) * k, (from.y - cy - start.y) * k, angle);
    Object.assign(v, { z, r: Math.atan2(Math.sin(start.r + angle), Math.cos(start.r + angle)), x: to.x - cx - p.x, y: to.y - cy - p.y });
    apply();
  };
  const pair = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  stage.onpointerdown = e => {
    if (e.target.closest('button') || e.button !== 0) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) { drawing = e.pointerId; tool.down(e); }
    else if (pointers.size === 2) { tool.abort(); drawing = null; gesture = { at: pair(), view: { ...v } }; }
  };
  stage.onpointermove = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture && pointers.size === 2) {
      const now = pair(), { at, view } = gesture;
      transform(view, at, now, now.d / at.d, now.a - at.a);
    } else if (e.pointerId === drawing) tool.move(e);
  };
  stage.onpointerup = stage.onpointercancel = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) gesture = null;
    if (e.pointerId === drawing) { drawing = null; tool.up(e); }
  };
  // الفأرة: العجلة للتكبير، ومع Shift للتدوير
  stage.onwheel = e => {
    e.preventDefault();
    const at = { x: e.clientX, y: e.clientY }, d = e.deltaY || e.deltaX;
    transform({ ...v }, at, at, e.shiftKey ? 1 : Math.exp(-d * .0015), e.shiftKey ? d * .002 : 0);
  };
  apply();
  return { mapper };
};

// دمج الإطارات للتشغيل وقشرة البصل، دون تعديل الرسومات الأصلية
(() => {
  const { el, drawings, cels } = Animora;
  // إعدادات قشر البصل تُحفظ مع كل مشروع
  Animora.onionColors = { prev: '#e0383e', next: '#139c4a' };
  Animora.onionSettings = project => ({ on: false, prev: true, next: true, prevOpacity: .35, nextOpacity: .35, prevCount: 1, nextCount: 1, ...project.onion });

  Animora.renderFrame = async (project, index, paint, side = 960) => {
    const scale = Math.min(1, side / Math.max(project.width, project.height));
    const out = el('canvas', { width: Math.round(project.width * scale), height: Math.round(project.height * scale) });
    const ctx = out.getContext('2d');
    for (const layer of project.layers) {
      if (!layer.visible || !layer.opacity) continue;
      const cel = cels.load(drawings.key(project.id, project.frames[index].id, layer.id), project, paint);
      await cel.ready;
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(cel.canvas, 0, 0, out.width, out.height);
    }
    return out;
  };

  Animora.createPlayer = ({ project, board, paint, onFrame, onState }) => {
    let run = 0, timer = 0, screen = null;
    const stop = () => {
      if (!run) return;
      run = 0;
      cancelAnimationFrame(timer);
      screen?.remove();
      screen = null;
      onState(false);
      onFrame(project.frame); // العودة إلى الإطار المحدد قبل التشغيل
    };
    const play = async () => {
      if (run) return;
      const mine = run = performance.now();
      onState(true);
      // تجهيز كل الإطارات قبل البدء، بدقة تناسب الذاكرة
      const ratio = Math.max(project.width, project.height) / Math.min(project.width, project.height);
      const side = Math.min(960, Math.floor(Math.sqrt(30e6 * ratio / project.frames.length)));
      const images = [];
      try {
        for (let i = 0; i < project.frames.length; i++) {
          images.push(await Animora.renderFrame(project, i, paint, side));
          if (run !== mine) return;
          cels.trim(new Set(board.children));
        }
      } catch { return stop(); }
      screen = el('canvas', { className: 'onion playback', width: images[0].width, height: images[0].height });
      board.append(screen);
      const ctx = screen.getContext('2d'), start = performance.now();
      let shown = -1;
      const tick = () => {
        const i = Math.floor(Math.max(0, performance.now() - start) * project.fps / 1000) % images.length;
        if (i !== shown) {
          shown = i;
          ctx.clearRect(0, 0, screen.width, screen.height);
          ctx.drawImage(images[i], 0, 0);
          screen.dataset.frame = i;
          onFrame(i);
        }
        timer = requestAnimationFrame(tick);
      };
      tick();
    };
    return { play, stop };
  };
})();

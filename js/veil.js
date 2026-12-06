/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — «бегущий шум» (FB.Veil): защита текста вопроса и ответов от Gemini, скриншотов и демонстрации экрана.
   Текст рисуется точками: внутри букв точки едут вниз, вокруг — вверх. Глаз видит буквы по движению,
   а на любом отдельном кадре (скриншот, кадр демонстрации экрана, «Обвести и найти») — только ровный шум без букв:
   плотность точек в буквах и вокруг одинаковая. Самого текста нет в коде страницы, поэтому «Спросить о том, что на экране»
   его тоже не прочитает. Для читалок экрана текст скрыт — защита включается только организатором. */
(function (root) {
  'use strict';
  var FB = root.FB;
  var V = FB.Veil = {};
  var texts = {};          // ключ → текст
  var cache = {};          // ключ|текст|ширина → маска и текстуры (чтобы при перерисовке не было скачков)
  var items = [], raf = 0, tick = 0, obs = null;

  /* HTML-заглушка вместо текста */
  V.html = function (key, text, cls) {
    texts[key] = String(text == null ? '' : text);
    return '<span class="veil' + (cls ? ' ' + cls : '') + '" data-veil="' + key + '" aria-hidden="true"></span>';
  };

  function wrap(ctx, text, width) {
    var words = text.split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= width || !cur) cur = t;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function rnd(n) { var a = new Uint8Array(n); for (var i = 0; i < n; i++) a[i] = Math.random() < 0.5 ? 1 : 0; return a; }
  function color(str) {
    var m = String(str).match(/(\d+(?:\.\d+)?)/g) || [255, 255, 255];
    return [Number(m[0]) | 0, Number(m[1]) | 0, Number(m[2]) | 0];
  }

  function mount(el) {
    var key = el.getAttribute('data-veil'), text = texts[key] || '';
    var cs = getComputedStyle(el);
    var width = Math.max(40, Math.floor(el.clientWidth || el.parentNode.clientWidth || 200));
    var size = parseFloat(cs.fontSize) || 20, weight = cs.fontWeight || '800', family = cs.fontFamily || 'sans-serif';
    var id = key + '|' + text + '|' + width + '|' + size;
    var c = cache[id];
    if (!c) {
      if (Object.keys(cache).length > 80) cache = {};
      var font = weight + ' ' + size + 'px ' + family;
      var meas = document.createElement('canvas').getContext('2d');
      meas.font = font;
      var lines = wrap(meas, text, width), lh = Math.round(size * 1.22);
      var W = width, H = Math.max(lh, lines.length * lh + 2);
      var mc = document.createElement('canvas'); mc.width = W; mc.height = H;
      var mx = mc.getContext('2d');
      mx.font = font; mx.fillStyle = '#fff'; mx.textBaseline = 'middle';
      var align = cs.textAlign === 'center' || getComputedStyle(el.parentNode).textAlign === 'center' ? 'center' : 'left';
      mx.textAlign = align;
      lines.forEach(function (ln, i) { mx.fillText(ln, align === 'center' ? W / 2 : 0, i * lh + lh / 2 + 1); });
      var px = mx.getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H);
      for (var i = 0; i < W * H; i++) mask[i] = px[i * 4 + 3] > 110 ? 1 : 0;
      c = cache[id] = { W: W, H: H, mask: mask, a: rnd(W * H), b: rnd(W * H) };
    }
    var cv = el.querySelector('canvas');
    if (!cv) { cv = document.createElement('canvas'); el.appendChild(cv); }
    cv.width = c.W; cv.height = c.H;
    cv.style.width = c.W + 'px'; cv.style.height = c.H + 'px';
    el.style.height = c.H + 'px';
    el.setAttribute('data-vid', id);
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(c.W, c.H);
    var rgb = color(cs.color);
    items = items.filter(function (it) { return it.el !== el; });
    items.push({ el: el, c: c, ctx: ctx, img: img, u32: new Uint32Array(img.data.buffer), on: (255 << 24) | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0] });
  }

  function frame() {
    raf = 0;
    items = items.filter(function (it) { return document.body.contains(it.el); });
    if (!items.length) return;
    tick++;
    items.forEach(function (it) {
      var c = it.c, W = c.W, H = c.H, m = c.mask, a = c.a, b = c.b, u = it.u32, on = it.on;
      var dn = tick % H, up = (H - dn) % H;
      for (var y = 0; y < H; y++) {
        var ya = ((y - dn + H) % H) * W, yb = ((y + dn) % H) * W, row = y * W;
        for (var x = 0; x < W; x++) {
          var i = row + x;
          u[i] = (m[i] ? a[ya + x] : b[yb + x]) ? on : 0;
        }
      }
      it.ctx.putImageData(it.img, 0, 0);
    });
    raf = root.requestAnimationFrame(frame);
  }

  V.scan = function () {
    var els = document.querySelectorAll('.veil[data-veil]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], key = el.getAttribute('data-veil');
      var want = key + '|' + (texts[key] || '');
      var vid = el.getAttribute('data-vid') || '';
      if (vid.indexOf(want + '|') !== 0 || !el.querySelector('canvas') || !items.some(function (it) { return it.el === el; })) mount(el);
    }
    if (items.length && !raf) raf = root.requestAnimationFrame(frame);
  };
  V.start = function () {
    if (obs || !root.MutationObserver) return;
    var pend = 0;
    obs = new MutationObserver(function () { if (!pend) pend = root.requestAnimationFrame(function () { pend = 0; V.scan(); }); });
    obs.observe(document.body, { childList: true, subtree: true });
    root.addEventListener('resize', function () { cache = {}; items.forEach(function (it) { it.el.removeAttribute('data-vid'); }); V.scan(); });
  };
  V.debug = function () { return { items: items.length, tick: tick }; };
})(window);

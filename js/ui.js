/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* TUR TUR — общие помощники интерфейса, главная страница и создание игры. */
(function (root) {
  'use strict';
  var FB = root.FB;
  var E = FB.Engine;
  try { E.history = E.makeHistory(localStorage, 'alibaba.seen'); } catch (e) { E.history = null; }
  var UI = FB.UI = {};

  UI.LETTERS = [_t("А"), _t("Б"), _t("В"), _t("Г")];
  UI.SEARCH_ICO = '<span class="search-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg></span>';
  UI.app = function () { return document.getElementById('app'); };
  UI.THEMES = [
    { id: 'newyear', name: _t("Новый год") }, { id: 'violet', name: _t("Фиолетовый") }, { id: 'space', name: _t("Космос") }, { id: 'ocean', name: _t("Океан") },
    { id: 'sunset', name: _t("Закат") }, { id: 'blueprint', name: _t("Тетрадь") }, { id: 'forest', name: _t("Лес") },
    { id: 'candy', name: _t("Конфета") }, { id: 'winter', name: _t("Зима") }, { id: 'lava', name: _t("Лава") },
    { id: 'mint', name: _t("Мята") }, { id: 'night', name: _t("Ночь") }
  ];
  var AVC = { dragon: '#7ED957', lion: '#FFC94D', tiger: '#FF9F43', giraffe: '#FFD36E', fox: '#FF8A5B', panda: '#C9D6E8', monkey: '#E0B07A', unicorn: '#F5B5FF',
    frog: '#8BE07A', penguin: '#9EC9FF', koala: '#B8C2D1', cat: '#FFB86B', dog: '#E8C39E', rabbit: '#FFD1DC', bear: '#D2A77A', elephant: '#A7C7E7', owl: '#E3B98A',
    shark: '#8ECDF5', octopus: '#FF9EC4', turtle: '#9BE3A6', hamster: '#FFD59A', zebra: '#D9D9F3', wolf: '#B3BECC', dino: '#7FD6B0', chick: '#FFE66D', pig: '#FFB3C7',
    cow: '#E9E9E9', horse: '#D9B088', butterfly: '#B9A7FF', bee: '#FFD84D', ladybug: '#FF8C8C', crab: '#FF9F87', whale: '#86BEFF', dolphin: '#8FD3FF', flamingo: '#FFA8C8', peacock: '#6FD3C8' };
  UI.avColor = function (av) { return AVC[av] || '#FFD36E'; };
  UI.avImg = function (av, cls) { // аватарка в цветном кружке своего цвета
    var id = E.AVATARS.indexOf(av) >= 0 ? av : 'cat';
    return '<img class="' + (cls || 'av') + '" src="img/av/' + id + '.webp" style="--avc:' + AVC[id] + '" alt="' + UI.esc(E.AVATAR_NAMES[id] || '') + '" draggable="false">';
  };
  /* Телефон: можно войти в игру по коду и создать игру Kahoot, Blooket или «Предатель».
     Baamboozle — только на компьютере или большом экране: там всё поле с плитками видно классу. */
  UI.isPhone = function () {
    var ua = navigator.userAgent || '';
    var mobileUA = /Android.+Mobile|iPhone|iPod|Windows Phone|Mobile Safari/i.test(ua) && !/iPad|Tablet/i.test(ua);
    var narrow = root.matchMedia && root.matchMedia('(max-width: 700px)').matches;
    return mobileUA || narrow;
  };
  UI.applyTheme = function (t) {
    if (!UI.THEMES.some(function (x) { return x.id === t; })) t = 'newyear';
    document.body.setAttribute('data-theme', t);
    UI.nyFx(t === 'newyear');
    UI.nySnow();
  };
  /* Снег поверх экрана: на всех страницах и во всех играх (это не фон). Выключается в «Настройках». */
  UI.snowOn = function () { return UI.store.get('alibaba.snow', 1) !== 0; };
  UI.setSnow = function (on) { UI.store.set('alibaba.snow', on ? 1 : 0); UI.nySnow(); };
  UI.nySnow = function () {
    var el = document.getElementById('nySnow'), cn = document.getElementById('nyCorner');
    if (!UI.snowOn()) { if (el) el.remove(); if (cn) cn.remove(); return; }
    if (el) return;
    el = document.createElement('div');
    el.id = 'nySnow'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="ny-snow ny-s1"></div><div class="ny-snow ny-s2"></div><div class="ny-snow ny-s3"></div>';
    document.body.appendChild(el);
    if (!cn) { cn = document.createElement('div'); cn.id = 'nyCorner'; cn.setAttribute('aria-hidden', 'true'); cn.innerHTML = nyCornerSvg('l') + nyCornerSvg('r'); document.body.appendChild(cn); }
  };
  /* Новый год: нарисованная сцена на весь экран (под интерфейсом), падающий снег и мерцающая гирлянда сверху */
  var NYC = ['#FFD84A', '#FFC93C', '#FFE680', '#FFBE2E']; // гирлянда жёлтая (тёплые оттенки)
  var NYD = ['#E2A400', '#D99600', '#E8B422', '#D48600']; // тёмный край стекла лампочки
  /* общие детали настоящей гирлянды: провод, патрон, стеклянная лампочка, тёплое свечение */
  function nyDefs(px) {
    var d = '<linearGradient id="' + px + 'sk" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#0B1A12"/><stop offset=".32" stop-color="#3C6B52"/><stop offset=".62" stop-color="#1A3527"/><stop offset="1" stop-color="#08130D"/></linearGradient>' +
      '<linearGradient id="' + px + 'rm" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#07110B"/><stop offset=".4" stop-color="#2A4D39"/><stop offset="1" stop-color="#050C08"/></linearGradient>';
    NYC.forEach(function (c, i) {
      d += '<radialGradient id="' + px + 'b' + i + '" cx=".4" cy=".36" r=".78"><stop offset="0" stop-color="#FFFDEE"/><stop offset=".3" stop-color="#FFF3B0"/><stop offset=".62" stop-color="' + c + '"/><stop offset="1" stop-color="' + NYD[i] + '"/></radialGradient>' +
        '<radialGradient id="' + px + 'h' + i + '"><stop offset="0" stop-color="#FFF6C2" stop-opacity=".95"/><stop offset=".22" stop-color="' + c + '" stop-opacity=".6"/><stop offset=".55" stop-color="' + c + '" stop-opacity=".16"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>';
    });
    return d;
  }
  function nyWire(path, w) {
    return '<path d="' + path + '" fill="none" stroke="#050E09" stroke-width="' + (w + 1.2) + '" stroke-linecap="round" opacity=".5" transform="translate(.6 1.4)"/>' +
      '<path d="' + path + '" fill="none" stroke="#12281C" stroke-width="' + w + '" stroke-linecap="round"/>' +
      '<path d="' + path + '" fill="none" stroke="#4E8466" stroke-width="' + (w * 0.32).toFixed(2) + '" stroke-linecap="round" stroke-dasharray="5 3" opacity=".55" transform="translate(0 -.7)"/>';
  }
  function nyBulb(px, x, y, ci, dl, sc) {
    return '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + sc + ')" style="--d:-' + dl + 's">' +
      '<circle class="gl" cy="18" r="30" fill="url(#' + px + 'h' + ci + ')"/>' +
      '<rect x="-3.3" y="-1" width="6.6" height="9.6" rx="1.6" fill="url(#' + px + 'sk)"/>' +
      '<rect x="-3.3" y="2" width="6.6" height=".9" fill="#000" opacity=".35"/><rect x="-3.3" y="4.6" width="6.6" height=".9" fill="#000" opacity=".35"/>' +
      '<rect x="-4.6" y="7.6" width="9.2" height="3.4" rx="1.4" fill="url(#' + px + 'rm)"/><rect x="-3.8" y="8" width="3" height=".8" rx=".4" fill="#7FB394" opacity=".45"/>' +
      '<path d="M-4.7,10.6 C-7.2,16 -6.6,23 -1.3,26.4 Q0,27.3 1.3,26.4 C6.6,23 7.2,16 4.7,10.6 Z" fill="url(#' + px + 'b' + ci + ')" stroke="' + NYD[ci] + '" stroke-width=".5" stroke-opacity=".7"/>' +
      '<g class="hot"><path d="M-4.7,10.6 C-7.2,16 -6.6,23 -1.3,26.4 Q0,27.3 1.3,26.4 C6.6,23 7.2,16 4.7,10.6 Z" fill="#FFF8CC" opacity=".5"/><ellipse cx="0" cy="18.6" rx="2.7" ry="4.6" fill="#fff" opacity=".85"/></g>' +
      '<path d="M-2.6,12.6 C-4,15.6 -3.9,19.6 -2.4,22" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>' +
      '<circle cx="2.9" cy="22.6" r=".9" fill="#fff" opacity=".6"/></g>';
  }
  function nyGarland() {
    var w = Math.max(320, root.innerWidth || 1000), seg = w < 600 ? 112 : 176, n = Math.ceil(w / seg) + 1, per = w < 600 ? 4 : 5;
    var d = 'M-10,3', bulbs = '', k = 0, hooks = '', defs = nyDefs('nyg');
    for (var i = 0; i < n; i++) {
      var x0 = i * seg - 10, x1 = x0 + seg, cx = (x0 + x1) / 2, cy = 3 + 50;
      d += ' Q' + cx + ',' + cy + ' ' + x1 + ',3';
      hooks += '<rect x="' + (x1 - 3.4).toFixed(1) + '" y="-4" width="6.8" height="9" rx="2.4" fill="#0B1A12"/><rect x="' + (x1 - 1.6).toFixed(1) + '" y="-4" width="1.4" height="9" fill="#5F9A7A" opacity=".5"/>';
      for (var j = 1; j <= per; j++) {
        var t = j / (per + 1), u = 1 - t, bx = u * u * x0 + 2 * u * t * cx + t * t * x1, by = u * u * 3 + 2 * u * t * cy + t * t * 3, ci = k % 4, dl = ((k * 37) % 23) / 10;
        bulbs += nyBulb('nyg', bx, by - 0.5, ci, dl, 0.92); k++;
      }
    }
    return '<svg class="ny-gar" viewBox="0 0 ' + w + ' 84" preserveAspectRatio="xMinYMin meet" aria-hidden="true"><defs>' + defs + '</defs>' + nyWire(d, 3) + hooks + bulbs + '</svg>';
  }
  /* Гирлянды в верхних углах экрана (поверх интерфейса, не мешают нажимать) */
  function nyCornerSvg(cls) {
    var out = '', k = 0, px = 'nyc' + cls;
    [{ p0: [196, 3], c: [64, 128], p1: [3, 176], n: 5 }, { p0: [116, 3], c: [32, 78], p1: [3, 96], n: 3 }].forEach(function (sw) {
      out += nyWire('M' + sw.p0[0] + ',' + sw.p0[1] + ' Q' + sw.c[0] + ',' + sw.c[1] + ' ' + sw.p1[0] + ',' + sw.p1[1], 2.6);
      out += '<rect x="' + (sw.p0[0] - 3) + '" y="-4" width="6" height="8" rx="2.2" fill="#0B1A12"/>';
      for (var i = 0; i < sw.n; i++) {
        var t = (i + 0.5) / sw.n, u = 1 - t, bx = u * u * sw.p0[0] + 2 * u * t * sw.c[0] + t * t * sw.p1[0], by = u * u * sw.p0[1] + 2 * u * t * sw.c[1] + t * t * sw.p1[1], ci = k % 4, dl = ((k * 29) % 23) / 10;
        out += nyBulb(px, bx, by - 0.5, ci, dl, 0.78); k++;
      }
    });
    return '<svg class="ny-corner ' + cls + '" viewBox="0 0 200 200" aria-hidden="true"><defs>' + nyDefs(px) + '</defs>' + out + '</svg>';
  }
  UI.nyFx = function (on) {
    var el = document.getElementById('nyFx');
    if (!on) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div');
    el.id = 'nyFx'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="ny-bg"></div>' + nyGarland();
    document.body.insertBefore(el, document.body.firstChild);
  };
  var nyT = 0;
  root.addEventListener('resize', function () {
    clearTimeout(nyT);
    nyT = setTimeout(function () {
      var el = document.getElementById('nyFx'), g = el && el.querySelector('.ny-gar');
      if (g) { var t = document.createElement('div'); t.innerHTML = nyGarland(); el.replaceChild(t.firstChild, g); }
    }, 300);
  });
  /* Ссылка на видео победы: YouTube (любой вид ссылки) или прямой файл .mp4/.webm */
  UI.videoEmbed = function (url) {
    url = String(url || '').trim();
    if (!url) return '';
    var m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/.exec(url);
    if (m) return _t("<iframe src=\"https://www.youtube-nocookie.com/embed/{0}?autoplay=1&rel=0&playsinline=1&modestbranding=1\" title=\"Видео победы\" allow=\"autoplay; encrypted-media; fullscreen\" allowfullscreen>", [m[1]]) + "</iframe>";
    if (/^https?:\/\/.+\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) return '<video src="' + UI.esc(url) + '" autoplay playsinline controls></video>';
    return '';
  };
  /* Смешные видео с котами для экрана победы (GIPHY): каждый ролик крутится ~9 секунд, потом следующий. */
  UI.WIN_GIFS = ['125E8v90blHqtr4HrB', 'EpiaEXhGVC7kI', 'DFRghyjqRDkJO', 'nlUsVJDJhnRym2L0di', 'sISX1icp5cE2Q6trd7',
    'g2JO6qWbQhiV7m4AKM', 'GB0XWhoCDNNAW8M9vv', 'v6HmjWFF80ByC2JcRl', 'JoDT2WaykzFnN9vJqL', 'jsIa0hyKnzhQRDYObr',
    'iqzp1pBJtNQUU', 'In0Lpu4FVivjISX9HT', '9sAxOHpYk2UOq8FBC8', 'CLJObmqmzxa1N6GAxB', 'xPSItdDHDPercnHGdx',
    'ITAKo27WnL7ig', 'XyJ5bNle0Gp0IOb8Cp', 'Z1kpfgtHmpWHS', 'c5RzZOHPgry80', 'u9vFMyx1Ix2l17Lc1n',
    'v3Rb7dGuvkmaRi6qei', 'xM9K5ef5Hy3pC', 'yoJC2ORv97vYg5PNVS', 'yxfNEwLzIwIO6wNvwu', 'V4NnsmEY7hsK4',
    'NlJSAdKdcNA7C', 'Wu7UDoOBHPHm8', 'quO0X65yj6gw0', 'pcC2u7rl89b44', 'gm3Z05VsyZsFG',
    'Jd5YlXOVTcQtW', 'A0Zt7yuDULiy4ofmVD', 'NfzERYyiWcXU4'];
  UI.dancersHtml = function (list) {
    return '<div class="cel-dancers" aria-hidden="true">' + (list || ['dance1', 'party', 'monkey', 'robot', 'unicorn', 'cool', 'dance2']).map(function (n, i) {
      return '<img src="img/ui/' + n + '.webp" alt="" style="--i:' + i + '">';
    }).join('') + '</div>';
  };
  UI.WIN_CLIP_MS = 9000;
  /* Видео победы: смешные коты один за другим. Кнопка ⛶ разворачивает видео почти на весь экран, 🔀 — следующий кот.
     Если интернета нет — танцующие 3D-персонажи. */
  UI.winVideo = function (box, custom) {
    if (!box) return;
    var emb = UI.videoEmbed(custom);
    if (emb) { box.innerHTML = emb; return; }
    box.classList.add('cats');
    var order = E.shuffle(UI.WIN_GIFS.slice()), k = 0, fails = 0, cur = null;
    function play(v) { try { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { }); } catch (e) { } }
    function show() {
      if (!box.isConnected && k > 0) return; // экран уже закрыт
      if (fails >= 4) { box.classList.add('no-video'); box.classList.remove('cats'); box.innerHTML = UI.dancersHtml(); return; }
      var id = order[k % order.length]; k++;
      var src = 'https://media.giphy.com/media/' + id + '/giphy.mp4';
      box.classList.remove('no-video');
      box.innerHTML = _t("<video class=\"win-bg\" muted playsinline loop preload=\"auto\" aria-hidden=\"true\"></video><video class=\"win-main\" muted playsinline preload=\"auto\" aria-label=\"Смешное видео с котом\"></video><button class=\"win-big\" type=\"button\" aria-label=\"Видео крупнее\" title=\"Крупнее\">⛶</button><button class=\"win-shuffle\" type=\"button\" aria-label=\"Другое видео\" title=\"Другой кот\">🔀</button><span class=\"win-credit\">GIPHY</span>");
      var vid = box.querySelector('.win-main'), bg = box.querySelector('.win-bg'), done = false, started = Date.now();
      var me = cur = {};
      function fail() { if (done || cur !== me) return; done = true; clearTimeout(to); fails++; show(); }
      var to = setTimeout(function () { if (vid.readyState < 2) fail(); }, 7000);
      vid.addEventListener('error', fail);
      vid.addEventListener('loadeddata', function () { done = true; clearTimeout(to); fails = 0; });
      vid.addEventListener('ended', function () {
        if (cur !== me) return;
        if (Date.now() - started < UI.WIN_CLIP_MS) { vid.currentTime = 0; play(vid); }
        else show();
      });
      vid.src = src; bg.src = src;
      play(vid); play(bg);
    }
    // ⛶: видео переносится в слой поверх всей страницы, на его место — пустая заглушка того же размера
    box._max = function (on) {
      if (on && !box._ph) {
        var ph = document.createElement('div');
        ph.className = box.className + ' win-ph';
        box.parentNode.insertBefore(ph, box);
        box._ph = ph;
        var ov = document.createElement('div');
        ov.className = 'win-overlay';
        ov.addEventListener('click', function (e) { if (e.target === ov) box._max(false); });
        document.body.appendChild(ov);
        ov.appendChild(box);
        box.classList.add('max');
      } else if (!on && box._ph) {
        var o = box.parentNode;
        if (box._ph.parentNode) box._ph.parentNode.insertBefore(box, box._ph);
        box._ph.remove(); box._ph = null;
        if (o && o.classList.contains('win-overlay')) o.remove();
        box.classList.remove('max');
      }
      UI.$$('video', box).forEach(play);
      var bb = box.querySelector('.win-big');
      if (bb) { bb.setAttribute('aria-label', on ? _t("Свернуть видео") : _t("Видео крупнее")); bb.title = on ? _t("Свернуть") : _t("Крупнее"); }
    };
    if (!box._wv) {
      box._wv = true;
      box.addEventListener('click', function (e) {
        if (e.target.closest('.win-shuffle')) { e.stopPropagation(); show(); }
        else if (e.target.closest('.win-big')) { e.stopPropagation(); box._max(!box._ph); }
      });
    }
    show();
  };
  UI.closeBigVideo = function () {
    UI.$$('.win-overlay .win-video').forEach(function (b) { if (b._max) b._max(false); });
    UI.$$('.win-overlay').forEach(function (o) { o.remove(); });
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.querySelector('.win-overlay')) { UI.closeBigVideo(); e.stopPropagation(); }
  }, true);
  UI.savedTheme = function () {
    var c = UI.store.get('alibaba.setup', null);
    if (!UI.store.get('alibaba.nyv', 0)) { // один раз: новогодняя тема для всех (потом можно выбрать другую)
      UI.store.set('alibaba.nyv', 1);
      if (c) { c.theme = 'newyear'; UI.store.set('alibaba.setup', c); }
      return 'newyear';
    }
    return c && c.theme ? c.theme : 'newyear';
  };
  UI.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  UI.$ = function (sel, el) { return (el || document).querySelector(sel); };
  UI.$$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  UI.plural = function (n, one, few, many) {
    if (FB.I18N.lang === 'kk') return _t(one); // по-казахски после числа слово не меняется: 5 сұрақ
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  };
  UI.fmtCode = function (c) { c = String(c || ''); return c.slice(0, 3) + ' ' + c.slice(3); };
  UI.store = {
    get: function (k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  UI.screen = function (name, html) {
    UI.closeBigVideo();
    var app = UI.app();
    app.setAttribute('data-screen', name);
    app.innerHTML = html;
    root.scrollTo(0, 0);
    document.body.setAttribute('data-screen', name);
  };
  UI.patch = function (el, html) {
    if (!el) return;
    if (el._html !== html) { el._html = html; el.innerHTML = html; }
  };
  var toastT = null;
  UI.toast = function (msg) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('show'); }, 2600);
  };
  UI.confirm = function (text, yes, no) {
    return new Promise(function (resolve) {
      var w = document.createElement('div');
      w.className = 'modal-wrap';
      w.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><p class="modal-text">' + UI.esc(text) + '</p>' +
        '<div class="modal-actions"><button class="btn btn-ghost-dark" data-r="0">' + UI.esc(no || _t("Отмена")) + '</button>' +
        '<button class="btn btn-danger" data-r="1">' + UI.esc(yes || _t("Да")) + '</button></div></div>';
      document.body.appendChild(w);
      var b = w.querySelector('[data-r="0"]'); b.focus();
      function done(r) { document.removeEventListener('keydown', key, true); w.remove(); resolve(r); }
      function key(e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } }
      document.addEventListener('keydown', key, true);
      w.addEventListener('click', function (e) {
        var r = e.target.closest('[data-r]');
        if (r) done(r.getAttribute('data-r') === '1');
        else if (e.target === w) done(false);
      });
    });
  };
  UI.wordmark = function (cls) {
    return '<h1 class="wordmark tt-brand ' + (cls || '') + '" aria-label="TUR TUR"><b aria-hidden="true">TUR TUR</b></h1>';
  };
  /* Поиск без учёта регистра; казахские буквы приравниваются к похожим русским (ә = а, қ = к…), чтобы искать с любой клавиатуры. */
  var KK_FOLD = { 'ё': 'е', 'ә': 'а', 'ғ': 'г', 'қ': 'к', 'ң': 'н', 'ө': 'о', 'ұ': 'у', 'ү': 'у', 'һ': 'х', 'і': 'и' };
  UI.norm = function (s) { return String(s || '').toLowerCase().replace(/[ёәғқңөұүһі]/g, function (c) { return KK_FOLD[c]; }); };
  UI.qrSvg = function (text) {
    try {
      var q = root.qrcode(0, 'M');
      q.addData(text); q.make();
      return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch (e) { return ''; }
  };
  UI.joinUrl = function (code) {
    var u = location.href.split('#')[0].split('?')[0];
    if (/^https?:$/.test(location.protocol)) u = u.replace(/index\.html$/, '');
    return u + '?code=' + code + (FB.I18N.lang === 'kk' ? '&lang=kk' : '');
  };
  UI.diffBar = function (topic) {
    var c = [0, 0, 0, 0];
    topic.q.forEach(function (x) { c[x.d]++; });
    var n = topic.q.length;
    return _t("<span class=\"diffbar\" title=\"Лёгких: {0}, средних: {1}, сложных: {2}\"><i class=\"d1\" style=\"flex:{3}\"></i><i class=\"d2\" style=\"flex:{4}\"></i><i class=\"d3\" style=\"flex:{5}\"></i></span><span class=\"sr-only\">{6}</span>", [c[1], c[2], c[3], c[1], c[2], c[3], n]);
  };

  /* ===================== Главная ===================== */
  function heroBoard() {
    var cells = [
      { c: 0, t: '1' }, { c: 5, t: '2' }, { c: 2, t: '3' },
      { c: 3, t: '4' }, { c: 7, t: '?' , big: 1 }, { c: 1, t: '6' },
      { c: 4, t: '7' }, { c: 6, t: '<img src="img/power/gift.webp" alt="">', emo: 1 }, { c: 5, t: '9' }
    ];
    return "<div class=\"hb\" aria-hidden=\"true\"><div class=\"hb-team hb-t1\">" + _t("<span class=\"hb-dot\" style=\"background:#FF3D68\"></span>Ньютоны<b>120</b>") + "</div><div class=\"hb-team hb-t2\">" + _t("<span class=\"hb-dot\" style=\"background:#2FB8FF\"></span>Кванты<b>95</b>") + "</div><div class=\"hb-grid\">" + cells.map(function (x, i) {
        return '<span class="tile c' + x.c + (x.emo ? ' hb-emo' : '') + (x.big ? ' hb-q' : '') + '" style="--d:' + i + '"><span class="tile-n">' + x.t + '</span></span>';
      }).join('') + "</div><div class=\"hb-pop\">+20</div></div>";
  }
  UI.GROUPS = [['school', _t("Школьная программа")], ['extra', _t("Дополнительные курсы")]];
  var libSubj = 'all';
  function libChips() {
    return _t("<div class=\"lib-chips\" id=\"libChips\" role=\"tablist\" aria-label=\"Предметы\">") + [['all', _t("Все предметы")]].concat(FB.subjects.map(function (s) {
      // одинаковые названия (три курса English) различаем по уровню: «English Elementary», «English C2 Proficiency»
      var twin = FB.subjects.some(function (o) { return o !== s && o.title === s.title; });
      return [s.id, twin && s.grade ? s.title + ' ' + s.grade : s.title];
    })).map(function (c) {
        return '<button type="button" role="tab" class="lib-chip' + (c[0] === libSubj ? ' on' : '') + '" aria-selected="' + (c[0] === libSubj) + '" data-lib="' + UI.esc(c[0]) + '">' + UI.esc(c[1]) + '</button>';
      }).join('') + "</div>";
  }
  function homeTopicCards(query) {
    if (query && query.trim()) {
      var found = searchTopics(query, null).map(function (r) { return { s: r.s, t: r.t }; });
      if (!found.length) return "<p class=\"empty\">" + _t("Ничего не нашлось по запросу «{0}». Попробуйте другое слово, например «давление», «Абылай» или «Past Simple».", [UI.esc(query)]) + "</p>";
      return topicCardsHtml(found);
    }
    var subs = FB.subjects.filter(function (s) { return libSubj === 'all' || s.id === libSubj; });
    return subs.map(function (s) {
      var secs = UI.sectionsOf(s), wrap = function (ts) { return topicCardsHtml(ts.map(function (t) { return { s: s, t: t }; })); };
      return '<h3 class="lib-subj">' + UI.logo(s, 'h-logo') + '<span>' + UI.esc(s.title) + '</span>' + (s.grade ? '<small>' + UI.esc(s.grade) + '</small>' : '') + '</h3>' +
        (secs ? secs.map(function (sec) { return '<h4 class="lib-sec">' + UI.esc(sec.name) + '</h4>' + wrap(sec.topics); }).join('') : wrap(s.topics));
    }).join('');
  }
  function topicCardsHtml(list) {
    return '<div class="lib">' + list.map(function (x, i) {
      var key = FB.topicKey(x.s.id, x.t.id);
      return _t("<button type=\"button\" class=\"game-card gc{0}\" data-play=\"{1}\"><span class=\"gc-art\">{2}<span class=\"gc-n\">{3} {4}</span></span><span class=\"gc-body\"><span class=\"gc-t\">{5}</span><span class=\"gc-s\">{6}</span></span><span class=\"gc-play\">Играть</span>", [(i % 8), UI.esc(key), UI.logo(x.t, 'gc-logo'), x.t.q.length, UI.plural(x.t.q.length, 'вопрос', 'вопроса', 'вопросов'), UI.esc(x.t.title), UI.esc(x.s.title + (x.s.grade ? ', ' + x.s.grade : ''))]) + "</button>";
    }).join('') + '</div>';
  }

  UI.home = function (opts) {
    opts = opts || {};
    var hostSave = FB.Host && FB.Host.savedGame();
    var plSave = FB.Player && FB.Player.savedSession();
    var subjCount = FB.subjects.length;
    var topicCount = FB.subjects.reduce(function (a, s) { return a + s.topics.length; }, 0);
    var qCount = FB.subjects.reduce(function (a, s) { return a + s.topics.reduce(function (b, t) { return b + t.q.length; }, 0); }, 0);
    UI.applyTheme(UI.savedTheme());
    var phone = UI.isPhone();
    if (phone && hostSave && !hostSave.phoneOk) hostSave = null; // незаконченный Baamboozle продолжают на компьютере
    var html =
      "<div class=\"home" + (phone ? ' is-phone' : '') + "\"><header class=\"nav\">" + _t("<a class=\"nav-logo\" href=\"#\" data-nav=\"top\" aria-label=\"TUR TUR — на главную\">{0}</a>", [UI.wordmark('wordmark-nav')]) + _t("<nav class=\"nav-links\" aria-label=\"Разделы\">") + _t("{0}<a href=\"#how\" data-nav=\"how\">Как играть</a>", [(phone ? '' : _t("<a href=\"#topics\" data-nav=\"topics\">Темы</a>"))]) + "</nav><div class=\"nav-cta\">" + UI.langSwitch() + '<button type="button" class="btn btn-ghost btn-small nav-set" data-nav="settings" aria-label="' + _t("Настройки") + '" title="' + _t("Настройки") + '">⚙<span class="nav-set-t">' + _t("Настройки") + (FB.Adm && FB.Adm.isAdmin() ? (FB.Adm.canManage() ? ' 👑' : ' ⭐') : '') + '</span></button>' + "<button type=\"button\" class=\"btn btn-ghost btn-small\" data-nav=\"code\">" + _t("Ввести код") + "</button>" + _t("<button type=\"button\" class=\"btn btn-yellow btn-small\" id=\"createBtnNav\">Создать игру</button>") + "</div></header>" + (hostSave ? "<div class=\"resume-bar\">" + _t("<span>У вас есть незаконченная игра «{0}» — {1}.</span><span class=\"resume-btns\">", [UI.esc(hostSave.title), (hostSave.text || _t("осталось {0} {1}", [hostSave.left, UI.plural(hostSave.left, 'плитка', 'плитки', 'плиток')]))]) + "<button class=\"btn btn-small btn-yellow\" id=\"resumeBtn\" type=\"button\">" + _t("Продолжить") + "</button><button class=\"btn btn-small btn-ghost\" id=\"dropBtn\" type=\"button\">" + _t("Удалить") + "</button></span></div>" : '') + "<section class=\"hero\"><div class=\"hero-text\">" + UI.wordmark('wordmark-xl drop') + "<p class=\"hero-lead\">" + _t("Командная викторина для урока. Разделитесь на команды, открывайте плитки, отвечайте и ловите бонусы.") + "</p><form class=\"joinbar\" id=\"joinForm\" autocomplete=\"off\" novalidate><label class=\"sr-only\" for=\"codeInput\">" + _t("Код игры") + _t("</label><input id=\"codeInput\" class=\"code-input\" inputmode=\"numeric\" pattern=\"[0-9 ]*\" maxlength=\"7\" placeholder=\"Код игры\" aria-describedby=\"joinErr\"><button class=\"btn btn-yellow btn-lg\" type=\"submit\">") + _t("Войти") + "</button></form><p class=\"form-err\" id=\"joinErr\" role=\"alert\"></p><div class=\"hero-actions\">" + _t("<button class=\"btn btn-white btn-lg\" id=\"createBtn\" type=\"button\">Создать игру</button>") + (plSave ? "<button class=\"btn btn-ghost\" type=\"button\" id=\"rejoinBtn\">" + _t("Вернуться в игру {0}", [UI.esc(UI.fmtCode(plSave.code))]) + "</button>" : '') + "</div><ul class=\"hero-facts\"><li><b>" + qCount + "</b> " + UI.plural(qCount, 'вопрос', 'вопроса', 'вопросов') + "</li><li><b>" + topicCount + "</b> " + UI.plural(topicCount, 'тема', 'темы', 'тем') + "</li><li>" + _t("<b>15</b> бонусов") + "</li></ul></div><div class=\"hero-art\">" + heroBoard() + "</div></section>" + (phone ? '' : "<section class=\"lib-wrap\" id=\"topics\"><div class=\"lib-head\"><h2 class=\"sec-h\">" + _t("Выберите тему и играйте") + "</h2><div class=\"search lib-search\">" + UI.SEARCH_ICO + _t("<input type=\"search\" id=\"homeSearch\" placeholder=\"Поиск по темам и вопросам\" aria-label=\"Поиск темы\"></div></div>") + (subjCount > 1 ? libChips() : '') + "<div id=\"libArea\">" + homeTopicCards('') + "</div></section>") + "<section class=\"how-wrap\" id=\"how\"><h2 class=\"sec-h\">" + _t("Как играть") + "</h2><ol class=\"how\"><li>" + _t("<b>Создайте игру</b><span>Выберите предмет и темы, количество команд, таймер, фон и бонусы.</span>") + "</li><li>" + _t("<b>Разделитесь на команды</b><span>Отвечайте вслух у доски — или заходите с телефонов по коду с экрана.</span>") + "</li><li>" + _t("<b>Открывайте плитки</b><span>Лёгкий вопрос — 10 очков, средний — 15, сложный — 20. За некоторыми плитками прячутся бонусы.</span>") + "</li></ol></section><footer class=\"foot\">" + _t("<span class='tt-inline'>TUR TUR</span> — командная викторина. В базе: {0}.<span class=\"foot-copy\">© 2026 azaa29457-dot. Все права защищены. Копировать сайт и вопросы без разрешения автора нельзя.</span>", [FB.subjects.map(function (s) { return UI.esc(s.title + (s.grade ? ' ' + s.grade : '')); }).join(', ')]) + "</footer></div>";
    UI.screen('home', html);
    var input = UI.$('#codeInput');
    const links=document.createElement('div');links.className='tc-links';
    links.innerHTML='<button type="button" data-tur="clans">Кланы</button><button type="button" data-tur="profile">'+FB.Club.avatar(FB.Club.current())+' Профиль</button>';
    UI.$('.nav-cta').before(links);
    if (opts.code) input.value = UI.fmtCode(opts.code);
    if (opts.error) { UI.$('#joinErr').textContent = opts.error; }
    input.addEventListener('input', function () {
      var d = input.value.replace(/\D/g, '').slice(0, 6);
      input.value = d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d;
      UI.$('#joinErr').textContent = '';
    });
    UI.$('#joinForm').addEventListener('submit', function (e) {
      e.preventDefault();
      FB.FX.unlock();
      var d = input.value.replace(/\D/g, '');
      if (d.length !== 6) { UI.$('#joinErr').textContent = _t("Код состоит из 6 цифр — посмотрите на экран организатора."); input.focus(); return; }
      FB.Player.start(d);
    });
    var rj = UI.$('#rejoinBtn');
    if (rj) rj.addEventListener('click', function () { FB.FX.unlock(); FB.Player.start(plSave.code); });
    function create() { FB.FX.unlock(); UI.setup(); }
    UI.$('#createBtn').addEventListener('click', create);
    UI.$('#createBtnNav').addEventListener('click', create);
    UI.$('.nav').addEventListener('click', function (e) {
      var a = e.target.closest('[data-nav]');
      if (!a) return;
      e.preventDefault();
      var k = a.getAttribute('data-nav');
      if (k === 'top') root.scrollTo({ top: 0, behavior: 'smooth' });
      else if (k === 'settings') { if (FB.Adm) FB.Adm.settings(); }
      else if (k === 'code') { root.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(function () { input.focus(); }, 250); }
      else { var el = document.getElementById(k); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
    if (!phone) UI.$('#homeSearch').addEventListener('input', function (e) { UI.$('#libArea').innerHTML = homeTopicCards(e.target.value); });
    var chips = UI.$('#libChips');
    if (chips) chips.addEventListener('click', function (e) {
      var c = e.target.closest('[data-lib]');
      if (!c) return;
      libSubj = c.getAttribute('data-lib');
      UI.$$('.lib-chip', chips).forEach(function (b) { var on = b === c; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      UI.$('#homeSearch').value = '';
      UI.$('#libArea').innerHTML = homeTopicCards('');
    });
    if (!phone) UI.$('#libArea').addEventListener('click', function (e) {
      var c = e.target.closest('[data-play]');
      if (!c) return;
      FB.FX.unlock();
      UI.setup(3, [c.getAttribute('data-play')]);
    });
    var rb = UI.$('#resumeBtn');
    if (rb) rb.addEventListener('click', function () { FB.FX.unlock(); FB.Host.resume(); });
    var db = UI.$('#dropBtn');
    if (db) db.addEventListener('click', function () {
      UI.confirm(_t("Удалить незаконченную игру? Её нельзя будет продолжить."), _t("Удалить")).then(function (ok) {
        if (ok) { FB.Host.clearSave(); UI.home(); }
      });
    });
  };

  /* ===================== Создание игры ===================== */
  UI.logo = function (item, cls) {
    if (item && item.img) return '<img class="' + (cls || 'logo') + '" src="' + UI.esc(item.img) + '" alt="" draggable="false">';
    return '<span class="' + (cls || 'logo') + ' logo-emo" aria-hidden="true">' + ((item && item.icon) || '📘') + '</span>';
  };
  /* Значок раздела: три картинки его первых тем веером */
  UI.stackLogo = function (topics, cls) {
    return '<span class="' + (cls || 'logo') + ' logo-stack" aria-hidden="true">' + topics.slice(0, 3).map(function (t) {
      return t.img ? '<img src="' + UI.esc(t.img) + '" alt="" draggable="false">' : '<i>' + (t.icon || '📘') + '</i>';
    }).join('') + '</span>';
  };
  /* Свои картинки бонусов: организатор выбирает файл на своём устройстве, картинка хранится только в этом браузере */
  var ownPw = null;
  UI.ownPw = function () { if (!ownPw) ownPw = UI.store.get('alibaba.pwimg', {}) || {}; return ownPw; };
  UI.setOwnPw = function (id, url) {
    var m = UI.ownPw();
    if (url) m[id] = url; else delete m[id];
    try { localStorage.setItem('alibaba.pwimg', JSON.stringify(m)); return true; }
    catch (e) { delete m[id]; return false; }
  };
  UI.pwSrc = function (id, sticker) {
    var o = UI.ownPw()[id], p = E.POWER[id];
    return o || (p ? (sticker ? p.sticker : p.img) : '');
  };
  UI.powerImg = function (id, cls) {
    var p = E.POWER[id];
    return p ? '<img class="' + (cls || 'pw-img') + (UI.ownPw()[id] ? ' own' : '') + '" src="' + UI.pwSrc(id) + '" alt="" draggable="false">' : '';
  };
  /* Карточка бонуса как в Baamboozle: белая карточка с цветной полосой сверху, картинка-наклейка в голубом квадрате,
     под ней — отдельная полоса с надписью («Go to first place!»). o.extra — что поставить под надписью (кнопки). */
  UI.bzCard = function (o) {
    var p = E.POWER[o.id];
    if (!p) return '';
    var tone = o.tone || E.POWER_TONE[o.id] || 'good';
    return '<div class="bzc bzc-' + tone + ' pw-' + o.id + (o.cls ? ' ' + o.cls : '') + '">' +
      '<div class="bzc-card"><div class="bzc-head">' + (o.close ? '<button type="button" class="bzc-x" data-q="next" aria-label="' + _t("Закрыть") + '" hidden>✖</button>' : '') + (o.head || '') + '</div>' +
      '<div class="bzc-body"><div class="bzc-box' + (UI.ownPw()[o.id] ? ' own' : '') + '"><span class="pw-art"><img class="bzc-img" src="' + UI.pwSrc(o.id, true) + '" alt="" draggable="false"></span></div></div></div>' +
      '<div class="bzc-label"' + (o.labelId ? ' id="' + o.labelId + '"' : '') + '>' + UI.esc(o.text || '') + '</div>' + (o.extra || '') + '</div>';
  };
  UI.bzOk = function (attrs) {
    return '<button type="button" class="bzc-ok" ' + (attrs || '') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' + _t("Okay!") + '</button>';
  };

  var DEFAULT_CFG = {
    mode: 'screen', teamCount: 2, teams: [_t("Команда 1"), _t("Команда 2"), _t("Команда 3"), _t("Команда 4")],
    count: 16, timer: 30, theme: 'newyear', winVideo: '', bgame: 'gold', minutes: 7, squadOn: false, squadMax: 4,
    powerOn: true, ac: true, veil: false, veilV: 2, nyv: 1, appOnly: true, freq: 'mid', powerIds: E.PRESETS.classic.slice(), traitors: 1, perDay: 5
  };
  var S = null;

  function loadCfg() {
    var c = UI.store.get('alibaba.setup', null) || {};
    var out = {};
    Object.keys(DEFAULT_CFG).forEach(function (k) { out[k] = c[k] != null ? c[k] : (Array.isArray(DEFAULT_CFG[k]) ? DEFAULT_CFG[k].slice() : DEFAULT_CFG[k]); });
    if (!Array.isArray(out.teams) || out.teams.length < 4) out.teams = DEFAULT_CFG.teams.slice();
    out.powerIds = (out.powerIds || []).filter(function (id) { return E.POWER[id]; });
    if (!out.powerIds.length) out.powerIds = E.PRESETS.classic.slice();
    if (c.nyv !== 1) { out.theme = 'newyear'; out.nyv = 1; } // новогодняя тема по умолчанию (один раз)
    if (c.veilV !== 2) { out.veil = false; out.veilV = 2; } // «шум от Gemini» теперь по умолчанию выключен
    if ([2, 3, 4].indexOf(out.teamCount) < 0) out.teamCount = 2;
    if (['screen', 'blooket', 'traitor'].indexOf(out.mode) < 0) out.mode = 'kahoot';
    if (out.mode === 'screen' && UI.isPhone()) out.mode = 'kahoot'; // на телефоне Baamboozle не создаётся
    if (out.traitors !== 2) out.traitors = 1;
    if (FB.Traitor && FB.Traitor.PER_DAY.indexOf(out.perDay) < 0) out.perDay = 5;
    if (!FB.Blooket || !FB.Blooket.GAMES[out.bgame]) out.bgame = 'gold';
    if (FB.Blooket && FB.Blooket.MINUTES.indexOf(out.minutes) < 0) out.minutes = 7;
    return out;
  }
  function saveCfg() { UI.store.set('alibaba.setup', S.cfg); }
  function subjectById(id) { return FB.subjects.filter(function (x) { return x.id === id; })[0] || null; }

  UI.setup = function (startStep, preselect) {
    S = {
      step: startStep || 1,
      subjectId: FB.subjects.length === 1 ? FB.subjects[0].id : null,
      query: '', topicQuery: '',
      selected: (preselect || []).filter(function (k) { return FB.findTopic(k); }),
      cfg: loadCfg()
    };
    if (S.selected.length) S.subjectId = S.selected[0].split('/')[0];
    if (S.step === 3 && !S.selected.length) S.step = 1;
    UI.applyTheme(S.cfg.theme);
    renderSetup();
  };

  function stepper() {
    var steps = [_t("Предмет"), _t("Тема"), _t("Настройки")];
    return _t("<ol class=\"stepper\" aria-label=\"Шаги\">") + steps.map(function (t, i) {
      var n = i + 1, cls = n === S.step ? 'on' : (n < S.step ? 'done' : '');
      return '<li class="' + cls + '"' + (n === S.step ? ' aria-current="step"' : '') + '><span class="num">' + n + '</span><span class="t">' + t + '</span></li>';
    }).join('') + "</ol>";
  }

  function renderSetup() {
    var body = S.step === 1 ? stepSubject() : (S.step === 2 ? stepTopics() : stepSettings());
    UI.screen('setup',
      "<div class=\"setup step" + S.step + "\"><header class=\"setup-top\"><button class=\"btn btn-ghost btn-small\" id=\"backBtn\" type=\"button\">" + _t("← Назад") + "</button>" + stepper() + "<span class=\"setup-logo\">" + UI.wordmark('wordmark-sm') + "</span></header><div class=\"setup-body\" id=\"setupBody\">" + body + "</div>" + (S.step === 3 ? _t("<footer class=\"setup-bar\"><button class=\"btn btn-yellow btn-lg\" id=\"createGameBtn\" type=\"button\">Создать игру</button></footer>") : '') + "</div>");
    bindSetup();
  }

  /* ---- поиск тем ---- */
  function searchTopics(query, subjectId) {
    var words = UI.norm(query).split(/[\s,.;:!?«»"()]+/).filter(Boolean).map(function (w) {
      return w.length > 6 ? w.slice(0, -2) : (w.length > 4 ? w.slice(0, -1) : w);
    });
    var res = [];
    FB.subjects.forEach(function (s) {
      if (subjectId && s.id !== subjectId) return;
      s.topics.forEach(function (t) {
        var main = UI.norm(t.title + ' ' + t.tags + ' ' + s.title + ' ' + s.grade);
        var score = 0, okAll = true;
        words.forEach(function (w) {
          if (UI.norm(t.title).indexOf(w) >= 0) score += 3;
          else if (main.indexOf(w) >= 0) score += 2;
          else if (w.length >= 4 && t.q.some(function (x) { return UI.norm(x.text).indexOf(w) >= 0; })) score += 1;
          else okAll = false;
        });
        if (okAll && words.length) res.push({ s: s, t: t, score: score });
      });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return res;
  }
  UI.searchTopics = searchTopics;

  function gameCard(attr, i, logoHtml, title, sub, count) {
    return '<button type="button" class="game-card gc' + (i % 8) + '" ' + attr + '>' +
      '<span class="gc-art">' + logoHtml + (count ? '<span class="gc-n">' + count + '</span>' : '') + '</span>' +
      '<span class="gc-body"><span class="gc-t">' + UI.esc(title) + '</span>' + (sub ? '<span class="gc-s">' + UI.esc(sub) + '</span>' : '') + '</span>' +
    '</button>';
  }
  UI.gameCard = gameCard;
  /* Переключатель языка ҚАЗ / РУС: смена языка перезагружает страницу */
  UI.langSwitch = function (cls) {
    var L = FB.I18N.lang;
    return '<div class="lang-sw' + (cls ? ' ' + cls : '') + '" role="group" aria-label="Тіл / Язык">' +
      [['kk', 'ҚАЗ', 'Қазақша'], ['ru', 'РУС', 'Русский']].map(function (x) {
        return '<button type="button" data-lang="' + x[0] + '" aria-pressed="' + (L === x[0]) + '" title="' + x[2] + '" lang="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>';
  };
  /* Подпись предмета: класс и, на казахском, язык вопросов, если они ещё не переведены */
  UI.subjectSub = function (s) {
    if (FB.I18N.lang !== 'kk' || s.qlang === 'kk') return s.grade;
    return s.grade + ' · ' + (s.qlang === 'en' ? _t("сұрақтары ағылшын тілінде") : _t("сұрақтары орыс тілінде"));
  };
  function qn(n) { return n + ' ' + UI.plural(n, 'вопрос', 'вопроса', 'вопросов'); }

  function topicResults(query, subjectId) {
    var res = searchTopics(query, subjectId);
    if (!res.length) return "<p class=\"empty\">" + _t("Ничего не нашлось по запросу «{0}»", [UI.esc(query)]) + "</p>";
    return '<div class="lib">' + res.map(function (r, i) {
      return gameCard('data-topic="' + UI.esc(FB.topicKey(r.s.id, r.t.id)) + '"', i, UI.logo(r.t, 'gc-logo'), r.t.title,
        subjectId ? '' : r.s.title + (r.s.grade ? ', ' + r.s.grade : ''), qn(r.t.q.length));
    }).join('') + '</div>';
  }

  /* ---- Шаг 1: предмет ---- */
  function stepSubject() {
    return "<h2 class=\"setup-h\">" + _t("Предмет") + "</h2><div class=\"search\">" + _t("{0}<input type=\"search\" id=\"globalSearch\" placeholder=\"Поиск темы\" value=\"{1}\" aria-label=\"Поиск темы\">", [UI.SEARCH_ICO, UI.esc(S.query)]) + "</div><div id=\"searchArea\">" + subjectArea() + "</div>";
  }
  function subjectArea() {
    if (S.query.trim()) return topicResults(S.query, null);
    var multi = UI.GROUPS.filter(function (g) { return FB.subjects.some(function (s) { return s.group === g[0]; }); }).length > 1;
    return UI.GROUPS.map(function (g) {
      var list = FB.subjects.filter(function (s) { return s.group === g[0]; });
      if (!list.length) return '';
      return (multi ? '<h3 class="grp-h">' + g[1] + '</h3>' : '') + '<div class="lib subjects-lib">' + list.map(function (s) {
        return gameCard('data-subject="' + UI.esc(s.id) + '"', FB.subjects.indexOf(s) + 4, UI.logo(s, 'gc-logo'), s.title, UI.subjectSub(s),
          s.topics.length + ' ' + UI.plural(s.topics.length, 'тема', 'темы', 'тем'));
      }).join('') + '</div>';
    }).join('');
  }

  /* ---- Шаг 2: тема ---- */
  function stepTopics() {
    var s = subjectById(S.subjectId);
    if (!s) { S.step = 1; return stepSubject(); }
    return "<h2 class=\"setup-h with-logo\">" + UI.logo(s, 'h-logo') + UI.esc(s.title) + (s.grade ? ' <span class="grade">' + UI.esc(s.grade) + '</span>' : '') + "</h2><div class=\"search\">" + _t("{0}<input type=\"search\" id=\"topicSearch\" placeholder=\"Поиск темы\" value=\"{1}\" aria-label=\"Поиск темы\">", [UI.SEARCH_ICO, UI.esc(S.topicQuery)]) + "</div><div id=\"topicArea\">" + topicArea(s) + "</div>";
  }
  /* Темы, разбитые по разделам учебника (поле section у темы) */
  UI.sectionsOf = function (s) {
    if (!s.topics.some(function (t) { return t.section; })) return null;
    var out = [];
    s.topics.forEach(function (t) {
      var last = out[out.length - 1];
      if (!last || last.name !== t.section) out.push(last = { name: t.section, topics: [] });
      last.topics.push(t);
    });
    return out;
  };
  function topicArea(s) {
    if (S.topicQuery.trim()) return topicResults(S.topicQuery, s.id);
    var total = s.topics.reduce(function (a, t) { return a + t.q.length; }, 0);
    var mix = s.topics.length > 1 ? gameCard('data-mix="' + UI.esc(s.id) + '"', 0, '<img class="gc-logo" src="img/ui/mix.webp" alt="" draggable="false">', _t("Все темы"), _t("Вперемешку"), qn(total)) : '';
    var secs = UI.sectionsOf(s);
    if (secs) {
      var n = 0;
      return '<div class="lib">' + mix + '</div>' + secs.map(function (sec, si) {
        var sum = sec.topics.reduce(function (a, t) { return a + t.q.length; }, 0);
        return '<h3 class="sec-h">' + UI.esc(sec.name) + '</h3><div class="lib">' +
          (sec.topics.length > 1 ? gameCard('data-sec="' + UI.esc(s.id) + '|' + si + '"', 0, UI.stackLogo(sec.topics, 'gc-logo'), _t("Весь раздел"),
            _t("{0} {1} вперемешку", [sec.topics.length, UI.plural(sec.topics.length, 'тема', 'темы', 'тем')]), qn(sum)) : '') +
          sec.topics.map(function (t) {
            n++;
            return gameCard('data-topic="' + UI.esc(FB.topicKey(s.id, t.id)) + '"', n, UI.logo(t, 'gc-logo'), t.title, '', qn(t.q.length));
          }).join('') + '</div>';
      }).join('');
    }
    return '<div class="lib">' + mix +
      s.topics.map(function (t, i) {
        return gameCard('data-topic="' + UI.esc(FB.topicKey(s.id, t.id)) + '"', i + 1, UI.logo(t, 'gc-logo'), t.title, '', qn(t.q.length));
      }).join('') + '</div>';
  }

  /* ---- Шаг 3: настройки ---- */
  function seg(name, options, value) {
    return '<div class="seg" role="radiogroup" data-seg="' + name + '">' + options.map(function (o) {
      var on = String(o.v) === String(value);
      return '<button type="button" role="radio" aria-checked="' + on + '" class="' + (on ? 'on' : '') + '" data-v="' + UI.esc(o.v) + '"' + (o.disabled ? ' disabled' : '') + '>' + o.t + '</button>';
    }).join('') + '</div>';
  }
  function row(name, ctl, extraCls) {
    return '<div class="set-row' + (extraCls ? ' ' + extraCls : '') + '"><span class="set-name">' + name + '</span><div class="set-ctl">' + ctl + '</div></div>';
  }
  /* Что выбрано: одна тема, целый раздел учебника или все темы предмета */
  function selectionInfo() {
    var keys = S.selected, first = FB.findTopic(keys[0]);
    if (keys.length === 1) return { kind: 'one', first: first, title: first.topic.title };
    var secs = UI.sectionsOf(first.subject) || [], key = keys.slice().sort().join(',');
    for (var i = 0; i < secs.length; i++) {
      var sk = secs[i].topics.map(function (t) { return FB.topicKey(first.subject.id, t.id); }).sort().join(',');
      if (secs[i].topics.length > 1 && sk === key) return { kind: 'section', first: first, title: secs[i].name, sec: secs[i] };
    }
    return { kind: 'all', first: first, title: _t("Все темы") };
  }
  function chosenHeader() {
    var info = selectionInfo(), first = info.first;
    var logo = info.kind === 'one' ? UI.logo(first.topic, 'h-logo') :
      info.kind === 'section' ? UI.stackLogo(info.sec.topics, 'h-logo') : '<img class="h-logo" src="img/ui/mix.webp" alt="">';
    var sub = first.subject.title + (first.subject.grade ? ', ' + first.subject.grade : '') + (info.kind === 'section' ? _t(". Весь раздел") : '');
    return '<div class="chosen">' + logo + '<span><b>' + UI.esc(info.title) + '</b><small>' + UI.esc(sub) + '</small></span></div>';
  }
  function stepSettings() {
    var c = S.cfg;
    var avail = E.availableCount(S.selected);
    var opts;
    if (c.mode === 'kahoot') {
      opts = [10, 15, 20, 25, 30].filter(function (n) { return n <= avail; });
      if (avail < 30 && opts.indexOf(avail) < 0) opts.push(avail);
      if (opts.indexOf(c.count) < 0) c.count = opts.filter(function (n) { return n <= 20; }).pop() || opts[0];
    } else {
      opts = [16, 24]; // поле 4 × 4 или 4 × 6, как в Baamboozle
      if (opts.indexOf(c.count) < 0) c.count = 16;
      // без бонусов поле из 24 плиток можно собрать, только если в темах есть 24 вопроса (вопросы не повторяются)
      if (!c.powerOn && avail < 24 && c.count === 24) c.count = 16;
    }
    var teamInputs = '';
    for (var i = 0; i < c.teamCount; i++) {
      teamInputs += _t("<label class=\"team-input\" style=\"--tc:{0}\"><span class=\"dot\" aria-hidden=\"true\"></span><span class=\"sr-only\">Команда {1}</span><input type=\"text\" maxlength=\"24\" data-team=\"{2}\" value=\"{3}\">", [E.TEAM_COLORS[i], (i + 1), i, UI.esc(c.teams[i])]) + "</label>";
    }
    // «Предатель» есть только в биологии; в других предметах этой кнопки нет — там три режима
    var TR = FB.Traitor, trOk = !!TR && !!S.selected[0] && S.selected[0].split('/')[0] === TR.SUBJECT;
    if (c.mode === 'traitor' && !trOk) { c.mode = 'kahoot'; saveCfg(); }
    var isK = c.mode === 'kahoot', isB = c.mode === 'blooket', isT = c.mode === 'traitor';
    var modes = [['screen', 'Baamboozle', 'screen'], ['kahoot', 'Kahoot', 'phones'], ['blooket', 'Blooket', 'blooket'], ['traitor', _t("Предатель"), 'traitor']].filter(function (m) { return m[0] !== 'traitor' || trOk; }).map(function (m) {
      var on = c.mode === m[0], off = m[0] === 'screen' && UI.isPhone();
      return '<button type="button" role="radio" aria-checked="' + on + '" class="mode' + (on ? ' on' : '') + (off ? ' off' : '') + '" data-mode="' + m[0] + '"' + (off ? ' disabled' : '') + '>' +
        '<img src="' + (m[0] === 'traitor' ? 'img/tr/traitor.svg' : 'img/ui/' + m[2] + '.webp') + '" alt="" draggable="false"><b>' + m[1] + '</b>' + (off ? '<small class="mode-note">' + _t("только на компьютере") + '</small>' : '') + '</button>';
    }).join('');
    var BL = FB.Blooket;
    var bgames = isB ? BL.ORDER.map(function (id) {
      var g = BL.GAMES[id], on = c.bgame === id;
      return '<button type="button" role="radio" aria-checked="' + on + '" class="bgame' + (on ? ' on' : '') + '" data-bgame="' + id + '">' +
        '<img src="' + FB.Blooket.image(g.img) + '" alt="" draggable="false"><b>' + UI.esc(g.name) + '</b><small>' + UI.esc(g.about) + '</small></button>';
    }).join('') : '';
    var timers = isK ? [10, 20, 30, 60] : [0, 20, 30, 45, 60];
    if (timers.indexOf(c.timer) < 0) c.timer = isK ? 20 : 30;
    var themes = UI.THEMES.map(function (t) {
      var on = c.theme === t.id;
      return '<button type="button" role="radio" aria-checked="' + on + '" class="theme-sw th-' + t.id + (on ? ' on' : '') + '" data-theme-pick="' + t.id + '">' +
        '<span class="sw-prev" aria-hidden="true"><i></i><i></i><i></i></span><span class="sw-name">' + t.name + '</span></button>';
    }).join('');
    // бонусы как в Baamboozle: у каждого картинка и переключатель; картинку можно заменить своей
    var CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
    var pws = E.POWERUPS.map(function (p) {
      var on = c.powerIds.indexOf(p.id) >= 0, own = !!UI.ownPw()[p.id];
      return '<div class="pwc pw-' + p.id + (on ? ' on' : '') + '">' +
        '<button type="button" class="pwc-main" data-pw="' + p.id + '" role="switch" aria-checked="' + on + '">' +
          '<span class="pwc-box' + (own ? ' own' : '') + '"><img src="' + UI.pwSrc(p.id, true) + '" alt="" draggable="false"></span>' +
          '<b>' + UI.esc(p.name) + '</b><span class="pwc-sw" aria-hidden="true"></span></button>' +
        '<span class="pwc-tools"><button type="button" class="pwc-pic" data-pwpic="' + p.id + '" title="' + _t("Своя картинка") + '" aria-label="' + _t("Своя картинка") + '">' + CAM + '</button>' +
          (own ? '<button type="button" class="pwc-pic" data-pwreset="' + p.id + '" title="' + _t("Вернуть картинку") + '" aria-label="' + _t("Вернуть картинку") + '">↺</button>' : '') + '</span></div>';
    }).join('');
    return chosenHeader() +
      '<div class="settings">' +
        row(_t("Режим"), '<div class="modes" role="radiogroup">' + modes + '</div>') +
        (isB ? "" + row(_t("Игра"), '<div class="bgames" role="radiogroup">' + bgames + '</div>', 'tall') + row(_t("Время"), seg('minutes', BL.MINUTES.map(function (n) { return { v: n, t: _t("{0} мин", [n]) }; }), c.minutes)) + "<p class=\"set-note\">" + _t("Каждый отвечает на своём телефоне в своём темпе. Вопросы — из выбранных тем ({0} {1}), у каждого в своём порядке.", [Math.min(avail, BL.POOL_MAX), UI.plural(Math.min(avail, BL.POOL_MAX), 'вопрос', 'вопроса', 'вопросов')]) + "</p>" : '') +
        (isT ? "" + row(_t("Предатели"), seg('traitors', [{ v: 1, t: _t("1 предатель") }, { v: 2, t: _t("2 предателя") }], c.traitors)) + row(_t("Вопросов в день"), seg('perDay', TR.PER_DAY.map(function (n) { return { v: n, t: String(n) }; }), c.perDay)) + "<p class=\"set-note\">" + _t("Каждый играет на своём телефоне. Роли раздаются случайно: предатель, медик, шериф и мирные жители. У каждого поле из 50 вопросов: №1 — самый лёгкий, №50 — самый трудный. Верный ответ — номер × 10 монет, ошибка — минус половина.{0}{1} Нужно хотя бы 4 игрока.", [(c.traitors === 2 ? _t(" Двое предателей будет, если игроков 7 или больше.") : ''), (avail < TR.SIZE ? " " + _t("В выбранных темах {0} {1} — остальные добавятся из других тем биологии.", [avail, UI.plural(avail, 'вопрос', 'вопроса', 'вопросов')]) : '')]) + "</p>" : '') +
        (isK || isB ? row(_t("Командный режим"), "<label class=\"switch\">" + _t("<input type=\"checkbox\" id=\"squadOn\"{0}><span class=\"sw\" aria-hidden=\"true\"></span><span class=\"sr-only\">Командный режим</span>", [c.squadOn ? ' checked' : '']) + "</label><p class=\"set-note\">" +
          (isB ? _t("Игроки сами создают команды с названием или вступают в чужие. Из команды выйти нельзя. Счёт у команды общий: улов, золото и крипта игроков идут в команду, а «−25%» или кража отнимают у всей команды. Красть и меняться можно только с другими командами.")
            : _t("Игроки сами создают команды с названием или вступают в чужие. Из команды выйти нельзя. Очки команды — сумма очков её игроков; бонусы действуют только на соперников.")) + "</p>") +
          (c.squadOn ? row(_t("Игроков в команде"), seg('squadMax', FB.Squads.SIZES.map(function (n) { return { v: n, t: n ? _t("до {0}", [n]) : _t("без ограничения") }; }), c.squadMax)) : '') : '') +
        (isK || isB || isT ? '' : row(_t("Команды"), "<div class=\"row-gap\">" + seg('teamCount', [{ v: 2, t: '2' }, { v: 3, t: '3' }, { v: 4, t: '4' }], c.teamCount) + _t("<button type=\"button\" class=\"dice-btn\" id=\"randNames\" aria-label=\"Случайные названия\" title=\"Случайные названия\"><img src=\"img/ui/dice.webp\" alt=\"\"></button></div><div class=\"team-inputs\">") + teamInputs + "</div>")) +
        (isB || isT ? '' : row(_t("Вопросы"), seg('count', opts.map(function (n) { return { v: n, t: String(n), disabled: !isK && !c.powerOn && n > avail }; }), c.count) +
          (!isK && c.count > avail ? "<p class=\"set-note\">" + _t("В выбранных темах {0} {1} — на поле из {2} плиток остальные {3} станут бонусами. Чтобы все плитки были вопросами, выберите несколько тем или «Все темы».", [avail, UI.plural(avail, 'вопрос', 'вопроса', 'вопросов'), c.count, (c.count - avail)]) + "</p>" :
            (!isK && !c.powerOn && avail < 24 ? "<p class=\"set-note\">" + _t("Поле из 24 плиток без бонусов: нужно хотя бы 24 вопроса, а в выбранных темах {0}.", [avail]) + "</p>" : ''))) +
          row(_t("Таймер"), seg('timer', timers.map(function (n) { return { v: n, t: n ? _t("{0} с", [n]) : _t("Нет") }; }), c.timer))) +
        row(_t("Фон"), '<div class="themes" role="radiogroup">' + themes + '</div>') +
        row(_t("Мощный античит (приложение)"), "<label class=\"switch\">" + _t("<input type=\"checkbox\" id=\"appOnly\"{0}><span class=\"sw\" aria-hidden=\"true\"></span><span class=\"sr-only\">Мощный античит (приложение)</span>", [c.appOnly !== false ? ' checked' : '']) + "</label><p class=\"set-note\">" + _t("Включено: с Android войти можно только в приложении TUR TUR — Gemini и другие ИИ видят чёрный экран, голос ИИ ловится сразу. Выключено: все входят по коду с сайта. Айфоны всегда играют через сайт.") + "</p>") +
(isK || isB || isT ? row(_t("Скрыть вопросы от Gemini"), "<label class=\"switch\">" + _t("<input type=\"checkbox\" id=\"veilOn\"{0}><span class=\"sw\" aria-hidden=\"true\"></span><span class=\"sr-only\">Скрыть вопросы от Gemini</span>", [c.veil === true ? ' checked' : '']) + "</label><p class=\"set-note\">" + _t("Вопрос и ответы на телефонах рисуются «бегущим шумом»: глазами читается, а на скриншоте, демонстрации экрана и для Gemini — только шум.") + "</p>") : '') +
        (c.mode === 'screen' ? '' : row(_t("Античит"), "<label class=\"switch\">" + _t("<input type=\"checkbox\" id=\"acOn\"{0}><span class=\"sw\" aria-hidden=\"true\"></span><span class=\"sr-only\">Античит</span>", [c.ac !== false ? ' checked' : '']) + "</label><p class=\"set-note\">" + _t("Во время игры выходить нельзя: если игрок уйдёт из игры, будет держать что-то поверх неё дольше 3 секунд (Gemini, «Обвести и найти», шторка), разделит экран или звук игры перебьёт голосовой помощник — организатор сразу видит окошко с его ником, а ответы игрока блокируются на 10 секунд. Случайный миг не считается. С одного телефона можно войти только одним игроком. Для входа нужен микрофон: игра проверяет, не забрал ли его голосовой помощник (звук не записывается); кто запретит микрофон во время игры — удаляется.") + "</p>")) +
        (isT || isB ? '' : row(_t("Бонусы"), "<label class=\"switch\">" + _t("<input type=\"checkbox\" id=\"powerOn\"{0}><span class=\"sw\" aria-hidden=\"true\"></span><span class=\"sr-only\">Бонусы</span>", [(c.powerOn ? ' checked' : '')]) + "</label>" +
          (isK ? "<p class=\"set-note\">" + _t("После вопроса одному из ответивших верно может выпасть бонус, как в Baamboozle.") + "</p>" : '') +
          (isB ? "<p class=\"set-note\">" + _t("Иногда после верного ответа выпадает бонус, как в Baamboozle.") + "</p>" : '')) +
        (c.powerOn ?
          (isK || isB ? row(_t("Частота"), seg('freq', [{ v: 'low', t: _t("Мало") }, { v: 'mid', t: _t("Средне") }, { v: 'high', t: _t("Много") }], c.freq)) :
            "<p class=\"set-note\">" + _t("Как в Baamboozle: на поле из 24 плиток — 8 бонусов, из 16 — 5. «Swap points» бывает в половине игр, не больше одного.") + "</p>") +
          row(_t('Power-ups'), "<div class=\"pws\">" + pws + "</div><div class=\"row-gap pws-foot\"><button type=\"button\" class=\"btn btn-ghost btn-small\" data-preset=\"all\">" + _t("Включить все") + "</button>" +
            (Object.keys(UI.ownPw()).length ? "<button type=\"button\" class=\"btn btn-ghost btn-small\" data-pwreset=\"*\">" + _t("Вернуть все картинки") + "</button>" : '') +
            "</div><p class=\"set-note\">" + _t("Нажмите на бонус, чтобы включить или выключить его. Кнопка с фотоаппаратом — поставить свою картинку: она хранится только в этом браузере и видна на этом экране.") + "</p><input type=\"file\" accept=\"image/*\" id=\"pwFile\" hidden>", 'tall') : '')) +
      '</div>';
  }

  function bindSetup() {
    var body = UI.$('#setupBody');
    UI.$('#backBtn').addEventListener('click', function () {
      if (S.step === 1) { UI.home(); return; }
      if (S.step === 3 && S.query.trim() && !S.fromSubject) { S.step = 1; renderSetup(); return; }
      S.step -= 1;
      if (S.step === 2 && !subjectById(S.subjectId)) S.step = 1;
      renderSetup();
    });
    var cg = UI.$('#createGameBtn');
    if (cg) cg.addEventListener('click', createGame);
    body.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-subject]'))) {
        S.subjectId = t.getAttribute('data-subject'); S.topicQuery = ''; S.step = 2; FB.FX.play('click'); renderSetup(); return;
      }
      if ((t = e.target.closest('[data-topic]'))) {
        var key = t.getAttribute('data-topic');
        S.selected = [key]; S.subjectId = key.split('/')[0]; S.fromSubject = S.step === 2; S.step = 3;
        FB.FX.play('click'); renderSetup(); return;
      }
      if ((t = e.target.closest('[data-sec]'))) {
        var parts = t.getAttribute('data-sec').split('|'), ss = subjectById(parts[0]), sec = UI.sectionsOf(ss)[+parts[1]];
        S.selected = sec.topics.map(function (tp) { return FB.topicKey(ss.id, tp.id); }); S.subjectId = ss.id; S.fromSubject = true; S.step = 3;
        FB.FX.play('click'); renderSetup(); return;
      }
      if ((t = e.target.closest('[data-mix]'))) {
        var sub = subjectById(t.getAttribute('data-mix'));
        S.selected = sub.topics.map(function (tp) { return FB.topicKey(sub.id, tp.id); }); S.fromSubject = true; S.step = 3;
        FB.FX.play('click'); renderSetup(); return;
      }
      if ((t = e.target.closest('[data-theme-pick]'))) {
        S.cfg.theme = t.getAttribute('data-theme-pick'); UI.applyTheme(S.cfg.theme); saveCfg(); rerenderSettings(); return;
      }
      if ((t = e.target.closest('[data-mode]')) && !t.disabled) { S.cfg.mode = t.getAttribute('data-mode'); saveCfg(); rerenderSettings(); return; }
      if ((t = e.target.closest('[data-bgame]'))) { S.cfg.bgame = t.getAttribute('data-bgame'); FB.FX.play('click'); saveCfg(); rerenderSettings(); return; }
      if ((t = e.target.closest('.seg button'))) {
        var name = t.closest('.seg').getAttribute('data-seg');
        var v = t.getAttribute('data-v');
        S.cfg[name] = (name === 'freq') ? v : Number(v);
        saveCfg(); rerenderSettings(); return;
      }
      if (e.target.closest('#randNames')) {
        var pool = E.shuffle(E.TEAM_NAMES.slice());
        for (var k = 0; k < 4; k++) S.cfg.teams[k] = pool[k];
        FB.FX.play('click'); saveCfg(); rerenderSettings(); return;
      }
      if ((t = e.target.closest('[data-preset]'))) { S.cfg.powerIds = E.PRESETS.all.slice(); saveCfg(); rerenderSettings(); return; }
      if ((t = e.target.closest('[data-pwpic]'))) {
        pwPending = t.getAttribute('data-pwpic');
        var fi = UI.$('#pwFile'); if (fi) { fi.value = ''; fi.click(); }
        return;
      }
      if ((t = e.target.closest('[data-pwreset]'))) {
        var rid = t.getAttribute('data-pwreset');
        if (rid === '*') Object.keys(UI.ownPw()).forEach(function (k) { UI.setOwnPw(k, null); }); else UI.setOwnPw(rid, null);
        FB.FX.play('click'); rerenderSettings(); return;
      }
      if ((t = e.target.closest('[data-pw]'))) {
        var id = t.getAttribute('data-pw');
        var j = S.cfg.powerIds.indexOf(id);
        if (j >= 0) {
          if (S.cfg.powerIds.length === 1) { UI.toast(_t("Нужен хотя бы один бонус")); return; }
          S.cfg.powerIds.splice(j, 1);
        } else S.cfg.powerIds.push(id);
        t.closest('.pwc').classList.toggle('on', j < 0); t.setAttribute('aria-checked', String(j < 0));
        FB.FX.play(j < 0 ? 'pop' : 'click');
        saveCfg(); return;
      }
    });
    body.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'globalSearch') { S.query = t.value; UI.$('#searchArea').innerHTML = subjectArea(); return; }
      if (t.id === 'topicSearch') { S.topicQuery = t.value; UI.$('#topicArea').innerHTML = topicArea(subjectById(S.subjectId)); return; }
      if (t.hasAttribute('data-team')) { S.cfg.teams[Number(t.getAttribute('data-team'))] = t.value; saveCfg(); }
      if (t.id === 'winVideo') { S.cfg.winVideo = t.value.trim(); saveCfg(); }
    });
    body.addEventListener('change', function (e) {
      if (e.target.id === 'acOn') { S.cfg.ac = e.target.checked; saveCfg(); }
      if (e.target.id === 'veilOn') { S.cfg.veil = e.target.checked; saveCfg(); }
      if (e.target.id === 'appOnly') { S.cfg.appOnly = e.target.checked; saveCfg(); }
      if (e.target.id === 'squadOn') { S.cfg.squadOn = e.target.checked; saveCfg(); rerenderSettings(); }
      if (e.target.id === 'powerOn') { S.cfg.powerOn = e.target.checked; saveCfg(); rerenderSettings(); }
      if (e.target.id === 'pwFile' && e.target.files && e.target.files[0] && pwPending) {
        var forId = pwPending;
        pwPending = null;
        shrinkImage(e.target.files[0], 320, function (url) {
          if (!url) { UI.toast(_t("Не получилось открыть картинку")); return; }
          if (!UI.setOwnPw(forId, url)) { UI.toast(_t("Не хватает места в браузере для этой картинки")); return; }
          if (S.cfg.powerIds.indexOf(forId) < 0) S.cfg.powerIds.push(forId);
          saveCfg(); FB.FX.play('pop'); rerenderSettings();
        });
      }
    });
    var gs = UI.$('#globalSearch') || UI.$('#topicSearch');
    if (gs && gs.value) { gs.focus(); gs.setSelectionRange(gs.value.length, gs.value.length); }
  }
  var pwPending = null;
  // картинка уменьшается до size × size (с сохранением пропорций), чтобы поместиться в памяти браузера
  function shrinkImage(file, size, done) {
    if (!/^image\//.test(file.type || '')) { done(null); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      var w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      var out = cv.toDataURL('image/webp', 0.86);
      if (out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/png');
      done(out);
    };
    img.onerror = function () { URL.revokeObjectURL(url); done(null); };
    img.src = url;
  }
  function rerenderSettings() {
    var y = root.scrollY;
    UI.$('#setupBody').innerHTML = stepSettings();
    root.scrollTo(0, y);
  }

  function createGame() {
    var c = S.cfg;
    if (!S.selected.length) { S.step = 1; renderSetup(); return; }
    var names = [];
    for (var i = 0; i < c.teamCount; i++) names.push(E.cleanName(c.teams[i], 24) || (_t("Команда {0}", [(i + 1)])));
    var lower = names.map(function (n) { return n.toLowerCase(); });
    if (lower.some(function (n, i) { return lower.indexOf(n) !== i; })) {
      UI.toast(_t("Названия команд повторяются"));
      var dupIn = UI.$('[data-team]'); if (dupIn) dupIn.focus();
      return;
    }
    var avail = E.availableCount(S.selected);
    var info = selectionInfo(), first = info.first;
    var title = info.kind === 'all' ? _t("{0}: все темы", [first.subject.title]) : info.title;
    var subtitle = first.subject.title + (first.subject.grade ? ', ' + first.subject.grade : '');
    FB.Host.create({
      mode: c.mode, teams: names, topicKeys: S.selected.slice(),
      count: c.mode === 'kahoot' ? Math.min(c.count, avail) : c.count, timer: c.timer, theme: c.theme, winVideo: c.winVideo,
      game: c.bgame, minutes: c.minutes, traitors: c.traitors, perDay: c.perDay,
      powerups: { on: c.powerOn, freq: c.freq, ids: c.powerIds.slice() },
      squads: { on: !!c.squadOn && (c.mode === 'kahoot' || c.mode === 'blooket'), max: c.squadMax == null ? 4 : c.squadMax },
      ac: c.ac !== false,
      veil: ['kahoot', 'blooket', 'traitor'].indexOf(c.mode) >= 0 && c.veil === true,
      appOnly: c.appOnly !== false, title: title, subtitle: subtitle
    });
  }
})(window);

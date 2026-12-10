/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Удача (FB.Luck) — только для главного админа.
   У каждого игрока Kahoot/Blooket есть множитель удачи (по умолчанию ×1). Он меняет шансы:
   Blooket — какая рыба клюнет и сколько она весит, что лежит в сундуках, сколько процентов украсть;
   Kahoot — кому из ответивших верно достанется бонус и какой (хороший или плохой).
   На ответы и очки за скорость удача не влияет. Игроки свои множители не видят.
   Менять удачу можно с компьютера организатора (клавиша L) или с телефона главного админа (кнопка 🍀):
   команды с телефона подписаны ключом главного админа, компьютер проверяет подпись. */
(function (root) {
  'use strict';
  var FB = root.FB = root.FB || {};
  var L = {};
  L.LEVELS = [0.01, 0.1, 0.5, 1, 2, 10, 100, 1000];
  L.label = function (l) { return '×' + l; };
  function rand() { return (FB.Engine && FB.Engine.random) ? FB.Engine.random() : Math.random(); }
  function norm(l) { l = Number(l); return L.LEVELS.indexOf(l) >= 0 ? l : 1; }

  L.of = function (s, pid) { return s && s.luck && s.luck[pid] != null ? norm(s.luck[pid]) : 1; };
  L.set = function (s, pid, l) {
    if (!s || !s.players || !s.players[pid]) return false;
    s.luck = s.luck || {};
    l = norm(l);
    if (l === 1) delete s.luck[pid]; else s.luck[pid] = l;
    return true;
  };
  L.all = function (s, l, except) {
    Object.keys((s && s.players) || {}).forEach(function (id) { if (id !== except) L.set(s, id, l); });
  };
  L.roster = function (s) {
    return Object.keys((s && s.players) || {}).map(function (id) {
      var p = s.players[id], t = p.tid && s.squads && s.squads[p.tid];
      return { id: id, name: p.name, av: p.av, l: L.of(s, id), on: p.online !== false, team: t ? t.name : '' };
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
  };

  /* Взвешенный выбор: g — насколько вариант хорош для игрока (−1…+1.2). Удача ×k умножает вес на k^g */
  L.pick = function (list, wf, gf, luck) {
    var k = Math.max(0.001, Number(luck) || 1), ws = list.map(function (x) {
      var w = wf(x);
      return w > 0 ? w * (k === 1 ? 1 : Math.pow(k, gf(x) || 0)) : 0;
    }), sum = ws.reduce(function (a, b) { return a + b; }, 0);
    if (!(sum > 0)) return list[list.length - 1];
    var r = rand() * sum;
    for (var i = 0; i < list.length; i++) { r -= ws[i]; if (r < 0) return list[i]; }
    return list[list.length - 1];
  };
  /* Случайное целое a..b: с удачей ближе к b, с неудачей — к a */
  L.rint = function (a, b, luck) {
    var k = Math.max(0.001, Number(luck) || 1), u = rand();
    if (k !== 1) u = Math.pow(u, k > 1 ? 1 / (1 + Math.log(k) / Math.LN10) : 1 + Math.log(1 / k) / Math.LN10);
    return Math.min(b, a + Math.floor(u * (b - a + 1)));
  };

  /* Blooket: насколько хорош улов и содержимое сундука */
  var TIER_G = [-1, -0.4, 0, 0.45, 0.8, 1.2, 1.5];
  L.fishG = function (f) { return f.special === 'lure' ? 0.3 : f.special === 'frenzy' ? 0.5 : TIER_G[f.tier | 0] || 0; };
  L.boxG = function (e) {
    var k = e[0], n = e[1];
    if (k === 'add') return Math.max(-0.3, Math.min(1.2, Math.log(n / 15) / Math.LN10));
    if (k === 'pct') return n / 50;
    if (k === 'mul') return n >= 3 ? 1.2 : 0.9;
    if (k === 'lose') return -1;
    if (k === 'none') return -0.8;
    if (k === 'steal' || k === 'hack') return 0.6;
    if (k === 'swap') return 0.2;
    return 0;
  };
  /* Kahoot: бонус для того, кто его получил */
  var POWER_G = { double: 0.6, jackpot: 1, gift: 0.5, rocket: 1, magnet: 0.7, zap: 0.5, swap: 0.3, heart: -0.4, ghost: -0.5,
    trap: -0.6, boom: -1, croc: -0.7, banana: -1, eraser: -1, virus: -0.2 };
  L.makePower = function (E, ids, scale, luck) {
    if ((Number(luck) || 1) === 1) return E.makePower(ids, scale);
    var ok = (ids || []).filter(function (id) { return E.POWER[id]; });
    if (!ok.length) return null;
    var id = L.pick(ok, function () { return 1; }, function (x) { return POWER_G[x] || 0; }, luck), k = scale || 1, p = E.POWER[id];
    var g = POWER_G[id] || 0, steps = [0, 1, 2, 3, 4];
    var st = L.pick(steps, function () { return 1; }, function (i) { return (i / 2 - 1) * (g >= 0 ? 1 : -1); }, luck);
    return { id: id, amt: p.rnd ? 5 * (1 + st) * k : (id === 'jackpot' || id === 'boom' ? 50 * k : 0) };
  };

  /* ---------- окно «Удача» (компьютер и телефон главного админа) ---------- */
  var box = null, opts = null;
  function esc(t) { return FB.UI ? FB.UI.esc(t) : String(t); }
  function tr(t, a) { return root._t ? root._t(t, a) : t; }
  function body(list) {
    if (!list) return '<p class="luck-wait">' + tr("Загружаем игроков…") + '</p>';
    if (list.err) return '<p class="luck-err">' + esc(list.err) + '</p>';
    if (!list.length) return '<p class="luck-wait">' + tr("Пока нет игроков") + '</p>';
    var me = opts && opts.me, seg = function (id, cur) {
      return '<div class="seg luck-seg">' + L.LEVELS.map(function (l) {
        return '<button type="button" data-id="' + esc(id) + '" data-l="' + l + '"' + (l === cur ? ' class="on"' : '') + '>' + L.label(l) + '</button>';
      }).join('') + '</div>';
    };
    return (me ? '<button type="button" class="btn btn-yellow luck-quick" data-quick="1">' + tr("Мне ×1000, остальным ×0.1") + '</button>' : '') +
      '<div class="luck-row luck-all"><b>' + tr("Всем") + '</b>' + seg('*', null) + '</div>' +
      list.map(function (r) {
        return '<div class="luck-row' + (r.id === me ? ' is-me' : '') + '"><b>' + esc(r.name) + (r.id === me ? ' ' + tr("(ты)") : '') +
          (r.team ? ' <small>' + esc(r.team) + '</small>' : '') + (r.on ? '' : ' <small>' + tr("не в сети") + '</small>') + '</b>' + seg(r.id, r.l) + '</div>';
      }).join('');
  }
  /* o: { me, set(id, l), all(l), quick() } */
  L.open = function (o, list) {
    L.close();
    opts = o;
    box = document.createElement('div');
    box.className = 'modal-wrap luck-wrap';
    box.innerHTML = '<div class="modal luck-modal" role="dialog" aria-modal="true" aria-label="' + tr("Удача") + '"><h2>' + tr("🍀 Удача") +
      '</h2><p class="luck-note">' + tr("Меняет шансы на рыбу, сундуки и бонусы. Игроки этого не видят.") + '</p><div class="luck-body" id="luckBody">' + body(list) +
      '</div><div class="modal-actions"><button type="button" class="btn btn-ghost-dark" data-close="1">' + tr("Закрыть") + '</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target.closest('[data-close]')) { L.close(); return; }
      var q = e.target.closest('[data-quick]');
      if (q && opts.quick) { opts.quick(); return; }
      var b = e.target.closest('[data-l]');
      if (!b) return;
      var id = b.getAttribute('data-id'), l = Number(b.getAttribute('data-l'));
      if (id === '*') opts.all(l); else opts.set(id, l);
    });
    document.addEventListener('keydown', onEsc, true);
  };
  function onEsc(e) { if (e.key === 'Escape' && box) { e.stopPropagation(); L.close(); } }
  L.update = function (list) {
    if (!box) return;
    var b = box.querySelector('#luckBody'), y = b.scrollTop;
    b.innerHTML = body(list); b.scrollTop = y;
  };
  L.isOpen = function () { return !!box; };
  L.close = function () {
    if (box) { box.remove(); box = null; }
    opts = null;
    if (typeof document !== 'undefined') document.removeEventListener('keydown', onEsc, true);
  };

  FB.Luck = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

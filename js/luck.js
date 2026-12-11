/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Случайный выбор для Kahoot и Blooket (FB.Luck): взвешенный выбор рыбы, сундуков и бонусов.
   Множитель удачи у всех игроков ×1 (админ-панели больше нет). */
(function (root) {
  'use strict';
  var FB = root.FB = root.FB || {};
  var L = {};
  L.LEVELS = [0.01, 0.1, 0.5, 1, 2, 10, 100, 1000];
  L.label = function (l) { return '×' + l; };
  function rand() { return (FB.Engine && FB.Engine.random) ? FB.Engine.random() : Math.random(); }
  function norm(l) { l = Number(l); return L.LEVELS.indexOf(l) >= 0 ? l : 1; }

  L.of = function (s, pid) { return s && s.luck && s.luck[pid] != null ? norm(s.luck[pid]) : 1; };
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

  FB.Luck = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

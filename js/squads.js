/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Командный режим для Kahoot и Blooket (FB.Squads).
   Первый игрок создаёт команду с названием, остальные вступают в неё или создают свою.
   Из команды выйти нельзя (распустить команду может только организатор, и только в лобби).
   Blooket: у команды общий счёт (s.squads[id].score) — улов, сундуки, проценты, кражи работают с ним.
   Kahoot: счёт команды — сумма очков её игроков. */
(function (root) {
  'use strict';
  var FB = root.FB = root.FB || {};
  var S = {};
  S.SIZES = [2, 3, 4, 5, 6, 8, 0]; // игроков в команде; 0 — без ограничения
  S.MAX_TEAMS = 40;

  S.cfg = function (c) {
    c = c || {};
    var max = c.max == null ? 4 : c.max | 0;
    return { on: !!c.on, max: S.SIZES.indexOf(max) >= 0 ? max : 4 };
  };
  S.on = function (s) { return !!(s && s.cfg && s.cfg.teams && s.cfg.teams.on); };
  S.of = function (s, p) { return (p && p.tid && s.squads && s.squads[p.tid]) || null; };
  /* Может ли игрок играть: в командном режиме — только когда он в команде */
  S.ready = function (s, p) { return !S.on(s) || !!S.of(s, p); };
  S.list = function (s) { var q = s.squads || {}; return Object.keys(q).map(function (k) { return q[k]; }); };

  function clean(n) { return String(n == null ? '' : n).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20); }
  function norm(n) { return clean(n).toLowerCase().replace(/ё/g, 'е'); }
  S.taken = function (s, name) {
    var k = norm(name);
    return S.list(s).some(function (t) { return norm(t.name) === k; });
  };

  /* Создать команду. Возвращает '' или причину отказа */
  S.make = function (s, p, name, now) {
    if (!S.on(s)) return 'off';
    if (!p) return 'nobody';
    if (S.of(s, p)) return 'has';
    name = clean(name);
    if (name.length < 2) return 'short';
    if (S.taken(s, name)) return 'taken';
    if (S.list(s).length >= S.MAX_TEAMS) return 'many';
    if (!s.squads) s.squads = {};
    s.sqn = (s.sqn || 0) + 1;
    var id = 't' + s.sqn.toString(36);
    s.squads[id] = { id: id, name: name, by: p.id, mem: [p.id], score: 0, made: now || Date.now() };
    p.tid = id;
    return '';
  };
  /* Вступить в команду. Возвращает '' или причину отказа */
  S.join = function (s, p, tid) {
    if (!S.on(s)) return 'off';
    if (!p) return 'nobody';
    if (S.of(s, p)) return 'has';
    var t = s.squads && s.squads[tid];
    if (!t) return 'none';
    var max = s.cfg.teams.max | 0;
    if (max && t.mem.length >= max) return 'full';
    t.mem.push(p.id);
    p.tid = t.id;
    return '';
  };
  /* Игрок удалён из игры: убираем из команды; пустая команда исчезает */
  S.drop = function (s, pid) {
    S.list(s).forEach(function (t) {
      var i = t.mem.indexOf(pid);
      if (i >= 0) t.mem.splice(i, 1);
      if (!t.mem.length) delete s.squads[t.id];
    });
  };
  /* Организатор распускает команду (например, из-за плохого названия): игроки снова выбирают команду */
  S.disband = function (s, tid) {
    var t = s.squads && s.squads[tid];
    if (!t) return false;
    t.mem.forEach(function (id) { if (s.players[id] && s.players[id].tid === tid) s.players[id].tid = null; });
    delete s.squads[tid];
    return true;
  };
  S.reset = function (s) { S.list(s).forEach(function (t) { t.score = 0; }); };

  /* Таблица команд: scoreOf(team) — счёт команды */
  S.ranking = function (s, scoreOf) {
    return S.list(s).map(function (t) { return { t: t, score: scoreOf(t) }; })
      .sort(function (a, b) { return b.score - a.score || a.t.made - b.t.made; })
      .map(function (x, i, arr) {
        x.place = i > 0 && arr[i - 1].score === x.score ? arr[i - 1].place : i + 1;
        return x;
      });
  };
  /* Для экрана: команда выглядит как «игрок» (id, name, av, score, place, on) + состав */
  S.view = function (s, scoreOf) {
    return S.ranking(s, scoreOf).map(function (x) {
      var mem = x.t.mem.map(function (id) { return s.players[id]; }).filter(Boolean);
      return {
        id: x.t.id, name: x.t.name, score: x.score, place: x.place, team: true,
        av: mem[0] ? mem[0].av : null, on: mem.some(function (p) { return p.online; }), n: mem.length,
        mem: mem.map(function (p) { return { id: p.id, name: p.name, av: p.av, on: !!p.online, score: p.score }; })
      };
    });
  };
  S.place = function (s, scoreOf, tid) {
    var r = S.ranking(s, scoreOf), mine = r.filter(function (x) { return x.t.id === tid; })[0];
    return { place: mine ? mine.place : null, of: r.length, score: mine ? mine.score : 0 };
  };

  FB.Squads = S;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);

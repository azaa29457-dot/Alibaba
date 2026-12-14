/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — журнал игр и админ-панель.
   Журнал (FB.Log): каждая игра, созданная на этом компьютере, записывается в браузер (localStorage):
   когда, какой режим и тема, кто зашёл по коду (ник, аватарка, время входа), счёт и победитель.
   Ничего не уходит в интернет; IP-адреса и местоположение не собираются.
   Админ-панель (FB.Admin): открывается только по адресу сайта с #admin и только по паролю. */
(function (root) {
  'use strict';
  var FB = root.FB, UI = FB.UI, esc = UI.esc;

  /* ================= Журнал ================= */
  var L = FB.Log = {};
  var KEY = 'alibaba.log', MAX = 300, pending = null, timer = null;

  L.all = function () { var a = UI.store.get(KEY, []); return Array.isArray(a) ? a : []; };
  function kindOf(s) { return s.kind || (s.mode === 'phones' ? 'phones' : 'screen'); }
  function scoreOf(s, p) { return s.kind === 'traitor' ? (p.coins || 0) : (p.score || 0); }

  /* Кто победил: id игроков (и названия команд в Baamboozle) */
  function winners(s, rec) {
    var k = rec.kind;
    if (k === 'traitor') {
      if (!s.winner) return [];
      return Object.keys(s.players).filter(function (id) {
        var p = s.players[id];
        return p.role && ((s.winner === 'traitors') === (p.role === 'traitor'));
      });
    }
    if (k === 'screen' || k === 'phones') {
      var best = Math.max.apply(null, s.teams.map(function (t) { return t.score; }));
      var teams = [];
      s.teams.forEach(function (t, i) { if (t.score === best) teams.push(i); });
      rec.winTeams = teams.map(function (i) { return s.teams[i].name; });
      return Object.keys(s.players).filter(function (id) { return teams.indexOf(s.players[id].team) >= 0; });
    }
    var ids = Object.keys(s.players);
    if (!ids.length) return [];
    var top = Math.max.apply(null, ids.map(function (id) { return scoreOf(s, s.players[id]); }));
    return ids.filter(function (id) { return scoreOf(s, s.players[id]) === top; });
  }

  L.record = function (s) {
    if (!s || !s.id) return;
    var now = Date.now(), list = L.all();
    var i = -1;
    for (var j = 0; j < list.length; j++) if (list[j].id === s.id) { i = j; break; }
    var r = i >= 0 ? list[i] : { id: s.id, t0: s.created || now, players: {} };
    r.kind = kindOf(s);
    r.game = s.kind === 'blooket' ? s.game : null;
    r.title = s.cfg.title || ''; r.subtitle = s.cfg.subtitle || '';
    r.code = s.code || null;
    r.t1 = now; r.phase = s.phase; r.ended = s.phase === 'end';
    if (r.ended && !r.tEnd) r.tEnd = now;
    if (s.kind === 'traitor') { r.day = s.day; r.winSide = s.winner || null; }
    if (s.kind === 'kahoot') r.q = s.qs ? s.qs.length : 0;
    else if (s.kind === 'blooket' || s.kind === 'traitor') r.q = s.pool ? s.pool.length : 0;
    else if (s.tiles) r.q = s.tiles.filter(function (t) { return t.kind === 'q'; }).length;
    if (s.teams && !s.kind) r.teams = s.teams.map(function (t) { return { name: t.name, score: t.score, color: t.color }; });
    var seen = {};
    Object.keys(s.players || {}).forEach(function (id) {
      var p = s.players[id], o = r.players[id] || {};
      seen[id] = 1;
      o.name = p.name; o.av = p.av; o.joined = p.joined || o.joined || now;
      o.score = scoreOf(s, p);
      if (p.right != null) { o.right = p.right; o.wrong = p.wrong || 0; }
      if (p.team != null && s.teams) o.team = s.teams[p.team] ? s.teams[p.team].name : null;
      // роль в «Предателе» записывается только после конца игры — чтобы админка не помогала жульничать
      if (s.kind === 'traitor') { o.role = r.ended ? p.role : null; o.alive = r.ended ? !!p.alive : null; }
      o.cheat = p.cheat || 0;
      o.left = false;
      r.players[id] = o;
    });
    Object.keys(r.players).forEach(function (id) { if (!seen[id]) r.players[id].left = true; });
    r.win = r.ended ? winners(s, r) : [];
    if (i >= 0) list.splice(i, 1);
    list.unshift(r);
    if (list.length > MAX) list.length = MAX;
    UI.store.set(KEY, list);
  };
  /* Записывать не чаще раза в 3 секунды; конец игры — сразу */
  L.touch = function (s) {
    pending = s;
    if (s && s.phase === 'end') { L.flush(); return; }
    if (!timer) timer = setTimeout(L.flush, 3000);
  };
  L.flush = function () {
    clearTimeout(timer); timer = null;
    if (pending) { var s = pending; pending = null; try { L.record(s); } catch (e) { } }
  };
  L.clear = function () { UI.store.del(KEY); };
  root.addEventListener('pagehide', L.flush);

  /* ================= Админ-панель ================= */
  var A = FB.Admin = {};
  var MODES = { screen: 'Baamboozle', phones: 'Baamboozle', kahoot: 'Kahoot', blooket: 'Blooket', traitor: _t("Предатель") };
  var BGAMES = { gold: _t("Золотая лихорадка"), hack: _t("Кибер-хак"), fish: _t("Рыбалка") };
  var ROLES = { traitor: _t("Предатель"), medic: _t("Медик"), sheriff: _t("Шериф"), civ: _t("Мирный житель") };
  var st = { tab: 'games', q: '', mode: '', open: null };

  A.open = function (tab) {
    if (tab) st.tab = tab;
    if (FB.Host && FB.Host.active && FB.Host.active()) return;
    if (FB.FX && FB.FX.clearConfetti) FB.FX.clearConfetti();
    UI.applyTheme('space');
    if (!FB.Adm || !FB.Adm.isAdmin()) { needAdmin(); return; }
    render();
    FB.Adm.check().then(function (r) { if (r === 'lost') needAdmin(); else if (UI.$('.adm') && st.tab === 'admins') render(); });
  };
  function needAdmin() {
    UI.screen('admin', '<div class="adm adm-lock"><div class="adm-lockcard">' + UI.wordmark('wordmark-sm') + '<h1>' + _t("Админ-панель") + '</h1><p>' +
      _t("Админ-панель открывается только админам. Введите промокод админа в «Настройках» — устройство запомнится.") +
      '</p><button class="btn btn-yellow btn-lg" type="button" id="admSet">' + _t("Ввести промокод") + '</button><button class="btn btn-ghost btn-small" type="button" id="admBack">' + _t("На сайт") + '</button></div></div>');
    UI.$('#admBack').addEventListener('click', leave);
    UI.$('#admSet').addEventListener('click', function () {
      FB.Adm.settings();
      var t = setInterval(function () { if (!document.getElementById('setModal')) { clearInterval(t); if (FB.Adm.isAdmin()) render(); } }, 300);
    });
  }
  /* Вкладка «Админы» — только для главного админа */
  function adminsHtml() {
    var reg = FB.Adm.reg() || { admins: [], banned: [] }, dev = FB.Adm.dev(), promo = FB.Adm.promo();
    var list = (reg.admins || []).map(function (a) {
      return '<li><b>' + esc(a.name) + '</b>' + (a.id === dev ? ' <small>' + _t("(это устройство)") + '</small>' : '') + '<span class="muted">' + _t("с {0}", [fmtDate(a.at)]) + '</span>' +
        '<button type="button" class="btn btn-danger btn-small" data-rm="' + esc(a.id) + '" data-nm="' + esc(a.name) + '">' + _t("Удалить") + '</button></li>';
    }).join('');
    var ban = (reg.banned || []).map(function (a) {
      return '<li><b>' + esc(a.name) + '</b><span class="muted">' + _t("удалён {0}", [fmtDate(a.at)]) + '</span><button type="button" class="btn btn-ghost btn-small" data-unban="' + esc(a.id) + '">' + _t("Вернуть") + '</button></li>';
    }).join('');
    var isMain = FB.Adm.isMain(), sups = FB.Adm.supers ? FB.Adm.supers() : [];
    var pl = FB.Adm.pending ? FB.Adm.pending() : [], pendN = pl.length;
    var pend = pl.map(function (q) {
      return '<li><b>' + esc(q.name) + '</b><span class="muted">' + _t("заявка {0}", [fmtDate(q.t)]) + '</span>' +
        '<button type="button" class="btn btn-yellow btn-small" data-ok="' + esc(q.id) + '">' + _t("Принять") + '</button>' +
        '<button type="button" class="btn btn-danger btn-small" data-no="' + esc(q.id) + '" data-nm="' + esc(q.name) + '">' + _t("Отклонить") + '</button></li>';
    }).join('');
    var sl = sups.map(function (a) {
      var code = isMain ? FB.Adm.superCode(a.id) : '';
      return '<li><b>👑 ' + esc(a.name) + '</b>' + (FB.Adm.role() === 'super' && UI.store.get('alibaba.adm', {}).sid === a.id ? ' <small>' + _t("(это вы)") + '</small>' : '') + '<span class="muted">' + _t("с {0}", [fmtDate(a.at)]) + '</span>' +
        (code ? '<span class="adm-code">' + esc(code) + '</span>' : '') +
        (isMain ? '<button type="button" class="btn btn-danger btn-small" data-srm="' + esc(a.id) + '" data-nm="' + esc(a.name) + '">' + _t("Убрать") + '</button>' : '') + '</li>';
    }).join('');
    var supSec = '<section class="adm-card"><h3>' + _t("Главные админы") + ' <small>' + sups.length + '</small></h3><p class="muted">' +
      _t("Могут удалять и возвращать админов и включать 🍀 «Удачу». Назначать и убирать главных админов может только владелец сайта.") + '</p>' +
      (sl ? '<ul class="adm-list">' + sl + '</ul>' : '') +
      (isMain ? '<form id="superForm" class="adm-row" autocomplete="off"><input id="superName" class="adm-input" maxlength="24" placeholder="' + _t("Имя нового главного админа") + '" aria-label="' + _t("Имя нового главного админа") + '">' +
        '<button class="btn btn-yellow btn-small" type="submit">' + _t("Назначить") + '</button></form><p class="muted small">' + _t("Он получит свой код — его вводят в «Настройках». Ваш главный код он не узнает.") + '</p>' : '') + '</section>';
    var mainCard = '';
    if (FB.Adm.canManage()) {
      var mn = FB.Adm.mainName(), xc = FB.Adm.transferCode(), xp = FB.Adm.transferPending();
      mainCard = '<section class="adm-card"><h3>' + _t("Главный админ") + '</h3><p class="adm-mainrow">👑 <b>' + esc(mn) + '</b></p>' +
        (isMain ? '<form id="mnameForm" class="adm-row" autocomplete="off"><input id="mnameIn" class="adm-input" maxlength="24" value="' + esc(mn) + '" aria-label="' + _t("Ник главного админа") + '">' +
          '<button class="btn btn-yellow btn-small" type="submit">' + _t("Сменить ник") + '</button></form>' +
          '<h4 class="adm-sub">' + _t("Передать должность") + '</h4><p class="muted">' + _t("Новый главный админ получит код и введёт его в «Настройках». С этого момента главным станет он, а вы — обычным админом. Пока код не введён, главным остаётесь вы.") + '</p>' +
          (xp ? '<p class="muted">' + (xc ? _t("Код передачи: {0}", ['<b class="adm-code">' + esc(xc) + '</b>']) : _t("Передача ждёт ввода кода.")) + '</p><button type="button" class="btn btn-danger btn-small" data-a="xcancel">' + _t("Отменить передачу") + '</button>'
            : '<button type="button" class="btn btn-ghost btn-small" data-a="xstart">' + _t("Передать должность") + '</button>') : '') + '</section>';
    }
    return '<div class="adm-admins">' + mainCard + supSec +
      '<section class="adm-card"><h3>' + _t("Промокод для админов") + '</h3><p class="muted">' +
      (promo ? _t("Промокод: {0}", ['<b class="adm-code">' + esc(promo) + '</b>']) : _t("Промокод знает владелец сайта.")) +
      '</p><p class="muted small">' + _t("Промокод один и не меняется. Удалённые админы не смогут войти с ним снова.") + '</p></section>' +
      (pend ? '<section class="adm-card adm-pend"><h3>' + _t("Заявки") + ' <small>' + pendN + '</small></h3><p class="muted">' + _t("Эти устройства ввели промокод. Админом станет только тот, кого вы примете.") + '</p><ul class="adm-list">' + pend + '</ul></section>' : '') +
      '<section class="adm-card"><h3>' + _t("Админы") + ' <small>' + (reg.admins || []).length + '</small></h3>' + (list ? '<ul class="adm-list">' + list + '</ul>' : '<p class="muted">' + _t("Пока никого. Кто введёт промокод, сначала появится в «Заявках».") + '</p>') +
      '<div class="adm-row"><button type="button" class="btn btn-ghost btn-small" data-a="sync">' + _t("Обновить список") + '</button>' +
      '<button type="button" class="btn btn-danger btn-small" data-a="rmall">' + _t("Удалить всех админов") + '</button></div></section>' +
      (ban ? '<section class="adm-card"><h3>' + _t("Удалённые устройства") + '</h3><ul class="adm-list">' + ban + '</ul></section>' : '') +
      '</div>';
  }
  function leave() {
    try { history.replaceState(null, '', location.pathname); } catch (e) { }
    UI.home();
  }



  /* ---------- данные ---------- */
  function fmtDate(t) {
    if (!t) return '—';
    var d = new Date(t);
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ', ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  function fmtTime(t) { return t ? new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '—'; }
  function fmtDur(ms) {
    var m = Math.max(0, Math.round(ms / 60000));
    return m < 60 ? _t("{0} мин", [m]) : _t("{0} ч {1} мин", [Math.floor(m / 60), (m % 60)]);
  }
  function modeName(r) { return MODES[r.kind] + (r.game && BGAMES[r.game] ? ': ' + BGAMES[r.game] : ''); }
  function players(r) {
    return Object.keys(r.players || {}).map(function (id) { var p = r.players[id]; p.id = id; return p; })
      .sort(function (a, b) { return b.score - a.score || (a.joined || 0) - (b.joined || 0); });
  }
  function status(r) {
    if (r.ended) return ['done', _t("Закончена")];
    if (Date.now() - (r.t1 || 0) < 15 * 60000) return ['live', _t("Идёт")];
    return ['stop', _t("Не доиграна")];
  }
  function winText(r) {
    if (!r.ended) return '—';
    if (r.kind === 'traitor') return r.winSide === 'town' ? _t("Мирные жители") : (r.winSide === 'traitors' ? _t("Предатели") : '—');
    if (r.winTeams && r.winTeams.length) return r.winTeams.join(', ');
    var ps = players(r).filter(function (p) { return (r.win || []).indexOf(p.id) >= 0; });
    return ps.length ? ps.map(function (p) { return p.name; }).join(', ') : '—';
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').trim(); }
  function filtered(list) {
    var q = norm(st.q);
    return list.filter(function (r) {
      if (st.mode && r.kind !== st.mode && !(st.mode === 'screen' && r.kind === 'phones')) return false;
      if (!q) return true;
      if (norm(r.title + ' ' + r.subtitle + ' ' + modeName(r)).indexOf(q) >= 0) return true;
      return players(r).some(function (p) { return norm(p.name).indexOf(q) >= 0; });
    });
  }
  function byPlayer(list) {
    var m = {};
    list.forEach(function (r) {
      players(r).forEach(function (p) {
        var k = norm(p.name);
        if (!k) return;
        var x = m[k] || (m[k] = { name: p.name, av: p.av, games: 0, wins: 0, right: 0, wrong: 0, last: 0, modes: {} });
        x.games++;
        if ((r.win || []).indexOf(p.id) >= 0) x.wins++;
        if (p.right != null) { x.right += p.right; x.wrong += p.wrong || 0; }
        if ((p.joined || 0) > x.last) { x.last = p.joined; x.av = p.av; x.name = p.name; }
        x.modes[MODES[r.kind]] = 1;
      });
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.games - a.games || b.last - a.last; });
  }

  /* ---------- отрисовка ---------- */
  function render() {
    L.flush();
    var list = L.all(), pl = byPlayer(list);
    var week = Date.now() - 7 * 86400000;
    var lastWeek = list.filter(function (r) { return r.t0 >= week; }).length;
    var cnt = {};
    list.forEach(function (r) { var k = MODES[r.kind]; cnt[k] = (cnt[k] || 0) + 1; });
    var fav = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0] || '—';
    var joins = list.reduce(function (a, r) { return a + Object.keys(r.players || {}).length; }, 0);
    UI.screen('admin',
      "<div class=\"adm\"><header class=\"adm-top\">" + UI.wordmark('wordmark-sm') + "<h1>" + (st.tab === 'admins' && FB.Adm.canManage() ? _t("👑 Панель главного админа") : _t("Админ-панель")) + "</h1>" + _t("<span class=\"adm-tools\"><button class=\"btn btn-ghost btn-small\" type=\"button\" data-a=\"csv\"{0}>Скачать таблицу", [(list.length ? '' : ' disabled')]) + "</button><button class=\"btn btn-yellow btn-small\" type=\"button\" data-a=\"home\">" + _t("На сайт") + _t("</button></span></header><section class=\"adm-stats\" aria-label=\"Итого\">") + stat(list.length, UI.plural(list.length, 'игра', 'игры', 'игр'), _t("всего")) + stat(lastWeek, UI.plural(lastWeek, 'игра', 'игры', 'игр'), _t("за 7 дней")) + stat(pl.length, UI.plural(pl.length, 'игрок', 'игрока', 'игроков'), _t("разных ников")) + stat(joins, UI.plural(joins, 'вход', 'входа', 'входов'), _t("по коду")) + "<div class=\"adm-stat\">" + _t("<b class=\"sm\">{0}</b><span>любимый режим</span>", [esc(fav)]) + "</div></section><nav class=\"adm-tabs\" role=\"tablist\">" + (FB.Adm.canManage() ? '<button type="button" role="tab" aria-selected="' + (st.tab === 'admins') + '" data-tab="admins">' + _t("👑 Главный админ") + '</button>' : '') + _t("<button type=\"button\" role=\"tab\" aria-selected=\"{0}\" data-tab=\"games\">Игры", [(st.tab === 'games')]) + "</button>" + _t("<button type=\"button\" role=\"tab\" aria-selected=\"{0}\" data-tab=\"players\">Игроки", [(st.tab === 'players')]) + "</button>" + "</nav>" + (st.tab === 'admins' && FB.Adm.canManage() ? '' : "<div class=\"adm-filter\">" + _t("<input type=\"search\" id=\"admQ\" placeholder=\"{0}\" value=\"{1}\" aria-label=\"Поиск\">{2}", [(st.tab === 'games' ? _t("Поиск по нику или теме") : _t("Поиск по нику")), esc(st.q), (st.tab === 'games' ? _t("<select id=\"admMode\" aria-label=\"Режим\"><option value=\"\">") + _t("Все режимы") + "</option>" + ['screen', 'kahoot', 'blooket', 'traitor'].map(function (k) { return '<option value="' + k + '"' + (st.mode === k ? ' selected' : '') + '>' + MODES[k] + '</option>'; }).join('') + "</select>" : '')]) + "</div>") + "<main class=\"adm-body\" id=\"admBody\">" + (st.tab === 'admins' && FB.Adm.canManage() ? adminsHtml() : st.tab === 'games' ? gamesHtml(list) : playersHtml(pl)) + "</main><footer class=\"adm-foot\"><p>" + _t("Здесь видны игры, созданные на этом компьютере. Записываются ники, время входа и счёт — без IP-адресов и местоположения. Данные хранятся только в этом браузере.") + "</p><span>" + _t("<button class=\"adm-link danger\" type=\"button\" data-a=\"clear\"{0}>Очистить историю", [(list.length ? '' : ' disabled')]) + "</button></span></footer></div>");
    UI.$('.adm-top').insertAdjacentHTML('afterbegin','<button class="tc-admin" data-tur="profile">Ник и аватар</button>');
    bind();
  }
  function stat(n, unit, sub) { return '<div class="adm-stat"><b>' + n + '</b><span>' + unit + ' ' + sub + '</span></div>'; }

  function gamesHtml(list) {
    var rows = filtered(list);
    if (!list.length) return _t("<p class=\"adm-empty\">Пока ни одной игры. Создайте игру на этом компьютере — она появится здесь.</p>");
    if (!rows.length) return _t("<p class=\"adm-empty\">Ничего не нашлось.</p>");
    return '<ol class="adm-games">' + rows.map(function (r) {
      var ps = players(r), stt = status(r), open = st.open === r.id;
      var dur = (r.tEnd || r.t1 || r.t0) - r.t0;
      return '<li class="adm-game' + (open ? ' open' : '') + '">' +
        '<button type="button" class="adm-row" data-open="' + esc(r.id) + '" aria-expanded="' + open + '">' +
          '<span class="adm-when">' + fmtDate(r.t0) + '</span>' +
          '<span class="adm-mode m-' + r.kind + '">' + esc(modeName(r)) + '</span>' +
          '<span class="adm-title"><b>' + esc(r.title) + '</b><small>' + esc(r.subtitle) + '</small></span>' +
          '<span class="adm-n">' + ps.length + ' ' + UI.plural(ps.length, 'игрок', 'игрока', 'игроков') + '</span>' +
          '<span class="adm-win">' + esc(winText(r)) + '</span>' +
          '<span class="adm-st s-' + stt[0] + '">' + stt[1] + '</span>' +
        '</button>' +
        (open ? detailHtml(r, ps, dur) : '') +
      '</li>';
    }).join('') + '</ol>';
  }
  function detailHtml(r, ps, dur) {
    var tr = r.kind === 'traitor', hasTeam = ps.some(function (p) { return p.team; }), hasRight = ps.some(function (p) { return p.right != null; });
    var meta = [
      _t("Начало: {0}", [fmtDate(r.t0)]),
      _t("Длилась: {0}", [fmtDur(dur)]),
      r.code ? _t("Код: {0} {1}", [String(r.code).slice(0, 3), String(r.code).slice(3)]) : '',
      r.q ? _t("Вопросов: {0}", [r.q]) : '',
      tr && r.day ? _t("Дней: {0}", [r.day]) : ''
    ].filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('');
    var teams = r.teams && r.teams.length ? '<p class="adm-teams">' + r.teams.slice().sort(function (a, b) { return b.score - a.score; }).map(function (t) {
      return '<span style="--tc:' + esc(t.color) + '"><i></i>' + esc(t.name) + ' <b>' + t.score + '</b></span>';
    }).join('') + '</p>' : '';
    var table = ps.length ? "<table class=\"adm-table\"><thead><tr><th>#</th><th>" + _t("Ник") + "</th><th>" + _t("Зашёл") + "</th>" + (hasTeam ? _t("<th>Команда</th>") : '') + (tr ? _t("<th>Роль</th>") : '') + (hasRight ? _t("<th>Верно</th>") : '') + "<th>" + (tr ? _t("Монеты") : _t("Счёт")) + "</th></tr></thead><tbody>" + ps.map(function (p, i) {
        var won = (r.win || []).indexOf(p.id) >= 0;
        return '<tr class="' + (won ? 'won' : '') + (p.left ? ' left' : '') + '"><td>' + (i + 1) + '</td>' +
          '<td class="adm-nick">' + UI.avImg(p.av) + '<span>' + esc(p.name) + (p.cheat ? ' <small class="cheat" title="' + _t("Нарушения античита") + '">⚠ ' + p.cheat + '</small>' : '') + (p.left ? _t(" <small>вышел или удалён</small>") : '') + (won ? _t(" <small class=\"w\">победа</small>") : '') + '</span></td>' +
          '<td>' + fmtTime(p.joined) + '</td>' + (hasTeam ? '<td>' + esc(p.team || '—') + '</td>' : '') +
          (tr ? '<td>' + (p.role ? esc(ROLES[p.role] || p.role) + (p.alive === false ? _t(" <small>выбыл</small>") : '') : _t("<small>после конца игры</small>")) + '</td>' : '') +
          (hasRight ? '<td>' + (p.right != null ? _t("{0} из {1}", [p.right, (p.right + (p.wrong || 0))]) : '—') + '</td>' : '') +
          '<td><b>' + p.score + '</b></td></tr>';
      }).join('') + "</tbody></table>" : '<p class="adm-empty sm">' + (r.kind === 'screen' ? _t("Игра на одном экране — без телефонов.") : _t("Никто не зашёл.")) + '</p>';
    return "<div class=\"adm-detail\"><p class=\"adm-meta\">" + meta + "</p>" + _t("{0}{1}<button class=\"adm-link danger\" type=\"button\" data-del=\"{2}\">Удалить эту игру из истории", [teams, table, esc(r.id)]) + "</button></div>";
  }
  function playersHtml(pl) {
    var q = norm(st.q);
    var rows = pl.filter(function (x) { return !q || norm(x.name).indexOf(q) >= 0; });
    if (!pl.length) return _t("<p class=\"adm-empty\">Пока никто не заходил по коду.</p>");
    if (!rows.length) return _t("<p class=\"adm-empty\">Ничего не нашлось.</p>");
    return "<table class=\"adm-table wide\"><thead><tr><th>" + _t("Ник") + "</th><th>" + _t("Игр") + "</th><th>" + _t("Побед") + "</th><th>" + _t("Верных ответов") + "</th><th>" + _t("Режимы") + "</th><th>" + _t("Последний раз") + "</th></tr></thead><tbody>" + rows.map(function (x) {
        var tot = x.right + x.wrong;
        return '<tr><td class="adm-nick">' + UI.avImg(x.av) + '<span>' + esc(x.name) + '</span></td><td><b>' + x.games + '</b></td><td>' + x.wins + '</td>' +
          '<td>' + (tot ? _t("{0} из {1} ({2}%)", [x.right, tot, Math.round(x.right / tot * 100)]) : '—') + '</td>' +
          '<td>' + esc(Object.keys(x.modes).join(', ')) + '</td><td>' + fmtDate(x.last) + '</td></tr>';
      }).join('') + "</tbody></table>";
  }

  function bind() {
    var el = UI.$('.adm');
    el.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-tab]'))) { st.tab = t.getAttribute('data-tab'); st.q = ''; render(); return; }
      if ((t = e.target.closest('[data-open]'))) { var id = t.getAttribute('data-open'); st.open = st.open === id ? null : id; rerender(); return; }
      if ((t = e.target.closest('[data-del]'))) {
        var did = t.getAttribute('data-del');
        UI.confirm(_t("Удалить эту игру из истории?"), _t("Удалить")).then(function (ok) {
          if (!ok) return;
          UI.store.set(KEY, L.all().filter(function (r) { return r.id !== did; }));
          render();
        });
        return;
      }
      if ((t = e.target.closest('[data-rm]'))) {
        var rid = t.getAttribute('data-rm'), rnm = t.getAttribute('data-nm');
        UI.confirm(_t("Удалить админа «{0}»? Его устройство больше не сможет войти по промокоду.", [rnm]), _t("Удалить")).then(function (ok) {
          if (ok) { UI.toast(_t("Удаляю…")); FB.Adm.remove(rid).then(function () { UI.toast(_t("Админ удалён")); render(); }, function () { UI.toast(_t("Нет связи — не удалось удалить, нажмите ещё раз")); render(); }); }
        });
        return;
      }
      if ((t = e.target.closest('[data-ok]'))) {
        t.disabled = true;
        FB.Adm.approve(t.getAttribute('data-ok')).then(function () { UI.toast(_t("Заявка принята")); render(); }, function () { UI.toast(_t("Нет связи — попробуйте ещё раз")); render(); });
        return;
      }
      if ((t = e.target.closest('[data-no]'))) {
        var nid = t.getAttribute('data-no'), nnm = t.getAttribute('data-nm');
        UI.confirm(_t("Отклонить заявку «{0}»? Это устройство больше не сможет стать админом.", [nnm]), _t("Отклонить")).then(function (ok) {
          if (ok) FB.Adm.reject(nid).then(function () { UI.toast(_t("Заявка отклонена")); render(); }, function () { UI.toast(_t("Нет связи — попробуйте ещё раз")); });
        });
        return;
      }
      if ((t = e.target.closest('[data-srm]'))) {
        var sid = t.getAttribute('data-srm'), snm = t.getAttribute('data-nm');
        UI.confirm(_t("Убрать главного админа «{0}»? Его код перестанет работать.", [snm]), _t("Убрать")).then(function (ok) {
          if (ok) FB.Adm.removeSuper(sid).then(function () { UI.toast(_t("Главный админ убран")); render(); }, function () { UI.toast(_t("Нет связи — попробуйте ещё раз")); });
        });
        return;
      }
      if ((t = e.target.closest('[data-unban]'))) { FB.Adm.unban(t.getAttribute('data-unban')).then(function () { render(); }); return; }
      if (!(t = e.target.closest('[data-a]'))) return;
      switch (t.getAttribute('data-a')) {
        case 'home': leave(); break;
        case 'csv': csv(); break;
        case 'xstart':
          UI.confirm(_t("Передать должность главного админа? Вы получите код для нового главного админа. Пока он не введёт код, главным остаётесь вы."), _t("Передать")).then(function (ok) {
            if (!ok) return;
            t.disabled = true;
            FB.Adm.transferStart().then(function (code) {
              render();
              UI.confirm(_t("Код передачи: {0}. Отдайте его только новому главному админу — он вводит его в «Настройках». Код всегда виден в этой вкладке, пока передача не завершена.", [code]), _t("Понятно"));
            }, function () { t.disabled = false; UI.toast(_t("Нет связи — попробуйте ещё раз")); });
          });
          break;
        case 'xcancel':
          UI.confirm(_t("Отменить передачу? Код перестанет работать."), _t("Отменить")).then(function (ok) {
            if (ok) FB.Adm.transferCancel().then(function () { UI.toast(_t("Передача отменена")); render(); }, function () { UI.toast(_t("Нет связи — попробуйте ещё раз")); });
          });
          break;
        case 'sync': t.disabled = true; FB.Adm.sync().then(function () { render(); }, function () { render(); }); break;
        case 'rmall':
          UI.confirm(FB.Adm.isMain() ? _t("Удалить всех админов и всех главных админов? Их устройства потеряют права, а удалённые не смогут войти по промокоду снова.") : _t("Удалить всех админов? Их устройства потеряют права, а удалённые не смогут войти по промокоду снова."), _t("Удалить всех")).then(function (ok) {
            if (ok) FB.Adm.removeAll().then(function () { UI.toast(_t("Все админы удалены")); render(); }, function () { UI.toast(_t("Нет связи — попробуйте ещё раз")); });
          });
          break;
        case 'clear':
          UI.confirm(_t("Удалить всю историю игр? Это нельзя отменить."), _t("Удалить")).then(function (ok) { if (ok) { L.clear(); render(); } });
          break;
      }
    });
    var nf = UI.$('#mnameForm');
    if (nf) nf.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = UI.$('#mnameIn').value.trim();
      if (!v) { UI.$('#mnameIn').focus(); return; }
      nf.querySelector('button').disabled = true;
      FB.Adm.setMainName(v).then(function () { UI.toast(_t("Ник изменён")); render(); }, function () { nf.querySelector('button').disabled = false; UI.toast(_t("Нет связи — попробуйте ещё раз")); });
    });
    var sf = UI.$('#superForm');
    if (sf) sf.addEventListener('submit', function (e) {
      e.preventDefault();
      var nm = UI.$('#superName').value.trim();
      if (!nm) { UI.$('#superName').focus(); return; }
      sf.querySelector('button').disabled = true;
      FB.Adm.addSuper(nm).then(function (code) {
        render();
        UI.confirm(_t("Код главного админа «{0}»: {1}. Передайте его только этому человеку — он вводит код в «Настройках». Код всегда виден здесь, в списке.", [nm, code]), _t("Понятно"));
      }, function () { sf.querySelector('button').disabled = false; UI.toast(_t("Нет связи — попробуйте ещё раз")); });
    });
    var q = UI.$('#admQ');
    if (q) q.addEventListener('input', function () { st.q = q.value; rerender(); });
    var md = UI.$('#admMode');
    if (md) md.addEventListener('change', function () { st.mode = md.value; rerender(); });
  }
  function rerender() {
    var list = L.all();
    if (st.tab === 'admins') return;
    UI.$('#admBody').innerHTML = st.tab === 'games' ? gamesHtml(list) : playersHtml(byPlayer(list));
  }

  /* Таблица для Excel: одна строка — один игрок в одной игре */
  function csv() {
    var rows = [[_t("Дата"), _t("Режим"), _t("Тема"), _t("Предмет"), _t("Ник"), _t("Зашёл"), _t("Команда"), _t("Роль"), _t("Верно"), _t("Неверно"), _t("Счёт"), _t("Победа")]];
    L.all().forEach(function (r) {
      var ps = players(r);
      if (!ps.length) rows.push([fmtDate(r.t0), modeName(r), r.title, r.subtitle, '', '', '', '', '', '', '', '']);
      ps.forEach(function (p) {
        rows.push([fmtDate(r.t0), modeName(r), r.title, r.subtitle, p.name, fmtTime(p.joined), p.team || '', p.role ? ROLES[p.role] || p.role : '',
          p.right != null ? p.right : '', p.right != null ? p.wrong || 0 : '', p.score, (r.win || []).indexOf(p.id) >= 0 ? _t("да") : '']);
      });
    });
    var text = '﻿' + rows.map(function (row) {
      return row.map(function (c) { c = String(c == null ? '' : c); return /[";\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(';');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = 'alibaba-igry-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
})(window);

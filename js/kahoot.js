/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — режим «Телефоны: каждый за себя» (как в Kahoot).
   Все игроки отвечают одновременно на своих телефонах, очки зависят от скорости:
   очки = округление( (1 − (время ответа / таймер) / 2) × 1000 ), ответ быстрее 0,5 с — сразу 1000. */
(function (root) {
  'use strict';
  var FB = root.FB || (root.FB = {});
  var E = FB.Engine;
  var SQ = FB.Squads || (typeof require === 'function' ? require('./squads.js') : null);
  var LK = FB.Luck || (typeof require === 'function' ? require('./luck.js') : null);
  var K = {};
  K.MAX = 1000;
  K.GET_READY = 3000; // «Приготовьтесь» перед каждым вопросом, мс
  K.AUTO_NEXT = 3000; // через сколько мс результаты и таблица лидеров листаются сами
  /* Бонусы как в Baamboozle: после результатов вопроса одному из ответивших верно может выпасть бонус.
     Очки в 10 раз крупнее, чем в Baamboozle (50–250 вместо 5–25), и в минус не уходят. */
  K.BONUS_P = { low: 0.25, mid: 0.4, high: 0.6 };
  K.SCALE = 10;
  K.BONUS_MS = 6000;  // сколько показывается бонус
  K.PICK_MS = 10000;  // сколько ждём, пока игрок выберет соперника на телефоне

  K.points = function (ms, timerSec) {
    if (ms < 500) return K.MAX;
    var T = timerSec * 1000;
    var f = 1 - (Math.min(ms, T) / T) / 2;
    return Math.round(f * K.MAX);
  };

  K.create = function (cfg, now) {
    now = now || Date.now();
    var qs = E.pickQuestions(cfg.topicKeys || [], Math.max(1, cfg.count | 0 || 20)).map(function (x) {
      var order = E.shuffle([0, 1, 2, 3]);
      return { text: x.text, d: x.d, topic: x.topic, opts: order.map(function (o) { return x.opts[o]; }), correct: order.indexOf(0) };
    });
    var timer = cfg.timer | 0;
    if (timer < 5) timer = 20;
    return {
      kind: 'kahoot', mode: 'kahoot', id: Math.random().toString(36).slice(2, 10), v: 1, created: now,
      code: cfg.code || null,
      cfg: {
        topicKeys: (cfg.topicKeys || []).slice(), count: qs.length, timer: timer,
        title: cfg.title || _t("Викторина"), subtitle: cfg.subtitle || '', theme: cfg.theme || 'violet', winVideo: cfg.winVideo || '',
        bonus: bonusCfg(cfg.powerups), teams: SQ.cfg(cfg.squads)
      },
      qs: qs, qi: -1, phase: 'lobby', players: {}, cur: null, until: null, bonus: null, squads: {}, sqn: 0
    };
  };
  function bonusCfg(p) {
    var ids = ((p && p.ids) || []).filter(function (id) { return E.POWER[id]; });
    return { on: !!(p && p.on && ids.length), freq: (p && K.BONUS_P[p.freq]) ? p.freq : 'mid', ids: ids };
  }

  function list(s) { return Object.keys(s.players).map(function (k) { return s.players[k]; }); }
  K.ranking = function (s) {
    return list(s).sort(function (a, b) { return b.score - a.score || (a.joined || 0) - (b.joined || 0); })
      .map(function (p, i, arr) {
        var place = i + 1;
        if (i > 0 && arr[i - 1].score === p.score) place = arr[i - 1]._place;
        p._place = place;
        return p;
      });
  };
  function online(s) { return list(s).filter(function (p) { return p.online; }); }

  function openQuestion(s, now, ev) {
    s.phase = 'q';
    s.cur.start = now;
    s.cur.deadline = now + s.cfg.timer * 1000;
    ev.push({ type: 'kq' });
  }
  function close(s, now, ev) {
    var q = s.qs[s.qi], c = s.cur;
    var before = {};
    K.ranking(s).forEach(function (p) { before[p.id] = p._place; });
    list(s).forEach(function (p) {
      var a = c.ans[p.id];
      var ok = !!a && a.o === q.correct;
      var pts = ok ? K.points(a.t, s.cfg.timer) : 0;
      p.streak = ok ? (p.streak || 0) + 1 : 0;
      p.score += pts;
      p.lastRes = { qi: s.qi, opt: a ? a.o : null, ok: ok, pts: pts, t: a ? a.t : null };
    });
    K.ranking(s).forEach(function (p) { p.lastRes.prev = before[p.id] || null; p.lastRes.place = p._place; });
    s.phase = 'res';
    s.cur.deadline = null;
    s.until = now + K.AUTO_NEXT;
    ev.push({ type: 'kres' });
  }

  K.act = function (s, a, now) {
    now = now || Date.now();
    var ev = [];
    var ok = (function () {
      switch (a.type) {
        case 'join': {
          var avatar = E.joinAvatar(s, a); if (!avatar) return false;
          var name = E.cleanName(a.name, 20);
          if (!a.pid || !name) return false;
          var p = s.players[a.pid], isNew = !p;
          if (!p) p = s.players[a.pid] = { id: a.pid, joined: now, score: 0, streak: 0, lastRes: null };
          p.name = isNew ? name : p.name;
          p.av = avatar;
          p.team = 0; p.online = true; p.last = now;
          if (isNew) ev.push({ type: 'join', name: name });
          return true;
        }
        case 'kick':
          if (!s.players[a.pid]) return false;
          LK.forget(s,a.pid); delete s.players[a.pid];
          SQ.drop(s, a.pid);
          if (s.cur && s.cur.ans) delete s.cur.ans[a.pid];
          if (s.phase === 'bonus' && s.bonus && !s.bonus.eff && (s.bonus.pid === a.pid || list(s).length < 2)) afterBonus(s, now, ev);
          maybeClose(s, now, ev);
          return true;
        case 'online': {
          var po = s.players[a.pid];
          if (!po) return false;
          po.last = now;
          if (po.online === !!a.on) return false;
          po.online = !!a.on;
          return true;
        }
        case 'start':
          if (s.phase !== 'lobby') return false;
          return nextQuestion(s, now, ev);
        case 'tick':
          if (s.phase === 'get' && now >= s.until) { openQuestion(s, now, ev); return true; }
          if (s.phase === 'q' && now >= s.cur.deadline) { close(s, now, ev); return true; }
          if ((s.phase === 'res' || s.phase === 'board') && s.until && now >= s.until) return goNext(s, now, ev);
          if (s.phase === 'bonus' && s.bonus) {
            if (s.bonus.pickUntil && now >= s.bonus.pickUntil) { autoTarget(s, now, ev); return true; }
            if (s.until && now >= s.until) { afterBonus(s, now, ev); return true; }
          }
          return false;
        case 'bpick': {
          var b = s.bonus;
          if (s.phase !== 'bonus' || !b || !b.pickUntil || a.pid !== b.pid) return false;
          var tg = s.players[a.target];
          if (!tg || tg.id === b.pid || foes(s, s.players[b.pid]).indexOf(tg) < 0) return false;
          applyBonus(s, tg.id, now, ev);
          return true;
        }
        case 'tmake':
        case 'tjoin': {
          var tp = s.players[a.pid];
          if (!tp) return false;
          var why = a.type === 'tmake' ? SQ.make(s, tp, a.name, now) : SQ.join(s, tp, a.tid);
          if (why) { a.why = why; return false; }
          ev.push({ type: 'tjoin' });
          return true;
        }
        case 'tdel':
          return s.phase === 'lobby' && SQ.disband(s, a.tid);
        case 'answer': {
          if (s.phase !== 'q') return false;
          var pl = s.players[a.pid];
          if (pl && !SQ.ready(s, pl)) return false; // командный режим: сначала выбери команду
          var o = a.opt | 0;
          if (!pl || o < 0 || o > 3 || s.cur.ans[a.pid]) return false; // ответ меняется нельзя, как в Kahoot
          s.cur.ans[a.pid] = { o: o, t: Math.max(0, now - s.cur.start) };
          ev.push({ type: 'kanswer' });
          maybeClose(s, now, ev);
          return true;
        }
        case 'close':
          if (s.phase !== 'q') return false;
          close(s, now, ev);
          return true;
        case 'next':
          return goNext(s, now, ev);
        case 'end':
          if (s.phase === 'end') return false;
          s.phase = 'end'; s.cur = null; ev.push({ type: 'end' });
          return true;
        case 'restart': {
          LK.newRound(s);
          var fresh = K.create({ topicKeys: s.cfg.topicKeys, count: s.cfg.count, timer: s.cfg.timer, title: s.cfg.title, subtitle: s.cfg.subtitle, theme: s.cfg.theme, winVideo: s.cfg.winVideo, code: s.code }, now);
          s.qs = fresh.qs; s.qi = -1; s.phase = 'lobby'; s.cur = null; s.id = fresh.id; s.bonus = null;
          list(s).forEach(function (p) { p.score = 0; p.streak = 0; p.lastRes = null; });
          ev.push({ type: 'restart' });
          return true;
        }
      }
      return false;
    })();
    if (ok) s.v++;
    return { ok: ok, events: ev };
  };
  function nextQuestion(s, now, ev) {
    if (s.qi >= s.qs.length - 1) { s.phase = 'end'; s.cur = null; ev.push({ type: 'end' }); return true; }
    s.qi++;
    s.phase = 'get';
    s.until = now + K.GET_READY;
    s.cur = { qi: s.qi, ans: {}, start: null, deadline: null };
    ev.push({ type: 'kget' });
    return true;
  }
  // Вопрос заканчивается, только когда ответили ВСЕ игроки, или по таймеру, или когда ведущий нажал «Завершить вопрос»
  function goNext(s, now, ev) {
    if (s.phase === 'res') {
      if (startBonus(s, now, ev)) return true;
      return toBoard(s, now, ev);
    }
    if (s.phase === 'bonus' && s.bonus) {
      if (s.bonus.pickUntil) autoTarget(s, now, ev); else afterBonus(s, now, ev);
      return true;
    }
    if (s.phase === 'board') return nextQuestion(s, now, ev);
    if (s.phase === 'get') { openQuestion(s, now, ev); return true; }
    return false;
  }
  function toBoard(s, now, ev) {
    if (s.qi >= s.qs.length - 1) { s.phase = 'end'; s.cur = null; s.until = null; ev.push({ type: 'end' }); return true; }
    s.phase = 'board'; s.until = now + K.AUTO_NEXT; ev.push({ type: 'kboard' }); return true;
  }

  /* ---------- Бонус ---------- */
  /* Соперники игрока: в командном режиме — только игроки других команд */
  function foes(s, p) { return list(s).filter(function (o) { return o.id !== p.id && !(SQ.on(s) && p.tid && o.tid === p.tid) && !(s.shield && s.shield[o.id]); }); }
  /* Админ (FB.Luck): очки и щит (монстр — только в рыбалке Blooket) */
  K.adminInfo = function (s, pid) {
    if (!pid) return { fish: false, unit: _t("очков") };
    var p = s.players[pid];
    return { score: p ? p.score | 0 : 0 };
  };
  K.admin = function (s, pid, a, l) {
    var p = s.players[pid];
    if (!p || s.phase === 'end') return false;
    if (a === 'pts') { p.score = Math.max(0, l === -1 ? Math.floor(p.score / 2) : l === 0 ? 0 : p.score + (l === 100 || l === 1000 ? l : 0)); return true; }
    if (a === 'shield') { s.shield = s.shield || {}; if (l) s.shield[pid] = 1; else delete s.shield[pid]; return true; }
    return false;
  };
  function startBonus(s, now, ev) {
    var bc = s.cfg.bonus, all = list(s);
    if (!bc || !bc.on || all.length < 2 || E.random() >= (K.BONUS_P[bc.freq] || K.BONUS_P.mid)) return false;
    var lucky = all.filter(function (p) { return p.lastRes && p.lastRes.qi === s.qi && p.lastRes.ok; });
    if (!lucky.length) return false;
    var p = LK.pick(lucky, function (x) { return LK.of(s, x.id); }, function () { return 0; }, 1), box = LK.makePower(E, E.usefulPowers(bc.ids, all, all.indexOf(p)), K.SCALE, LK.of(s, p.id));
    if (!box) return false;
    var fo = foes(s, p);
    if (E.POWER[box.id].target && !fo.length) return false;
    s.phase = 'bonus'; s.until = null;
    s.bonus = { qi: s.qi, pid: p.id, id: box.id, amt: box.amt, pickUntil: null, eff: null };
    ev.push({ type: 'kbonus', id: box.id });
    if (!E.POWER[box.id].target) applyBonus(s, null, now, ev);
    else if (fo.length === 1) applyBonus(s, fo[0].id, now, ev);
    else s.bonus.pickUntil = now + K.PICK_MS;
    return true;
  }
  // игрок не выбрал вовремя: забрать и поменяться — с лидером, подарить — случайному игроку
  function autoTarget(s, now, ev) {
    var b = s.bonus, bp = s.players[b.pid], others = K.ranking(s).filter(function (p) { return bp ? foes(s, bp).indexOf(p) >= 0 : p.id !== b.pid; });
    if (!others.length) { afterBonus(s, now, ev); return; }
    var t = b.id === 'magnet' || b.id === 'swap' ? others[0] : others[Math.floor(E.random() * others.length)];
    applyBonus(s, t.id, now, ev);
  }
  function applyBonus(s, targetId, now, ev) {
    var b = s.bonus, T = list(s), me = -1, ti = null;
    T.forEach(function (p, i) { if (p.id === b.pid) me = i; if (p.id === targetId) ti = i; });
    if (me < 0) { afterBonus(s, now, ev); return; }
    var e = E.powerOn(T, me, { id: b.id, amt: b.amt }, ti, K.SCALE);
    b.pickUntil = null;
    b.target = targetId || null;
    b.eff = T.map(function (p, i) { return { id: p.id, name: p.name, av: p.av, before: e.before[i], after: e.after[i], d: e.delta[i] }; })
      .filter(function (r) { return r.d || r.id === b.pid || r.id === targetId; });
    s.until = now + K.BONUS_MS;
    ev.push({ type: 'kbonusfx', id: b.id, d: e.delta[me] });
  }
  function afterBonus(s, now, ev) {
    s.bonus = null;
    return toBoard(s, now, ev);
  }

  function maybeClose(s, now, ev) {
    if (s.phase !== 'q') return;
    var all = list(s).filter(function (p) { return SQ.ready(s, p); });
    if (all.length && all.every(function (p) { return s.cur.ans[p.id]; })) close(s, now, ev);
  }

  K.left = function (s) { return Math.max(0, s.qs.length - Math.max(0, s.qi + (s.phase === 'lobby' ? 0 : 1))); };

  /* Счёт команды в Kahoot — сумма очков её игроков */
  function teamScore(s) { return function (t) { return t.mem.reduce(function (a, id) { return a + (s.players[id] ? s.players[id].score : 0); }, 0); }; }
  K.teamScore = teamScore;
  K.view = function (s, now) {
    now = now || Date.now();
    var rk = K.ranking(s);
    var q = s.qi >= 0 ? s.qs[s.qi] : null;
    var showQ = q && (s.phase === 'get' || s.phase === 'q' || s.phase === 'res');
    var counts = null;
    if (q && s.phase === 'res') {
      counts = [0, 0, 0, 0];
      Object.keys(s.cur.ans).forEach(function (k) { counts[s.cur.ans[k].o]++; });
    }
    return {
      kind: 'kahoot', mode: 'kahoot', v: s.v, id: s.id, code: s.code, phase: s.phase,
      title: s.cfg.title, subtitle: s.cfg.subtitle, cfg: { theme: s.cfg.theme, timer: s.cfg.timer },
      qi: s.qi, total: s.qs.length,
      auto: (s.phase === 'res' || s.phase === 'board' || s.phase === 'bonus') && s.until ? Math.max(0, s.until - now) : null,
      bonusOn: !!(s.cfg.bonus && s.cfg.bonus.on),
      bonus: s.phase === 'bonus' && s.bonus ? bonusView(s, now) : null,
      q: showQ ? {
        text: q.text, d: q.d, topic: q.topic,
        opts: s.phase === 'get' ? null : q.opts,
        correct: s.phase === 'res' ? q.correct : null,
        counts: counts,
        answered: s.cur ? Object.keys(s.cur.ans).length : 0,
        need: list(s).filter(function (p) { return SQ.ready(s, p); }).length,
        remain: s.phase === 'q' ? Math.max(0, s.cur.deadline - now) : (s.phase === 'get' ? Math.max(0, s.until - now) : null),
        total: s.phase === 'get' ? K.GET_READY : s.cfg.timer * 1000
      } : null,
      tm: SQ.on(s) ? { on: true, max: s.cfg.teams.max } : null,
      teams: SQ.on(s) ? SQ.view(s, teamScore(s)) : null,
      players: rk.map(function (p) {
        var lr = p.lastRes && p.lastRes.qi === s.qi && (s.phase === 'res' || s.phase === 'board' || s.phase === 'end') ? p.lastRes : null;
        return {
          id: p.id, name: p.name, av: p.av, score: p.score, on: !!p.online, place: p._place, streak: p.streak || 0, tid: p.tid || null,
          answered: !!(s.cur && s.cur.ans && s.cur.ans[p.id]),
          last: lr ? { ok: lr.ok, pts: lr.pts, opt: lr.opt, prev: lr.prev, place: lr.place, t: lr.t } : null
        };
      })
    };
  };

  function bonusView(s, now) {
    var b = s.bonus, p = s.players[b.pid] || {}, t = b.target ? s.players[b.target] : null;
    var tn = t ? t.name : (b.eff && b.target ? (b.eff.filter(function (r) { return r.id === b.target; })[0] || {}).name : null);
    return {
      pid: b.pid, name: p.name || '', av: p.av, id: b.id, amt: b.amt, target: b.target || null,
      pick: !!b.pickUntil, left: b.pickUntil ? Math.max(0, b.pickUntil - now) : null,
      label: E.powerSay(b.id, b.amt, 'points', null, true), text: E.powerSay(b.id, b.amt, 'points', b.eff && tn != null ? tn : null, true),
      rows: b.eff
    };
  }

  FB.Kahoot = K;
  if (typeof module !== 'undefined' && module.exports) module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);

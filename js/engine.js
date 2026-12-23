/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — игровая логика. Без DOM, чтобы её можно было проверять автотестами. */
(function (root) {
  'use strict';
  var FB = root.FB || (root.FB = {});
  var E = {};

  E.POINTS = { 1: 10, 2: 15, 3: 20 };
  E.TEAM_COLORS = ['#FF3D68', '#2FB8FF', '#8BE04E', '#FFC23D'];
  E.TEAM_NAMES = [_t("Ньютоны"), _t("Кванты"), _t("Атомы"), _t("Протоны"), _t("Галилейцы"), _t("Паскали"), _t("Джоули"), _t("Молекулы"), _t("Ракеты"), _t("Магниты"), _t("Импульсы"), _t("Электроны")];
  /* Аватарки-животные (картинки в img/av) */
  E.AVATARS = ['dragon', 'lion', 'tiger', 'giraffe', 'fox', 'panda', 'monkey', 'unicorn', 'frog', 'penguin', 'koala', 'cat',
    'dog', 'rabbit', 'bear', 'elephant', 'owl', 'shark', 'octopus', 'turtle', 'hamster', 'zebra', 'wolf', 'dino',
    'chick', 'pig', 'cow', 'horse', 'butterfly', 'bee', 'ladybug', 'crab', 'whale', 'dolphin', 'flamingo', 'peacock'];
  E.AVATAR_NAMES = { dragon: _t("Дракон"), lion: _t("Лев"), tiger: _t("Тигр"), giraffe: _t("Жираф"), fox: _t("Лиса"), panda: _t("Панда"), monkey: _t("Обезьяна"),
    unicorn: _t("Единорог"), frog: _t("Лягушка"), penguin: _t("Пингвин"), koala: _t("Коала"), cat: _t("Кот"), dog: _t("Пёс"), rabbit: _t("Кролик"), bear: _t("Медведь"),
    elephant: _t("Слон"), owl: _t("Сова"), shark: _t("Акула"), octopus: _t("Осьминог"), turtle: _t("Черепаха"), hamster: _t("Хомяк"), zebra: _t("Зебра"), wolf: _t("Волк"), dino: _t("Динозавр"),
    chick: _t("Цыплёнок"), pig: _t("Поросёнок"), cow: _t("Корова"), horse: _t("Лошадь"), butterfly: _t("Бабочка"), bee: _t("Пчела"), ladybug: _t("Божья коровка"), crab: _t("Краб"),
    whale: _t("Кит"), dolphin: _t("Дельфин"), flamingo: _t("Фламинго"), peacock: _t("Павлин") };
  E.MONSTER_AVATARS = [];
  E.monsterAv = id => E.MONSTER_AVATARS.includes(id);
  E.numberAv = id => typeof id==='string' && /^num_[1-9]\d{0,4}$/.test(id);
  E.avatarName = id => E.numberAv(id) ? '№ '+id.slice(4) : E.AVATAR_NAMES[id] || '';
  E.avatarChoices = (admin, used) => {
    const choices=admin ? E.AVATARS.concat(E.MONSTER_AVATARS) : E.AVATARS.slice();
    // Если все звери заняты, у большого класса остаются уникальные номера.
    if(used && E.AVATARS.every(id=>used.has(id))){
      for(let n=1,left=6;left;n++)if(!used.has('num_'+n)){choices.push('num_'+n);left--}
    }
    return choices;
  };
  E.joinAvatar = function(s,a) {
    if(!a.pid || Object.hasOwn(Object.prototype,a.pid))return null;
    if(Object.hasOwn(s.players,a.pid))return s.players[a.pid].av;
    const used=new Set(Object.values(s.players).map(p=>E.avatarId(p.av)));
    const av=E.avatarId(a.av);
    if(E.monsterAv(av) && !a.verifiedAvatar)return null;
    if(used.has(av)||E.numberAv(av)&&!E.avatarChoices(false,used).includes(av))return null;
    return av;
  };
  E.restoreAvatars = function(s) {
    const used=new Set();
    Object.values(s.players).sort((a,b)=>a.joined-b.joined).forEach(p=>{
      let av=E.avatarId(p.av);
      if(used.has(av))av=E.avatarChoices(false,used).find(id=>!used.has(id));
      used.add(av); p.av=av;
    });
  };
  // Поддерживаем сохранённые профили предыдущего выпуска.
  E.avatarId = function (id) {
    if (E.AVATARS.includes(id) || E.monsterAv(id) || E.numberAv(id)) return id;
    var legacy = {ny_crab:'crab',ny_whale:'whale',ny_hydra:'dragon',ny_akraken:'octopus',ny_megalodon:'shark',ny_jormun:'turtle',ny_plesio:'dino',ny_dunkle:'shark',ny_serpent:'dragon',ny_mosasaur:'dino',ny_leviathan:'whale',ny_clown:'dolphin',ny_blue:'dolphin',ny_orange:'dolphin'};
    return Object.hasOwn(legacy,id) ? legacy[id] : 'cat';
  };
  E.FREQ = { low: 0.15, mid: 0.25, high: 0.35 };
  E.TILE_COLORS = 8;
  E.THEMES = ['violet', 'space', 'ocean', 'sunset', 'blueprint', 'forest', 'candy', 'winter', 'lava', 'mint', 'night'];

  /* Бонусы. Бонусы спрятаны за отдельными плитками поля: открыл плитку — бонус срабатывает сразу.
     rnd — случайное количество очков 5…25, target — команда выбирает соперника (если команд больше двух). */
  E.POWERUPS = [
    { id: 'star', icon: '🌟', name: _t('Звезда · ×2 и ещё +10'), fmt: _t('Звезда · ×2 и ещё +{n}'), fixed: 10 },
    { id: 'parcel', icon: '🎁', name: _t('Вам +30, остальным +10'), fmt: _t('Вам +{n}, остальным +{share}'), fixed: 30 },
    { id: 'double', icon: '⭐', name: _t('Double points') },
    { id: 'jackpot', icon: '💰', name: _t('Win 50 points'), fmt: _t('Win {n} points') },
    { id: 'gift', icon: '🎁', name: _t('Win 5–25 points'), fmt: _t('Win {n} points'), rnd: true },
    { id: 'rocket', icon: '🚀', name: _t('Go to first place') },
    { id: 'magnet', icon: '🧲', name: _t('Take 5–25 points'), fmt: _t('Take {n} points'), rnd: true, target: true },
    { id: 'zap', icon: '🦈', name: _t('Others lose 5–25'), fmt: _t('Others lose {n} points'), rnd: true },
    { id: 'swap', icon: '⚖️', name: _t('Swap points'), target: true },
    { id: 'heart', icon: '💖', name: _t('Other team wins 5–25'), fmt: _t('Other team wins {n} points'), rnd: true, target: true },
    { id: 'ghost', icon: '👻', name: _t('Give 5–25 points'), fmt: _t('Give {n} points'), rnd: true, target: true },
    { id: 'trap', icon: '🪤', name: _t('No points') },
    { id: 'boom', icon: '💥', name: _t('Lose 50 points'), fmt: _t('Lose {n} points') },
    { id: 'croc', icon: '🐊', name: _t('Lose 5–25 points'), fmt: _t('Lose {n} points'), rnd: true },
    { id: 'banana', icon: '🍌', name: _t('Go to last place') },
    { id: 'eraser', icon: '🧽', name: _t('Reset your score') },
    { id: 'virus', icon: '🦠', name: _t('Reset all scores') }
  ];
  E.POWERUPS.forEach(function (p) { p.img = 'img/power/' + p.id + '.webp'; p.sticker = 'img/power/s-' + p.id + '.webp'; });
  /* Хорошо или плохо для того, кому выпал бонус: от этого цвет полосы на карточке (зелёная, красная, синяя) */
  E.POWER_TONE = { star: 'good', parcel: 'good', double: 'good', jackpot: 'good', gift: 'good', rocket: 'good', magnet: 'good', zap: 'good',
    swap: 'mid', trap: 'mid', heart: 'bad', ghost: 'bad', boom: 'bad', croc: 'bad', banana: 'bad', eraser: 'bad', virus: 'bad' };
  /* Название бонуса с конкретным числом очков: «Take 15 points» */
  E.powerLabel = function (id, amt) {
    var p = E.POWER[id];
    return p.fmt && amt ? p.fmt.replace('{n}', amt).replace('{share}', amt / 3) : p.name;
  };
  E.POWER = {};
  E.POWERUPS.forEach(function (p) { E.POWER[p.id] = p; });
  E.POWER.star.img = E.POWER.star.sticker = 'img/festival/star.webp';
  E.POWER.parcel.img = E.POWER.parcel.sticker = 'img/festival/gift.webp';
  E.PRESETS = {
    all: E.POWERUPS.map(function (p) { return p.id; }),
    winter: ['star', 'parcel', 'gift', 'double', 'rocket', 'jackpot'],
    kind: ['star', 'parcel', 'double', 'jackpot', 'gift', 'rocket', 'magnet', 'zap', 'swap'],
    classic: ['star', 'parcel', 'double', 'jackpot', 'gift', 'rocket', 'magnet', 'zap', 'swap', 'heart', 'ghost', 'trap', 'boom', 'croc', 'banana']
  };

  E.random = Math.random;
  function rnd(n) { return Math.floor(E.random() * n); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  E.shuffle = shuffle;
  function q(name) { return '«' + name + '»'; }

  E.cleanName = function (s, max) {
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
    return s.slice(0, max || 20);
  };

  /* ---------- Подбор вопросов ---------- */
  E.collect = function (topicKeys) {
    var out = [];
    (topicKeys || []).forEach(function (key) {
      var f = FB.findTopic(key);
      if (!f) return;
      f.topic.q.forEach(function (qq) {
        out.push({ d: qq.d, text: qq.text, opts: qq.opts, topic: f.topic.title, subject: f.subject.title, key: key, hid: qq.hid });
      });
    });
    return out;
  };
  E.availableCount = function (topicKeys) { return E.collect(topicKeys).length; };

  /* ---------- История вопросов: чтобы вопросы не повторялись от игры к игре ----------
     Каждый показанный вопрос получает номер игры. Новая игра сначала берёт вопросы, которых ещё не было,
     и только когда они закончатся — те, что были давнее всего. E.history подключает интерфейс (localStorage). */
  E.history = null;
  E.qid = function (x) {
    // hid — русский идентификатор переведённого вопроса: история общая для обоих языков
    var s = x.key + '|' + (x.hid || (x.text + '|' + (x.opts ? x.opts[0] : ''))), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  };
  E.makeHistory = function (storage, name) {
    var data = null;
    try { data = JSON.parse(storage.getItem(name)); } catch (e) { data = null; }
    if (!data || typeof data.m !== 'object' || !data.m) data = { g: 0, m: {} };
    return {
      get: function (id) { return data.m[id] || 0; },
      mark: function (list) {
        data.g++;
        list.forEach(function (x) { data.m[E.qid(x)] = data.g; });
        var ids = Object.keys(data.m);
        if (ids.length > 12000) {
          ids.sort(function (a, b) { return data.m[a] - data.m[b]; }).slice(0, ids.length - 8000).forEach(function (id) { delete data.m[id]; });
        }
        try { storage.setItem(name, JSON.stringify(data)); } catch (e) { }
      },
      reset: function () { data = { g: 0, m: {} }; try { storage.removeItem(name); } catch (e) { } }
    };
  };

  /* Берёт count вопросов. Если подключена история — сначала те, что ещё не попадались (или попадались давнее всего). */
  E.pickQuestions = function (topicKeys, count) {
    topicKeys = [...new Set(topicKeys)];
    var all = E.collect(topicKeys), H = E.history;
    if (topicKeys.length > 1 && count < all.length) {
      const batch = mixedQuestions(all, count, H);
      if (H) H.mark(batch);
      return batch;
    }
    if (!H) return balancedPick(all, topicKeys, count);
    var groups = {};
    all.forEach(function (x) { var g = H.get(E.qid(x)); (groups[g] = groups[g] || []).push(x); });
    var chosen = [];
    Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).some(function (g) {
      var list = groups[g];
      if (chosen.length + list.length <= count) chosen = chosen.concat(list);
      else chosen = chosen.concat(balancedPick(list, topicKeys, count - chosen.length));
      return chosen.length >= count;
    });
    H.mark(chosen);
    return shuffle(chosen);
  };

  // По одному вопросу из каждой темы за круг. Внутри темы сначала берём наименее
  // недавно показанные вопросы, при равенстве выравниваем сложность всего набора.
  function mixedQuestions(all, count, history) {
    const pools = new Map(), chosen = [], used = [0,0,0,0], weights = [0,.35,.35,.30];
    for (const q of shuffle(all.slice())) {
      if (!pools.has(q.key)) pools.set(q.key, []);
      pools.get(q.key).push({q, age: history ? history.get(E.qid(q)) : 0});
    }
    const queues = [...pools.values()];
    for (const pool of queues) pool.sort((a,b)=>a.age-b.age);
    while (chosen.length<count && pools.size) {
      const round=shuffle([...pools.values()]).sort((a,b)=>a[0].age-b[0].age);
      for (const pool of round) {
        let best=0, deficit=-Infinity;
        for (let i=0;i<pool.length && pool[i].age===pool[0].age;i++) {
          const d=pool[i].q.d, need=weights[d]*(chosen.length+1)-used[d];
          if (need>deficit) { deficit=need; best=i; }
        }
        const {q}=pool.splice(best,1)[0];
        used[q.d]++;
        chosen.push(q);
        if (!pool.length) pools.delete(q.key);
        if (chosen.length>=count) break;
      }
    }
    return shuffle(chosen);
  }

  /* Примерно 35% лёгких, 35% средних и 30% сложных. */
  function balancedPick(all, topicKeys, count) {
    if (count >= all.length) return shuffle(all.slice());
    var byKeyD = {};
    all.forEach(function (x) {
      var k = x.key + '|' + x.d;
      (byKeyD[k] = byKeyD[k] || []).push(x);
    });
    Object.keys(byKeyD).forEach(function (k) { shuffle(byKeyD[k]); });
    var keys = topicKeys.filter(function (k) { return all.some(function (x) { return x.key === k; }); });
    var want = { 3: Math.round(count * 0.3), 1: Math.round(count * 0.35) };
    want[2] = count - want[1] - want[3];
    var chosen = [];
    var used = new Set();
    [1, 2, 3].forEach(function (d) {
      var n = want[d], guard = 0, ki = rnd(keys.length || 1);
      while (n > 0 && guard < 10000) {
        guard++;
        var anyLeft = keys.some(function (k) { return (byKeyD[k + '|' + d] || []).length; });
        if (!anyLeft) break;
        var list = byKeyD[keys[ki % keys.length] + '|' + d] || [];
        ki++;
        if (list.length) { var item = list.pop(); chosen.push(item); used.add(item); n--; }
      }
    });
    if (chosen.length < count) {
      var rest = shuffle(all.filter(function (x) { return !used.has(x); }));
      while (chosen.length < count && rest.length) chosen.push(rest.pop());
    }
    return shuffle(chosen);
  }

  /* Сколько бонусов на поле, если бонусы включены: из 24 плиток — 8, из 16 — 5 (треть поля) */
  E.bonusCount = function (count) {
    return count >= 24 ? 8 : (count === 16 ? 5 : Math.max(1, Math.round(count / 3)));
  };
  /* Какие бонусы будут на поле. «Swap points» — не больше одного и только в половине игр,
     остальные — по возможности разные. */
  E.pickPowers = function (ids, k) {
    var out = [], others = ids.filter(function (id) { return id !== 'swap'; });
    if (ids.indexOf('swap') >= 0 && (E.random() < 0.5 || !others.length)) out.push('swap');
    if (!others.length) { while (out.length < k) out.push('swap'); return out; }
    var bag = [];
    while (out.length < k) {
      if (!bag.length) bag = shuffle(others.slice());
      out.push(bag.pop());
    }
    return out;
  };

  function makeTiles(cfg) {
    // count — всего плиток на поле (как в Baamboozle: 16 или 24); бонусы входят в это число
    var p = cfg.powerups, k = 0;
    var powersOn = !!(p && p.on && p.ids && p.ids.length);
    if (powersOn) k = E.bonusCount(cfg.count);
    // Вопросов в выбранных темах меньше, чем свободных плиток (тема из 16 вопросов и поле из 24):
    // недостающие плитки становятся бонусами, чтобы плиток было ровно столько, сколько выбрано
    var avail = E.availableCount(cfg.topicKeys);
    if (powersOn && avail > 0 && avail < cfg.count - k) k = cfg.count - avail;
    var qs = E.pickQuestions(cfg.topicKeys, Math.max(1, cfg.count - k));
    var tiles = qs.map(function (x) {
      var order = shuffle([0, 1, 2, 3]);
      return {
        kind: 'q', text: x.text, d: x.d, pts: E.POINTS[x.d], topic: x.topic,
        opts: order.map(function (o) { return x.opts[o]; }),
        correct: order.indexOf(0)
      };
    });
    if (powersOn && tiles.length) {
      E.pickPowers(p.ids, k).forEach(function (id) {
        tiles.push({ kind: 'p', power: { id: id, amt: E.POWER[id].rnd ? 5 * (1 + rnd(5)) : (E.POWER[id].fixed || 0) } });
      });
    }
    shuffle(tiles);
    tiles.forEach(function (t, i) { t.n = i + 1; t.used = false; t.by = null; t.ok = null; t.c = rnd(E.TILE_COLORS); });
    // соседние плитки не одного цвета
    for (var j = 1; j < tiles.length; j++) if (tiles[j].c === tiles[j - 1].c) tiles[j].c = (tiles[j].c + 1 + rnd(E.TILE_COLORS - 1)) % E.TILE_COLORS;
    return tiles;
  }

  /* ---------- Создание игры ---------- */
  E.createGame = function (cfg, now) {
    now = now || Date.now();
    var names = (cfg.teams || []).slice(0, 4);
    while (names.length < 2) names.push(_t("Команда {0}", [(names.length + 1)]));
    var c = {
      mode: cfg.mode === 'phones' ? 'phones' : 'screen',
      topicKeys: (cfg.topicKeys || []).slice(),
      count: Math.max(1, cfg.count | 0 || 20),
      timer: Math.max(0, cfg.timer | 0),
      theme: E.THEMES.indexOf(cfg.theme) >= 0 ? cfg.theme : E.THEMES[0],
      powerups: {
        on: !!(cfg.powerups && cfg.powerups.on),
        freq: (cfg.powerups && cfg.powerups.freq) || 'mid',
        ids: ((cfg.powerups && cfg.powerups.ids) || []).filter(function (id) { return E.POWER[id]; })
      },
      winVideo: String(cfg.winVideo || '').trim().slice(0, 400),
      title: cfg.title || _t("Викторина"),
      subtitle: cfg.subtitle || ''
    };
    if (!c.powerups.ids.length) c.powerups.on = false;
    var s = {
      id: Math.random().toString(36).slice(2, 10),
      created: now, v: 1,
      cfg: c, mode: c.mode, code: cfg.code || null,
      teams: names.map(function (n, i) {
        return { name: E.cleanName(n, 24) || (_t("Команда {0}", [(i + 1)])), color: E.TEAM_COLORS[i], score: 0, correct: 0, answered: 0 };
      }),
      players: {},
      tiles: makeTiles(c),
      turn: 0,
      phase: c.mode === 'phones' ? 'lobby' : 'board',
      cur: null
    };
    return s;
  };

  /* ---------- Вспомогательные ---------- */
  E.teamMembers = function (s, team, onlineOnly) {
    return Object.keys(s.players).map(function (k) { return s.players[k]; }).filter(function (p) {
      return p.team === team && (!onlineOnly || p.online);
    });
  };
  E.tally = function (s) {
    var t = [0, 0, 0, 0];
    if (!s.cur) return t;
    Object.keys(s.cur.votes).forEach(function (pid) { var o = s.cur.votes[pid].o; if (o >= 0 && o < 4) t[o]++; });
    return t;
  };
  E.majority = function (s) {
    if (!s.cur) return null;
    var votes = s.cur.votes, best = null, bestN = 0, bestT = Infinity;
    var cnt = {}, first = {};
    Object.keys(votes).forEach(function (pid) {
      var v = votes[pid];
      cnt[v.o] = (cnt[v.o] || 0) + 1;
      first[v.o] = Math.min(first[v.o] == null ? Infinity : first[v.o], v.t);
    });
    Object.keys(cnt).forEach(function (o) {
      var n = cnt[o], t = first[o];
      if (n > bestN || (n === bestN && t < bestT)) { best = Number(o); bestN = n; bestT = t; }
    });
    return best;
  };
  E.leftTiles = function (s) { return s.tiles.filter(function (t) { return !t.used; }).length; };

  function finalize(s, opt, now, ev, reason) {
    var cur = s.cur, tile = s.tiles[cur.tile], team = s.teams[s.turn];
    cur.chosen = (opt === 0 || opt === 1 || opt === 2 || opt === 3) ? opt : null;
    cur.ok = cur.chosen === tile.correct;
    cur.timeUp = reason === 'timeout';
    cur.deadline = null;
    team.answered++;
    tile.ok = cur.ok;
    if (cur.ok) {
      team.score += tile.pts; team.correct++; cur.earned = tile.pts;
      ev.push({ type: 'correct', team: s.turn, pts: tile.pts });
    } else {
      cur.earned = 0;
      ev.push({ type: cur.timeUp ? 'timeup' : 'wrong', team: s.turn });
    }
    s.phase = 'reveal';
  }

  function maybeAutoFinalize(s, now, ev) {
    if (s.phase !== 'question' || s.mode !== 'phones') return;
    var members = E.teamMembers(s, s.turn, true);
    if (!members.length) return;
    var all = members.every(function (p) { return s.cur.votes[p.id]; });
    if (all) finalize(s, E.majority(s), now, ev, 'votes');
  }

  function endTurn(s, ev) {
    s.cur = null;
    if (E.leftTiles(s) === 0) { s.phase = 'end'; ev.push({ type: 'end' }); return; }
    s.turn = (s.turn + 1) % s.teams.length;
    s.phase = 'board';
    ev.push({ type: 'turn', team: s.turn });
  }

  /* Случайный бонус из разрешённых для режимов «каждый за себя» (Kahoot, Blooket).
     scale — во сколько раз очки крупнее, чем в Baamboozle (там 5–25 и 50). */
  E.makePower = function (ids, scale) {
    var ok = (ids || []).filter(function (id) { return E.POWER[id]; });
    if (!ok.length) return null;
    var id = ok[rnd(ok.length)], k = scale || 1, p = E.POWER[id];
    return { id: id, amt: p.fixed ? p.fixed * k : p.rnd ? 5 * (1 + rnd(5)) * k : (id === 'jackpot' || id === 'boom' ? 50 * k : 0) };
  };
  /* Только те бонусы, которые сейчас что-то изменят: забирать у тех, у кого 0, или удваивать 0 — скучно.
     Если таких нет — все разрешённые. */
  E.usefulPowers = function (ids, T, me) {
    var my = T[me].score, oth = T.filter(function (_, i) { return i !== me; }).map(function (x) { return x.score; });
    var anyOther = oth.some(function (x) { return x > 0; }), diff = oth.some(function (x) { return x !== my; });
    var ok = (ids || []).filter(function (id) {
      switch (id) {
        case 'magnet': case 'zap': return anyOther;
        case 'swap': return diff;
        case 'double': case 'ghost': case 'boom': case 'croc': case 'eraser': return my > 0;
        case 'banana': return my > 0 || anyOther;
        case 'virus': return my > 0 || anyOther;
      }
      return true;
    });
    return ok.length ? ok : (ids || []).slice();
  };
  /* Бонус для списка игроков (Kahoot, Blooket): T — массив {score}, me и target — индексы.
     Счёт не уходит в минус: забрать и отдать можно только то, что есть. */
  E.powerOn = function (T, me, box, target, scale) {
    var k = scale || 1, t = T[me], o = target == null ? null : T[target], id = box.id;
    var amt = box.amt || (id === 'jackpot' || id === 'boom' ? 50 * k : 0);
    var before = T.map(function (x) { return x.score; });
    var others = T.filter(function (_, i) { return i !== me; }).map(function (x) { return x.score; });
    function clamp(x) { return Math.max(0, x); }
    var mv;
    switch (id) {
      case 'star': t.score = t.score * 2 + 10 * k; break;
      case 'parcel': T.forEach(function (x,i) { x.score += (i === me ? 30 : 10) * k; }); break;
      case 'double': t.score *= 2; break;
      case 'jackpot': case 'gift': t.score += amt; break;
      case 'rocket': if (others.length) t.score = Math.max(t.score + 5 * k, Math.max.apply(null, others) + 5 * k); break;
      case 'magnet': mv = Math.min(amt, clamp(o.score)); o.score -= mv; t.score += mv; break;
      case 'zap': T.forEach(function (x, i) { if (i !== me) x.score = clamp(x.score - amt); }); break;
      case 'swap': mv = t.score; t.score = o.score; o.score = mv; break;
      case 'heart': o.score += amt; break;
      case 'ghost': mv = Math.min(amt, clamp(t.score)); t.score -= mv; o.score += mv; break;
      case 'boom': case 'croc': t.score = clamp(t.score - amt); break;
      case 'banana': if (others.length) t.score = clamp(Math.min(t.score, Math.min.apply(null, others) - 5 * k)); break;
      case 'eraser': t.score = 0; break;
      case 'virus': T.forEach(function (x) { x.score = 0; }); break;
    }
    var after = T.map(function (x) { return x.score; });
    return { id: id, amt: amt, target: target == null ? null : target, before: before, after: after,
      delta: after.map(function (a, i) { return a - before[i]; }) };
  };
  /* Надпись на карточке бонуса, как в Baamboozle: «Go to first place!», «Take 150 points from «Боря»!».
     unit — во что играют: points (очки), gold, crypto, kg. */
  var UNIT_WORD = { gold: ['gold', 'алтын', 'gold'], crypto: ['crypto', 'крипто', 'crypto'], kg: ['kg', 'кг', 'fish'] };
  function unitize(str, unit) {
    var w = UNIT_WORD[unit];
    if (!w) return str;
    // «Swap points» → «Swap gold» / «Swap fish» (не «Swap kg»)
    return str.replace(/\bSwap points\b/g, 'Swap ' + w[2]).replace(/\bpoints\b/g, w[0]).replace(/ұпай(?=[\s!]|$)/g, w[1]);
  }
  /* solo — игра «каждый за себя» (Kahoot, Blooket): там не «другая команда», а «другой игрок» */
  E.powerSay = function (id, amt, unit, targetName, solo) {
    var q = targetName != null ? '«' + targetName + '»' : null, out;
    if (q && id === 'magnet') out = _t('Take {n} points from {0}!', [q]);
    else if (q && id === 'swap') out = _t('Swap points with {0}!', [q]);
    else if (q && id === 'heart') out = _t('{0} wins {n} points!', [q]);
    else if (q && id === 'ghost') out = _t('Give {n} points to {0}!', [q]);
    else if (solo && id === 'heart') out = _t('Other player wins {n} points') + '!';
    else out = E.powerLabel(id, amt) + '!';
    return unitize(out.replace('{n}', amt), unit);
  };

  /* Применяет бонус. Как в Baamboozle, очки могут уходить в минус. */
  E.applyPower = function (s, box, target) {
    var me = s.turn, T = s.teams, t = T[me], o = target == null ? null : T[target];
    var before = T.map(function (x) { return x.score; });
    var amt = box.amt, text = '', id = box.id;
    var others = T.filter(function (_, i) { return i !== me; }).map(function (x) { return x.score; });
    switch (id) {
      case 'star': case 'parcel':
        amt = E.POWER[id].fixed;
        E.powerOn(T, me, box, null, 1);
        text = E.powerLabel(id, amt) + '!'; break;
      case 'double': t.score *= 2; text = 'Double points!'; break;
      case 'jackpot': t.score += 50; text = 'Win 50 points!'; break;
      case 'gift': t.score += amt; text = 'Win ' + amt + ' points!'; break;
      case 'rocket':
        var mx = Math.max.apply(null, others);
        t.score = Math.max(t.score + 5, mx + 5);
        text = 'Go to first place!'; break;
      case 'magnet':
        o.score -= amt; t.score += amt;
        text = 'Take ' + amt + ' points from ' + q(o.name) + '!'; break;
      case 'zap':
        T.forEach(function (x, i) { if (i !== me) x.score -= amt; });
        text = 'Other teams lose ' + amt + ' points!'; break;
      case 'swap':
        var tmp = t.score; t.score = o.score; o.score = tmp;
        text = 'Swap points with ' + q(o.name) + '!'; break;
      case 'heart': o.score += amt; text = q(o.name) + ' wins ' + amt + ' points!'; break;
      case 'ghost':
        t.score -= amt; o.score += amt;
        text = 'Give ' + amt + ' points to ' + q(o.name) + '!'; break;
      case 'trap': text = 'No points!'; break;
      case 'boom':
        t.score -= 50;
        text = 'Lose 50 points!'; break;
      case 'croc':
        t.score -= amt;
        text = 'Lose ' + amt + ' points!'; break;
      case 'banana':
        var mn = Math.min.apply(null, others);
        t.score = Math.min(t.score, mn - 5);
        text = 'Go to last place!'; break;
      case 'eraser': t.score = 0; text = 'Reset your score!'; break;
      case 'virus': T.forEach(function (x) { x.score = 0; }); text = 'Reset all scores!'; break;
    }
    var after = T.map(function (x) { return x.score; });
    return {
      id: id, icon: E.POWER[id].icon, name: E.powerLabel(id, amt), amt: amt, text: text,
      target: target == null ? null : target, before: before, after: after,
      delta: after.map(function (a, i) { return a - before[i]; })
    };
  };

  function doPower(s, target, ev) {
    var box = s.cur.power;
    var eff = E.applyPower(s, box, target);
    s.cur.effect = eff;
    s.phase = 'bonusReveal';
    var mine = eff.delta[s.turn], sumOthers = 0;
    eff.delta.forEach(function (d, i) { if (i !== s.turn) sumOthers += d; });
    var mood = mine > 0 || sumOthers < 0 ? 1 : (mine < 0 || sumOthers > 0 ? -1 : 0);
    if (box.id === 'virus') mood = 0;
    ev.push({ type: 'power', id: box.id, mood: mood, team: s.turn });
  }

  /* ---------- Главная функция: применяет действие к состоянию ---------- */
  E.act = function (s, a, now) {
    now = now || Date.now();
    var ev = [];
    var ok = (function () {
      switch (a.type) {
        case 'join': {
          var avatar = E.joinAvatar(s, a); if (!avatar) return false;
          var name = E.cleanName(a.name, 20);
          var team = a.team | 0;
          if (!a.pid || !name || team < 0 || team >= s.teams.length) return false;
          var p = s.players[a.pid];
          var isNew = !p;
          if (!p) p = s.players[a.pid] = { id: a.pid, joined: now };
          p.name = isNew ? name : p.name; p.av = avatar;
          if (isNew || s.phase === 'lobby' || p.team == null) p.team = team;
          p.online = true; p.last = now;
          if (isNew) ev.push({ type: 'join', name: name });
          maybeAutoFinalize(s, now, ev);
          return true;
        }
        case 'setTeam': {
          var pl = s.players[a.pid];
          if (!pl || a.team < 0 || a.team >= s.teams.length) return false;
          if (!a.byHost && s.phase !== 'lobby') return false;
          if (pl.team === a.team) return false;
          pl.team = a.team;
          if (s.cur && s.cur.votes[a.pid]) delete s.cur.votes[a.pid];
          maybeAutoFinalize(s, now, ev);
          return true;
        }
        case 'kick': {
          if (!s.players[a.pid]) return false;
          delete s.players[a.pid];
          if (s.cur && s.cur.votes[a.pid]) delete s.cur.votes[a.pid];
          maybeAutoFinalize(s, now, ev);
          return true;
        }
        case 'online': {
          var po = s.players[a.pid];
          if (!po) return false;
          po.last = now;
          if (po.online === !!a.on) return false;
          po.online = !!a.on;
          maybeAutoFinalize(s, now, ev);
          return true;
        }
        case 'shuffleTeams': {
          var ids = shuffle(Object.keys(s.players));
          if (!ids.length) return false;
          var off = rnd(s.teams.length);
          ids.forEach(function (id, i) { s.players[id].team = (i + off) % s.teams.length; });
          return true;
        }
        case 'start':
          if (s.phase !== 'lobby') return false;
          s.phase = 'board'; ev.push({ type: 'start' }); ev.push({ type: 'turn', team: s.turn });
          return true;
        case 'pick': {
          if (s.phase !== 'board') return false;
          if (a.team != null && a.team !== s.turn) return false;
          var ti = a.tile | 0, tile = s.tiles[ti];
          if (!tile || tile.used) return false;
          tile.used = true;
          tile.by = s.turn;
          if (tile.kind === 'p') {
            s.cur = { tile: ti, kind: 'p', power: tile.power, effect: null, votes: {} };
            ev.push({ type: 'openPower', tile: ti });
            var pw = E.POWER[tile.power.id];
            if (pw.target && s.teams.length > 2) { s.phase = 'target'; ev.push({ type: 'needTarget' }); }
            else doPower(s, pw.target ? (s.turn + 1) % s.teams.length : null, ev);
            return true;
          }
          s.cur = {
            tile: ti, kind: 'q', votes: {}, chosen: null, ok: null, earned: 0, timeUp: false,
            deadline: s.cfg.timer ? now + s.cfg.timer * 1000 : null, effect: null
          };
          s.phase = 'question';
          ev.push({ type: 'open', tile: ti });
          return true;
        }
        case 'vote': {
          if (s.phase !== 'question') return false;
          var pv = s.players[a.pid];
          if (!pv || pv.team !== s.turn) return false;
          var o = a.opt | 0;
          if (o < 0 || o > 3) return false;
          var prev = s.cur.votes[a.pid];
          if (prev && prev.o === o) return false;
          s.cur.votes[a.pid] = { o: o, t: now };
          ev.push({ type: 'vote' });
          maybeAutoFinalize(s, now, ev);
          return true;
        }
        case 'answer':
          if (s.phase !== 'question') return false;
          if (!(a.opt >= 0 && a.opt <= 3)) return false;
          finalize(s, a.opt | 0, now, ev, 'host');
          return true;
        case 'reveal':
          if (s.phase !== 'question') return false;
          finalize(s, s.mode === 'phones' ? E.majority(s) : null, now, ev, 'reveal');
          return true;
        case 'timeout':
          if (s.phase !== 'question' || !s.cur.deadline || now < s.cur.deadline - 30) return false;
          finalize(s, s.mode === 'phones' ? E.majority(s) : null, now, ev, 'timeout');
          return true;
        case 'next':
          if (s.phase === 'reveal' || s.phase === 'bonusReveal') { endTurn(s, ev); return true; }
          return false;
        case 'target': {
          if (s.phase !== 'target') return false;
          if (a.team != null && a.team !== s.turn) return false;
          var tg = a.target | 0;
          if (tg < 0 || tg >= s.teams.length || tg === s.turn) return false;
          doPower(s, tg, ev);
          return true;
        }
        case 'adjust': {
          var at = s.teams[a.team];
          if (!at || !a.delta) return false;
          at.score += (a.delta | 0);
          ev.push({ type: 'adjust', team: a.team });
          return true;
        }
        case 'skip':
          if (s.phase !== 'board') return false;
          s.turn = (s.turn + 1) % s.teams.length;
          ev.push({ type: 'turn', team: s.turn });
          return true;
        case 'end':
          if (s.phase === 'end') return false;
          s.phase = 'end'; s.cur = null; ev.push({ type: 'end' });
          return true;
        case 'restart': {
          s.tiles = makeTiles(s.cfg);
          s.teams.forEach(function (t) { t.score = 0; t.correct = 0; t.answered = 0; });
          s.turn = 0; s.cur = null;
          s.phase = s.mode === 'phones' ? 'lobby' : 'board';
          s.id = Math.random().toString(36).slice(2, 10);
          ev.push({ type: 'restart' });
          return true;
        }
      }
      return false;
    })();
    if (ok) s.v++;
    return { ok: ok, events: ev };
  };

  /* Ранжирование: одинаковые очки — одно место. */
  E.ranking = function (teams) {
    var arr = teams.map(function (t, i) { return { i: i, t: t }; }).sort(function (a, b) { return b.t.score - a.t.score; });
    var place = 0, last = null;
    arr.forEach(function (x, k) { if (x.t.score !== last) { place = k + 1; last = x.t.score; } x.place = place; });
    return arr;
  };

  /* То, что видят экран и телефоны: без правильного ответа до раскрытия и без скрытых бонусов. */
  E.view = function (s, now) {
    now = now || Date.now();
    var c = s.cur, tile = c ? s.tiles[c.tile] : null;
    var cnt = s.teams.map(function () { return 0; });
    var players = Object.keys(s.players).map(function (k) { return s.players[k]; })
      .sort(function (a, b) { return (a.joined || 0) - (b.joined || 0); })
      .map(function (p) {
        if (p.team != null && cnt[p.team] != null) cnt[p.team]++;
        return { id: p.id, name: p.name, team: p.team, av: p.av, on: !!p.online };
      });
    var revealed = s.phase !== 'question';
    var cur = null;
    if (c && tile.kind === 'p') {
      cur = { kind: 'p', tile: c.tile, n: tile.n, power: { id: tile.power.id, amt: tile.power.amt }, effect: c.effect };
    } else if (c) {
      cur = {
        kind: 'q', tile: c.tile, n: tile.n, text: tile.text, opts: tile.opts, pts: tile.pts, d: tile.d, topic: tile.topic,
        tally: E.tally(s), voters: Object.keys(c.votes),
        need: E.teamMembers(s, s.turn, true).length,
        chosen: c.chosen, correct: revealed ? tile.correct : null, ok: c.ok, earned: c.earned, timeUp: c.timeUp,
        remain: c.deadline ? Math.max(0, c.deadline - now) : null, total: s.cfg.timer * 1000
      };
    }
    return {
      v: s.v, id: s.id, mode: s.mode, code: s.code, phase: s.phase, turn: s.turn,
      title: s.cfg.title, subtitle: s.cfg.subtitle,
      cfg: { timer: s.cfg.timer, powerOn: s.cfg.powerups.on, theme: s.cfg.theme || E.THEMES[0] },
      teams: s.teams.map(function (t, i) {
        return { name: t.name, color: t.color, score: t.score, correct: t.correct, answered: t.answered, players: cnt[i] };
      }),
      players: players,
      left: E.leftTiles(s),
      tiles: s.tiles.map(function (t) {
        return {
          n: t.n, c: t.c, used: t.used, by: t.by, ok: t.ok,
          kind: t.used ? t.kind : null,
          icon: t.used && t.kind === 'p' ? t.power.id : null
        };
      }),
      cur: cur
    };
  };

  FB.Engine = E;
  if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);

/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — режим Blooket: каждый играет на своём телефоне в своём темпе, игра идёт на время.
   Три игры:
   • «Золотая лихорадка» — за верный ответ открываешь один из трёх сундуков: золото, ×2, кража, обмен…
   • «Кибер-хак» — добываешь крипту и взламываешь других игроков, угадывая их пароль.
   • «Рыбалка» — за верный ответ закидываешь удочку и ловишь рыбу; счёт — общий вес улова в килограммах.
   Ведущий видит таблицу лидеров и ленту событий, игрок — свой вопрос и свой ход.
   Состояние игрока личное: телефон получает только свою часть (B.me), а общая часть (B.view) — для всех. */
(function (root) {
  'use strict';
  var FB = root.FB || (root.FB = {});
  var E = FB.Engine;
  var SQ = FB.Squads || (typeof require === 'function' ? require('./squads.js') : null);
  var LK = FB.Luck || (typeof require === 'function' ? require('./luck.js') : null);
  var B = {};

  B.GAMES = {
    gold: { id: 'gold', name: _t("Золотая лихорадка"), unit: _t("золота"), img: 'cover-gold',
      about: _t("Верный ответ — открываешь сундук: золото, удвоение, кража у соперника или обмен.") },
    hack: { id: 'hack', name: _t("Кибер-хак"), unit: _t("крипты"), img: 'cover-hack',
      about: _t("Верный ответ — добываешь крипту или взламываешь соперника, угадав его пароль.") },
    fish: { id: 'fish', name: _t("Рыбалка"), unit: _t("кг"), img: 'cover-fish',
      about: _t("Верный ответ — закидываешь удочку. Ловишь рыбу, у кого улов тяжелее — тот и победил.") }
  };
  B.ORDER = ['fish', 'hack', 'gold'];
  B.MINUTES = [3, 5, 7, 10];
  B.POOL_MAX = 60;          // вопросов в одной игре (каждый игрок проходит их в своём порядке)
  B.FRENZY_MS = 20000;      // «Клёв!»: 20 секунд все ловят вдвое больше
  B.FEED_MAX = 24;
  B.LURE_MAX = 4;
  B.WRONG_MS = 3000;     // после неверного ответа — 3 секунды на правильный ответ, потом сам следующий вопрос
  /* Бонусы как в Baamboozle: иногда после верного ответа вместо сундука (удочки) выпадает бонус.
     Золото и крипта — в 2 раза крупнее, чем очки в Baamboozle (10–50 и 100), рыба — 5–25 кг и 50 кг. */
  B.BONUS_P = { low: 0.08, mid: 0.14, high: 0.22 };
  B.BONUS_SCALE = { gold: 2, hack: 2, fish: 1 };
  B.BONUS_UNIT = { gold: 'gold', hack: 'crypto', fish: 'kg' };

  /* Пароли как в Blooket (Crypto Hack): цифры, «клавиатурные», популярные слабые пароли, смешные длинные слова.
     Плюс к ним каждый раз добавляются случайные наборы букв и цифр. Во всех предметах одинаково. */
  B.PASSWORDS = ['12345678', '123456789', '11111111', '00000000', '87654321', '13579135', '24682468', '1q2w3e4r',
    'qwerty', 'qwerty123', 'asdfghjkl', 'zxcvbnm', 'password', 'password123', 'p4ssw0rd', 'letmein', 'admin',
    'admin2025', 'welcome1', 'abc123', 'abcdefgh', 'aaaaaaaa', 'hello123', 'secret', 'supersecret', 'trustno1',
    'iloveyou', 'sunshine', 'monkey123', 'football', 'h4ck3r', 'ninja007', 'nopassword', 'pizzalover',
    'chickennugget', 'bananaboat', 'purplemonkey', 'hackerman', 'cryptoking', 'superhacker', 'ilovecats',
    'doggo2025', 'xX_gamer_Xx', 'unicorn777', 'potato42', 'cookiemonster'];
  B.randomPassword = function () {
    var abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', len = 7 + rnd(3), out = '';
    for (var i = 0; i < len; i++) out += abc[rnd(abc.length)];
    return out;
  };
  B.PASS_CHOICES = 5;   // из скольких паролей игрок выбирает свой
  B.GUESS_CHOICES = 3;  // из скольких угадывает пароль соперника

  function rnd(n) { return Math.floor(E.random() * n); }
  function rint(a, b) { return a + rnd(b - a + 1); }

  /* ---------- Сундуки ---------- */
  // [вид, число, вес]: add — +N, pct — +N%, mul — ×N, lose — −N%, none — пусто, steal — украсть %, swap — обмен, hack — взлом
  var BOXES = {
    gold: [['add', 10, 12], ['add', 20, 12], ['add', 30, 10], ['add', 40, 8], ['add', 50, 6], ['add', 100, 2],
      ['pct', 25, 5], ['pct', 50, 3], ['mul', 2, 3], ['mul', 3, 1], ['lose', 25, 4], ['lose', 50, 2],
      ['none', 0, 4], ['steal', 0, 8], ['swap', 0, 2]],
    hack: [['add', 10, 10], ['add', 25, 12], ['add', 50, 10], ['add', 75, 7], ['add', 100, 5], ['add', 250, 1],
      ['mul', 2, 3], ['mul', 3, 1], ['hack', 0, 13], ['lose', 25, 3], ['none', 0, 4]]
  };
  var STEAL_PCT = [10, 20, 25, 30, 40, 50];
  // score — сколько у игрока сейчас: пока у него 0, проценты, умножение и потери ничего бы не дали — их нет в сундуках
  B.rollBox = function (game, score, luck) {
    var pool = BOXES[game].filter(function (e) { return score > 0 || ['pct', 'mul', 'lose'].indexOf(e[0]) < 0; }), out = [];
    while (out.length < 3 && pool.length) {
      var x = LK.pick(pool, function (e) { return e[2]; }, LK.boxG, luck);
      pool.splice(pool.indexOf(x), 1);
      var it = { k: x[0], n: x[1] };
      if (it.k === 'steal') it.n = LK.pick(STEAL_PCT, function () { return 1; }, function (v) { return STEAL_PCT.indexOf(v) / (STEAL_PCT.length - 1) * 2 - 1; }, luck);
      out.push(it);
    }
    return out;
  };
  /* Подпись и картинка для содержимого сундука */
  B.label = function (game, it) {
    var g = game === 'hack';
    switch (it.k) {
      case 'add': return { t: '+' + it.n, s: g ? _t("крипты") : _t("золота"), img: g ? 'mine' : (it.n >= 100 ? 'bag' : 'gold') };
      case 'pct': return { t: '+' + it.n + '%', s: _t("к золоту"), img: 'up' };
      case 'mul': return { t: '×' + it.n, s: it.n === 2 ? _t("удвоение") : _t("утроение"), img: it.n === 2 ? 'x2' : 'x3' };
      case 'lose': return { t: '−' + it.n + '%', s: g ? _t("вирус!") : _t("потеря"), img: g ? 'virus' : 'lose' };
      case 'none': return { t: g ? _t("Сбой") : _t("Пусто"), s: g ? _t("ничего не вышло") : _t("ничего нет"), img: 'web' };
      case 'steal': return { t: _t("Кража"), s: _t("{0}% у соперника", [it.n]), img: 'ninja' };
      case 'swap': return { t: _t("Обмен"), s: _t("золотом с соперником"), img: 'swap' };
      case 'hack': return { t: _t("Взлом"), s: _t("угадай пароль соперника"), img: 'unlock' };
    }
    return { t: '?', s: '', img: 'web' };
  };

  /* ---------- Рыбалка ---------- */
  // w — вес (вероятность) для уровней наживки 0..4
  B.FISH = [
    // мусор
    { id: 'boot', name: _t("Старый ботинок"), tier: 0, min: 0, max: 0, w: [8, 6, 5, 4, 3] },
    { id: 'sneaker', name: _t("Старая кроссовка"), tier: 0, min: 0, max: 0, w: [5, 4, 3, 2, 1] },
    { id: 'can', name: _t("Консервная банка"), tier: 0, min: 0, max: 0, w: [5, 4, 3, 2, 1] },
    // обычные
    { id: 'shrimp', name: _t("Креветка"), tier: 1, min: 1, max: 3, w: [18, 14, 11, 8, 6] },
    { id: 'fish1', name: _t("Карась"), tier: 1, min: 2, max: 6, w: [20, 16, 13, 10, 8] },
    { id: 'tropic', name: _t("Тропическая рыбка"), tier: 1, min: 3, max: 8, w: [14, 13, 12, 10, 8] },
    { id: 'ice', name: _t("Льдинка"), tier: 1, min: 1, max: 2, w: [6, 5, 4, 3, 2] },
    { id: 'shell', name: _t("Ракушка"), tier: 1, min: 1, max: 3, w: [10, 8, 6, 5, 4] },
    { id: 'snail', name: _t("Улитка"), tier: 1, min: 1, max: 2, w: [8, 6, 5, 4, 3] },
    { id: 'frog', name: _t("Лягушка"), tier: 1, min: 1, max: 3, w: [8, 7, 6, 4, 3] },
    { id: 'perch', name: _t("Окунь"), tier: 1, min: 2, max: 5, w: [14, 12, 10, 8, 6] },
    { id: 'clown', name: _t("Рыба-клоун"), tier: 1, min: 2, max: 4, w: [10, 9, 8, 7, 6] },
    { id: 'coral', name: _t("Коралл"), tier: 1, min: 2, max: 6, w: [8, 7, 6, 5, 4] },
    { id: 'duck', name: _t("Утка"), tier: 1, min: 2, max: 5, w: [6, 5, 5, 4, 3] },
    // необычные
    { id: 'crab', name: _t("Краб"), tier: 2, min: 4, max: 10, w: [10, 11, 11, 10, 9] },
    { id: 'puffer', name: _t("Рыба-фугу"), tier: 2, min: 6, max: 14, w: [8, 9, 10, 10, 9] },
    { id: 'oyster', name: _t("Устрица с жемчугом"), tier: 2, min: 3, max: 9, w: [7, 8, 8, 7, 6] },
    { id: 'jelly', name: _t("Медуза"), tier: 2, min: 3, max: 10, w: [7, 8, 8, 7, 6] },
    { id: 'pike', name: _t("Щука"), tier: 2, min: 6, max: 15, w: [8, 9, 9, 8, 7] },
    { id: 'salmon', name: _t("Лосось"), tier: 2, min: 6, max: 18, w: [7, 8, 9, 8, 7] },
    { id: 'lobster', name: _t("Омар"), tier: 2, min: 5, max: 14, w: [6, 7, 8, 8, 7] },
    { id: 'angel', name: _t("Рыба-ангел"), tier: 2, min: 4, max: 12, w: [6, 7, 7, 7, 6] },
    { id: 'coin', name: _t("Старинная монета"), tier: 2, min: 5, max: 15, w: [4, 5, 6, 6, 5] },
    { id: 'amphora', name: _t("Древняя амфора"), tier: 2, min: 8, max: 20, w: [3, 4, 5, 5, 5] },
    // редкие
    { id: 'squid', name: _t("Кальмар"), tier: 3, min: 10, max: 25, w: [5, 7, 9, 10, 11] },
    { id: 'octopus', name: _t("Осьминог"), tier: 3, min: 15, max: 35, w: [4, 6, 8, 9, 10] },
    { id: 'turtle', name: _t("Черепаха"), tier: 3, min: 20, max: 45, w: [3, 4, 6, 8, 9] },
    { id: 'goldfish', name: _t("Золотая рыбка"), tier: 3, min: 15, max: 40, w: [2, 3, 4, 5, 6] },
    { id: 'catfish', name: _t("Сом"), tier: 3, min: 20, max: 50, w: [3, 4, 6, 7, 8] },
    { id: 'otter', name: _t("Выдра"), tier: 3, min: 15, max: 35, w: [3, 4, 5, 6, 7] },
    { id: 'beaver', name: _t("Бобр"), tier: 3, min: 15, max: 30, w: [3, 4, 5, 6, 6] },
    { id: 'penguin', name: _t("Пингвин"), tier: 3, min: 20, max: 40, w: [2, 3, 5, 6, 7] },
    { id: 'anchor', name: _t("Ржавый якорь"), tier: 3, min: 30, max: 60, w: [2, 3, 4, 4, 4] },
    { id: 'tuna', name: _t("Тунец"), tier: 3, min: 30, max: 70, w: [2, 3, 4, 6, 7] },
    // эпические
    { id: 'dolphin', name: _t("Дельфин"), tier: 4, min: 40, max: 80, w: [1.5, 2.5, 4, 5, 7] },
    { id: 'shark', name: _t("Акула"), tier: 4, min: 60, max: 120, w: [1, 2, 3, 4, 6] },
    { id: 'seal', name: _t("Тюлень"), tier: 4, min: 50, max: 120, w: [1, 2, 3, 4, 5] },
    { id: 'croc', name: _t("Крокодил"), tier: 4, min: 80, max: 180, w: [0.8, 1.5, 2.5, 3.5, 4.5] },
    { id: 'wshark', name: _t("Белая акула"), tier: 4, min: 100, max: 200, w: [0.6, 1, 2, 3, 4] },
    { id: 'gem', name: _t("Морской алмаз"), tier: 4, min: 60, max: 150, w: [0.5, 1, 1.5, 2.5, 3] },
    // легендарные
    { id: 'whale', name: _t("Кит"), tier: 5, min: 150, max: 300, w: [0.3, 0.5, 1, 1.5, 2.5] },
    { id: 'orca', name: _t("Косатка"), tier: 5, min: 200, max: 400, w: [0.2, 0.4, 0.8, 1.2, 2] },
    { id: 'nessie', name: _t("Лох-несское чудовище"), tier: 5, min: 300, max: 600, w: [0.1, 0.2, 0.5, 0.9, 1.5] },
    { id: 'crown', name: _t("Корона морского царя"), tier: 5, min: 300, max: 700, w: [0.05, 0.1, 0.25, 0.5, 0.9] },
    { id: 'kraken', name: _t("Кракен"), tier: 5, min: 400, max: 800, w: [0.08, 0.15, 0.4, 0.8, 1.3] },
    { id: 'dragon', name: _t("Морской дракон"), tier: 5, min: 500, max: 900, w: [0.05, 0.1, 0.3, 0.6, 1] },
    { id: 'trident', name: _t("Трезубец Посейдона"), tier: 5, min: 600, max: 1000, w: [0.03, 0.08, 0.2, 0.4, 0.8] },
    // мифические монстры — самые редкие и самые тяжёлые
    { id: 'ammonite', name: _t("Гигантский аммонит"), tier: 6, min: 700, max: 1200, w: [0.06, 0.12, 0.3, 0.55, 0.9] },
    { id: 'dunkle', name: _t("Дунклеостей"), tier: 6, min: 800, max: 1400, w: [0.05, 0.11, 0.28, 0.5, 0.8] },
    { id: 'plesio', name: _t("Плезиозавр"), tier: 6, min: 900, max: 1600, w: [0.05, 0.1, 0.25, 0.45, 0.75] },
    { id: 'megalodon', name: _t("Мегалодон"), tier: 6, min: 1000, max: 1800, w: [0.04, 0.09, 0.22, 0.42, 0.7] },
    { id: 'mosasaur', name: _t("Мозазавр"), tier: 6, min: 1100, max: 2000, w: [0.04, 0.08, 0.2, 0.38, 0.65] },
    { id: 'serpent', name: _t("Морской змей"), tier: 6, min: 1200, max: 2200, w: [0.035, 0.07, 0.18, 0.34, 0.6] },
    { id: 'hydra', name: _t("Гидра"), tier: 6, min: 1400, max: 2500, w: [0.03, 0.06, 0.15, 0.3, 0.5] },
    { id: 'akraken', name: _t("Мифический кракен"), tier: 6, min: 1600, max: 3000, w: [0.025, 0.05, 0.12, 0.25, 0.42] },
    { id: 'leviathan', name: _t("Левиафан"), tier: 6, min: 2000, max: 4000, w: [0.02, 0.04, 0.1, 0.2, 0.35] },
    { id: 'jormun', name: _t("Ёрмунганд — мировой змей"), tier: 6, min: 3000, max: 5000, w: [0.01, 0.02, 0.05, 0.1, 0.18] },
    // особые (их доля — как раньше: уловов стало больше, поэтому вес вырос)
    { id: 'worm', name: _t("Наживка"), special: 'lure', w: [13, 11, 9, 7, 0] },
    { id: 'frenzy', name: _t("Клёв!"), special: 'frenzy', w: [7, 7, 7, 7, 7] }
  ];
  B.FISH.filter(f=>f.tier===6).forEach(f=>{ E.MONSTER_AVATARS.push('myth_'+f.id); E.AVATAR_NAMES['myth_'+f.id]=f.name; });
  B.FISH_BY = {};
  B.FISH.forEach(function (f) { B.FISH_BY[f.id] = f; });
  B.TIERS = [_t("мусор"), _t("обычная"), _t("необычная"), _t("редкая"), _t("эпическая"), _t("легендарная"), _t("мифическая")];
  B.rollFish = function (lure, luck) {
    var L = Math.max(0, Math.min(B.LURE_MAX, lure | 0));
    return LK.pick(B.FISH, function (f) { return f.w[L]; }, LK.fishG, luck);
  };

  /* ---------- Создание ---------- */
  function makePool(topicKeys) {
    var n = Math.min(B.POOL_MAX, E.availableCount(topicKeys || []));
    return E.pickQuestions(topicKeys || [], Math.max(1, n)).map(function (x) {
      return { text: x.text, d: x.d, topic: x.topic, opts: x.opts.slice() }; // верный ответ — opts[0]
    });
  }
  B.create = function (cfg, now) {
    now = now || Date.now();
    var game = B.ORDER.includes(cfg.game) ? cfg.game : 'gold';
    var minutes = B.MINUTES.indexOf(cfg.minutes | 0) >= 0 ? cfg.minutes | 0 : 7;
    return {
      kind: 'blooket', mode: 'blooket', game: game, id: Math.random().toString(36).slice(2, 10), v: 1, created: now,
      code: cfg.code || null,
      cfg: {
        topicKeys: (cfg.topicKeys || []).slice(), minutes: minutes, game: game,
        title: cfg.title || _t("Викторина"), subtitle: cfg.subtitle || '', theme: cfg.theme || 'violet', winVideo: cfg.winVideo || '',
        bonus: bonusCfg(cfg.powerups), teams: SQ.cfg(cfg.squads)
      },
      pool: makePool(cfg.topicKeys), phase: 'lobby', start: null, ends: null, frenzy: 0,
      players: {}, feed: [], fn: 0, squads: {}, sqn: 0
    };
  };

  function bonusCfg(p) {
    return { on: false, freq: 'mid', ids: [] }; // в Blooket бонусов нет
  }
  function list(s) { return Object.keys(s.players).map(function (k) { return s.players[k]; }); }
  B.ranking = function (s) {
    return list(s).sort(function (a, b) { return b.score - a.score || (a.joined || 0) - (b.joined || 0); })
      .map(function (p, i, arr) {
        var place = i + 1;
        if (i > 0 && arr[i - 1].score === p.score) place = arr[i - 1]._place;
        p._place = place;
        return p;
      });
  };
  function who(p) { return { name: p.name, av: p.av }; }
  function feed(s, now, e) {
    s.fn++;
    e.n = s.fn; e.t = now;
    s.feed.push(e);
    if (s.feed.length > B.FEED_MAX) s.feed.splice(0, s.feed.length - B.FEED_MAX);
  }
  function alert(p, text, mood) {
    p.an = (p.an || 0) + 1;
    p.alerts = (p.alerts || []).concat([{ n: p.an, txt: text, mood: mood }]).slice(-3);
    p.pv++;
  }
  function setSt(p, st) { p.st = st; p.step++; p.pv++; }
  // n разных паролей: один — случайный набор букв и цифр, остальные — из готового списка
  function passwords(s, n, except) {
    var list = E.shuffle(B.PASSWORDS.filter(function (w) { return w !== except; })).slice(0, Math.max(0, n - 1));
    return E.shuffle(list.concat([B.randomPassword()])).slice(0, n);
  }

  function nextQ(s, p) {
    if (!p.order || !p.order.length) p.order = E.shuffle(s.pool.map(function (x, i) { return i; }));
    var qi = p.order.shift();
    p.q = { i: qi, perm: E.shuffle([0, 1, 2, 3]) };
    p.box = null; p.res = null; p.guess = null;
    setSt(p, 'q');
  }
  function enter(s, p) {
    // игрок начинает играть: в «Кибер-хаке» сначала выбирает пароль
    if (s.game === 'hack' && !p.pass) { p.passOpts = passwords(s, B.PASS_CHOICES); setSt(p, 'pass'); }
    else nextQ(s, p);
  }

  /* Кошелёк: в командном режиме — общий счёт команды, иначе — счёт игрока.
     p.score в командном режиме — личный вклад игрока (может быть и минусом). */
  function wal(s, p) { return (SQ.on(s) && SQ.of(s, p)) || p; }
  function addW(w, d) { var b = w.score; w.score = Math.max(0, w.score + d); return w.score - b; }
  function gain(s, p, d) { var w = wal(s, p), real = addW(w, d); if (w !== p) p.score += real; return real; }
  function addScore(p, d) { p.score = Math.max(0, p.score + d); }
  function isTeam(w) { return !!(w && w.mem); }
  function whoW(s, w) { if (!isTeam(w)) return who(w); var f = s.players[w.mem[0]]; return { name: w.name, av: f ? f.av : null, team: true }; }
  function alertW(s, w, text, mood, touched) {
    (isTeam(w) ? w.mem : [w.id]).forEach(function (id) { var o = s.players[id]; if (o) { alert(o, text, mood); touched.push(id); } });
  }
  /* Соперники: в командном режиме — другие команды, иначе — другие игроки */
  function shielded(s, w) { // щит от админа: у игрока или у кого-то в его команде
    if (!s.shield || !w) return false;
    return isTeam(w) ? w.mem.some(function (id) { return !!s.shield[id]; }) : !!s.shield[w.id];
  }
  function rivals(s, p) {
    if (!SQ.on(s)) return others(s, p).filter(function (o) { return !shielded(s, o); });
    return SQ.list(s).filter(function (t) { return t.id !== p.tid && t.mem.length && !shielded(s, t); });
  }
  function rival(s, p, id) {
    var r = SQ.on(s) ? (s.squads || {})[id] : s.players[id];
    if (!r || r === p || (SQ.on(s) && r.id === p.tid) || (isTeam(r) && !r.mem.length) || shielded(s, r)) return null;
    return r;
  }
  /* Админ (FB.Luck): очки, щит, монстр */
  B.adminInfo = function (s, pid) {
    if(!pid&&B.GAMES[s.game].arcade)return {fish:false,unit:'очк.'};
    if (!pid) return { fish: s.game === 'fish', unit: s.game === 'fish' ? _t("кг") : s.game === 'hack' ? _t("крипты") : _t("золота") };
    var p = s.players[pid];
    return { score: p ? wal(s, p).score : 0 };
  };
  B.admin = function (s, pid, a, l, now) {
    var p = s.players[pid];
    if (!p || s.phase === 'end') return false;
    if (a === 'pts') {
      var w = wal(s, p), d = l === -1 ? -Math.floor(w.score / 2) : l === 0 ? -w.score : (l === 100 || l === 1000 ? l : 0);
      if (!d) return l === 0 || l === -1;
      gain(s, p, d);
      return true;
    }
    if (a === 'shield') { s.shield = s.shield || {}; if (l) s.shield[pid] = 1; else delete s.shield[pid]; return true; }
    if (a === 'monster') { if (s.game !== 'fish') return false; s.monster = s.monster || {}; s.monster[pid] = Math.min(5, (s.monster[pid] | 0) + 1); return true; }
    return false;
  };

  /* Содержимое сундука сразу (без выбора соперника) */
  function applyBox(s, p, it, now, ev) {
    var d = 0, base = wal(s, p).score;
    if (it.k === 'add') d = it.n;
    else if (it.k === 'pct') d = Math.round(base * it.n / 100);
    else if (it.k === 'mul') d = base * (it.n - 1);
    else if (it.k === 'lose') d = -Math.round(base * it.n / 100);
    d = gain(s, p, d);
    p.res = { k: it.k, n: it.n, delta: d };
    if ((it.k === 'mul' && it.n === 3 && d > 0) || (it.k === 'add' && it.n >= 100)) {
      feed(s, now, { k: 'big', a: who(p), img: B.label(s.game, it).img, txt: (it.k === 'mul' ? _t("утроение: ") : '') + '+' + d + ' ' + B.GAMES[s.game].unit });
      ev.push({ type: 'bbig' });
    }
    setSt(p, 'reveal');
  }
  function others(s, p) { return list(s).filter(function (o) { return o.id !== p.id; }); }

  /* ---------- Бонус ---------- */
  function rollBonus(s, p, now, ev, touched) {
    var bc = s.cfg.bonus;
    if (!bc || !bc.on || !others(s, p).length || E.random() >= (B.BONUS_P[bc.freq] || B.BONUS_P.mid)) return false;
    var all = list(s), box = E.makePower(E.usefulPowers(bc.ids, all, all.indexOf(p)), B.BONUS_SCALE[s.game]);
    if (!box) return false;
    p.bonus = { id: box.id, amt: box.amt, eff: null };
    if (E.POWER[box.id].target) setSt(p, 'btarget');
    else applyBonus(s, p, null, now, ev, touched);
    return true;
  }
  function applyBonus(s, p, t, now, ev, touched) {
    var T = list(s), me = T.indexOf(p), ti = t ? T.indexOf(t) : null, b = p.bonus, unit = B.BONUS_UNIT[s.game];
    var e = E.powerOn(T, me, { id: b.id, amt: b.amt }, ti, B.BONUS_SCALE[s.game]);
    var text = E.powerSay(b.id, b.amt, unit, t ? t.name : null, true);
    b.eff = { d: e.delta[me], after: p.score, text: text, who: t ? who(t) : null };
    T.forEach(function (o, i) {
      var d = e.delta[i];
      if (o === p || !d) return;
      alert(o, _t("Бонус у игрока {0}: {1} У тебя {2}.", [p.name, text, (d > 0 ? '+' : '−') + Math.abs(d)]), d > 0 ? 1 : -1);
      touched.push(o.id);
    });
    feed(s, now, { k: 'bonus', a: who(p), b: t ? who(t) : null, pw: b.id, txt: text });
    ev.push({ type: 'bbonus', id: b.id });
    setSt(p, 'breveal');
  }

  const modes = {
    orbit:['Космическая гонка','Три верных подряд дают гиперразгон. Копи топливо или ставь помехи лидеру.','Разгон|Топливо|Помеха'],
    realm:['Империя','Шахты приносят доход. Стены защищают земли от захвата.','Шахта|Стены|Захват'],
    lava:['Пол — это лава','Лава растёт каждые 10 секунд. Выше прыгай или запасай страховку. Последний на платформе побеждает.','Прыжок|Страховка|Рывок'],
    ghost:['Охота на призраков','Класс копит свет. Призрак мешает охотникам и побеждает, если продержится до конца.','Свет|Оберег|Снять лёд'],
    ice:['Ледяная арена','Каждые 12 секунд лёд тает. Восстанавливай его и замораживай соперников. Останься последним.','Ремонт|Заморозка|Щит'],
    drift:['Турбо-дрифт','Улучшай мотор и сцепление. Нитро тратит заряд, а шины спасают при ошибке.','Нитро|Мотор|Шины'],
    king:['Король горы','Поднимайся по этажам. Каждая секунда на вершине приносит очки.','Подъём|Толчок|Щит'],
    chaos:['Хаос','Каждые 20 секунд новое правило. Копи очки, защищайся от обмена или рискуй серией.','Очки|Щит|Комбо'],
    plague:['Зомби-апокалипсис','Заражённые распространяют вирус, остальные строят убежище. Три дозы лекарства исцеляют.','Строить|Иммунитет|Лекарство'],
    titan:['Битва с боссом','Три фазы. Вместе одолейте дракона, пока он не разрушил кристалл. Выбирай роль каждый ход.','Маг|Защитник|Лекарь']
  };
  const rules=['Двойные очки','Зеркальные кнопки','Минус вариант','Спринт ×3','Лидер заморожен','Обмен местами'];
  function fresh(){return {level:0,fuel:2,guard:0,chain:0,life:5,slow:0,cure:0,dark:false,out:false,msg:''}}
  function active(s){return list(s).filter(x=>SQ.ready(s,x)&&x.arc&&!x.arc.out)}
  function beginArc(s){
    list(s).forEach(p=>p.arc=fresh());
    let a=active(s),n=Math.max(1,a.length);
    s.ar={sec:0,rule:0,hp:n*120,max:n*120,core:100,ward:0,light:0,goal:Math.max(1,n-1)*70,base:40,outcome:''};
    if(n>1&&['ghost','plague'].includes(s.game)){
      const count=Math.max(1,Math.round(n/(s.game==='ghost'?8:5)));
      E.shuffle(a.slice()).slice(0,count).forEach(p=>p.arc.dark=true);
      s.ar.goal=(n-count)*70;
    }
  }
  function statusArc(s,p){
    let h=s.ar,g=s.game,x=p&&p.arc;
    if(!h)return '';
    if(h.outcome)return h.outcome;
    let stage=3-Math.ceil(h.hp/h.max*3)+1;
    let info={orbit:'Гиперразгон за серию из 3',realm:'Доход каждые 5 с',lava:'Лава · уровень '+Math.floor(h.sec/10),ice:'Лёд · волна '+Math.floor(h.sec/12),ghost:'Свет '+h.light+' / '+h.goal,drift:'Гонка на дистанцию',king:'Вершина +5 в секунду',chaos:rules[h.rule]+' · '+(20-h.sec%20)+' с',plague:'Убежище '+Math.floor(h.base)+'%',titan:'Фаза '+Math.min(3,stage)+' · Дракон '+h.hp+' · Кристалл '+h.core+'%'}[g];
    if(!x)return info;
    if(x.out)return 'Ты выбыл · наблюдай за игрой';
    return info+' · '+({orbit:'Топливо '+x.fuel+' · серия '+x.chain,realm:'Шахты '+x.level,lava:'Высота '+x.life,ice:'Прочность '+x.life,ghost:x.dark?'Призрак':'Охотник',drift:'Мотор '+x.level+' · шины '+x.guard+' · заряд '+x.fuel,king:'Этаж '+x.level,chaos:'Серия '+x.chain,plague:(x.dark?'Зомби':'Выживший')+' · доз '+x.cure,titan:'Барьер '+h.ward}[g])+(x.guard&&g!='drift'?' · защита '+x.guard:'');
  }
  function checkArc(s,now){
    let h=s.ar,g=s.game,a=active(s),end=now>=s.ends;
    if(!h||h.outcome)return;
    if(g==='titan')h.outcome=h.hp<=0?'Класс победил дракона!':h.core<=0||end?'Дракон устоял':'';
    if(g==='ghost')h.outcome=h.light>=h.goal?'Охотники поймали призрака!':end?'Призрак ускользнул':'';
    if(g==='plague')h.outcome=h.base>=100?'Убежище построено!':h.base<=0?'Вирус победил':end?(h.base>=50?'Выжившие удержались':'Вирус победил'):'';
    if(['lava','ice'].includes(g)&&a.length<2&&(list(s).length>1||!a.length)){
      h.outcome=a.length?'Последний на арене · '+a[0].name:'Арена опустела';
      if(a.length)gain(s,a[0],1+list(s).reduce((n,p)=>n+Math.abs(p.score),0));
    }
  }
  function hit(x,n){if(x.guard)x.guard--;else x.life-=n;if(x.life<=0)x.out=true}
  function clockArc(s,now){
    let h=s.ar,g=s.game;
    while(h.sec<Math.floor((Math.min(now,s.ends)-s.start)/1000)&&!h.outcome){
      let t=++h.sec,a=active(s),best=a.slice().sort((a,b)=>b.score-a.score);
      if(g==='king'){let top=Math.max(0,...a.map(p=>p.arc.level));if(top)a.filter(p=>p.arc.level===top).forEach(p=>gain(s,p,5))}
      if(g==='realm'&&t%5===0)a.forEach(p=>gain(s,p,2*p.arc.level));
      if((g==='ice'&&t%12===0)||(g==='lava'&&t%10===0))a.forEach(p=>hit(p.arc,1+Math.floor(t/75)));
      if(g==='titan'&&t%8===0){let loss=13-2*Math.ceil(3*h.hp/h.max);h.core=Math.max(0,h.core-Math.max(0,loss-h.ward));h.ward=Math.max(0,h.ward-loss)}
      if(g==='plague'&&t%10===0)h.base=Math.max(0,h.base-3);
      if(g==='chaos'&&t%20===0){
        h.rule=(h.rule+1+rnd(5))%6;
        let lead=best[0],last=best[best.length-1];
        if(lead&&h.rule===4)lead.arc.slow=t+4;
        if(lead&&h.rule===5&&lead.arc.guard){lead.arc.guard--;continue}
        if(lead&&last!==lead&&h.rule===5&&!lead.arc.guard&&wal(s,lead)!==wal(s,last)){
          let n=Math.max(0,lead.score-last.score);gain(s,last,-gain(s,lead,-n));
        }
      }
      checkArc(s,s.start+t*1000);
    }
  }
  function playArc(s,p,i,now,target){
    let g=s.game,h=s.ar,x=p.arc,a=active(s),pts=10;
    let others=a.filter(q=>q!==p&&q.online!==false&&wal(s,q)!==wal(s,p)).sort((a,b)=>g==='king'?b.arc.level-a.arc.level:b.score-a.score);
    let q=others.find(o=>o.id===target)||others[0],y=q&&q.arc;
    let hitTime=(now-p.charge)%1200,perfect=hitTime>=420&&hitTime<780;
    function affect(z,fn){if(z){if(z.guard)z.guard--;else fn(z)}}
    switch(g){
      case 'orbit':
        pts=[x.fuel?26:10,13,14][i]+(x.chain%3===0?40:0);
        if(i===0&&x.fuel)x.fuel--;if(i===1)x.fuel+=3;if(i===2&&y&&(!y.slow||h.sec>=y.slow+3))y.slow=h.sec+3;break;
      case 'realm':
        if(!i)x.level++;if(i===1)x.guard+=2;if(i===2){pts=16;affect(y,()=>{pts-=gain(s,q,-18)})}break;
      case 'lava':
        x.life+=i===0?2:1;if(i===1)x.guard++;pts=[16,10,32][i];break;
      case 'ice':
        if(!i)x.life+=2;if(i===1&&y&&(!y.safe||y.safe<=h.sec)){y.safe=h.sec+4;if(!y.guard)y.slow=h.sec+2;hit(y,1)}if(i===2)x.guard+=2;pts=10+i*4;break;
      case 'drift':
        pts=15+4*x.level;
        if(!i&&x.fuel){pts+=35;x.fuel--}if(i===1){x.level++;x.fuel++}if(i===2){x.guard+=2;x.fuel+=2}break;
      case 'king':
        x.level+=i?1:3;if(i===1)affect(y,z=>z.level=Math.max(0,z.level-3));if(i===2)x.guard++;break;
      case 'chaos':
        if(i===1)x.guard++;
        pts=[20,12,Math.min(70,x.chain*8)][i]*[2,1,1,3,1,1][h.rule];break;
      case 'ghost':
        if(x.dark){
          let v=a.filter(z=>!z.arc.dark);
          if(i===0)h.light=Math.max(0,h.light-6);
          if(i===1&&v.length)affect(v[rnd(v.length)].arc,z=>z.slow=h.sec+4);
          if(i===2)v.forEach(z=>z.arc.guard=0);
        }else{
          h.light+=[12,7,6][i];if(i===1)x.guard++;if(i===2)a.forEach(z=>z.arc.slow=0)
        }break;
      case 'plague': {
        const size=Math.max(1,Math.ceil(a.length/6)), old=h.base;
        if(i===2){if(++x.cure>=3){x.dark=false;x.cure=0;x.guard++;h.base+=5}}
        else if(x.dark){
          if(!i)h.base-=5;else{let v=a.find(z=>!z.arc.dark);if(v)affect(v.arc,z=>z.dark=true);else h.base-=4}
        }else if(i===0)h.base+=6;else{x.guard++;h.base+=2}
        h.base=Math.min(100,Math.max(0,old+(h.base-old)/size));break;}
      case 'titan':
        h.hp=Math.max(0,h.hp-[15,6,4][i]);if(i===1)h.ward=Math.min(40,h.ward+9);if(i===2)h.core=Math.min(100,h.core+12);pts=[15,12,12][i];break;
    }
    if(perfect)pts+=8;
    gain(s,p,pts);x.msg='+'+pts+(perfect?' • Точно!':'');
    feed(s,now,{k:'big',a:who(p),img:'x2',txt:x.msg+' · '+p.skills[i]});
  }
  B.act = function (s, a, now) {
    now = now || Date.now();
    var ev = [], touched = [];
    function fingerprint(q){return JSON.stringify([q.arc,q.score,q.st,s.ar?.rule]);}
    let before=s.ar?new Map(list(s).map(q=>[q,fingerprint(q)])):null;
    var ok = (function () {
      var p = a.pid ? s.players[a.pid] : null;
      // ход игрока принимается, только если он относится к текущему шагу (повторно отправленные сообщения не срабатывают дважды)
      function mine(st) {
        if (!p || s.phase !== 'play' || p.st !== st) return false;
        if (a.step != null && Number(a.step) !== p.step) return false;
        touched.push(p.id);
        return true;
      }
      switch (a.type) {
        case 'join': {
          var avatar = E.joinAvatar(s, a); if (!avatar) return false;
          var name = E.cleanName(a.name, 20);
          if (!a.pid || !name) return false;
          var isNew = !p;
          if (!p) p = s.players[a.pid] = { id: a.pid, joined: now, score: 0, right: 0, wrong: 0, step: 0, pv: 0, st: 'wait', lure: 0, alerts: [], an: 0 };
          if (isNew && a.iphone === true) { p.baseLuck = 2; LK.set(s, p.id, 2); }
          p.name = isNew ? name : p.name;
          p.av = avatar;
          p.online = true; p.last = now; p.pv++;
          if(isNew && s.ar)p.arc=fresh();
          if (isNew && s.phase === 'play' && SQ.ready(s, p)) enter(s, p);
          if (isNew) ev.push({ type: 'join', name: name });
          touched.push(p.id);
          return true;
        }
        case 'kick':
          if (!p) return false;
          LK.forget(s,a.pid); delete s.players[a.pid];
          SQ.drop(s, a.pid);
          return true;
        case 'tmake':
        case 'tjoin': {
          if (!p) return false;
          var why = a.type === 'tmake' ? SQ.make(s, p, a.name, now) : SQ.join(s, p, a.tid);
          if (why) { a.why = why; touched.push(p.id); return false; }
          p.pv++; touched.push(p.id);
          if (s.phase === 'play' && p.st === 'wait') enter(s, p);
          ev.push({ type: 'tjoin' });
          return true;
        }
        case 'tdel':
          if (s.phase !== 'lobby' || !SQ.disband(s, a.tid)) return false;
          list(s).forEach(function (pl) { pl.pv++; touched.push(pl.id); });
          return true;
        case 'online':
          if (!p) return false;
          p.last = now;
          if (p.online === !!a.on) return false;
          p.online = !!a.on;
          return true;
        case 'start':
          if (s.phase !== 'lobby' || !list(s).length) return false;
          s.phase = 'play'; s.start = now; s.ends = now + s.cfg.minutes * 60000;
          list(s).forEach(function (pl) { if (SQ.ready(s, pl)) enter(s, pl); else setSt(pl, 'wait'); touched.push(pl.id); });
          if(modes[s.game])beginArc(s);
          ev.push({ type: 'bstart' });
          return true;
        case 'tick': {
          if (s.phase !== 'play') return false;
          const oldSec=s.ar?.sec;if(s.ar)clockArc(s,now);
          if (now >= s.ends || s.ar?.outcome) { finish(s, ev, touched); return true; }
          var moved = !!s.ar&&oldSec!==s.ar.sec;
          list(s).forEach(function (pl) {
            if (pl.st === 'wrong' && now >= (pl.until || 0)) { nextQ(s, pl); touched.push(pl.id); moved = true; }
          });
          return moved;
        }
        case 'addtime':
          if (s.phase !== 'play') return false;
          s.ends = Math.max(s.ends, now) + 60000;
          return true;
        case 'end':
          if (s.phase === 'end') return false;
          finish(s, ev, touched);
          return true;
        case 'restart': {
          LK.newRound(s);
          delete s.ar;
          s.pool = makePool(s.cfg.topicKeys);
          s.id = Math.random().toString(36).slice(2, 10);
          s.phase = 'lobby'; s.start = null; s.ends = null; s.frenzy = 0; s.feed = [];
          SQ.reset(s); // команды остаются, счёт — с нуля
          list(s).forEach(function (pl) {
            pl.score = 0; pl.right = 0; pl.wrong = 0; pl.lure = 0; pl.order = null; pl.q = null; pl.box = null; pl.res = null;
            pl.guess = null; pl.pass = null; pl.passOpts = null; pl.repass = null; pl.alerts = []; pl.bonus = null;
            setSt(pl, 'wait'); touched.push(pl.id);
          });
          ev.push({ type: 'restart' });
          return true;
        }

        /* ---- ходы игрока ---- */
        case 'setpass': {
          if (!p || s.phase !== 'play') return false;
          var w = String(a.word || '');
          if (p.st === 'pass' && p.passOpts && p.passOpts.indexOf(w) >= 0) {
            if (a.step != null && Number(a.step) !== p.step) return false;
            p.pass = w; p.passOpts = null; touched.push(p.id);
            nextQ(s, p);
            return true;
          }
          if (p.repass && p.repass.indexOf(w) >= 0) { // смена пароля после взлома — в любой момент
            p.pass = w; p.repass = null; p.pv++; touched.push(p.id);
            return true;
          }
          return false;
        }
        case 'answer': {
          if (!mine('q')) return false;
          var o = a.opt | 0;
          if (o < 0 || o > 3) return false;
          var right = p.q.perm[o] === 0;
          if(s.ar){
            let x=p.arc;
            if(x.out||x.slow>s.ar.sec||now>=s.ends||a.step==null||!Number.isInteger(a.opt))return false;
            if(right){
              p.right++;x.chain++;
              let opts=x.dark&&s.game==='ghost'?'Туман|Заморозка|Снять обереги':x.dark&&s.game==='plague'?'Вирус|Заразить|Лекарство':modes[s.game][2];
              p.charge=now;p.skills=opts.split('|');setSt(p,'skill');ev.push({type:'bright'});return true;
            }
            x.chain=0;
            if(s.game==='lava'||s.game==='ice')hit(x,1);
            if(s.game==='drift') {if(x.guard)x.guard--;else gain(s,p,-15)}
            if(s.game==='king')x.level=Math.max(0,x.level-2);
          }
          if (right) {
            p.right++;
            if (rollBonus(s, p, now, ev, touched)) { ev.push({ type: 'bright' }); return true; }
            if (s.game === 'fish') setSt(p, 'cast');
            else { p.box = { items: B.rollBox(s.game, wal(s, p).score, LK.of(s, p.id)), pick: null }; setSt(p, 'chest'); }
            ev.push({ type: 'bright' });
          } else {
            p.wrong++;
            p.res = { k: 'wrong', opt: o };
            p.until = now + B.WRONG_MS;
            setSt(p, 'wrong');
          }
          return true;
        }
        case 'next':
          if (!p || s.phase !== 'play' || ['reveal', 'catch', 'breveal'].indexOf(p.st) < 0) return false; // после ошибки — только по таймеру
          if (a.step != null && Number(a.step) !== p.step) return false;
          touched.push(p.id);
          nextQ(s, p);
          return true;
        case 'pick': {
          if(s.ar){
            if(!mine('skill')||a.step==null||!Number.isInteger(a.i)||a.i<0||a.i>2||p.arc.out||now>=s.ends||p.arc.slow>s.ar.sec)return false;
            playArc(s,p,a.i,now,a.target);nextQ(s,p);return true;
          }
          if (!mine('chest')) return false;
          var i = a.i | 0;
          if (i < 0 || i > 2) return false;
          p.box.pick = i;
          var it = p.box.items[i];
          if (it.k === 'steal' || it.k === 'swap' || it.k === 'hack') {
            if (!rivals(s, p).length) { p.res = { k: 'alone', n: it.n, delta: 0 }; setSt(p, 'reveal'); return true; }
            setSt(p, 'target');
            return true;
          }
          applyBox(s, p, it, now, ev);
          return true;
        }
        case 'target': {
          if (!mine('target')) return false;
          var t = rival(s, p, a.target), item = p.box.items[p.box.pick], team = isTeam(t);
          if (!t) return false;
          var unit = B.GAMES[s.game].unit;
          if (item.k === 'steal') {
            var amt = -addW(t, -Math.round(t.score * item.n / 100));
            gain(s, p, amt);
            p.res = { k: 'steal', n: item.n, delta: amt, who: whoW(s, t) };
            if (amt > 0) {
              alertW(s, t, team ? _t("{0} крадёт у вашей команды {1} {2}!", [p.name, amt, unit]) : _t("{0} крадёт у тебя {1} золота!", [p.name, amt]), -1, touched);
              feed(s, now, { k: 'steal', a: who(p), b: whoW(s, t), img: 'ninja', txt: _t("кража {0} {1}", [amt, unit]) });
              ev.push({ type: 'bsteal' });
            }
            setSt(p, 'reveal');
          } else if (item.k === 'swap') {
            var w = wal(s, p), mineScore = w.score;
            w.score = t.score; t.score = mineScore;
            if (w !== p) p.score += w.score - mineScore;
            p.res = { k: 'swap', delta: w.score - mineScore, who: whoW(s, t) };
            alertW(s, t, team ? _t("{0} меняется с вашей командой счётом! Теперь у команды {1}.", [p.name, t.score]) : _t("{0} меняется с тобой золотом! Теперь у тебя {1}.", [p.name, t.score]), t.score >= mineScore ? 1 : -1, touched);
            feed(s, now, { k: 'swap', a: who(p), b: whoW(s, t), img: 'swap', txt: team ? _t("обмен счётом команд") : _t("обмен золотом") });
            ev.push({ type: 'bswap' });
            setSt(p, 'reveal');
          } else if (item.k === 'hack') {
            // в командном режиме взламываем случайного игрока команды-соперника, а крипту забираем у всей команды
            var vic = team ? s.players[E.shuffle(t.mem.slice())[0]] : t;
            if (!vic) return false;
            var real = vic.pass || passwords(s, 1)[0];
            p.guess = { id: vic.id, tid: team ? t.id : null, opts: E.shuffle([real].concat(passwords(s, B.GUESS_CHOICES - 1, real))) };
            setSt(p, 'guess');
          }
          return true;
        }
        case 'bt': {
          if (!mine('btarget') || !p.bonus) return false;
          var bt = s.players[a.target];
          if (!bt || bt.id === p.id) return false;
          applyBonus(s, p, bt, now, ev, touched);
          return true;
        }
        case 'guess': {
          if (!mine('guess')) return false;
          var tg = s.players[p.guess.id], word = String(a.word || '');
          if (p.guess.opts.indexOf(word) < 0) return false;
          var vw = p.guess.tid ? (s.squads || {})[p.guess.tid] : tg, tm = isTeam(vw);
          if (!tg || !vw || (tm && vw.id === p.tid)) { p.res = { k: 'alone', delta: 0 }; setSt(p, 'reveal'); return true; }
          if (word === tg.pass) {
            var pct = rint(10, 40), got = -addW(vw, -Math.round(vw.score * pct / 100));
            gain(s, p, got);
            p.res = { k: 'hackok', n: pct, delta: got, who: whoW(s, vw), word: word };
            tg.repass = passwords(s, B.PASS_CHOICES, tg.pass);
            alert(tg, got > 0 ? (tm ? _t("{0} взламывает тебя и крадёт у команды {1} крипты! Смени пароль.", [p.name, got]) : _t("{0} взламывает тебя и крадёт {1} крипты! Смени пароль.", [p.name, got])) : _t("{0} узнаёт твой пароль! Смени его, пока не поздно.", [p.name]), -1);
            if (tm && got > 0) vw.mem.forEach(function (id) { var o = s.players[id]; if (o && o !== tg) { alert(o, _t("{0} взламывает {1} и крадёт у команды {2} крипты!", [p.name, tg.name, got]), -1); touched.push(id); } });
            if (got > 0) {
              feed(s, now, { k: 'hack', a: who(p), b: whoW(s, vw), img: 'unlock', txt: _t("взлом: {0} крипты", [got]) });
              ev.push({ type: 'bsteal' });
            }
          } else {
            p.res = { k: 'hackfail', delta: 0, who: whoW(s, vw), word: word };
            alert(tg, _t("{0} пытается тебя взломать, но не угадывает пароль.", [p.name]), 1);
            ev.push({ type: 'bfail' });
          }
          touched.push(tg.id);
          setSt(p, 'reveal');
          return true;
        }
        case 'cast': {
          if (!mine('cast')) return false;
          var f;
          if (s.monster && s.monster[p.id] > 0) { // админ: следующий улов — мифический монстр
            var mons = B.FISH.filter(function (x) { return x.tier === 6; });
            f = mons[Math.floor(E.random() * mons.length)];
            if (--s.monster[p.id] <= 0) delete s.monster[p.id];
          } else f = B.rollFish(p.lure, LK.of(s, p.id));
          var res = { k: 'fish', id: f.id, delta: 0 };
          if (f.special === 'lure') {
            if (p.lure < B.LURE_MAX) p.lure++;
            res.lure = p.lure;
          } else if (f.special === 'frenzy') {
            s.frenzy = Math.max(s.frenzy || 0, now) + B.FRENZY_MS;
            feed(s, now, { k: 'frenzy', a: who(p), img: 'frenzy', txt: _t("Клёв! 20 секунд все ловят вдвое больше") });
            ev.push({ type: 'bfrenzy' });
          } else {
            var kg = LK.rint(f.min, f.max, LK.of(s, p.id)), x2 = now < (s.frenzy || 0);
            if (x2) kg *= 2;
            res.kg = kg; res.x2 = x2;
            gain(s, p, kg);
            if (f.tier >= 6) { // мифический монстр — большое событие на экране организатора
              feed(s, now, { k: 'monster', a: who(p), img: f.id, txt: _t("Мифический улов! {0}, {1} кг", [f.name, kg]) });
              ev.push({ type: 'bmonster', a: who(p), id: f.id, name: f.name, kg: kg });
            } else if (f.tier >= 4) {
              feed(s, now, { k: 'big', a: who(p), img: f.id, txt: _t("{0}, {1} кг", [f.name, kg]) });
              ev.push({ type: 'bbig', a: who(p), id: f.id, name: f.name, kg: kg, tier: f.tier });
            }
          }
          p.res = res;
          setSt(p, 'catch');
          return true;
        }
      }
      return false;
    })();
    const actor=ok&&s.players[a.pid];
    if(actor&&actor.st==='reveal'&&actor.res&&actor.res.after==null)actor.res.after=wal(s,actor).score;
    if(ok && s.ar && s.phase==='play'){
      checkArc(s,now);
      if(s.ar.outcome)finish(s,ev,touched);
      else if(['answer','pick','tick'].includes(a.type)){
        list(s).forEach(q=>{if(before?.get(q)!==fingerprint(q)&&!touched.includes(q.id)){q.pv++;touched.push(q.id)}});
      }
    }
    if (ok) s.v++;
    return { ok: ok, events: ev, touched: touched };
  };
  function finish(s, ev, touched) {
    if(s.ar&&!s.ar.outcome)checkArc(s,s.ends);
    s.phase = 'end';
    list(s).forEach(function (pl) { pl.pv++; touched.push(pl.id); });
    ev.push({ type: 'end' });
  }

  B.left = function (s, now) { return s.phase === 'play' ? Math.max(0, s.ends - (now || Date.now())) : null; };

  /* Общая часть — для большого экрана и всех телефонов */
  B.view = function (s, now) {
    now = now || Date.now();
    var rk = B.ranking(s);
    return {
      kind: 'blooket', mode: 'blooket', game: s.game, v: s.v, id: s.id, code: s.code, phase: s.phase,
      title: s.cfg.title, subtitle: s.cfg.subtitle, cfg: { theme: s.cfg.theme, minutes: s.cfg.minutes },
      left: B.left(s, now), total: s.ends && s.start ? s.ends - s.start : s.cfg.minutes * 60000,
      frenzy: s.frenzy && now < s.frenzy ? s.frenzy - now : 0,
      players: rk.map(function (p) { return { id: p.id, name: p.name, av: p.av, score: p.score, out:!!p.arc?.out, on: !!p.online, place: p._place, tid: p.tid || null }; }),
      tm: SQ.on(s) ? { on: true, max: s.cfg.teams.max } : null,
      teams: SQ.on(s) ? SQ.view(s, function (t) { return t.score; }) : null,
      feed: s.feed.slice(-8), arena:s.ar?{label:statusArc(s),ratio:s.ar.hp/s.ar.max,sec:s.ar.sec,result:s.ar.outcome,base:s.ar.base,light:s.ar.light/s.ar.goal}:null
    };
  };

  /* Личная часть — только для телефона этого игрока (верный ответ сюда не попадает, пока игрок не ответил) */
  B.me = function (s, pid, now) {
    var p = s.players[pid];
    if (!p) return null;
    now = now || Date.now();
    var rk = B.ranking(s);
    var out = {
      id: p.id, sid: s.id, jn: p.joined, pv: p.pv, step: p.step, st: p.st, score: p.score, place: p._place, of: rk.length,
      right: p.right, wrong: p.wrong, lure: p.lure, pass: p.pass || null, repass: p.repass || null,
      alerts: p.alerts || [], name: p.name, av: p.av
    };
    if (SQ.on(s)) { // счёт, место — команды; личный вклад отдельно
      var sq = SQ.of(s, p);
      out.tid = sq ? sq.id : null; out.mine = p.score;
      if (sq) { var pl = SQ.place(s, function (t) { return t.score; }, sq.id); out.score = sq.score; out.place = pl.place; out.of = pl.of; out.tname = sq.name; }
      else { out.score = 0; out.place = null; out.of = SQ.list(s).length; }
    }
    var q = p.q ? s.pool[p.q.i] : null;
    if (q && (p.st === 'q' || p.st === 'wrong')) {
      out.q = { text: q.text, topic: q.topic, opts: p.q.perm.map(function (i) { return q.opts[i]; }) };
      if (p.st === 'wrong') {
        out.q.correct = p.q.perm.indexOf(0); out.q.chosen = p.res ? p.res.opt : null;
        out.wait = Math.max(0, (p.until || now) - now); out.waitTotal = B.WRONG_MS;
      }
    }
    if (p.st === 'pass') out.passOpts = p.passOpts;
    if (p.st === 'reveal' && p.box && p.box.pick != null) {
      out.box = { pick: p.box.pick, items: p.box.items.map(function (it) { return B.label(s.game, it); }) };
    }
    if (p.st === 'target' && p.box) {
      var it = p.box.items[p.box.pick];
      out.ask = { k: it.k, n: it.n };
      out.targets = SQ.on(s) ? rivals(s, p).map(function (t) { var w = whoW(s, t); return { id: t.id, name: t.name, av: w.av, score: t.score, team: true, n: t.mem.length }; }) :
        rk.filter(function (o) { return o.id !== p.id; }).map(function (o) { return { id: o.id, name: o.name, av: o.av, score: o.score }; });
    }
    if (p.st === 'guess' && p.guess) {
      var t = s.players[p.guess.id];
      var gt = p.guess.tid && s.squads ? s.squads[p.guess.tid] : null;
      out.guess = { name: t ? t.name : '—', av: t ? t.av : null, opts: p.guess.opts, team: gt ? gt.name : null };
    }
    if (p.res && (p.st === 'reveal' || p.st === 'catch')) out.res = p.res;
    if (p.bonus && (p.st === 'btarget' || p.st === 'breveal')) {
      var bb = p.bonus;
      out.bonus = { id: bb.id, amt: bb.amt, label: E.powerSay(bb.id, bb.amt, B.BONUS_UNIT[s.game], null, true), eff: bb.eff };
      if (p.st === 'btarget') out.targets = rk.filter(function (o) { return o.id !== p.id; }).map(function (o) { return { id: o.id, name: o.name, av: o.av, score: o.score }; });
    }
    if (s.game === 'fish') out.frenzy = s.frenzy && now < s.frenzy ? s.frenzy - now : 0;
    if(s.ar&&p.arc){
      out.arc={elapsed:p.st==='skill'?Math.max(0,now-p.charge):0,label:statusArc(s,p).split(" · ").slice(statusArc(s).split(" · ").length).join(" · "),msg:p.arc.msg,skills:p.skills,until:p.arc.slow,out:p.arc.out,rule:s.game==='chaos'?s.ar.rule:-1};
      if(out.arc.rule===2&&out.q&&p.st==='q')out.arc.hide=p.q.perm.indexOf(3);
    }
    return out;
  };

  /* Счёт с единицей: «120 золота», «35 кг» */
  B.fmt = function (game, n) {
    if (game === 'fish') return _t("{0} кг", [n]);
    return String(n);
  };

  FB.Blooket = B;
  if (typeof module !== 'undefined' && module.exports) module.exports = B;
})(typeof window !== 'undefined' ? window : globalThis);

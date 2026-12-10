/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — админы сайта (FB.Adm).
   • Главный админ: вводит в «Настройках» главный код. Код проверяется по хешу, сам код в файлах сайта не хранится.
     Из кода получается ключ подписи; список админов подписывает только он (ECDSA P-256),
     а проверить подпись может любое устройство по открытому ключу ниже.
   • Админы: вводят промокод, который задал главный админ. Устройство запоминается навсегда.
   • Главный админ может удалить любого админа и сменить промокод. Удалённое устройство теряет права при следующем открытии сайта.
   • Список админов хранится в тех же MQTT-брокерах, через которые работают телефоны (подписанное «retained»-сообщение),
     и копией в браузере. Никаких IP-адресов и местоположения; у админа есть только имя, которое он сам ввёл. */
(function (root) {
  'use strict';
  var FB = root.FB, UI = FB.UI;
  var A = FB.Adm = {};

  var MAIN_HASH = '32d104a9e0759ed20bbbece7cf3fb8b35808942d25869dfd47746be48f4d6218';
  var PUB = { kty: 'EC', crv: 'P-256', x: 'lYNb5gzusWJJ_E9u2puvP0YKAw2YY-vMcXNyKCQmmsQ', y: '7gBRxz7XW81PZZqk5y63u5r4wtBgLvTaBzP_GTPibCo' };
  var NS = 'alibaba-quiz-v1/adm/', T_REG = NS + 'reg', T_REQ = NS + 'req/';
  var K_ME = 'alibaba.adm', K_KEY = 'alibaba.adm.key', K_PROMO = 'alibaba.adm.promo', K_REG = 'alibaba.adm.reg';
  var subtle = root.crypto && root.crypto.subtle;
  var enc = root.TextEncoder ? new TextEncoder() : null;

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function b64u(buf) { var s = ''; new Uint8Array(buf).forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function sha(t) { return subtle.digest('SHA-256', enc.encode(t)); }
  function norm(code) { return String(code || '').toUpperCase().replace(/[^A-Z0-9А-ЯЁ]/g, ''); }
  function rid(n) { return FB.Net && FB.Net.rid ? FB.Net.rid(n) : Math.random().toString(36).slice(2, 2 + n); }

  /* ---------- это устройство ---------- */
  A.dev = function () {
    var id = UI.store.get('alibaba.dev', '');
    if (!id) { var m = document.cookie.match(/(?:^|; )alibaba_dev=([a-z0-9]+)/); id = (m && m[1]) || ('d' + rid(14)); }
    UI.store.set('alibaba.dev', id);
    try { document.cookie = 'alibaba_dev=' + id + '; max-age=31536000; path=/; SameSite=Lax'; } catch (e) { }
    return id;
  };
  function me() { var m = UI.store.get(K_ME, null); return m && m.role ? m : null; }
  A.role = function () { var m = me(); return m ? m.role : null; };
  A.isAdmin = function () { return !!me(); };
  A.isMain = function () { var m = me(); return !!m && m.role === 'main' && !!UI.store.get(K_KEY, ''); };
  A.name = function () { var m = me(); return m ? m.name : ''; };
  A.reg = function () { return UI.store.get(K_REG, null); };
  A.promo = function () { return A.isMain() ? UI.store.get(K_PROMO, '') : ''; };
  A.leave = function () { UI.store.del(K_ME); UI.store.del(K_KEY); UI.store.del(K_PROMO); };

  /* ---------- подпись списка ---------- */
  function canon(r) {
    return JSON.stringify({
      v: 1, seq: r.seq | 0, t: r.t | 0,
      promo: r.promo ? { salt: String(r.promo.salt), hash: String(r.promo.hash) } : null,
      admins: (r.admins || []).map(function (a) { return { id: String(a.id), name: String(a.name), at: a.at | 0 }; }),
      banned: (r.banned || []).map(function (a) { return { id: String(a.id), name: String(a.name), at: a.at | 0 }; })
    });
  }
  var pubKey = null;
  function verify(r) {
    if (!subtle || !r || !r.sig) return Promise.resolve(false);
    return (pubKey ? Promise.resolve(pubKey) : subtle.importKey('jwk', PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']).then(function (k) { pubKey = k; return k; }))
      .then(function (k) { return subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, unb64u(r.sig), enc.encode(canon(r))); })
      .catch(function () { return false; });
  }
  function sign(r) {
    var d = UI.store.get(K_KEY, '');
    var jwk = { kty: 'EC', crv: 'P-256', d: d, x: PUB.x, y: PUB.y };
    return subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
      .then(function (k) { return subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(canon(r))); })
      .then(function (s) { var out = JSON.parse(canon(r)); out.sig = b64u(s); return out; });
  }
  /* Короткие команды главного админа (например, «Удача» с телефона): подпись тем же ключом */
  function mcanon(o) { return JSON.stringify(['alibaba-cmd-v1', String(o.k || ''), String(o.c || ''), String(o.p || ''), Number(o.n) || 0, String(o.a || ''), String(o.id || ''), o.l == null ? '' : Number(o.l)]); }
  A.signMsg = function (o) {
    if (!subtle || !A.isMain()) return Promise.reject(new Error('nokey'));
    var jwk = { kty: 'EC', crv: 'P-256', d: UI.store.get(K_KEY, ''), x: PUB.x, y: PUB.y };
    return subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
      .then(function (k) { return subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(mcanon(o))); })
      .then(function (sg) { o.sig = b64u(sg); return o; });
  };
  A.verifyMsg = function (o) {
    if (!subtle || !o || !o.sig) return Promise.resolve(false);
    return (pubKey ? Promise.resolve(pubKey) : subtle.importKey('jwk', PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']).then(function (k) { pubKey = k; return k; }))
      .then(function (k) { return subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, unb64u(o.sig), enc.encode(mcanon(o))); })
      .catch(function () { return false; });
  };
  function promoHash(code, salt) {
    return subtle.importKey('raw', enc.encode(norm(code)), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, k, 256);
    }).then(hex);
  }

  /* ---------- связь (MQTT, retained) ---------- */
  function brokers() { return FB.Net.config ? FB.Net.config().mqtt : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt']; }
  function withClients(fn, ms) { // подключаемся ко всем брокерам, ждём ms, закрываем
    return FB.Net.ready().then(function () {
      if (!root.mqtt) return null;
      var cs = brokers().map(function (url) {
        try { return root.mqtt.connect(url, { clientId: 'fba_' + rid(12), clean: true, connectTimeout: 8000, reconnectPeriod: 0, keepalive: 30 }); } catch (e) { return null; }
      }).filter(Boolean);
      var r = fn(cs);
      return new Promise(function (res) { setTimeout(function () { cs.forEach(function (c) { try { c.end(true); } catch (e) { } }); res(r); }, ms); });
    });
  }
  function publishAll(topic, body, retain) {
    return withClients(function (cs) {
      cs.forEach(function (c) { c.on('connect', function () { c.publish(topic, body, { qos: 1, retain: !!retain }); }); });
    }, 2500);
  }
  /* Скачать подписанный список: берём самый новый с верной подписью */
  A.fetch = function () {
    var got = [];
    return withClients(function (cs) {
      cs.forEach(function (c) {
        c.on('connect', function () { c.subscribe(T_REG, { qos: 1 }); });
        c.on('message', function (t, payload) { try { var r = JSON.parse(String(payload)); if (r && r.sig) got.push(r); } catch (e) { } });
      });
    }, 2600).then(function () {
      return Promise.all(got.map(function (r) { return verify(r).then(function (ok) { return ok ? r : null; }); }));
    }).then(function (rs) {
      var best = A.reg();
      (rs || []).forEach(function (r) { if (r && (!best || (r.seq | 0) > (best.seq | 0))) best = r; });
      if (best) UI.store.set(K_REG, best);
      return best;
    });
  };
  function save(r) { // только главный: подписать и разослать
    r.seq = ((A.reg() || {}).seq | 0) + 1; r.t = Date.now();
    return sign(r).then(function (s) { UI.store.set(K_REG, s); return publishAll(T_REG, JSON.stringify(s), true).then(function () { return s; }); });
  }
  function emptyReg() { return { seq: 0, t: 0, promo: null, admins: [], banned: [] }; }
  function copy(r) { return JSON.parse(canon(r || emptyReg())); }

  /* ---------- ввод кода ---------- */
  A.tryCode = function (code, name) {
    if (!subtle || !enc) return Promise.resolve({ ok: false, why: 'nocrypto' });
    var n = norm(code);
    if (!n) return Promise.resolve({ ok: false, why: 'bad' });
    var tries = n.indexOf('ALI') === 0 ? [n] : [n, 'ALI' + n];
    return Promise.all(tries.map(function (x) { return sha('alibaba-main-v1|' + x).then(hex); })).then(function (hs) {
      var mi = hs.indexOf(MAIN_HASH);
      if (mi >= 0) return becomeMain(tries[mi]);
      return A.fetch().then(function (reg) {
        if (!reg || !reg.promo) return { ok: false, why: 'bad' };
        return promoHash(n, reg.promo.salt).then(function (h) {
          if (h !== reg.promo.hash) return { ok: false, why: 'bad' };
          var dev = A.dev();
          if ((reg.banned || []).some(function (b) { return b.id === dev; })) return { ok: false, why: 'banned' };
          var nm = String(name || '').trim().slice(0, 24) || _t("Админ");
          UI.store.set(K_ME, { role: 'admin', name: nm, promo: reg.promo.hash, t: Date.now() });
          return sha(n + '|' + dev).then(hex).then(function (proof) {
            publishAll(T_REQ + dev, JSON.stringify({ id: dev, name: nm, t: Date.now(), proof: proof }), true);
            return { ok: true, role: 'admin' };
          });
        });
      });
    });
  };
  function becomeMain(n) {
    return sha('alibaba-key-v1|' + n).then(function (d) {
      UI.store.set(K_KEY, b64u(d));
      UI.store.set(K_ME, { role: 'main', name: _t("Главный админ"), t: Date.now() });
      return A.fetch().then(function (reg) {
        if (!reg) return save(emptyReg());
        return reg;
      }).then(function () { return { ok: true, role: 'main' }; });
    });
  }

  /* ---------- главный админ: управление ---------- */
  A.setPromo = function (code) {
    var n = norm(code);
    if (n.length < 6) return Promise.reject(new Error('short'));
    var salt = rid(16), r = copy(A.reg());
    return promoHash(n, salt).then(function (h) {
      r.promo = { salt: salt, hash: h };
      UI.store.set(K_PROMO, n);
      return save(r);
    });
  };
  A.remove = function (id) { // удалить админа (и запретить этому устройству входить по промокоду)
    var r = copy(A.reg()), a = null;
    r.admins = r.admins.filter(function (x) { if (x.id === id) { a = x; return false; } return true; });
    if (!r.banned.some(function (b) { return b.id === id; })) r.banned.push({ id: id, name: a ? a.name : id, at: Date.now() });
    return save(r);
  };
  A.unban = function (id) {
    var r = copy(A.reg());
    r.banned = r.banned.filter(function (b) { return b.id !== id; });
    return save(r);
  };
  /* Заявки новых админов: устройство с верным промокодом попадает в список автоматически */
  A.sync = function () {
    if (!A.isMain()) return A.fetch();
    var promo = UI.store.get(K_PROMO, ''), reqs = [];
    return withClients(function (cs) {
      cs.forEach(function (c) {
        c.on('connect', function () { c.subscribe(T_REQ + '+', { qos: 1 }); });
        c.on('message', function (t, payload) { var s = String(payload); if (!s) return; try { var q = JSON.parse(s); if (q && q.id) reqs.push(q); } catch (e) { } });
      });
    }, 2600).then(function () { return A.fetch(); }).then(function (reg) {
      var r = copy(reg), changed = !reg;
      return Promise.all(reqs.map(function (q) {
        if (!promo) return null;
        return sha(promo + '|' + q.id).then(hex).then(function (h) { return h === q.proof ? q : null; });
      })).then(function (ok) {
        ok.filter(Boolean).forEach(function (q) {
          if (r.banned.some(function (b) { return b.id === q.id; })) return;
          var ex = r.admins.filter(function (a) { return a.id === q.id; })[0];
          if (ex) { if (ex.name !== String(q.name).slice(0, 24)) { ex.name = String(q.name).slice(0, 24); changed = true; } return; }
          r.admins.push({ id: String(q.id), name: String(q.name || _t("Админ")).slice(0, 24), at: Date.now() });
          changed = true;
        });
        var done = ok.filter(Boolean).map(function (q) { return q.id; });
        var p = changed ? save(r) : (reg ? Promise.resolve(reg) : save(r));
        return p.then(function (res) {
          if (done.length) withClients(function (cs) { cs.forEach(function (c) { c.on('connect', function () { done.forEach(function (id) { c.publish(T_REQ + id, '', { qos: 1, retain: true }); }); }); }); }, 2500);
          return res;
        });
      });
    });
  };

  /* ---------- проверка при каждом открытии сайта ---------- */
  A.check = function () {
    var m = me();
    if (!m || !subtle) return Promise.resolve(null);
    var p = A.isMain() ? A.sync() : A.fetch();
    return p.then(function (reg) {
      if (!reg || m.role === 'main') {
        // главный: если в брокерах старый или пустой список — разослать свой ещё раз
        return null;
      }
      var dev = A.dev();
      var banned = (reg.banned || []).some(function (b) { return b.id === dev; });
      var listed = (reg.admins || []).some(function (a) { return a.id === dev; });
      var promoOk = reg.promo && reg.promo.hash === m.promo;
      if (banned || (!listed && !promoOk)) {
        A.leave();
        UI.toast(banned ? _t("Главный админ удалил это устройство из админов") : _t("Промокод админа сменился — введите новый в настройках"));
        return 'lost';
      }
      return null;
    }).catch(function () { return null; });
  };
  A.republish = function () { // главный: разослать сохранённый список (если брокер его потерял)
    var r = A.reg();
    if (A.isMain() && r && r.sig) return publishAll(T_REG, JSON.stringify(r), true);
    return Promise.resolve();
  };

  /* ---------- окно «Настройки» ---------- */
  A.settings = function () {
    var w = document.createElement('div');
    w.className = 'modal-wrap'; w.id = 'setModal';
    function body() {
      var role = A.role();
      var head = '<h2>' + _t("Настройки") + '</h2><div class="set-sec"><h3>' + _t("Язык") + '</h3>' + UI.langSwitch('lang-sw-set') + '</div>' +
        (/AlibabaApp\//.test(navigator.userAgent) ? '' : '<div class="set-sec"><h3>' + _t("Приложение для Android") + '</h3><p class="muted">' + _t("В нём Gemini и другие ИИ не видят экран игры.") + '</p><a class="btn btn-ghost" href="app/Alibaba.apk" download>' + _t("Скачать приложение") + '</a></div>');
      if (!role) {
        return head + '<form class="set-sec" id="admForm" autocomplete="off"><h3>' + _t("Админ") + '</h3><p class="muted">' +
          (/AlibabaApp\//.test(navigator.userAgent) ? _t("Чтобы открыть админ-панель в приложении, введите промокод админа здесь ещё раз — у приложения своя память.") + ' ' : '') +
          _t("Введите промокод админа один раз — это устройство запомнится.") + '</p>' +
          '<input id="admCode" class="adm-input" placeholder="' + _t("Промокод") + '" aria-label="' + _t("Промокод") + '" autocapitalize="characters" spellcheck="false">' +
          '<input id="admName" class="adm-input" maxlength="24" placeholder="' + _t("Ваше имя (для списка админов)") + '" aria-label="' + _t("Ваше имя") + '">' +
          '<p class="adm-err" id="admErr" role="alert"></p><button class="btn btn-yellow" type="submit" id="admGo">' + _t("Активировать") + '</button></form>' +
          '<button class="btn btn-ghost" type="button" data-close="1">' + _t("Закрыть") + '</button>';
      }
      return head + '<div class="set-sec"><h3>' + _t("Админ") + '</h3><p class="adm-badge">' + (role === 'main' ? _t("👑 Вы главный админ") : _t("⭐ Вы админ: {0}", [UI.esc(A.name())])) + '</p>' +
        (role === 'main' ? '<button class="btn btn-yellow" type="button" id="admMain">' + _t("👑 Панель главного админа") + '</button>' : '') +
        '<button class="btn ' + (role === 'main' ? 'btn-ghost' : 'btn-yellow') + '" type="button" id="admOpen">' + _t("Открыть админ-панель") + '</button>' +
        '<button class="adm-link danger" type="button" id="admOut">' + _t("Выйти из админов на этом устройстве") + '</button></div>' +
        '<button class="btn btn-ghost" type="button" data-close="1">' + _t("Закрыть") + '</button>';
    }
    function draw() {
      w.innerHTML = '<div class="modal modal-set" role="dialog" aria-modal="true" aria-label="' + _t("Настройки") + '">' + body() + '</div>';
      var f = UI.$('#admForm', w);
      if (f) f.addEventListener('submit', function (e) {
        e.preventDefault();
        var err = UI.$('#admErr', w), btn = UI.$('#admGo', w);
        btn.disabled = true; err.textContent = _t("Проверяем…");
        A.tryCode(UI.$('#admCode', w).value, UI.$('#admName', w).value).then(function (r) {
          btn.disabled = false;
          if (r.ok) { UI.toast(r.role === 'main' ? _t("Вы главный админ") : _t("Готово: вы админ")); draw(); return; }
          err.textContent = r.why === 'banned' ? _t("Это устройство удалено из админов") : r.why === 'nocrypto' ? _t("Браузер слишком старый") : _t("Неверный промокод");
        }, function () { btn.disabled = false; err.textContent = _t("Нет связи — попробуйте ещё раз"); });
      });
      var mo = UI.$('#admMain', w);
      if (mo) mo.addEventListener('click', function () { w.remove(); FB.Admin.open('admins'); });
      var o = UI.$('#admOpen', w);
      if (o) o.addEventListener('click', function () { w.remove(); FB.Admin.open('games'); });
      var out = UI.$('#admOut', w);
      if (out) out.addEventListener('click', function () {
        UI.confirm(A.isMain() ? _t("Выйти из главных админов? Вернуться можно только главным кодом.") : _t("Выйти из админов на этом устройстве?"), _t("Выйти")).then(function (ok) { if (ok) { A.leave(); draw(); } });
      });
      var cd = UI.$('#admCode', w);
      if (cd) setTimeout(function () { cd.focus(); }, 50);
    }
    w.addEventListener('click', function (e) { if (e.target === w || e.target.closest('[data-close]')) w.remove(); });
    document.body.appendChild(w);
    draw();
  };
})(window);

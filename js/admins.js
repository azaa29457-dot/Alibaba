/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* TUR TUR — админы сайта (FB.Adm).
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
  /* Промокод админов один и не меняется: в файлах только его хеш; текст — зашифрован ключом главного админа (виден только ему) */
  var PROMO = { salt: '36w1u5hoywa9mzte', hash: '2f98cdf2c53de6110cc46da5bff23262ad2e5149ebf65aea50ee2066fb6fa3a1', iv: 'f-L4RmefCJ15uGa4', ct: '-39cuv3mU91VTegxqSndJbF9MkiGyjDUuszdkjhvZoi_6w' };
  var NS = 'alibaba-quiz-v1/adm/', T_REG = NS + 'reg', T_REQ = NS + 'req/';
  var K_ME = 'alibaba.adm', K_KEY = 'alibaba.adm.key', K_PROMO = 'alibaba.adm.promo', K_REG = 'alibaba.adm.reg', K_SKEY = 'alibaba.adm.skey', K_PUB = 'alibaba.adm.pub', K_XCODE = 'alibaba.adm.xcode', K_SCODES = 'alibaba.adm.scodes', K_PEND = 'alibaba.adm.pend';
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
  /* Админ — только тот, кто есть в подписанном списке: после промокода устройство ждёт, пока главный примет заявку */
  A.isAdmin = function () { var r = A.role(); return r === 'admin' || r === 'main' || r === 'super'; };
  A.isPending = function () { return A.role() === 'pending'; };
  A.isMain = function () { var m = me(); return !!m && m.role === 'main' && !!UI.store.get(K_KEY, ''); };
  /* Ещё главные админы (назначает главный): удаляют и возвращают админов, меняют промокод, «Удача».
     Других главных админов назначать и убирать может только владелец (главный код). */
  A.isSuper = function () { var m = me(); return !!m && m.role === 'super' && !!m.sid && !!(UI.store.get(K_SKEY, null) || {}).d; };
  A.canManage = function () { return A.isMain() || A.isSuper(); };
  A.name = function () { var m = me(); return m ? m.name : ''; };
  A.reg = function () { return UI.store.get(K_REG, null); };
  A.promo = function () { return A.isMain() ? UI.store.get(K_PROMO, '') : ''; };
  function promoText() { // только у главного: расшифровать постоянный промокод
    var d = UI.store.get(K_KEY, '');
    if (!subtle || !d) return Promise.resolve('');
    return sha('alibaba-promo-v1|' + d).then(function (raw) { return subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']); })
      .then(function (k) { return subtle.decrypt({ name: 'AES-GCM', iv: unb64u(PROMO.iv) }, k, unb64u(PROMO.ct)); })
      .then(function (buf) { var t = new TextDecoder().decode(buf); UI.store.set(K_PROMO, t); return t; }, function () { return ''; });
  }
  A.leave = function () { UI.store.del(K_ME); UI.store.del(K_KEY); UI.store.del(K_PUB); UI.store.del(K_XCODE); UI.store.del(K_PROMO); UI.store.del(K_SKEY); UI.store.del(K_SCODES); UI.store.del(K_PEND); };

  /* ---------- подпись списка ---------- */
  function supersOf(c) {
    return ((c && c.supers) || []).map(function (x) { return { id: String(x.id), name: String(x.name), at: x.at | 0, x: String(x.x), y: String(x.y), salt: String(x.salt), iv: String(x.iv), ek: String(x.ek) }; });
  }
  /* Цепочка владельцев: корень — главный код из файлов сайта; каждое звено подписано предыдущим владельцем.
     Так главный админ может передать должность: новый владелец получает свой ключ, старый перестаёт быть главным. */
  function chainOf(c) { return ((c && c.chain) || []).map(function (l) { return { x: String(l.x), y: String(l.y), at: l.at | 0, sig: String(l.sig) }; }); }
  function xferOf(c) {
    var x = c && c.xfer; if (!x || !x.link) return null;
    return { x: String(x.x), y: String(x.y), salt: String(x.salt), iv: String(x.iv), ek: String(x.ek), at: x.at | 0, name: String(x.name || ''), link: { x: String(x.link.x), y: String(x.link.y), at: x.link.at | 0, sig: String(x.link.sig) } };
  }
  function canonCore(c) {
    var o = { v: 'core1', sv: (c && c.sv) | 0, supers: supersOf(c) };
    var ch = chainOf(c); if (ch.length) o.chain = ch;
    var xf = xferOf(c); if (xf) o.xfer = xf;
    var mn = c && c.mname ? String(c.mname).slice(0, 24) : ''; if (mn) o.mname = mn;
    return JSON.stringify(o);
  }
  function ownCanon(i, px, l) { return JSON.stringify(['alibaba-own-v1', i, String(px), String(l.x), String(l.y), l.at | 0]); }
  function canon(r) {
    if (r.core || r.by || r.pe) return JSON.stringify(v2(r));
    return JSON.stringify({
      v: 1, seq: r.seq | 0, t: r.t | 0,
      promo: r.promo ? { salt: String(r.promo.salt), hash: String(r.promo.hash) } : null,
      admins: (r.admins || []).map(function (a) { return { id: String(a.id), name: String(a.name), at: a.at | 0 }; }),
      banned: (r.banned || []).map(function (a) { return { id: String(a.id), name: String(a.name), at: a.at | 0 }; })
    });
  }
  function v2(r) { // v2: список подписывает главный или «ещё главный», состав главных — только главный
    var o = {
      v: 2, seq: r.seq | 0, t: r.t | 0,
      promo: r.promo ? { salt: String(r.promo.salt), hash: String(r.promo.hash) } : null,
      admins: (r.admins || []).map(function (a) { return { id: String(a.id), name: String(a.name), at: a.at | 0 }; }),
      banned: (r.banned || []).map(function (a) { return { id: String(a.id), name: String(a.name), at: a.at | 0 }; }),
      core: JSON.parse(canonCore(r.core)), csig: String(r.csig || ''), by: String(r.by || '')
    };
    if (r.pe | 0) o.pe = r.pe | 0; // «эпоха» промокода: после «Удалить всех админов» старые входы недействительны
    return o;
  }
  var pubKey = null, EC = { name: 'ECDSA', namedCurve: 'P-256' }, SH = { name: 'ECDSA', hash: 'SHA-256' };
  function mainPub() { return pubKey ? Promise.resolve(pubKey) : subtle.importKey('jwk', PUB, EC, false, ['verify']).then(function (k) { pubKey = k; return k; }); }
  function pubOf(x, y) { return subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: x, y: y }, EC, false, ['verify']); }
  function vText(kp, sig, text) { return kp.then(function (k) { return subtle.verify(SH, k, unb64u(sig), enc.encode(text)); }).catch(function () { return false; }); }
  function superIn(r, id) { return id ? supersOf(r && r.core).filter(function (x) { return x.id === id; })[0] || null : null; }
  function chainHead(core) { // текущий владелец: проходим цепочку от корня; null — цепочка неверная
    var ch = chainOf(core), cur = { x: PUB.x, y: PUB.y }, p = Promise.resolve(true);
    ch.forEach(function (l, i) {
      p = p.then(function (ok) {
        if (!ok) return false;
        var prev = cur;
        return vText(pubOf(prev.x, prev.y), l.sig, ownCanon(i, prev.x, l)).then(function (g) { if (g) cur = { x: l.x, y: l.y }; return g; });
      });
    });
    return p.then(function (ok) { return ok ? cur : null; });
  }
  function myPub() { var k = UI.store.get(K_PUB, null); return k && k.x ? { x: k.x, y: k.y } : { x: PUB.x, y: PUB.y }; }
  function verify(r) {
    if (!subtle || !r || !r.sig) return Promise.resolve(false);
    if (!r.core) return r.by ? Promise.resolve(false) : vText(mainPub(), r.sig, canon(r));
    return chainHead(r.core).then(function (head) {
      if (!head) return false;
      var hp = pubOf(head.x, head.y);
      return vText(hp, String(r.csig || ''), canonCore(r.core)).then(function (ok) {
        if (!ok) return false;
        if (!r.by) return vText(hp, r.sig, canon(r));
        var su = superIn(r, r.by);
        return su ? vText(pubOf(su.x, su.y), r.sig, canon(r)) : false;
      });
    });
  }
  function myKey() { // ключ подписи этого устройства: главный — из главного кода, «ещё главный» — свой
    if (A.isMain()) { var mp = myPub(); return { kty: 'EC', crv: 'P-256', d: UI.store.get(K_KEY, ''), x: mp.x, y: mp.y }; }
    var k = UI.store.get(K_SKEY, null);
    return k && k.d ? { kty: 'EC', crv: 'P-256', d: k.d, x: k.x, y: k.y } : null;
  }
  function sText(jwk, text) {
    return subtle.importKey('jwk', jwk, EC, false, ['sign']).then(function (k) { return subtle.sign(SH, k, enc.encode(text)); }).then(b64u);
  }
  function sign(r) {
    var jwk = myKey();
    if (!jwk) return Promise.reject(new Error('nokey'));
    r.by = A.isMain() ? '' : String(me().sid);
    if (!r.core) r.core = { sv: 0, supers: [] };
    if (!r.csig && !A.isMain()) return Promise.reject(new Error('nocore')); // состав главных подписывает только владелец
    var cp = r.csig ? Promise.resolve(r.csig) : sText(jwk, canonCore(r.core));
    return cp.then(function (cs) {
      r.csig = cs;
      return sText(jwk, canon(r));
    }).then(function (s) { var out = JSON.parse(canon(r)); out.sig = s; return out; });
  }
  function signCore(r) { // только главный: новый состав «ещё главных»
    var c = r.core || {};
    r.core = { sv: (c.sv | 0) + 1, supers: supersOf(c), chain: chainOf(c), xfer: c.xfer || null, mname: c.mname || '' };
    return r;
  }
  /* Короткие команды главного админа (например, «Удача» с телефона): подпись тем же ключом */
  function mcanon(o) {
    var a = ['alibaba-cmd-v1', String(o.k || ''), String(o.c || ''), String(o.p || ''), Number(o.n) || 0, String(o.a || ''), String(o.id || ''), o.l == null ? '' : Number(o.l)];
    if (o.by) a.push(String(o.by));
    return JSON.stringify(a);
  }
  A.signMsg = function (o) {
    if (!subtle || !A.canManage()) return Promise.reject(new Error('nokey'));
    o.by = A.isMain() ? '' : String(me().sid);
    return sText(myKey(), mcanon(o)).then(function (sg) { o.sig = sg; return o; });
  };
  A.verifyMsg = function (o) { // главный — по открытому ключу; «ещё главный» — по ключу из подписанного списка (если его нет — скачать)
    if (!subtle || !o || !o.sig) return Promise.resolve(false);
    if (!o.by) {
      var chk = function (reg) { return chainHead((reg || {}).core).then(function (h) { h = h || { x: PUB.x, y: PUB.y }; return vText(pubOf(h.x, h.y), o.sig, mcanon(o)); }); };
      return chk(A.reg()).then(function (ok) { return ok ? true : A.fetch().then(chk); }).catch(function () { return false; }); // список мог устареть: должность главного могли передать
    }
    var su = superIn(A.reg(), String(o.by));
    return (su ? Promise.resolve(A.reg()) : A.fetch()).then(function (r) {
      var s2 = superIn(r, String(o.by));
      return s2 ? vText(pubOf(s2.x, s2.y), o.sig, mcanon(o)) : false;
    }).catch(function () { return false; });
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
  function publishAll(topic, body, retain) { // ждём подтверждения брокера; если никто не принял — ошибка
    var acks = 0;
    return FB.Net.ready().then(function () {
      if (!root.mqtt) return Promise.reject(new Error('nomqtt'));
      return new Promise(function (res, rej) {
        var cs = [], left = 0, fin = false, tm;
        function end() {
          if (fin) return; fin = true; clearTimeout(tm);
          cs.forEach(function (c) { try { c.end(true); } catch (e) { } });
          if (acks) res(acks); else rej(new Error('net'));
        }
        function one() { left--; if (left <= 0) end(); }
        brokers().forEach(function (url) {
          var c; try { c = root.mqtt.connect(url, { clientId: 'fba_' + rid(12), clean: true, connectTimeout: 9000, reconnectPeriod: 0, keepalive: 30 }); } catch (e) { return; }
          cs.push(c); left++;
          var done = false;
          function fin1() { if (!done) { done = true; one(); } }
          c.on('connect', function () { c.publish(topic, body, { qos: 1, retain: !!retain }, function (err) { if (!err) acks++; fin1(); }); });
          c.on('error', fin1); c.on('close', fin1);
        });
        if (!left) return rej(new Error('net'));
        tm = setTimeout(end, 12000);
      });
    });
  }
  function fetchRaw(got) { // ждём, пока каждый брокер отдаст сохранённый список (или умрёт), максимум 9 с
    return FB.Net.ready().then(function () {
      if (!root.mqtt) return null;
      return new Promise(function (res) {
        var cs = [], left = 0, fin = false, tm;
        function end() { if (fin) return; fin = true; clearTimeout(tm); cs.forEach(function (c) { try { c.end(true); } catch (e) { } }); res(); }
        brokers().forEach(function (url) {
          var c; try { c = root.mqtt.connect(url, { clientId: 'fba_' + rid(12), clean: true, connectTimeout: 8000, reconnectPeriod: 0, keepalive: 30 }); } catch (e) { return; }
          cs.push(c); left++;
          var done = false;
          function fin1() { if (!done) { done = true; left--; if (left <= 0) end(); } }
          c.on('connect', function () { c.subscribe(T_REG, { qos: 1 }, function (err) { if (err) fin1(); else setTimeout(fin1, 700); }); });
          c.on('message', function (t, payload) { try { var r = JSON.parse(String(payload)); if (r && r.sig) got.push(r); } catch (e) { } });
          c.on('error', fin1); c.on('close', fin1);
        });
        if (!left) return end();
        tm = setTimeout(end, 9000);
      });
    });
  }
  /* Скачать подписанный список: берём самый новый с верной подписью */
  A.fetch = function () {
    var got = [];
    return fetchRaw(got).then(function () {
      return Promise.all(got.map(function (r) { return verify(r).then(function (ok) { return ok ? r : null; }); }));
    }).then(function (rs) {
      var best = A.reg();
      function sv(r) { return (r && r.core && r.core.sv) | 0; }
      function cl(r) { return r && r.core && r.core.chain ? r.core.chain.length : 0; }
      function newer(a, b) { return cl(a) !== cl(b) ? cl(a) > cl(b) : sv(a) !== sv(b) ? sv(a) > sv(b) : (a.seq | 0) > (b.seq | 0); }
      (rs || []).forEach(function (r) { if (r && (!best || newer(r, best))) best = r; });
      if (best) UI.store.set(K_REG, best);
      return best;
    });
  };
  function save(r) { // главный или «ещё главный»: подписать и разослать (ошибка, если ни один брокер не принял)
    r.seq = Math.max((A.reg() || {}).seq | 0, (r.seq | 0)) + 1; r.t = Date.now();
    var guard = A.isMain() ? A.fetch().then(function (best) { // перед публикацией главный сверяется со свежим списком: бывший главный ничего перезаписать не может
      if (best && best.core && best.core.chain && best.core.chain.length > chainOf(r.core).length) throw new Error('moved');
      return chainHead(r.core);
    }).then(function (h) { var mp = myPub(); if (!h || h.x !== mp.x) throw new Error('moved'); }) : Promise.resolve();
    return guard.then(function () { return sign(r); }).then(function (s) { UI.store.set(K_REG, s); return publishAll(T_REG, JSON.stringify(s), true).then(function () { return s; }); });
  }
  function emptyReg() { return { seq: 0, t: 0, promo: null, admins: [], banned: [], core: { sv: 0, supers: [] }, csig: '', by: '' }; }
  function copy(r) { return JSON.parse(canon(r || emptyReg())); }

  /* ---------- ввод кода ---------- */
  A.tryCode = function (code, name) {
    if (!subtle || !enc) return Promise.resolve({ ok: false, why: 'nocrypto' });
    var n = norm(code);
    if (!n) return Promise.resolve({ ok: false, why: 'bad' });
    var tries = n.indexOf('ALI') === 0 ? [n] : [n, 'ALI' + n];
    return Promise.all(tries.map(function (x) { return sha('alibaba-main-v1|' + x).then(hex); })).then(function (hs) {
      var mi = hs.indexOf(MAIN_HASH);
      if (mi >= 0) return A.fetch().then(function (reg) {
        if (reg && reg.core && reg.core.chain && reg.core.chain.length) return { ok: false, why: 'moved' }; // должность главного уже передали
        return becomeMain(tries[mi]);
      });
      return A.fetch().then(function (reg) {
        if (n.indexOf('OWN') === 0) return reg ? redeemOwner(n, reg) : { ok: false, why: 'net' };
        if (n.indexOf('ALS') === 0 && reg) return becomeSuper(n, reg);
        return promoHash(n, PROMO.salt).then(function (h) {
          if (h !== PROMO.hash) return { ok: false, why: 'bad' };
          var dev = A.dev();
          if (reg && (reg.banned || []).some(function (b) { return b.id === dev; })) return { ok: false, why: 'banned' };
          var nm = String(name || '').trim().slice(0, 24) || _t("Админ");
          var listed = reg && (reg.admins || []).some(function (a) { return a.id === dev; });
          return sha(n + '|' + dev).then(hex).then(function (proof) {
            UI.store.set(K_ME, { role: listed ? 'admin' : 'pending', name: nm, promo: PROMO.hash, proof: proof, t: Date.now() });
            if (listed) return { ok: true, role: 'admin' };
            return publishAll(T_REQ + dev, JSON.stringify({ id: dev, name: nm, t: Date.now(), proof: proof }), true).then(function () { return { ok: true, role: 'pending' }; }, function () { return { ok: true, role: 'pending' }; });
          });
        });
      });
    });
  };
  function becomeMain(n) {
    return sha('alibaba-key-v1|' + n).then(function (d) {
      UI.store.set(K_KEY, b64u(d));
      UI.store.set(K_ME, { role: 'main', name: _t("Главный админ"), t: Date.now() });
      return promoText().then(function () { return A.fetch(); }).then(function (reg) {
        if (!reg) return save(emptyReg());
        return reg;
      }).then(function () { return { ok: true, role: 'main' }; });
    });
  }

  /* ---------- «ещё главные админы» ---------- */
  function aesKey(code, salt) {
    return subtle.importKey('raw', enc.encode(norm(code)), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function becomeSuper(n, reg) { // ключ «ещё главного» лежит в списке зашифрованным; расшифровать можно только его кодом
    var ss = supersOf(reg.core);
    return ss.reduce(function (p, su) {
      return p.then(function (done) {
        if (done) return done;
        return aesKey(n, su.salt).then(function (k) { return subtle.decrypt({ name: 'AES-GCM', iv: unb64u(su.iv) }, k, unb64u(su.ek)); })
          .then(function (buf) { var o = JSON.parse(new TextDecoder().decode(buf)); return o.d ? { su: su, d: o.d, p: o.p || '' } : null; }, function () { return null; });
      });
    }, Promise.resolve(null)).then(function (hit) {
      if (!hit) return { ok: false, why: 'bad' };
      UI.store.set(K_SKEY, { d: hit.d, x: hit.su.x, y: hit.su.y });
      if (hit.p) UI.store.set(K_PROMO, hit.p); // чтобы проверять заявки новых админов
      UI.store.set(K_ME, { role: 'super', name: hit.su.name, sid: hit.su.id, t: Date.now() });
      return { ok: true, role: 'super' };
    });
  }
  function superCode() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = 'ALS'; var b = new Uint8Array(12); root.crypto.getRandomValues(b); for (var i = 0; i < 12; i++) s += (i % 4 ? '' : '-') + a[b[i] % a.length]; return s; }
  A.supers = function () { return supersOf((A.reg() || {}).core); };
  A.superCode = function (id) { return A.isMain() ? (UI.store.get(K_SCODES, {}) || {})[id] || '' : ''; };
  A.addSuper = function (name) { // только владелец: новый главный админ получает свой код
    if (!A.isMain()) return Promise.reject(new Error('main'));
    var nm = String(name || '').trim().slice(0, 24);
    if (!nm) return Promise.reject(new Error('name'));
    var code = superCode(), salt = rid(16), iv = new Uint8Array(12), id = rid(10), r = copy(A.reg()), pair;
    root.crypto.getRandomValues(iv);
    var pt = '';
    return (UI.store.get(K_PROMO, '') ? Promise.resolve(UI.store.get(K_PROMO, '')) : promoText()).then(function (t) {
      pt = t || '';
      return subtle.generateKey(EC, true, ['sign', 'verify']);
    }).then(function (kp) { return subtle.exportKey('jwk', kp.privateKey); }).then(function (jwk) {
      pair = jwk;
      return aesKey(code, salt);
    }).then(function (k) { return subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, enc.encode(JSON.stringify({ d: pair.d, p: pt }))); }).then(function (ek) {
      signCore(r);
      r.core.supers.push({ id: id, name: nm, at: Date.now(), x: pair.x, y: pair.y, salt: salt, iv: b64u(iv), ek: b64u(ek) });
      r.csig = '';
      var sc = UI.store.get(K_SCODES, {}) || {}; sc[id] = code; UI.store.set(K_SCODES, sc);
      return save(r);
    }).then(function () { return code; });
  };
  A.removeSuper = function (id) {
    if (!A.isMain()) return Promise.reject(new Error('main'));
    var r = copy(A.reg());
    signCore(r);
    r.core.supers = r.core.supers.filter(function (x) { return x.id !== id; });
    r.csig = '';
    var sc = UI.store.get(K_SCODES, {}) || {}; delete sc[id]; UI.store.set(K_SCODES, sc);
    return save(r);
  };

  /* ---------- главный админ: передать должность и сменить ник ---------- */
  A.mainName = function () { var r = A.reg(); return (r && r.core && r.core.mname) || (A.isMain() ? A.name() : '') || _t("Главный админ"); };
  A.setMainName = function (name) {
    if (!A.isMain()) return Promise.reject(new Error('main'));
    var nm = String(name || '').trim().slice(0, 24);
    if (!nm) return Promise.reject(new Error('name'));
    return A.fetch().then(function (reg) {
      var r = copy(reg || A.reg()); signCore(r); r.core.mname = nm; r.csig = '';
      return save(r);
    }).then(function (res) { var m = me(); if (m) { m.name = nm; UI.store.set(K_ME, m); } return res; });
  };
  function ownerCode() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = 'OWN'; var b = new Uint8Array(12); root.crypto.getRandomValues(b); for (var i = 0; i < 12; i++) s += (i % 4 ? '' : '-') + a[b[i] % a.length]; return s; }
  A.transferPending = function () { var r = A.reg(); return !!(r && r.core && r.core.xfer); };
  A.transferCode = function () { return A.isMain() && A.transferPending() ? UI.store.get(K_XCODE, '') : ''; };
  A.transferStart = function () { // новый главный получает код; пока он не введён, главным остаётся этот админ
    if (!A.isMain()) return Promise.reject(new Error('main'));
    var code = ownerCode(), salt = rid(16), iv = new Uint8Array(12), pair, link, mp = myPub(), idx = 0;
    root.crypto.getRandomValues(iv);
    return A.fetch().then(function (reg) {
      var r = copy(reg || A.reg());
      idx = chainOf(r.core).length;
      return (UI.store.get(K_PROMO, '') ? Promise.resolve(UI.store.get(K_PROMO, '')) : promoText()).then(function (pt) {
        return subtle.generateKey(EC, true, ['sign', 'verify']).then(function (kp) { return subtle.exportKey('jwk', kp.privateKey); }).then(function (jwk) {
          pair = jwk;
          link = { x: pair.x, y: pair.y, at: Date.now() };
          return sText(myKey(), ownCanon(idx, mp.x, link));
        }).then(function (sg) {
          link.sig = sg;
          return aesKey(code, salt);
        }).then(function (k) {
          return subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, enc.encode(JSON.stringify({ d: pair.d, p: pt || '', sc: UI.store.get(K_SCODES, {}) || {} })));
        }).then(function (ek) {
          signCore(r);
          r.core.xfer = { x: pair.x, y: pair.y, salt: salt, iv: b64u(iv), ek: b64u(ek), at: Date.now(), name: A.mainName(), link: link };
          r.csig = '';
          var dev = A.dev();
          r.admins = (r.admins || []).filter(function (a) { return a.id !== dev; }).concat([{ id: dev, name: A.name() || _t("Админ"), at: Date.now() }]); // после передачи это устройство останется обычным админом
          r.banned = (r.banned || []).filter(function (b) { return b.id !== dev; });
          return save(r);
        });
      });
    }).then(function () { UI.store.set(K_XCODE, code); return code; });
  };
  A.transferCancel = function () {
    if (!A.isMain()) return Promise.reject(new Error('main'));
    return A.fetch().then(function (reg) {
      var r = copy(reg || A.reg()); signCore(r); r.core.xfer = null; r.csig = '';
      return save(r);
    }).then(function (res) { UI.store.del(K_XCODE); return res; });
  };
  function redeemOwner(n, reg) { // новый главный вводит код передачи
    var xf = reg && reg.core && reg.core.xfer, o = null;
    if (!xf) return Promise.resolve({ ok: false, why: 'bad' });
    return aesKey(n, xf.salt).then(function (k) { return subtle.decrypt({ name: 'AES-GCM', iv: unb64u(xf.iv) }, k, unb64u(xf.ek)); })
      .then(function (buf) { o = JSON.parse(new TextDecoder().decode(buf)); }, function () { o = null; })
      .then(function () {
        if (!o || !o.d) return { ok: false, why: 'bad' };
        return chainHead(reg.core).then(function (head) {
          if (!head) return { ok: false, why: 'bad' };
          var l = xf.link, ch = chainOf(reg.core);
          return vText(pubOf(head.x, head.y), l.sig, ownCanon(ch.length, head.x, l)).then(function (ok) {
            if (!ok || l.x !== xf.x || l.y !== xf.y) return { ok: false, why: 'bad' };
            return sText({ kty: 'EC', crv: 'P-256', d: o.d, x: xf.x, y: xf.y }, 'chk').then(function (sg) { return vText(pubOf(xf.x, xf.y), sg, 'chk'); }).then(function (good) {
              if (!good) return { ok: false, why: 'bad' };
              var was = { me: UI.store.get(K_ME, null), key: UI.store.get(K_KEY, ''), pub: UI.store.get(K_PUB, null), promo: UI.store.get(K_PROMO, ''), sc: UI.store.get(K_SCODES, null) };
              UI.store.set(K_KEY, o.d); UI.store.set(K_PUB, { x: xf.x, y: xf.y });
              UI.store.set(K_ME, { role: 'main', name: String((reg.core && reg.core.mname) || xf.name || _t("Главный админ")), t: Date.now() });
              if (o.p) UI.store.set(K_PROMO, o.p);
              if (o.sc) UI.store.set(K_SCODES, o.sc);
              var r = copy(reg); signCore(r);
              r.core.chain = ch.concat([{ x: l.x, y: l.y, at: l.at, sig: l.sig }]); r.core.xfer = null; r.csig = '';
              return save(r).then(function () { return { ok: true, role: 'main' }; }, function () {
                UI.store.set(K_ME, was.me); UI.store.set(K_KEY, was.key); UI.store.set(K_PUB, was.pub); UI.store.set(K_PROMO, was.promo); UI.store.set(K_SCODES, was.sc);
                if (!was.me) UI.store.del(K_ME); if (!was.key) UI.store.del(K_KEY); if (!was.pub) UI.store.del(K_PUB);
                return { ok: false, why: 'net' };
              });
            });
          });
        });
      });
  }
  /* Если должность главного передали другому — это устройство становится обычным админом */
  function demoteIfMoved(reg) {
    if (!reg || !A.isMain()) return Promise.resolve(false);
    return chainHead(reg.core).then(function (head) {
      var mp = myPub();
      if (!head || head.x === mp.x) return false;
      var dev = A.dev(), nm = A.name(), listed = (reg.admins || []).some(function (a) { return a.id === dev; });
      UI.store.del(K_KEY); UI.store.del(K_PUB); UI.store.del(K_PROMO); UI.store.del(K_SCODES); UI.store.del(K_XCODE);
      if (listed) UI.store.set(K_ME, { role: 'admin', name: nm, t: Date.now() }); else UI.store.del(K_ME);
      UI.toast(_t("Должность главного админа передана другому"));
      return true;
    });
  }
  A.checkMoved = function () { return A.fetch().then(demoteIfMoved); };

  /* ---------- главный админ: управление ---------- */
  A.setPromo = function () { return Promise.reject(new Error('fixed')); }; // промокод постоянный
  A.removeAll = function () { // удалить всех админов (владелец — и всех «ещё главных»)
    if (!A.canManage()) return Promise.reject(new Error('rights'));
    return A.sync().then(function () {
      var r = copy(A.reg()), now = Date.now(), mine = A.dev(), gone = [];
      (r.admins || []).concat(A.pending()).forEach(function (a) {
        if (a.id === mine) return;
        gone.push(a.id);
        if (!r.banned.some(function (b) { return b.id === a.id; })) r.banned.push({ id: a.id, name: a.name, at: now });
      });
      r.admins = [];
      r.pe = (r.pe | 0) + 1;
      if (A.isMain() && supersOf(r.core).length) { signCore(r); r.core.supers = []; r.csig = ''; UI.store.del(K_SCODES); }
      return save(r).then(function (res) { UI.store.set(K_PEND, []); return clearReqs(gone).then(function () { return res; }); });
    });
  };
  function clearReqs(ids) { // убрать заявки из брокеров
    if (!ids.length) return Promise.resolve();
    return withClients(function (cs) { cs.forEach(function (c) { c.on('connect', function () { ids.forEach(function (id) { c.publish(T_REQ + id, '', { qos: 1, retain: true }); }); }); }); }, 2500);
  }
  function dropPend(id) { UI.store.set(K_PEND, A.pending().filter(function (q) { return q.id !== id; })); }
  A.pending = function () { return A.canManage() ? (UI.store.get(K_PEND, []) || []) : []; };
  A.approve = function (id) { // принять заявку
    var q = A.pending().filter(function (x) { return x.id === id; })[0];
    if (!q) return Promise.reject(new Error('gone'));
    return A.fetch().then(function (reg) {
      var r = copy(reg || A.reg());
      r.banned = r.banned.filter(function (b) { return b.id !== id; });
      if (!r.admins.some(function (a) { return a.id === id; })) r.admins.push({ id: id, name: q.name, at: Date.now() });
      return save(r).then(function (res) { dropPend(id); return clearReqs([id]).then(function () { return res; }); });
    });
  };
  A.reject = function (id) { // отклонить заявку: устройство больше не сможет её подать
    var q = A.pending().filter(function (x) { return x.id === id; })[0];
    return A.fetch().then(function (reg) {
      var r = copy(reg || A.reg());
      if (!r.banned.some(function (b) { return b.id === id; })) r.banned.push({ id: id, name: q ? q.name : id, at: Date.now() });
      return save(r).then(function (res) { dropPend(id); return clearReqs([id]).then(function () { return res; }); });
    });
  };
  A.remove = function (id) { // удалить админа (и запретить этому устройству входить по промокоду)
    if (!A.canManage()) return Promise.reject(new Error('rights'));
    return A.fetch().then(function (reg) {
      var r = copy(reg || A.reg()), a = null;
      r.admins = r.admins.filter(function (x) { if (x.id === id) { a = x; return false; } return true; });
      if (!r.banned.some(function (b) { return b.id === id; })) r.banned.push({ id: id, name: a ? a.name : id, at: Date.now() });
      return save(r).then(function (res) { dropPend(id); return clearReqs([id]).then(function () { return res; }); });
    });
  };
  A.unban = function (id) {
    return A.fetch().then(function (reg) {
      var r = copy(reg || A.reg());
      r.banned = r.banned.filter(function (b) { return b.id !== id; });
      return save(r);
    });
  };
  /* Заявки новых админов: устройство с верным промокодом попадает в список автоматически */
  A.sync = function () { // главный и «ещё главные»: собрать заявки (с верным промокодом) — их принимают вручную
    if (!A.canManage()) return A.fetch();
    var promo = UI.store.get(K_PROMO, ''), reqs = [];
    if (A.isMain() && !promo) return promoText().then(function (t) { return t ? A.sync() : A.fetch(); });
    return withClients(function (cs) {
      cs.forEach(function (c) {
        c.on('connect', function () { c.subscribe(T_REQ + '+', { qos: 1 }); });
        c.on('message', function (t, payload) { var s = String(payload); if (!s) return; try { var q = JSON.parse(s); if (q && q.id) reqs.push(q); } catch (e) { } });
      });
    }, 2600).then(function () { return A.fetch(); }).then(function (reg) {
      var r = copy(reg), changed = !reg;
      return Promise.all(reqs.map(function (q) {
        if (!promo) return null;
        return sha(norm(promo) + '|' + q.id).then(hex).then(function (h) { return h === q.proof ? q : null; });
      })).then(function (ok) {
        var pend = {}, stale = [];
        ok.filter(Boolean).forEach(function (q) {
          var id = String(q.id), nm = String(q.name || _t("Админ")).slice(0, 24);
          if (r.banned.some(function (b) { return b.id === id; })) { stale.push(id); return; }
          var ex = r.admins.filter(function (a) { return a.id === id; })[0];
          if (ex) { if (ex.name !== nm) { ex.name = nm; changed = true; } stale.push(id); return; }
          pend[id] = { id: id, name: nm, t: Number(q.t) || Date.now() };
        });
        UI.store.set(K_PEND, Object.keys(pend).map(function (k) { return pend[k]; }).sort(function (a, b) { return a.t - b.t; }));
        var p = changed ? save(r) : Promise.resolve(reg);
        return p.then(function (res) { clearReqs(stale); return res; });
      });
    });
  };

  /* ---------- проверка при каждом открытии сайта ---------- */
  A.check = function () {
    var m = me();
    if (!m || !subtle) return Promise.resolve(null);
    return A.fetch().then(function (reg0) {
      return demoteIfMoved(reg0).then(function (mv) {
        if (mv) return A.isAdmin() ? 'ok' : 'lost';
        return (A.canManage() ? A.sync() : Promise.resolve(reg0)).then(function (reg) { return afterCheck(m, reg); });
      });
    }).catch(function () { return null; });
  };
  function afterCheck(m, reg) {
    return Promise.resolve().then(function () {
      if (reg && m.role === 'super' && !superIn(reg, m.sid)) {
        A.leave();
        UI.toast(_t("Владелец сайта убрал вас из главных админов"));
        return 'lost';
      }
      if (!reg || m.role === 'main' || m.role === 'super') {
        // главный: если в брокерах старый или пустой список — разослать свой ещё раз
        return null;
      }
      var dev = A.dev();
      var banned = (reg.banned || []).some(function (b) { return b.id === dev; });
      var listed = (reg.admins || []).some(function (a) { return a.id === dev; });
      if (banned) {
        A.leave();
        UI.toast(m.role === 'pending' ? _t("Главный админ отклонил заявку") : _t("Главный админ удалил это устройство из админов"));
        return 'lost';
      }
      if (m.role === 'pending') {
        if (listed) { m.role = 'admin'; UI.store.set(K_ME, m); UI.toast(_t("Главный админ принял заявку — вы админ")); return 'ok'; }
        if (m.proof) publishAll(T_REQ + dev, JSON.stringify({ id: dev, name: m.name, t: m.t || Date.now(), proof: m.proof }), true).catch(function () { }); // заявка могла потеряться
        return null;
      }
      if (!listed && m.proof) { // старый админ без записи в списке: снова подаёт заявку, главный увидит его в «Заявках» и примет или отклонит
        m.role = 'pending'; UI.store.set(K_ME, m);
        publishAll(T_REQ + dev, JSON.stringify({ id: dev, name: m.name, t: m.t || Date.now(), proof: m.proof }), true).catch(function () { });
        UI.toast(_t("Вас нет в списке админов — заявка отправлена главному админу"));
        return 'ok';
      }
      if (!listed) { // в списке нет — прав нет (список ведёт главный)
        A.leave();
        UI.toast(_t("Главный админ удалил это устройство из админов"));
        return 'lost';
      }
      return null;
    });
  }
  A.republish = function () { // главный: разослать сохранённый список (если брокер его потерял)
    var r = A.reg();
    if (A.canManage() && r && r.sig) return publishAll(T_REG, JSON.stringify(r), true);
    return Promise.resolve();
  };

  /* ---------- окно «Настройки» ---------- */
  A.settings = function () {
    var w = document.createElement('div');
    w.className = 'modal-wrap'; w.id = 'setModal';
    function body() {
      var role = A.role();
      var head = '<h2>' + _t("Настройки") + '</h2><div class="set-sec"><h3>' + _t("Язык") + '</h3>' + UI.langSwitch('lang-sw-set') + '</div>' +
        '<div class="set-sec"><h3>' + _t("Снег и гирлянды на экране") + '</h3><button class="btn btn-ghost" type="button" id="snowTog">' + (UI.snowOn() ? _t("❄ Снег и гирлянды включены") : _t("Снег и гирлянды выключены")) + '</button></div>' +
        (/AlibabaApp\//.test(navigator.userAgent) ? '' : '<div class="set-sec"><h3>' + _t("Приложение для Android") + '</h3><p class="muted">' + _t("В нём Gemini и другие ИИ не видят экран игры.") + '</p><a class="btn btn-ghost" href="app/Alibaba.apk" download="TUR-TUR.apk">' + _t("Скачать приложение") + '</a></div>');
      if (role === 'pending') {
        return head + '<div class="set-sec"><h3>' + _t("Админ") + '</h3><p class="adm-badge">' + _t("⏳ Заявка отправлена: {0}", [UI.esc(A.name())]) + '</p><p class="muted">' +
          _t("Админом вы станете, когда главный админ примет заявку.") + '</p><button class="btn btn-yellow" type="button" id="admRe">' + _t("Проверить") + '</button>' +
          '<form class="set-sec adm-up" id="admForm" autocomplete="off"><h3>' + _t("Код главного админа") + '</h3>' +
          '<input id="admCode" class="adm-input" placeholder="' + _t("Код") + '" aria-label="' + _t("Код главного админа") + '" autocapitalize="characters" spellcheck="false">' +
          '<input id="admName" type="hidden" value="' + UI.esc(A.name()) + '"><p class="adm-err" id="admErr" role="alert"></p><button class="btn btn-ghost" type="submit" id="admGo">' + _t("Ввести код") + '</button></form>' +
          '<button class="adm-link danger" type="button" id="admOut">' + _t("Отменить заявку") + '</button></div><button class="btn btn-ghost" type="button" data-close="1">' + _t("Закрыть") + '</button>';
      }
      if (!role) {
        return head + '<form class="set-sec" id="admForm" autocomplete="off"><h3>' + _t("Админ") + '</h3><p class="muted">' +
          (/AlibabaApp\//.test(navigator.userAgent) ? _t("Чтобы открыть админ-панель в приложении, введите промокод админа здесь ещё раз — у приложения своя память.") + ' ' : '') +
          _t("Введите промокод админа один раз — это устройство запомнится.") + '</p>' +
          '<input id="admCode" class="adm-input" placeholder="' + _t("Промокод") + '" aria-label="' + _t("Промокод") + '" autocapitalize="characters" spellcheck="false">' +
          '<input id="admName" class="adm-input" maxlength="24" placeholder="' + _t("Ваше имя (для списка админов)") + '" aria-label="' + _t("Ваше имя") + '">' +
          '<p class="adm-err" id="admErr" role="alert"></p><button class="btn btn-yellow" type="submit" id="admGo">' + _t("Активировать") + '</button></form>' +
          '<button class="btn btn-ghost" type="button" data-close="1">' + _t("Закрыть") + '</button>';
      }
      return head + '<div class="set-sec"><h3>' + _t("Админ") + '</h3><p class="adm-badge">' + (role === 'main' ? _t("👑 Вы главный админ") + ' «' + UI.esc(A.name()) + '»' : role === 'super' ? _t("👑 Вы главный админ: {0}", [UI.esc(A.name())]) : _t("⭐ Вы админ: {0}", [UI.esc(A.name())])) + '</p>' +
        (A.canManage() ? '<button class="btn btn-yellow" type="button" id="admMain">' + _t("👑 Панель главного админа") + '</button>' : '') +
        '<button class="btn ' + (A.canManage() ? 'btn-ghost' : 'btn-yellow') + '" type="button" id="admOpen">' + _t("Открыть админ-панель") + '</button>' +
        (role !== 'main' ? '<form class="set-sec adm-up" id="admForm" autocomplete="off"><h3>' + _t("Код главного админа") + '</h3><p class="muted">' + _t("Если у вас есть код главного админа — введите его здесь.") + '</p>' +
          '<input id="admCode" class="adm-input" placeholder="' + _t("Код") + '" aria-label="' + _t("Код главного админа") + '" autocapitalize="characters" spellcheck="false">' +
          '<input id="admName" type="hidden" value="' + UI.esc(A.name()) + '"><p class="adm-err" id="admErr" role="alert"></p><button class="btn btn-ghost" type="submit" id="admGo">' + _t("Ввести код") + '</button></form>' : '') +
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
          if (r.ok) { UI.toast(r.role === 'pending' ? _t("Заявка отправлена главному админу") : r.role === 'admin' ? _t("Готово: вы админ") : _t("Вы главный админ")); draw(); return; }
          err.textContent = r.why === 'banned' ? _t("Это устройство удалено из админов") : r.why === 'nocrypto' ? _t("Браузер слишком старый") : r.why === 'moved' ? _t("Должность главного админа передана другому — этот код больше не работает") : r.why === 'net' ? _t("Нет связи — попробуйте ещё раз") : _t("Неверный промокод");
        }, function () { btn.disabled = false; err.textContent = _t("Нет связи — попробуйте ещё раз"); });
      });
      var sn = UI.$('#snowTog', w);
      if (sn) sn.addEventListener('click', function () { UI.setSnow(!UI.snowOn()); sn.textContent = UI.snowOn() ? _t("❄ Снег и гирлянды включены") : _t("Снег и гирлянды выключены"); });
      var re = UI.$('#admRe', w);
      if (re) re.addEventListener('click', function () { re.disabled = true; A.check().then(function () { draw(); }); });
      var mo = UI.$('#admMain', w);
      if (mo) mo.addEventListener('click', function () { w.remove(); FB.Admin.open('admins'); });
      var o = UI.$('#admOpen', w);
      if (o) o.addEventListener('click', function () { w.remove(); FB.Admin.open('games'); });
      var out = UI.$('#admOut', w);
      if (out) out.addEventListener('click', function () {
        UI.confirm(A.isPending() ? _t("Отменить заявку?") : A.isMain() ? _t("Выйти из главных админов? Вернуться можно только главным кодом.") : A.isSuper() ? _t("Выйти из главных админов? Вернуться можно только по вашему коду главного админа.") : _t("Выйти из админов на этом устройстве?"), _t("Выйти")).then(function (ok) { if (ok) { A.leave(); draw(); } });
      });
      var cd = UI.$('#admCode', w);
      if (cd) setTimeout(function () { cd.focus(); }, 50);
    }
    w.addEventListener('click', function (e) { if (e.target === w || e.target.closest('[data-close]')) w.remove(); });
    document.body.appendChild(w);
    draw();
  };

  /* Удалённый админ теряет права сам: проверка при возврате на вкладку и раз в полминуты (не главные) */
  var chk = 0;
  function watch() {
    if (chk || document.hidden || !(A.isAdmin() || A.isPending())) return;
    if (A.canManage()) { if (A.isMain()) { chk = 1; A.checkMoved().then(function (mv) { chk = 0; if (mv && FB.Admin && document.querySelector('.adm')) FB.Admin.open('games'); }, function () { chk = 0; }); } return; }
    chk = 1;
    A.check().then(function (r) { chk = 0; if (r === 'lost' && FB.UI && FB.UI.home && !document.querySelector('.game, .host, .ph')) { try { FB.UI.home(); } catch (e) { } } }, function () { chk = 0; });
  }
  setInterval(watch, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(watch, 300); });
})(window);

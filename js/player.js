/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* TUR TUR — экран игрока на телефоне. */
(function (root) {
  'use strict';
  var FB = root.FB, E = FB.Engine, UI = FB.UI, FX = FB.FX;
  var esc = UI.esc;
  var P = FB.Player = {};
  var ANS_COLORS = ['#6A4DFF', '#008F7A', '#E06A00', '#E0337F'];

  var net = null, code = null, pid = null, view = null, prof = null;
  var status = 'connecting', joinedSent = 0, myVote = null, picking = null;
  var shellBuilt = false, bodyKey = null, raf = 0, recvAt = 0, lastFxKey = null, changingTeam = false, kSent = null, kbSent = null;
  var KCOL = ['#E21B3C', '#1368CE', '#D89E00', '#26890C'], SHAPES = ['▲', '◆', '●', '■'];
  /* Защита текста от Gemini: вопрос и ответы — «бегущим шумом» (js/veil.js), иначе обычным текстом */
  var veilOn = false, appOnly = false;
  /* Приложение TUR TUR для Android: экран защищён самой системой, поэтому шум не нужен — обычный текст.
     Приложение = строка «AlibabaApp/» в User-Agent + мост AlibabaNative (версия 2+). Старое приложение просим обновить. */
  var UA = navigator.userAgent, APP_UA = /AlibabaApp\//.test(UA);
  var APP_VER = (function () { try { return APP_UA && root.AlibabaNative && root.AlibabaNative.ver ? Number(root.AlibabaNative.ver()) || 0 : 0; } catch (e) { return 0; } })();
  var IS_APP = APP_UA && APP_VER >= 2;
  var IS_ANDROID = /Android/i.test(UA) || !!(navigator.userAgentData && /android/i.test(navigator.userAgentData.platform || ''));
  var IS_IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  /* Телефон или планшет — даже если в браузере включена «Версия для ПК»: только сенсор и нет мыши */
  function isPhone() {
    var t; try { t = JSON.parse(localStorage.getItem('alibaba.devnet') || 'null'); } catch (e) { }
    if (t && !t.realphone) return false; // автотесты на компьютере
    var touchOnly = navigator.maxTouchPoints > 0 && !!root.matchMedia && !root.matchMedia('(any-pointer: fine)').matches;
    return IS_ANDROID || IS_IOS || APP_UA || touchOnly || /Mobile|Tablet/i.test(UA);
  }
  function needApp() { return appOnly && !IS_APP && isPhone() && !(IS_IOS && !APP_UA); } // айфоны всегда играют через сайт
  var APK = 'https://azaa29457-dot.github.io/Alibaba/app/Alibaba.apk';
  function VT(text, key, cls) { return veilOn && !IS_APP && FB.Veil ? FB.Veil.html(key, text, cls) : esc(text); }
  // Blooket: mine — личная часть (свой вопрос, свой ход), view — общая (таймер, лидеры)
  var mine = null, meAt = 0, wEnd = 0, wStep = null, bEnd = 0, bkPend = null, lastAlert = null, castT = null, lastStKey = null, lastBSt = null;

  P.savedSession = function () {
    var x = UI.store.get('alibaba.player', null);
    if (!x || !x.code || !x.pid) return null;
    if (Date.now() - (x.t || 0) > 8 * 3600 * 1000) return null;
    return x;
  };
  /* ---------- Одно устройство — один игрок ----------
     dev — постоянный номер устройства в этом браузере (localStorage + cookie): вторая вкладка или повторный вход
           с новым ником попадает в того же игрока.
     hw  — отпечаток «железа» (экран, процессор, память, видеочип, модель) — одинаков в разных браузерах одного телефона;
     bat — hw + заряд батареи сейчас: так разные браузеры одного телефона совпадают, а одинаковые телефоны одноклассников — почти никогда.
     priv — приватная (инкогнито) вкладка Chrome: в ней можно было бы завести второго игрока, поэтому из неё входить нельзя.
     Ничего из этого не показывается и не сохраняется в админке; IP и местоположение не используются. */
  var DEV = { dev: '', hw: '', bat: '', priv: false };
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  (function devInit() {
    try {
      var m = document.cookie.match(/(?:^|; )alibaba_dev=([a-z0-9]+)/);
      var id = UI.store.get('alibaba.dev', '') || (m && m[1]) || '';
      if (!id) id = 'd' + FB.Net.rid(14);
      UI.store.set('alibaba.dev', id);
      document.cookie = 'alibaba_dev=' + id + '; max-age=31536000; path=/; SameSite=Lax';
      DEV.dev = id;
    } catch (e) { }
    var gl = '';
    try {
      var c = document.createElement('canvas').getContext('webgl');
      var ext = c && c.getExtension('WEBGL_debug_renderer_info');
      gl = ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : (c ? c.getParameter(c.RENDERER) : '');
    } catch (e) { }
    var parts = [screen.width, screen.height, root.devicePixelRatio, navigator.hardwareConcurrency, navigator.deviceMemory, navigator.maxTouchPoints,
      (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), gl];
    var tst = null;
    try { tst = JSON.parse(localStorage.getItem('alibaba.devnet') || 'null'); } catch (e) { }
    if (tst && !tst.realdev) parts.push(Math.random()); // автотесты: много «телефонов» на одном компьютере
    function done(model) {
      DEV.hw = hash(parts.concat([model || '']).join('|'));
      if (navigator.getBattery) {
        navigator.getBattery().then(function (b) { DEV.bat = DEV.hw + '.' + Math.round(b.level * 100) + (b.charging ? 'c' : 'd'); }).catch(function () { });
      }
    }
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']).then(function (v) { done(v.model + ' ' + v.platformVersion); }).catch(function () { done(''); });
    } else done('');
    // приватная вкладка Chrome: у неё очень маленькое хранилище
    try {
      if (navigator.userAgentData && navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (e) {
          var lim = (performance.memory && performance.memory.jsHeapSizeLimit ? performance.memory.jsHeapSizeLimit * 2 : 1073741824);
          if (e && e.quota && e.quota < Math.min(lim, 1200000000) && !(tst && !tst.realpriv)) DEV.priv = true;
        }).catch(function () { });
      }
    } catch (e) { }
  })();

  function saveSession() {
    UI.store.set('alibaba.player', { code: code, pid: pid, name: prof.name, av: prof.av, t: Date.now() });
  }
  P.active = function () { return !!net; };
  P.debugMic = function () { return MIC; }; // для тестов
  P.debugState = function () { return { pid: pid, mine: mine, view: view, pend: bkPend, status: status }; }; // для тестов

  P.start = function (c) {
    if (FB.Veil) FB.Veil.start();
    P.stop(true);
    FB.Club.reset();code = String(c);
    var sess = P.savedSession();
    var same = sess && sess.code === code;
    pid = same ? sess.pid : 'p' + FB.Net.rid(11);
    prof = {
      name: same ? sess.name : FB.Club.current().name || (UI.store.get('alibaba.lastName', '') || ''),
      av: same && sess.av ? sess.av : FB.Club.current().av || E.AVATARS[Math.floor(Math.random() * E.AVATARS.length)]
    };
    view = null; status = 'connecting'; joinedSent = 0; myVote = null; picking = null;
    acAudioOff(); if (AC.wake) { try { AC.wake.release(); } catch (e) { } AC.wake = null; }
    mine = null; bkPend = null; wEnd = 0; wStep = null; bEnd = 0; lastAlert = null; lastStKey = null; clearTimeout(castT);
    shellBuilt = false; bodyKey = null; changingTeam = false;
    try { history.replaceState(null, '', location.pathname + '?code=' + code); } catch (e) { }
    simple('connecting', "<div class=\"spinner\" aria-hidden=\"true\"></div><h2>" + _t("Ищем игру {0}…", [esc(UI.fmtCode(code))]) + "</h2><p class=\"muted\">" + _t("Это занимает пару секунд.") + "</p>");
    FB.Net.ready().then(function (libs) {
      if (code !== String(c)) return;
      if (!libs.mqtt && !libs.peer) { failScreen(_t("Не удалось загрузить модули связи. Проверьте интернет и обновите страницу.")); return; }
      net = new FB.Net.ClientNet(code, pid, { onMsg: onMsg, onStatus: onStatus });
      net.connect();
    });
    FX._wantAwake = true; FX.keepAwake();
    root.addEventListener('pagehide', bye);
    document.addEventListener('visibilitychange', onVis);
  };
  P.stop = function (silent) {
    micStop(); acUnhold();
    acAudioOff(); if (AC.wake) { try { AC.wake.release(); } catch (e) { } AC.wake = null; }
    if (AC.away) { clearTimeout(AC.wait); AC.away = 0; AC.sent = 0; }
    if (net) { if (!silent) net.send({ t: 'bye' }); net.stop(); net = null; }
    if (raf) clearTimeout(raf);
    raf = 0;
    root.removeEventListener('pagehide', bye);
    document.removeEventListener('visibilitychange', onVis);
    FX._wantAwake = false;
  };
  function bye() { if (net) net.send({ t: 'bye' }); }
  function onVis() {
    if (document.visibilityState === 'visible' && net && !net.isOnline()) net.connect();
  }
  function leave() {
    P.stop(false);
    UI.store.del('alibaba.player');
    try { history.replaceState(null, '', location.pathname); } catch (e) { }
    UI.home();
  }

  function simple(name, inner, actions) {
    shellBuilt = false; bodyKey = null;
    UI.screen('player', '<div class="ph ph-simple"><div class="ph-simple-in">' + UI.wordmark('wordmark-sm') + '<div class="ph-msg ph-' + name + '">' + inner + '</div>' + (actions || '') + '</div></div>');
  }
  function failScreen(text, retry) {
    simple('fail', '<h2>' + esc(text) + '</h2>',
      "<div class=\"ph-actions\">" + (retry ? _t("<button class=\"btn btn-yellow btn-lg\" id=\"retryBtn\" type=\"button\">Попробовать снова</button>") : '') + "<button class=\"btn btn-ghost\" id=\"otherBtn\" type=\"button\">" + _t("Ввести другой код") + "</button></div>");
    var r = UI.$('#retryBtn');
    if (r) r.addEventListener('click', function () { P.start(code); });
    UI.$('#otherBtn').addEventListener('click', function () {
      P.stop(true);
      try { history.replaceState(null, '', location.pathname); } catch (e) { }
      UI.home();
    });
  }

  function onStatus(st) {
    status = st;
    if (st === 'notfound') {
      failScreen(_t("Игра с кодом {0} не найдена. Проверьте код на экране организатора — или игра ещё не создана.", [UI.fmtCode(code)]), true);
      if (net) { net.stop(); net = null; }
      return;
    }
    if (st === 'nolibs') { failScreen(_t("Не удалось загрузить модули связи. Обновите страницу."), true); return; }
    var b = UI.$('#phBanner');
    if (b) b.hidden = st === 'online';
  }

  function onMsg(m) {
    if(m.t==='tc-list'&&Array.isArray(m.rows)){
      FB.Club.absorb(m.rows);
      if(view&&me())render();return
    }
    if (m.t === 'me') { if (takeMe(m.s) && view) render(); return; }
    if (m.t === 'welcome' || m.t === 'state') {
      var s = m.s;
      if (m.ac !== undefined) AC.on = m.ac !== false;
      if (m.veil !== undefined) veilOn = !!m.veil;
      if (m.app !== undefined) appOnly = !!m.app;
      if (m.ack) AC.ack = true; // организатор умеет снимать блокировку «Понятно»
      if (m.okm && pid && code && m.okm[pid]) acSetFree(m.okm[pid]);
      if (!s || (!s.teams && s.kind !== 'kahoot' && s.kind !== 'blooket' && s.kind !== 'traitor')) return;
      if (m.me !== undefined) takeMe(m.me);
      if (view && s.id === view.id && s.v < view.v) { if (m.me) render(); return; }
      view = s; FB.Club.finish(view,pid); recvAt = Date.now();
      if (pid && code) acHold(false);
      if (s.left != null) { var ne = recvAt + s.left; bEnd = (bEnd && Math.abs(ne - bEnd) < 2000) ? Math.min(bEnd, ne) : ne; } else bEnd = 0;
      if (s.cfg && s.cfg.theme) UI.applyTheme(s.cfg.theme);
      render();
      return;
    }
    if (m.t === 'samedev' || m.t === 'nojoin') {
      if (m.to && m.to !== pid) return;
      joinedSent = 0;
      var kc2 = code, other = m.other;
      P.stop(true);
      if (m.t === 'samedev' && other && other.pid) {
        simple('samedev', '<h2>' + _t("С этого телефона уже играет «{0}»", [esc(other.name)]) + '</h2><p class="muted">' + _t("Одно устройство — один игрок.") + '</p>',
          '<div class="ph-actions"><button class="btn btn-yellow btn-lg" id="contBtn" type="button">' + _t("Продолжить как «{0}»", [esc(other.name)]) + '</button><button class="btn btn-ghost" id="homeBtn" type="button">' + _t("На главную") + '</button></div>');
        UI.$('#contBtn').addEventListener('click', function () {
          UI.store.set('alibaba.player', { code: kc2, pid: other.pid, name: other.name, av: other.av, t: Date.now() });
          FX.unlock(); P.start(kc2);
        });
      } else {
        if (m.why === 'app' || m.why === 'ios') { appOnly = true; appScreen(); return; }
        var why = m.why === 'private' ? _t("Из приватной (инкогнито) вкладки входить нельзя. Открой игру в обычной вкладке.") :
          _t("С этого телефона уже кто-то играет в другой вкладке или другом браузере. Одно устройство — один игрок.");
        simple('nojoin', '<h2>' + _t("Войти нельзя") + '</h2><p class="muted">' + why + '</p>',
          '<div class="ph-actions"><button class="btn btn-ghost" id="homeBtn" type="button">' + _t("На главную") + '</button></div>');
      }
      UI.$('#homeBtn').addEventListener('click', function () { try { history.replaceState(null, '', location.pathname); } catch (e) { } UI.home(); });
      return;
    }
    if (m.t === 'nametaken') {
      if (m.to && m.to !== pid) return;
      joinedSent = 0;
      render();
      var ne = UI.$('#nameErr'), ni = UI.$('#nameInput');
      if (ne) ne.textContent = _t("Ник «{0}» уже занят — придумай другой", [m.name || '']);
      if (ni) { ni.focus(); ni.select(); }
      return;
    }
    if (m.t === 'terr') { // команду создать/вступить не вышло
      if (m.to && m.to !== pid) return;
      sqPend = 0; sqErr = SQ_ERR[m.why] || ''; render();
      return;
    }
    if (m.t === 'luckl') { // «Удача»: список игроков и их удача (только для главного админа)
      if (m.to && m.to !== pid) return;
      if (!FB.Luck) return;
      if (m.err === 'lock') UI.toast(_t("Этого игрока настроил владелец сайта — менять нельзя"));
      if (m.err && m.err !== 'lock') FB.Luck.update(luckErr(m.err === 'sig' ? _t("Компьютер не принял подпись главного админа") : _t("Команда устарела — попробуй ещё раз")));
      else if (m.list) FB.Luck.update({ list: m.list, fish: !!m.fish, unit: m.unit || '' });
      return;
    }
    if (m.t === 'acok') { // организатор нажал «Понятно» — снимаем блокировку
      if (m.to && m.to !== pid) return;
      if (pid && code) acSetFree(m.n);
      return;
    }
    if (m.t === 'kicked') {
      if (m.to && m.to !== pid) return; // это про другого игрока
      var kc = code;
      P.stop(true); UI.store.del('alibaba.player');
      simple('kicked', _t("<h2>Организатор удалил вас из игры</h2><p class=\"muted\">Можно войти снова с новым ником.</p>"),
        "<div class=\"ph-actions\"><button class=\"btn btn-yellow btn-lg\" id=\"againBtn\" type=\"button\">" + _t("Войти снова") + "</button><button class=\"btn btn-ghost\" id=\"homeBtn\" type=\"button\">" + _t("На главную") + "</button></div>");
      UI.$('#againBtn').addEventListener('click', function () { FX.unlock(); P.start(kc); });
      UI.$('#homeBtn').addEventListener('click', function () { try { history.replaceState(null, '', location.pathname); } catch (e) { } UI.home(); });
      return;
    }
    if (m.t === 'closed') {
      P.stop(true); UI.store.del('alibaba.player');
      simple('closed', _t("<h2>Организатор закрыл игру</h2><p class=\"muted\">Спасибо за игру!</p>"), _t("<div class=\"ph-actions\"><button class=\"btn btn-yellow\" id=\"homeBtn\" type=\"button\">На главную</button></div>"));
      UI.$('#homeBtn').addEventListener('click', function () { try { history.replaceState(null, '', location.pathname); } catch (e) { } UI.home(); });
    }
  }

  /* ---------- Античит ----------
     Сайт не видит другие приложения, но замечает, что игра потеряла экран, фокус или звук:
       hide  — игра ушла с экрана (другое приложение, вкладка, Gemini во весь экран) дольше 1,2 с;
       over  — поверх игры что-то открыто (Gemini, «Обвести и найти», шторка) дольше 3 с —
               быстро дёрнуть шторку можно, это не считается;
       split — экран разделён с другим приложением дольше 1,5 с;
       audio — тихий фоновый звук игры остановила система ради другого звука или микрофона (0,3 с):
               значит, говорит/слушает голосовой помощник (Gemini Live) или идёт звонок.
     Случайный миг (жест на айфоне, шторка на секунду) не считается.
     Экран во время игры не гаснет сам (Wake Lock), чтобы не было ложных «выходов».
     Каждое нарушение — сразу окошко у организатора и 10 с без ответов. */
  var AC = { on: true, away: 0, kind: null, area: 0, lock: 0, t: null, wait: null, sent: 0, shown: false,
    audio: null, audioOk: false, ourPause: false, retry: null, wake: null };
  var AC_MIN = { hide: 1200, over: 3000, split: 1500, audio: 300, mic: 200 };
  function acKey() { return 'alibaba.ac.' + code + '.' + pid; }
  function acN() { return Number(UI.store.get(acKey(), 0)) || 0; }
  function acLive() { return AC.on && net && view && view.phase && view.phase !== 'lobby' && view.phase !== 'end' && !!me(); }
  function acTyping() { var a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); }
  function acStart(kind) {
    if (!acLive()) return;
    if (AC.away) {
      // поверх игры что-то было, а теперь игра совсем ушла с экрана — считаем как выход
      if (kind === 'hide' && AC.kind === 'over') { AC.kind = 'hide'; if (!AC.sent) acArm(); }
      return;
    }
    AC.away = Date.now(); AC.kind = kind; AC.sent = 0; AC.shown = false;
    acArm();
  }
  function acArm() {
    clearTimeout(AC.wait);
    AC.wait = setTimeout(acCommit, Math.max(0, AC_MIN[AC.kind] - (Date.now() - AC.away)));
  }
  function acCommit() {
    if (!AC.away || AC.sent || !acLive()) return;
    acReport(AC.kind, Date.now() - AC.away);
    if (!document.hidden && (AC.kind === 'split' || AC.kind === 'audio' || AC.kind === 'mic' || AC.kind === 'rec' || AC.kind === 'speak')) acShow(); // игрок на странице — блокируем сразу
  }
  function acReport(kind, dur) {
    var n = acN() + 1;
    UI.store.set(acKey(), n);
    AC.sent = n;
    AC.msg = { t: 'cheat', n: n, kind: kind, sec: Math.round(dur / 1000) };
    net.send(AC.msg); // организатор узнаёт сразу, даже если игрок ещё не вернулся
  }
  function acEnd() {
    if (!AC.away) return;
    clearTimeout(AC.wait);
    var dur = Date.now() - AC.away, kind = AC.kind;
    AC.away = 0;
    if (!AC.sent && dur >= AC_MIN[kind] && acLive()) acReport(kind, dur);
    if (AC.sent) {
      if (AC.msg && acLive()) net.send(AC.msg); // повтор на случай, если в фоне связь спала (организатор не посчитает дважды)
      if (!AC.shown) acShow();
    }
    AC.sent = 0;
  }
  /* После нарушения экран заблокирован, пока организатор не нажмёт «Понятно» (переживает перезагрузку страницы) */
  function acLk() { return Number(UI.store.get(acKey() + '.lk', 0)) || 0; }
  function acFree() { return Number(UI.store.get(acKey() + '.free', 0)) || 0; }
  function acSetFree(n) {
    n = Number(n) || 0;
    if (n > acFree()) UI.store.set(acKey() + '.free', n);
    if (acLk() <= acFree()) acUnhold();
  }
  function acShow() {
    AC.shown = true;
    var n = AC.sent || acN();
    if (n > acLk()) UI.store.set(acKey() + '.lk', n);
    acHold(true);
  }
  function acHold(buzz) {
    if (!acLive() || acLk() <= acFree()) return;
    if (!document.getElementById('acOv')) {
      var el = document.createElement('div');
      el.id = 'acOv'; el.className = 'ac-ov bad'; el.setAttribute('role', 'alertdialog');
      el.innerHTML = '<div class="ac-box"><b class="ac-ic">⛔</b><h2>' + _t("Нарушение") + '</h2><p>' +
        _t("Организатор игры получил сообщение.") + '</p><p class="ac-small">' + _t("Отвечать можно, когда организатор нажмёт «Понятно».") + '</p></div>';
      document.body.appendChild(el);
      if (buzz) FX.vibrate([200, 80, 200]);
    }
    if (AC.hold) return;
    AC.rs = AC.holdAt = Date.now();
    AC.hold = setInterval(function () {
      if (!acLive() || acLk() <= acFree()) { acUnhold(); return; }
      if (!AC.ack && Date.now() - AC.holdAt > 10000) { acSetFree(acLk()); return; } // старая версия у организатора — как раньше, 10 с
      if (Date.now() - AC.rs > 2000) { // напоминаем организатору (он мог перезагрузить страницу); уже прощённым он ответит «acok»
        AC.rs = Date.now();
        net.send(AC.msg && AC.msg.n === acLk() ? AC.msg : { t: 'cheat', n: acLk(), kind: 'again', sec: 0 });
      }
    }, 1000);
  }
  function acUnhold() {
    clearInterval(AC.hold); AC.hold = null; AC.lock = 0; AC.shown = false;
    var el = document.getElementById('acOv');
    if (el) el.remove();
  }

  /* Тихий фоновый звук: почти неслышный шум. Пока он играет, телефон «занят» звуком игры.
     Если система его остановила, а игрок на странице, — звук или микрофон забрало другое приложение. */
  function acNoise() {
    var rate = 8000, n = rate * 6, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf);
    function str(o, t) { for (var i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); }
    str(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.round((Math.random() * 2 - 1) * 8), true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function acAudioOn() {
    if (!acLive() || IS_APP) return; // в приложении звук сторожит само приложение (аудиофокус)
    try {
      if (!AC.audio) {
        var a = AC.audio = document.createElement('audio');
        a.id = 'acAudio'; a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', ''); a.src = acNoise();
        a.style.display = 'none';
        document.body.appendChild(a);
        a.addEventListener('playing', function () { AC.audioOk = true; if (AC.away && AC.kind === 'audio') acEnd(); });
        a.addEventListener('pause', function () {
          if (AC.ourPause) { AC.ourPause = false; return; }
          if (!AC.audioOk || !acLive() || document.hidden) return; // ушёл из игры — это посчитает «hide»
          acStart('audio');
          clearTimeout(AC.retry);
          AC.retry = setTimeout(acAudioOn, 2000); // возвращаем звук игры себе
        });
        if ('mediaSession' in navigator && root.MediaMetadata) {
          navigator.mediaSession.metadata = new MediaMetadata({ title: _t("TUR TUR — идёт игра"), artist: _t("Не выходи из игры") });
        }
      }
      if (AC.audio.paused) AC.audio.play().catch(function () { AC.retry = setTimeout(acAudioOn, 2000); });
    } catch (e) { }
  }
  function acAudioOff() {
    clearTimeout(AC.retry);
    if (AC.audio && !AC.audio.paused) { AC.ourPause = true; AC.audio.pause(); }
  }
  function acWake() {
    if (!acLive() || AC.wake || !navigator.wakeLock || document.hidden) return;
    navigator.wakeLock.request('screen').then(function (w) { AC.wake = w; w.addEventListener('release', function () { AC.wake = null; }); }).catch(function () { });
  }
  function acSync() { // вызывается при каждой отрисовке: включает защиту только во время игры
    micSync();
    if (acLive()) { acAudioOn(); acWake(); }
    else {
      acAudioOff();
      if (AC.wake) { try { AC.wake.release(); } catch (e) { } AC.wake = null; }
      if (AC.away) { clearTimeout(AC.wait); AC.away = 0; AC.sent = 0; }
    }
  }
  /* В приложении античит жёстче: поверх игры — 1,5 с, выход — 1 с, чужая запись микрофона (Gemini Live, голосовые ИИ) — 1 с */
  if (IS_APP) { AC_MIN.over = 1500; AC_MIN.hide = 1000; }
  AC_MIN.rec = 1000; AC_MIN.speak = 250; AC_MIN.again = 0;
  var REC = { n: 0, game: null, speak: false };
  function speakCheck() {
    if (REC.speak && acLive()) {
      if (!AC.away) acStart('speak');
      else if (AC.kind !== 'speak') { // ИИ заговорил, пока уже шло другое нарушение — сообщаем отдельно и сразу
        if (!AC.sent) { AC.kind = 'speak'; acArm(); }
        else if (!REC.told) { REC.told = true; acReport('speak', 0); acShow(); }
      }
    } else {
      if (!REC.speak) REC.told = false;
      if (!REC.speak && AC.kind === 'speak' && AC.away) acEnd();
    }
  }
  function recCheck(n) {
    if (typeof n === 'number') REC.n = n;
    var others = REC.n - (micLive() ? 1 : 0);
    if (others > 0 && acLive()) { if (!AC.away) acStart('rec'); }
    else if (AC.kind === 'rec' && AC.away) acEnd();
  }
  root.AlibabaApp = {
    focus: function (has) { if (has) { if (!document.hidden && AC.kind !== 'audio' && AC.kind !== 'split' && AC.kind !== 'mic' && AC.kind !== 'rec' && AC.kind !== 'speak') acEnd(); } else acStart('over'); },
    visible: function (v) { if (v) { acEnd(); recCheck(); } else acStart('hide'); },
    rec: function (n) { if (n >= 0) recCheck(n); },
    aud: function (lost, assist) { REC.speak = !!(lost || assist); speakCheck(); } // другое приложение забрало звук или говорит ассистент
  };
  if (IS_APP) setInterval(function () {
    var live = acLive();
    if (live !== REC.game) { REC.game = live; try { root.AlibabaNative.game(live); } catch (e) { } } // во время игры — весь экран, без шторки
    try { var n = root.AlibabaNative.rec(); if (n >= 0) recCheck(n); } catch (e) { }
    try { if (root.AlibabaNative.aud) { var a = String(root.AlibabaNative.aud()).split(','); REC.speak = a[0] === 'true' || a[1] === 'true'; speakCheck(); } } catch (e) { }
  }, 1000);
  document.addEventListener('pointerdown', function () {
    if (acLive() && (!AC.audio || AC.audio.paused)) acAudioOn();
    if (MIC.ctx && MIC.ctx.state !== 'running' && MIC.ctx.resume) MIC.ctx.resume().catch(function () { });
  }, true);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) acStart('hide');
    else { if (document.hasFocus()) acEnd(); acSync(); }
  });
  root.addEventListener('blur', function () { acStart(document.hidden ? 'hide' : 'over'); });
  root.addEventListener('focus', function () { if (!document.hidden && AC.kind !== 'audio' && AC.kind !== 'split' && AC.kind !== 'mic') acEnd(); });
  root.addEventListener('pagehide', function () { acStart('hide'); });
  root.addEventListener('resize', function () {
    if (acTyping()) return; // открылась клавиатура
    var a = root.innerWidth * root.innerHeight;
    if (!acLive() || a > AC.area) { AC.area = Math.max(AC.area, a); if (AC.kind === 'split') acEnd(); return; }
    if (a < AC.area * 0.62) acStart('split');
    else if (AC.kind === 'split' && a > AC.area * 0.8) acEnd();
  });

  /* ---------- Микрофон (против голосового Gemini) ----------
     Во время игры сайт держит микрофон телефона. Звук НЕ записывается и никуда не отправляется:
     проверяется только, не забрало ли микрофон другое приложение.
     Когда голосовой помощник (Gemini Live) или звонок забирает микрофон, система отдаёт сайту «пустой» звук
     (ровно нули) или помечает его как выключенный (mute) — это нарушение «mic».
     Запретил доступ к микрофону во время игры — организатор сразу удаляет игрока (делается автоматически). */
  var TESTNET = (function () { try { return JSON.parse(localStorage.getItem('alibaba.devnet') || 'null'); } catch (e) { return null; } })();
  var MIC = { stream: null, ctx: null, an: null, buf: null, zero: 0, t: null, grace: 0, busy: false, starting: null, off: false };
  function micNeed() { return AC.on && !(TESTNET && !TESTNET.realmic); }
  function micLive() { var tr = MIC.stream && MIC.stream.getAudioTracks()[0]; return !!tr && tr.readyState === 'live'; }
  function micStart() {
    if (micLive()) return Promise.resolve('ok');
    if (MIC.starting) return MIC.starting;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve('nomic');
    MIC.starting = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false }).then(function (st) {
      MIC.stream = st; MIC.zero = 0; MIC.grace = Date.now() + 1500;
      var tr = st.getAudioTracks()[0];
      tr.addEventListener('mute', function () { if (acLive() && !document.hidden && Date.now() > MIC.grace) acStart('mic'); });
      tr.addEventListener('unmute', function () { if (AC.away && AC.kind === 'mic') acEnd(); });
      tr.addEventListener('ended', function () { MIC.stream = null; if (acLive() && !MIC.off) micAgain(); });
      try {
        var Ctx = root.AudioContext || root.webkitAudioContext;
        if (!MIC.ctx) MIC.ctx = new Ctx();
        if (MIC.ctx.resume) MIC.ctx.resume().catch(function () { });
        var src = MIC.ctx.createMediaStreamSource(st);
        MIC.an = MIC.ctx.createAnalyser(); MIC.an.fftSize = 2048; src.connect(MIC.an);
        MIC.buf = new Float32Array(MIC.an.fftSize);
      } catch (e) { MIC.an = null; }
      clearInterval(MIC.t); MIC.t = setInterval(micTick, 100);
      MIC.starting = null;
      return 'ok';
    }, function (e) {
      MIC.starting = null;
      var n = e && e.name;
      return (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') ? 'denied' : (n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nomic' : 'busy');
    });
    return MIC.starting;
  }
  /* Голос у самого телефона. Если Gemini Live делит микрофон с игрой, «пустого» звука нет — зато слышно,
     как игрок говорит прямо в телефон и как телефон отвечает ему вслух. Громкий голос вплотную к телефону
     держится секундами, а шум класса и выкрики — тише и короче. Считаем только во время вопросов Kahoot и Blooket
     (в «Предателе» и командной игре обсуждать вслух можно). Это подозрение: организатор получает сообщение,
     ответы не блокируются. Звуки самой игры не считаются. */
  var VOICE = { lv: [], hist: [], cool: 0, fbuf: null, n: 0, floor: null };
  function voiceTime() {
    if (!view || !acLive()) return false;
    if (view.kind === 'kahoot') return view.phase === 'q' || view.phase === 'get';
    if (view.kind === 'blooket') return view.phase === 'play';
    return false;
  }
  function voiceCheck(rms) {
    var db = rms > 0 ? 20 * Math.log10(rms) : -120;
    VOICE.hist.push(db); if (VOICE.hist.length > 600) VOICE.hist.shift(); // минута — уровень фона класса
    if (++VOICE.n % 10 === 0 || VOICE.floor == null) { // раз в секунду
      var sorted = VOICE.hist.slice().sort(function (x, y) { return x - y; });
      // фон не выше −42 дБ: долгий разговор с Gemini не должен «поднять» порог так, что голос перестанет ловиться
      VOICE.floor = Math.min(sorted[Math.floor(sorted.length * 0.1)] || -60, -42);
    }
    var speech = false;
    if (db > -30 && db > VOICE.floor + 18) { // громко относительно фона
      if (!VOICE.fbuf) VOICE.fbuf = new Float32Array(MIC.an.frequencyBinCount);
      MIC.an.getFloatFrequencyData(VOICE.fbuf);
      var hz = MIC.ctx.sampleRate / MIC.an.fftSize, band = 0, all = 0;
      for (var i = 1; i < VOICE.fbuf.length; i++) { var pw = Math.pow(10, VOICE.fbuf[i] / 10); all += pw; if (i * hz >= 250 && i * hz <= 3800) band += pw; }
      speech = all > 0 && band / all > 0.6; // основная энергия — в полосе голоса
    }
    if (FX._busy && Date.now() < FX._busy) speech = false; // играет звук самой игры
    VOICE.lv.push(speech ? 1 : 0); if (VOICE.lv.length > 30) VOICE.lv.shift();
    var on = VOICE.lv.reduce(function (s2, x) { return s2 + x; }, 0);
    MIC.voice = on / 10;
    if (on >= 15 && voiceTime() && Date.now() > VOICE.cool && !document.hidden) { // ≥ 1,5 с громкого голоса за последние 3 с
      VOICE.cool = Date.now() + 15000; VOICE.lv = [];
      var n = acN() + 1;
      UI.store.set(acKey(), n);
      net.send({ t: 'cheat', n: n, kind: 'voice', sec: 2 });
    }
  }
  function micTick() {
    if (!MIC.an || !micLive()) return;
    if (!MIC.ctx || MIC.ctx.state !== 'running') { if (MIC.ctx && MIC.ctx.resume) MIC.ctx.resume().catch(function () { }); return; } // без звукового движка мерить нельзя
    MIC.an.getFloatTimeDomainData(MIC.buf);
    var mx = 0, sq = 0;
    for (var i = 0; i < MIC.buf.length; i++) { var v = MIC.buf[i] < 0 ? -MIC.buf[i] : MIC.buf[i]; if (v > mx) mx = v; sq += v * v; }
    MIC.level = mx;
    if (mx > 0) {
      MIC.zero = 0; MIC.busy = false; MIC.heard = true;
      if (AC.away && AC.kind === 'mic') acEnd();
      try { voiceCheck(Math.sqrt(sq / MIC.buf.length)); } catch (e) { }
      return;
    }
    MIC.zero++;
    if (MIC.zero >= 15 && MIC.heard) { // 1,5 с «мёртвой» тишины после живого звука: микрофон забрали
      MIC.busy = true;
      if (acLive() && !document.hidden && Date.now() > MIC.grace) acStart('mic');
    }
  }
  function micStop() {
    clearInterval(MIC.t); MIC.t = null;
    if (MIC.stream) { MIC.off = true; MIC.stream.getTracks().forEach(function (t) { t.stop(); }); MIC.off = false; }
    MIC.stream = null; MIC.an = null; MIC.zero = 0; MIC.busy = false;
  }
  function micAgain() { // во время игры микрофона нет — пробуем снова; запрет — удаление из игры
    micStart().then(function (r) {
      if (r === 'ok' || !acLive()) return;
      if (r === 'denied' || r === 'nomic') { if (net) net.send({ t: 'micoff' }); }
      else { acStart('mic'); setTimeout(function () { if (acLive() && !micLive()) micAgain(); }, 3000); }
    });
  }
  function micSync() {
    if (!micNeed()) return;
    if (acLive()) { if (!micLive() && !MIC.starting) micAgain(); }
    else if (view && view.phase === 'end') micStop();
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { MIC.grace = Date.now() + 2000; MIC.zero = 0; } });

  function takeMe(x) {
    if (!x || x.id !== pid) return false;
    // старые данные отбрасываем, но если игрок заново вошёл (после удаления), счёт версий начинается сначала
    if (mine && x.jn === mine.jn && x.pv < mine.pv) return false;
    if (bkPend && x.step !== bkPend.step) bkPend = null;
    mine = x; meAt = Date.now();
    // конец ожидания: из нескольких оценок берём самую раннюю (задержка сети только сдвигает её позже) — цифры не скачут
    if (x.wait != null) { var we = meAt + x.wait; wEnd = (wEnd && wStep === x.step && Math.abs(we - wEnd) < 1500) ? Math.min(wEnd, we) : we; wStep = x.step; } else { wEnd = 0; wStep = null; }
    return true;
  }
  function me() {
    if (!view) return null;
    for (var i = 0; i < view.players.length; i++) if (view.players[i].id === pid) return view.players[i];
    return null;
  }

  /* ---------- Рендер ---------- */
  function render() {
    if (!view) return;
    acSync();
    FX.setPack(view.kind === 'kahoot' ? 'kh' : 'bz');
    if (view.kind === 'kahoot') { renderK(); return; }
    if (view.kind === 'blooket') { renderB(); return; }
    if (view.kind === 'traitor') { renderT(); return; }
    var my = me();
    if (!my) {
      if (joinedSent && Date.now() - joinedSent < 5000) return; // ждём подтверждения
      profileScreen();
      return;
    }
    prof.team = my.team;
    saveSession();
    buildShell();
    updateShell(my);
    var key = bodyKeyFor(my);
    var main = UI.$('#phMain');
    if (key !== bodyKey) {
      bodyKey = key;
      main.className = 'ph-main k-' + key.split(':')[0];
      main.innerHTML = '';
      main._html = null;
      if (key.indexOf('q:') === 0) myVote = myVote && myVote.tile === view.cur.tile ? myVote : null;
      if (key.indexOf('board:') !== 0) picking = null;
    }
    UI.patch(main, bodyHtml(my));
    var wv = UI.$('#phWinVideo');
    if (wv && !wv.firstChild) UI.winVideo(wv);
    fxFor(my);
  }

  function sendJoin(team) {
    if (micNeed() && !micLive()) {
      try { if (!MIC.ctx) MIC.ctx = new (root.AudioContext || root.webkitAudioContext)(); MIC.ctx.resume(); } catch (e) { } // айфон: звуковой движок запускается только по нажатию
      joinedSent = Date.now();
      var fail = function (msg) {
        joinedSent = 0; render();
        var err = UI.$('#nameErr');
        if (err) err.textContent = msg;
      };
      micStart().then(function (r) {
        if (r === 'ok') {
          setTimeout(function () { // не занят ли микрофон уже (Gemini Live включили заранее)
            if (!net) return;
            sendJoin(team);
            simple('joining', _t("<div class=\"spinner\" aria-hidden=\"true\"></div><h2>Присоединяемся…</h2>"));
          }, 900);
          return;
        }
        fail(r === 'denied' ? _t("Разреши доступ к микрофону — без него в игру нельзя (античит). Звук не записывается и никуда не отправляется.") :
          r === 'nomic' ? _t("На этом устройстве нет микрофона, а без него в игру нельзя (античит).") :
          _t("Микрофон занят другим приложением (например, Gemini). Закрой его и нажми ещё раз."));
      });
      return false;
    }
    joinedSent = Date.now();
    prof.team = team;
    UI.store.set('alibaba.lastName', prof.name);
    net.send({ t: 'join', name: prof.name, team: team, av: prof.av, dev: DEV.dev, hw: DEV.hw, bat: DEV.bat, priv: DEV.priv, app: IS_APP, android: IS_ANDROID, phone: isPhone(), ios: IS_IOS && !APP_UA });
    FB.Club.send(net,code,pid,prof.name,prof.av);
    setTimeout(function () { if (view && !me() && joinedSent && Date.now() - joinedSent >= 4900) { joinedSent = 0; render(); } }, 5000);
  }

  function appScreen() {
    if (IS_IOS && !APP_UA) {
      simple('needapp', '<div class="app-need"><div class="app-ic" aria-hidden="true">📵</div><h2>' + _t("С телефона — только через приложение") + '</h2><p class="muted">' +
        _t("Приложение TUR TUR есть только для Android. С айфона в эту игру не войти — попроси организатора разрешить айфоны в настройках игры или играй с Android.") + '</p></div>', '');
      return;
    }
    if (APP_UA) {
      simple('needapp', '<div class="app-need"><div class="app-ic" aria-hidden="true">🔄</div><h2>' + _t("Обнови приложение TUR TUR") + '</h2><p class="muted">' +
        _t("В новой версии античит сильнее. Скачай и установи её поверх старой — ничего удалять не нужно.") + '</p></div>',
        '<div class="ph-actions"><a class="btn btn-yellow btn-lg" href="' + APK + '">' + _t("Скачать приложение") + '</a></div>');
      return;
    }
    var link = 'intent://azaa29457-dot.github.io/Alibaba/?code=' + encodeURIComponent(code) + '#Intent;scheme=https;package=kz.alibaba.quiz;S.browser_fallback_url=' + encodeURIComponent(APK) + ';end';
    simple('needapp', '<div class="app-need"><div class="app-ic" aria-hidden="true">📱</div><h2>' + _t("Эта игра — только через приложение TUR TUR") + '</h2><p class="muted">' +
      _t("В приложении вопросы видны как обычно, а Gemini и другие ИИ видят только чёрный экран. Это бесплатно и весит меньше 1 МБ.") + '</p>',
      '<div class="ph-actions"><a class="btn btn-yellow btn-lg" href="' + link + '">' + _t("Открыть в приложении") + '</a>' +
      '<a class="btn btn-ghost" href="' + APK + '" download="TUR-TUR.apk">' + _t("Скачать приложение") + '</a></div>' +
      '<ol class="app-steps"><li>' + _t("Нажми «Скачать приложение» и открой файл TUR-TUR.apk.") + '</li><li>' + _t("Если телефон спросит — разреши установку из этого источника.") + '</li><li>' + _t("Открой TUR TUR и введи код {0}.", ['<b>' + esc(code) + '</b>']) + '</li></ol>');
  }
  function profileScreen() {
    if (needApp()) { appScreen(); return; } // с телефона — только из приложения
    shellBuilt = false; bodyKey = null;
    var started = view.phase !== 'lobby';
    var existing = UI.$('.ph-profile');
    if (E.AVATARS.indexOf(prof.av) < 0) prof.av = E.AVATARS[Math.floor(Math.random() * E.AVATARS.length)];
    var isK = view.kind === 'kahoot' || view.kind === 'blooket' || view.kind === 'traitor';
    var teamsHtml = isK ? _t("<button type=\"button\" class=\"btn btn-yellow btn-lg k-join\" data-team=\"0\">Войти в игру</button>") : view.teams.map(function (t, i) {
      return '<button type="button" class="ph-team-btn" data-team="' + i + '" style="--tc:' + t.color + '">' +
        '<span class="dot"></span><b>' + esc(t.name) + '</b><span class="n">' + t.players + '</span></button>';
    }).join('');
    if (existing) { UI.patch(UI.$('#phTeams'), teamsHtml); return; }
    UI.screen('player',
      "<div class=\"ph ph-profile\"><div class=\"ph-simple-in\">" + UI.langSwitch('ph-lang') + UI.wordmark('wordmark-sm') + "<p class=\"ph-game\">" + _t("Игра <b>{0}</b>: {1}", [esc(UI.fmtCode(code)), esc(view.title)]) + "</p>" + (started ? '<p class="ph-note">' + (isK ? _t("Игра уже идёт — можно присоединиться.") : _t("Игра уже идёт — можно присоединиться к команде.")) + '</p>' : '') + (view.kind === 'traitor' ? _t("<p class=\"ph-note bk-pgame\"><img src=\"img/tr/traitor.svg\" alt=\"\"><span><b>Предатель</b>Среди вас прячется предатель. Отвечай на вопросы, собирай улики и вычисли его!</span></p>") : '') + (view.kind === 'blooket' ? '<p class="ph-note bk-pgame"><img src="' + FB.Blooket.image(FB.Blooket.GAMES[view.game].img) + '" alt=""><span><b>' + esc(FB.Blooket.GAMES[view.game].name) + '</b>' + esc(FB.Blooket.GAMES[view.game].about) + '</span></p>' : '') + "<label class=\"lbl\" for=\"nameInput\">" + _t("Твой ник") + "</label><div class=\"name-row\">" + _t("<span class=\"av-cur\" id=\"avCur\">{0}</span><input id=\"nameInput\" maxlength=\"20\" autocomplete=\"nickname\" placeholder=\"Придумай ник\" value=\"{1}\">", [FB.Club.avatar({...FB.Club.current(),av:prof.av}), esc(prof.name)]) + "</div><p class=\"form-err\" id=\"nameErr\" role=\"alert\"></p><p class=\"lbl\">" + _t("Выбери аватарку") + "</p><div class=\"av-grid\" id=\"avGrid\" role=\"radiogroup\">" + E.AVATARS.map(function (a) {
          var on = a === prof.av;
          return '<button type="button" role="radio" aria-checked="' + on + '" class="av-opt' + (on ? ' on' : '') + '" data-av="' + a + '" aria-label="' + esc(E.AVATAR_NAMES[a]) + '">' + UI.avImg(a) + '</button>';
        }).join('') + "</div>" + (isK ? '' : _t("<p class=\"lbl\">Выбери команду</p>")) + "<div class=\"ph-teams\" id=\"phTeams\">" + teamsHtml + "</div></div></div>");
    UI.$('#avGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-av]');
      if (!b) return;
      prof.av = b.getAttribute('data-av');
      UI.$$('#avGrid .av-opt').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
      UI.$('#avCur').innerHTML = UI.avImg(prof.av);FB.Club.current().photo='';
      FX.unlock(); FX.play('click');
    });
    UI.$('#phTeams').addEventListener('click', function (e) {
      var b = e.target.closest('[data-team]');
      if (!b) return;
      FX.unlock();
      var name = E.cleanName(UI.$('#nameInput').value, 20);
      if (!name) { UI.$('#nameErr').textContent = _t("Сначала придумай ник"); UI.$('#nameInput').focus(); return; }
      prof.name = name;
      if (sendJoin(Number(b.getAttribute('data-team'))) === false) simple('joining', '<div class="spinner" aria-hidden="true"></div><h2>' + _t("Проверяем микрофон…") + '</h2>');
      else simple('joining', _t("<div class=\"spinner\" aria-hidden=\"true\"></div><h2>Присоединяемся…</h2>"));
    });
  }

  /* ---------- Удача (главный админ): команды подписаны его ключом, компьютер организатора их проверяет ---------- */
  var luckN = 0;
  function luckErr(t) { return { err: t }; }
  function luckCmd(a, id, l) {
    if (!net || !view || !FB.Adm || !FB.Adm.signMsg) return;
    luckN = Math.max(Date.now(), luckN + 1);
    FB.Adm.signMsg({ k: 'luck', c: String(view.id || ''), p: pid, n: luckN, a: a, id: id || '', l: l == null ? null : l })
      .then(function (o) { o.t = 'luck'; if (net) net.send(o); })
      .catch(function () { FB.Luck.update(luckErr(_t("На этом телефоне нет ключа главного админа"))); });
  }
  function luckOpen() {
    if (!view || (view.kind !== 'kahoot' && view.kind !== 'blooket')) return;
    FB.Luck.open({ me: pid, main: !!(FB.Adm && FB.Adm.isMain()), cmd: function (a, id, l) { luckCmd(a, id, a === 'quick' ? null : l); } }, null);
    luckCmd('get');
  }

  function buildShell() {
    if (shellBuilt && UI.$('.ph-game-shell')) return;
    shellBuilt = true; bodyKey = null;
    UI.screen('player',
      _t("<div class=\"ph ph-game-shell\"><header class=\"ph-top\"><span class=\"ph-team\" id=\"phTeam\"></span><span class=\"ph-score\" id=\"phScore\" data-val=\"0\">0</span><button type=\"button\" class=\"ph-menu\" id=\"phMenu\" aria-label=\"Меню\">⋯</button></header>") + _t("<div class=\"ph-banner\" id=\"phBanner\"{0}>Связь прервалась, переподключаемся…", [(status === 'online' ? ' hidden' : '')]) + "</div><div class=\"ph-timer\" id=\"phTimer\" hidden><i></i></div><main class=\"ph-main\" id=\"phMain\"></main></div>");
    UI.$('#phMenu').addEventListener('click', function () {
      UI.confirm(_t("Выйти из игры? Твоя команда продолжит без тебя."), _t("Выйти")).then(function (ok) { if (ok) leave(); });
    });
    if (FB.Adm && FB.Adm.canManage() && FB.Luck) { // «Удача» — только на телефоне главного админа
      var lb = document.createElement('button');
      lb.type = 'button'; lb.className = 'ph-luck'; lb.id = 'phLuck'; lb.textContent = '🍀'; lb.setAttribute('aria-label', _t("Удача"));
      lb.hidden = !(view && (view.kind === 'kahoot' || view.kind === 'blooket'));
      UI.$('#phMenu').parentNode.insertBefore(lb, UI.$('#phMenu'));
      lb.addEventListener('click', luckOpen);
    }
    UI.$('#phMain').addEventListener('click', onMainClick);
    if (!raf) raf = setTimeout(timerFrame, 250);
  }
  function updateShell(my) {
    var t = view.teams[my.team];
    var shell = UI.$('.ph-game-shell');
    shell.style.setProperty('--tc', t.color);
    UI.patch(UI.$('#phTeam'), FB.Club.avatar(my, 'av ph-av') + '<span><b>' + FB.Club.nick(my) + '</b><small>' + esc(t.name) + '</small></span>');
    FX.countTo(UI.$('#phScore'), t.score);
  }

  function timerFrame() { // 4 раза в секунду (не каждый кадр): слабые телефоны не тормозят, полоска едет плавно за счёт CSS
    raf = setTimeout(timerFrame, 250);
    var el = UI.$('#phTimer');
    if (!el) return;
    if (view && view.kind === 'blooket') { bTimer(el); return; }
    if (view && view.kind === 'traitor') { tTimer(el); return; }
    var c = view && (view.kind === 'kahoot' ? view.q : view.cur);
    var on = view && (view.phase === 'question' || (view.kind === 'kahoot' && view.phase === 'q')) && c && c.remain != null && c.total;
    el.hidden = !on;
    if (!on) return;
    var remain = Math.max(0, c.remain - (Date.now() - recvAt));
    el.firstChild.style.transform = 'scaleX(' + (remain / c.total).toFixed(4) + ')';
    el.classList.toggle('low', remain <= 5000);
  }

  function bodyKeyFor(my) {
    var ph = view.phase;
    if (ph === 'lobby') return 'lobby:' + (changingTeam ? 1 : 0);
    if (ph === 'board') return 'board:' + view.turn + ':' + (view.turn === my.team ? 'me' : 'other');
    if (ph === 'question' || ph === 'reveal') return 'q:' + view.cur.tile;
    if (ph === 'target' || ph === 'bonusReveal') return 'b:' + view.cur.tile;
    if (ph === 'end') return 'end:' + view.id;
    return ph;
  }

  function scoreboard() {
    return '<div class="ph-scores">' + E.ranking(view.teams).map(function (x) {
      return '<span class="ph-sc" style="--tc:' + x.t.color + '"><span class="dot"></span><b>' + esc(x.t.name) + '</b><span>' + x.t.score + '</span></span>';
    }).join('') + '</div>';
  }

  function bodyHtml(my) {
    var ph = view.phase, mine = view.turn === my.team, turnTeam = view.teams[view.turn];
    var tname = '<b style="color:' + turnTeam.color + '">' + esc(turnTeam.name) + '</b>';
    if (ph === 'lobby') {
      var mates = view.players.filter(function (p) { return p.team === my.team; });
      if (changingTeam) {
        return "<h2 class=\"ph-h\">" + _t("Выбери команду") + "</h2><div class=\"ph-teams\">" + view.teams.map(function (t, i) {
          return '<button type="button" class="ph-team-btn' + (i === my.team ? ' on' : '') + '" data-switch="' + i + '" style="--tc:' + t.color + '"><span class="dot"></span><b>' + esc(t.name) + '</b><span class="n">' + t.players + '</span></button>';
        }).join('') + "</div><button type=\"button\" class=\"btn btn-ghost\" data-cancel=\"1\">" + _t("Отмена") + "</button>";
      }
      return "<div class=\"ph-wait\"><div class=\"ph-big-av\">" + FB.Club.avatar(my, 'big-av') + "</div><h2 class=\"ph-h\">" + _t("Ты в команде <span style=\"color:{0}\">{1}</span>", [view.teams[my.team].color, esc(view.teams[my.team].name)]) + "</h2><p class=\"muted\">" + _t("Ждём, пока организатор начнёт игру. Смотри на большой экран!") + "</p><div class=\"ph-mates\">" + mates.map(function (p) { return '<span class="chip' + (p.on ? '' : ' off') + '">' + FB.Club.avatar(p) + FB.Club.nick(p) + '</span>'; }).join('') + "</div><button type=\"button\" class=\"btn btn-ghost\" data-change=\"1\">" + _t("Сменить команду") + "</button></div>";
    }
    if (ph === 'board') {
      if (mine) {
        return "<h2 class=\"ph-h\">" + _t("Ваш ход! Выберите плитку") + "</h2><div class=\"ph-board\">" + view.tiles.map(function (t, i) {
            if (t.used) return '<span class="ph-tile used">' + (t.kind === 'p' ? UI.powerImg(t.icon) : t.n) + '</span>';
            var busy = picking != null;
            return '<button type="button" class="ph-tile c' + t.c + (picking === i ? ' picking' : '') + '" data-tile="' + i + '"' + (busy ? ' disabled' : '') + '>' + t.n + '</button>';
          }).join('') + "</div><p class=\"muted center\">" + _t("Кто первым нажмёт — тот и выбрал. Договоритесь!") + "</p>";
      }
      return "<div class=\"ph-watch\"><p class=\"ph-big\">" + _t("Ходит команда {0}", [tname]) + "</p><p class=\"muted\">" + _t("Следи за большим экраном.") + "</p>" + scoreboard() + "</div>";
    }
    if (ph === 'question' || ph === 'reveal') {
      var c = view.cur, open = ph === 'question';
      var votedHere = view.cur.voters.indexOf(pid) >= 0;
      var head = "<div class=\"ph-qhead\">" + _t("<span class=\"q-pts d{0}\">{1} очков</span><span class=\"ph-qwho\">{2}</span>", [c.d, c.pts, (mine ? _t("Отвечает твоя команда") : _t("Отвечает {0}", [tname]))]) + "</div>";
      var answers = '<div class="ph-answers' + (mine && open ? ' live' : '') + '">' + c.opts.map(function (o, i) {
        var cls = '';
        if (!open) cls = c.correct === i ? ' right' : (c.chosen === i ? ' wrong' : ' dim');
        else if (myVote && myVote.opt === i) cls = ' mine';
        var votes = mine && c.tally[i] ? '<span class="ph-votes">' + c.tally[i] + '</span>' : '';
        return '<button type="button" class="ph-ans' + cls + '" data-opt="' + i + '" style="--ac:' + ANS_COLORS[i] + '"' + (mine && open ? '' : ' disabled') + '>' +
          '<span class="ans-l">' + UI.LETTERS[i] + '</span><span class="ans-t">' + esc(o) + '</span>' + votes + '</button>';
      }).join('') + '</div>';
      var foot = '';
      if (open) {
        if (mine) foot = "<p class=\"ph-foot\">" + _t("{0}<br><b>Голосов: {1} из {2}</b>", [(myVote || votedHere ? _t("Голос принят. Можно передумать, пока не проголосовали все.") : _t("Выбери ответ — победит вариант большинства в команде")), c.voters.length, c.need]) + "</p>";
        else foot = _t("<p class=\"ph-foot\">Думай вместе со всеми — может, следующий вопрос ваш!</p>");
      } else {
        var r;
        if (c.ok) r = '<span class="res-ok">' + (mine ? _t("Верно! +{0}", [c.earned]) : _t("Команда {0} ответила верно", [esc(turnTeam.name)])) + '</span>';
        else r = '<span class="res-bad">' + (c.timeUp ? _t("Время вышло") : (c.chosen == null ? _t("Ответа нет") : (mine ? _t("Неверно") : _t("Команда {0} ошиблась", [esc(turnTeam.name)])))) + '</span>';
        foot = '<p class="ph-result"><img class="ph-stamp" src="img/ui/' + (c.ok ? 'correct' : (c.timeUp ? 'timeup' : 'wrong')) + '.webp" alt="">' + r + '</p>';
      }
      return head + '<h2 class="ph-q">' + esc(c.text) + '</h2>' + answers + foot;
    }
    if (ph === 'target' || ph === 'bonusReveal') {
      var cb = view.cur;
      var out = '<h2 class="ph-h">' + (mine ? _t("Бонус для твоей команды!") : _t("Бонус для команды {0}", [tname])) + '</h2>' +
        '<div class="pw-go pw-' + cb.power.id + '">' + UI.bzCard({ id: cb.power.id, cls: 'bzc-sm',
          text: cb.effect && cb.effect.target != null && view.teams[cb.effect.target] ? E.powerSay(cb.power.id, cb.power.amt, 'points', view.teams[cb.effect.target].name) : E.powerSay(cb.power.id, cb.power.amt, 'points') }) + '</div>';
      if (ph === 'target') {
        if (mine) out += "<p class=\"ph-h2\">" + _t("Кого выбираете?") + "</p><div class=\"ph-teams\">" + view.teams.map(function (t, i) {
          if (i === view.turn) return '';
          return '<button type="button" class="ph-team-btn" data-target="' + i + '" style="--tc:' + t.color + '"><span class="dot"></span><b>' + esc(t.name) + '</b><span class="n">' + t.score + '</span></button>';
        }).join('') + "</div>";
        else out += _t("<p class=\"muted center\">Команда выбирает соперника…</p>");
      }
      if (ph === 'bonusReveal' && cb.effect) out += scoreboard();
      return out;
    }
    if (ph === 'end') {
      var rk = E.ranking(view.teams);
      var mineR = rk.filter(function (x) { return x.i === my.team; })[0];
      var tie = rk.filter(function (x) { return x.place === mineR.place; }).length > 1;
      var title = mineR.place === 1 ? (tie ? _t("Ничья на первом месте!") : _t("Твоя команда победила!")) : _t("Твоя команда на {0}-м месте", [mineR.place]);
      var art = mineR.place === 1 ?
        '<div class="ph-win"><img class="ph-trophy" src="img/ui/trophy.webp" alt=""><div class="win-video ph-win-video" id="phWinVideo"></div></div>' :
        '<div class="ph-win"><img class="ph-trophy" src="img/ui/' + (mineR.place <= 3 ? 'medal' + mineR.place : 'clap') + '.webp" alt=""></div>';
      return "<div class=\"ph-end\">" + art + "<h2 class=\"ph-h\">" + title + "</h2>" + scoreboard() + "<p class=\"muted center\">" + _t("Организатор может начать новую игру — не закрывай страницу.") + "</p><button type=\"button\" class=\"btn btn-ghost\" data-leave=\"1\">" + _t("Выйти") + "</button></div>";
    }
    return _t("<p class=\"muted\">Ждём…</p>");
  }

  function onMainClick(e) {
    var t;
    if (view && view.kind === 'blooket') { onBClick(e); return; }
    if (view && view.kind === 'traitor') { onTClick(e); return; }
    if ((t = e.target.closest('[data-tile]')) && view.phase === 'board' && picking == null) {
      picking = Number(t.getAttribute('data-tile'));
      net.send({ t: 'pick', tile: picking });
      FX.vibrate(15);
      render();
      setTimeout(function () { if (picking != null && view && view.phase === 'board') { picking = null; render(); } }, 3000);
      return;
    }
    if ((t = e.target.closest('[data-opt]')) && view.phase === 'question') {
      var opt = Number(t.getAttribute('data-opt'));
      myVote = { tile: view.cur.tile, opt: opt };
      net.send({ t: 'vote', opt: opt });
      FX.vibrate(15);
      render();
      return;
    }
    if ((t = e.target.closest('[data-target]')) && view.phase === 'target') { net.send({ t: 'target', target: Number(t.getAttribute('data-target')) }); return; }
    if (e.target.closest('[data-change]')) { changingTeam = true; render(); return; }
    if (e.target.closest('[data-cancel]')) { changingTeam = false; render(); return; }
    if ((t = e.target.closest('[data-switch]'))) {
      changingTeam = false;
      var team = Number(t.getAttribute('data-switch'));
      net.send({ t: 'team', team: team });
      render(); return;
    }
    if (e.target.closest('[data-leave]')) leave();
  }

  function fxFor(my) {
    var c = view.cur, key = null;
    if (view.phase === 'reveal' && c) key = 'r' + c.tile;
    else if ((view.phase === 'bonusReveal' || view.phase === 'target') && c && c.kind === 'p') key = 'p' + c.tile + (c.effect ? 'e' : '');
    else if (view.phase === 'end') key = 'e' + view.id;
    else if (view.phase === 'board' && view.turn === my.team) key = 't' + view.left;
    if (!key || key === lastFxKey) return;
    var first = lastFxKey === null, prev = lastFxKey;
    lastFxKey = key;
    if (first) return; // не шумим при входе в уже идущую игру
    var mine = view.turn === my.team;
    if (key[0] === 'r' && mine) {
      if (c.ok) { FX.play('correct'); FX.vibrate([30, 40, 30]); FX.confetti({ count: 60, y: innerHeight * 0.4 }); }
      else { FX.play('wrong'); FX.vibrate(200); }
    } else if (key[0] === 'p' && !c.effect) {
      if (mine) FX.play('pw_' + c.power.id); // бонус своей команды звучит и на телефоне
      FX.vibrate(mine ? [40, 60, 40] : 30);
    } else if (key[0] === 'p' && c.effect) {
      var d = c.effect.delta[my.team];
      var fresh = mine && prev !== 'p' + c.tile;
      if (fresh) FX.play('pw_' + c.power.id); // бонус без выбора соперника — звучит сразу
      setTimeout(function () {
        if (d > 0) { FX.play('countUp'); FX.vibrate([30, 40, 30]); } else if (d < 0) { FX.play('countDown'); FX.vibrate(200); }
      }, fresh ? 1300 : 0);
    } else if (key[0] === 'e') {
      var rk = E.ranking(view.teams);
      if (rk.filter(function (x) { return x.i === my.team; })[0].place === 1) { FX.play('win'); FX.confetti({ count: 150, rain: true }); }
    } else if (key[0] === 't') { FX.vibrate(60); }
  }

  /* ================= Режим «каждый за себя» ================= */
  /* ===== Командный режим: выбор команды (Kahoot и Blooket) ===== */
  var sqPend = 0, sqErr = '';
  var SQ_ERR = {
    taken: _t("Такая команда уже есть — вступи в неё или придумай другое название"), full: _t("В этой команде уже нет мест"),
    short: _t("Название — хотя бы 2 буквы"), many: _t("Команд уже слишком много — вступи в одну из них"), none: _t("Этой команды уже нет")
  };
  function sqNorm(n) { return String(n || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
  function myTeam(id) { return view && view.teams && id ? view.teams.filter(function (t) { return t.id === id; })[0] || null : null; }
  function needSquad(id) { return !!(view && view.tm && !id); }
  function squadScreen(my) {
    if (sqPend && Date.now() - sqPend > 7000) { sqPend = 0; sqErr = _t("Нет ответа — попробуй ещё раз"); }
    buildShell();
    UI.patch(UI.$('#phTeam'), FB.Club.avatar(my, 'av ph-av') + '<span><b>' + FB.Club.nick(my) + '</b><small>' + _t("выбирает команду") + '</small></span>');
    var main = UI.$('#phMain');
    if (bodyKey !== 'squad') {
      bodyKey = 'squad'; main.className = 'ph-main sq-pick'; main._html = null;
      main.innerHTML = '<h2 class="ph-h">' + _t("Выбери команду") + '</h2><p class="muted center">' + _t("Вступи в команду или создай свою. Выйти из команды будет нельзя.") + '</p>' +
        '<div class="sq-list" id="sqList"></div><form class="sq-make" id="sqMake" autocomplete="off"><label class="sr-only" for="sqName">' + _t("Название новой команды") + '</label>' +
        '<input id="sqName" maxlength="20" placeholder="' + _t("Название новой команды") + '" enterkeyhint="done"><button class="btn btn-yellow" type="submit" id="sqGo">' + _t("Создать") + '</button></form><p class="sq-err" id="sqErr" role="alert"></p>';
    }
    var max = view.tm.max;
    UI.patch(UI.$('#sqList'), view.teams.length ? view.teams.map(function (t) {
      var full = !!(max && t.n >= max);
      return '<button type="button" class="sq-team' + (full ? ' full' : '') + '" data-sqjoin="' + esc(t.id) + '"' + (full || sqPend ? ' disabled' : '') + '><b>' + esc(t.name) + '</b>' +
        '<span class="tm-avs">' + t.mem.slice(0, 4).map(function (p) { return FB.Club.avatar(p); }).join('') + '</span><span class="sq-n">' + (full ? _t("мест нет") : t.n + (max ? '/' + max : '')) + '</span></button>';
    }).join('') : '<p class="muted center">' + _t("Команд пока нет — создай первую!") + '</p>');
    var go = UI.$('#sqGo');
    if (go) go.disabled = !!sqPend;
    UI.$('#sqErr').textContent = sqPend ? _t("Отправляем…") : sqErr;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sqjoin]');
    if (!b || !view || !view.teams || sqPend) return;
    var t = myTeam(b.getAttribute('data-sqjoin'));
    if (!t) return;
    UI.confirm(_t("Вступить в команду «{0}»? Выйти из неё будет нельзя.", [t.name]), _t("Вступить")).then(function (ok) {
      if (!ok || !net) return;
      sqErr = ''; sqPend = Date.now(); net.send({ t: 'squad', a: 'join', tid: t.id }); render(); setTimeout(render, 7100);
    });
  });
  document.addEventListener('submit', function (e) {
    if (!e.target || e.target.id !== 'sqMake') return;
    e.preventDefault();
    if (sqPend || !view || !view.tm) return;
    var name = String(UI.$('#sqName').value || '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (name.length < 2) { sqErr = SQ_ERR.short; render(); return; }
    if (view.teams.some(function (t) { return sqNorm(t.name) === sqNorm(name); })) { sqErr = SQ_ERR.taken; render(); return; }
    UI.confirm(_t("Создать команду «{0}»? Выйти из неё будет нельзя.", [name]), _t("Создать")).then(function (ok) {
      if (!ok || !net) return;
      sqErr = ''; sqPend = Date.now(); net.send({ t: 'squad', a: 'make', name: name }); render(); setTimeout(render, 7100);
    });
  });
  function mates(t) { return t ? '<div class="ph-mates">' + t.mem.map(function (p) { return '<span class="chip' + (p.on ? '' : ' off') + '">' + FB.Club.avatar(p) + FB.Club.nick(p) + '</span>'; }).join('') + '</div>' : ''; }

  function renderK() {
    var my = me();
    if (!my) {
      if (joinedSent && Date.now() - joinedSent < 5000) return;
      profileScreen();
      return;
    }
    prof.team = 0;
    saveSession();
    if (needSquad(my.tid)) { squadScreen(my); return; }
    sqPend = 0;
    buildShell();
    var shell = UI.$('.ph-game-shell');
    shell.style.setProperty('--tc', '#FFD23F');
    var tm = myTeam(my.tid);
    UI.patch(UI.$('#phTeam'), FB.Club.avatar(my, 'av ph-av') + '<span><b>' + FB.Club.nick(my) + '</b><small>' + (tm ? '«' + esc(tm.name) + '» · ' : '') + (view.phase !== 'lobby' ? _t("{0}-е место", [tm ? tm.place : my.place]) : (tm ? _t("в команде") : _t("в игре"))) + '</small></span>');
    FX.countTo(UI.$('#phScore'), tm ? tm.score : my.score);
    var key = 'k:' + view.phase + ':' + view.qi;
    var main = UI.$('#phMain');
    if (key !== bodyKey) { bodyKey = key; main.className = 'ph-main k-' + view.phase; main.innerHTML = ''; main._html = null; }
    var res = view.phase === 'res' && my.last;
    shell.classList.toggle('k-good', !!(res && my.last.ok));
    shell.classList.toggle('k-bad', !!(view.phase === 'res' && !(my.last && my.last.ok)));
    if (view.phase === 'bonus' && view.bonus) kbPhone(main, my); else UI.patch(main, kBody(my));
    var wv = UI.$('#phWinVideo');
    if (wv && !wv.firstChild) UI.winVideo(wv);
    kFx(my);
  }
  /* Бонус как в Baamboozle на телефоне: карточка не перерисовывается, меняется только то, что под ней */
  var PICK_Q = { magnet: _t("У кого забрать очки?"), swap: _t("С кем поменяться очками?"), heart: _t("Кому подарить очки?"), ghost: _t("Кому отдать очки?") };
  function kbPhone(main, my) {
    var b = view.bonus, lucky = b.pid === my.id;
    if (!main.querySelector('#kbpCard')) { main.innerHTML = '<h2 class="ph-h center" id="kbpHead"></h2><div class="kbp" id="kbpCard"></div><div id="kbpRest"></div>'; main._html = null; }
    UI.patch(UI.$('#kbpHead'), lucky ? _t("Тебе выпал бонус!") : _t("Бонус у игрока {0}", [esc(b.name)]));
    UI.patch(UI.$('#kbpCard'), '<div class="pw-go pw-' + b.id + '">' + UI.bzCard({ id: b.id, cls: 'bzc-sm', text: b.label }) + '</div>');
    var rest = '';
    if (b.pick) {
      if (!lucky) rest = '<p class="muted center">' + _t("{0} выбирает игрока…", [esc(b.name)]) + '</p>';
      else if (kbSent === view.qi) rest = '<div class="k-wait"><div class="spinner" aria-hidden="true"></div><p class="muted">' + _t("Выбор отправлен") + '</p></div>';
      else rest = '<p class="ph-h2">' + esc(PICK_Q[b.id] || _t("Выбери игрока")) + '</p><div class="bk-targets">' + view.players.filter(function (p) { return p.id !== my.id && !(view.tm && my.tid && p.tid === my.tid); }).map(function (p) {
        return '<button type="button" class="bk-target" data-kbt=""' + esc(p.id) + '">' + FB.Club.avatar(p) + '<b>' + FB.Club.nick(p) + '</b><span>' + p.score + '</span></button>';
      }).join('') + '</div>';
    } else {
      var row = (b.rows || []).filter(function (r) { return r.id === my.id; })[0];
      if (b.target) rest += '<p class="kbp-text">' + esc(b.text) + '</p>';
      if (row && row.d) rest += '<div class="bk-result ' + (row.d > 0 ? 'good' : 'bad') + '"><h2>' + (row.d > 0 ? '+' : '−') + Math.abs(row.d) + '</h2><p>' + _t("Теперь у тебя {0} очков", [row.after]) + '</p></div>';
      else if (lucky && !(b.rows || []).some(function (r) { return r.d; })) rest += '<div class="bk-result"><h2>±0</h2><p>' + (b.id === 'trap' ? _t("В этот раз без очков") : _t("Очки не изменились")) + '</p></div>';
    }
    UI.patch(UI.$('#kbpRest'), rest);
  }
  function kBody(my) {
    var ph = view.phase, q = view.q, tm = myTeam(my.tid);
    if (tm && ph === 'lobby') {
      return "<div class=\"ph-wait\"><div class=\"ph-big-av\">" + FB.Club.avatar(my, 'big-av') + "</div><h2 class=\"ph-h\">" + _t("Ты в команде «{0}»!", [esc(tm.name)]) + "</h2><p class=\"muted\">" + _t("Очки команды — сумма очков всех её игроков. Игра скоро начнётся.") + "</p>" + mates(tm) + "</div>";
    }
    if (tm && ph === 'board') {
      var tAbove = null;
      view.teams.forEach(function (t) { if (t.place === tm.place - 1) tAbove = t; });
      return "<div class=\"k-res plain\"><div class=\"ph-big-av\">" + FB.Club.avatar(my, 'big-av') + "</div><h2>" + _t("Команда на {0}-м месте", [tm.place]) + "</h2><p class=\"k-pts\">" + _t("{0} очков", [tm.score]) + "</p>" + (tAbove ? "<p class=\"muted\">" + _t("До команды «{0}» — {1} очков", [esc(tAbove.name), (tAbove.score - tm.score)]) + "</p>" : (tm.place === 1 ? "<p class=\"muted\">" + _t("Ваша команда лидирует!") + "</p>" : '')) + "<p class=\"muted\">" + _t("Твои очки: {0}", [my.score]) + "</p></div>";
    }
    if (tm && ph === 'end') {
      var won = tm.place === 1;
      return "<div class=\"ph-end\">" + (won ? '<div class="ph-win"><img class="ph-trophy" src="img/ui/trophy.webp" alt=""><div class="win-video ph-win-video" id="phWinVideo"></div></div>' :
        '<div class="ph-win"><img class="ph-trophy" src="img/ui/' + (tm.place <= 3 ? 'medal' + tm.place : 'clap') + '.webp" alt=""></div>') + "<h2 class=\"ph-h\">" + (won ? _t("Твоя команда победила!") : _t("Твоя команда на {0}-м месте", [tm.place])) + "</h2><p class=\"k-pts center\">" + _t("«{0}»: {1} очков", [esc(tm.name), tm.score]) + "</p><p class=\"muted center\">" + _t("Твои очки: {0}", [my.score]) + "</p><p class=\"muted center\">" + _t("Организатор может начать новую игру — не закрывай страницу.") + "</p><button type=\"button\" class=\"btn btn-ghost\" data-leave=\"1\">" + _t("Выйти") + "</button></div>";
    }
    if (ph === 'lobby') {
      return "<div class=\"ph-wait\"><div class=\"ph-big-av\">" + FB.Club.avatar(my, 'big-av') + "</div><h2 class=\"ph-h\">" + _t("Ты в игре!") + "</h2><p class=\"muted\">" + _t("Найди свой ник на большом экране. Игра скоро начнётся.") + "</p></div>";
    }
    if (ph === 'get') {
      return "<div class=\"k-get\"><p class=\"k-qn\">" + _t("Вопрос {0} из {1}", [(view.qi + 1), view.total]) + "</p><h2 class=\"ph-q\">" + VT(q.text, 'kq', 'veil-q') + "</h2><p class=\"k-ready\">" + _t("Приготовься!") + "</p></div>";
    }
    if (ph === 'q') {
      if (my.answered || kSent === view.qi) {
        return _t("<div class=\"k-wait\"><div class=\"spinner\" aria-hidden=\"true\"></div><h2 class=\"ph-h\">Ответ принят!</h2><p class=\"muted\">Ждём остальных…</p></div>");
      }
      return '<h2 class="ph-q k-q">' + VT(q.text, 'kq', 'veil-q') + '</h2><div class="k-grid">' + q.opts.map(function (o, i) {
        return '<button type="button" class="k-btn" data-kopt="' + i + '" style="--kc:' + KCOL[i] + '"' + (veilOn ? ' aria-label="' + SHAPES[i] + '"' : '') + '><span class="kh-shape">' + SHAPES[i] + '</span>' + (veilOn ? VT(o, 'ko' + i, 'veil-o') : '<span>' + esc(o) + '</span>') + '</button>';
      }).join('') + '</div>';
    }
    if (ph === 'res') {
      var L = my.last, out;
      if (L && L.ok) out = "<div class=\"k-res\"><div class=\"k-res-ico\">✓</div><h2>" + _t("Верно!") + "</h2><p class=\"k-pts\">+" + L.pts + "</p>" + (my.streak >= 2 ? "<p class=\"k-streak\">" + _t("🔥 Серия {0}", [my.streak]) + "</p>" : '') + "</div>";
      else out = "<div class=\"k-res\"><div class=\"k-res-ico\">✗</div><h2>" + (L && L.opt != null ? _t("Неверно") : _t("Время вышло")) + "</h2><p class=\"k-right\">" + _t("Правильно: {0}", [esc(q.opts[q.correct])]) + "</p></div>";
      return "" + out + "<p class=\"k-place\">" + (tm ? _t("Команда на {0}-м месте", [tm.place]) : _t("Ты на {0}-м месте", [my.place])) + "</p>";
    }
    if (ph === 'board') {
      var above = null;
      view.players.forEach(function (p) { if (p.place === my.place - 1) above = p; });
      return "<div class=\"k-res plain\"><div class=\"ph-big-av\">" + FB.Club.avatar(my, 'big-av') + "</div><h2>" + _t("{0}-е место", [my.place]) + "</h2><p class=\"k-pts\">" + _t("{0} очков", [my.score]) + "</p>" + (above ? "<p class=\"muted\">" + _t("До {0} — {1} очков", [esc(above.name), (above.score - my.score)]) + "</p>" : (my.place === 1 ? _t("<p class=\"muted\">Ты лидер! Так держать!</p>") : '')) + "</div>";
    }
    if (ph === 'end') {
      var top = my.place <= 3;
      return "<div class=\"ph-end\">" + (my.place === 1 ? '<div class="ph-win"><img class="ph-trophy" src="img/ui/trophy.webp" alt=""><div class="win-video ph-win-video" id="phWinVideo"></div></div>' :
        '<div class="ph-win"><img class="ph-trophy" src="img/ui/' + (top ? 'medal' + my.place : 'clap') + '.webp" alt=""></div>') + "<h2 class=\"ph-h\">" + (my.place === 1 ? _t("Ты победил!") : _t("Ты на {0}-м месте", [my.place])) + "</h2><p class=\"k-pts center\">" + _t("{0} очков", [my.score]) + "</p><p class=\"muted center\">" + _t("Организатор может начать новую игру — не закрывай страницу.") + "</p><button type=\"button\" class=\"btn btn-ghost\" data-leave=\"1\">" + _t("Выйти") + "</button></div>";
    }
    return '';
  }
  function kFx(my) {
    var key = null;
    if (view.phase === 'res') key = 'r' + view.qi;
    else if (view.phase === 'end') key = 'e' + view.id;
    else if (view.phase === 'q') key = 'q' + view.qi;
    else if (view.phase === 'bonus' && view.bonus) key = (view.bonus.rows ? 'x' : 'b') + view.qi;
    if (!key || key === lastFxKey) return;
    var first = lastFxKey === null, prev = lastFxKey;
    lastFxKey = key;
    if (first) return;
    if (key[0] === 'b' || key[0] === 'x') {
      var b = view.bonus, lucky = b.pid === my.id, row = (b.rows || []).filter(function (r) { return r.id === my.id; })[0];
      if (prev !== 'b' + view.qi) { // карточка только что появилась
        if (lucky) { FX.play('pw_' + b.id); FX.vibrate([40, 40, 40]); } else FX.play('pop');
      }
      if (key[0] === 'x' && row && row.d) setTimeout(function () { FX.play(row.d > 0 ? 'good' : 'bad'); FX.vibrate(row.d > 0 ? 30 : 180); }, 900);
      return;
    }
    if (key[0] === 'r') {
      if (my.last && my.last.ok) { FX.play('correct'); FX.vibrate([30, 40, 30]); FX.confetti({ count: 60, y: innerHeight * 0.35 }); }
      else { FX.play('wrong'); FX.vibrate(200); }
    } else if (key[0] === 'e' && my.place === 1) { FX.play('win'); FX.confetti({ count: 150, rain: true }); }
    else if (key[0] === 'q') FX.vibrate(40);
  }
  /* ================= Режим Blooket ================= */
  var BCOL = { gold: '#FFC83D', hack: '#2BE27A', fish: '#38B6FF' };
  var castStep = null;
  function bImg(name, cls) { return '<img class="' + (cls || 'bk-img') + '" src="' + FB.Blooket.image(name) + '" alt="" draggable="false">'; }
  function bUnit() { if(FB.Blooket.GAMES[view.game]?.arcade)return 'очк.'; return view.game === 'hack' ? _t("крипты") : (view.game === 'fish' ? _t("кг") : _t("золота")); }
  function chestSvg(i) {
    var id = 'chc' + i;
    return '<svg viewBox="0 0 120 100" aria-hidden="true"><defs><clipPath id="' + id + '"><path d="M8 94V34Q8 8 60 8Q112 8 112 34V94Z"/></clipPath></defs>' +
      '<g clip-path="url(#' + id + ')"><rect x="0" y="0" width="120" height="100" fill="#A9611F"/><path d="M8 46V34Q8 8 60 8Q112 8 112 34V46Z" fill="#C4782F"/>' +
      '<rect x="0" y="44" width="120" height="7" fill="#7A4317"/><rect x="22" y="0" width="12" height="100" fill="#F2B632"/><rect x="86" y="0" width="12" height="100" fill="#F2B632"/>' +
      '<rect x="0" y="88" width="120" height="6" fill="#7A4317"/></g>' +
      '<rect x="47" y="36" width="26" height="28" rx="6" fill="#FFD23F" stroke="#B88600" stroke-width="3"/><circle cx="60" cy="47" r="4" fill="#7A4317"/><rect x="58" y="49" width="4" height="8" fill="#7A4317"/></svg>';
  }
  function serverSvg() {
    return '<svg viewBox="0 0 120 100" aria-hidden="true"><rect x="14" y="6" width="92" height="88" rx="10" fill="#14213D"/><rect x="22" y="14" width="76" height="22" rx="4" fill="#0B1427"/>' +
      '<rect x="22" y="42" width="76" height="22" rx="4" fill="#0B1427"/><rect x="22" y="70" width="76" height="16" rx="4" fill="#0B1427"/>' +
      '<circle cx="32" cy="25" r="4" fill="#2BE27A"/><circle cx="32" cy="53" r="4" fill="#2BE27A"/><circle cx="32" cy="78" r="3.5" fill="#FFC83D"/>' +
      '<text x="68" y="62" text-anchor="middle" font-family="Unbounded, sans-serif" font-weight="900" font-size="44" fill="#2BE27A">?</text></svg>';
  }
  function renderB() {
    // организатор удалил игрока, а сообщение об этом не дошло: игрока нет в общем списке — показываем вход заново
    if (mine && !(joinedSent && Date.now() - joinedSent < 5000) &&
        !view.players.some(function (x) { return x.id === pid; })) { mine = null; bkPend = null; }
    if (!mine) {
      if (joinedSent && Date.now() - joinedSent < 5000) return;
      profileScreen();
      return;
    }
    prof.name = mine.name; prof.av = mine.av; prof.team = 0;
    saveSession();
    if (needSquad(mine.tid)) { squadScreen(mine); return; }
    sqPend = 0;
    buildShell();
    var shell = UI.$('.ph-game-shell');
    shell.style.setProperty('--tc', BCOL[view.game] || '#72eeff');
    shell.setAttribute('data-game', view.game);
    UI.patch(UI.$('#phTeam'), FB.Club.avatar(mine, 'av ph-av') + '<span><b>' + FB.Club.nick(mine) + '</b><small>' + (mine.tname ? '«' + esc(mine.tname) + '» · ' : '') + (view.phase === 'lobby' || mine.st === 'wait' ? (mine.tname ? _t("в команде") : _t("в игре")) : _t("{0}-е место из {1}", [mine.place, mine.of])) + '</small></span>');
    var sc = UI.$('#phScore');
    sc.classList.add('bk-score');
    FX.countTo(sc, mine.score);
    var key = 'b:' + view.phase + ':' + mine.st + ':' + mine.step;
    var main = UI.$('#phMain');
    var same = key === bodyKey;
    if (!same) { bodyKey = key; main.className = 'ph-main bk-ph b-' + mine.st; main.innerHTML = ''; main._html = null; }
    shell.classList.toggle('k-bad', view.phase === 'play' && mine.st === 'wrong');
    shell.classList.remove('k-good');
    // пока ход отправлен и ответа ещё нет, экран не перерисовываем: на нём уже видно, что выбрал игрок
    if (!(same && bkPend && bkPend.step === mine.step)){
      const prev=UI.$('#ttTarget')?.value;
      UI.patch(main,bBody());
      if(prev&&same&&UI.$('#ttTarget')&&Array.from(UI.$('#ttTarget').options).some(o=>o.value===prev))UI.$('#ttTarget').value=prev;
    }
    if(mine.arc){
      FB.Blooket.animate(UI.$('#skillScene'),view.game,{...view,players:view.players.filter(p=>p.id===pid)});
      const bar=UI.$('.tt-charge i');
      if(bar&&!bar.style.animationDelay)bar.style.animationDelay='-'+Math.max(0,(Date.now()-meAt+(mine.arc.elapsed||0)))+'ms';
    }
    var wv = UI.$('#phWinVideo');
    if (wv && !wv.firstChild) UI.winVideo(wv);
    bFx();
  }
  function nextBtn(dis) { return _t("<button type=\"button\" class=\"btn btn-yellow btn-lg bk-next\" data-bnext=\"1\"{0}>Дальше", [dis]) + "</button>"; }
  function frenzyOn() { return view.frenzy && view.frenzy - (Date.now() - recvAt) > 0; }
  function bBody() {
    var G = FB.Blooket.GAMES[view.game], st = mine.st;
    var dis = bkPend && bkPend.step === mine.step ? ' disabled' : '';
    var btm = mine.tid ? myTeam(mine.tid) : null;
    if(view.arena?.result && view.phase==='end')return '<div class="ph-end"><h2>'+esc(view.arena.result)+'</h2><p>Твой вклад · '+(mine.mine??mine.score)+' очк.</p><p>Верно · '+mine.right+'</p></div>';
    if (view.phase === 'end' && btm) {
      var bw = mine.place === 1;
      return "<div class=\"ph-end\">" + (bw ? '<div class="ph-win"><img class="ph-trophy" src="img/ui/trophy.webp" alt=""><div class="win-video ph-win-video" id="phWinVideo"></div></div>' :
        '<div class="ph-win"><img class="ph-trophy" src="img/ui/' + (mine.place <= 3 ? 'medal' + mine.place : 'clap') + '.webp" alt=""></div>') + "<h2 class=\"ph-h\">" + (bw ? _t("Твоя команда победила!") : _t("Твоя команда на {0}-м месте", [mine.place])) + "</h2><p class=\"k-pts center\">«" + esc(btm.name) + "»: " + mine.score + " " + bUnit() + "</p><p class=\"muted center\">" + _t("Твой вклад: {0} {1}", [mine.mine, bUnit()]) + "</p><p class=\"muted center\">" + _t("Верных ответов: {0} из {1}", [mine.right, (mine.right + mine.wrong)]) + "</p><p class=\"muted center\">" + _t("Организатор может начать новую игру — не закрывай страницу.") + "</p><button type=\"button\" class=\"btn btn-ghost\" data-leave=\"1\">" + _t("Выйти") + "</button></div>";
    }
    if (btm && (view.phase === 'lobby' || st === 'wait')) {
      return "<div class=\"ph-wait\"><div class=\"ph-big-av\">" + FB.Club.avatar(mine, 'big-av') + "</div><h2 class=\"ph-h\">" + _t("Ты в команде «{0}»!", [esc(btm.name)]) + "</h2><div class=\"bk-rules\">" + bImg(G.img) + "<p><b>" + esc(G.name) + "</b>" + esc(G.about) + "</p></div><p class=\"muted\">" + _t("Счёт у команды общий: всё, что ты добудешь, идёт в команду, а потери и кражи бьют по всей команде.") + "</p>" + mates(btm) + "</div>";
    }
    if (view.phase === 'end') {
      var pl = mine.place, top3 = pl <= 3;
      return "<div class=\"ph-end\">" + (pl === 1 ? '<div class="ph-win"><img class="ph-trophy" src="img/ui/trophy.webp" alt=""><div class="win-video ph-win-video" id="phWinVideo"></div></div>' :
        '<div class="ph-win"><img class="ph-trophy" src="img/ui/' + (top3 ? 'medal' + pl : 'clap') + '.webp" alt=""></div>') + "<h2 class=\"ph-h\">" + (pl === 1 ? _t("Первое место!") : _t("Ты на {0}-м месте", [pl])) + "</h2><p class=\"k-pts center\">" + mine.score + " " + bUnit() + "</p><p class=\"muted center\">" + _t("Верных ответов: {0} из {1}", [mine.right, (mine.right + mine.wrong)]) + "</p><p class=\"muted center\">" + _t("Организатор может начать новую игру — не закрывай страницу.") + "</p><button type=\"button\" class=\"btn btn-ghost\" data-leave=\"1\">" + _t("Выйти") + "</button></div>";
    }
    if (view.phase === 'lobby' || st === 'wait') {
      return "<div class=\"ph-wait\"><div class=\"ph-big-av\">" + FB.Club.avatar(mine, 'big-av') + "</div><h2 class=\"ph-h\">" + _t("Ты в игре!") + "</h2><div class=\"bk-rules\">" + bImg(G.img) + "<p><b>" + esc(G.name) + "</b>" + esc(G.about) + "</p></div><p class=\"muted\">" + _t("Найди свой ник на большом экране. Игра скоро начнётся.") + "</p></div>";
    }
    var top = repassHtml();
    if(mine.arc){
      const ar=mine.arc,freeze=Math.max(0,ar.until-(view.arena?.sec||0));
      top='<div class="ar-info">'+esc((view.arena?.label||'')+' · '+ar.label)+' <b>'+esc(ar.msg)+'</b></div>';
      if(ar.out||freeze)return top+'<h2 class="ph-h">'+(ar.out?'Наблюдение':'Заморозка · '+freeze+' с')+'</h2><canvas id="skillScene" width="440" height="300"></canvas>';
      if(st==='skill')return '<div class="ar-skill"><canvas id="skillScene" width="440" height="300"></canvas><h2>Верно! Выбери действие</h2>'+top+FB.Blooket.skills(view,mine,dis,esc)+'</div>';
    }
    switch (st) {
      case 'pass':
        return "<div class=\"bk-center\">" + bImg('lock', 'bk-hero') + "<h2 class=\"ph-h\">" + _t("Выбери пароль") + "</h2><p class=\"muted center\">" + _t("Соперники будут угадывать его, чтобы украсть твою крипту. Никому не показывай!") + "</p><div class=\"bk-opts\">" + mine.passOpts.map(function (w) {
            return '<button type="button" class="bk-opt" data-bpass="' + esc(w) + '"' + dis + '>' + bImg('key', 'bk-oi') + '<span>' + esc(w) + '</span></button>';
          }).join('') + "</div></div>";
      case 'q':
        return top + (view.game === 'hack' && mine.pass ? "<p class=\"bk-mypass\">" + _t("{0}Твой пароль: <b>{1}</b>", [bImg('key', 'bk-oi'), esc(mine.pass)]) + "</p>" : '') +
          '<p class="bk-topic">' + esc(mine.q.topic) + '</p><h2 class="ph-q k-q">' + VT(mine.q.text, 'bq', 'veil-q') + '</h2><div class="k-grid">' + mine.q.opts.map(function (o, i) {
            if(mine.arc?.hide===i)return '';
            return '<button type="button" class="k-btn" data-bopt="' + i + '" style="--kc:' + KCOL[i] + ';--i:' + i + (mine.arc?.rule===1?';order:'+(4-i):'') + '"' + dis + (veilOn ? ' aria-label="' + SHAPES[i] + '"' : '') + '><span class="kh-shape">' + SHAPES[i] + '</span>' + (veilOn ? VT(o, 'bo' + i, 'veil-o') : '<span>' + esc(o) + '</span>') + '</button>';
          }).join('') + '</div>';
      case 'wrong': {
        var wl = Math.max(1, Math.ceil(waitLeft() / 1000));
        return "<div class=\"k-res\"><div class=\"k-res-ico\">✗</div><h2>" + _t("Неверно") + "</h2><p class=\"k-right\">" + _t("Правильно: {0}", [esc(mine.q.opts[mine.q.correct])]) + "</p></div><div class=\"bk-wait\" aria-live=\"off\"><div class=\"bk-wait-ring\" id=\"bkWaitRing\" style=\"--p:" + (waitLeft() / (mine.waitTotal || 3000)).toFixed(3) + "\"><b id=\"bkWaitN\">" + wl + "</b></div><p>" + _t("Следующий вопрос через несколько секунд") + "</p></div>";
      }
      case 'chest':
        return top + '<div class="bk-center"><div class="k-res-ico bk-ok">✓</div><h2 class="ph-h">' + (view.game === 'hack' ? _t("Верно! Выбери сервер") : _t("Верно! Выбери сундук")) + '</h2></div>' +
          '<div class="bk-chests">' + [0, 1, 2].map(function (i) {
            return '<button type="button" class="bk-chest" data-bpick="' + i + '" style="--i:' + i + '"' + dis + ' aria-label="' + (view.game === 'hack' ? _t("Сервер ") : _t("Сундук ")) + (i + 1) + '">' +
              (view.game === 'hack' ? serverSvg() : chestSvg(i)) + '</button>';
          }).join('') + '</div>';
      case 'reveal': return top + revealHtml() + nextBtn(dis);
      case 'target': {
        var a = mine.ask || {};
        var title = a.k === 'steal' ? _t("У кого украсть {0}%?", [a.n]) : (a.k === 'swap' ? _t("С кем поменяться золотом?") : _t("Кого взломать?"));
        return '<h2 class="ph-h bk-th">' + bImg(a.k === 'steal' ? 'ninja' : (a.k === 'swap' ? 'swap' : 'unlock'), 'bk-oi') + esc(title) + '</h2>' +
          '<div class="bk-targets">' + (mine.targets || []).map(function (t) {
            return '<button type="button" class="bk-target" data-btarget="' + esc(t.id) + '"' + dis + '>' + UI.avImg(t.av) + '<b>' + esc(t.name) + '</b><span>' + t.score + '</span></button>';
          }).join('') + '</div>';
      }
      case 'guess': {
        var g = mine.guess;
        return "<div class=\"bk-center\">" + bImg('coder', 'bk-hero') + "<h2 class=\"ph-h\">" + _t("Угадай пароль") + "</h2><p class=\"bk-who\">" + (g.av ? UI.avImg(g.av) : '') + "<b>" + esc(g.name) + "</b>" + (g.team ? ' <small>' + _t("из команды «{0}»", [esc(g.team)]) + '</small>' : '') + "</p><p class=\"muted center\">" + _t("Один из этих паролей — настоящий.") + "</p><div class=\"bk-opts\">" + g.opts.map(function (w) {
            return '<button type="button" class="bk-opt" data-bword="' + esc(w) + '"' + dis + '>' + bImg('key', 'bk-oi') + '<span>' + esc(w) + '</span></button>';
          }).join('') + "</div></div>";
      }
      case 'cast': {
        var fz = frenzyOn() ? "<p class=\"bk-fz\">" + _t("{0}<b>Клёв!</b> Сейчас улов ×2", [bImg('frenzy', 'bk-oi')]) + "</p>" : '';
        if (castStep === mine.step) return "" + fz + "<div class=\"bk-cast waiting\">" + lakeHtml('is-cast') + "<h2 class=\"ph-h lk-wait\">" + _t("Ждём поклёвку…") + "</h2></div>";
        return "" + fz + "<div class=\"bk-cast\"><h2 class=\"ph-h lk-ok\"><span class=\"lk-check\">✓</span>" + _t("Верно!") + "</h2>" + lakeHtml('is-ready') + _t("{0}<button type=\"button\" class=\"btn btn-yellow btn-lg bk-castbtn\" data-bcast=\"1\"{1}>Закинуть удочку", ['', dis]) + "</button>" + lureHtml() + "</div>";
      }
      case 'catch': return catchHtml() + nextBtn(dis);
      case 'btarget': case 'breveal': {
        var bb = mine.bonus;
        if (!bb) break;
        var out = '<div class="k-res-ico bk-ok bk-ok-sm">✓</div><h2 class="ph-h center">' + _t("Верно! Тебе выпал бонус!") + '</h2>' +
          '<div class="kbp pw-go pw-' + bb.id + '">' + UI.bzCard({ id: bb.id, cls: 'bzc-sm', text: bb.label }) + '</div>';
        if (st === 'btarget') {
          return top + out + '<p class="ph-h2">' + esc((PICK_QB[bb.id] || PICK_QB.magnet)()) + '</p><div class="bk-targets">' + (mine.targets || []).map(function (t) {
            return '<button type="button" class="bk-target" data-bbt="' + esc(t.id) + '"' + dis + '>' + UI.avImg(t.av) + '<b>' + esc(t.name) + '</b><span>' + esc(FB.Blooket.fmt(view.game, t.score)) + '</span></button>';
          }).join('') + '</div>';
        }
        var ef = bb.eff || {};
        if (ef.who) out += '<p class="kbp-text">' + esc(ef.text) + '</p>';
        out += '<div class="bk-result ' + (ef.d > 0 ? 'good' : (ef.d < 0 ? 'bad' : '')) + '"><h2>' + (ef.d ? (ef.d > 0 ? '+' : '−') + Math.abs(ef.d) + ' ' + bUnit() : _t("Без изменений")) + '</h2><p>' + _t("Теперь у тебя {0}", [esc(FB.Blooket.fmt(view.game, ef.after != null ? ef.after : mine.score)) + (view.game === 'fish' ? '' : ' ' + bUnit())]) + '</p></div>';
        return top + out + nextBtn(dis);
      }
    }
    return _t("<p class=\"muted\">Ждём…</p>");
  }
  var PICK_QB = {
    magnet: function () { return view.game === 'fish' ? _t("У кого забрать улов?") : (view.game === 'hack' ? _t("У кого забрать крипту?") : _t("У кого забрать золото?")); },
    swap: function () { return view.game === 'fish' ? _t("С кем поменяться уловом?") : (view.game === 'hack' ? _t("С кем поменяться криптой?") : _t("С кем поменяться золотом?")); },
    heart: function () { return _t("Кому подарить?"); },
    ghost: function () { return _t("Кому отдать?"); }
  };
  function waitLeft() { return mine && mine.wait != null && wEnd ? Math.max(0, wEnd - Date.now()) : 0; }
  function lureHtml() {
    var L = mine.lure | 0, w = '';
    for (var i = 0; i <= FB.Blooket.LURE_MAX; i++) w += '<i class="' + (i <= L ? 'on' : '') + '"></i>';
    return "<p class=\"bk-lure\">" + _t("<span>Наживка: уровень {0} из {1}</span><span class=\"bk-lv\" aria-hidden=\"true\">{2}</span>", [(L + 1), (FB.Blooket.LURE_MAX + 1), w]) + "</p>";
  }
  function repassHtml() {
    if (view.game !== 'hack' || !mine.repass || mine.st === 'pass') return '';
    return "<div class=\"bk-repass\"><p>" + _t("{0}<span><b>Тебя взломали!</b> Выбери новый пароль:</span>", [bImg('lock', 'bk-oi')]) + "</p><div class=\"bk-opts row\">" + mine.repass.map(function (w) {
      return '<button type="button" class="bk-opt sm" data-brepass="' + esc(w) + '">' + esc(w) + '</button>';
    }).join('') + "</div></div>";
  }
  function revealHtml() {
    var r = mine.res || {}, b = mine.box, out = '', unit = bUnit(), nm = r.who ? r.who.name : '';
    if (b && r.k !== 'hackok' && r.k !== 'hackfail') {
      out += '<div class="bk-open">' + b.items.map(function (it, i) {
        return '<div class="bk-prize' + (i === b.pick ? ' on' : '') + '">' + bImg(it.img) + '<b>' + esc(it.t) + '</b><small>' + esc(it.s) + '</small></div>';
      }).join('') + '</div>';
    }
    var head = '', sub = '', mood = r.delta > 0 ? 'good' : (r.delta < 0 ? 'bad' : '');
    switch (r.k) {
      case 'add': head = '+' + r.delta + ' ' + unit; break;
      case 'pct': case 'mul':
        if (r.delta > 0) head = '+' + r.delta + ' ' + unit;
        else { head = _t("Пока нечего умножать"); sub = _t("Сначала заработай немного {0}", [unit]); }
        break;
      case 'lose': head = r.delta < 0 ? '−' + (-r.delta) + ' ' + unit : _t("Нечего терять!"); if (view.game === 'hack' && r.delta < 0) sub = _t("Вирус съел часть крипты"); break;
      case 'none': head = view.game === 'hack' ? _t("Сбой системы") : _t("Пусто"); sub = _t("Повезёт в следующий раз"); break;
      case 'steal':
        if (r.delta > 0) { head = '+' + r.delta + ' ' + unit; sub = _t("Ты крадёшь {0}% у игрока {1}", [r.n, nm]); mood = 'good'; }
        else { head = _t("Красть нечего"); sub = _t("У игрока {0} пока нет золота", [nm]); }
        break;
      case 'swap': head = _t("Обмен с игроком {0}", [nm]); sub = (r.delta >= 0 ? '+' : '−') + Math.abs(r.delta) + ' ' + unit; break;
      case 'hackok': out += bImg('unlock', 'bk-hero'); head = _t("Взлом удался!");
        sub = r.delta > 0 ? _t("+{0} крипты у игрока {1} (пароль «{2}»)", [r.delta, nm, r.word]) : _t("Но у игрока {0} пока нет крипты. Пароль — «{1}»", [nm, r.word]);
        mood = 'good'; break;
      case 'hackfail': out += bImg('lock', 'bk-hero'); head = _t("Пароль не подошёл"); sub = _t("Игрок {0} узнает о попытке взлома", [nm]); mood = 'bad'; break;
      case 'alone': head = _t("Соперников пока нет"); sub = _t("Этот приз сработает, когда в игре будут другие игроки"); break;
    }
    return out + '<div class="bk-result ' + mood + '"><h2>' + esc(head) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>';
  }
  /* Озеро для рыбалки: удочка, леска, поплавок, волны. Двигаются только отдельные слои через transform —
     браузер не перерисовывает картинку каждый кадр, поэтому слабые телефоны не тормозят */
  var LK_WAVE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="16" viewBox="0 0 80 16"><path d="M0 8 Q20 0 40 8 T80 8" fill="none" stroke="#B8ECFF" stroke-width="3" stroke-linecap="round"/></svg>');
  function lakeHtml(cls) {
    return '<div class="bk-lake ' + cls + '" aria-hidden="true">' +
      '<svg class="lk-bg" viewBox="0 0 320 200" width="320" height="200"><defs><linearGradient id="lkSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FD3FF"/><stop offset="1" stop-color="#CDEFFF"/></linearGradient>' +
      '<linearGradient id="lkWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2FA6F0"/><stop offset="1" stop-color="#0B4F9C"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#lkSky)"/><circle cx="262" cy="34" r="18" fill="#FFE27A"/><circle cx="262" cy="34" r="26" fill="#FFE27A" opacity=".25"/>' +
      '<g fill="#fff" opacity=".9"><ellipse cx="70" cy="30" rx="26" ry="9"/><ellipse cx="88" cy="24" rx="16" ry="9"/><ellipse cx="190" cy="44" rx="20" ry="7"/></g>' +
      '<path d="M0 84 L40 62 L78 80 L120 56 L170 82 L214 64 L262 84 L320 70 L320 96 L0 96Z" fill="#4CB87A"/><path d="M0 92 L320 92 L320 96 L0 96Z" fill="#3A9A64"/>' +
      '<rect y="94" width="320" height="106" fill="url(#lkWater)"/>' +
      '<g fill="#0A3F7E" opacity=".3"><path d="M60 176 q10 -7 20 0 q-10 7 -20 0 l-6 -5 v10z"/><path d="M246 156 q10 -6 18 0 q-8 6 -18 0 l-5 -4 v8z"/></g>' +
      '<g fill="#2E8B57"><path d="M296 200 q4 -40 2 -70 q4 30 6 70z"/><path d="M306 200 q2 -30 8 -52 q-2 26 -2 52z"/><path d="M286 200 q-2 -26 -10 -44 q8 20 14 44z"/></g></svg>' +
      '<i class="lk-wave w1" style="background-image:url(\'' + LK_WAVE + '\')"></i><i class="lk-wave w2" style="background-image:url(\'' + LK_WAVE + '\')"></i>' +
      '<i class="lk-r r1"></i><i class="lk-r r2"></i>' +
      '<svg class="lk-line" viewBox="0 0 320 200" width="320" height="200"><path d="M98 32 Q170 64 214 120" fill="none" stroke="#fff" stroke-width="1.6"/></svg>' +
      '<i class="lk-bob"><svg viewBox="0 0 16 24" width="16" height="24"><rect x="7" y="0" width="2" height="9" fill="#333"/><path d="M1 14 a7 7 0 0 1 14 0z" fill="#E21B3C"/><path d="M1 14 a7 7 0 0 0 14 0z" fill="#fff"/></svg></i>' +
      '<svg class="lk-rod" viewBox="0 0 320 200" width="320" height="200"><path d="M-4 200 L98 30" stroke="#6B3E1B" stroke-width="7" stroke-linecap="round"/><path d="M-4 200 L40 128" stroke="#3B2210" stroke-width="10" stroke-linecap="round"/><circle cx="30" cy="146" r="9" fill="#9AA4B2" stroke="#3B4252" stroke-width="3"/></svg>' +
      '<span class="lk-splash"><i></i><i></i><i></i><i></i><i></i></span></div>';
  }
  /* Улов: карточка редкости — свечение, лучи, искры, рыба выпрыгивает, килограммы считаются */
  function catchHtml() {
    var r = mine.res || {}, f = FB.Blooket.FISH_BY[r.id] || FB.Blooket.FISH_BY.boot;
    var sparks = '<span class="bkc-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>';
    if (f.special) {
      var lure = f.special === 'lure';
      return '<div class="bkc special"><div class="bkc-glow"></div><div class="bkc-rays"></div><p class="bkc-rar">' + (lure ? _t("наживка") : _t("клёв")) + '</p>' +
        '<div class="bkc-stage">' + bImg(lure ? 'worm' : 'frenzy', 'bkc-fish') + sparks + '</div>' +
        '<h2 class="bkc-name">' + (lure ? _t("Наживка!") : _t("Клёв!")) + '</h2><p class="bkc-sub">' + (lure ? _t("Теперь уровень {0} — крупная рыба клюёт чаще", [(r.lure + 1)]) : _t("20 секунд все ловят вдвое больше")) + '</p></div>';
    }
    var t = f.tier | 0, kg = r.kg || 0;
    return '<div class="bkc t' + t + '">' + (t >= 6 ? '<div class="bkc-flash" aria-hidden="true"></div>' : '') + '<div class="bkc-glow"></div>' + (t >= 2 ? '<div class="bkc-rays"></div>' : '') +
      '<p class="bkc-rar">' + (t >= 6 ? '⚡ ' : '') + esc(FB.Blooket.TIERS[t]) + (t >= 6 ? ' ⚡' : '') + '</p>' +
      '<div class="bkc-stage">' + bImg(f.id, 'bkc-fish') + (t >= 3 ? sparks : '') + '<span class="bkc-splash" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>' +
      '<h2 class="bkc-name">' + esc(f.name) + '</h2>' +
      (t === 0 ? '<p class="bkc-sub">' + _t("Мусор ничего не весит — повезёт в следующий раз!") + '</p>' :
        '<div class="bkc-kg"><span>+<b class="bkc-n" data-val="0" data-to="' + kg + '">0</b> ' + _t("кг") + '</span>' + (r.x2 ? '<em>' + _t("×2 клёв") + '</em>' : '') + '</div>') +
      '<p class="bkc-total">' + _t("Всего: {0}", ['<b>' + esc(FB.Blooket.fmt(view.game, mine.score)) + '</b>']) + '</p></div>';
  }
  function bk(a, extra, nostep) {
    if (!net || !mine) return;
    var msg = { t: 'bk', a: a };
    Object.keys(extra || {}).forEach(function (k) { msg[k] = extra[k]; });
    if (!nostep) { msg.step = mine.step; bkPend = { step: mine.step, msg: JSON.parse(JSON.stringify(msg)), t: Date.now(), tries: 1 }; }
    net.send(msg);
    FX.unlock(); FX.vibrate(15);
  }
  /* Сразу показываем выбор: нажатая кнопка выделяется (сундук трясётся и открывается), остальные гаснут */
  function chosen(t, sel) {
    var main = UI.$('#phMain');
    UI.$$(sel, main).forEach(function (b) { b.disabled = true; if (b !== t) b.classList.add('dim'); });
    t.classList.add('chosen');
  }
  function onBClick(e) {
    var t = e.target.closest('button');
    if (!t || t.disabled || !mine) return;
    if (t.hasAttribute('data-leave')) { leave(); return; }
    if (t.hasAttribute('data-brepass')) { chosen(t, '[data-brepass]'); bk('setpass', { word: t.getAttribute('data-brepass') }, true); return; }
    if (bkPend && bkPend.step === mine.step) return;
    if (t.hasAttribute('data-bopt')) { chosen(t, '[data-bopt]'); bk('answer', { opt: Number(t.getAttribute('data-bopt')) }); }
    else if (t.hasAttribute('data-bpass')) { chosen(t, '[data-bpass]'); bk('setpass', { word: t.getAttribute('data-bpass') }); }
    else if (t.hasAttribute('data-bpick')) { chosen(t, '[data-bpick]'); FX.play('open'); bk('pick', { i: Number(t.getAttribute('data-bpick')),target:UI.$('#ttTarget')?.value||'' }); }
    else if (t.hasAttribute('data-btarget')) { chosen(t, '[data-btarget]'); bk('target', { target: t.getAttribute('data-btarget') }); }
    else if (t.hasAttribute('data-bbt')) { chosen(t, '[data-bbt]'); bk('bt', { target: t.getAttribute('data-bbt') }); }
    else if (t.hasAttribute('data-bword')) { chosen(t, '[data-bword]'); bk('guess', { word: t.getAttribute('data-bword') }); }
    else if (t.hasAttribute('data-bnext')) { chosen(t, '[data-bnext]'); bk('next', {}); }
    else if (t.hasAttribute('data-bcast')) {
      var stepNow = mine.step;
      castStep = stepNow;
      FX.unlock(); FX.play('click'); FX.vibrate(20);
      renderB();
      clearTimeout(castT);
      castT = setTimeout(function () { if (mine && mine.st === 'cast' && mine.step === stepNow) bk('cast', {}); }, 1500);
    }
  }
  /* Полоска времени игры сверху и повторная отправка хода, если ответ от организатора не пришёл */
  function bTimer(el) {
    var on = view.phase === 'play' && view.left != null && view.total;
    el.hidden = !on;
    if (on) {
      var remain = Math.max(0, (bEnd || (recvAt + view.left)) - Date.now());
      el.firstChild.style.transform = 'scaleX(' + (remain / view.total).toFixed(4) + ')';
      el.classList.toggle('low', remain <= 10000);
    }
    if (mine && mine.st === 'wrong') {
      var ring = document.getElementById('bkWaitRing'), nEl = document.getElementById('bkWaitN');
      if (ring) {
        var left = waitLeft();
        ring.style.setProperty('--p', (left / (mine.waitTotal || 3000)).toFixed(3));
        var t = String(Math.max(1, Math.ceil(left / 1000)));
        if (nEl.textContent !== t) nEl.textContent = t;
      }
    }
    resendPending(renderB);
  }
  function resendPending(rerender) {
    if (bkPend && mine && net) {
      if (mine.step !== bkPend.step) bkPend = null;
      else if (Date.now() - bkPend.t > 1000) {
        if (bkPend.tries < 7) { bkPend.t = Date.now(); bkPend.tries++; net.send(JSON.parse(JSON.stringify(bkPend.msg))); }
        else { bkPend = null; bodyKey = null; net.send({ t: 'sync' }); rerender(); }
      }
    }
  }
  function showAlert(a) {
    var old = document.querySelector('.bk-alert');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'bk-alert ' + (a.mood < 0 ? 'bad' : 'good');
    el.setAttribute('role', 'alert');
    el.textContent = a.txt;
    document.body.appendChild(el);
    phFlash(a.mood < 0 ? 'bad' : 'good');
    if (a.mood < 0) { var sc = document.getElementById('phScore'); if (sc) { sc.classList.remove('hurt'); void sc.offsetWidth; sc.classList.add('hurt'); } }
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); }, 4200);
    if (a.mood < 0) { FX.play('bad'); FX.vibrate([80, 60, 160]); } else { FX.play('neutral'); FX.vibrate(40); }
  }
  /* Эффекты телефона: вспышка, серия верных ответов, «+N» улетает к счёту */
  var bkStreak = 0;
  function phFlash(cls) {
    var el = document.createElement('div');
    el.className = 'ph-flash ' + cls; el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 700);
  }
  function phFloat(txt, cls) {
    var el = document.createElement('div');
    el.className = 'ph-plus ' + (cls || ''); el.setAttribute('aria-hidden', 'true'); el.textContent = txt;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1300);
    var sc = document.getElementById('phScore');
    if (sc) setTimeout(function () { sc.classList.remove('hit'); void sc.offsetWidth; sc.classList.add('hit'); }, 900);
  }
  function phStreak(n) {
    var el = document.createElement('div');
    el.className = 'ph-streak'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<b>🔥 ' + _t("Серия ×{0}!", [n]) + '</b>';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1700);
    FX.play('bonus');
  }
  function bFx() {
    var al = mine.alerts || [], last = al.length ? al[al.length - 1].n : 0;
    var shell = document.querySelector('.ph-game-shell');
    if (shell) { var fon = !!(view.game === 'fish' && frenzyOn()); if (shell.classList.contains('is-frenzy') !== fon) shell.classList.toggle('is-frenzy', fon); }
    if (lastAlert === null) lastAlert = last;
    else if (last > lastAlert) { lastAlert = last; showAlert(al[al.length - 1]); }
    var key = view.phase === 'end' ? 'end:' + view.id : mine.st + ':' + mine.step;
    if (key === lastStKey) return;
    var first = lastStKey === null;
    lastBSt = lastStKey ? lastStKey.split(':')[0] : null;
    lastStKey = key;
    if (first) return;
    var r = mine.res || {};
    if (view.phase === 'end') { if (mine.place === 1) { FX.play('win'); FX.confetti({ count: 150, rain: true }); } return; }
    if (lastBSt === 'q' && ['skill', 'chest', 'cast', 'btarget', 'breveal'].indexOf(mine.st) >= 0) { bkStreak++; phFlash('good'); if (bkStreak >= 3) setTimeout(function () { phStreak(bkStreak); }, 250); }
    if (mine.st === 'wrong') { bkStreak = 0; phFlash('bad'); }
    if (mine.st === 'catch' && r.kg > 0) setTimeout(function () { phFloat('+' + r.kg + ' ' + _t("кг"), 'good'); }, 900);
    if (mine.st === 'reveal' && r.delta) setTimeout(function () { phFloat((r.delta > 0 ? '+' : '−') + Math.abs(r.delta), r.delta > 0 ? 'good' : 'bad'); }, 500);
    if (mine.st === 'reveal' && r.delta > 0 && view.game === 'gold') FX.burst('img/bk/coin.webp', { count: 18, y: innerHeight * 0.4 });
    switch (mine.st) {
      case 'wrong': FX.play('wrong'); FX.vibrate(200); break;
      case 'skill': case 'chest': case 'cast': FX.play('correct'); FX.vibrate([30, 40, 30]); break;
      case 'reveal':
        if (r.delta > 0 || r.k === 'hackok') { FX.play('good'); FX.confetti({ count: 50, y: innerHeight * 0.35 }); }
        else if (r.delta < 0 || r.k === 'hackfail') FX.play('bad');
        else FX.play('neutral');
        break;
      case 'btarget': FX.play('correct'); setTimeout(function () { if (mine && mine.bonus) FX.play('pw_' + mine.bonus.id); }, 350); FX.vibrate([40, 40, 40]); break;
      case 'breveal': {
        var be = mine.bonus && mine.bonus.eff, bid = mine.bonus && mine.bonus.id, viaTarget = lastBSt === 'btarget';
        if (!viaTarget) { FX.play('correct'); setTimeout(function () { FX.play('pw_' + bid); }, 350); FX.vibrate([40, 40, 40]); }
        setTimeout(function () {
          if (be && be.d > 0) { FX.play('good'); FX.confetti({ count: 50, y: innerHeight * 0.35 }); } else if (be && be.d < 0) FX.play('bad');
        }, viaTarget ? 200 : 1300);
        break;
      }
      case 'catch': {
        var f = FB.Blooket.FISH_BY[r.id] || {};
        var n = document.querySelector('.bkc-n');
        if (n) setTimeout(function () { FX.countTo(n, Number(n.getAttribute('data-to')) || 0, f.tier >= 5 ? 1300 : 800); }, 450);
        if (f.tier >= 6) { FX.play('divine'); FX.vibrate([80, 60, 160, 60, 240]); setTimeout(function () { FX.confetti({ count: 200, y: innerHeight * 0.3, colors: ['#FFD23F', '#FF5A5A', '#FFFFFF'] }); }, 500); }
        else if (f.special || f.tier >= 3) { FX.play('good'); FX.confetti({ count: f.tier >= 4 ? 120 : 60, y: innerHeight * 0.35 }); }
        else if (f.tier === 0) FX.play('neutral');
        else FX.play('bonus');
        break;
      }
      case 'q': castStep = null; break;
    }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-kbt]');
    if (!b || !view || view.kind !== 'kahoot' || view.phase !== 'bonus' || !net) return;
    kbSent = view.qi;
    net.send({ t: 'bpick', target: b.getAttribute('data-kbt') });
    FX.unlock(); FX.play('click'); FX.vibrate(20);
    renderK();
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-kopt]');
    if (!b || !view || view.kind !== 'kahoot' || view.phase !== 'q' || !net) return;
    kSent = view.qi;
    net.send({ t: 'answer', opt: Number(b.getAttribute('data-kopt')) });
    FX.unlock(); FX.play('ksent'); FX.vibrate(20);
    renderK();
  });
  /* ================= Режим «Предатель» ================= */
  var roleShow = false, roleT = null, cluesOpen = false, tPick = null, trLastPh = null;
  function trImg(name, cls) { return '<img class="' + (cls || 'tr-i') + '" src="img/tr/' + name + '.svg" alt="" draggable="false">'; }
  function roleOf(r) { return FB.Traitor.ROLES[r] || { name: '', img: 'civ', about: '' }; }
  var T_LBL = { roles: _t("Роли"), day: _t("День"), night: _t("Ночь"), morning: _t("Утро"), vote: _t("Голосование"), verdict: _t("Голосование"), end: _t("Итоги") };
  function renderT() {
    if (mine && !(joinedSent && Date.now() - joinedSent < 5000) &&
        !view.players.some(function (x) { return x.id === pid; })) { mine = null; bkPend = null; }
    if (!mine) {
      if (joinedSent && Date.now() - joinedSent < 5000) return;
      profileScreen();
      return;
    }
    prof.name = mine.name; prof.av = mine.av; prof.team = 0;
    saveSession();
    buildShell();
    var shell = UI.$('.ph-game-shell'), ph = mine.ph;
    if (trLastPh !== ph + mine.day) { trLastPh = ph + mine.day; roleShow = ph === 'roles' ? roleShow : false; tPick = null; cluesOpen = false; }
    shell.style.setProperty('--tc', '#FFD23F');
    shell.setAttribute('data-tr', ph);
    shell.classList.toggle('tr-dead', !mine.alive && ph !== 'lobby');
    UI.patch(UI.$('#phTeam'), FB.Club.avatar(mine, 'av ph-av') + '<span><b>' + FB.Club.nick(mine) + '</b><small>' +
      (ph === 'lobby' ? _t("в игре") : (!mine.alive && ph !== 'end' ? _t("призрак") : (T_LBL[ph] || '') + (mine.day && (ph === 'day' || ph === 'night') ? ' ' + mine.day : ''))) + '</small></span>');
    var sc = UI.$('#phScore');
    sc.classList.add('tr-score');
    FX.countTo(sc, mine.coins);
    var key = 't:' + ph + ':' + mine.day + ':' + mine.st + ':' + mine.step + ':' + (mine.alive ? 1 : 0);
    var main = UI.$('#phMain');
    var same = key === bodyKey;
    if (!same) { bodyKey = key; main.className = 'ph-main bk-ph tr-ph t-' + ph + ' ts-' + mine.st; main.innerHTML = ''; main._html = null; }
    shell.classList.toggle('k-good', ph === 'day' && mine.st === 'res' && !!(mine.res && mine.res.ok));
    shell.classList.toggle('k-bad', ph === 'day' && mine.st === 'res' && !!(mine.res && !mine.res.ok));
    if (!(same && bkPend && bkPend.step === mine.step)) UI.patch(main, tBody());
    var wv = UI.$('#phWinVideo');
    if (wv && !wv.firstChild) UI.winVideo(wv);
    tFx();
  }
  function roleBar() {
    if (!mine.role) return '';
    var r = roleOf(mine.role), n = mine.clues.length;
    return '<div class="tr-bar">' +
      '<button type="button" class="tr-rolebtn' + (roleShow ? ' on' : '') + '" data-trole="1">' +
        (roleShow ? trImg(r.img, 'tr-rbi') + '<span>' + esc(r.name) + '</span>' : _t("<span class=\"tr-eye\">👁</span><span>Моя роль</span>")) + '</button>' +
      (n ? _t("<button type=\"button\" class=\"tr-cluebtn{0}\" data-tclues=\"1\">{1}<span>Улики: {2}</span>", [(cluesOpen ? ' on' : ''), trImg('clue', 'tr-rbi'), n]) + "</button>" : '') +
    '</div>' + (cluesOpen && n ? '<ul class="tr-clues">' + mine.clues.map(clueLi).join('') + '</ul>' : '');
  }
  function clueLi(c) {
    return '<li>' + UI.avImg(c.av) + '<span><b>' + esc(c.name) + '</b> — ' + (c.k === 'civ' ? _t("обычный мирный житель (не медик и не шериф)") : _t("точно не предатель")) + '</span></li>';
  }
  function roleCard() {
    var r = roleOf(mine.role);
    if (!roleShow) {
      return _t("<button type=\"button\" class=\"tr-card hidden\" data-trole=\"1\"><span class=\"tr-card-q\">?</span><b>Нажми, чтобы увидеть свою роль</b><small>Закрой экран рукой — никто не должен видеть!</small></button>");
    }
    return _t("<button type=\"button\" class=\"tr-card r-{0}\" data-trole=\"1\">{1}<b>{2}</b><span>{3}</span>{4}<small>Нажми ещё раз, чтобы спрятать</small>", [mine.role, trImg(r.img, 'tr-card-i'), esc(r.name), esc(r.about), (mine.mates && mine.mates.length ? _t("<span class=\"tr-mates\">Твой напарник: {0}</span>", [mine.mates.map(function (m) { return UI.avImg(m.av) + '<b>' + esc(m.name) + '</b>'; }).join(', ')]) : '')]) + "</button>";
  }
  function ghostHtml(txt) {
    return "<div class=\"tr-ghost\">" + trImg('ghost', 'tr-ghost-i') + "<h2 class=\"ph-h\">" + _t("Ты призрак") + "</h2><p>" + esc(txt) + "</p><p class=\"muted\">" + _t("Твоя роль: <b>{0}</b>", [esc(roleOf(mine.role).name)]) + "</p></div>";
  }
  function newsHtml(list) {
    return '<ul class="tr-pnews">' + (list || []).map(function (n) {
      var r = n.role ? roleOf(n.role) : null, t = '', img = 'sleep';
      switch (n.k) {
        case 'out': img = 'traitor'; t = _t("Жертва предателя этой ночью: <b>{0}</b>. Роль: {1}.", [esc(n.p.name), esc(r.name.toLowerCase())]); break;
        case 'saved': img = 'saved'; t = _t("Предатель напал, но медик спас: <b>{0}</b> остаётся в игре!", [esc(n.p.name)]); break;
        case 'clean': img = 'clean'; t = _t("Проверка шерифа: <b>{0}</b> — не предатель.", [esc(n.p.name)]); break;
        case 'shot': img = 'sheriff'; t = _t("Шериф вычислил предателя: <b>{0}</b>!", [esc(n.p.name)]); break;
        default: t = _t("Ночь прошла спокойно.");
      }
      return '<li class="n-' + n.k + '">' + trImg(img, 'tr-pni') + '<span>' + t + '</span></li>';
    }).join('') + '</ul>';
  }
  function winHtml() {
    if (!mine.winner) return '';
    var town = mine.winner === 'town';
    return _t("<div class=\"tr-pwin {0}\">{1}<b>{2}</b><span>Смотри итоги на большом экране</span>", [(town ? 'good' : 'bad'), trImg(town ? 'civ' : 'traitor', 'tr-pni'), (town ? _t("Мирные жители победили!") : _t("Предатель победил!"))]) + "</div>";
  }
  var PICK_T = {
    kill: [_t("Кого выбить этой ночью?"), _t("Выбери жертву. Утром все узнают, кто выбыл.")],
    heal: [_t("Кого вылечить этой ночью?"), _t("Если предатель нападёт именно на него — он останется в игре. Можно себя. Одного и того же — не две ночи подряд.")],
    check: [_t("Кого проверить?"), _t("Если это предатель — он выбывает. Если нет — утром все узнают, что он не предатель.")],
    suspect: [_t("Кого ты подозреваешь?"), _t("Пока город спит, отметь подозреваемого — так никто не поймёт, у кого какая роль.")],
    vote: [_t("Кого выгнать?"), _t("Больше всех голосов — выбывает. Можно пропустить.")]
  };
  function pickHtml() {
    var mode = mine.mode, t = PICK_T[mode] || PICK_T.suspect;
    var cur = tPick && tPick.ph === mine.ph ? tPick.id : mine.pick;
    var list = (mine.targets || []).map(function (o) {
      var on = cur === o.id;
      return '<button type="button" class="tr-pick' + (on ? ' on' : '') + '" data-tpick="' + esc(o.id) + '"' + (o.ok ? '' : ' disabled') + '>' +
        UI.avImg(o.av) + '<b>' + esc(o.name) + '</b>' +
        (o.mate ? _t("<small>напарник</small>") : (o.me ? _t("<small>это ты</small>") : (!o.ok ? '<small>' + (mode === 'heal' ? _t("лечил прошлой ночью") : _t("уже проверен")) + '</small>' : ''))) +
        (on ? '<span class="tr-tick">✓</span>' : '') + '</button>';
    }).join('');
    if (mode === 'vote') list += _t("<button type=\"button\" class=\"tr-pick skip{0}\" data-tpick=\"skip\"><span class=\"tr-skipi\">⏭</span><b>Пропустить</b>{1}", [(cur === 'skip' ? ' on' : ''), (cur === 'skip' ? '<span class="tr-tick">✓</span>' : '')]) + "</button>";
    var mates = mode === 'kill' && mine.mates && mine.mates.length ? "<p class=\"tr-note\">" + _t("Цель у вас с напарником общая: {0} видит твой выбор.", [mine.mates.map(function (m) { return esc(m.name); }).join(', ')]) + "</p>" : '';
    return '<h2 class="ph-h">' + t[0] + '</h2><p class="tr-note">' + t[1] + '</p>' + mates +
      '<div class="tr-picks">' + list + '</div>' +
      (cur ? _t("<p class=\"tr-ok\">Выбор принят. Можно поменять, пока время не вышло.</p>") : '');
  }
  function boardHtml() {
    var left = mine.perDay - mine.dayN, b = mine.board || [], d = mine.d || [];
    var full = left <= 0;
    var clue = mine.clueDay ? _t("<span class=\"tr-cl done\">{0}Улика за сегодня получена</span>", [trImg('clue', 'tr-cli')]) :
      _t("<span class=\"tr-cl\">{0}До улики: {1} {2}</span>", [trImg('clue', 'tr-cli'), Math.max(0, mine.clueAt - mine.dayOk), UI.plural(Math.max(0, mine.clueAt - mine.dayOk), 'верный', 'верных', 'верных')]);
    var tiles = '';
    for (var i = 0; i < b.length; i++) {
      var st = b[i], n = i + 1;
      tiles += _t("<button type=\"button\" class=\"tr-tile d{0}{1}\" data-tn=\"{2}\"{3} aria-label=\"Вопрос {4}\">{5}", [(d[i] || 1), (st === 1 ? ' ok' : (st === -1 ? ' bad' : '')), n, (st !== 0 || full ? ' disabled' : ''), n, (st === 1 ? '✓' : (st === -1 ? '✗' : n))]) + "</button>";
    }
    return '<div class="tr-dayh"><b>' + (full ? _t("На сегодня всё!") : _t("Осталось {0} {1}", [left, UI.plural(left, 'вопрос', 'вопроса', 'вопросов')])) + '</b>' + clue + '</div>' +
      (full ? _t("<p class=\"tr-note\">Жди ночи. Подумай, кто ведёт себя подозрительно.</p>") : "<p class=\"tr-note\">" + _t("Чем больше номер — тем труднее и дороже: №{0} = 370 монет. Ошибка — минус половина.", [37]) + "</p>") +
      '<div class="tr-board">' + tiles + '</div>';
  }
  function tBody() {
    var m = mine, ph = m.ph, dis = bkPend && bkPend.step === m.step ? ' disabled' : '';
    if (ph === 'end') {
      var r = roleOf(m.role), won = m.won;
      return "<div class=\"ph-end\">" + (m.place === 1 ? '<div class="ph-win"><img class="ph-trophy" src="img/ui/trophy.webp" alt=""><div class="win-video ph-win-video" id="phWinVideo"></div></div>' :
        '<div class="ph-win"><img class="ph-trophy" src="img/ui/' + (m.place <= 3 ? 'medal' + m.place : 'clap') + '.webp" alt=""></div>') + (m.winner ? '<h2 class="ph-h">' + (won ? _t("Твоя сторона победила!") : _t("Твоя сторона проиграла")) + '</h2>' : _t("<h2 class=\"ph-h\">Игра окончена</h2>")) + (m.role ? "<p class=\"tr-endrole\">" + _t("{0}<span>Твоя роль: <b>{1}</b></span>", [trImg(r.img, 'tr-pni'), esc(r.name)]) + "</p>" : '') + "<p class=\"k-pts center\">" + _t("{0} монет{1}", [m.coins, (m.bonus ? " " + _t("<small>(+{0} за победу)</small>", [m.bonus]) : '')]) + "</p><p class=\"muted center\">" + _t("{0}-е место из {1}. Верных ответов: {2} из {3}", [m.place, m.of, m.right, (m.right + m.wrong)]) + "</p><p class=\"muted center\">" + _t("Организатор может начать новую игру — не закрывай страницу.") + "</p><button type=\"button\" class=\"btn btn-ghost\" data-leave=\"1\">" + _t("Выйти") + "</button></div>";
    }
    if (ph === 'lobby' || !m.role) {
      return "<div class=\"ph-wait\"><div class=\"ph-big-av\">" + UI.avImg(m.av, 'big-av') + "</div><h2 class=\"ph-h\">" + _t("Ты в игре!") + "</h2><div class=\"bk-rules\">" + trImg('traitor', 'bk-img') + "<p>" + _t("<b>Предатель</b>Скоро ты узнаешь свою роль. Никому не показывай телефон!") + "</p></div><p class=\"muted\">" + _t("Найди свой ник на большом экране. Игра скоро начнётся.") + "</p></div>";
    }
    switch (ph) {
      case 'roles':
        return "" + roleCard() + "<p class=\"muted center\">" + _t("Скоро наступит день 1.") + "</p>";
      case 'day':
        if (!m.alive) return roleBar() + ghostHtml(_t("Призраки молчат и не отвечают на вопросы. Смотри, что будет дальше!"));
        if (m.st === 'q' && m.q) {
          return '<p class="tr-qh"><span class="tr-qn d' + m.q.d + '">№' + m.q.n + '</span><span class="tr-qv">+' + m.q.value + ' / −' + m.q.pen + '</span></p>' +
            '<p class="bk-topic">' + esc(m.q.topic) + '</p><h2 class="ph-q k-q">' + VT(m.q.text, 'tq', 'veil-q') + '</h2><div class="k-grid">' + m.q.opts.map(function (o, i) {
              return '<button type="button" class="k-btn" data-topt="' + i + '" style="--kc:' + KCOL[i] + '"' + dis + (veilOn ? ' aria-label="' + SHAPES[i] + '"' : '') + '><span class="kh-shape">' + SHAPES[i] + '</span>' + (veilOn ? VT(o, 'to' + i, 'veil-o') : '<span>' + esc(o) + '</span>') + '</button>';
            }).join('') + '</div>';
        }
        if (m.st === 'res' && m.res) {
          var R = m.res;
          return "<div class=\"k-res\"><div class=\"k-res-ico\">" + (R.ok ? '✓' : '✗') + "</div><h2>" + (R.ok ? _t("Верно!") : _t("Неверно")) + "</h2><p class=\"k-pts\">" + _t("{0} монет", [(R.delta > 0 ? '+' + R.delta : (R.delta < 0 ? '−' + (-R.delta) : '0'))]) + "</p>" + (R.ok ? '' : "<p class=\"k-right\">" + _t("Правильно: {0}", [esc(R.opts[R.correct])]) + "</p>") + "</div>" + (R.clue ? "<div class=\"tr-newclue\">" + _t("{0}<span><small>Новая улика!</small>{1}</span>", [trImg('clue', 'tr-pni'), clueLi(R.clue).replace(/^<li>|<\/li>$/g, '')]) + "</div>" : '') + "<button type=\"button\" class=\"btn btn-yellow btn-lg bk-next\" data-tback=\"1\"" + dis + ">" + (m.dayN >= m.perDay ? _t("Готово") : _t("К вопросам")) + "</button>";
        }
        return roleBar() + boardHtml();
      case 'night':
        if (!m.alive) return ghostHtml(_t("Ночью призраки спят."));
        return roleBar() + pickHtml();
      case 'morning':
        return "" + roleBar() + "<h2 class=\"ph-h\">" + _t("Что случилось ночью") + "</h2>" + newsHtml(m.news) + winHtml() + (m.winner ? '' : _t("<p class=\"tr-note center\">Смотри на большой экран и обсуждай с классом, кто предатель.</p>"));
      case 'vote':
        if (!m.alive) return ghostHtml(_t("Призраки не голосуют."));
        return roleBar() + pickHtml();
      case 'verdict': {
        var d = m.verdict || {}, txt;
        if (d.out) txt = _t("<b>{0}</b> выбывает. {1}", [esc(d.out.name), (d.role === 'traitor' ? _t("Это предатель!") : _t("Это не предатель. Роль: {0}.", [esc(roleOf(d.role).name.toLowerCase())]))]);
        else txt = ({ none: _t("Никто не проголосовал."), tie: _t("Голоса разделились — никто не выбывает."), skip: _t("Большинство решило пропустить.") })[d.why] || '';
        return roleBar() + '<div class="tr-verdict">' + trImg('vote', 'tr-ghost-i') + (d.out ? UI.avImg(d.out.av, 'big-av') : '') + '<p>' + txt + '</p></div>' + winHtml();
      }
    }
    return _t("<p class=\"muted\">Ждём…</p>");
  }
  function onTClick(e) {
    var t = e.target.closest('button');
    if (!t || t.disabled || !mine) return;
    if (t.hasAttribute('data-leave')) { leave(); return; }
    if (t.hasAttribute('data-trole')) {
      roleShow = !roleShow; FX.unlock(); FX.vibrate(15);
      clearTimeout(roleT);
      if (roleShow && mine.ph !== 'roles') roleT = setTimeout(function () { roleShow = false; if (view && view.kind === 'traitor') { bodyKey = null; renderT(); } }, 4000);
      bodyKey = null; renderT(); return;
    }
    if (t.hasAttribute('data-tclues')) { cluesOpen = !cluesOpen; bodyKey = null; renderT(); return; }
    if (t.hasAttribute('data-tpick')) {
      var id = t.getAttribute('data-tpick');
      tPick = { ph: mine.ph, id: id };
      bk(mine.ph === 'vote' ? 'vote' : 'choose', { target: id }, true);
      FX.play('click');
      bodyKey = null; renderT(); return;
    }
    if (bkPend && bkPend.step === mine.step) return;
    if (t.hasAttribute('data-tn')) { chosen(t, '[data-tn]'); FX.play('open'); bk('open', { n: Number(t.getAttribute('data-tn')) }); }
    else if (t.hasAttribute('data-topt')) { chosen(t, '[data-topt]'); bk('answer', { opt: Number(t.getAttribute('data-topt')) }); }
    else if (t.hasAttribute('data-tback')) { chosen(t, '[data-tback]'); bk('back', {}); }
  }
  function tTimer(el) {
    var on = view && view.left != null && view.total && ['day', 'night', 'vote'].indexOf(view.phase) >= 0 && !view.winner;
    el.hidden = !on;
    if (on) {
      var remain = Math.max(0, (bEnd || (recvAt + view.left)) - Date.now());
      el.firstChild.style.transform = 'scaleX(' + Math.min(1, remain / view.total).toFixed(4) + ')';
      el.classList.toggle('low', remain <= 10000);
    }
    resendPending(renderT);
  }
  function tFx() {
    var al = mine.alerts || [], last = al.length ? al[al.length - 1].n : 0;
    if (lastAlert === null) lastAlert = last;
    else if (last > lastAlert) { lastAlert = last; showAlert(al[al.length - 1]); }
    var key = mine.ph + ':' + mine.day + ':' + mine.st + ':' + mine.step;
    if (key === lastStKey) return;
    var first = lastStKey === null, prevPh = lastStKey ? lastStKey.split(':')[0] : null;
    lastStKey = key;
    if (first) return;
    if (mine.ph === 'day' && mine.st === 'res' && mine.res) {
      if (mine.res.ok) { FX.play('correct'); FX.vibrate([30, 40, 30]); if (mine.res.clue) FX.confetti({ count: 50, y: innerHeight * 0.35 }); }
      else { FX.play('wrong'); FX.vibrate(200); }
      return;
    }
    if (prevPh === mine.ph) return;
    switch (mine.ph) {
      case 'roles': FX.play('open'); FX.vibrate([40, 60, 40]); break;
      case 'night': FX.play('neutral'); FX.vibrate(60); break;
      case 'day': case 'vote': FX.vibrate(40); break;
      case 'morning': FX.play('bonus'); break;
      case 'end': if (mine.won) { FX.play('win'); FX.confetti({ count: 150, rain: true }); } break;
    }
  }
})(window);

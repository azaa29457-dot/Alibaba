/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — экран организатора: лобби, игровое поле, вопрос, бонусы, итоги. */
(function (root) {
  'use strict';
  var FB = root.FB, E = FB.Engine, UI = FB.UI, FX = FB.FX;
  var esc = UI.esc;
  var H = FB.Host = {};
  var ANS_COLORS = ['#6A4DFF', '#008F7A', '#E06A00', '#E0337F'];

  var s = null;          // состояние игры (движок)
  function G() { return s && s.kind === 'kahoot' ? FB.Kahoot : (s && s.kind === 'blooket' ? FB.Blooket : (s && s.kind === 'traitor' ? FB.Traitor : E)); }
  function isNetMode(m) { return m === 'phones' || m === 'kahoot' || m === 'blooket' || m === 'traitor'; }
  function personal() { return !!s && (s.kind === 'blooket' || s.kind === 'traitor'); } // у каждого телефона своя часть состояния
  var dirty = false, lastPub = 0; // Blooket: общая часть рассылается не чаще раза в 0,8 с
  var net = null;        // сеть (только режим с телефонами)
  var netStatus = null;
  var timers = [];
  var raf = 0;
  var built = null;      // какой экран сейчас построен
  var ovKey = null;      // какой оверлей построен
  var lastTickSec = null;

  /* ---------- Сохранение ---------- */
  /* Какие игры можно вести с телефона: все, кроме Baamboozle (там нужен большой экран) */
  function phoneOk(kind) { return kind === 'kahoot' || kind === 'blooket' || kind === 'traitor'; }
  H.savedGame = function () {
    var g = UI.store.get('alibaba.host', null);
    if (!g || !g.s || g.s.phase === 'end') return null;
    if (Date.now() - (g.t || 0) > 12 * 3600 * 1000) return null;
    if (g.s.kind === 'kahoot') {
      if (!g.s.qs) return null;
      var kl = FB.Kahoot.left(g.s);
      return { phoneOk: true, title: g.s.cfg.title, left: kl, text: _t("осталось {0} {1}", [kl, UI.plural(kl, 'вопрос', 'вопроса', 'вопросов')]) };
    }
    if (g.s.kind === 'blooket') {
      if (!g.s.pool || !FB.Blooket.ORDER.includes(g.s.game)) return null;
      var bm = g.s.phase === 'play' ? Math.max(1, Math.ceil((g.s.ends - (g.t || 0)) / 60000)) : 0;
      return { phoneOk: true, title: g.s.cfg.title, left: bm, text: bm ? _t("осталось около {0} мин", [bm]) : _t("игра ещё не началась") };
    }
    if (g.s.kind === 'traitor') {
      if (!g.s.pool) return null;
      return { phoneOk: true, title: g.s.cfg.title, left: 1, text: g.s.day ? _t("идёт день {0}", [g.s.day]) : _t("игра ещё не началась") };
    }
    return g.s.tiles ? { title: g.s.cfg.title, left: E.leftTiles(g.s) } : null;
  };
  H.clearSave = function () { UI.store.del('alibaba.host'); };
  function save() {
    if (!s) return;
    UI.store.set('alibaba.host', { t: Date.now(), s: s });
    if (FB.Log) FB.Log.touch(s); // журнал игр для админ-панели
    if (luckHost && FB.Luck && FB.Luck.isOpen()) FB.Luck.update(luckData());
  }

  /* ---------- Удача (только главный админ): клавиша L на компьютере или 🍀 на телефоне главного админа ---------- */
  var luckHost = false;
  function luckGame() { return !!s && (s.kind === 'kahoot' || s.kind === 'blooket') && !!FB.Luck; }
  function luckData() { return FB.Luck.roster(s, G()); }
  function luckSend(errTo,err){
    const d=luckData();
    if(luckHost&&FB.Luck.isOpen())FB.Luck.update(d);
    Object.keys(s.luckAdm||{}).forEach(id=>{
      if(s.players[id]&&net)net.sendTo(id,{t:'luckl',to:id,round:s.id,...d,err:id===errTo?err:undefined});
    });
  }
  function luckRun(actor,a,id,l,me){
    const result=FB.Luck.cmd(s,G(),actor,a,id,l,me,Date.now());
    if(result===true){
      if(a==='pts'){
        s.v++;
        if(personal())sendMe(Object.keys(s.players));
        flush();render();
      }else save();
    }
    return result===true?undefined:result||'invalid';
  }
  function openLuck(){
    if(!luckGame()||!FB.Adm?.canManage())return;
    luckHost=true;
    const room=s,round=s.id;
    FB.Luck.open({
      main:FB.Adm.isMain(),
      cmd(a,id,l){
        if(!FB.Adm.canManage()||s!==room||s.id!==round)return FB.Luck.close();
        const error=luckRun(FB.Adm.isMain()?'main':'super',a,id,l,null);
        if(error)UI.toast(FB.Luck.feedback(error));
        luckSend();
      }
    },luckData());
  }
  async function luckMsg(pid,m){
    const room=s,p=s.players[pid], lm={k:'luck',c:m.c,p:m.p,n:Number(m.n),a:String(m.a||''),id:String(m.id||''),l:m.l==null?null:Number(m.l),by:String(m.by||''),sig:String(m.sig||'')};
    const ok=lm.p===pid&&lm.c===String(room.id)&&Number.isSafeInteger(lm.n)&&await FB.Adm.verifyMsg(lm);
    if(s!==room||s.players[pid]!==p||!luckGame()||lm.c!==String(s.id))return;
    if(!ok||lm.n<=(s.luckN?.[pid]||0)){
      if(net)net.sendTo(pid,{t:'luckl',to:pid,round:s.id,err:ok?'old':'sig'});
      return;
    }
    s.luckN=s.luckN||{};s.luckN[pid]=lm.n;
    s.luckAdm=s.luckAdm||{};s.luckAdm[pid]=1;
    if(!lm.by&&!FB.Luck.owner(s,pid)){s.owners=s.owners||{};s.owners[pid]=true;save()}
    const err=lm.a==='get'?undefined:luckRun(lm.by?'super':'main',lm.a,lm.id,lm.l,pid);
    luckSend(pid,err);
  }

  /* ---------- Запуск ---------- */
  H.create = function (cfg) {
    if (UI.isPhone() && !phoneOk(cfg.mode)) { UI.home(); return; } // Baamboozle — только на большом экране
    H.stop();
    if (isNetMode(cfg.mode)) cfg.code = FB.Net.makeCode();
    s = cfg.mode === 'kahoot' ? FB.Kahoot.create(cfg, Date.now()) :
      (cfg.mode === 'blooket' ? FB.Blooket.create(cfg, Date.now()) :
        (cfg.mode === 'traitor' ? FB.Traitor.create(cfg, Date.now()) : E.createGame(cfg, Date.now())));
    s.ac = cfg.ac !== false; // античит на телефонах
    s.veil = !!cfg.veil;      // текст вопросов на телефонах — «бегущим шумом» (от Gemini)
    s.app = false; // Совместимость с предыдущей версией сайта на телефонах.
    save();
    begin(false);
  };
  H.resume = function () {
    var g = UI.store.get('alibaba.host', null);
    if (!g || !g.s || (g.s.kind === 'blooket' && !FB.Blooket.ORDER.includes(g.s.game))) { UI.home(); return; }
    if (UI.isPhone() && !phoneOk(g.s.kind)) { UI.home(); return; }
    H.stop();
    s = g.s;
    E.restoreAvatars(s);
    s.app = false;
    delete s.cfg.appOnly;
    Object.keys(s.players || {}).forEach(function (k) { s.players[k].online = false; });
    if (s.kind === 'kahoot') { if (s.phase === 'q' || s.phase === 'get') { s.phase = 'get'; s.until = Date.now() + FB.Kahoot.GET_READY; s.cur.ans = {}; } }
    else if (s.kind === 'blooket') {
      // пока организатор был не на странице, время игры стояло
      if (s.phase === 'play') s.ends = Date.now() + Math.max(30000, s.ends - (g.t || Date.now()));
      s.frenzy = 0;
    }
    else if (s.kind === 'traitor') { if (s.until) s.until = Date.now() + Math.max(20000, s.until - (g.t || Date.now())); }
    else if (s.cur && s.cur.deadline) s.cur.deadline = Date.now() + s.cfg.timer * 1000; // время на вопрос заново
    s.v++;
    save();
    begin(true);
  };
  H.stop = function () {
    FB.Club.reset();
    monQ = []; monOn = false; banQ = []; banOn = 0; bkLead = ''; bkSec = -1;
    UI.$$('.mon-ov, .bk-ban, .bk-shout, #bCount').forEach(function (x) { x.remove(); });
    if (FB.Luck) FB.Luck.close();
    luckHost = false;
    if (FB.Log) FB.Log.flush();
    timers.forEach(function (t) { clearInterval(t); });
    timers = [];
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (net) { var n = net; net = null; setTimeout(function () { n.stop(); }, 400); }
    netStatus = null;
    built = null; ovKey = null;
    pClear(); kEndClear();
    FX.music(null);
    removeCelebration();
    root.onbeforeunload = null;
    document.removeEventListener('keydown', onKey);
    FX._wantAwake = false;
  };
  H.active = function () { return !!s && built !== null; };

  function begin(resumed) {
    if(isNetMode(s.mode)&&FB.Adm?.fetch)FB.Adm.fetch().catch(()=>{});
    UI.applyTheme(s.cfg.theme);
    FX._wantAwake = true;
    FX.keepAwake();
    if (isNetMode(s.mode)) startNet(resumed);
    timers.push(setInterval(tick, 200));
    timers.push(setInterval(presence, 3000));
    timers.push(setInterval(function () {
      broadcast();
      // Blooket: раз в 5 с каждый телефон ещё раз получает свою часть (вдруг сообщение потерялось)
      if (personal()) sendMe(Object.keys(s.players).filter(function (k) { return s.players[k].online; }));
    }, 5000));
    document.addEventListener('keydown', onKey);
    root.onbeforeunload = function (e) {
      if (s && s.phase !== 'end') { e.preventDefault(); e.returnValue = ''; return ''; }
    };
    render(true);
    raf = requestAnimationFrame(frame);
  }

  function startNet(resumed) {
    netStatus = { peer: 'connecting', mqtt: [], loading: true };
    FB.Net.ready().then(function (libs) {
      if (!s) return;
      if (!libs.mqtt && !libs.peer) { netStatus = { failed: true, peer: 'error', mqtt: [] }; render(); return; }
      net = new FB.Net.HostNet(s.code, {
        onMsg: onMsg,
        onStatus: function (st) { netStatus = st; renderNet(); },
        onChannelUp: function () { broadcast(); },
        onCodeTaken: function () {
          s.code = FB.Net.makeCode(); s.v++; save();
          net = null; startNet(false); render();
        }
      }, { strictCode: !resumed });
      net.start();
    });
  }

  /* ---------- Действия ---------- */
  H.act = function (a) {
    if (!s) return false;
    if((a.type==='kick'&&!a.automatic||a.type==='setTeam'&&a.byHost)&&FB.Luck.owner(s,a.pid)||
      a.type==='tdel'&&a.tid&&Object.values(s.players).some(p=>p.tid===a.tid&&FB.Luck.owner(s,p.id))){
      UI.toast(_t('Главный админ защищён'));return false;
    }
    var r = G().act(s, a, Date.now());
    if(r.ok&&a.type==='restart'){FB.Luck.close();luckHost=false}
    if(r.ok&&a.type==='kick'&&FB.Luck)FB.Luck.forget(s,a.pid);
    if(r.ok&&a.type==='join'&&a.owner){s.owners=s.owners||{};s.owners[a.pid]=true}
    if(r.ok&&luckGame()&&['join','kick','tmake','tjoin','tdel'].includes(a.type))luckSend();
    if (personal()) {
      var to = (r.touched || []).slice();
      if (!r.ok && a.fromPhone && a.pid) to.push(a.pid); // ход не принят — телефон получит, что на самом деле
      sendMe(to); // телефону — сразу, до перерисовки большого экрана
      if (r.ok) {
        dirty = true;
        if (['start', 'end', 'restart', 'join', 'kick', 'addtime', 'tmake', 'tjoin', 'tdel'].indexOf(a.type) >= 0 || (a.type === 'tick' && s.phase !== 'play') ||
          r.events.some(function (e) { return e.type === 'end'; })) flush();
        render();
        fxEvents(r.events);
      }
      return r.ok;
    }
    if (r.ok) {
      save();
      broadcast();
      render();
      fxEvents(r.events);
    }
    return r.ok;
  };
  /* ---------- Праздник победы ---------- */
  var celT = null;
  function removeCelebration() {
    clearTimeout(celT);
    var el = document.getElementById('celebrate');
    if (el) el.remove();
  }
  function celebrate() {
    if (!s || s.phase !== 'end') return;
    FX.play('win');
    FX.confetti({ count: 240, rain: true });
    // повторные залпы — только если экран итогов ещё открыт (не ушли на главную или в админ-панель)
    setTimeout(function () { if (built) FX.confetti({ count: 140, y: innerHeight * 0.35, power: 13 }); }, 900);
    setTimeout(function () { if (built) { FX.confetti({ count: 110, x: innerWidth * 0.15, y: innerHeight * 0.55, power: 11 }); FX.confetti({ count: 110, x: innerWidth * 0.85, y: innerHeight * 0.55, power: 11 }); } }, 1800);
  }
  function closePlayers() { if (net) net.broadcast({ t: 'closed' }); }
  function broadcast() {
    if (net && s) net.broadcast({ t: 'state', s: G().view(s), ac: s.ac !== false, veil: !!s.veil, app: !!s.app, ack: 1, okm: okMap() });
  }
  function flush() { dirty = false; lastPub = Date.now(); save(); broadcast(); }
  function sendMe(pids) {
    if (!net || !personal()) return;
    var seen = {}, M = G();
    pids.forEach(function (pid) {
      if (seen[pid] || !s.players[pid]) return;
      seen[pid] = 1;
      net.sendTo(pid, { t: 'me', s: M.me(s, pid) });
    });
  }
  /* Удалить игрока: сообщение уходит и лично, и всем каналам (телефон проверит, что это про него) — так оно не потеряется */
  function kickPlayer(pid, automatic) {
    if(!H.act({type:'kick',pid,automatic}))return false;
    if (net) { net.sendTo(pid, { t: 'kicked', to: pid }); net.broadcast({ t: 'kicked', to: pid }); }
    return true;
  }
  var BK_MOVES = ['answer', 'next', 'pick', 'target', 'guess', 'setpass', 'cast', 'bt'];
  var TR_MOVES = ['open', 'answer', 'back', 'choose', 'vote'];

  // Проверка завершается до бронирования. После ожидания заново сверяем комнату и занятые места.
  async function authorizeJoin(pid,m,via){
    const room=s, round=s.id, o=m.proof, connection=net;
    let role='';
    try {
      if(o && o.k==='room-join' && o.c===String(round) && o.p===pid && o.a===m.name && o.id===m.av &&
         Number.isSafeInteger(o.n) && await FB.Adm.verifyMsg(o))role=o.by?'super':'main';
      else if(!o && E.monsterAv(m.av) && await FB.Adm.avatarMember(m.dev))role='admin';
    } catch (_) {}
    if(s!==room||net!==connection||s.id!==round||s.players[pid])return;
    if(!role){net.sendTo(pid,{t:'averror',to:pid,why:'role'});return}
    onMsg(pid,m,via,role);
  }
  function onMsg(pid, m, via, role) {
    if (!s) return;
    // В старом открытом окне приложения ещё может работать прежняя страница.
    if (m.t === 'join' && m.app) {
      net.sendTo(pid, { t: 'nojoin', to: pid, why: 'retired' });
      return;
    }
    if(!pid||Object.hasOwn(Object.prototype,pid))return;
    var p = s.players[pid];
    if (m.t === 'hello') {
      var hi = { t: 'welcome', s: G().view(s), ac: s.ac !== false, veil: !!s.veil, app: !!s.app, ack: 1, okm: okMap() };
      if (personal()) hi.me = G().me(s, pid);
      net.reply(via, pid, hi);
      if(p)FB.Club.sync(s,msg=>net.reply(via,pid,msg));
      if (p) touch(pid);
      return;
    }
    if (p) touch(pid);
    switch (m.t) {
      case 'tc':
        if(p) FB.Club.host(s,pid,m,net,()=>{if(s&&net)render()});
        break;
      case 'join':
        if (!p) {
          var nn = E.cleanName(m.name, 20).toLowerCase().replace(/ё/g, 'е');
          var taken = nn && Object.keys(s.players).some(function (id) { return id !== pid && E.cleanName(s.players[id].name, 20).toLowerCase().replace(/ё/g, 'е') === nn; });
          if (taken) { net.sendTo(pid, { t: 'nametaken', to: pid, name: E.cleanName(m.name, 20) }); break; } // одинаковые ники нельзя
          // одно устройство — один игрок
          if (s.ac !== false && m.priv) { net.sendTo(pid, { t: 'nojoin', to: pid, why: 'private' }); break; }
          var dv = String(m.dev || ''), bt = String(m.bat || ''), same = null, sameBat = null;
          Object.keys(s.players).forEach(function (id) {
            var q = s.players[id];
            if (id === pid) return;
            if (dv && q.dev === dv) same = id;
            else if (bt && q.bat === bt) sameBat = id;
          });
          if (same) { var o = s.players[same]; net.sendTo(pid, { t: 'samedev', to: pid, other: { pid: same, name: o.name, av: o.av } }); break; }
          if (sameBat && s.ac !== false) { net.sendTo(pid, { t: 'nojoin', to: pid, why: 'device' }); break; }
        }
        if(!p&&!role&&(m.proof||E.monsterAv(m.av)))return authorizeJoin(pid,m,via);
        const action={type:'join',pid,name:m.name,team:Number(m.team),av:m.av,iphone:m.iphone===true,verifiedAvatar:!!role,owner:role==='main'};
        if(!p&&!E.joinAvatar(s,action)){
          net.sendTo(pid,{t:'averror',why:'taken',to:pid,s:G().view(s)});return;
        }
        H.act(action);
        if (s.players[pid] && !p) {
          var np = s.players[pid];
          FB.Club.sync(s,msg=>net.sendTo(pid,msg));
          np.dev = String(m.dev || '').slice(0, 40); np.hw = String(m.hw || '').slice(0, 40); np.bat = String(m.bat || '').slice(0, 50);
          // тот же «железный» отпечаток (а заряд неизвестен, например на айфоне) — подсказываем организатору
          var twin = np.hw && Object.keys(s.players).filter(function (id) { return id !== pid && s.players[id].hw === np.hw && s.players[id].online !== false; })[0];
          if (twin && s.ac !== false && !(np.bat && s.players[twin].bat)) cheatBox(np, _t("возможно, играет с того же телефона, что и «{0}» (или у них одинаковые телефоны)", [s.players[twin].name]), pid);
          save();
        }
        net.sendTo(pid, { t: 'state', s: G().view(s), ac: s.ac !== false, veil: !!s.veil, app: !!s.app, ack: 1, okm: okMap() });
        break;
      case 'team': H.act({ type: 'setTeam', pid: pid, team: Number(m.team) }); break;
      case 'squad': // командный режим Kahoot/Blooket: создать команду или вступить в неё
        if ((s.kind === 'kahoot' || s.kind === 'blooket') && p) {
          var sa = { type: m.a === 'make' ? 'tmake' : 'tjoin', pid: pid, name: String(m.name || '').slice(0, 40), tid: String(m.tid || ''), fromPhone: true };
          if (!H.act(sa) && sa.why) net.sendTo(pid, { t: 'terr', to: pid, why: sa.why });
        }
        break;
      case 'luck': if (p && luckGame() && FB.Adm && FB.Adm.verifyMsg) return luckMsg(pid, m); break;
      case 'pick': if (p) H.act({ type: 'pick', tile: Number(m.tile), team: p.team }); break;
      case 'vote': H.act({ type: 'vote', pid: pid, opt: Number(m.opt) }); break;
      case 'answer': H.act({ type: 'answer', pid: pid, opt: Number(m.opt) }); break;
      case 'target': if (p) H.act({ type: 'target', target: Number(m.target), team: p.team }); break;
      case 'bpick': if (p && s.kind === 'kahoot') H.act({ type: 'bpick', pid: pid, target: String(m.target || '') }); break;
      case 'bye': H.act({ type: 'online', pid: pid, on: false }); break;
      case 'micoff':
        // во время игры запретил микрофон — удаляем из игры
        if (p && s.ac !== false) { cheatBox(p, _t("запретил доступ к микрофону — удалён из игры"), pid); FX.play('wrong'); kickPlayer(pid,true); }
        break;
      case 'cheat':
        // античит: телефон сообщил, что игрок выходил из игры или открывал что-то поверх неё (например, Gemini)
        if (p) {
          var cn = Math.min(999, Number(m.n) || 1);
          if (cn <= (p.acFree || 0)) { net.sendTo(pid, { t: 'acok', to: pid, n: p.acFree }); break; } // уже прощено «Понятно»
          if (cn <= (p.cheat || 0)) { if (p.cheatWhat && !cheatRow(pid)) cheatBox(p, p.cheatWhat, pid); break; } // уже показано
          p.cheat = cn; p.cheatN = (p.cheatN || 0) + 1;
          var sec = Math.max(1, Math.min(999, Number(m.sec) || 0));
          var what = m.kind === 'speak' ? _t("— на телефоне заговорило другое приложение: голосовой ИИ (Gemini) или звонок") :
            m.kind === 'again' ? _t("— экран заблокирован за нарушение, ждёт «Понятно»") :
            m.kind === 'rec' ? _t("— на телефоне микрофон слушает другое приложение: голосовой ИИ (Gemini Live) или запись") :
            m.kind === 'voice' ? _t("— у телефона долго звучал громкий голос: возможно, говорил с голосовым помощником (Gemini Live)") :
            m.kind === 'mic' ? _t("— микрофон телефона забрало другое приложение: скорее всего голосовой помощник (Gemini Live) или звонок") :
            m.kind === 'audio' ? _t("— звук игры перебило другое приложение: возможно, голосовой помощник (Gemini Live) или звонок") :
            m.kind === 'split' ? _t("разделил экран с другим приложением") :
            m.kind === 'over' ? _t("держал что-то поверх игры {0} с (Gemini, «Обвести и найти» и т. п.)", [sec]) :
            _t("выходил из игры на {0} с", [sec]);
          if (m.kind !== 'again') p.cheatWhat = what;
          cheatBox(p, p.cheatWhat || what, pid);
          FX.play('wrong');
          save();
        }
        break;
      case 'sync': net.sendTo(pid, { t: 'state', s: G().view(s), ac: s.ac !== false, veil: !!s.veil, app: !!s.app, ack: 1, okm: okMap() }); sendMe([pid]); break;
      case 'bk':
        if (s.kind === 'blooket' && p && BK_MOVES.indexOf(m.a) >= 0) {
          H.act({ type: m.a, pid: pid, step: m.step == null ? null : Number(m.step), opt: Number(m.opt), i: Number(m.i),
            target: String(m.target || ''), word: String(m.word || ''), fromPhone: true });
        }
        if (s.kind === 'traitor' && p && TR_MOVES.indexOf(m.a) >= 0) {
          H.act({ type: m.a, pid: pid, step: m.step == null ? null : Number(m.step), opt: Number(m.opt), n: Number(m.n),
            target: String(m.target || ''), fromPhone: true });
        }
        break;
    }
  }
  /* Окошко для организатора: кто читерил. Игра не останавливается; новые случаи дописываются в то же окошко */
  /* Нарушители: одна строка на игрока (сколько раз и что последнее), список без ограничения — прокручивается.
     «Понятно» снимает блокировку со всех телефонов из списка. */
  function cheatRow(pid) {
    var ul = document.querySelector('#cheatBox ul');
    if (!ul) return null;
    for (var i = 0; i < ul.children.length; i++) if (ul.children[i].getAttribute('data-pid') === pid) return ul.children[i];
    return null;
  }
  /* Кого организатор уже простил: { id игрока: номер последнего прощённого нарушения } — едет в каждом состоянии игры */
  function okMap() {
    var o = {};
    if (s) Object.keys(s.players).forEach(function (id) { if (s.players[id].acFree) o[id] = s.players[id].acFree; });
    return o;
  }
  function cheatOk() {
    if (!s) return;
    var ids = [];
    Object.keys(s.players).forEach(function (id) {
      var p = s.players[id];
      if ((p.cheat || 0) > (p.acFree || 0)) { p.acFree = p.cheat; ids.push(id); }
    });
    flush(); // состояние с «прощёнными» уходит всем сразу
    function tell() { if (net) ids.forEach(function (id) { var m = { t: 'acok', to: id, n: s.players[id] ? s.players[id].acFree : 0 }; net.sendTo(id, m); net.broadcast(m); }); }
    tell(); setTimeout(tell, 700); setTimeout(tell, 2500); // повторяем: телефон мог на миг потерять связь
  }
  function cheatBox(p, what, pid) {
    var box = document.getElementById('cheatBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'cheatBox'; box.className = 'cheat-box'; box.setAttribute('role', 'alertdialog');
      box.innerHTML = '<h3>' + _t("⚠ Нарушители") + ' <span class="cb-n"></span></h3><p class="cb-note">' + _t("Пока вы не нажмёте «Понятно», у этих игроков экран заблокирован.") +
        '</p><ul></ul><button type="button" class="btn btn-yellow">' + _t("Понятно") + '</button>';
      box.addEventListener('click', function (e) {
        var k = e.target.closest('[data-kick]');
        if (!k) { if (e.target.closest('.btn-yellow')) { cheatOk(); box.remove(); } return; }
        var id = k.getAttribute('data-kick'), pk = s && s.players[id];
        if (!pk) { k.closest('li').remove(); return; }
        UI.confirm(_t("Удалить игрока «{0}» из игры?", [pk.name]), _t("Удалить")).then(function (ok) {
          if (ok && s && s.players[id]) { if(kickPlayer(id)){k.closest('li').remove();cheatCount()} }
        });
      });
      document.body.appendChild(box);
    }
    var li = cheatRow(pid), ul = box.querySelector('ul');
    if (!li) { li = document.createElement('li'); li.setAttribute('data-pid', pid); }
    var n = p.cheatN || 1;
    li.innerHTML = FB.Club.avatar(p, 'av') + '<span><b>' + FB.Club.nick(p) + '</b>' + (n > 1 ? ' <i class="cb-x">×' + n + '</i>' : '') + ' ' + esc(what) + '</span><button type="button" class="btn btn-danger btn-small" data-kick="' + esc(pid) + '">' + _t("Удалить") + '</button>';
    ul.insertBefore(li, ul.firstChild); // свежие — сверху
    cheatCount();
  }
  function cheatCount() {
    var box = document.getElementById('cheatBox');
    if (box) box.querySelector('.cb-n').textContent = box.querySelectorAll('li').length;
  }
  function touch(pid) {
    var p = s.players[pid];
    if (!p) return;
    p.last = Date.now();
    if (!p.online) H.act({ type: 'online', pid: pid, on: true });
  }
  function presence() {
    if (!s || !isNetMode(s.mode)) return;
    var now = Date.now();
    Object.keys(s.players).forEach(function (k) {
      var p = s.players[k];
      if (p.online && now - (p.last || 0) > 15000) H.act({ type: 'online', pid: k, on: false });
    });
  }
  function tick() {
    if (s && s.kind === 'traitor') {
      var nowT = Date.now();
      if (['day', 'night', 'vote'].indexOf(s.phase) >= 0 && !s.winner) {
        if (nowT >= s.until || FB.Traitor.allDone(s)) { H.act({ type: 'tick' }); return; }
        var st = Math.ceil((s.until - nowT) / 1000);
        if (st <= 5 && st !== lastTickSec) { lastTickSec = st; FX.play('tick', st); }
      }
      if (dirty && nowT - lastPub > 800) flush();
      return;
    }
    if (s && s.kind === 'blooket') {
      var nowB = Date.now();
      if (s.phase === 'play') {
        if (nowB >= s.ends) { H.act({ type: 'tick' }); return; }
        // кто ошибся 3 секунды назад — получает следующий вопрос
        var due = Object.keys(s.players).some(function (k) { var pl = s.players[k]; return pl.st === 'wrong' && nowB >= (pl.until || 0); });
        if (due || (s.ar && s.ar.sec < Math.floor((nowB-s.start)/1000))) H.act({ type: 'tick' });
        var sb = Math.ceil((s.ends - nowB) / 1000);
        if (sb <= 10 && sb !== lastTickSec) { lastTickSec = sb; FX.play('tick', sb); }
      }
      if (dirty && nowB - lastPub > 800) flush();
      return;
    }
    if (s && s.kind === 'kahoot') {
      if (s.phase === 'get' && Date.now() >= s.until) { H.act({ type: 'tick' }); return; }
      if ((s.phase === 'res' || s.phase === 'board') && s.until && Date.now() >= s.until) { H.act({ type: 'tick' }); return; }
      if (s.phase === 'bonus' && s.bonus && ((s.bonus.pickUntil && Date.now() >= s.bonus.pickUntil) || (s.until && Date.now() >= s.until))) { H.act({ type: 'tick' }); return; }
      if (s.phase === 'q') {
        var rk = s.cur.deadline - Date.now();
        if (rk <= 0) { H.act({ type: 'tick' }); return; }
        var sk = Math.ceil(rk / 1000);
        if (sk <= 5 && sk !== lastTickSec) { lastTickSec = sk; FX.play('tick', sk); }
      }
      return;
    }
    if (!s || s.phase !== 'question' || !s.cur || !s.cur.deadline) { lastTickSec = null; return; }
    var remain = s.cur.deadline - Date.now();
    if (remain <= 0) { H.act({ type: 'timeout' }); return; }
    var sec = Math.ceil(remain / 1000);
    if (sec <= 5 && sec !== lastTickSec) { lastTickSec = sec; FX.play('tick', sec); }
  }
  function frame() {
    raf = requestAnimationFrame(frame);
    if (s && s.kind === 'kahoot') { kFrame(); return; }
    if (s && s.kind === 'blooket') { bFrame(); return; }
    if (s && s.kind === 'traitor') { tFrame(); return; }
    var fill = document.querySelector('.ov-q .ruler-fill');
    if (!fill || !s || !s.cur) return;
    var secEl = document.querySelector('.ov-q .ruler-sec');
    if (s.phase === 'question' && s.cur.deadline) {
      var total = s.cfg.timer * 1000, remain = Math.max(0, s.cur.deadline - Date.now());
      fill.style.transform = 'scaleX(' + (remain / total).toFixed(4) + ')';
      var sec = Math.ceil(remain / 1000);
      if (secEl && secEl.textContent !== String(sec)) secEl.textContent = String(sec);
      fill.parentNode.classList.toggle('low', remain <= 5000);
    }
  }

  /* ---------- Эффекты большого экрана Blooket: плашки крупных уловов, новый лидер, «Клёв!», последние секунды ---------- */
  var banQ = [], banOn = 0;
  function bkBanner(b) { // плашка сверху: картинка, заголовок, кто
    if (banQ.length >= 3) banQ.shift();
    banQ.push(b);
    if (!banOn) banNext();
  }
  function banNext() {
    var b = banQ.shift();
    if (!b) { banOn = 0; return; }
    banOn = 1;
    var el = document.createElement('div');
    el.className = 'bk-ban ' + (b.cls || '');
    el.innerHTML = (b.img ? '<img class="bk-ban-i" src="' + b.img + '" alt="">' : '') + '<span><b>' + esc(b.title) + '</b><small>' + (b.av ? UI.avImg(b.av) : '') + esc(b.sub || '') + '</small></span>';
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2900);
    setTimeout(function () { el.remove(); banNext(); }, 3300);
  }
  function bkShout(big, small, cls) { // крупная надпись по центру на 2 секунды
    var el = document.createElement('div');
    el.className = 'bk-shout ' + (cls || '');
    el.innerHTML = '<b>' + esc(big) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : '');
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2300);
  }
  /* ---------- Мифический монстр: на весь экран — кто, кого и сколько кг (по очереди, если поймали несколько) ---------- */
  var monQ = [], monOn = false;
  function monsterShow(e) {
    if (monQ.length >= 2) return; // остальные — в ленте событий
    monQ.push(e);
    if (!monOn) monNext();
  }
  function monNext() {
    var e = monQ.shift();
    if (!e) { monOn = false; return; }
    monOn = true;
    var ov = document.createElement('div');
    ov.className = 'mon-ov';
    ov.setAttribute('role', 'alert');
    ov.innerHTML = '<div class="mon-rays" aria-hidden="true"></div><div class="mon-flash" aria-hidden="true"></div>' +
      '<div class="mon-card"><p class="mon-kicker">' + _t("⚡ МИФИЧЕСКИЙ УЛОВ ⚡") + '</p>' +
      '<div class="mon-stage"><img class="mon-img" src="' + esc(FB.Blooket.image(e.id)) + '" alt=""></div>' +
      '<h2 class="mon-name">' + esc(e.name) + '</h2>' +
      '<p class="mon-kg"><b class="mon-n" data-val="0">0</b> ' + _t("кг") + '</p>' +
      '<p class="mon-who">' + UI.avImg(e.a && e.a.av) + '<span>' + _t("Поймал(а): {0}", ['<b>' + esc(e.a ? e.a.name : '') + '</b>']) + '</span></p></div>';
    document.body.appendChild(ov);
    FX.play('divine');
    setTimeout(function () { FX.countTo(ov.querySelector('.mon-n'), e.kg | 0, 1400); }, 700);
    setTimeout(function () { FX.confetti({ count: 160, rain: true, colors: ['#FFD23F', '#FF5A5A', '#FFFFFF', '#FFB347'] }); }, 600);
    setTimeout(function () { ov.classList.add('out'); }, 5600);
    setTimeout(function () { ov.remove(); monNext(); }, 6200);
  }
  function fxEvents(evs) {
    evs.forEach(function (e) {
      switch (e.type) {
        case 'open': FX.play('open'); break;
        case 'correct':
          FX.play('correct');
          setTimeout(function () {
            var card = document.querySelector('.team-card[data-team="' + e.team + '"]');
            var r = card ? card.getBoundingClientRect() : null;
            FX.confetti({ count: 70, x: r ? r.left + r.width / 2 : innerWidth / 2, y: r ? r.top + r.height / 3 : innerHeight / 2, power: 8 });
          }, 60);
          break;
        case 'wrong': FX.play('wrong'); break;
        case 'timeup': FX.play('timeup'); break;
        // бонус: звуки и анимация — в pStart (карточка бонуса), здесь ничего
        case 'turn': if (s && s.kind !== 'kahoot' && s.kind !== 'blooket' && s.kind !== 'traitor') setTimeout(function () { FX.play('turn'); }, 120); break;
        case 'join': FX.play('join'); break;
        case 'vote': FX.play('vote'); break;
        case 'end':
          if (s && s.kind !== 'kahoot') setTimeout(celebrate, 250); // в Kahoot — пьедестал со своей дробью (kEndStart)
          break;
        case 'restart': removeCelebration(); kEndClear(); break;
        case 'kq': FX.play('kq'); break;
        case 'kanswer': if (s && s.cur) { var na = Object.keys(s.cur.ans || {}).length, nn = Object.keys(s.players).length; FX.play('kanswer', nn ? na / nn : 0); } break;
        case 'kres': FX.play('kres'); break;
        case 'kget': FX.play('kget'); break;
        case 'kboard': FX.play('kboard'); break;
        case 'kbonus':
          FX.play('open');
          setTimeout(function () {
            var c = document.querySelector('.kb .bzc');
            if (!c || !s || s.phase !== 'bonus') return;
            c.classList.add('pw-go');
            FX.play('pw_' + e.id);
            H.pBurst(e.id, c.querySelector('.bzc-box'));
          }, 260);
          break;
        case 'kbonusfx': setTimeout(function () { if (e.d) FX.play(e.d > 0 ? 'countUp' : 'countDown'); }, 900); break;
        case 'bstart': FX.play('open'); break;
        case 'bsteal': case 'bswap': FX.play('bad'); break;
        case 'bmonster': monsterShow(e); break;
        case 'bbig': if (e.id) bkBanner({ img: FB.Blooket.image(e.id), cls: 't' + (e.tier | 0), title: e.name, sub: _t("{0} поймал(а) · {1} кг", [e.a ? e.a.name : '', e.kg | 0]), av: e.a && e.a.av }); FX.play('good'); FX.confetti({ count: 60, x: innerWidth * 0.8, y: innerHeight * 0.4, power: 8 }); break;
        case 'bfrenzy': FX.play('bigCatch'); FX.confetti({ count: 120, rain: true }); bkShout(_t("⚡ КЛЁВ! ⚡"), _t("20 секунд все ловят вдвое больше"), 'fz'); break;
        case 'bbonus': FX.play('pw_' + e.id); break;
        case 'bfail': FX.play('neutral'); break;
        case 'tstart': FX.play('open'); break;
        case 'tday': FX.play('join'); break;
        case 'tnight': FX.play('neutral'); break;
        case 'tmorning': FX.play('bonus'); break;
        case 'tvote': FX.play('open'); break;
        case 'tshot': case 'tcaught': setTimeout(function () { FX.play('good'); FX.confetti({ count: 120, y: innerHeight * 0.35 }); }, 400); break;
        case 'tsaved': setTimeout(function () { FX.play('good'); }, 400); break;
        case 'tout': setTimeout(function () { FX.play('bad'); }, 400); break;
      }
    });
  }

  function onKey(e) {
    if (!s) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (document.querySelector('.modal-wrap')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.getElementById('celebrate') && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { removeCelebration(); e.preventDefault(); return; }
    var k = e.key;
    if (k === 'f' || k === 'F' || k === 'а' || k === 'А') { toggleFull(); return; }
    if (k === 'm' || k === 'M' || k === 'ь' || k === 'Ь') { toggleSound(); return; }
    if ((k === 'l' || k === 'L' || k === 'д' || k === 'Д') && luckGame() && FB.Adm && FB.Adm.canManage()) { openLuck(); e.preventDefault(); return; }
    if (s.kind === 'traitor' || s.kind === 'blooket') return;
    if (s.kind === 'kahoot') {
      if ((k === ' ' || k === 'Enter') && (s.phase === 'res' || s.phase === 'board' || s.phase === 'get' || s.phase === 'bonus')) { H.act({ type: 'next' }); e.preventDefault(); }
      return;
    }
    if (s.phase === 'question' && /^[1-4]$/.test(k)) { H.act({ type: 'answer', opt: Number(k) - 1 }); e.preventDefault(); return; }
    if ((k === ' ' || k === 'Enter') && (s.phase === 'reveal' || s.phase === 'bonusReveal')) {
      if (document.activeElement && document.activeElement.tagName === 'BUTTON' && k === 'Enter') return;
      if (s.phase === 'bonusReveal' && pst && !pst.nextOk) { e.preventDefault(); return; } // бонус ещё показывается
      H.act({ type: 'next' }); e.preventDefault();
    }
  }
  function toggleFull() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { });
    } catch (e) { }
  }
  function toggleSound() {
    FX.setMuted(!FX.isMuted());
    UI.$$('[data-act="sound"]').forEach(function (b) { b.innerHTML = soundIcon(); b.setAttribute('aria-label', FX.isMuted() ? _t("Включить звук") : _t("Выключить звук")); });
  }
  var ICO = {
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
    full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.5h3.5l5-4v13l-5-4H3.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>',
    off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.5h3.5l5-4v13l-5-4H3.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>'
  };
  ICO.note = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6l10-2v11.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2.8" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.8" fill="currentColor"/></svg>';
  ICO.noteOff = ICO.note.replace('</svg>', '<path d="M4 4l16 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>');
  function soundIcon() { return FX.isMuted() ? ICO.off : ICO.on; }
  function musicBtn() {
    return '<button class="bz-btn" data-act="music" type="button" aria-pressed="' + (FX.isMusicOn() ? 'true' : 'false') + '" aria-label="' + (FX.isMusicOn() ? _t("Выключить музыку") : _t("Включить музыку")) + '" title="' + _t("Музыка") + '">' + (FX.isMusicOn() ? ICO.note : ICO.noteOff) + '</button>';
  }
  function toggleMusic() {
    FX.setMusicOn(!FX.isMusicOn());
    UI.$$('[data-act="music"]').forEach(function (b) { b.outerHTML = musicBtn(); });
  }

  /* ================= Рендер ================= */
  function render(force) {
    if (!s) return;
    if(force)FB.Club.sync(s);
    FX.setPack(s.kind === 'blooket' ? 'bk' : s.kind === 'kahoot' ? 'kh' : 'bz');
    if (s.kind === 'kahoot') { renderK(force); return; }
    if (s.kind === 'blooket') { renderB(force); return; }
    if (s.kind === 'traitor') { renderT(force); return; }
    var v = E.view(s);
    var want = v.phase === 'lobby' ? 'lobby' : (v.phase === 'end' ? 'end' : 'game');
    if (force || built !== want) {
      built = want; ovKey = null;
      if (want === 'lobby') buildLobby(v);
      else if (want === 'end') buildEnd(v);
      else buildGame(v);
    }
    if (want === 'lobby') updateLobby(v);
    else if (want === 'game') updateGame(v);
  }

  function topBar(v, extra) {
    return "<header class=\"g-top\"><div class=\"g-brand\">" + UI.wordmark('wordmark-sm') + "<span class=\"g-title\"><b>" + esc(v.title) + "</b>" + (v.subtitle ? '<span>' + esc(v.subtitle) + '</span>' : '') + "</span></div>" + (extra || '') + "<div class=\"g-tools\">" + _t("{0}<button class=\"icon-btn\" data-act=\"sound\" type=\"button\" aria-label=\"{1}\" title=\"Звук (M)\">{2}", [(v.mode === 'phones' && v.phase !== 'lobby' ? _t("<button class=\"chip-btn\" data-act=\"code\" type=\"button\" aria-label=\"Показать код для входа\">") + _t("Код <b>{0}</b>", [esc(UI.fmtCode(v.code))]) + "</button>" : ''), (FX.isMuted() ? _t("Включить звук") : _t("Выключить звук")), soundIcon()]) + _t("</button><button class=\"icon-btn\" data-act=\"full\" type=\"button\" aria-label=\"Во весь экран\" title=\"Во весь экран (F)\">⛶</button><button class=\"icon-btn\" data-act=\"menu\" type=\"button\" aria-label=\"Меню\" title=\"Меню\">☰</button></div></header>");
  }
  function bindTop(el) {
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'sound') toggleSound();
      else if (a === 'music') toggleMusic();
      else if (a === 'full') toggleFull();
      else if (a === 'code') showCode();
      else if (a === 'menu') showMenu(b);
      else if (a === 'players') showPlayers();
    });
  }
  function showMenu(anchor) {
    var old = document.querySelector('.menu-pop');
    if (old) { old.remove(); return; }
    var m = document.createElement('div');
    m.className = 'menu-pop';
    m.setAttribute('role', 'menu');
    var items = [];
    if(luckGame()&&s.phase!=='end'&&FB.Adm?.canManage())items.push(['luck',_t('🍀 Управление игрой')+' (L)']);
    if (s.kind === 'kahoot' && s.phase === 'q') items.push(['close', _t("Завершить вопрос")]);
    if (s.kind === 'blooket' && s.phase === 'play') items.push(['addtime', _t("Добавить 1 минуту")]);
    if (s.kind === 'traitor' && ['day', 'night', 'vote'].indexOf(s.phase) >= 0) items.push(['addtime', _t("Добавить 30 секунд")]);
    if (s.kind !== 'kahoot' && s.phase === 'board') items.push(['skip', _t("Передать ход следующей команде")]);
    if (isNetMode(s.mode) && s.phase !== 'end' && s.phase !== 'lobby') items.push(['players', _t("Игроки — удалить из игры")]);
    if (s.phase !== 'end' && s.phase !== 'lobby') items.push(['end', _t("Завершить игру и показать итоги")]);
    items.push(['home', _t("Выйти на главную")]);
    m.innerHTML = items.map(function (i) { return '<button role="menuitem" type="button" data-m="' + i[0] + '">' + i[1] + '</button>'; }).join('');
    document.body.appendChild(m);
    var r = anchor.getBoundingClientRect();
    m.style.top = (r.bottom + 8) + 'px';
    m.style.right = Math.max(8, innerWidth - r.right) + 'px';
    m.querySelector('button').focus();
    function close() { m.remove(); document.removeEventListener('click', outside, true); }
    function outside(e) { if (!m.contains(e.target) && e.target !== anchor) close(); }
    setTimeout(function () { document.addEventListener('click', outside, true); }, 0);
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]');
      if (!b) return;
      var k = b.getAttribute('data-m');
      close();
      if (k === 'skip') H.act({ type: 'skip' });
      else if(k==='luck')openLuck();
      else if (k === 'close') H.act({ type: 'close' });
      else if (k === 'addtime') H.act({ type: 'addtime' });
      else if (k === 'players') showPlayers();
      else if (k === 'end') UI.confirm(_t("Завершить игру сейчас и показать итоги?"), _t("Завершить")).then(function (ok) { if (ok) H.act({ type: 'end' }); });
      else if (k === 'home') {
        var msg = s.phase === 'end' ? _t("Выйти на главную?") : _t("Выйти на главную? Игру можно будет продолжить с главной страницы.");
        UI.confirm(msg, _t("Выйти")).then(function (ok) {
          if (!ok) return;
          if (s.phase === 'end') { H.clearSave(); closePlayers(); }
          s = null; H.stop(); UI.home();
        });
      }
    });
  }
  /* Список игроков во время игры: можно удалить любого, как в лобби */
  function showPlayers() {
    var old = document.getElementById('plModal');
    if (old) old.remove();
    var w = document.createElement('div');
    w.className = 'modal-wrap'; w.id = 'plModal';
    function rows() {
      var ids = Object.keys(s.players);
      if (!ids.length) return '<p class="muted">' + _t("В игре пока никого нет") + '</p>';
      return '<ul class="pl-list">' + ids.map(function (id) {
        var p = s.players[id];
        return '<li class="' + (p.online === false ? 'off' : '') + '">' + FB.Club.avatar(p, 'av') + '<b>' + FB.Club.nick(p) + '</b>' +
          (p.cheat ? '<span class="pl-cheat" title="' + _t("Нарушения античита") + '">⚠ ' + p.cheat + '</span>' : '') +
          '<button type="button" class="btn btn-danger btn-small" data-kick="' + esc(id) + '">' + _t("Удалить") + '</button></li>';
      }).join('') + '</ul>';
    }
    w.innerHTML = '<div class="modal modal-pl" role="dialog" aria-modal="true" aria-label="' + _t("Игроки") + '"><h2>' + _t("Игроки") + '</h2><div id="plRows">' + rows() + '</div><button class="btn btn-yellow" type="button" data-close="1">' + _t("Закрыть") + '</button></div>';
    document.body.appendChild(w);
    w.addEventListener('click', function (e) {
      if (e.target === w || e.target.closest('[data-close]')) { w.remove(); return; }
      var k = e.target.closest('[data-kick]');
      if (!k || !s) return;
      var pid = k.getAttribute('data-kick'), p = s.players[pid];
      if (!p) return;
      UI.confirm(_t("Удалить игрока «{0}» из игры?", [p.name]), _t("Удалить")).then(function (ok) {
        if (ok && s && s.players[pid]) kickPlayer(pid);
        var r = document.getElementById('plRows');
        if (r && s) r.innerHTML = rows();
      });
    });
  }
  function showCode() {
    var w = document.createElement('div');
    w.className = 'modal-wrap';
    var url = UI.joinUrl(s.code);
    w.innerHTML = _t("<div class=\"modal modal-code\" role=\"dialog\" aria-modal=\"true\" aria-label=\"Код для входа\"><p class=\"lbl\">") + _t("Код игры") + "</p><div class=\"big-code\">" + esc(UI.fmtCode(s.code)) + "</div><div class=\"qr\">" + UI.qrSvg(url) + "</div><p class=\"url\">" + esc(url.replace(/^https?:\/\//, '').replace(/\?.*$/, '')) + "</p><button class=\"btn btn-yellow\" type=\"button\">" + _t("Закрыть") + "</button></div>";
    document.body.appendChild(w);
    w.querySelector('button').focus();
    w.addEventListener('click', function (e) { if (e.target === w || e.target.tagName === 'BUTTON') w.remove(); });
  }

  /* ---------- Лобби ---------- */
  function buildLobby(v) {
    var url = UI.joinUrl(v.code);
    var isFile = location.protocol === 'file:';
    UI.screen('lobby',
      "<div class=\"lobby\">" + topBar(v) + "<div class=\"lobby-main\"><section class=\"join-info\"><p class=\"lbl\">" + _t("Откройте на телефоне") + "</p><p class=\"url\">" + esc(url.replace(/^https?:\/\//, '').replace(/\?.*$/, '')) + "</p><p class=\"lbl\">" + _t("и введите код") + "</p>" + _t("<div class=\"big-code\" aria-label=\"Код игры {0}\">{1}", [esc(v.code), esc(UI.fmtCode(v.code))]) + _t("</div><div class=\"qr\" aria-label=\"QR-код для входа\">") + UI.qrSvg(url) + "</div><p class=\"lbl small\">" + _t("или наведите камеру на QR-код") + "</p>" + (isFile ? _t("<p class=\"warn\">Сайт открыт как файл с компьютера. Телефоны смогут зайти, только когда сайт опубликован в интернете (например, на GitHub Pages).</p>") : '') + "<div class=\"net\" id=\"netStatus\"></div></section><section class=\"lobby-teams\" id=\"lobbyTeams\"></section></div><footer class=\"lobby-bar\"><span id=\"lobbyCount\" class=\"lobby-count\"></span><span class=\"row-gap\"><button class=\"btn btn-ghost\" type=\"button\" id=\"shuffleBtn\">" + _t("Перемешать команды") + "</button><button class=\"btn btn-yellow btn-lg\" type=\"button\" id=\"startBtn\">" + _t("Начать игру") + "</button></span></footer></div>");
    var root_ = UI.app();
    bindTop(root_.querySelector('.g-top'));
    UI.$('#shuffleBtn').addEventListener('click', function () {
      if (!H.act({ type: 'shuffleTeams' })) UI.toast(_t("Пока некого перемешивать"));
    });
    UI.$('#startBtn').addEventListener('click', function () {
      var n = Object.keys(s.players).length;
      var go = function () { FX.unlock(); H.act({ type: 'start' }); };
      if (!n) UI.confirm(_t("Ещё никто не зашёл с телефона. Начать без игроков? Отвечать можно будет и с этого экрана."), _t("Начать")).then(function (ok) { if (ok) go(); });
      else go();
    });
    UI.$('#lobbyTeams').addEventListener('click', function (e) {
      var k = e.target.closest('[data-kick]');
      if (k) {
        var pid = k.getAttribute('data-kick');
        var p = s.players[pid];
        if (!p) return;
        UI.confirm(_t("Удалить игрока «{0}» из игры?", [p.name]), _t("Удалить")).then(function (ok) {
          if (ok && s.players[pid]) kickPlayer(pid);
        });
        return;
      }
      var c = e.target.closest('[data-pid]');
      if (c) {
        var pl = s.players[c.getAttribute('data-pid')];
        if (pl) H.act({ type: 'setTeam', pid: pl.id, team: (pl.team + 1) % s.teams.length, byHost: true });
      }
    });
    renderNet();
  }
  function updateLobby(v) {
    var html = v.teams.map(function (t, i) {
      var ps = v.players.filter(function (p) { return p.team === i; });
      return '<div class="lt" style="--tc:' + t.color + '">' +
        '<h3><span class="dot"></span>' + esc(t.name) + '<span class="lt-n">' + ps.length + '</span></h3>' +
        '<div class="chips">' + (ps.length ? ps.map(function (p) {
          return _t("<span class=\"chip{0}\" data-pid=\"{1}\" title=\"Нажмите, чтобы перевести в другую команду\">{2}{3}<button type=\"button\" class=\"chip-x\" data-kick=\"{4}\" aria-label=\"Удалить {5}\">×", [(p.on ? '' : ' off'), esc(p.id), FB.Club.avatar(p), FB.Club.nick(p), esc(p.id), esc(p.name)]) + "</button></span>";
        }).join('') : _t("<span class=\"chips-empty\">Пока никого</span>")) + '</div></div>';
    }).join('');
    UI.patch(UI.$('#lobbyTeams'), html);
    var n = v.players.length;
    var lc = UI.$('#lobbyCount');
    if (lc) lc.textContent = n ? (_t("В игре {0} {1}. Нажмите на имя, чтобы перевести в другую команду.", [n, UI.plural(n, 'игрок', 'игрока', 'игроков')])) : _t("Ждём игроков…");
  }
  function renderNet() {
    var el = UI.$('#netStatus');
    if (!el) return;
    var st = netStatus || {};
    if (st.failed) { el.innerHTML = _t("<span class=\"net-bad\">Не удалось загрузить модули связи. Обновите страницу.</span>"); return; }
    var chans = [[_t("Канал 1"), st.peer]].concat((st.mqtt || []).map(function (m, i) { return [_t("Канал {0}", [(i + 2)]), m]; }));
    var up = chans.some(function (c) { return c[1] === 'ok'; });
    var allBad = chans.length > 1 && chans.every(function (c) { return c[1] === 'error'; });
    el.innerHTML = '<span class="net-line">' + (up ? _t("Связь для телефонов готова") : (allBad ? _t("Нет связи с серверами. Проверьте интернет — или играйте на одном экране.") : _t("Подключаемся к серверам связи…"))) + '</span>' +
      '<span class="net-dots">' + chans.map(function (c) {
        var cls = c[1] === 'ok' ? 'ok' : (c[1] === 'error' ? 'bad' : 'wait');
        return '<i class="' + cls + '" title="' + c[0] + ': ' + (cls === 'ok' ? _t("работает") : cls === 'bad' ? _t("недоступен") : _t("подключается")) + '"></i>';
      }).join('') + '</span>';
  }

  /* ---------- Игровое поле (как в Baamboozle: команды сверху, синие плитки) ---------- */
  function tools(v) {
    return _t("<div class=\"bz-tools\"><button class=\"bz-btn\" data-act=\"menu\" type=\"button\" aria-label=\"Меню\" title=\"Меню\">") + ICO.close + "</button>" + _t("<button class=\"bz-btn\" data-act=\"sound\" type=\"button\" aria-label=\"{0}\" title=\"Звук (M)\">{1}", [(FX.isMuted() ? _t("Включить звук") : _t("Выключить звук")), soundIcon()]) + "</button>" + (v.kind === 'kahoot' || v.kind === 'blooket' ? musicBtn() : '') + _t("<button class=\"bz-btn\" data-act=\"full\" type=\"button\" aria-label=\"Во весь экран\" title=\"Во весь экран (F)\">") + ICO.full + "</button>" + (isNetMode(v.mode) && v.phase !== 'lobby' ? '<button class="bz-btn bz-players" data-act="players" type="button" aria-label="' + _t("Игроки") + '" title="' + _t("Игроки") + '">👥</button>' : '') + (isNetMode(v.mode) ? _t("<button class=\"bz-btn\" data-act=\"code\" type=\"button\" aria-label=\"Код для входа\" title=\"Код для входа\">#</button>") : '') + "</div>";
  }
  function buildGame(v) {
    shown = []; pendSnd = null;
    var n = v.tiles.length;
    var cols = n <= 9 ? 3 : (n <= 24 ? 4 : (n <= 30 ? 5 : 6));
    var rows = Math.ceil(n / cols);
    UI.screen('game',
      '<div class="game bz">' +
        '<header class="bz-head" style="--n:' + v.teams.length + '">' +
          v.teams.map(function (t, i) {
            return "<div class=\"bz-team\" data-team=\"" + i + "\" style=\"--tc:" + t.color + "\"><span class=\"bz-name\">" + esc(t.name) + "</span><span class=\"bz-score\" data-val=\"" + t.score + "\">" + t.score + _t("</span><span class=\"bz-adj\"><button type=\"button\" data-adj=\"-5\" aria-label=\"Минус 5 очков\">−5</button><button type=\"button\" data-adj=\"5\" aria-label=\"Плюс 5 очков\">+5</button></span></div>");
          }).join('') +
        '</header>' +
        tools(v) +
        '<main class="bz-main"><div class="board" id="board" style="--cols:' + cols + ';--rows:' + rows + '"></div></main>' +
        '<div id="overlay"></div>' +
      '</div>');
    var g = UI.$('.game');
    bindTop(g.querySelector('.bz-tools'));
    UI.$('#board').addEventListener('click', function (e) {
      var t = e.target.closest('[data-tile]');
      if (t && s.phase === 'board') { FX.unlock(); H.act({ type: 'pick', tile: Number(t.getAttribute('data-tile')) }); }
    });
    g.querySelector('.bz-head').addEventListener('click', function (e) {
      var b = e.target.closest('[data-adj]');
      if (!b) return;
      H.act({ type: 'adjust', team: Number(b.closest('[data-team]').getAttribute('data-team')), delta: Number(b.getAttribute('data-adj')) });
    });
    UI.$('#overlay').addEventListener('click', onOverlayClick);
  }

  function updateGame(v) {
    // пока открыта карточка бонуса, очки наверху не меняются: команды видят пересчёт на карточке, а здесь — после «Дальше»
    var hold = v.phase === 'target' || v.phase === 'bonusReveal';
    v.teams.forEach(function (t, i) {
      var el = document.querySelector('.bz-team[data-team="' + i + '"]');
      if (!el) return;
      el.classList.toggle('turn', v.turn === i);
      if (hold) return;
      var was = shown[i];
      shown[i] = t.score;
      FX.countTo(el.querySelector('.bz-score'), t.score);
      if (was != null && was !== t.score) scoreBadge(el, t.score - was);
    });
    // после «Okay!» у бонуса — звук пересчёта очков
    if (!hold && pendSnd != null) { if (pendSnd) FX.play(pendSnd > 0 ? 'countUp' : 'countDown'); pendSnd = null; }
    var cols = Number(getComputedStyle(UI.$('#board')).getPropertyValue('--cols')) || 5;
    var boardHtml = v.tiles.map(function (t, i) {
      var dark = ((Math.floor(i / cols) + (i % cols)) % 2) === 1;
      if (t.used) {
        var tc = t.by != null && v.teams[t.by] ? v.teams[t.by].color : '#ccc';
        var cur = v.cur && v.cur.tile === i;
        var res = '';
        if (t.kind === 'p') res = cur && hold ? '' : '<span class="tile-ico">' + UI.powerImg(t.icon) + '</span>'; // пока карточка открыта — не подсказываем
        else if (!(cur && t.ok == null)) res = '<span class="tile-res' + (t.ok ? ' ok' : '') + '">' + (t.ok ? '✓' : '✗') + '</span>';
        return '<div class="tile used" data-ti="' + i + '" style="--tc:' + tc + '"><span class="tile-n">' + t.n + '</span>' + res + '</div>';
      }
      return _t("<button type=\"button\" class=\"tile {0}\" data-tile=\"{1}\" aria-label=\"Плитка {2}\" style=\"animation-delay:{3}ms\"><span class=\"tile-n\">{4}</span>", [(dark ? 'dk' : 'lt'), i, t.n, Math.min(i * 20, 600), t.n]).replace('<button ', '<button data-ti="' + i + '" ') + "</button>";
    }).join('');
    var tileRect = null;
    if (v.cur && v.cur.kind === 'p' && ovKey !== 'p' + v.cur.tile) {
      // запоминаем, где была плитка, — карточка бонуса вылетит из неё
      var te = document.querySelector('#board [data-ti="' + v.cur.tile + '"]');
      if (te) tileRect = te.getBoundingClientRect();
    }
    UI.patch(UI.$('#board'), boardHtml);
    updateOverlay(v, tileRect);
  }

  /* +15 / −15 выскакивает у счёта команды, как в Baamboozle */
  var shown = [];
  function scoreBadge(el, d) {
    var b = document.createElement('span');
    b.className = 'bz-delta ' + (d > 0 ? 'up' : 'down');
    b.textContent = (d > 0 ? '+' : '−') + Math.abs(d);
    el.appendChild(b);
    setTimeout(function () { b.remove(); }, 2200);
  }

  /* ---------- Оверлей: вопрос и бонус ---------- */
  function updateOverlay(v, tileRect) {
    var ov = UI.$('#overlay');
    if (!ov) return;
    var c = v.cur, key = null;
    if (c && c.kind === 'q' && (v.phase === 'question' || v.phase === 'reveal')) key = 'q' + c.tile;
    else if (c && c.kind === 'p' && (v.phase === 'target' || v.phase === 'bonusReveal')) key = 'p' + c.tile;
    if (key !== ovKey) {
      ovKey = key;
      pClear();
      if (!key) { ov.innerHTML = ''; ov.className = ''; return; }
      ov.className = key[0] === 'p' ? 'on bzp' : 'on';
      ov.innerHTML = key[0] === 'q' ? qHtml(v) : pHtml(v);
      if (key[0] === 'p') pStart(v, key, tileRect);
    }
    if (!key) return;
    if (key[0] === 'q') updateQ(v); else updateP(v);
  }

  function qHtml(v) {
    var c = v.cur, team = v.teams[v.turn];
    var dl = { 1: _t("лёгкий"), 2: _t("средний"), 3: _t("сложный") }[c.d];
    var len = c.text.length;
    var size = len > 140 ? 'q-long' : (len > 80 ? 'q-mid' : '');
    return _t("<div class=\"ov-q\" style=\"--tc:{0}\"><div class=\"qcard\" role=\"dialog\" aria-modal=\"true\" aria-label=\"Вопрос {1}\">", [team.color, c.n]) + "<img class=\"q-stamp\" alt=\"\" hidden><div class=\"q-head\">" + _t("<span class=\"q-num\">Плитка {0}</span><span class=\"q-pts d{1}\">{2} очков, {3}</span><span class=\"q-team\">Отвечает <b>{4}</b></span>", [c.n, c.d, c.pts, dl, esc(team.name)]) + "</div><p class=\"q-topic\">" + esc(c.topic) + "</p><h2 class=\"q-text " + size + "\">" + esc(c.text) + "</h2>" + (v.cfg.timer ? '<div class="ruler" aria-hidden="true"><div class="ruler-fill"></div><span class="ruler-sec">' + Math.ceil((c.remain || 0) / 1000) + '</span></div>' : '') + "<div class=\"answers\">" + c.opts.map(function (o, i) {
          return '<button type="button" class="ans" data-opt="' + i + '" style="--ac:' + ANS_COLORS[i] + '">' +
            '<span class="ans-l">' + UI.LETTERS[i] + '</span><span class="ans-t">' + esc(o) + '</span>' +
            '<span class="ans-votes" aria-hidden="true"></span></button>';
        }).join('') + "</div><div class=\"q-foot\"><span class=\"q-info\" id=\"qInfo\"></span><span class=\"q-result\" id=\"qResult\" role=\"status\"></span><span class=\"row-gap\"><button type=\"button\" class=\"btn btn-ghost-dark\" data-q=\"reveal\">" + _t("Показать ответ") + "</button><button type=\"button\" class=\"btn btn-yellow btn-lg\" data-q=\"next\" hidden>" + _t("Дальше") + "</button></span></div></div></div>";
  }
  function updateQ(v) {
    var c = v.cur, open = v.phase === 'question';
    var card = UI.$('.ov-q');
    card.classList.toggle('revealed', !open);
    UI.$$('.ov-q .ans').forEach(function (b, i) {
      b.disabled = !open;
      b.classList.toggle('right', !open && c.correct === i);
      b.classList.toggle('wrong', !open && c.chosen === i && c.correct !== i);
      b.classList.toggle('dim', !open && c.correct !== i && c.chosen !== i);
      b.classList.toggle('chosen', !open && c.chosen === i);
      var vc = b.querySelector('.ans-votes');
      var n = c.tally[i];
      vc.textContent = v.mode === 'phones' && n ? String(n) : '';
    });
    var info = '';
    if (open) {
      if (v.mode === 'phones') {
        info = c.need ? _t("Голосов: {0} из {1}", [c.voters.length, c.need]) : _t("В команде никого нет онлайн — выберите ответ здесь");
      } else info = _t("Нажмите ответ команды или клавиши 1–4");
    }
    UI.patch(UI.$('#qInfo'), esc(info));
    var res = '';
    if (!open) {
      if (c.ok) res = _t("<span class=\"res-ok\">Верно! +{0}</span>", [c.earned]);
      else if (c.timeUp) res = _t("<span class=\"res-bad\">Время вышло</span>");
      else if (c.chosen == null) res = _t("<span class=\"res-bad\">Ответа нет</span>");
      else res = _t("<span class=\"res-bad\">Неверно</span>");
    }
    UI.patch(UI.$('#qResult'), res);
    var rv = card.querySelector('[data-q="reveal"]'), nx = card.querySelector('[data-q="next"]');
    rv.hidden = !open; nx.hidden = open;
    if (!open && document.activeElement !== nx) setTimeout(function () { if (!nx.hidden) nx.focus({ preventScroll: true }); }, 30);
    var ruler = card.querySelector('.ruler');
    if (ruler) ruler.classList.toggle('stopped', !open);
    if (!open && !card.classList.contains('shown')) {
      card.classList.add('shown');
      var st = card.querySelector('.q-stamp');
      st.src = c.ok ? 'img/ui/correct.webp' : (c.timeUp ? 'img/ui/timeup.webp' : 'img/ui/wrong.webp');
      st.hidden = false;
      FX.play('stamp');
      if (!c.ok) { var q = card.querySelector('.qcard'); q.classList.remove('shake'); void q.offsetWidth; q.classList.add('shake'); }
    }
  }

  /* ---------- Бонус, как в Baamboozle ----------
     Как в оригинале: поле закрывается серым, полоса команд остаётся сверху. Белая карточка с зелёной полосой
     (у плохих бонусов — красной), картинка-наклейка в голубом квадрате, ниже — надпись «Go to first place!»
     и зелёная кнопка «Okay!». Если бонус про соперника — сначала кнопки команд. Очки меняются наверху после «Okay!». */
  var PT = { pop: 260, ready: 750 };
  var pst = null, pendSnd = null;
  var PW_FX = {
    star: { img: 'img/festival/star.webp', n: 12, size: 32 },
    parcel: { confetti: true },
    double: { img: 'img/fx/star.webp', n: 16 },
    jackpot: { img: 'img/fx/coin.webp', n: 28, rain: true },
    gift: { confetti: true },
    rocket: { img: 'img/fx/smoke.webp', n: 9 },
    magnet: { img: 'img/fx/coin.webp', n: 9 },
    zap: { img: 'img/fx/drop.webp', n: 14 },
    swap: { img: 'img/fx/sparkle.webp', n: 8 },
    heart: { img: 'img/fx/heart.webp', n: 12 },
    ghost: { img: 'img/fx/money.webp', n: 8 },
    boom: { img: 'img/fx/smoke.webp', n: 14 },
    banana: { img: 'img/fx/dizzy.webp', n: 6 },
    eraser: { img: 'img/fx/bubbles.webp', n: 10 },
    virus: { img: 'img/power/virus.webp', n: 12, size: 30 }
  };
  H.PW_FX = PW_FX;
  function pClear() { if (pst) pst.timers.forEach(clearTimeout); pst = null; }
  function pLater(ms, fn) { var k = pst; if (k) k.timers.push(setTimeout(function () { if (pst === k) fn(); }, ms)); }
  function reducedMotion() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function pRefresh() { if (s && built === 'game' && s.kind !== 'kahoot' && s.kind !== 'blooket' && s.kind !== 'traitor') updateP(E.view(s)); }
  // частицы бонуса (звёзды, монеты, конфетти…) из картинки на карточке
  function pBurst(id, box) {
    var fx = PW_FX[id];
    if (!fx || !box) return;
    var r = box.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * 0.45;
    if (fx.confetti) FX.confetti({ count: 110, x: x, y: y, power: 12 });
    else FX.burst(fx.img, { count: fx.n, x: x, y: y, rain: fx.rain, size: fx.size || 42, power: 12 });
  }
  H.pBurst = pBurst;

  function pHtml(v) {
    var c = v.cur, id = c.power.id;
    return '<div class="ov-p pw-' + id + '" role="dialog" aria-modal="true" aria-label="' + _t("Бонус") + '">' +
      UI.bzCard({ id: id, text: E.powerSay(id, c.power.amt, 'points'), close: true, labelId: 'bLabel',
        extra: '<p class="bzc-sub" id="bSub"></p><div class="bzc-targets" id="bTarget" hidden></div>' +
          '<div class="bzc-foot">' + UI.bzOk('data-q="next" hidden') + '</div>' }) +
      '</div>';
  }
  function pStart(v, key, tileRect) {
    var id = v.cur.power.id;
    pst = { key: key, timers: [], ready: false, nextOk: false, said: '' };
    var ov = UI.$('#overlay'), hd = document.querySelector('.game.bz .bz-head');
    if (ov && hd) ov.style.setProperty('--ovTop', Math.round(hd.getBoundingClientRect().bottom) + 'px');
    var card = UI.$('.ov-p .bzc-card');
    // карточка вылетает из плитки, которую открыли
    if (tileRect && card && card.animate && !reducedMotion()) {
      var r = card.getBoundingClientRect();
      var dx = (tileRect.left + tileRect.width / 2) - (r.left + r.width / 2), dy = (tileRect.top + tileRect.height / 2) - (r.top + r.height / 2);
      card.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.12)', opacity: 0.4 }, { transform: 'none', opacity: 1 }],
        { duration: 420, easing: 'cubic-bezier(.25,1.2,.5,1)' });
    }
    FX.play('open');
    pLater(PT.pop, function () {
      var o = UI.$('.ov-p');
      if (o) o.classList.add('pw-go');
      FX.play('pw_' + id);
      pBurst(id, UI.$('.ov-p .bzc-box'));
    });
    pLater(PT.ready, function () { pst.ready = true; pRefresh(); });
  }
  function updateP(v) {
    var c = v.cur, team = v.teams[v.turn], ready = !!(pst && pst.ready), e = c.effect;
    var say = e && e.target != null && v.teams[e.target] ? E.powerSay(c.power.id, c.power.amt, 'points', v.teams[e.target].name) : E.powerSay(c.power.id, c.power.amt, 'points');
    var lb = UI.$('#bLabel');
    if (lb && pst && pst.said !== say) {
      if (pst.said) { lb.classList.remove('bump'); void lb.offsetWidth; lb.classList.add('bump'); }
      pst.said = say; lb.textContent = say;
    }
    var picking = v.phase === 'target' && ready;
    UI.patch(UI.$('#bSub'), picking ? esc(v.mode === 'phones' && team.players ? _t("Кого выбирает команда? Можно на телефоне или здесь") : _t("Кого выбирает команда?")) : '');
    var tg = UI.$('#bTarget');
    tg.hidden = !picking;
    UI.patch(tg, picking ? v.teams.map(function (t, i) {
      if (i === v.turn) return '';
      return '<button type="button" class="bzc-team" data-target="' + i + '" style="--tc:' + t.color + '">' + esc(t.name) + '<span>' + t.score + '</span></button>';
    }).join('') : '');
    if (v.phase === 'bonusReveal' && e) pendSnd = e.delta[v.turn] || 0;
    var okNow = !!(pst && ready && v.phase === 'bonusReveal');
    if (pst) pst.nextOk = okNow;
    UI.$$('.ov-p [data-q="next"]').forEach(function (b) { b.hidden = !okNow; });
    var ok = UI.$('.ov-p .bzc-ok');
    if (okNow && ok && document.activeElement !== ok) ok.focus({ preventScroll: true });
  }

  function onOverlayClick(e) {
    var t;
    if ((t = e.target.closest('.ans')) && s.phase === 'question') { H.act({ type: 'answer', opt: Number(t.getAttribute('data-opt')) }); return; }
    if ((t = e.target.closest('[data-q]'))) {
      var a = t.getAttribute('data-q');
      if (a === 'reveal') H.act({ type: 'reveal' });
      else if (a === 'next') H.act({ type: 'next' });
      return;
    }
    if ((t = e.target.closest('[data-target]')) && s.phase === 'target') { H.act({ type: 'target', target: Number(t.getAttribute('data-target')) }); return; }
  }

  /* ---------- Окно победы ---------- */
  function buildEnd(v) {
    var rk = E.ranking(v.teams), top = rk[0];
    var tie = rk.length > 1 && rk[1].t.score === top.t.score;
    var medals = ['medal1', 'medal2', 'medal3'];
    UI.screen('end',
      "<div class=\"bz-end\">" + tools(v) + _t("<div class=\"win-card\" role=\"dialog\" aria-label=\"Итоги игры\"><img class=\"win-trophy\" src=\"img/ui/trophy.webp\" alt=\"\"><h1 class=\"win-title\">") + (tie ? _t("Ничья!") : _t("Победила команда <span style=\"--tc:{0}\">{1}</span>", [top.t.color, esc(top.t.name)])) + "</h1><div class=\"win-video\" id=\"winVideo\"></div><ol class=\"win-list\">" + rk.map(function (x) {
            return '<li style="--tc:' + x.t.color + '">' +
              (x.place <= 3 ? _t("<img class=\"win-medal\" src=\"img/ui/{0}.webp\" alt=\"{1} место\">", [medals[x.place - 1], x.place]) : '<span class="win-place">' + x.place + '</span>') +
              '<span class="win-name">' + esc(x.t.name) + '</span><span class="win-score">' + x.t.score + '</span></li>';
          }).join('') + "</ol><div class=\"win-actions\"><button class=\"btn bz-primary btn-lg\" type=\"button\" id=\"againBtn\">" + _t("Играть ещё раз") + "</button><button class=\"btn bz-secondary\" type=\"button\" id=\"newBtn\">" + _t("Новая игра") + "</button><button class=\"btn bz-secondary\" type=\"button\" id=\"homeBtn\">" + _t("На главную") + "</button></div></div></div>");
    bindTop(UI.$('.bz-end .bz-tools'));
    UI.winVideo(UI.$('#winVideo'), s.cfg.winVideo);
    UI.$('#againBtn').addEventListener('click', function () { H.act({ type: 'restart' }); });
    UI.$('#newBtn').addEventListener('click', function () { H.clearSave(); closePlayers(); s = null; H.stop(); UI.setup(); });
    UI.$('#homeBtn').addEventListener('click', function () { H.clearSave(); closePlayers(); s = null; H.stop(); UI.home(); });
  }

  /* ================= Режим «каждый за себя» (как в Kahoot) ================= */
  var SHAPES = ['▲', '◆', '●', '■'];
  var KCOL = ['#E21B3C', '#1368CE', '#D89E00', '#26890C'];
  function renderK(force) {
    var v = FB.Kahoot.view(s);
    var want = v.phase === 'lobby' ? 'k-lobby' : (v.phase === 'end' ? 'k-end' : 'k-game');
    if (force || built !== want) {
      built = want;
      if (want !== 'k-end') kEndClear();
      if (want === 'k-lobby') buildKLobby(v);
      else if (want === 'k-end') buildKEnd(v);
      else buildKGame(v);
    }
    if (want === 'k-lobby') updateKLobby(v);
    else if (want === 'k-game') updateKGame(v);
    // музыка как в Kahoot: в лобби — весёлая, во время вопроса — с тиканьем, на пьедестале — после фанфар
    FX.music(v.phase === 'lobby' ? 'lobby' : (v.phase === 'q' ? 'think' : (v.phase === 'end' && kEnd && kEnd.done ? 'podium' : null)));
  }
  /* Пьедестал как в Kahoot: барабанная дробь — 3-е место, дробь — 2-е, длинная дробь — победитель и фанфары */
  var kEnd = null;
  function kEndClear() { if (kEnd) kEnd.timers.forEach(clearTimeout); kEnd = null; }
  function kEndSchedule(n) { return n >= 3 ? { p3: 2.3, p2: 4.5, p1: 7.6 } : (n === 2 ? { p2: 1.8, p1: 4.7 } : { p1: 2.6 }); }
  function kEndStart(n) {
    kEndClear();
    var sc = kEndSchedule(n);
    kEnd = { timers: [], done: false };
    var k = kEnd;
    FX.play('kend', sc);
    k.timers.push(setTimeout(function () { if (kEnd === k && built === 'k-end') FX.confetti({ count: 220, rain: true }); }, sc.p1 * 1000 + 80));
    k.timers.push(setTimeout(function () { if (kEnd === k && built === 'k-end') FX.confetti({ count: 120, y: innerHeight * 0.3, power: 13 }); }, sc.p1 * 1000 + 900));
    k.timers.push(setTimeout(function () { if (kEnd !== k) return; k.done = true; if (s && s.phase === 'end') FX.music('podium'); }, sc.p1 * 1000 + 2600));
  }
  function buildKLobby(v) {
    var url = UI.joinUrl(v.code);
    var host = url.replace(/^https?:\/\//, '').replace(/\?.*$/, '');
    UI.screen('k-lobby',
      "<div class=\"kh kh-lobby\">" + tools(v) + "<header class=\"kh-pinbar\"><div class=\"kh-join\">" + _t("<span>Заходи на</span><b>{0}</b>", [esc(host)]) + "</div><div class=\"kh-pin\">" + _t("<span>PIN игры:</span><b>{0}</b>", [esc(UI.fmtCode(v.code))]) + "</div><div class=\"kh-qr\">" + UI.qrSvg(url) + "</div></header><div class=\"kh-bar\"><div class=\"kh-count\">" + _t("<b id=\"kCount\">0</b><span id=\"kCountL\">игроков</span>") + "</div><div class=\"kh-name\">" + UI.wordmark('wordmark-sm') + "<span>" + esc(v.title) + "</span>" + (v.kind === 'blooket' ? '<span class="bk-gname"><img src="' + FB.Blooket.image(FB.Blooket.GAMES[v.game].img) + '" alt="">' + esc(FB.Blooket.GAMES[v.game].name) + '</span>' : '') + (v.kind === 'traitor' ? "<span class=\"bk-gname\"><img src=\"img/december/traitor.webp\" alt=\"\">" + _t("Предатель: {0} {1}, {2} {3} в день</span>", [v.cfg.traitors, UI.plural(v.cfg.traitors, 'предатель', 'предателя', 'предателей'), v.cfg.perDay, UI.plural(v.cfg.perDay, 'вопрос', 'вопроса', 'вопросов')]) : '') + "</div><button class=\"btn kh-start\" type=\"button\" id=\"kStart\">" + _t("Старт") + "</button></div><div class=\"kh-players\" id=\"kPlayers\"></div><div class=\"net kh-net\" id=\"netStatus\"></div></div>");
    bindTop(UI.$('.kh .bz-tools'));
    UI.$('#kStart').addEventListener('click', function () {
      FX.unlock();
      if (!Object.keys(s.players).length) { UI.toast(_t("Подождите, пока зайдёт хотя бы один игрок")); return; }
      if (s.kind === 'traitor' && Object.keys(s.players).length < FB.Traitor.MIN_PLAYERS) {
        UI.toast(_t("Нужно хотя бы {0} игрока: предатель, медик, шериф и мирный житель", [FB.Traitor.MIN_PLAYERS])); return;
      }
      H.act({ type: 'start' });
    });
    UI.$('#kPlayers').addEventListener('click', function (e) {
      var td = e.target.closest('[data-tdel]');
      if (td) {
        var tid = td.getAttribute('data-tdel'), sq = s.squads && s.squads[tid];
        if (!sq) return;
        UI.confirm(_t("Распустить команду «{0}»? Её игроки снова выберут команду.", [sq.name]), _t("Распустить")).then(function (ok) { if (ok) H.act({ type: 'tdel', tid: tid }); });
        return;
      }
      var c = e.target.closest('[data-pid]');
      if (!c) return;
      var pid = c.getAttribute('data-pid'), p = s.players[pid];
      if (!p) return;
      UI.confirm(_t("Удалить игрока «{0}»?", [p.name]), _t("Удалить")).then(function (ok) {
        if (ok && s.players[pid]) kickPlayer(pid);
      });
    });
    renderNet();
  }
  function khChip(p) {
    return _t("<button type=\"button\" class=\"kh-chip{0}\" data-pid=\"{1}\" title=\"Нажмите, чтобы удалить\">{2}<span>{3}</span>", [(p.on ? '' : ' off'), esc(p.id), FB.Club.avatar(p), FB.Club.nick(p)]) + "</button>";
  }
  function updateKLobby(v) {
    var n = v.players.length;
    UI.$('#kCount').textContent = String(n);
    UI.$('#kCountL').textContent = UI.plural(n, 'игрок', 'игрока', 'игроков') + (v.tm ? ' · ' + v.teams.length + ' ' + UI.plural(v.teams.length, 'команда', 'команды', 'команд') : '');
    if (v.tm) { // командный режим: карточки команд и те, кто ещё выбирает
      var free = v.players.filter(function (p) { return !p.tid; });
      UI.patch(UI.$('#kPlayers'), (v.teams.length ? '<div class="kh-teams">' + v.teams.map(function (t) {
        return '<section class="kh-team"><header><b>' + esc(t.name) + '</b><span class="kh-tn">' + t.n + (v.tm.max ? '/' + v.tm.max : '') + '</span>' +
          '<button type="button" class="kh-tdel" data-tdel="' + esc(t.id) + '" title="' + _t("Распустить команду") + '" aria-label="' + _t("Распустить команду «{0}»", [esc(t.name)]) + '">✕</button></header>' +
          '<div class="kh-tmem">' + t.mem.map(khChip).join('') + '</div></section>';
      }).join('') + '</div>' : '') +
        (free.length ? '<div class="kh-free"><p>' + _t("Выбирают команду:") + '</p>' + free.map(khChip).join('') + '</div>' : '') +
        (!n ? _t("<p class=\"kh-wait\">Ждём игроков…</p>") : (!v.teams.length ? '<p class="kh-wait">' + _t("Первый игрок создаёт команду — остальные вступают в неё или создают свою.") + '</p>' : '')));
      return;
    }
    UI.patch(UI.$('#kPlayers'), n ? v.players.slice().reverse().map(khChip).join('') : _t("<p class=\"kh-wait\">Ждём игроков…</p>"));
  }
  /* Аватарки команды: до трёх игроков */
  function teamAvs(t) { return '<span class="tm-avs">' + (t.mem || []).slice(0, 3).map(function (p) { return FB.Club.avatar(p); }).join('') + '</span>'; }

  function buildKGame(v) {
    UI.screen('k-game',
      '<div class="kh kh-game">' + tools(v) +
        '<div class="kh-qbar"><span class="kh-num" id="kNum"></span><h1 id="kText"></h1></div>' +
        '<div class="kh-mid" id="kMid"></div>' +
        '<div class="kh-ans" id="kAns"></div>' +
        '<div class="kh-ctl" id="kCtl"></div>' +
      '</div>');
    bindTop(UI.$('.kh .bz-tools'));
    UI.$('#kCtl').addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]');
      if (b) H.act({ type: b.getAttribute('data-k') });
    });
  }
  var ICO_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICO_NO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';
  function ansHtml(q, res) {
    return q.opts.map(function (o, i) {
      var ok = res && i === q.correct;
      var cls = res ? (ok ? ' right' : ' dim') : '';
      return '<div class="kh-a' + cls + '" style="--kc:' + KCOL[i] + ';--i:' + i + '"><span class="kh-shape">' + SHAPES[i] + '</span><span class="kh-at">' + esc(o) + '</span>' +
        (res ? '<span class="kh-mark">' + (ok ? ICO_OK : ICO_NO) + '</span>' : '') + '</div>';
    }).join('');
  }
  // «Дальше» сам нажмётся через несколько секунд — полоска на кнопке показывает, сколько осталось
  function autoNext(v, label) {
    if (v.auto == null) return '<button class="btn kh-next" data-k="next" type="button">' + label + '</button>';
    return '<button class="btn kh-next kh-auto" data-k="next" type="button"><i class="kh-auto-fill" id="kAutoFill"></i><span>' + label + '</span></button>';
  }
  function fmtSec(ms) { return _t("{0} с", [(Math.round(ms / 100) / 10).toFixed(1).replace('.', ',')]); }
  function resHtml(v) {
    var q = v.q, total = 0, max = 1;
    q.counts.forEach(function (n) { total += n; if (n > max) max = n; });
    var right = q.counts[q.correct] || 0;
    var pct = total ? Math.round(right / total * 100) : 0;
    var fast = null;
    v.players.forEach(function (p) {
      if (p.last && p.last.ok && p.last.t != null && (!fast || p.last.t < fast.last.t)) fast = p;
    });
    var chart = '<div class="kr-chart">' + q.counts.map(function (n, i) {
      var ok = i === q.correct;
      return '<div class="kr-col' + (ok ? ' right' : '') + '" style="--kc:' + KCOL[i] + ';--h:' + (n / max).toFixed(3) + ';--i:' + i + '">' +
        '<span class="kr-n">' + (ok ? '<i class="kr-ok">' + ICO_OK + '</i>' : '') + '<b>' + n + '</b></span>' +
        '<span class="kr-bar"></span>' +
        '<span class="kr-base">' + SHAPES[i] + '</span></div>';
    }).join('') + '</div>';
    var stat = "<div class=\"kr-card kr-stat\"><div class=\"kr-ring\" style=\"--p:" + pct + "\"><b>" + pct + "%</b></div><p>" + _t("<b>{0} из {1}</b>{2}", [right, total, (total ? _t("ответили верно") : _t("никто не ответил"))]) + "</p></div>";
    var quick = fast
      ? "<div class=\"kr-card kr-fast\">" + UI.avImg(fast.av) + "<p>" + _t("<span>Быстрее всех</span><b>{0}</b><em>{1} · +{2}</em>", [esc(fast.name), fmtSec(fast.last.t), fast.last.pts]) + "</p></div>"
      : _t("<div class=\"kr-card kr-fast kr-none\"><p><span>Быстрее всех</span><b>—</b><em>верных ответов нет</em></p></div>");
    return '<div class="kr">' + stat + chart + quick + '</div>';
  }
  function updateKGame(v) {
    var q = v.q, ph = v.phase;
    UI.$('.kh-game').setAttribute('data-ph', ph);
    UI.$('#kNum').textContent = ph === 'board' ? _t("Таблица лидеров") : _t("Вопрос {0} из {1}", [(v.qi + 1), v.total]);
    UI.patch(UI.$('#kText'), ph === 'board' || ph === 'bonus' ? '' : esc(q ? q.text : ''));
    var mid = '', ans = '', ctl = '';
    if (ph === 'get') {
      mid = _t("<div class=\"kh-ready\"><div class=\"kh-ring\"><span id=\"kCount3\">3</span></div><p>Приготовьтесь!</p></div>");
      ctl = _t("<button class=\"btn kh-next\" data-k=\"next\" type=\"button\">Показать ответы</button>");
    } else if (ph === 'q') {
      mid = "<div class=\"kh-timer\"><span id=\"kTimer\">" + Math.ceil((q.remain || 0) / 1000) + "</span></div><div class=\"kh-answered\">" + _t("<b>{0}</b><span>{1} из {2}</span>", [q.answered, UI.plural(q.answered, 'ответ', 'ответа', 'ответов'), q.need]) + "</div>";
      ans = ansHtml(q, false);
      ctl = _t("<button class=\"btn kh-skip\" data-k=\"close\" type=\"button\">Завершить вопрос</button>");
    } else if (ph === 'res') {
      mid = resHtml(v);
      ans = ansHtml(q, true);
      ctl = autoNext(v, v.qi >= v.total - 1 ? _t("Итоги") : _t("Дальше"));
    } else if (ph === 'bonus' && v.bonus) {
      mid = kbCard(v.bonus);
      ctl = v.bonus.pick ? '<button class="btn kh-next" data-k="next" type="button">' + _t("Выбрать за игрока") + '</button>' : autoNext(v, _t("Дальше"));
    } else if (ph === 'board') {
      mid = '<ol class="kh-board">' + (v.teams || v.players).slice(0, 5).map(function (p, i) {
        var up = p.last && p.last.prev && p.last.prev > p.place ? '<span class="kh-up">▲ ' + (p.last.prev - p.place) + '</span>' : '';
        return '<li style="--i:' + i + '"><span class="kh-pl">' + p.place + '</span>' + (p.team ? teamAvs(p) : FB.Club.avatar(p)) + '<span class="kh-bn">' + FB.Club.nick(p) + (p.team ? ' <small class="kh-tsz">👥 ' + p.n + '</small>' : '') + '</span>' + up +
          (p.streak >= 2 ? '<span class="kh-streak">🔥' + p.streak + '</span>' : '') + '<b>' + p.score + '</b></li>';
      }).join('') + '</ol>';
      ctl = autoNext(v, _t("Дальше"));
    }
    UI.patch(UI.$('#kMid'), mid);
    UI.patch(UI.$('#kAns'), ans);
    UI.patch(UI.$('#kCtl'), ctl);
    if (ph === 'bonus' && v.bonus) kbUpdate(v.bonus);
  }
  /* Бонус в Kahoot — та же карточка, что в Baamboozle. Сверху на зелёной полосе — кому выпал бонус */
  var kbShown = null;
  function kbCard(b) {
    return '<div class="kb">' + UI.bzCard({ id: b.id, cls: 'bzc-k', text: b.label, labelId: 'kbLabel',
      head: '<span class="bzc-who">' + UI.avImg(b.av) + _t("{0} получает бонус!", [esc(b.name)]) + '</span>',
      extra: '<div class="kb-extra" id="kbExtra"></div>' }) + '</div>';
  }
  function kbUpdate(b) {
    var lb = UI.$('#kbLabel'), say = b.rows ? b.text : b.label;
    if (lb && lb.textContent !== say) { lb.textContent = say; lb.classList.remove('bump'); void lb.offsetWidth; lb.classList.add('bump'); }
    var ex = UI.$('#kbExtra');
    if (b.pick) {
      UI.patch(ex, '<p class="kb-wait">' + _t("{0} выбирает игрока на телефоне…", [esc(b.name)]) + ' <b id="kPickSec">' + Math.ceil((b.left || 0) / 1000) + '</b></p>');
      return;
    }
    var key = (s ? s.qi : 0) + ':' + b.id + ':' + (b.target || '');
    UI.patch(ex, '<div class="kb-rows">' + (b.rows || []).map(function (r, i) {
      return '<span class="kb-row' + (r.id === b.pid ? ' me' : '') + '" style="--i:' + i + '">' + UI.avImg(r.av) + '<b>' + esc(r.name) + '</b>' +
        '<span class="kb-sc" data-val="' + r.before + '">' + r.before + '</span>' +
        '<i class="kb-d' + (r.d > 0 ? ' up' : (r.d < 0 ? ' down' : '')) + '">' + (r.d ? (r.d > 0 ? '+' : '−') + Math.abs(r.d) : '±0') + '</i></span>';
    }).join('') + '</div>');
    if (kbShown !== key) {
      kbShown = key;
      setTimeout(function () {
        UI.$$('#kbExtra .kb-sc').forEach(function (el, i) { if (b.rows[i]) FX.countTo(el, b.rows[i].after, 1000); });
        var w = UI.$('#kbExtra .kb-rows'); if (w) w.classList.add('counted');
      }, 700);
    }
  }
  function kFrame() {
    if (!s) return;
    if (s.phase === 'q' && s.cur && s.cur.deadline) {
      var el = document.getElementById('kTimer');
      var t = String(Math.max(0, Math.ceil((s.cur.deadline - Date.now()) / 1000)));
      if (el && el.textContent !== t) el.textContent = t;
    } else if ((s.phase === 'res' || s.phase === 'board' || s.phase === 'bonus') && s.until) {
      var fill = document.getElementById('kAutoFill');
      var span = s.phase === 'bonus' ? FB.Kahoot.BONUS_MS : FB.Kahoot.AUTO_NEXT;
      if (fill) fill.style.transform = 'scaleX(' + Math.min(1, Math.max(0, 1 - (s.until - Date.now()) / span)).toFixed(3) + ')';
    } else if (s.phase === 'bonus' && s.bonus && s.bonus.pickUntil) {
      var ps = document.getElementById('kPickSec'), tp = String(Math.max(0, Math.ceil((s.bonus.pickUntil - Date.now()) / 1000)));
      if (ps && ps.textContent !== tp) ps.textContent = tp;
    } else if (s.phase === 'get') {
      var c3 = document.getElementById('kCount3');
      var t3 = String(Math.max(1, Math.ceil((s.until - Date.now()) / 1000)));
      if (c3 && c3.textContent !== t3) c3.textContent = t3;
    }
  }
  function buildKEnd(v) {
    var P = v.teams || v.players;
    // в Kahoot места открываются по очереди под барабанную дробь; --d — когда появится элемент
    var seq = s.kind === 'kahoot', sc = kEndSchedule(Math.min(3, P.length));
    function d(x) { return seq ? ' style="--d:' + x.toFixed(2) + 's"' : ''; }
    var pod = [P[1], P[0], P[2]].map(function (p, k) {
      if (!p) return '<div class="kp empty"></div>';
      var place = [2, 1, 3][k];
      return "<div class=\"kp kp" + place + "\"" + d(sc['p' + place] || 0) + ">" + FB.Club.avatar(p, 'av kp-av') + "<span class=\"kp-name\">" + FB.Club.nick(p) + "</span>" + (p.team ? '<span class="kp-mem">' + p.mem.map(function (m) { return esc(m.name); }).join(', ') + '</span>' : '') + "<span class=\"kp-score\">" + scoreTxt(p.score) + "</span><div class=\"kp-bar\">" + _t("<img src=\"img/ui/medal{0}.webp\" alt=\"{1} место\">", [place, place]) + "</div></div>";
    }).join('');
    UI.screen('k-end',
      "<div class=\"kh kh-end" + (seq ? ' kseq' : '') + "\">" + tools(v) + (seq ? '<p class="kh-drum"' + d(sc.p1) + '>' + _t("Кто же победил?") + '</p>' : '') + "<h1 class=\"kh-end-title\"" + d(sc.p1 + 0.25) + ">" + (P[0] ? (P[0].team ? _t("Победила команда «{0}»!", [esc(P[0].name)]) : _t("Победитель: {0}!", [esc(P[0].name)])) : _t("Игра окончена")) + "</h1><div class=\"kh-end-row\"><div class=\"kh-end-left\"><div class=\"kh-podium\">" + pod + "</div>" + (P.length > 3 ? '<ol class="kh-rest" start="4"' + d(sc.p1 + 0.9) + '>' + P.slice(3, 13).map(function (p) { return '<li>' + (p.team ? teamAvs(p) : FB.Club.avatar(p)) + '<span>' + FB.Club.nick(p) + '</span><b>' + scoreTxt(p.score) + '</b></li>'; }).join('') + '</ol>' : '') + "</div><div class=\"win-video\" id=\"winVideo\"" + d(sc.p1 + 1.3) + "></div></div><div class=\"win-actions\"><button class=\"btn bz-primary btn-lg\" type=\"button\" id=\"againBtn\">" + _t("Играть ещё раз") + "</button><button class=\"btn bz-secondary\" type=\"button\" id=\"newBtn\">" + _t("Новая игра") + "</button><button class=\"btn bz-secondary\" type=\"button\" id=\"homeBtn\">" + _t("На главную") + "</button></div></div>");
    if(v.arena?.result) UI.$('.kh-end-title').textContent=v.arena.result;
    bindTop(UI.$('.kh .bz-tools'));
    if (seq) kEndStart(Math.min(3, P.length));
    UI.winVideo(UI.$('#winVideo'), s.cfg.winVideo);
    UI.$('#againBtn').addEventListener('click', function () { H.act({ type: 'restart' }); });
    UI.$('#newBtn').addEventListener('click', function () { H.clearSave(); closePlayers(); s = null; H.stop(); UI.setup(); });
    UI.$('#homeBtn').addEventListener('click', function () { H.clearSave(); closePlayers(); s = null; H.stop(); UI.home(); });
  }

  /* ================= Режим Blooket: каждый в своём темпе, на экране — таблица лидеров и лента событий ================= */
  function scoreTxt(n) { return s && s.kind === 'blooket' ? FB.Blooket.fmt(s.game, n) : String(n); }
  function unitImg(game) {
    var units = { fish:'blue', hack:'lock', gold:'chest' };
    return '<img class="bk-unit" src="img/festival/' + units[game] + '.webp" alt="">';
  }
  function fmtClock(ms) { var t = Math.ceil(Math.max(0, ms || 0) / 1000); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  var bkSc = {};
  function renderB(force) {
    FX.music(s.phase === 'play' ? 'winter_' + s.game : null);
    var v = FB.Blooket.view(s);
    var want = v.phase === 'lobby' ? 'k-lobby' : (v.phase === 'end' ? 'k-end' : 'b-game');
    if (force || built !== want) {
      built = want;
      if (want === 'k-lobby') buildKLobby(v);
      else if (want === 'k-end') buildKEnd(v);
      else buildBGame(v);
    }
    if (want === 'k-lobby') updateKLobby(v);
    else if (want === 'b-game') updateBGame(v);
  }
  function buildBGame(v) {
    var g = FB.Blooket.GAMES[v.game];
    var url = UI.joinUrl(v.code), host = url.replace(/^https?:\/\//, '').replace(/\?.*$/, '');
    UI.screen('b-game',
      "<div class=\"kh bk bk-game\" data-game=\"" + v.game + "\">" + tools(v) + "<header class=\"bk-top\"><div class=\"bk-title\"><img src=\"" + FB.Blooket.image(g.img) + "\" alt=\"\"><span><b>" + esc(g.name) + "</b><small>" + esc(v.title) + _t("</small></span></div><div class=\"bk-clock\" id=\"bClock\" role=\"timer\" aria-label=\"Осталось времени\"><img src=\"img/bk/timer.webp\" alt=\"\"><span id=\"bTimer\">") + fmtClock(v.left) + "</span></div><div class=\"bk-join\">" + _t("<span>Можно зайти и сейчас</span><b>{0}</b><span>PIN <b>{1}</b></span>", [esc(host), esc(UI.fmtCode(v.code))]) + "</div></header><div class=\"bk-frenzy\" id=\"bFrenzy\" hidden><img src=\"img/bk/frenzy.webp\" alt=\"\">" + _t("<span><b>Клёв!</b> Все ловят вдвое больше ещё <span id=\"bFz\"></span> с</span>") + _t("</div><main class=\"bk-main\"><section class=\"bk-board\" aria-label=\"Таблица лидеров\"><ol id=\"bBoard\"></ol></section><aside class=\"bk-feed\" aria-label=\"Что происходит\"><h2>") + _t("Что происходит") + "</h2><ol id=\"bFeed\" aria-live=\"polite\"></ol></aside></main><footer class=\"bk-ctl\"><button class=\"btn kh-next\" type=\"button\" data-b=\"addtime\">" + _t("+1 минута") + "</button><button class=\"btn kh-skip\" type=\"button\" data-b=\"end\">" + _t("Завершить игру") + "</button></footer></div>");
    {
      arenaPage=0;
      let el=UI.$('.bk-main');el.classList.add('ar-main');
      el.querySelector('.bk-feed').innerHTML =
        '<div class="holiday-panorama" aria-hidden="true"><img src="' + FB.Blooket.image(g.img) + '" alt=""><i></i></div>' +
        '<div class="holiday-stats"><b>' + esc(g.name) + '</b><span>' + _t("Верных ответов") + ' <strong id="roundHits">0</strong></span></div>' +
        '<ol id="bFeed" aria-live="polite"></ol>';
    }
    const pager=document.createElement('div');
    pager.className='tt-pager';
    pager.innerHTML='<button type="button" aria-label="Предыдущая группа">‹</button><span></span><button type="button" aria-label="Следующая группа">›</button>';
    UI.$('#bBoard').before(pager);
    pager.onclick=e=>{if(e.target.tagName!=='BUTTON')return;arenaPage+=e.target===pager.firstChild?-1:1;bkNext=0;updateBGame(FB.Blooket.view(s))};
    bindTop(UI.$('.bk .bz-tools'));
    UI.$('.bk-ctl').addEventListener('click', function (e) {
      var b = e.target.closest('[data-b]');
      if (!b) return;
      if (b.getAttribute('data-b') === 'end') UI.confirm(_t("Завершить игру сейчас и показать итоги?"), _t("Завершить")).then(function (ok) { if (ok) H.act({ type: 'end' }); });
      else H.act({ type: 'addtime' });
    });
  }
  var arenaPage=0;
  var bkNext = 0, bkTimer = 0, bkOrder = '', bkLead = '', bkSec = -1;
  function updateBGame(v) { // таблица обновляется не чаще 4 раз в секунду — в большом классе компьютер не тормозит
    var now = Date.now();
    if (now < bkNext) {
      if (!bkTimer) bkTimer = setTimeout(function () { bkTimer = 0; if (s && s.kind === 'blooket' && built === 'b-game') updateBGame(FB.Blooket.view(s)); }, bkNext - now);
      return;
    }
    bkNext = now + 250;
    const all=v.teams||v.players, pages=Math.max(1,Math.ceil(all.length/6));
    arenaPage=(arenaPage+pages)%pages;
    const R=all.slice(arenaPage*6,arenaPage*6+6);
    const pager=UI.$('.tt-pager');
    if(pager){pager.querySelector('span').textContent='Группа '+(arenaPage+1)+' / '+pages+' · '+all.length+' '+(v.teams?UI.plural(all.length,'команда','команды','команд'):UI.plural(all.length,'игрок','игрока','игроков'));pager.querySelectorAll('button').forEach(b=>b.disabled=pages<2)}
    var hits = UI.$('#roundHits');
    var totalHits = Object.values(s.players).reduce(function (n,p) { return n + (p.right || 0); }, 0);
    if (hits && hits.textContent !== String(totalHits)) {
      hits.textContent = String(totalHits);
      if (hits.animate && !reducedMotion()) hits.animate([{transform:'scale(1.25)'}, {transform:'scale(1)'}], 360);
    }
    var max = R.length ? Math.max(1, R[0].score) : 1;
    var board = UI.$('#bBoard'), before = {}, prevSc = bkSc;
    var order = R.slice(0, 12).map(function (p) { return p.id || p.name; }).join('|'), moved = order !== bkOrder && bkOrder !== '';
    bkOrder = order;
    var lead = all[0] && all[0].score > 0 ? (all[0].id || all[0].name) : '';
    if (lead && bkLead && lead !== bkLead) { bkBanner({ cls: 'lead', title: _t("👑 Новый лидер: {0}!", [all[0].name]), sub: scoreTxt(all[0].score), av: all[0].av }); FX.play('reveal'); }
    if (lead) bkLead = lead;
    if (board && moved) board.querySelectorAll('li[data-k]').forEach(function (li) { before[li.getAttribute('data-k')] = li.getBoundingClientRect().top; });
    bkSc = {};
    UI.patch(board, R.length ? R.slice(0, 12).map(function (p, i) {
      var k = p.id || p.name; bkSc[k] = p.score;
      var up = prevSc[k] != null && p.score > prevSc[k] ? ' up' : (prevSc[k] != null && p.score < prevSc[k] ? ' down' : '');
      return '<li data-k="' + esc(k) + '" class="' + (p.on ? '' : 'off') + (p.team ? ' bk-team' : '') + (p.place <= 3 ? ' top' + p.place : '') + up + '" style="--w:' + (p.score / max).toFixed(3) + '">' +
        '<span class="bk-pl">' + p.place + '</span>' + (p.team ? teamAvs(p) : FB.Club.avatar(p)) + '<span class="bk-n">' + FB.Club.nick(p) + (p.team ? ' <small class="kh-tsz">👥 ' + p.n + '</small>' : '') + '</span>' +
        '<b class="bk-sc">' + unitImg(v.game) + '<span>' + esc(scoreTxt(p.score)) + '</span></b></li>';
    }).join('') + (R.length > 12 ? "<li class=\"bk-more\">" + _t("и ещё {0}", [(R.length - 12)]) + "</li>" : '') : (v.tm ? '<li class="bk-more">' + _t("Команд пока нет") + '</li>' : _t("<li class=\"bk-more\">Никого нет</li>")));
    if (board && moved && board.animate) board.querySelectorAll('li[data-k]').forEach(function (li) { // строки плавно переезжают на новое место
      var b0 = before[li.getAttribute('data-k')];
      if (b0 == null) return;
      var d = b0 - li.getBoundingClientRect().top;
      if (Math.abs(d) > 2) li.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' });
    });
    UI.patch(UI.$('#bFeed'), v.feed.length ? v.feed.slice().reverse().map(function (f) {
      return '<li class="bf-' + f.k + '">' + UI.avImg(f.a.av) + '<b>' + esc(f.a.name) + '</b>' +
        (f.pw && E.POWER[f.pw] ? '<img class="bf-ico bf-pw" src="' + UI.pwSrc(f.pw, true) + '" alt="">' : '<img class="bf-ico" src="' + esc(FB.Blooket.image(f.img)) + '" alt="">') +
        (f.b ? UI.avImg(f.b.av) + '<b>' + esc(f.b.name) + '</b>' : '') +
        '<span>' + esc(f.txt) + '</span></li>';
    }).join('') : '<li class="bk-quiet">' + (v.arena ? esc(FB.Blooket.GAMES[v.game].about) : ({ gold: _t("Здесь появятся кражи, обмены и крупные выигрыши"), hack: _t("Здесь появятся взломы и крупная добыча"), fish: _t("Здесь появятся редкие уловы и клёв") })[v.game]) + '</li>');
  }
  function bFrame() {
    if (!s || s.phase !== 'play') return;
    var now = Date.now(), el = document.getElementById('bTimer');
    if (el) {
      var t = fmtClock(s.ends - now);
      if (el.textContent !== t) el.textContent = t;
      var c = document.getElementById('bClock');
      if (c) c.classList.toggle('low', s.ends - now <= 10000);
    }
    var left = s.ends - now, sec = Math.ceil(left / 1000), cd = document.getElementById('bCount');
    if (left > 0 && sec <= 5) { // последние 5 секунд — большие цифры и тиканье
      if (!cd) { cd = document.createElement('div'); cd.id = 'bCount'; cd.className = 'bk-count'; cd.setAttribute('aria-hidden', 'true'); document.body.appendChild(cd); }
      if (sec !== bkSec) { bkSec = sec; cd.textContent = String(sec); cd.classList.remove('go'); void cd.offsetWidth; cd.classList.add('go'); FX.play('tick'); }
    } else if (cd) { cd.remove(); bkSec = -1; }
    var game = document.querySelector('.bk-game');
    if (game) { var fon = !!(s.frenzy && now < s.frenzy); if (game.classList.contains('is-frenzy') !== fon) game.classList.toggle('is-frenzy', fon); }
    var fz = document.getElementById('bFrenzy');
    if (fz) {
      var on = !!(s.frenzy && now < s.frenzy);
      if (fz.hidden === on) fz.hidden = !on;
      if (on) {
        var sec = String(Math.ceil((s.frenzy - now) / 1000)), fe = document.getElementById('bFz');
        if (fe && fe.textContent !== sec) fe.textContent = sec;
      }
    }
  }
  /* ================= Режим «Предатель»: день — вопросы, ночь — ходы ролей, утро, голосование ================= */
  function trImg(name, cls) { return '<img class="' + (cls || 'tr-i') + '" src="img/tr/' + name + '.svg" alt="" draggable="false">'; }
  function roleOf(r) { return FB.Traitor.ROLES[r] || { name: '', img: 'civ' }; }
  var T_PH = {
    roles: ['traitor', _t("Роли розданы")], day: ['day', _t("День")], night: ['night', _t("Ночь")],
    morning: ['morning', _t("Утро")], vote: ['vote', _t("Голосование")], verdict: ['vote', _t("Итоги голосования")]
  };
  function renderT(force) {
    var v = FB.Traitor.view(s);
    var want = v.phase === 'lobby' ? 'k-lobby' : (v.phase === 'end' ? 't-end' : 't-game');
    if (force || built !== want) {
      built = want;
      if (want === 'k-lobby') buildKLobby(v);
      else if (want === 't-end') buildTEnd(v);
      else buildTGame(v);
    }
    if (want === 'k-lobby') updateKLobby(v);
    else if (want === 't-game') updateTGame(v);
  }
  function buildTGame(v) {
    var url = UI.joinUrl(v.code), host = url.replace(/^https?:\/\//, '').replace(/\?.*$/, '');
    UI.screen('t-game',
      "<div class=\"kh tr tr-game\" data-ph=\"" + v.phase + "\">" + tools(v) + _t("<header class=\"tr-top\"><div class=\"tr-phase\" id=\"tPhase\"></div><div class=\"tr-clock\" id=\"tClock\" role=\"timer\" aria-label=\"Осталось времени\" hidden><span id=\"tTimer\"></span></div><div class=\"bk-join\">") + _t("<span>Можно зайти и сейчас</span><b>{0}</b><span>PIN <b>{1}</b></span>", [esc(host), esc(UI.fmtCode(v.code))]) + _t("</div></header><main class=\"tr-main\"><section class=\"tr-stage\" id=\"tStage\" aria-live=\"polite\"></section><section class=\"tr-people\" id=\"tPeople\" aria-label=\"Игроки\"></section></main><footer class=\"tr-ctl\" id=\"tCtl\"></footer></div>"));
    bindTop(UI.$('.tr .bz-tools'));
    UI.$('#tCtl').addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]');
      if (!b) return;
      FX.unlock();
      H.act({ type: b.getAttribute('data-t') });
    });
  }
  function tNews(list) {
    return (list || []).map(function (n, i) {
      var r = n.role ? roleOf(n.role) : null, txt = '', img = 'sleep', cls = '';
      switch (n.k) {
        case 'out': img = 'traitor'; cls = 'bad'; txt = _t("Жертва предателя этой ночью: <b>{0}</b>. Роль: {1}.", [esc(n.p.name), esc(r.name.toLowerCase())]); break;
        case 'saved': img = 'saved'; cls = 'good'; txt = _t("Предатель напал ночью, но медик спас: <b>{0}</b> остаётся в игре!", [esc(n.p.name)]); break;
        case 'clean': img = 'clean'; txt = _t("Проверка шерифа: <b>{0}</b> — не предатель.", [esc(n.p.name)]); break;
        case 'shot': img = 'sheriff'; cls = 'good'; txt = _t("Шериф вычислил предателя: <b>{0}</b>!", [esc(n.p.name)]); break;
        default: txt = _t("Ночь прошла спокойно.");
      }
      return '<li class="tr-news ' + cls + '" style="--i:' + i + '">' + trImg(img, 'tr-ni') + (n.p ? UI.avImg(n.p.av) : '') + '<span>' + txt + '</span></li>';
    }).join('');
  }
  function tWinner(v) {
    if (!v.winner) return '';
    var town = v.winner === 'town';
    return '<div class="tr-win ' + (town ? 'good' : 'bad') + '">' + trImg(town ? 'civ' : 'traitor', 'tr-wi') +
      '<b>' + (town ? _t("Все предатели выбыли — мирные жители победили!") : (v.cfg.traitors > 1 ? _t("Предатели победили!") : _t("Предатель остался один на один — он победил!"))) + '</b></div>';
  }
  function tVerdict(v) {
    var d = v.verdict, byId = {};
    v.players.forEach(function (p) { byId[p.id] = p; });
    var rows = Object.keys(d.votes).sort(function (a, b) { return d.votes[b].length - d.votes[a].length; }).map(function (id) {
      var p = byId[id] || { name: '?', av: 'cat' }, out = d.out && d.out.id === id;
      return '<li class="' + (out ? 'out' : '') + '">' + FB.Club.avatar(p) + '<b>' + FB.Club.nick(p) + '</b><span class="tr-vn">' + d.votes[id].length + '</span>' +
        '<span class="tr-voters">' + d.votes[id].map(function (vid) { return byId[vid] ? UI.avImg(byId[vid].av) : ''; }).join('') + '</span></li>';
    });
    if (d.skip.length) rows.push("<li class=\"skip\">" + _t("<span class=\"tr-skipi\">⏭</span><b>Пропустить</b><span class=\"tr-vn\">{0}</span><span class=\"tr-voters\">{1}</span>", [d.skip.length, d.skip.map(function (vid) { return byId[vid] ? UI.avImg(byId[vid].av) : ''; }).join('')]) + "</li>");
    var res;
    if (d.out) {
      var bad = d.role === 'traitor';
      res = _t("<p class=\"tr-res {0}\">{1}<span><b>{2}</b> выбывает. {3}</span>", [(bad ? 'good' : 'bad'), UI.avImg(d.out.av), esc(d.out.name), (bad ? _t("Это предатель!") : _t("Это не предатель. Роль: {0}.", [esc(roleOf(d.role).name.toLowerCase())]))]) + "</p>";
    } else {
      res = '<p class="tr-res">' + ({ none: _t("Никто не проголосовал — никто не выбывает."), tie: _t("Голоса разделились поровну — никто не выбывает."), skip: _t("Большинство решило пропустить — никто не выбывает.") })[d.why] + '</p>';
    }
    return "<h2 class=\"tr-h\">" + _t("Кто за кого голосовал") + "</h2>" + (rows.length ? '<ol class="tr-votes">' + rows.join('') + '</ol>' : '') + res;
  }
  function updateTGame(v) {
    var root = UI.$('.tr-game');
    root.setAttribute('data-ph', v.phase);
    var ph = T_PH[v.phase] || ['day', ''];
    UI.patch(UI.$('#tPhase'), trImg(ph[0], 'tr-pi') + '<span><b>' + ph[1] + (v.phase === 'day' || v.phase === 'night' ? ' ' + v.day : '') + '</b><small>' + esc(v.title) + '</small></span>');
    UI.$('#tClock').hidden = v.left == null || !!v.winner;
    var stage = '', inGame = v.players.filter(function (p) { return p.inGame; });
    var aliveN = inGame.filter(function (p) { return p.alive; }).length;
    switch (v.phase) {
      case 'roles': {
        var k = v.cfg.traitors, n = v.counts.total;
        stage = "<h2 class=\"tr-h\">" + _t("Посмотрите свою роль на телефоне") + "</h2><p class=\"tr-p\">" + _t("Никому её не показывайте! Среди вас:") + "</p><ul class=\"tr-roles\"><li>" + trImg('traitor') + "<b>" + k + "</b><span>" + (k > 1 ? _t("предателя") : _t("предатель")) + "</span></li><li>" + _t("{0}<b>1</b><span>медик</span>", [trImg('medic')]) + "</li><li>" + _t("{0}<b>1</b><span>шериф</span>", [trImg('sheriff')]) + "</li><li>" + trImg('civ') + "<b>" + Math.max(0, n - k - 2) + "</b><span>" + UI.plural(Math.max(0, n - k - 2), 'мирный житель', 'мирных жителя', 'мирных жителей') + "</span></li></ul><p class=\"tr-p small\">" + _t("Мирные побеждают, если вычислят всех предателей. Предатель — если останется один на один с последним игроком.") + "</p>";
        break;
      }
      case 'day': {
        var top = v.players.filter(function (p) { return p.inGame; }).slice().sort(function (a, b) { return b.coins - a.coins; }).slice(0, 5);
        stage = "<h2 class=\"tr-h\">" + _t("Отвечайте на вопросы") + "</h2><p class=\"tr-p\">" + _t("На телефоне поле 1–50: чем больше номер, тем труднее вопрос. Верно — номер × 10 монет, ошибка — минус половина. За день можно открыть {0} {1}.", [v.cfg.perDay, UI.plural(v.cfg.perDay, 'вопрос', 'вопроса', 'вопросов')]) + "</p><p class=\"tr-tip\">" + _t("{0}<span>3 верных ответа за день — улика: кто точно не предатель</span>", [trImg('clue', 'tr-ti')]) + "</p><h3 class=\"tr-h3\">" + _t("Больше всех монет") + "</h3><ol class=\"tr-rich\">" + top.map(function (p) {
            return '<li>' + FB.Club.avatar(p) + '<span>' + FB.Club.nick(p) + '</span><b>' + trImg('coin', 'tr-ci') + p.coins + '</b></li>';
          }).join('') + "</ol>";
        break;
      }
      case 'night':
        stage = "<h2 class=\"tr-h\">" + _t("Город засыпает…") + "</h2><p class=\"tr-p\">" + _t("Предатель выбирает, кого выбить. Медик — кого вылечить. Шериф — кого проверить. Мирные отмечают, кого подозревают.") + "</p><div class=\"tr-done\">" + _t("<b>{0}</b><span>из {1} сделали выбор</span>", [v.doneN, v.need]) + "</div>";
        break;
      case 'morning':
        stage = "<h2 class=\"tr-h\">" + _t("Что случилось ночью") + "</h2><ol class=\"tr-newsl\">" + tNews(v.news) + "</ol>" + tWinner(v) + (v.winner ? '' : _t("<p class=\"tr-p\">Обсудите, кто предатель. Потом — голосование.</p>"));
        break;
      case 'vote':
        stage = "<h2 class=\"tr-h\">" + _t("Кого выгоняем?") + "</h2><p class=\"tr-p\">" + _t("Голосуйте на телефонах. У кого больше всех голосов — выбывает. Ничья — никто не выбывает.") + "</p><div class=\"tr-done\">" + _t("<b>{0}</b><span>из {1} проголосовали</span>", [v.doneN, v.need]) + "</div>" + (v.news.length ? '<ol class="tr-newsl small">' + tNews(v.news) + '</ol>' : '');
        break;
      case 'verdict':
        stage = tVerdict(v) + tWinner(v);
        break;
    }
    UI.patch(UI.$('#tStage'), stage);
    UI.patch(UI.$('#tPeople'), "<p class=\"tr-alive\">" + _t("В игре: <b>{0}</b> из {1}", [aliveN, inGame.length]) + "</p><ul class=\"tr-grid\">" + inGame.map(function (p) {
      var st = '';
      if (!p.alive) st = '<span class="tr-st out">' + trImg(roleOf(p.out.role).img, 'tr-si') + esc(roleOf(p.out.role).name) + '</span>';
      else if (v.phase === 'day') {
        var dots = '';
        for (var i = 0; i < v.cfg.perDay; i++) dots += '<i class="' + (i < p.dayN ? 'on' : '') + '"></i>';
        st = _t("<span class=\"tr-dots\" aria-label=\"Ответил на {0} из {1}\">{2}</span>", [p.dayN, v.cfg.perDay, dots]);
      } else if (v.phase === 'night' || v.phase === 'vote') st = '<span class="tr-st' + (p.done ? ' done' : '') + '">' + (p.done ? _t("✓ готово") : (v.phase === 'night' ? _t("думает…") : _t("голосует…"))) + '</span>';
      return '<li class="' + (p.alive ? '' : 'dead ') + (p.on ? '' : 'off') + '">' + FB.Club.avatar(p) + (p.alive ? '' : trImg('ghost', 'tr-gh')) +
        '<b>' + FB.Club.nick(p) + '</b>' + st + '</li>';
    }).join('') + "</ul>");
    var ctl = '';
    if (v.winner) ctl = _t("<button class=\"btn kh-next btn-lg\" type=\"button\" data-t=\"next\">Итоги игры</button>");
    else switch (v.phase) {
      case 'roles': ctl = _t("<button class=\"btn kh-next btn-lg\" type=\"button\" data-t=\"next\">Начать день 1</button>"); break;
      case 'day': ctl = _t("<button class=\"btn kh-skip\" type=\"button\" data-t=\"addtime\">+30 секунд</button><button class=\"btn kh-next btn-lg\" type=\"button\" data-t=\"next\">Наступает ночь</button>"); break;
      case 'night': ctl = _t("<button class=\"btn kh-skip\" type=\"button\" data-t=\"addtime\">+30 секунд</button><button class=\"btn kh-next btn-lg\" type=\"button\" data-t=\"next\">Наступает утро</button>"); break;
      case 'morning': ctl = _t("<button class=\"btn kh-next btn-lg\" type=\"button\" data-t=\"next\">Голосование</button>"); break;
      case 'vote': ctl = _t("<button class=\"btn kh-skip\" type=\"button\" data-t=\"addtime\">+30 секунд</button><button class=\"btn kh-next btn-lg\" type=\"button\" data-t=\"next\">Подвести итоги</button>"); break;
      case 'verdict': ctl = "<button class=\"btn kh-next btn-lg\" type=\"button\" data-t=\"next\">" + _t("Начать день {0}", [(v.day + 1)]) + "</button>"; break;
    }
    UI.patch(UI.$('#tCtl'), ctl);
  }
  function tFrame() {
    if (!s || !s.until || ['day', 'night', 'vote'].indexOf(s.phase) < 0) return;
    var el = document.getElementById('tTimer');
    if (!el) return;
    var t = fmtClock(s.until - Date.now());
    if (el.textContent !== t) el.textContent = t;
    var c = document.getElementById('tClock');
    if (c) c.classList.toggle('low', s.until - Date.now() <= 10000);
  }
  function buildTEnd(v) {
    var P = v.players.filter(function (p) { return p.inGame; }).sort(function (a, b) { return b.coins - a.coins; });
    var town = v.winner === 'town';
    var title = v.winner ? (town ? _t("Мирные жители победили!") : (v.cfg.traitors > 1 ? _t("Предатели победили!") : _t("Предатель победил!"))) : _t("Игра окончена");
    var pod = [P[1], P[0], P[2]].map(function (p, k) {
      if (!p) return '<div class="kp empty"></div>';
      var place = [2, 1, 3][k];
      return "<div class=\"kp kp" + place + "\">" + FB.Club.avatar(p, 'av kp-av') + "<span class=\"kp-name\">" + FB.Club.nick(p) + "</span><span class=\"kp-score\">" + trImg('coin', 'tr-ci') + p.coins + "</span><div class=\"kp-bar\">" + _t("<img src=\"img/ui/medal{0}.webp\" alt=\"{1} место\">", [place, place]) + "</div></div>";
    }).join('');
    var roles = FB.Traitor.ORDER.map(function (r) {
      var ps = P.filter(function (p) { return p.role === r; });
      if (!ps.length) return '';
      return '<div class="tr-rg r-' + r + '">' + trImg(roleOf(r).img, 'tr-rgi') + '<span><small>' + esc(ps.length > 1 && roleOf(r).many ? roleOf(r).many : roleOf(r).name) + '</small>' +
        ps.map(function (p) { return '<b class="' + (p.alive ? '' : 'dead') + '">' + FB.Club.avatar(p) + FB.Club.nick(p) + '</b>'; }).join('') + '</span></div>';
    }).join('');
    var sus = v.sus ? "<p class=\"tr-sus\">" + _t("Больше всех подозревали: <b>{0}</b> ({1} {2}) — {3}", [esc(v.sus.p.name), v.sus.n, UI.plural(v.sus.n, 'раз', 'раза', 'раз'), (v.sus.role === 'traitor' ? _t("и не зря, это предатель!") : _t("а это {0}.", [esc(roleOf(v.sus.role).name.toLowerCase())]))]) + "</p>" : '';
    UI.screen('t-end',
      "<div class=\"kh kh-end tr tr-end\" data-win=\"" + (v.winner || 'none') + "\">" + tools(v) + "<h1 class=\"kh-end-title tr-end-title\">" + trImg(v.winner ? (town ? 'civ' : 'traitor') : 'ghost', 'tr-endi') + "<span>" + title + "</span></h1>" + (v.winner ? "<p class=\"tr-bonus\">" + _t("Победившая сторона получает +{0} монет", [FB.Traitor.WIN_BONUS]) + "</p>" : '') + "<div class=\"tr-rgs\">" + roles + "</div>" + sus + "<div class=\"kh-end-row\"><div class=\"kh-end-left\"><div class=\"kh-podium\">" + pod + "</div>" + (P.length > 3 ? '<ol class="kh-rest" start="4">' + P.slice(3, 13).map(function (p) { return '<li>' + FB.Club.avatar(p) + '<span>' + FB.Club.nick(p) + '</span><b>' + p.coins + '</b></li>'; }).join('') + '</ol>' : '') + "</div><div class=\"win-video\" id=\"winVideo\"></div></div><div class=\"win-actions\"><button class=\"btn bz-primary btn-lg\" type=\"button\" id=\"againBtn\">" + _t("Играть ещё раз") + "</button><button class=\"btn bz-secondary\" type=\"button\" id=\"newBtn\">" + _t("Новая игра") + "</button><button class=\"btn bz-secondary\" type=\"button\" id=\"homeBtn\">" + _t("На главную") + "</button></div></div>");
    bindTop(UI.$('.kh .bz-tools'));
    UI.winVideo(UI.$('#winVideo'), s.cfg.winVideo);
    UI.$('#againBtn').addEventListener('click', function () { H.act({ type: 'restart' }); });
    UI.$('#newBtn').addEventListener('click', function () { H.clearSave(); closePlayers(); s = null; H.stop(); UI.setup(); });
    UI.$('#homeBtn').addEventListener('click', function () { H.clearSave(); closePlayers(); s = null; H.stop(); UI.home(); });
  }
})(window);

/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Удача (FB.Luck) — только для главного админа.
   У каждого игрока Kahoot/Blooket есть множитель удачи (по умолчанию ×1). Он меняет шансы:
   Blooket — какая рыба клюнет и сколько она весит, что лежит в сундуках, сколько процентов украсть;
   Kahoot — кому из ответивших верно достанется бонус и какой (хороший или плохой).
   На ответы и очки за скорость удача не влияет. Игроки свои множители не видят.
   Менять удачу можно с компьютера организатора (клавиша L) или с телефона главного админа (кнопка 🍀):
   команды с телефона подписаны ключом главного админа, компьютер проверяет подпись. */
(function (root) {
  'use strict';
  var FB = root.FB = root.FB || {};
  var L = {};
  L.LEVELS = [0.01, 0.1, 0.5, 1, 2, 10, 100, 1000];
  L.label = function (l) { return '×' + l; };
  function rand() { return (FB.Engine && FB.Engine.random) ? FB.Engine.random() : Math.random(); }
  function norm(l) { l = Number(l); return L.LEVELS.indexOf(l) >= 0 ? l : 1; }

  L.of = function (s, pid) { return s && s.luck && s.luck[pid] != null ? norm(s.luck[pid]) : 1; };
  L.set = function (s, pid, l) {
    if (!s || !s.players || !Object.hasOwn(s.players,pid) || L.frozen(s,pid)) return false;
    s.luck = s.luck || {};
    l = norm(l);
    if (l === 1) delete s.luck[pid]; else s.luck[pid] = l;
    return true;
  };
  L.all = function (s, l, except) {
    Object.keys((s && s.players) || {}).forEach(function (id) { if (id !== except) L.set(s, id, l); });
  };
  L.roster = function (s, G) {
    var list = Object.keys((s && s.players) || {}).map(function (id) {
      var p = s.players[id], t = p.tid && s.squads && s.squads[p.tid], inf = G && G.adminInfo ? G.adminInfo(s, id) : null;
      return { id: id, name: p.name, av: p.av, l: L.of(s, id), on: p.online !== false, team: t ? t.name : '',
        sc: inf ? inf.score : (p.score | 0), sh: !!(s.shield && s.shield[id]), mon: (s.monster && s.monster[id]) | 0, lock: L.locked(s,id), owner:L.owner(s,id), frozen:L.frozen(s,id), shared:shared(s,id) };
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    var g = G && G.adminInfo ? G.adminInfo(s, null) : null;
    return { list: list, denied: s.denied||{}, fish: !!(g && g.fish), unit: g ? g.unit : '' };
  };

  const rights = ['luck','pts','shield','monster','mass'];
  L.owner = (s,id) => !!id && s.owners?.[id]===true;
  L.locked = (s,id) => !!s?.lockBy?.[id];
  L.frozen = (s,id) => !!s?.frozen?.[id];
  L.can = (s,id,actor) => actor==='main'||(actor==='super'&&!L.owner(s,id)&&!L.locked(s,id));
  function shared(s,id){
    const tid=s.players[id]?.tid;
    return !!tid && Object.values(s.players).some(p=>p.tid===tid&&(L.owner(s,p.id)||L.locked(s,p.id)));
  }
  L.newRound = function(s){
    for(const k of ['denied','luck','lockBy','frozen','monster','shield','luckN','luckAdm'])delete s[k];
    Object.values(s.players).forEach(p=>{if(p.baseLuck)L.set(s,p.id,p.baseLuck)});
  };
  L.forget = function(s,id){
    for(const k of ['owners','luck','lockBy','frozen','monster','shield','luckAdm'])if(s[k])delete s[k][id];
  };
  L.cmd = function(s,G,actor,a,id,l,me,now){
    if(!s?.players || s.phase==='end' || !['main','super'].includes(actor))return false;
    const main=actor==='main', ids=Object.keys(s.players), exists=x=>ids.includes(x);
    const denied=k=>!main && s.denied?.[k]===true;
    if(a==='allow'){
      if(!main||![0,1].includes(l)||!rights.concat('all').includes(id))return false;
      s.denied=s.denied||{};
      for(const key of id==='all'?rights:[id])s.denied[key]=!l;
      return true;
    }
    if(a==='freeze'||a==='guard'||a==='unlock'){
      if(!main||!exists(id)||![0,1].includes(l))return false;
      const k=a==='freeze'?'frozen':'lockBy';
      s[k]=s[k]||{};
      if(l&&a!=='unlock')s[k][id]=1;else delete s[k][id];
      return true;
    }
    const mass=['all','quick','reset'].includes(a);
    const luck=['set','all','quick','reset'].includes(a);
    if(!luck&&!['pts','shield','monster'].includes(a))return false;
    if(denied(luck?'luck':a)||mass&&denied('mass')||a==='reset'&&(denied('shield')||s.game==='fish'&&denied('monster')))return 'denied';
    if((a==='all'||a==='set')&&!L.LEVELS.includes(l))return false;
    const can=pid=>L.can(s,pid,actor)&&(!luck||!L.frozen(s,pid));
    function mark(pid){if(main){s.lockBy=s.lockBy||{};s.lockBy[pid]=1}}
    if(mass){
      if(a==='quick'&&(!exists(me)||!can(me)))return 'lock';
      const targets=ids.filter(can);
      if(!targets.length)return 'lock';
      for(const pid of targets){
        L.set(s,pid,a==='quick'?(me===pid?1000:0.1):a==='reset'?1:l);
        if(a==='reset'){
          if(s.shield)delete s.shield[pid];
          if(s.monster)delete s.monster[pid];
        }else mark(pid);
      }
      return true;
    }
    if(!exists(id))return false;
    if(!can(id)||a==='pts'&&!main&&shared(s,id))return 'lock';
    if(a==='pts'&&![-1,0,100,1000].includes(l)||a==='shield'&&![0,1].includes(l)||a==='monster'&&l!==1)return false;
    const applied=a==='set'?L.set(s,id,l):G?.admin?.(s,id,a,l,now||Date.now());
    if(applied)mark(id);
    return !!applied;
  };
  L.feedback = function(code){
    if(code==='lock')return tr("Игрок защищён или удача заморожена");
    if(code==='denied')return tr("Владелец отключил эту функцию на матч");
    return tr("Команда недоступна");
  };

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

  /* ---------- окно «Удача» (компьютер и телефон главного админа) ---------- */
  var box = null, opts = null;
  function esc(t) { return FB.UI ? FB.UI.esc(t) : String(t); }
  function tr(t, a) { return root._t ? root._t(t, a) : t; }
  function body(d) {
    if (!d) return '<p class="luck-wait">' + tr("Загружаем игроков…") + '</p>';
    if (d.err) return '<p class="luck-err">' + esc(d.err) + '</p>';
    var list = d.list || [];
    const me=opts.me, main=!!opts.main, unit=d.unit?' '+esc(d.unit):'';
    const labels={luck:tr('Удача'),pts:tr('Очки'),shield:tr('Щит'),monster:tr('Монстр'),mass:tr('Для всех')};
    const blocked=k=>d.denied?.[k]===true, ok=k=>main||!blocked(k);
    function btn(a,id,l,t,cls='',off=false) {
      return '<button type="button" class="'+cls+'" data-a="'+a+'" data-id="'+esc(id)+'" data-l="'+l+'"'+(off?' disabled':'')+'>'+t+'</button>';
    }
    function seg(id,cur,off){
      return '<div class="seg luck-seg">'+L.LEVELS.map(l=>btn(id==='*'?'all':'set',id,l,L.label(l),l===cur?'on':'',off)).join('')+'</div>';
    }
    const keys=rights.filter(k=>k!=='monster'||d.fish), full=keys.every(k=>!blocked(k));
    const controls=main?'<section class="luck-policy"><b>'+tr('Права других админов')+'</b><small>'+tr('Только в этом матче. Нажми, чтобы переключить.')+'</small><div class="luck-acts">'+
      keys.map(k=>btn('allow',k,blocked(k)?1:0,(blocked(k)?'− ':'✓ ')+labels[k],blocked(k)?'off':'on')).join('')+
      btn('allow','all',0,tr('Отключить всё'),'luck-x',keys.every(blocked))+btn('allow','all',1,tr('Вернуть всё'),'',full)+'</div></section>':
      full?'':'<div class="luck-policy">'+tr('Отключено на матч')+' · '+keys.filter(blocked).map(k=>labels[k]).join(', ')+'</div>';
    if(!list.length)return controls+'<p class="luck-wait">'+tr("Пока нет игроков")+'</p>';
    const mine=list.find(r=>r.id===me);
    const mass=ok('mass')&&ok('luck')?'<div class="luck-row luck-all"><b>'+tr('Всем доступным игрокам')+'</b>'+seg('*',null,false)+
      '<div class="luck-acts">'+(mine?btn('quick','',0,tr("Мне ×1000, остальным ×0.1"),'',mine.frozen||!main&&(mine.owner||mine.lock)):'')+
      (ok('shield')&&(!d.fish||ok('monster'))?btn('reset','',0,tr('Сбросить удачу и эффекты'),'luck-x'):'')+'</div></div>':'';
    return controls+mass+list.map(r=>{
      const off=!main&&(r.owner||r.lock);
      let actions='';
      if(!off){
        if(ok('pts')&&(main||!r.shared))actions+=btn('pts',r.id,100,'+100')+btn('pts',r.id,1000,'+1000')+btn('pts',r.id,-1,'−50%')+btn('pts',r.id,0,tr('Обнулить'));
        if(ok('shield'))actions+=btn('shield',r.id,r.sh?0:1,r.sh?tr('Снять щит'):tr('🛡 Щит'),r.sh?'on':'');
        if(d.fish&&ok('monster'))actions+=btn('monster',r.id,1,tr('🐉 Монстр'),'',r.mon>=5);
        if(main){
          actions+=btn('freeze',r.id,r.frozen?0:1,r.frozen?tr('Разморозить'):tr('Заморозить удачу'),r.frozen?'frost':'');
          if(!r.owner)actions+=btn('guard',r.id,r.lock?0:1,r.lock?tr('Снять защиту'):tr('Защитить игрока'),r.lock?'on':'');
        }
      }
      return '<div data-search="'+esc(r.name+' '+r.team)+'" class="luck-row'+(r.id===me?' is-me':'')+(off?' is-locked':'')+'"><b>'+FB.UI.avImg(r.av)+esc(r.name)+(r.id===me?' '+tr('(ты)'):'')+
        (r.team?' <small>'+esc(r.team)+'</small>':'')+(r.on?'':' <small>'+tr('не в сети')+'</small>')+
        ' <span class="luck-sc">'+(r.sc|0)+unit+'</span>'+(r.sh?' 🛡':'')+(r.mon?' 🐉×'+r.mon:'')+
        (r.owner||r.lock?' <span class="luck-tag luck-lock">'+(r.owner?tr('Главный админ'):tr('Защита'))+'</span>':'')+
        (r.frozen?' <span class="luck-tag frost">❄ '+L.label(r.l)+'</span>':'')+'</b>'+
        (off||!ok('luck')||r.frozen?'':seg(r.id,r.l,false))+
        (actions?'<div class="luck-acts">'+actions+'</div>':'')+'</div>';
    }).join('');
  }
  /* o: { me, main, cmd(a, id, l) } ; d: { list, fish, unit } | null | { err } */
  L.open = function (o, list) {
    L.close();
    opts = o;
    box = document.createElement('div');
    box.className = 'modal-wrap luck-wrap';
    box.innerHTML = '<div class="modal luck-modal" role="dialog" aria-modal="true" aria-label="' + tr("Управление игрой") + '"><h2>' + tr("🍀 Управление игрой") +
      '</h2><p class="luck-note">' + tr("Удача меняет шансы на рыбу, сундуки и бонусы. Щит защищает от краж и бонусов соперников. «Монстр» — следующий улов будет мифическим монстром. Игроки этого не видят.") +
      (o.main ? ' '+tr('Ваши изменения защищают игрока от других админов. Заморозка фиксирует удачу даже при сбросе.') : '') + '</p><div class="luck-body" id="luckBody">' + body(list) +
      '</div><div class="modal-actions"><button type="button" class="btn btn-ghost-dark" data-close="1">' + tr("Закрыть") + '</button></div></div>';
    const find=document.createElement('input');
    find.type='search';find.className='luck-find';find.placeholder=tr('Найти игрока или команду');
    find.setAttribute('aria-label',find.placeholder);
    box.querySelector('#luckBody').before(find);
    find.addEventListener('input',()=>{filterRows();box.querySelector('#luckBody').scrollTop=0});
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target.closest('[data-close]')) { L.close(); return; }
      var b = e.target.closest('[data-a]');
      if (!b || b.disabled) return;
      var a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), l = Number(b.getAttribute('data-l'));
      if(a==='reset'||a==='pts'&&l===0){
        const panel=box;
        FB.UI.confirm(a==='reset'?tr('Сбросить удачу, щиты и монстров у доступных игроков?'):tr('Обнулить счёт?'),tr('Подтвердить')).then(yes=>{
          if(yes&&box===panel)opts.cmd(a,id,l);
        });
      }else opts.cmd(a, id === '*' ? '' : id, l);
    });
    document.addEventListener('keydown', onEsc, true);
  };
  function filterRows(){
    const q=FB.UI.norm(box.querySelector('.luck-find').value.trim());
    box.querySelectorAll('[data-search]').forEach(el=>{el.hidden=!FB.UI.norm(el.dataset.search).includes(q)});
    box.querySelectorAll('.luck-all,.luck-policy').forEach(el=>{el.hidden=!!q});
  }
  function onEsc(e) { if (e.key === 'Escape' && box && !box.nextElementSibling?.classList.contains('modal-wrap')) { e.stopPropagation(); L.close(); } }
  L.update = function (list) {
    if (!box) return;
    var b = box.querySelector('#luckBody'), y = b.scrollTop;
    const html=body(list);
    if(b._rendered===html)return;
    b._rendered=html;b.innerHTML=html;filterRows();b.scrollTop=y;
  };
  L.isOpen = function () { return !!box; };
  L.close = function () {
    if (box) { box.remove(); box = null; }
    opts = null;
    if (typeof document !== 'undefined') document.removeEventListener('keydown', onEsc, true);
  };

  FB.Luck = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

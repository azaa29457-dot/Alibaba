/* TUR TUR — итоги и карточки наград. Все места и очки приходят из движка. */
(function(F){
  'use strict';
  const U=F.UI,E=F.Engine,C=F.Club,esc=U.esc,A=F.Awards={};
  const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const fmt=n=>Number(n).toLocaleString('ru-RU');
  const delta=d=>d>0?'+'+fmt(d):d<0?'−'+fmt(-d):'±0';
  const unit=game=>game==='fish'?_t('кг'):game==='gold'?_t('золота'):game==='hack'?_t('крипты'):_t('очк.');
  const art=(id,cls)=>'<img alt="" class="'+cls+'" src="img/festival/'+id+'.webp">';
  const trophy='<svg aria-hidden="true" class="aw-cup" viewBox="0 0 160 148">'+
    '<defs><linearGradient id="cupGold"><stop stop-color="#ff9221"/><stop offset=".24" stop-color="#fff5a3"/><stop offset=".58" stop-color="#ffcf34"/><stop offset=".91" stop-color="#f98c16"/><stop offset="1" stop-color="#fff686"/></linearGradient></defs>'+
    '<g stroke="#8d4614" stroke-width="4" stroke-linejoin="round" fill="url(#cupGold)"><path d="M45 28H7Q4 81 61 83L53 70Q25 67 21 41H45ZM115 28H153Q156 81 99 83L107 70Q135 67 139 41H115Z"/>'+
    '<path d="M68 84H92L88 103Q91 114 112 117V127H48V117Q69 114 72 103Z"/><path d="M34 19H126Q123 89 80 98Q37 89 34 19"/><rect x="29" y="10" width="102" height="14" rx="7"/>'+
    '<path d="M43 122H117L124 141H36Z" fill="#342257"/><rect x="57" y="126" width="46" height="10" rx="3" fill="#ffc944" stroke="none"/></g>'+
    '<path d="M80 33L87 49L105 51L91 64L95 81L80 72L65 81L69 64L55 51L73 49Z" fill="#c96809" stroke="#fff7ac" stroke-width="2"/><path d="M45 22L48 33L61 37L48 40L45 53L42 40L30 37L42 33Z" fill="white"/></svg>';
  const crown='<svg class="aw-crown" viewBox="0 0 76 43" aria-hidden="true"><path d="M9 35L4 10L24 22L38 4L52 22L72 10L67 35Z" fill="#ffcf30" stroke="#fff59a" stroke-width="3"/><path d="M10 39H66" stroke="#ffae23" stroke-width="6"/><circle cx="38" cy="24" r="5" fill="#ed475e"/></svg>';
  function ranked(v){
    if(!v.game)return E.ranking(v.teams).map(x=>({...x.t,place:x.place,id:x.i,team:true,mem:v.players.filter(p=>p.team===x.i)}));
    return v.teams||v.players;
  }
  function faces(p){
    if(!p.team)return C.avatar(p,'av');
    return '<span class="aw-faces">'+p.mem.slice(0,3).map(m=>C.avatar(m,'av')).join('')+'</span>';
  }
  function label(p){return p.team?esc(p.name):C.nick(p)}
  function accuracy(p){
    return p.answered?Math.round(100*p.correct/p.answered)+'%':'—';
  }
  function board(v,list){
    return '<ol class="aw-list">'+list.map(p=>'<li style="--team:'+(p.color||'var(--edge)')+'"><strong>'+p.place+'</strong>'+faces(p)+
      '<div>'+label(p)+(p.team&&p.mem.length?'<small>'+p.mem.map(m=>esc(m.name)).join(' · ')+'</small>':'')+'</div>'+
      (!v.game?'<small>'+accuracy(p)+'</small>':'')+'<b>'+fmt(p.score)+' '+unit(v.game)+'</b></li>').join('')+'</ol>';
  }
  function pedestals(v,list){
    const podium=list.slice(0,3), ranks=Array.from(new Set(podium.map(p=>p.place))).reverse();
    const positions=podium.length===3?[1,0,2]:podium.length===2?[1,0]:[0];
    return '<div class="aw-podium">'+positions.filter(i=>podium[i]).map(i=>{
      const p=podium[i],delay=.35+ranks.indexOf(p.place)*1.03;
      return '<article class="aw-step aw-p'+p.place+'" style="--delay:'+delay+'s">'+
        '<div class="aw-face">'+(p.place===1?crown:'')+faces(p)+'</div><div class="aw-name">'+label(p)+'</div>'+
        '<b class="aw-total">'+fmt(p.score)+' '+unit(v.game)+'</b><div class="aw-base"><b>'+p.place+'</b></div></article>';
    }).join('')+'</div>';
  }
  function lanes(v,list){
    const limit=Math.max(1,...list.map(x=>Math.abs(x.score)));
    return '<div class="aw-lanes">'+list.map((p,i)=>'<article style="--team:'+p.color+';--amount:'+Math.round(100*Math.abs(p.score)/limit)+'%;--delay:'+(.25+.2*(list.length-i))+'s">'+
      '<strong>'+p.place+'</strong><div class="aw-lane-name">'+label(p)+'<small>'+_t('Верных ответов: {0} из {1}',[p.correct,p.answered])+'</small></div>'+
      '<div class="aw-meter"><i class="'+(p.score<0?'negative':'')+'"></i></div><b>'+fmt(p.score)+'</b></article>').join('')+'</div>';
  }
  A.host=function(v,tools){
    const rows=ranked(v),first=rows.filter(p=>p.place===1),bk=!!v.game;
    const title=first.length>1?_t('Ничья на первом месте!'):first.length?(first[0].team?_t('Победила команда «{0}»!',[esc(first[0].name)]):_t('Победитель: {0}!',[esc(first[0].name)])):_t('Игра окончена');
    const mode=bk?F.Blooket.GAMES[v.game].name:'Baamboozle';
    const btn=(id,txt)=>'<button type="button" data-aw="'+id+'">'+esc(txt)+'</button>';
    const reveal=rows.length? (bk ? .35+1.03*(new Set(rows.slice(0,3).map(p=>p.place)).size-1):.32+.2*rows.length) : 0;
    return '<main class="awards '+(bk?'aw-bk':'aw-bz')+'" data-game="'+(v.game||'board')+'" data-delay="'+reveal+'" style="--show:'+reveal+'s">'+tools+
      '<header><span>'+esc(mode)+'</span><small>'+esc(v.title)+'</small></header>'+
      '<section data-stage="podium"><div class="aw-beams"></div>'+
      (bk?'<div class="aw-icon">'+art(({fish:'blue',gold:'open',hack:'server'})[v.game],'')+'</div>':trophy)+
      '<div class="aw-announcement"><div>'+_t('Итоги игры')+'</div><h1>'+title+'</h1></div>'+
      (bk?(first.length>3?board(v,first):pedestals(v,rows)):lanes(v,rows))+'</section>'+
      '<section data-stage="table" hidden><h2>'+_t('Все места')+'</h2>'+board(v,rows)+'</section>'+
      '<section data-stage="video" hidden><div id="winVideo" class="win-video"></div></section>'+
      '<footer>'+btn('again',_t('Играть ещё раз'))+btn('table',_t('Все места'))+btn('podium',_t('Итоги игры'))+
      btn('video',_t('Видео победы'))+btn('new',_t('Новая игра'))+btn('home',_t('На главную'))+'</footer></main>';
  };
  let timers=[];
  A.stop=()=>{timers.forEach(clearTimeout);timers=[]};
  A.bind=function(root,custom,actions){
    A.stop();
    const stage=key=>root.querySelector('[data-stage="'+key+'"]');
    function select(key){
      for(const k of ['podium','table','video']){
        stage(k).hidden=k!==key;
        root.querySelector('[data-aw="'+k+'"]').hidden=k===key;
      }
      const video=stage('video').querySelector('#winVideo');
      if(key==='video')U.winVideo(video,custom);
      else if(video.firstChild){video.replaceChildren();video.className='win-video'}
    }
    select('podium');
    root.querySelector('footer').addEventListener('click',ev=>{
      const key=ev.target.closest('[data-aw]')?.dataset.aw;
      if(!key)return;
      A.stop();root.classList.add('settled');
      if(actions[key])actions[key]();else select(key);
    });
    function later(ms,fn){timers.push(setTimeout(()=>{if(root.isConnected&&!stage('podium').hidden)fn()},ms))}
    const delay=reduced()?0:1000*Number(root.dataset.delay);
    if(delay>0){
      const beats=new Set(Array.from(root.querySelectorAll('.aw-step')).map(n=>parseFloat(n.style.getPropertyValue('--delay'))));
      if(!beats.size)F.FX.play('open');
      beats.forEach(d=>{if(d*1000<delay-10)later(1000*d,()=>F.FX.play('reveal'))});
    }
    if(root.querySelector('.aw-list li'))later(delay,()=>{
      F.FX.play('win');
      if(!reduced())F.FX.confetti({count:210,rain:true});
    });
  };

  A.personal=function(v,m){
    const bk=!!v.game,rows=ranked(v),team=!bk||!!v.tm;
    const id=bk?(team?m.tid:m.id):m.team;
    const row=rows.find(p=>p.id===id);
    const place=row?.place,tied=place===1&&rows.filter(p=>p.place===1).length>1;
    const title=!row?_t('Игра окончена'):tied?_t('Ничья на первом месте!'):place===1?(team?_t('Твоя команда победила!'):_t('Первое место!')):team?_t('Твоя команда на {0}-м месте',[place]):_t('Ты на {0}-м месте',[place]);
    const right=bk?m.right:row?.correct, total=bk?m.right+m.wrong:row?.answered;
    return '<div class="aw-personal"><div class="aw-medal">'+(place===1?crown:'')+C.avatar(m,'av')+(place?'<b>№ '+place+'</b>':'')+'</div>'+
      '<h2>'+title+'</h2>'+(row?'<div class="aw-stats"><strong>'+fmt(row.score)+' '+unit(v.game)+'</strong>'+
        (team?'<b>'+esc(row.name)+'</b>':'')+(bk&&team?'<small>'+_t('Твой вклад: {0} {1}',[fmt(m.mine),unit(v.game)])+'</small>':'')+
        '<small>'+_t('Верных ответов: {0} из {1}',[right,total])+(total?' · '+Math.round(100*right/total)+'%':'')+'</small></div>':'')+
      '<details><summary>'+_t('Все места')+'</summary>'+board(v,rows)+'</details>'+
      (place===1?'<details><summary>'+_t('Видео победы')+'</summary><div class="win-video ph-win-video" id="phWinVideo"></div></details>':'')+
      '<p>'+_t('Организатор может начать новую игру — не закрывай страницу.')+'</p><button class="btn btn-ghost" type="button" data-leave="1">'+_t('Выйти')+'</button></div>';
  };
  A.change=function(v){
    const e=v.cur.effect;
    if(!e)return '';
    return '<div class="aw-changes" role="status">'+v.teams.map((team,i)=>{
      if(!e.delta[i]&&i!==v.turn&&i!==e.target)return '';
      return '<div style="--team:'+team.color+'"><span>'+esc(team.name)+'</span><s>'+fmt(e.before[i])+'</s><b>→ '+fmt(e.after[i])+'</b><em class="'+(e.delta[i]<0?'down':e.delta[i]>0?'up':'')+'">'+delta(e.delta[i])+'</em></div>';
    }).join('')+'</div>';
  };
  A.powerTitle=function(v){
    const {power:p,effect}=v.cur;
    const target=v.teams[effect?.target],who=target?' · '+target.name:'';
    const titles={
      star:_t('Двойные очки и ещё 10!'),parcel:_t('Вам +30, остальным +10'),
      double:_t('Удвоение очков!'),jackpot:_t('Выигрыш +50!'),gift:_t('Подарок +{0}',[p.amt]),
      rocket:_t('На первое место!'),magnet:_t('Забрать {0} очков',[p.amt])+who,
      zap:_t('Соперники теряют по {0}',[p.amt]),swap:_t('Обмен очками')+who,
      heart:_t('Сопернику +{0}',[p.amt])+who,ghost:_t('Отдать {0} очков',[p.amt])+who,
      trap:_t('Без очков!'),boom:_t('Потеря 50 очков!'),croc:_t('Потеря {0} очков',[p.amt]),
      banana:_t('На последнее место!'),eraser:_t('Ваш счёт обнулён'),virus:_t('Все счета обнулены')
    };
    return titles[p.id]||E.powerSay(p.id,p.amt,'points');
  };
  A.video=function(box){
    const panel=box?.closest('details');
    if(!panel||panel.dataset.bound)return;
    panel.dataset.bound='1';
    panel.addEventListener('toggle',()=>{
      if(panel.open)U.winVideo(box);
      else {box.replaceChildren();box.className='win-video ph-win-video'}
    });
  };
})(window.FB);

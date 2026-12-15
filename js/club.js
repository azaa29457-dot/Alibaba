(function(F){
'use strict';
const U=F.UI,e=U.esc,A=F.Adm,E=F.Engine,K='tur.profiles.2';
const id=()=>F.Net.rid(16),clean=(v,n)=>E.cleanName(String(v||''),n);
const blank=()=>({id:id(),name:'',av:E.AVATARS[0],color:'',games:0,points:0,wins:0,history:[]});
let roster=U.store.get(K,null)||[blank()],me=roster[0],peers=new Map();
function save(){U.store.set(K,roster)}
roster.forEach(p=>{p.av=E.avatarId(p.av)});
function hue(c){return typeof c==='string'&&(c==='rainbow'||/^#[0-9a-f]{6}$/i.test(c))?c:''}
function face(c,cls='av'){return U.avImg(c.av,cls)}
function card(p){return peers.get(p.id)||{}}
function name(p,x=card(p)){
 if(p.team===true||p.mem)return e(p.name);
 const color=hue(x.color),rain=color==='rainbow'||(!color&&x.dev&&!x.plain);
 return '<span class="tc-nick">'+(x.dev?'<svg class="tc-hammer" viewBox="0 0 24 24" role="img" aria-label="Разработчик"><path fill="#ffd354" stroke="#421577" stroke-width="1.1" d="M2 19 13 8l3 3L5 22zM6 6l5-5 9 6 3 5-5 5z"/></svg>':'')+'<b class="'+(rain?'tt-inline':'')+'" style="'+(color&&!rain?'color:'+color+';text-shadow:0 1px 3px #182047':'')+'">'+e(p.name)+'</b></span>'
}
function sanitize(x){
 return {plain:x?.plain===true,color:hue(x?.color),dev:false}
}
const C=F.Club={
 current:()=>me,reset:()=>peers.clear(),nick:name,
 avatar:face,
 absorb(rows){for(let row of rows||[]){if(!Array.isArray(row)||typeof row[0]!=='string'||!row[1])continue;peers.set(row[0],{...sanitize(row[1]),dev:row[1].dev===true})}},
 async send(net,code,pid,nick,av){
   me.name=nick;if(!E.numberAv(av))me.av=av;save();
   const data={plain:me.plain===true,color:me.color};
   let proof;
   if(A.canManage()&&me.badge!==false){
    try{proof=await A.signMsg({k:'tur-badge',c:String(code),p:pid,a:nick,id:me.id,n:Date.now()})}catch{}
   }
   net.send({t:'tc',data,proof})
 },
 async host(s,pid,m,net,refresh){
   let p=s.players[pid];if(!p||Date.now()-(p.tcAt||0)<750)return;p.tcAt=Date.now();
   let d=sanitize(m.data),o=m.proof;
   if(o&&o.k==='tur-badge'&&o.c===String(s.code)&&o.p===pid&&o.a===p.name&&Math.abs(Date.now()-o.n)<180000){
     try{d.dev=await A.verifyMsg(o)}catch{}
   }
   if(s.players[pid]!==p||!s.players[pid])return;
   p.tc=d;peers.set(pid,d);net.broadcast({t:'tc-list',rows:[[pid,d]]});refresh()
 },
 sync(s,send){
   const rows=Object.values(s.players).filter(p=>p.tc).map(p=>[p.id,{...sanitize(p.tc),dev:p.tc.dev===true}]);C.absorb(rows);
   if(send)for(let i=0;i<rows.length;i+=5)send({t:'tc-list',rows:rows.slice(i,i+5)})
 },
 finish(v,pid){
   if(v.phase!=='end'||!v.id||me.history.includes(v.id))return;
   const p=v.players?.find(x=>x.id===pid);if(!p)return;
   const points=x=>Number(x.score??x.coins??v.teams?.[x.team]?.score??0)||0;
   const team=v.teams?.find(x=>x.id&&x.id===p.tid);
   const place=team?.place||p.place||(v.mode!=='blooket'&&v.teams?.[p.team]&&points(p)===Math.max(...v.teams.map(t=>t.score))?1:0);
   me.games++;me.points+=points(p);if(place===1)me.wins++;
   me.history=[v.id,...me.history].slice(0,100);
   save()
 }
};
const field=(s,body)=>'<label>'+s+body+'</label>',button=(k,s)=>'<button type="button" data-tc="'+k+'">'+s+'</button>';
function modal(){
 let d=document.querySelector('#turDialog');
 if(!d){d=document.createElement('dialog');d.id='turDialog';document.body.append(d);d.addEventListener('close',()=>{d.remove();if(document.querySelector('.home'))U.home()});d.showModal()}
 let item={...me}; if(E.monsterAv(item.av)&&!A.isAdmin()||E.numberAv(item.av))item.av=E.AVATARS[0];
 const stats=(n,t)=>'<div><strong>'+Number(n||0)+'</strong>'+t+'</div>';
 let html='<header><b class="tt-inline">TUR TUR</b>'+button('close','Закрыть')+'</header>';
  html+='<div class="tc-switch"><select id="tcSelect">'+roster.map((x,i)=>'<option value="'+i+'">'+e(x.name||'Игрок '+(i+1))+'</option>').join('')+'</select>'+button('new','+ Профиль')+'</div><article>'+stats(me.games,'Игр')+stats(me.points,'Очков')+stats(me.wins,'Первых мест')+'</article>';
  html+='<div class="tc-entry"><div id="tcPhoto">'+face(item)+'</div><div>'+field('Никнейм','<input id="tcName" maxlength="20" value="'+e(item.name||'')+'">')+'</div></div>';
  html+='<div class="tc-grid" role="group" aria-label="Аватар">'+E.avatarChoices(A.isAdmin()).map(av=>(av===E.MONSTER_AVATARS[0]?'<strong class="av-section">'+_t('Древние монстры')+'</strong>':'')+'<button type="button" aria-label="'+e(E.avatarName(av))+'" title="'+e(E.avatarName(av))+'" data-tc="av:'+av+'" aria-pressed="'+(item.av===av)+'">'+U.avImg(av)+'</button>').join('')+'</div>';
   html+=field('Цвет ника','<select id="tcStyle"><option value="">Обычный</option><option value="rainbow">Радужный</option><option value="color">Свой цвет</option></select>')+'<input type="color" id="tcColor" value="'+(me.color?.startsWith('#')?me.color:'#8454ff')+'">';
   if(A.canManage())html+='<p class="tt-inline">Разработчик</p><label><input id="tcDev" type="checkbox" '+(me.badge!==false?'checked':'')+'> Молоток разработчика</label>';
   html+='<p>Профили сохраняются в этом браузере. Переключай их перед входом в комнату.</p>'
  html+=button('save','Сохранить профиль')
 d.innerHTML=html+'<p role="status" id="tcNote"></p>';d.scrollTop=0;
 const $=k=>d.querySelector('#'+k),note=s=>$('tcNote').textContent=s;
 if($('tcSelect'))$('tcSelect').onchange=()=>{me=roster.splice(+$('tcSelect').value,1)[0];roster.unshift(me);save();U.store.del('alibaba.player');modal()};
 if($('tcStyle'))$('tcStyle').value=me.color==='rainbow'||(!me.color&&!me.plain&&A.canManage())?'rainbow':me.color?'color':'';
 if($('tcStyle')){
   $('tcStyle').onchange=()=>{$('tcColor').hidden=$('tcStyle').value!=='color'};
   $('tcStyle').onchange()
 }
 d.onclick=async ev=>{
  let key=ev.target.closest('button')?.dataset.tc;if(!key)return;
  if(key.startsWith('av:')){if(!E.avatarChoices(A.isAdmin()).includes(key.slice(3)))return;item.av=E.avatarId(key.slice(3));d.querySelectorAll('.tc-grid button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tc===key)));$('tcPhoto').innerHTML=face(item);return}
  switch(key){
   case 'close':d.close();break;
   case 'new':if(roster.length>=20)return note('До 20 профилей на устройстве');roster.unshift(me=blank());U.store.del('alibaba.player');save();modal();break;
   case 'save':
    item.name=clean($('tcName').value,20);if(!item.name)return note('Введи ник');
    item.plain=$('tcStyle').value==='';item.color=$('tcStyle').value==='color'?$('tcColor').value:$('tcStyle').value;if($('tcDev'))item.badge=$('tcDev').checked;Object.assign(me,item);U.store.set('alibaba.lastName',me.name);U.store.del('alibaba.player');save();d.close();break;

  }
 }
}
document.addEventListener('click',ev=>{if(ev.target.closest('[data-tur=profile]'))modal()});
})(window.FB);

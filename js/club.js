(function(F){
'use strict';
const U=F.UI,e=U.esc,A=F.Adm,E=F.Engine,K='tur.profiles.2';
const id=()=>F.Net.rid(16),clean=(v,n)=>E.cleanName(String(v||''),n);
const blank=()=>({id:id(),name:'',av:E.AVATARS[0],photo:'',color:'',games:0,points:0,wins:0,history:[]});
let roster=U.store.get(K,null)||[blank()],me=roster[0],peers=new Map(),invite;
function save(){U.store.set(K,roster)}
function photo(t){return typeof t==='string'&&t.length<=5400&&/^data:image\/jpeg;base64,[\w+/=]+$/.test(t)?t:''}
function hue(c){return typeof c==='string'&&(c==='rainbow'||/^#[0-9a-f]{6}$/i.test(c))?c:''}
function group(c){
 if(!c||typeof c.id!=='string'||!/^[\w-]{8,30}$/.test(c.id)||!clean(c.name,22))return null;
 return {id:c.id,name:clean(c.name,22),desc:clean(c.desc,130),photo:photo(c.photo),av:E.AVATARS.includes(c.av)?c.av:E.AVATARS[0]}
}
function face(c,cls='av'){return photo(c.photo)?'<img alt="" class="'+cls+' tc-face" src="'+c.photo+'">':U.avImg(c.av,cls)}
function entry(x){return '<div class="tc-entry">'+face(x)+'<b>'+e(x.name||'Новый игрок')+'</b></div>'}
function card(p){return peers.get(p.id)||{}}
function name(p,x=card(p)){
 if(p.team===true||p.mem)return e(p.name);
 const color=hue(x.color),rain=color==='rainbow'||(!color&&x.dev&&!x.plain);
 return '<span class="tc-nick">'+(x.dev?'<svg class="tc-hammer" viewBox="0 0 24 24" role="img" aria-label="Разработчик"><path fill="#ffd354" stroke="#421577" stroke-width="1.1" d="M2 19 13 8l3 3L5 22zM6 6l5-5 9 6 3 5-5 5z"/></svg>':'')+(x.tag?'<small class="tc-tag">['+e(x.tag)+'] </small>':'')+'<b class="'+(rain?'tt-inline':'')+'" style="'+(color&&!rain?'color:'+color+';text-shadow:0 1px 3px #182047':'')+'">'+e(p.name)+'</b></span>'
}
function sanitize(x){
 return {plain:x?.plain===true,photo:photo(x?.photo),tag:clean(x?.tag,22),cid:typeof x?.cid==='string'&&/^[\w-]{8,30}$/.test(x?.cid)?x.cid:'',color:hue(x?.color),dev:false}
}
const C=F.Club={
 current:()=>me,reset:()=>peers.clear(),nick:name,
 avatar:(p,cls)=>face({av:p.av,photo:p.photo||card(p).photo},cls),
 absorb(rows){for(let row of rows||[]){if(!Array.isArray(row)||typeof row[0]!=='string'||!row[1])continue;peers.set(row[0],{...sanitize(row[1]),dev:row[1].dev===true})}},
 async send(net,code,pid,nick,av){
   me.name=nick;me.av=av;save();
   const data={plain:me.plain===true,photo:me.photo,cid:me.clan?.id||'',tag:me.clan?.name||'',color:me.color};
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
   const rows=Object.values(s.players).filter(p=>p.tc).map(p=>[p.id,p.tc]);C.absorb(rows);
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
   if(me.clan){
     let m=me.clan,players=v.players.filter(x=>x.id===pid||card(x).cid===m.id);
     const contributions=players.every(x=>x.score==null&&x.coins==null)?Array.from(new Map(players.map(x=>[x.team,x])).values()):players;
     m.games=(m.games||0)+1;m.points=(m.points||0)+contributions.reduce((a,x)=>a+points(x),0);
     m.members=Array.from(new Set([...(m.members||[]),...players.map(x=>clean(x.name,20))])).slice(-80)
   }
   save()
 }
};
const field=(s,body)=>'<label>'+s+body+'</label>',button=(k,s)=>'<button type="button" data-tc="'+k+'">'+s+'</button>';
function url(c){return location.origin+location.pathname+'#clan='+encodeURIComponent(JSON.stringify(group(c)))}
function parse(s){try{return group(JSON.parse(decodeURIComponent(s.split('#clan=')[1])))}catch{return null}}
function modal(tab='profile'){
 let d=document.querySelector('#turDialog');
 if(!d){d=document.createElement('dialog');d.id='turDialog';document.body.append(d);d.addEventListener('close',()=>{d.remove();if(document.querySelector('.home'))U.home()});d.showModal()}
 let clan=me.clan,editing=tab==='edit',item=editing?{...clan,av:clan?.av||me.av}:{...me};
 const stats=(n,t)=>'<div><strong>'+Number(n||0)+'</strong>'+t+'</div>';
 let html='<header><b class="tt-inline">TUR TUR</b>'+button('close','Закрыть')+'</header><nav>'+button('profile','Профиль')+button('clans','Кланы')+'</nav>';
 if(tab==='clans'){
  let pending=invite&&invite.id!==clan?.id;
  if(pending)html+='<section>Приглашение'+entry(invite)+'<p>'+e(invite.desc)+'</p>'+button('accept',clan?'Сменить клан':'Вступить')+button('reject','Отмена')+'</section>';
  if(clan)html+=entry(clan)+'<p>'+e(clan.desc)+'</p><article>'+stats(clan.games,'Игр')+stats(clan.points,'Очков')+stats(clan.members?.length||1,'Ников')+'</article><p>Общий результат соклановцев в сыгранных тобой комнатах. История хранится на этом устройстве.</p><p>'+e((clan.members||[me.name]).join(' · '))+'</p>'+button('share','Пригласить')+(clan.own?button('edit','Изменить'):'')+button('leave','Выйти из клана')+'<textarea id="shareLink" readonly hidden></textarea>';
  else html+='<h2>Собери свой клан</h2><p>Сыграйте в одной комнате, чтобы сложить очки участников.</p>'+button('edit','Создать клан')+field('Или вставь приглашение','<input id="joinLink" placeholder="Ссылка клана">')+button('join','Проверить ссылку')
 }else{
  if(!editing)html+='<div class="tc-switch"><select id="tcSelect">'+roster.map((x,i)=>'<option value="'+i+'">'+e(x.name||'Игрок '+(i+1))+'</option>').join('')+'</select>'+button('new','+ Профиль')+'</div><article>'+stats(me.games,'Игр')+stats(me.points,'Очков')+stats(me.wins,'Первых мест')+'</article>';
  html+='<div class="tc-entry"><div id="tcPhoto">'+face(item)+'</div><div>'+field(editing?'Название клана':'Никнейм','<input id="tcName" maxlength="'+(editing?22:20)+'" value="'+e(item.name||'')+'">')+'</div></div>';
  if(editing)html+=field('Описание','<textarea maxlength="130" id="tcDesc">'+e(item.desc)+'</textarea>');
  html+='<div class="tc-grid">'+E.AVATARS.map(av=>button('av:'+av,U.avImg(av))).join('')+'</div>'+field('Своя картинка','<input id="tcFile" type="file" accept="image/png,image/jpeg,image/webp">')+'<p>Картинка видна другим игрокам. Выбери рисунок без личных данных.</p>';
  if(!editing){
   html+=field('Цвет ника','<select id="tcStyle"><option value="">Обычный</option><option value="rainbow">Радужный</option><option value="color">Свой цвет</option></select>')+'<input type="color" id="tcColor" value="'+(me.color?.startsWith('#')?me.color:'#8454ff')+'">';
   if(A.canManage())html+='<p class="tt-inline">Разработчик</p><label><input id="tcDev" type="checkbox" '+(me.badge!==false?'checked':'')+'> Молоток разработчика</label>';
   html+='<p>Профили сохраняются в этом браузере. Переключай их перед входом в комнату.</p>'
  }
  html+=button('save',editing?'Сохранить клан':'Сохранить профиль')
 }
 d.innerHTML=html+'<p role="status" id="tcNote"></p>';d.scrollTop=0;
 const $=k=>d.querySelector('#'+k),note=s=>$('tcNote').textContent=s;
 if($('tcSelect'))$('tcSelect').onchange=()=>{me=roster.splice(+$('tcSelect').value,1)[0];roster.unshift(me);save();U.store.del('alibaba.player');modal()};
 if($('tcStyle'))$('tcStyle').value=me.color==='rainbow'||(!me.color&&!me.plain&&A.canManage())?'rainbow':me.color?'color':'';
 if($('tcStyle')){
   $('tcStyle').onchange=()=>{$('tcColor').hidden=$('tcStyle').value!=='color'};
   $('tcStyle').onchange()
 }
 if($('tcFile'))$('tcFile').onchange=async ev=>{
  const f=ev.target.files[0],btn=d.querySelector('[data-tc=save]');if(!f)return;
  btn.disabled=true;
  try{
   if(f.size>8000000||!/^image\/(jpeg|png|webp)$/.test(f.type))throw Error();
   const im=await createImageBitmap(f),size=Math.min(im.width,im.height),c=document.createElement('canvas');c.width=c.height=72;
   c.getContext('2d').drawImage(im,(im.width-size)/2,(im.height-size)/2,size,size,0,0,72,72);im.close();
   item.photo=photo(c.toDataURL('image/jpeg',.65))||photo(c.toDataURL('image/jpeg',.38));if(!item.photo)throw Error();
   $('tcPhoto').innerHTML=face(item)
  }catch{note('Выбери PNG, JPG или WebP до 8 МБ.')}finally{btn.disabled=false}
 };
 d.onclick=async ev=>{
  let key=ev.target.closest('button')?.dataset.tc;if(!key)return;
  if(key.startsWith('av:')){item.av=key.slice(3);item.photo='';$('tcPhoto').innerHTML=face(item);return}
  switch(key){
   case 'profile':case 'clans':case 'edit':modal(key);break;
   case 'close':d.close();break;
   case 'new':if(roster.length>=20)return note('До 20 профилей на устройстве');roster.unshift(me=blank());U.store.del('alibaba.player');save();modal();break;
   case 'save':
    item.name=clean($('tcName').value,editing?22:20);if(!item.name)return note('Введи название или ник');
    if(editing){item.id=item.id||id();item.own=true;item.desc=clean($('tcDesc').value,130);me.clan=item;save();modal('clans')}
    else{item.plain=$('tcStyle').value==='';item.color=$('tcStyle').value==='color'?$('tcColor').value:$('tcStyle').value;if($('tcDev'))item.badge=$('tcDev').checked;Object.assign(me,item);U.store.set('alibaba.lastName',me.name);U.store.del('alibaba.player');save();d.close()}break;
   case 'share':$('shareLink').hidden=false;$('shareLink').value=url(clan);$('shareLink').select();try{await navigator.clipboard.writeText(url(clan));note('Ссылка скопирована')}catch{note('Скопируй ссылку выше')}break;
   case 'join':invite=parse($('joinLink').value);if(!invite)return note('Нужна ссылка приглашения');modal('clans');break;
   case 'accept':me.clan=invite;save();
   case 'reject':invite=null;modal('clans');break;
   case 'leave':if(confirm('Выйти из клана и очистить его локальную статистику?')){delete me.clan;save();modal('clans')}break
  }
 }
}
document.addEventListener('click',ev=>{let el=ev.target.closest('[data-tur]');if(el)modal(el.dataset.tur)});
window.addEventListener('DOMContentLoaded',()=>{if(location.hash.startsWith('#clan=')){invite=parse(location.hash);history.replaceState(null,'',location.pathname+location.search);if(invite)modal('clans')}});
})(window.FB);

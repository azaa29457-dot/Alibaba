(function(B){
const pictures=window.TUR_PICS||{};
const festive={clown:'clown',crab:'crab',whale:'whale',ammonite:'ammonite',dunkle:'dunkle',plesio:'plesio',megalodon:'megalodon',mosasaur:'mosasaur',serpent:'serpent',hydra:'hydra',akraken:'akraken',leviathan:'leviathan',jormun:'jormun',fish1:'blue',goldfish:'orange',lock:'lock','cover-fish':'fish','cover-hack':'hack','cover-gold':'gold'};
B.image=id=>Object.hasOwn(festive,id)&&id.startsWith('cover-')?'img/december/'+festive[id]+'.webp':Object.hasOwn(festive,id)?'img/festival/'+festive[id]+'.webp':Object.hasOwn(pictures,id)?pictures[id]:'img/bk/'+id+'.webp';
let live;
B.animate=function(c,g,v){
 if(!c)return;
 c.snapshot=v;
 if(c.active)return;
 c.active=true;
 const fallback=new Image();
 fallback.onload=()=>{if(!c.loaded)c.getContext('2d').drawImage(fallback,0,0,c.width,c.height)};
 fallback.src=B.image(g);
 const holder=live?.game===g?live:{game:g,promise:import('./world.mjs?v=3').then(m=>m.build(g))};
 if(live!==holder){
   if(live)live.promise.then(obj=>obj.dispose()).catch(()=>{});
   live=holder
 }
 holder.promise.then(world=>{
   if(!c.isConnected||holder!==live)return;
   let last=-100;
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   function frame(t){
     if(!c.isConnected||holder!==live)return;
     if(!document.hidden&&t-last>(reduced?900:38)){
       last=t;world.paint(c,c.snapshot,t*.001);c.loaded=true
     }
     requestAnimationFrame(frame)
   }
   frame(performance.now())
 }).catch(()=>{c.title='Упрощённый вид без WebGL'})
};
const notes={
 orbit:['Разгон +26 за топливо','Запас +3','Задержка на 3 с'],
 realm:['Доход +2 каждые 5 с','Две защиты','Забрать до 18 очков'],
 lava:['Высота +2','Высота +1 и щит','Высота +1 и 32 очка'],
 ghost:['Свет +12','Щит и свет +7','Согреть всех и +6'],
 ice:['Лёд +2','Лёд соперника −1','Две защиты'],
 drift:['+35 с зарядом','+4 к каждому ходу','Защита и 2 заряда'],
 king:['Этажи +3','Соперник вниз на 3','Щит и этаж +1'],
 chaos:['+20 очков','Защита от обмена','+8 за шаг серии'],
 plague:['Убежище +6','Щит и +2','Лечение за 3 дозы'],
 titan:['15 урона','Барьер +9','Кристалл +12']
};
B.skills=function(v,m,dis,esc){
 let a=m.arc,help=notes[v.game];
 if(a.skills[0]==='Туман')help=['Свет −6','Остановить на 4 с','Снять щиты'];
 if(a.skills[0]==='Вирус')help=['Убежище −5','Обратить игрока','Лечение за 3 дозы'];
 if(v.game==='plague'&&v.players.length>6)help=a.skills[0]==='Вирус'?['Ослабить убежище','Обратить игрока','Лечение за 3 дозы']:['Укрепить убежище','Укрепить и взять щит','Лечение за 3 дозы'];
 let targets=v.players.filter(p=>p.id!==m.id&&(!m.tid||m.tid!==p.tid)&&p.on!==false&&!p.out);
 const aim=['king','ice','realm','orbit'].includes(v.game)&&targets.length?'<select aria-label="Соперник" id="ttTarget"><option value="">Цель · лидер</option>'+targets.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select>':'';
 return '<div class="tt-action">'+aim+'<small>Нажми в зелёной зоне для бонуса +8</small><div class="tt-charge"><i></i></div>'+a.skills.map((s,i)=>'<button class="btn btn-yellow" data-bpick="'+i+'"'+dis+'>'+esc(s)+'<small>'+esc(help[i])+'</small></button>').join('')+'</div>';
};
})(window.FB.Blooket);

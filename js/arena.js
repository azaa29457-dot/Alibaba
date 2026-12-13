(function(){
const B=window.FB.Blooket;
const palette={orbit:'#48caff',realm:'#ffc755',lava:'#ff5c33',ghost:'#a991ff',ice:'#61f2ff',drift:'#f9407c',king:'#ffb632',chaos:'#ed6cff',plague:'#83ef59',titan:'#ff475c'};
const cache={};
function draw(canvas,g,t,v){
 const c=canvas.getContext('2d'), w=canvas.width,h=canvas.height,A=palette[g],C=Math.cos,S=Math.sin;
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#080c29');sky.addColorStop(.7,A+'88');sky.addColorStop(1,'#090a21');
 c.fillStyle='#101538';c.fillRect(0,0,w,h);c.fillStyle=sky;c.fillRect(0,0,w,h);
 for(let i=1;i<68;i++){c.fillStyle='#ffffff99';c.fillRect((i*103.1)%w,(i*151+t*12)%h,2,2)}
 let yaw=.52+.36*S(t*.73),faces=[],zoo=Math.min(w/6,h/4.7),r=v?.arena||{},P=v?.players||[],score=P[0]?.score||0;
 function project([x,y,z]){
  let u=x*C(yaw)-z*S(yaw),f=z*C(yaw)+x*S(yaw),b=y*.89+f*.46,d=f*.89-y*.46;
  let m=10*zoo/(10+d);
  return [w/2+u*m,h*.54-b*m,d]
 }
 function box(x,y,z,a,b,d,color,angle=0,tip=1){
  let pts=[];
  for(let i=0;i<8;i++){
   let k=i&4?tip:1,u=(i&1?.5:-.5)*a*k,j=(i&2?.5:-.5)*d*k;
   pts.push(project([x+u*C(angle)-j*S(angle),y+(i&4?.5:-.5)*b,z+j*C(angle)+u*S(angle)]))
  }
  ;[[0,1,3,2],[0,4,5,1],[1,5,7,3],[3,7,6,2],[2,6,4,0],[4,6,7,5]].forEach((f,i)=>{
   let p=f.map(j=>pts[j]);faces.push([p.reduce((n,q)=>n+q[2]/4,0),p,color,[.52,.12,.32,.44,.21,0][i]])
  })
 }
 const white='#f2fcff',dark='#202248',yellow='#ffca35',green='#56e7a6',red='#ff4155',bob=.17*S(t*3);
 function eyes(y,z){for(let j of [-1,1])box(j*.32,y,z-.05,.23,.29,.22,g==='ghost'?dark:yellow)}
 function tile(x,z,y,color){box(x,y,z,.95,.32,.95,color)}
 if(g==='orbit'||g==='drift'){
  let car=g==='drift';
  for(let i=-4;i<=4;i++)for(let j of [-1,0,1])box(2.2*j,-.91,i+(t*3%1),.12,.09,.66,j?A:white);
  for(let j of [-1,1]){
   let x=j*1.04,z=(j===1?.6:-.25)+.44*S(t*2+j)+(P[j===1?0:1]?.score||0)/Math.max(1,score)*.52,y=car?-.35:bob;
   box(x,y,z,1,.49,2.15,j===1?A:yellow);
   box(x,y+.35,z,.88,.39,1.08,dark,0,.62);
   if(car){for(let a of [-1,1])for(let b of [-1,1])box(x+.53*a,y-.16,z+.7*b,.24,.5,.49,dark);box(x,y+.4,z-1,1.32,.12,.28,white)}
   else for(let a of [-1,1])box(x+a*.63,y,z-.26,.47,.18,1.48,white,a*.27);
   box(x,y,z-1.2,.64,.19,.59+.22*S(t*19),A);box(x,y,z+1.09,.78,.13,.11,white)
  }
 }else if(g==='realm'||g==='king'){
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)tile(i,j,-1.44,g==='king'?dark:green);
  if(g==='realm'){
   for(let i of [-1,1])for(let j of [-1,1]){box(i,-.48,j,.8,1.8,.8,white);box(i,.83,j,1.12,.97,1.12,red,0,.01)}
   box(0,-.27,0,1.5,2.45,1.4,yellow);box(0,1.35,0,1.96,1,1.9,A,0,0)
  }else{
   for(let i=0;i<5;i++)box(0,-1.2+i*.46,0,3.4-i*.48,.45,3.4-i*.48,i%2?A:'#715eff',.1*i+.16*S(t));
   box(0,1.2+bob,0,1.14,.4,1.14,A);
   for(let j of [-1,1])for(let i of [-1,1])box(i*.41,1.59+bob,j*.41,.34,.48,.34,yellow,0,0)
  }
 }else if(g==='lava'||g==='ice'){
  box(0,-1.24+.15*S(t),0,6,.3,6,g==='lava'?red:'#1869ce');
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   if((i||j)&&C(i*5+j*3+t*.5)<-.4+Math.min(.91,(r.sec||0)/135))continue;
   tile(i,j,i||j?-.55+.35*C(i+3*j+t):0,g==='lava'?(i?dark:yellow):A)
  }
  box(0,.56+bob,0,.68,.9,.64,yellow);box(0,1.19+bob,0,.82,.71,.76,white);box(0,1.2+bob,-.38,.62,.29,.14,dark)
 }else if(g==='chaos'){
  yaw=t+.6;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
   let u=.93+.13*S(t*4+j);box(i*u,j*u,k*u,.79,.79,.79,[A,green,yellow,red,'#5859ff'][Math.abs(i*9+j*3+k+(r.sec||0))%5],.16*S(t+j))
  }
 }else{
  let dragon=g==='titan',ghost=g==='ghost',color=ghost?white:A;
  box(0,-.48+bob,0,1.48,1.55,1.21,color,0,.78);
  box(0,.77+bob,0,1.74,1.38,1.56,color);eyes(.84+bob,-.82);
  box(0,.36+bob,-.89,.75,.16,.21,dark);
  for(let j of [-1,1]){
   box(j*1.12,bob,0,.45,.5,1.5,color);
   if(dragon){box(j*.58,1.74+bob,0,.4,.81,.4,yellow,0,0);box(j*1.68,.9+.44*S(t*5),.71,1.76,.2,1.83,'#ad43ef',j*.35);box(j*2,.42,.88,1,.99,.25,red,0,1.5)}
   else if(ghost)box(.46*j,-1.3+bob,0,.43,.45,.9,white);
   else box(.42*j,-1.29,0,.57,.77,.69,dark)
  }
 }
 if(v && !['orbit','drift'].includes(g)){
   P.slice(0,6).forEach((p,i)=>{
     let u=6.28*i/Math.min(P.length,6)+t*.55, level=p.score/Math.max(score,1);
     box(2.42*C(u),-.63+level*1.7,2.42*S(u),.33,.33,.33,[yellow,white,red,green,A,'#ee91ff'][i],u)
   })
  }
  faces.sort((a,b)=>b[0]-a[0]);
 for(let [,points,col,shade] of faces){c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y));c.closePath();c.fillStyle=col;c.fill();c.fillStyle='rgba(6,7,44,'+shade+')';c.fill();c.strokeStyle='#ffffff29';c.lineWidth=.85;c.stroke()}
 if(v){
  let frac=g==='titan'?r.ratio:g==='ghost'?r.light:g==='plague'?r.base/100:null;
  if(frac!=null){c.fillStyle=dark;c.fillRect(20,h-25,w-40,10);c.fillStyle=A;c.fillRect(20,h-25,(w-40)*frac,10)}
  else P.slice(0,4).forEach((p,i)=>{c.fillStyle=i?white:A;c.fillRect(20,h-37+i*8,Math.max(4,(w-40)*p.score/Math.max(1,score)),5)})
 }
}
B.image=function(id){
 if(!palette[id])return 'img/bk/'+id+'.webp';
 if(!cache[id]){let c=document.createElement('canvas');c.width=360;c.height=300;draw(c,id,.68);cache[id]=c.toDataURL('image/webp',.9)}
 return cache[id]
};
B.animate=function(c,g,v){
 if(!c)return;c.snapshot=v;
 if(c.running)return;c.running=true;
 let last=-100;
 function step(t){
  if(!c.isConnected)return;
  if(t-last>32){last=t;draw(c,g,t/1000,c.snapshot)}
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(step);else c.running=false
 }
 step(0)
};
})();
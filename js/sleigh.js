/* TUR TUR · праздничная упряжка. Время приходит из общего цикла снегопада. */
(function (FB) {
  'use strict';
  const {sin,cos,PI,random}=Math, tau=2*PI;
  const ink='#51243a', snow='#fffaf0', gold='#ffcf52', red='#eb2243', darkRed='#aa1133';
  let c, canvas, flight, wait=6+random()*9, age=0;
  const paths=new Map();
  function path(d,fill,stroke=ink,w=2){
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const p=paths.get(d);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
  }
  function oval(x,y,rx,ry,color,edge,angle=0){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);
    c.fillStyle=color;c.fill();
    if(edge){c.lineWidth=2;c.strokeStyle=edge;c.stroke()}
  }
  function gradient(y,h,a,b){
    const g=c.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,a);g.addColorStop(1,b);return g;
  }
  function star(x,y,size){
    c.save();c.translate(x,y);c.scale(size,size);
    path('M0 -1 Q.1 -.08 .78 0 Q.1 .1 0 1 Q-.1 .1 -.78 0 Q-.1 -.08 0 -1','#fff6b9',null);
    c.restore();
  }
  function glow(x,y,r,rgba){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,rgba);g.addColorStop(1,'rgba(255,160,40,0)');
    oval(x,y,r,r,g);
  }
  function gift(x,y,tilt,k,color,tape){
    c.save();c.translate(x,y);c.rotate(tilt);c.scale(k,k);
    path('M-16 0H16V32H-16Z',color);
    path('M-14 22L16 6V32H-14Z','#45154c30',null);
    path('M-18 0H18V8H-18Z',color);
    path('M-3 0H3V32H-3Z',tape,null);
    path('M0 0C-32 -2 -12 -22 0 0C12 -22 32 -2 0 0Z',null,tape,4);
    c.restore();
  }
  function santa(t){
    // Подарки и мешок за спинкой саней.
    path('M16 110C-8 89 6 63 39 54L27 35Q43 28 60 41L52 57Q98 68 91 118Z',gradient(30,80,'#fc6a46','#b81335'));
    path('M35 55L56 52',null,gold,5);
    gift(25,67,-.32,1.1,'#108f87','#ffdf66');
    gift(70,38,.17,1.52,'#564ac4','#ffc938');
    gift(76,76,-.16,1.06,'#ffb71b','#f4334c');
    // Куртка, варежка и белый мех.
    path('M85 113Q79 74 111 59L147 65Q169 78 164 115Z',red);
    path('M107 85Q90 102 94 116H80Q79 100 86 90',darkRed,null);
    path('M144 73Q162 93 181 82L186 95Q157 111 141 98Z',red);
    oval(177,91,6,12,snow,ink,.3);
    oval(188,86,10,9,'#14776a',ink);
    c.save();c.translate(99,82);c.rotate(-.6+sin(t*6.8)*.28);
    path('M-11 0Q-16 -12 -10 -32H9Q13 -16 11 0Q0 14 -11 0Z',red);
    path('M-10 -34C-19 -64 10 -63 8 -43C14 -52 22 -43 10 -33Z','#158b78');
    oval(0,-32,14,6,snow,ink);
    c.restore();
    // Лицо в профиль и развевающаяся шапка.
    oval(127,49,29,29,snow,ink);
    oval(135,49,22,21,'#ffbf8d',ink);
    path('M111 49Q114 66 133 63Q154 57 157 53Q166 81 137 91Q118 98 112 82Q97 84 99 67Q91 56 111 49Z',snow);
    path('M105 68Q119 84 135 81L128 87Q112 86 105 68','#cce4f6',null);
    const laugh=t-flight.laughAt;
    const mouth=flight.laughAt ? Math.max(0,1-Math.abs(laugh-.19)/.15,1-Math.abs(laugh-.59)/.14,1-Math.abs(laugh-1.03)/.23) : 0;
    oval(141,68,6,3+5*mouth,ink);oval(142,69.5+3*mouth,3.5,1+mouth,'#fa6669');
    path('M144 57Q155 52 164 61Q154 68 144 61Q136 71 121 64Q134 53 144 57Z',snow,ink,1);
    oval(129,53,6,4,'#ff8877');oval(141,47,2.8,4.2,ink);oval(142,46,1,1,snow);
    oval(153,54,7,5,'#f47254',ink);
    path('M136 40Q141 36 146 40',null,snow,3);
    path('M105 36Q91 29 80 27Q106 -3 132 8Q147 14 151 35Z',gradient(6,26,'#ff6261',red));
    oval(81,27+sin(t*5)*2,9,9,snow,ink);
    path('M103 25Q126 18 153 28Q162 33 155 41Q125 33 105 41Q95 40 103 25Z',snow);
    // Полозья, борта и золотая отделка.
    const runners='M55 137L43 157M144 137L158 157M16 157H175Q209 156 200 138Q194 130 188 140';
    path(runners,null,ink,9);path(runners,null,gold,5);
    path('M4 85Q46 77 80 102Q115 122 162 105Q189 80 202 97Q210 113 186 111Q183 137 153 143H58Q25 142 22 106Z',gradient(90,57,'#ff4252','#a3002b'),ink,3);
    const trim='M8 88Q42 80 79 104Q115 124 163 107Q191 82 200 99Q205 108 193 108';
    path(trim,null,gold,6);path(trim,null,'#fff5b6',2);
    path('M36 124Q56 143 81 127M130 131Q160 140 173 119',null,gold,3);
    star(106,128,12);star(59,116,6);star(148,122,5);
  }
  function leg(x,back,far,a){
    const stretch=cos(a),fold=Math.max(0,-sin(a));
    c.save();c.translate(x,6);
    c.rotate((back ? .47 : -.4)+stretch*.69);
    path('M-7 0Q-8 11 -3 23L4 23L7 0Z',far?'#89402d':'#c17237',ink,1.7);
    c.translate(0,21);c.rotate((back?-1:1)*(.25+fold*1.32));
    path('M-3 -1L-2 20H4L3 -1',far?'#994631':'#e2994c',ink,1.7);
    path('M-3 17H4L7 25H-3Z',ink);
    c.restore();
  }
  function deer(a,i){
    const coat=gradient(-28,50,i===1?'#b56133':'#cf6c30',i===1?'#e9a967':'#f1ac54');
    leg(-23,true,true,a+PI);leg(21,false,true,a+PI+.6);
    path('M-27 -8Q-45 -25 -48 -13Q-42 3 -30 5Z',snow);
    path('M-31 -13Q-15 -18 8 -12Q23 -10 30 -36L46 -31Q42 5 28 13Q16 20 -20 15C-38 14 -44 -5 -31 -13Z',coat);
    path('M-29 8Q9 20 25 3Q40 -24 39 -32L46 -31Q38 9 24 13Q-17 20 -29 8','#ffebbc',null);
    leg(-25,true,false,a);leg(22,false,false,a+.6);
    oval(-24,-5,3,2,snow);oval(-15,-8,2,1.7,snow);oval(-9,-3,2,1.6,snow);
    c.save();c.translate(37,-33);c.rotate(sin(a)*.065);
    const horns='M-2 -11Q-21 -20 -22 -43M-19 -29Q-30 -30 -34 -38M-15 -24Q-11 -28 -11 -36M6 -11Q1 -29 9 -43M4 -27Q16 -28 20 -37M5 -35L1 -41';
    path(horns,null,ink,6);path(horns,null,'#ffdb90',3.3);
    path('M-9 -7Q-29 -6 -25 -20Q-15 -20 -8 -12Q6 -22 15 -10L19 -4Q35 -7 34 4Q30 16 10 13Q-7 13 -12 2Z',coat);
    oval(22,6,12,7,'#ffdfac');oval(10,-3,3.5,4.6,ink);oval(11,-4.5,1.4,1.4,snow);
    path('M15 7Q19 10 23 7',null,ink,1.4);
    if(i===2)glow(34,0,17,'#ff7248');
    oval(34,0,6.4,5.6,i===2?'#ff2634':ink,ink);
    oval(36,-2,2,1.4,snow);
    c.restore();
    path('M23 -22L43 -14',null,ink,9);path('M23 -22L43 -14',null,red,6);
    oval(38,-10,5,5,gold,ink);oval(37,-12,2,1.3,snow);
    path('M10 -11L17 15',null,ink,6);path('M10 -11L17 15',null,'#128779',4);
    oval(13,0,4.5,4.5,gold,ink);
  }
  function paint(t){
    const scale=canvas.width/800;
    c.setTransform(scale,0,0,scale,165*scale,13*scale);
    c.clearRect(-165,-13,800,206);
    c.lineJoin=c.lineCap='round';
    // Короткий след гаснет от полозьев к хвосту.
    for(let j=0;j<36;j++){
      const u=(j/36+t*.78)%1, x=47-203*u, y=154+u*(19*sin(j*7.1)+14*cos(u*7))+sin(j)*5;
      c.globalAlpha=(1-u)*(.7+.3*sin(13*t+j));
      if(j%4===0){glow(x,y,16,'#ffba3188');star(x,y,4+5*u)}
      else oval(x,y,1.7,1.7,'#ffdf76');
    }
    c.globalAlpha=1;
    const lift=4*sin(t*3.2), team=[];
    let x=188,y=85+lift;
    for(let i=0;i<3;i++){
      const a=t*8.8+i*1.64, dx=279+i*132,dy=104-i*10+5*sin(a*2)+3*sin(t*3+i);
      team.push({a,dx,dy});
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+dx)/2,(y+dy)/2+29,dx+13,dy);
      c.lineWidth=5;c.strokeStyle=ink;c.stroke();c.lineWidth=2;c.strokeStyle=gold;c.stroke();
      x=dx+13;y=dy;
    }
    c.save();c.translate(0,lift);santa(t);c.restore();
    team.forEach(({a,dx,dy},i)=>{c.save();c.translate(dx,dy);deer(a,i);c.restore()});
  }
  function clear(){
    FB.FX?.sleigh?.(null);
    if(canvas)canvas.remove();
    canvas=c=flight=null;age=0;
  }
  function tick(dt,w,h,allowed){
    if(!allowed||!w||!h||typeof Path2D==='undefined'){if(flight){clear();wait=8+random()*14}return}
    if(!flight){
      wait-=dt;if(wait>0)return;
      canvas=document.createElement('canvas');
      canvas.id='nyFlight';canvas.setAttribute('aria-hidden','true');
      canvas.style.cssText='position:fixed;left:0;top:0;pointer-events:none;user-select:none;z-index:28;filter:drop-shadow(0 3px 3px #16093655);';
      c=canvas.getContext('2d');
      if(!c){clear();wait=60;return}
      document.body.appendChild(canvas);
      flight={dir:random()<.5?-1:1,duration:7.5+random()*3.5,level:.16+random()*.18,phase:random()*tau};
    }
    age+=dt;
    const f=flight,p=age/f.duration;
    if(p>=1){clear();wait=32+random()*53;return}
    const size=Math.round(Math.min(660,Math.max(345,w*.42),h*1.35));
    const pixels=Math.round(size*Math.min(window.devicePixelRatio||1,2));
    if(canvas.width!==pixels){
      canvas.width=pixels;canvas.height=Math.ceil(pixels*206/800);
      canvas.style.width=size+'px';canvas.style.height='auto';
    }
    const x=(f.dir===1?p:1-p)*(w+size)-size;
    FB.FX?.sleigh?.(f,age,2*(x+size*(.5-.09*f.dir))/w-1);
    const y=(h-size*.258)*(f.level+.08*cos(p*tau)+.032*sin(p*tau*2+f.phase));
    const bank=-.065*sin(p*tau)+.027*cos(p*tau*2+f.phase);
    canvas.style.transform='translate3d('+x+'px,'+y+'px,0) scaleX('+f.dir+') rotate('+bank+'rad)';
    paint(age);
  }
  FB.Sleigh={tick,clear};
})(window.FB);


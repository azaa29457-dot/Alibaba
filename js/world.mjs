// CC0 assets by Quaternius and Kenney via @netforge/asset-library-files 0.2.0.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
const files={orbit:'racer_ship',realm:'monarch',lava:'astronaut',ghost:'ghost',ice:'yeti',drift:'race_car',king:'mushroom_king',chaos:'blob_wizard',plague:'zombie',titan:'dragon',gold:'chest',fish:'fish',hack:'robot_flyer'};
const hues=[0x37caff,0xffc137,0xff5737,0xb493ff,0x67f5ff,0xff3c80,0xf8b03c,0xdf78ff,0xa2eb45,0xff6034,0xffbf39,0x3fe7ff,0x9e73ff];
let loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),assets={},renderer;
const base='https://cdn.jsdelivr.net/npm/@netforge/asset-library-files@0.2.0/library/lowpoly/';
const get=g=>assets[g]??=loader.loadAsync(base+files[g]+'.glb');
const {sin,cos,PI}=Math;
export async function build(g){
 const data=await get(g);
 renderer??=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.08,70);
 const hue=hues[Object.keys(files).indexOf(g)],color=new T.Color(hue);
 const race=['orbit','drift'].includes(g);
 const mix=[],disposables=[];
 function obj(geo,mat,x,y,z){
   let m=new T.Mesh(geo,mat);m.position.set(x,y,z);scene.add(m);disposables.push(geo,mat);return m
 }
 const lamp=new T.DirectionalLight(0xfff4da,4.2);lamp.position.set(4,6,5);scene.add(lamp,new T.HemisphereLight(0xe6f6ff,0xb6aaff,2.9));
 const rim=new T.DirectionalLight(hue,4);rim.position.set(-4,3,-5);scene.add(rim);
 const actors=[];
 const shade=new T.ShaderMaterial({transparent:true,depthWrite:false,
   vertexShader:'varying vec2 xy;void main(){xy=uv-0.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
   fragmentShader:'varying vec2 xy;void main(){gl_FragColor=vec4(0.012,0.012,0.055,0.64*(1.0-smoothstep(0.10,0.5,length(xy))));}'});
 
 for(let i=0;i<(race?6:1);i++){
   let model=clone(data.scene),group=new T.Group();group.add(model);scene.add(group);
   let mixer=new T.AnimationMixer(model);
   let clip=data.animations.find(a=>/Flying_Idle|\bIdle$|\|Idle$|Dance/.test(a.name));
   if(g==='plague')clip=data.animations.find(a=>a.name==='Walk')||clip;
   if(g==='chaos')clip=data.animations.find(a=>a.name.endsWith('Dance'))||clip;
   if(clip){mixer.clipAction(clip).play();mixer.update(.1);mix.push(mixer)}
   model.traverse(o=>{o.frustumCulled=false});model.updateMatrixWorld(true);let box=new T.Box3().setFromObject(model,true),v=box.getSize(new T.Vector3()),cen=box.getCenter(new T.Vector3());
   let ratio=(['lava','chaos','ghost'].includes(g)?2.62:3.05)/Math.max(v.x,v.y,v.z);
   model.position.x-=cen.x;model.position.y-=box.min.y;model.position.z-=cen.z;
   group.scale.setScalar(ratio);group.userData.ratio=ratio;group.userData.height=v.y*ratio;
   actors.push(group);
   const shadow=obj(new T.PlaneGeometry(3.2,2.2),shade,0,0,0);
   shadow.rotation.x=-PI/2;group.userData.shadow=shadow;
   if(race){
    let ring=obj(new T.RingGeometry(.37,.42,32),new T.MeshBasicMaterial({color:new T.Color().setHSL(i/6,.9,.6),side:T.DoubleSide}),0,0,0);
    ring.rotation.x=-PI/2;group.userData.ring=ring;
   }
 }
 const lights=[],islands=[];
 if(race){
   obj(new T.BoxGeometry(11,.18,64),new T.MeshStandardMaterial({color:0x171632}),0,-.16,0);
   for(let j=0;j<7;j++)for(let k=0;k<8;k++)lights.push(obj(new T.BoxGeometry(.047,.04,1.45),new T.MeshBasicMaterial({color:j%2?hue:0xdefaff}),j*1.5-4.5,0,k*4));
 }else{
   for(let j=0;j<3;j++){
    let m=obj(new T.CylinderGeometry(2.24-j*.16,2.32-j*.16,.16,48),new T.MeshStandardMaterial({color:j===1?hue:0x232342,emissive:j===1?hue:0,emissiveIntensity:.6}),0,-.44+j*.16,0)
   }
   for(let i=0;i<14;i++){
     let k=i*2*PI/14;
     let m=obj(new T.OctahedronGeometry(.06+i%3*.064),new T.MeshStandardMaterial({color:hue,emissive:hue,emissiveIntensity:.42}),2.12*cos(k),0,2.12*sin(k));
     islands.push(m)
   }
 }
 let last=0,prev='',pulse=0;
 return {dispose(){disposables.forEach(d=>d.dispose());mix.forEach(m=>m.stopAllAction())},
 paint(c,v,t,preview=false){
   let w=c.width,h=c.height,ctx=c.getContext('2d'),dt=Math.min(.085,t-last);last=t;
   if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false);
   camera.aspect=w/h;camera.updateProjectionMatrix();
   let P=v?.players||[],N=preview||!race?1:Math.min(6,P.length)||1;
   let mark=String(v?.feed?.at(-1)?.n||0);
   if(mark!==prev){prev=mark;pulse=1}pulse=Math.max(0,pulse-dt*2.6);
   let sky=ctx.createRadialGradient(w*.45,h*.53,2,w*.5,h*.47,w*.64);
   sky.addColorStop(0,'#'+color.getHexString());sky.addColorStop(.65,'#191c43');sky.addColorStop(1,'#060c20');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
   ctx.fillStyle='#ffffff9a';for(let k=0;k<80;k++)ctx.fillRect(w*((k*.7933)%1),h*((.423*k+.047*t)%1),k%3+1,2);
   mix.forEach(m=>m.update(dt*(1+pulse*2)));
   actors.forEach((a,i)=>{
     a.visible=i<N;a.userData.shadow.visible=a.visible;const R=a.userData.ring;if(R)R.visible=a.visible;
     if(!a.visible)return;
     const size=N===1?1:Math.min(.65,2.45/N),sc=a.userData.ratio*size;
     let active=P[i]&&v.feed?.at(-1)?.a?.name===P[i].name;
     a.scale.setScalar(sc*(1+.055*pulse));
     a.rotation.y=(race?-.59:-.63)+.27*sin(t*1.24);
     if(g==='orbit')a.rotation.y+=PI;if(race&&N>1)a.rotation.y=(g==='orbit'?PI:0)+.08*sin(3*t+i);
     if(race)a.rotation.z=(active?.16*pulse:0)+.03*sin(2*t+i);
     let fly=['orbit','ghost','fish','hack','titan'].includes(g);
     const y=fly?.25+.13*sin(2.8*t+i):.01;
     const lift=g==='lava'?.58*Math.abs(sin(2*t)) : g==='king'?.12*sin(t*3):0;
     const lane=(i-(N-1)/2)*1.5;
     const to=N===1?0:3.2*((P[i]?.score||0)/Math.max(1,P[0]?.score||0)-.5)+(active?pulse*.55:0);
     a.position.set(lane,y+lift,T.MathUtils.damp(a.position.z,to,5,dt));
     a.userData.shadow.position.set(a.position.x,race?.008:-.026,a.position.z);
     a.userData.shadow.scale.setScalar(size*(1+lift));
     if(R){R.position.set(a.position.x,.012,a.position.z);R.scale.setScalar(3.3*size)}
   });
   lights.forEach(m=>m.position.z=(m.position.z+16-(6+pulse*10)*dt+32)%32-16);
   islands.forEach((m,i)=>{m.position.y=.13+.55*(1+sin(i*3+t*1.5))+(g==='lava'?(v?.arena?.sec||0)%10/9:0);m.rotation.set(t,i+t,0)});
   let target=N>1?.25:actors[0].userData.height*.47+(race?.1:.15);
   let dist=N>1?Math.max(8.7,N*1.85/camera.aspect):g==='titan'?5.65:race?5.8:6.82;
   camera.position.set(.51*sin(.8*t),target+(N>1?6.6:race?2.45:1.25),dist-pulse*.28);camera.lookAt(0,target+(g==='lava'?.47:0),0);
   renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0);
   if(!preview&&race)actors.slice(0,N).forEach((a,i)=>{
     let p=P[i];if(!p)return;
     let u=a.position.clone();u.y+=1.16;u.project(camera);
     ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText(p.name,(1+u.x)*w/2,(1-u.y)*h/2,w/N-5)
   });
   if(!preview&&v?.arena){let r=v.arena,ratio=g==='titan'?r.ratio:g==='ghost'?r.light:g==='plague'?r.base/100:null;
   if(ratio!=null){ctx.fillStyle='#111731';ctx.fillRect(15,h-18,w-30,9);ctx.fillStyle='#'+color.getHexString();ctx.fillRect(15,h-18,(w-30)*ratio,9)}}
 }}
}

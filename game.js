
/* ===== اتصال آنلاین از طریق Cloudflare ===== */
const NET = (function(){
  const cache = {users:{}, rooms:{}};
  const api = {onmessage:null, ready:false, online:false, error:''};
  const copy = o => JSON.parse(JSON.stringify(o));
  const emit = d => { if(api.onmessage) api.onmessage({data:d}); };
  let ws = null, joined = null;
  const send = o => { if(ws && ws.readyState===1) ws.send(JSON.stringify(o)); };

  api.read = kind => copy(cache[kind]);
  api.write = (kind, next) => {
    const old = cache[kind], up = [];
    Object.keys(old).forEach(k=>{ if(!next[k]) up.push([k,null,null]); });
    Object.keys(next).forEach(k=>{
      if(!old[k]) up.push([k,null,next[k]]);
      else Object.keys(next[k]).forEach(f=>{
        if(JSON.stringify(next[k][f])!==JSON.stringify(old[k][f])) up.push([k,f,next[k][f]]);
      });
    });
    cache[kind] = copy(next);
    if(up.length) send({t:'w', kind, up});
  };
  api.postMessage = msg => {
    const live = msg.type==='pos' || msg.type==='world_state';
    send({t:'m', code: live?msg.code:null, name: msg.type==='pos'?msg.name:undefined, d:msg});
  };

  function connect(){
    ws = new WebSocket('wss://online-server1.aliksensadeghi.workers.dev/ws');
    ws.onopen = ()=>{ api.online = true; joined = null; };
    ws.onclose = ()=>{ api.online = false; api.ready = false; setTimeout(connect, 2000); };
    ws.onmessage = ev=>{
      const m = JSON.parse(ev.data);
      if(m.t==='s'){
        cache.users = m.users; cache.rooms = m.rooms; api.ready = true;
        setTimeout(()=>{ if(typeof currentRoomCode!=='undefined' && currentRoomCode) emit({type:'room_update', code:currentRoomCode}); }, 400);
      } else if(m.t==='m') emit(m.d);
      else if(m.t==='left'){
        const p = remotePlayers[m.name];
        if(p){ scene.remove(p.mesh); delete remotePlayers[m.name]; }
      }
    };
  }
  connect();
  setInterval(()=>{
    const code = (typeof currentRoomCode!=='undefined') ? currentRoomCode : null;
    if(api.online && code!==joined){ joined = code; send({t:'join', code}); }
  }, 250);
  setInterval(()=>send({t:'p'}), 20000);
  return api;
})();

;

const $=id=>document.getElementById(id),fa=n=>n.toLocaleString('fa-IR'),clamp=v=>Math.max(-1,Math.min(1,v));
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x1b2440);
scene.fog=new THREE.Fog(0x1b2440,32,200);
const cam=new THREE.PerspectiveCamera(65,1,.1,340);
cam.rotation.order='YXZ';scene.add(cam);
const R=new THREE.WebGLRenderer({canvas:$('c'),antialias:true});
R.setPixelRatio(Math.min(devicePixelRatio,1.15));
function fit(){R.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
addEventListener('resize',fit);fit();

scene.add(new THREE.HemisphereLight(0xbfd0ff,0x554838,.85));
const sun=new THREE.DirectionalLight(0xffc58a,.5);sun.position.set(22,35,14);scene.add(sun);
function lamp(c,x,z,i,y=3.2){const l=new THREE.PointLight(c,i,18);l.position.set(x,y,z);scene.add(l)}

let CASTLE=false,ZMIN=-99;const northWall=[],farNorth=[];
const mats={},geos={},solids=[],rooms=[],roofs=[];
const M=c=>mats[c]||(mats[c]=new THREE.MeshLambertMaterial({color:c}));
function box(w,h,d,c,x,y,z,parent=scene){
  const k=w+'_'+h+'_'+d;
  const m=new THREE.Mesh(geos[k]||(geos[k]=new THREE.BoxGeometry(w,h,d)),typeof c==='object'?c:M(c));
  m.position.set(x,y,z);parent.add(m);return m}
function block(w,h,d,c,x,z,y=h/2){solids.push([x-w/2,x+w/2,z-d/2,z+d/2,y+h/2]);return box(w,h,d,c,x,y,z)}
function cyl(rt,rb,h,c,x,y,z,seg=12,parent=scene){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),typeof c==='object'?c:M(c));
  m.position.set(x,y,z);parent.add(m);return m}
function cylBlock(r,h,c,x,z,y=h/2){solids.push([x-r,x+r,z-r,z+r,y+h/2]);return cyl(r,r,h,c,x,y,z)}

function label(t,bg,fg){
  const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');
  if(bg&&bg!=='transparent'){g.fillStyle=bg;g.fillRect(0,0,512,128);}
  g.fillStyle=fg;g.font='bold 52px Vazirmatn,Tahoma';
  g.textAlign='center';g.textBaseline='middle';g.direction='rtl';g.fillText(t,256,66,490);
  return new THREE.CanvasTexture(c)}
function sign(t,w,x,y,z,ry=0,bg='#123a5a',fg='#fff'){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w/4),new THREE.MeshBasicMaterial({map:label(t,bg,fg)}));
  m.position.set(x,y,z);m.rotation.y=ry;scene.add(m)}
function wall(x1,z1,x2,z2,c,door,hgt=4,dw=3.6,dh=3){
  const h=z1===z2,len=h?x2-x1:z2-z1,s=h?x1:z1;
  const seg=(a,l)=>h?block(l,hgt,.4,c,a+l/2,z1):block(.4,hgt,l,c,x1,a+l/2);
  if(!door)return seg(s,len);
  const side=(len-dw)/2;seg(s,side);seg(s+side+dw,side);
  h?box(dw,hgt-dh,.4,c,(x1+x2)/2,dh+(hgt-dh)/2,z1):box(.4,hgt-dh,dw,c,x1,dh+(hgt-dh)/2,(z1+z2)/2)}
function building(name,cx,cz,w,d,side,c,floor){
  const x1=cx-w/2,x2=cx+w/2,z1=cz-d/2,z2=cz+d/2;
  rooms.push([cx,cz,w,d]);roofs.push([cx,cz,w+0.6,d+0.6,4.3]);
  box(w,.1,d,floor,cx,.05,cz);box(w+.6,.3,d+.6,0x5b4636,cx,4.15,cz);
  wall(x1,z1,x2,z1,c);wall(x1,z2,x2,z2,c,side==='s');
  wall(x1,z1,x1,z2,c,side==='w');wall(x2,z1,x2,z2,c,side==='e');
  if(side==='s'&&name)sign(name,8,cx,4.9,z2+.35);
  if(side==='e'&&name)sign(name,8,x2+.35,4.9,cz,Math.PI/2);
  if(side==='w'&&name)sign(name,8,x1-.35,4.9,cz,-Math.PI/2)}

/* پنجره‌های شبکه‌ای */
function lat(w,h,cn,rn,x,y,z,ry=0){
  const k=cn+'_'+rn;if(!lat.t)lat.t={};
  if(!lat.t[k]){const c=document.createElement('canvas');c.width=cn*14;c.height=rn*14;const g=c.getContext('2d');
    g.fillStyle='#d9c27a';g.fillRect(0,0,c.width,c.height);g.strokeStyle='#f1ead6';g.lineWidth=3;
    for(let i=0;i<=cn;i++)g.strokeRect(i*14,0,0,c.height);for(let j=0;j<=rn;j++)g.strokeRect(0,j*14,c.width,0);
    lat.t[k]=new THREE.CanvasTexture(c)}
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:lat.t[k]}));
  m.position.set(x,y,z);m.rotation.y=ry;scene.add(m)}

/* پنجره کلاسیک عمودی شیشه‌ای دانشکده پزشکی */
function medWinTex(cols=3,rows=8){
  const k=`mw_${cols}_${rows}`;
  if(!medWinTex.c)medWinTex.c={};
  if(medWinTex.c[k])return medWinTex.c[k];
  const cw=128,ch=256,c=document.createElement('canvas');c.width=cw;c.height=ch;
  const g=c.getContext('2d');
  const grd=g.createLinearGradient(0,0,0,ch);
  grd.addColorStop(0,'#172536');grd.addColorStop(0.5,'#263f58');grd.addColorStop(1,'#142030');
  g.fillStyle=grd;g.fillRect(0,0,cw,ch);
  g.strokeStyle='#f2efe6';g.lineWidth=8;g.strokeRect(4,4,cw-8,ch-8);
  g.strokeStyle='#d6cfbe';g.lineWidth=4;
  for(let i=1;i<cols;i++){const x=i*cw/cols;g.beginPath();g.moveTo(x,0);g.lineTo(x,ch);g.stroke();}
  for(let j=1;j<rows;j++){const y=j*ch/rows;g.beginPath();g.moveTo(0,y);g.lineTo(cw,y);g.stroke();}
  const t=new THREE.CanvasTexture(c);medWinTex.c[k]=t;return t;
}
function medLat(w,h,cols,rows,x,y,z,ry=0){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:medWinTex(cols,rows)}));
  m.position.set(x,y,z);m.rotation.y=ry;scene.add(m);
}
/* آرم دایره‌ای دانشکده پزشکی دانشگاه علوم پزشکی تهران */
function medEmblemTex(){
  const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');
  g.clearRect(0,0,256,256);
  g.fillStyle='#1b4d8e';g.beginPath();g.arc(128,128,118,0,Math.PI*2);g.fill();
  g.strokeStyle='#e8c04a';g.lineWidth=10;g.beginPath();g.arc(128,128,108,0,Math.PI*2);g.stroke();
  g.strokeStyle='#f8fafc';g.lineWidth=4;g.beginPath();g.arc(128,128,88,0,Math.PI*2);g.stroke();
  g.fillStyle='#0f3161';g.beginPath();g.arc(128,128,82,0,Math.PI*2);g.fill();
  g.fillStyle='#e8c04a';g.font='bold 24px Vazirmatn,Tahoma';g.textAlign='center';g.direction='rtl';
  g.fillText('دانشگاه علوم پزشکی',128,104);
  g.font='bold 30px Vazirmatn,Tahoma';g.fillStyle='#ffffff';
  g.fillText('تهران',128,144);
  g.font='bold 20px Vazirmatn,Tahoma';g.fillStyle='#e8c04a';
  g.fillText('دانشکده پزشکی',128,176);
  return new THREE.CanvasTexture(c);
}

/* بافت پنجره‌ی ساختمان آناتومی */
function anatWinTex(rows,cols,hasDiamond){
  const k=`aw_${rows}_${cols}_${hasDiamond}`;
  if(!anatWinTex.cache)anatWinTex.cache={};
  if(anatWinTex.cache[k])return anatWinTex.cache[k];
  const cw=128,ch=128,c=document.createElement('canvas');c.width=cw;c.height=ch;
  const g=c.getContext('2d');
  g.fillStyle='#1c262c';g.fillRect(0,0,cw,ch);
  g.strokeStyle='#c9b87c';g.lineWidth=5;
  for(let i=0;i<=cols;i++){const x=i*cw/cols;g.beginPath();g.moveTo(x,0);g.lineTo(x,ch);g.stroke()}
  for(let j=0;j<=rows;j++){const y=j*ch/rows;g.beginPath();g.moveTo(0,y);g.lineTo(cw,y);g.stroke()}
  if(hasDiamond){
    g.strokeStyle='#b8a76c';g.lineWidth=2;
    for(let i=-ch;i<cw+ch;i+=16){
      g.beginPath();g.moveTo(i,ch*.5);g.lineTo(i+ch*.5,ch);g.stroke();
      g.beginPath();g.moveTo(i,ch);g.lineTo(i+ch*.5,ch*.5);g.stroke();
    }
  }
  const t=new THREE.CanvasTexture(c);anatWinTex.cache[k]=t;return t}

function tag(g,t,fg,y=2.55){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:label(t,'transparent',fg),transparent:true}));s.scale.set(1.6,.4,1);s.position.y=y;g.add(s)}
function holdSword(g){const w=sword();w.rotation.x=Math.PI/2;w.scale.setScalar(.85);w.position.y=-.78;g.arms[1].add(w);return w}
const eyeRed=new THREE.MeshBasicMaterial({color:0xff2a00});
function human(shirt,pants,skin,eye){
  const g=new THREE.Group();
  const limb=(x,y,c,h)=>{const p=new THREE.Group();p.position.set(x,y,0);box(.22,h,.24,c,0,-h/2,0,p);g.add(p);return p};
  g.legs=[limb(-.17,.9,pants,.9),limb(.17,.9,pants,.9)];
  box(.62,.74,.34,shirt,0,1.27,0,g);
  g.arms=[limb(-.43,1.62,shirt,.7),limb(.43,1.62,shirt,.7)];
  g.arms.forEach(a=>box(.2,.18,.2,skin,0,-.78,0,a));
  box(.42,.42,.4,skin,0,1.86,0,g);box(.46,.12,.44,0x2b1b10,0,2.11,0,g);
  for(const x of[-.1,.1])box(.07,.06,.02,eye||0x111111,x,1.9,.21,g);
  scene.add(g);return g}

/* اسکلت سه‌بعدی برای ساختمان آناتومی ۲ */
function skeleton(boneMat,eyeMat){
  const g=new THREE.Group();
  const limb=(x,y,h)=>{
    const p=new THREE.Group();p.position.set(x,y,0);
    box(.09,h,.09,boneMat,0,-h/2,0,p);
    box(.13,.08,.13,boneMat,0,-h*.5,0,p);
    g.add(p);return p;
  };
  g.legs=[limb(-.15,.9,.9),limb(.15,.9,.9)];
  box(.38,.12,.2,boneMat,0,.92,0,g);
  box(.1,.62,.1,boneMat,0,1.28,0,g);
  for(const ry of[1.22,1.34,1.46,1.58]){
    box(.44,.06,.24,boneMat,0,ry,0,g);
  }
  box(.48,.07,.12,boneMat,0,1.63,0,g);
  g.arms=[limb(-.31,1.6,.68),limb(.31,1.6,.68)];
  g.arms.forEach(a=>box(.11,.12,.1,boneMat,0,-.72,0,a));
  box(.36,.36,.36,boneMat,0,1.88,0,g);
  box(.24,.12,.22,boneMat,0,1.67,.06,g);
  const socketMat=M(0x111111);
  for(const x of[-.09,.09]){
    box(.09,.08,.03,socketMat,x,1.9,.18,g);
    box(.04,.04,.02,eyeMat,x,1.9,.2,g);
  }
  scene.add(g);return g}

/* ساختمان‌های آناتومی */
function buildAnatomyBuilding(title, cx, cz, w, d, isClassroom=false){
  const cream=0xe8e2d0, floorC=0xc9d2d5;
  const x1=cx-w/2, x2=cx+w/2, z1=cz-d/2, z2=cz+d/2;
  rooms.push([cx,cz,w,d]);roofs.push([cx,cz,w+0.8,d+0.8,8.125]);
  box(w,.1,d,floorC,cx,.05,cz);
  wall(x1,z1,x2,z1,cream,false,4);
  wall(x1,z2,x2,z2,cream,false,4);
  wall(x1,z1,x1,z2,cream,false,4);
  wall(x2,z1,x2,z2,cream,true,4);
  box(w+.4,3.8,d+.4,cream,cx,5.9,cz);
  box(w+.8,.45,d+.8,0xd6ceb8,cx,7.9,cz);
  cylBlock(.5,4.1,0xede7d6,x2+1.2,cz-2.6,2.05);
  cylBlock(.5,4.1,0xede7d6,x2+1.2,cz+2.6,2.05);
  box(1.8,.4,7.2,cream,x2+1.0,4.2,cz);
  sign(title,3.6,x2+.26,4.85,cz,Math.PI/2,'#6b4c35','#f5efe0');
  const wLow=new THREE.MeshBasicMaterial({map:anatWinTex(3,3,true)});
  for(const oz of[-5.2,5.2]){
    const m=new THREE.Mesh(new THREE.PlaneGeometry(3.4,2.8),wLow);
    m.position.set(x2+.24,1.9,cz+oz);m.rotation.y=Math.PI/2;scene.add(m);
  }
  const wHigh=new THREE.MeshBasicMaterial({map:anatWinTex(2,4,false)});
  for(const oz of[-5.2,0,5.2]){
    const m=new THREE.Mesh(new THREE.PlaneGeometry(3.6,2.4),wHigh);
    m.position.set(x2+.24,5.9,cz+oz);m.rotation.y=Math.PI/2;scene.add(m);
  }
  const dc=0xefeadd;
  box(.7,3.2,.9,dc,x2+.65,6.8,cz-2.1);
  box(.8,.6,1.8,dc,x2+.8,5.1,cz-2.1);
  box(.7,2.4,.85,dc,x2+.95,3.8,cz-2.1);
  box(.8,.55,1.4,dc,x2+.85,2.55,cz-2.6);
  box(.7,.65,.8,dc,x2+.45,2.55,cz-3.1);
  if(isClassroom){
    box(7.2,2.4,.2,0x1f3a2e,cx-1,2.1,z1+.35);
    box(7.5,.18,.35,0x5a3b22,cx-1,.9,z1+.35);
    block(2.6,.85,1.0,0x5a3b22,cx-1,z1+2.2);
    for(const rz of[-1.5,1.5,4.5]){
      for(const rx of[-4.2,0.8]){
        block(2.8,.75,.95,0x6b4a2b,cx+rx,cz+rz);
        block(2.8,.45,.4,0x3f2c1a,cx+rx,cz+rz+.9);
      }
    }
  }else{
    for(const oz of[-4,4]){block(2.2,1,1.2,0x8796a0,cx-2,cz+oz);box(2,.2,1,0xf2f2ee,cx-2,1.1,cz+oz)}
  }
  lamp(0xdfffe8,cx,cz,.8);
}

/* محوطه */
box(204,.1,204,0x3f5a36,0,-.06,0);
for(const s of[-100,100]){const nm=block(200,3,.6,0x8a5a44,0,s);if(s<0)northWall.push(nm,solids[solids.length-1]);block(.6,3,200,0x8a5a44,s,0)}
buildAnatomyBuilding('ساختمان آناتومی ۳', -82, -6, 16, 16, true);
buildAnatomyBuilding('ساختمان آناتومی ۴', -82, 28, 16, 16, true);
building('تالار فارابی', -52, -38, 28, 22, 's', 0xe6e0cf, 0x6e2f2f);
box(12,3,.3,0x1f3a2e,-52,2.2,-48.2);
box(12.4,.2,.5,0x5a3b22,-52,.7,-48.2);
for(const rz of[-42,-38,-34,-30]){for(const rx of[-9,-4.5,0,4.5,9]){block(3.2,.8,1.2,0x6b4a2b,-52+rx,rz);block(3.2,.5,.5,0x3f2c1a,-52+rx,rz+1.1)}}
building('مرکز پژوهش‌ها', 56, -48, 22, 28, 'w', 0xd8c9a8, 0x8a6a45);
for(const rz of[-56,-51,-46,-41]){
  for(const rx of[-4,4]){
    block(3.4,.85,1.2,0x5a3b22,56+rx,rz);
    box(.85,.55,.08,0x0f172a,56+rx,1.22,rz-.32);
    box(.75,.45,.04,0x38bdf8,56+rx,1.22,rz-.27);
    box(.24,.48,.48,0x1e293b,56+rx+.95,1.12,rz-.15);
    box(.55,.05,.22,0x334155,56+rx,0.89,rz+.15);
  }
}
for(const bz of[-58,-54,-50,-46,-42,-38]){
  block(1.1,3.2,2.8,0x4a2e1b,65.2,bz);
  for(const by of[0.7,1.4,2.1,2.7]){
    box(.9,.16,2.4,0x2d1b0e,65.2,by,bz);
    box(.35,.38,.55,0xb91c1c,64.9,by+.26,bz-.65);
    box(.35,.38,.55,0x1d4ed8,64.9,by+.26,bz);
    box(.35,.38,.55,0x15803d,64.9,by+.26,bz+.65);
  }
}
lamp(0xdbeafe,56,-48,1.3,3.6);
for(const x of[-5,5])block(1.5,6,1.5,0xc9b48a,x,58);
box(12.4,1.4,1.3,0xc9b48a,0,6.5,58);
sign('دانشگاه علوم پزشکی تهران',9,0,6.5,58.7);
sign('دانشگاه علوم پزشکی تهران',9,0,6.5,57.3,Math.PI);
box(36,.06,30,0x3f6e33,0,.02,18);
box(21,.45,15,0xd8d2c5,0,.22,18);
box(19.2,.12,13.2,0x1e5a78,0,.44,18);
for(const [gx,gz,gt] of [[-12,8,1],[-12,12,0],[-12,16,1],[12,8,1],[12,12,0],[12,16,1],[-5,4.5,0],[5,4.5,0],[-5,27.5,0],[5,27.5,0]]){
  cyl(.22,.28,1.8,0x4a3322,gx,.9,gz);
  if(gt){
    const c=new THREE.Mesh(new THREE.ConeGeometry(1.1,5.2,7),M(0x214a29));
    c.position.set(gx,3.8,gz);scene.add(c);
  }else{
    const b=new THREE.Mesh(new THREE.SphereGeometry(1.5,8,6),M(0x2d6134));
    b.position.set(gx,2.6,gz);scene.add(b);
  }
}
cyl(.11,.14,15.5,0xd0d5dd,0,7.75,12);
box(.55,.25,.55,0xe8c04a,0,15.65,12);
const pahlaviFlagTex=(()=>{
  const c=document.createElement('canvas');c.width=512;c.height=300;const g=c.getContext('2d');
  g.fillStyle='#239f40';g.fillRect(0,0,512,100);
  g.fillStyle='#ffffff';g.fillRect(0,100,512,100);
  g.fillStyle='#da0000';g.fillRect(0,200,512,100);
  g.fillStyle='#d4a017';
  g.beginPath();g.arc(256,150,44,0,Math.PI*2);g.strokeStyle='#b8860b';g.lineWidth=4;g.stroke();
  g.fillStyle='#f4c430';
  for(let i=0;i<16;i++){const a=i*Math.PI/8;g.beginPath();g.moveTo(256+Math.cos(a)*26,150+Math.sin(a)*26);g.lineTo(256+Math.cos(a+.15)*46,150+Math.sin(a+.15)*46);g.lineTo(256+Math.cos(a-.15)*46,150+Math.sin(a-.15)*46);g.closePath();g.fill();}
  g.fillStyle='#1b4d2e';g.beginPath();g.arc(256,150,24,0,Math.PI*2);g.fill();
  g.fillStyle='#e8b923';g.font='bold 34px serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText('☀',256,152);
  g.fillStyle='#8b4513';g.fillRect(228,176,56,8);
  return new THREE.CanvasTexture(c);
})();
const flagMat=new THREE.MeshBasicMaterial({map:pahlaviFlagTex,side:THREE.DoubleSide});
const pahlaviFlag=new THREE.Mesh(new THREE.PlaneGeometry(4.2,2.5),flagMat);
pahlaviFlag.position.set(2.1,14.2,12);
scene.add(pahlaviFlag);

/* ماه، کوه‌ها و برج میلاد */
const moon=new THREE.Mesh(new THREE.SphereGeometry(3,12,12),new THREE.MeshBasicMaterial({color:0xfff3c4,fog:false}));
moon.position.set(35,45,-80);scene.add(moon);
for(let i=0;i<9;i++){const h=34+i%3*10,m=new THREE.Mesh(new THREE.ConeGeometry(30,h,5),M(0x34456f));m.position.set(-130+i*32,h/2-4,-118-i%2*10);scene.add(m);farNorth.push(m)}
const tw=(a,b,h,y)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(a,b,h,10),M(0x8793ad));m.position.set(-40,y,-108);scene.add(m);farNorth.push(m)};
tw(.9,1.8,64,28);tw(5,3,7,62);tw(.25,.25,24,78);

/* مجسمه جلویی ابن‌سینا حذف شد؛ دو مجسمه ابن‌سینا کنار در دانشکده پزشکی باقی ماندند */

/* برج ساعت */
const TOWER_X=28, TOWER_Z=30, TOWER_TOP=13.7, TOWER_HALF=2.8;
const MED_ROOF={x:0, y:12.4, z:-32};
const ANAT1_ROOF={x:-46, y:8.1, z:-6};
function buildClockTower(cx,cz){
  const hw=TOWER_HALF;
  block(.45,13.5,hw*2,0xd9cfba,cx+hw,cz,6.75);
  block(hw*2,13.5,.45,0xd9cfba,cx,cz-hw,6.75);
  block(hw*2,13.5,.45,0xd9cfba,cx,cz+hw,6.75);
  box(.45,10.5,hw*2,0xd9cfba,cx-hw,8.75,cz);
  block(.45,3.0,1.3,0x8a7d6a,cx-hw,cz-hw+.65,1.5);
  block(.45,3.0,1.3,0x8a7d6a,cx-hw,cz+hw-.65,1.5);
  sign('ورودی آسانسور',2.8,cx-hw-.28,3.3,cz,-Math.PI/2,'#1e293b','#e8c04a');
  box(hw*1.9,.2,hw*1.9,0x334155,cx,.1,cz);
  box(hw*2.15,.35,hw*2.15,0x8a7d6a,cx,TOWER_TOP-.15,cz);
  for(const [ox,oz] of [[-hw+.25,-hw+.25],[hw-.25,-hw+.25],[-hw+.25,hw-.25],[hw-.25,hw-.25]]){
    box(.5,4.2,.5,0xe6decb,cx+ox,TOWER_TOP+2.1,cz+oz);
  }
  box(hw*2,.6,.2,0x8a7d6a,cx,TOWER_TOP+.3,cz-hw);
  box(hw*2,.6,.2,0x8a7d6a,cx,TOWER_TOP+.3,cz+hw);
  box(.2,.6,hw*2,0x8a7d6a,cx-hw,TOWER_TOP+.3,cz);
  box(.2,.6,hw*2,0x8a7d6a,cx+hw,TOWER_TOP+.3,cz);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(5.6,6.4,4),M(0x4a5568));
  roof.position.set(cx,TOWER_TOP+7.3,cz);roof.rotation.y=Math.PI/4;scene.add(roof);
  const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');
  g.fillStyle='#fffbe8';g.beginPath();g.arc(128,128,120,0,7);g.fill();
  g.strokeStyle='#332a1a';g.lineWidth=10;g.stroke();
  g.fillStyle='#1a1a1a';
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6-Math.PI/2;
    g.beginPath();g.arc(128+Math.cos(a)*92,128+Math.sin(a)*92,6,0,7);g.fill();
  }
  g.strokeStyle='#111';g.lineWidth=9;g.beginPath();g.moveTo(128,128);g.lineTo(128,62);g.stroke();
  g.lineWidth=6;g.beginPath();g.moveTo(128,128);g.lineTo(175,112);g.stroke();
  const tex=new THREE.CanvasTexture(c);
  const fm=new THREE.MeshBasicMaterial({map:tex});
  const fg=new THREE.CircleGeometry(1.4,24);
  [[0,0,hw+.26,0],[0,0,-hw-.26,Math.PI],[hw+.26,0,0,Math.PI/2],[-hw-.26,0,0,-Math.PI/2]].forEach(([ox,oy,oz,ry])=>{
    const m=new THREE.Mesh(fg,fm);m.position.set(cx+ox,11.0+oy,cz+oz);m.rotation.y=ry;scene.add(m);
  });
  lamp(0xfff1c4,cx,cz,1.2,TOWER_TOP+2.5);
  const p1=new THREE.Vector3(cx-hw+.5,TOWER_TOP+1.6,cz-hw+.5);
  const p2=new THREE.Vector3(MED_ROOF.x,MED_ROOF.y+1.4,MED_ROOF.z);
  window.zipSpot=k=>k>0?{x:MED_ROOF.x+6,z:MED_ROOF.z}:{x:MED_ROOF.x-3,z:MED_ROOF.z-3};
const zipLen=p1.distanceTo(p2);
  const zipGeo=new THREE.CylinderGeometry(.06,.06,zipLen,8);
  const zipMesh=new THREE.Mesh(zipGeo,M(0xfacc15));
  zipMesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  zipMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),p2.clone().sub(p1).normalize());
  scene.add(zipMesh);
  cyl(.14,.14,2.2,0x334155,p1.x,TOWER_TOP+1.1,p1.z);
  cyl(.14,.14,2.2,0x334155,p2.x,MED_ROOF.y+0.7,p2.z);
  sign('زیپ‌لاین',2.2,p1.x-.6,TOWER_TOP+2.4,p1.z-.4,-Math.PI/4,'#0f172a','#facc15');
  const za1=new THREE.Vector3(MED_ROOF.x-5.5,MED_ROOF.y+1.4,MED_ROOF.z+1.5);
  const za2=new THREE.Vector3(ANAT1_ROOF.x,ANAT1_ROOF.y+1.2,ANAT1_ROOF.z);
  const zaLen=za1.distanceTo(za2);
  const zaMesh=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,zaLen,8),M(0x38bdf8));
  zaMesh.position.copy(za1).add(za2).multiplyScalar(0.5);
  zaMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),za2.clone().sub(za1).normalize());
  scene.add(zaMesh);
  cyl(.14,.14,2.0,0x334155,za1.x,MED_ROOF.y+0.7,za1.z);
  cyl(.14,.14,2.0,0x334155,za2.x,ANAT1_ROOF.y+0.6,za2.z);
  sign('زیپ‌لاین آناتومی ۱',2.6,za1.x-.5,MED_ROOF.y+2.3,za1.z,0,'#0f172a','#38bdf8');
}
buildClockTower(TOWER_X,TOWER_Z);

/* تالار ابن‌سینا (دیوار جلو یکپارچه با ورودی باز + برش ۲×۳ کف زمین برای زیرزمین + پرده مخملی مجلل و سن مقدس + دکمه مخفی کوچک‌تر) */
const MED_CX=0, MED_CZ=-45.5, MED_W=56, MED_D=38;
rooms.push([MED_CX,MED_CZ,MED_W,MED_D]);
const MZ1=MED_CZ-MED_D/2, MZ2=MED_CZ+MED_D/2, MX1=MED_CX-MED_W/2, MX2=MED_CX+MED_W/2;
const HOLE_X=0, HOLE_Z=-42.5, HOLE_W=2, HOLE_D=3;
const HOLE_Z1=HOLE_Z-HOLE_D/2, HOLE_Z2=HOLE_Z+HOLE_D/2;
box(MED_W,.1,MZ2-HOLE_Z2,0x6e2f2f,MED_CX,.05,(MZ2+HOLE_Z2)/2);
box(MED_W,.1,HOLE_Z1-MZ1,0x6e2f2f,MED_CX,.05,(HOLE_Z1+MZ1)/2);
box((MED_W-HOLE_W)/2,.1,HOLE_D,0x6e2f2f,-(MED_W+HOLE_W)/4,.05,HOLE_Z);
box((MED_W-HOLE_W)/2,.1,HOLE_D,0x6e2f2f,(MED_W+HOLE_W)/4,.05,HOLE_Z);
box(HOLE_W+0.24,0.13,0.12,0xd4af37,HOLE_X,0.06,HOLE_Z1-0.06);
box(HOLE_W+0.24,0.13,0.12,0xd4af37,HOLE_X,0.06,HOLE_Z2+0.06);
box(0.12,0.13,HOLE_D,0xd4af37,HOLE_X-HOLE_W/2-0.06,0.06,HOLE_Z);
box(0.12,0.13,HOLE_D,0xd4af37,HOLE_X+HOLE_W/2+0.06,0.06,HOLE_Z);
wall(MX1,MZ1,MX2,MZ1,0xe6e0cf,false,10.5);
wall(MX1,MZ2,MX2,MZ2,0xe6e0cf,true,10.5,7.6,5.6);
wall(MX1,MZ1,MX1,MZ2,0xe6e0cf,false,10.5);
wall(MX2,MZ1,MX2,MZ2,0xe6e0cf,false,10.5);
box(MED_W+2.2,1.2,MED_D+2.2,0xd8d1be,MED_CX,11.1,MED_CZ);
box(MED_W+3.2,0.45,MED_D+3.2,0xb8b09c,MED_CX,11.85,MED_CZ);roofs.push([MED_CX,MED_CZ,MED_W+3.2,MED_D+3.2,12.075]);

const CR=0xebe5d6, WH=0xf6f3ea, BL=0x1b4d8e, Z=MZ2+0.2;
box(14.5,6.2,1.2,CR,0,9.1,Z-0.2);
for(const px of[-6.2,-3.3,3.3,6.2]){
  box(1.1,12.2,0.55,WH,px,6.1,Z+0.12);
}
box(5.6,1.65,0.18,BL,0,8.2,Z+0.36);
sign('دانشکده پزشکی',5.4,0,8.2,Z+0.47,0,'#1b4d8e','#f8fafc');
const medEmblem=new THREE.Mesh(new THREE.CircleGeometry(1.28,32),new THREE.MeshBasicMaterial({map:medEmblemTex(),transparent:true}));
medEmblem.position.set(0,10.7,Z+0.46);scene.add(medEmblem);
for(const sx of[-1,1]){
  medLat(1.45,7.4,3,10,sx*4.75,5.1,Z+0.42);
  box(1.6,1.5,0.12,BL,sx*4.75,9.3,Z+0.44);
}
const goldMat=new THREE.MeshStandardMaterial({color:0xf5c542,metalness:0.85,roughness:0.25,emissive:0x523900});
for(const s of[-1,1]){
  for(let i=0;i<4;i++){
    const cxCol=s*(10.5+i*4.2);
    cyl(0.58,0.64,10.5,WH,cxCol,5.25,Z+0.02,14);
    if(i<3){
      const wx=s*(12.6+i*4.2);
      medLat(2.5,3.2,4,6,wx,7.6,Z+0.02);
      medLat(2.5,3.4,4,6,wx,3.3,Z+0.02);
    }
  }
  box(1.9,1.25,1.9,0x64748b,s*8.2,0.625,Z+2.6);
  box(2.1,0.18,2.1,0xd4af37,s*8.2,1.3,Z+2.6);
  const avGold=human(goldMat,goldMat,goldMat,M(0x422006));
  avGold.scale.setScalar(1.32);
  avGold.position.set(s*8.2,1.38,Z+2.6);
  avGold.rotation.y=s*0.25;
  tag(avGold,'ابن‌سینا','#fde047',2.65);
}

const WIN_SPOT_X=0, WIN_SPOT_Z=MZ2+5.5;
const winCircleMesh=new THREE.Mesh(
  new THREE.RingGeometry(2.6,3.2,36),
  new THREE.MeshBasicMaterial({color:0xfacc15,transparent:true,opacity:0.85,side:THREE.DoubleSide})
);
winCircleMesh.rotation.x=-Math.PI/2;
winCircleMesh.position.set(WIN_SPOT_X,0.12,WIN_SPOT_Z);
winCircleMesh.visible=false;
scene.add(winCircleMesh);

const wardRing=new THREE.Mesh(new THREE.PlaneGeometry(7.5,5.5),new THREE.MeshBasicMaterial({color:0xfacc15,transparent:true,opacity:0.08,side:THREE.DoubleSide}));
wardRing.position.set(0,2.75,MZ2);scene.add(wardRing);
for(let i=0;i<6;i++){
  const h=0.14*(i+1);
  box(22-i*1.6,h,1.5,0xc8c2b2,0,h/2,MZ2+4.8-i*1.15);
}
box(.14,5.4,.14,0xd1d5db,0,14.6,MZ2-1.8);
[0x239f40,0xffffff,0xda0000].forEach((c,i)=>box(1.5,.28,.05,c,0.8,16.8-i*.28,MZ2-1.8));

const STAGE_Z=MZ1+6.2;
box(24,1.2,8.5,0x4a2c1d,0,0.6,STAGE_Z);
box(24.3,0.12,8.8,0xd4af37,0,1.18,STAGE_Z);
const stageSacredGlow=new THREE.Mesh(new THREE.RingGeometry(2.2,4.2,32),new THREE.MeshBasicMaterial({color:0xfde68a,transparent:true,opacity:0.22,side:THREE.DoubleSide}));
stageSacredGlow.rotation.x=-Math.PI/2;stageSacredGlow.position.set(0,1.23,STAGE_Z);scene.add(stageSacredGlow);
for(const side of[-1,1]){
  for(let i=0;i<4;i++){
    const sh=(i+1)*0.3;
    const sx=side*(15.0-i*0.95);
    box(0.95,sh,4.2,0x5c3826,sx,sh/2,STAGE_Z);
  }
}
box(25.5,9.6,0.5,0x6e1218,0,5.4,MZ1+1.3);
for(let px=-12;px<=12;px+=1.5){
  cyl(0.32,0.36,9.6,px%3===0?0x7f1d1d:0x540d12,px,5.4,MZ1+1.58,10);
}
box(26.2,0.85,0.95,0xd4af37,0,10.0,MZ1+1.55);
for(let vx=-11;vx<=11;vx+=2.75){
  const tassel=new THREE.Mesh(new THREE.ConeGeometry(0.35,0.9,8),M(0xfacc15));
  tassel.position.set(vx,9.2,MZ1+1.85);tassel.rotation.x=Math.PI;scene.add(tassel);
}
for(const sx of[-11.2,11.2]){
  cyl(0.11,0.11,3.2,0xf5c542,sx,4.4,MZ1+2.05,8);
  const knot=new THREE.Mesh(new THREE.SphereGeometry(0.28,8,8),M(0xfacc15));
  knot.position.set(sx,4.4,MZ1+2.1);scene.add(knot);
}
lamp(0xffe08a,0,STAGE_Z+0.5,2.8,6.5);
lamp(0xfef08a,-6.5,STAGE_Z,1.4,4.2);
lamp(0xfef08a,6.5,STAGE_Z,1.4,4.2);

/* میز سخنرانی (تریبون) روی سن */
const PODIUM_Z=STAGE_Z+0.7;
block(1.3,1.25,0.65,0x4a2e1b,0,PODIUM_Z,1.2+0.625);
box(1.42,0.12,0.78,0x6b4423,0,1.2+1.28,PODIUM_Z);
box(1.42,0.08,0.12,0xd4af37,0,1.2+1.34,PODIUM_Z+0.36);
box(0.55,0.42,0.04,0xd4af37,0,1.2+0.88,PODIUM_Z+0.34);
const micStand=cyl(0.02,0.02,0.38,0x1e293b,0.32,1.2+1.46,PODIUM_Z-0.12,6);
const micHead=new THREE.Mesh(new THREE.SphereGeometry(0.05,8,8),M(0x0f172a));
micHead.position.set(0.32,1.2+1.66,PODIUM_Z-0.12);scene.add(micHead);
/* دکمه مخفی پشت میز سخنرانی */
const BTN_Z=STAGE_Z-0.85;
cyl(0.35,0.40,0.08,0x334155,0,1.24,BTN_Z,16);
const stageBtnMesh=cyl(0.24,0.26,0.09,new THREE.MeshBasicMaterial({color:0xef4444}),0,1.29,BTN_Z,16);
const stageBtnLight=new THREE.PointLight(0xff4444,1.1,5);
stageBtnLight.position.set(0,1.65,BTN_Z);scene.add(stageBtnLight);
sign('دکمه مخفی',1.4,0,2.15,BTN_Z,0,'#450a0a','#fde047');

let secretOpen=false, inBasement=false;
const BASEMENT_Y=0, BM_X=0, BM_Z=-700;
const BM_W=14, BM_D=35;
const BM_PAD_X=0, BM_PAD_Z=BM_Z+BM_D/2-3.0;
const BM_ALTAR_X=0, BM_ALTAR_Z=BM_Z-BM_D/2+4.0;
const secretGrp=new THREE.Group();
secretGrp.visible=false;
scene.add(secretGrp);
/* کف‌پوش ۲ در ۳ متری در دانشکده پزشکی (بعد از زدن دکمه ظاهر می‌شود) */
const hatchCover=box(HOLE_W,0.12,HOLE_D,0x6e2f2f,HOLE_X,0.05,HOLE_Z);
const portalPadMat=new THREE.MeshStandardMaterial({color:0x0ea5e9,emissive:0x0369a1,roughness:0.3,metalness:0.5});
const hallPad=new THREE.Group();
box(HOLE_W,0.14,HOLE_D,portalPadMat,HOLE_X,0.07,HOLE_Z,hallPad);
box(HOLE_W+0.2,0.16,0.12,0xfacc15,HOLE_X,0.08,HOLE_Z-HOLE_D/2,hallPad);
box(HOLE_W+0.2,0.16,0.12,0xfacc15,HOLE_X,0.08,HOLE_Z+HOLE_D/2,hallPad);
box(0.12,0.16,HOLE_D,0xfacc15,HOLE_X-HOLE_W/2,0.08,HOLE_Z,hallPad);
box(0.12,0.16,HOLE_D,0xfacc15,HOLE_X+HOLE_W/2,0.08,HOLE_Z,hallPad);
const hallPadLight=new THREE.PointLight(0x38bdf8,2.5,8);hallPadLight.position.set(HOLE_X,1.5,HOLE_Z);hallPad.add(hallPadLight);
hallPad.visible=false;
scene.add(hallPad);
const hallPadSign=new THREE.Mesh(new THREE.PlaneGeometry(2.4,0.6),new THREE.MeshBasicMaterial({map:label('ورودی اتاق مخفی','#0f172a','#38bdf8')}));
hallPadSign.position.set(HOLE_X,1.65,HOLE_Z-HOLE_D/2-0.1);hallPad.add(hallPadSign);

/* مپ جداگانه زیرزمین (اتاق مخفی) */
const bmTileTex=(()=>{
  const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');
  g.fillStyle='#3b3228';g.fillRect(0,0,512,512);
  const step=64;
  for(let y=0;y<512;y+=step){
    for(let x=0;x<512;x+=step){
      g.fillStyle=((x/step+y/step)%2===0)?'#473d32':'#2e2720';
      g.fillRect(x,y,step,step);
    }
  }
  g.strokeStyle='#d4af37';g.lineWidth=3;
  for(let i=0;i<=512;i+=step){
    g.beginPath();g.moveTo(i,0);g.lineTo(i,512);g.stroke();
    g.beginPath();g.moveTo(0,i);g.lineTo(512,i);g.stroke();
  }
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(2,4);
  return t;
})();
const bmFloorMat=new THREE.MeshLambertMaterial({map:bmTileTex});
box(BM_W,0.3,BM_D,bmFloorMat,BM_X,BASEMENT_Y-0.15,BM_Z,secretGrp);
box(BM_W,6.2,0.5,0x3d332a,BM_X,BASEMENT_Y+3.1,BM_Z-BM_D/2,secretGrp);
box(BM_W,6.2,0.5,0x3d332a,BM_X,BASEMENT_Y+3.1,BM_Z+BM_D/2,secretGrp);
box(0.5,6.2,BM_D,0x3d332a,BM_X-BM_W/2,BASEMENT_Y+3.1,BM_Z,secretGrp);
box(0.5,6.2,BM_D,0x3d332a,BM_X+BM_W/2,BASEMENT_Y+3.1,BM_Z,secretGrp);
box(BM_W,0.3,BM_D,0x1f1a15,BM_X,BASEMENT_Y+6.2,BM_Z,secretGrp);
/* کف‌پوش ۲ در ۳ متری در زیرزمین برای برگشتن به دانشکده پزشکی */
box(HOLE_W,0.14,HOLE_D,portalPadMat,BM_PAD_X,BASEMENT_Y+0.07,BM_PAD_Z,secretGrp);
box(HOLE_W+0.2,0.16,0.12,0xfacc15,BM_PAD_X,BASEMENT_Y+0.08,BM_PAD_Z-HOLE_D/2,secretGrp);
box(HOLE_W+0.2,0.16,0.12,0xfacc15,BM_PAD_X,BASEMENT_Y+0.08,BM_PAD_Z+HOLE_D/2,secretGrp);
box(0.12,0.16,HOLE_D,0xfacc15,BM_PAD_X-HOLE_W/2,BASEMENT_Y+0.08,BM_PAD_Z,secretGrp);
box(0.12,0.16,HOLE_D,0xfacc15,BM_PAD_X+HOLE_W/2,BASEMENT_Y+0.08,BM_PAD_Z,secretGrp);
const bmPadLight=new THREE.PointLight(0x38bdf8,2.5,10);bmPadLight.position.set(BM_PAD_X,BASEMENT_Y+1.8,BM_PAD_Z);secretGrp.add(bmPadLight);
const bmPadSign=new THREE.Mesh(new THREE.PlaneGeometry(2.8,0.7),new THREE.MeshBasicMaterial({map:label('برگشت به دانشکده پزشکی','#0f172a','#38bdf8')}));
bmPadSign.position.set(BM_PAD_X,BASEMENT_Y+2.0,BM_PAD_Z+HOLE_D/2+0.1);bmPadSign.rotation.y=Math.PI;secretGrp.add(bmPadSign);

/* علامت مار پزشکی (عصای اسکلپیوس) روی دیوار زیرزمین */
const medSnakeTex=(()=>{
  const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');
  g.fillStyle='#2b241d';g.fillRect(0,0,256,256);
  g.strokeStyle='#d4af37';g.lineWidth=8;g.beginPath();g.arc(128,128,108,0,Math.PI*2);g.stroke();
  g.strokeStyle='#e8c04a';g.lineWidth=10;g.beginPath();g.moveTo(128,42);g.lineTo(128,214);g.stroke();
  g.strokeStyle='#22c55e';g.lineWidth=9;g.lineCap='round';g.beginPath();
  g.moveTo(128,62);g.bezierCurveTo(175,78,82,110,128,136);
  g.bezierCurveTo(175,160,82,190,128,205);g.stroke();
  g.fillStyle='#22c55e';g.beginPath();g.arc(128,60,9,0,Math.PI*2);g.fill();
  g.fillStyle='#ef4444';g.beginPath();g.arc(125,58,2,0,Math.PI*2);g.arc(131,58,2,0,Math.PI*2);g.fill();
  return new THREE.CanvasTexture(c);
})();
const medSnakeMat=new THREE.MeshBasicMaterial({map:medSnakeTex});
const msNorth=new THREE.Mesh(new THREE.PlaneGeometry(3.6,3.6),medSnakeMat);
msNorth.position.set(BM_X,BASEMENT_Y+3.4,BM_Z-BM_D/2+0.3);secretGrp.add(msNorth);
const msWest=new THREE.Mesh(new THREE.PlaneGeometry(2.8,2.8),medSnakeMat);
msWest.position.set(BM_X-BM_W/2+0.3,BASEMENT_Y+3.0,BM_Z);msWest.rotation.y=Math.PI/2;secretGrp.add(msWest);
const msEast=new THREE.Mesh(new THREE.PlaneGeometry(2.8,2.8),medSnakeMat);
msEast.position.set(BM_X+BM_W/2-0.3,BASEMENT_Y+3.0,BM_Z);msEast.rotation.y=-Math.PI/2;secretGrp.add(msEast);
const bmAmbient=new THREE.PointLight(0xffb703,0.45,22);bmAmbient.position.set(BM_X,BASEMENT_Y+4.2,BM_Z);secretGrp.add(bmAmbient);
// شمع‌های راهروی تاریک زیرزمین برای روشنایی متوسط
const bmCandleFlames=[];
for(const cz of [-12,-6,0,6,12]){
  for(const cx of [-BM_W/2+1.1, BM_W/2-1.1]){
    const cg=new THREE.Group();
    cyl(0.14,0.18,0.12,0x475569,0,0.06,0,8,cg);
    cyl(0.06,0.065,0.45,0xfefce8,0,0.34,0,8,cg);
    const fl=new THREE.Mesh(new THREE.ConeGeometry(0.075,0.24,8),new THREE.MeshBasicMaterial({color:0xffa500}));
    fl.position.set(0,0.66,0);cg.add(fl);
    bmCandleFlames.push(fl);
    const cl=new THREE.PointLight(0xff9f1c,1.1,11);
    cl.position.set(0,0.95,0);cg.add(cl);
    cg.position.set(BM_X+cx,BASEMENT_Y,BM_Z+cz);
    secretGrp.add(cg);
  }
}

/* میز باستانی شمشیر افسانه‌ای در زیرزمین */
box(3.4,1.1,1.6,0x5c3a21,BM_ALTAR_X,BASEMENT_Y+0.55,BM_ALTAR_Z,secretGrp);
box(3.8,0.18,1.9,0x785032,BM_ALTAR_X,BASEMENT_Y+1.18,BM_ALTAR_Z,secretGrp);
const altarRing=new THREE.Mesh(new THREE.TorusGeometry(1.5,0.09,10,28),new THREE.MeshBasicMaterial({color:0xfacc15}));
altarRing.rotation.x=Math.PI/2;altarRing.position.set(BM_ALTAR_X,BASEMENT_Y+1.35,BM_ALTAR_Z);secretGrp.add(altarRing);
const altarGlow=new THREE.PointLight(0xfde68a,4.0,18);altarGlow.position.set(BM_ALTAR_X,BASEMENT_Y+2.8,BM_ALTAR_Z);secretGrp.add(altarGlow);
const swordAura=new THREE.Mesh(new THREE.SphereGeometry(1.45,16,14),new THREE.MeshBasicMaterial({color:0x38bdf8,transparent:true,opacity:0.22}));
swordAura.position.set(BM_ALTAR_X,BASEMENT_Y+2.15,BM_ALTAR_Z);secretGrp.add(swordAura);

/* جادوگر شبیه مرلین کنار شمشیر افسانه‌ای */
const MERLIN_X=BM_ALTAR_X+3.2, MERLIN_Z=BM_ALTAR_Z+0.6;
const merlin=new THREE.Group();
const robeMat=new THREE.MeshLambertMaterial({color:0x1e3a8a});
const robeTrimMat=new THREE.MeshLambertMaterial({color:0xe8c04a});
const beardMat=new THREE.MeshLambertMaterial({color:0xf1f5f9});
const skinM=new THREE.MeshLambertMaterial({color:0xe5b89b});
cyl(0.32,0.52,1.45,robeMat,0,0.72,0,12,merlin);
box(0.68,0.12,0.68,robeTrimMat,0,1.46,0,merlin);
// Arms & sleeves
const mArmL=new THREE.Group();mArmL.position.set(-0.42,1.42,0);
box(0.24,0.68,0.26,robeMat,0,-0.34,0,mArmL);
box(0.16,0.16,0.16,skinM,0,-0.72,0,mArmL);
merlin.add(mArmL);
const mArmR=new THREE.Group();mArmR.position.set(0.42,1.42,0);
box(0.24,0.68,0.26,robeMat,0,-0.34,0,mArmR);
box(0.16,0.16,0.16,skinM,0,-0.72,0,mArmR);
// Wizard staff
cyl(0.04,0.05,2.2,0x5c3a21,0,-0.15,0.28,8,mArmR);
const orb=new THREE.Mesh(new THREE.SphereGeometry(0.15,10,10),new THREE.MeshBasicMaterial({color:0x38bdf8}));
orb.position.set(0,1.0,0.28);mArmR.add(orb);
merlin.add(mArmR);
// Head & long white beard
box(0.4,0.42,0.38,skinM,0,1.76,0,merlin);
const beard=new THREE.Mesh(new THREE.ConeGeometry(0.2,0.78,8),beardMat);
beard.position.set(0,1.38,0.22);beard.rotation.x=Math.PI;merlin.add(beard);
for(const x of [-0.09,0.09])box(0.06,0.05,0.02,0x111111,x,1.8,0.2,merlin);
// Tall pointed wizard hat
const hatBrim=new THREE.Mesh(new THREE.CylinderGeometry(0.56,0.56,0.05,16),robeMat);
hatBrim.position.set(0,1.98,0);merlin.add(hatBrim);
const hatCone=new THREE.Mesh(new THREE.ConeGeometry(0.32,0.95,12),robeMat);
hatCone.position.set(0,2.46,0);merlin.add(hatCone);
const hatBand=new THREE.Mesh(new THREE.CylinderGeometry(0.31,0.33,0.08,12),robeTrimMat);
hatBand.position.set(0,2.04,0);merlin.add(hatBand);
const mLight=new THREE.PointLight(0x38bdf8,1.5,8);mLight.position.set(0,2.2,0.5);merlin.add(mLight);
merlin.position.set(MERLIN_X,BASEMENT_Y,MERLIN_Z);
merlin.rotation.y=-0.65;
tag(merlin,'مرلین (جادوگر)','#7dd3fc',3.15);
secretGrp.add(merlin);
let merlinSpoken=false;

/* نوشته عبری و تصویر نبرد دو جنگجو پشت شمشیر (بدون اسم) */
const hebrewTex=(()=>{
  const c=document.createElement('canvas');c.width=1024;c.height=160;const g=c.getContext('2d');
  g.fillStyle='#1e1914';g.fillRect(0,0,1024,160);
  g.strokeStyle='#d4af37';g.lineWidth=6;g.strokeRect(8,8,1008,144);
  g.fillStyle='#facc15';g.font='bold 58px serif';g.textAlign='center';g.textBaseline='middle';
  g.direction='rtl';
  g.fillText('החרב הקדושה תבחר באמיץ שבלוחמים',512,82);
  return new THREE.CanvasTexture(c);
})();
const hebrewWall=new THREE.Mesh(new THREE.PlaneGeometry(8.8,1.35),new THREE.MeshBasicMaterial({map:hebrewTex}));
hebrewWall.position.set(BM_X,BASEMENT_Y+5.15,BM_Z-BM_D/2+0.32);
secretGrp.add(hebrewWall);

const battleMuralTex=(()=>{
  const c=document.createElement('canvas');c.width=1024;c.height=512;const g=c.getContext('2d');
  const bg=g.createLinearGradient(0,0,0,512);
  bg.addColorStop(0,'#1c1622');bg.addColorStop(0.6,'#3a251d');bg.addColorStop(1,'#1a1410');
  g.fillStyle=bg;g.fillRect(0,0,1024,512);
  g.strokeStyle='#c9a227';g.lineWidth=14;g.strokeRect(10,10,1004,492);
  const rg=g.createRadialGradient(512,260,15,512,260,220);
  rg.addColorStop(0,'rgba(250,204,21,0.55)');rg.addColorStop(1,'rgba(250,204,21,0)');
  g.fillStyle=rg;g.fillRect(0,0,1024,512);
  // Left warrior (green robe, turban, glowing sword - no name)
  g.fillStyle='#065f46';g.fillRect(265,215,96,195);
  g.fillStyle='#047857';g.fillRect(240,225,28,110);g.fillRect(358,225,28,110);
  g.fillStyle='#f3c6a5';g.beginPath();g.arc(313,178,34,0,Math.PI*2);g.fill();
  g.fillStyle='#f8fafc';g.beginPath();g.ellipse(313,148,46,24,0,0,Math.PI*2);g.fill();
  g.strokeStyle='#e0f2fe';g.lineWidth=14;g.lineCap='round';
  g.beginPath();g.moveTo(385,255);g.lineTo(505,155);g.stroke();
  g.strokeStyle='#38bdf8';g.lineWidth=6;
  g.beginPath();g.moveTo(385,255);g.lineTo(505,155);g.stroke();
  // Right giant winged beast warrior (dark purple, wings, mace - no name)
  g.fillStyle='#1b1224';
  g.beginPath();g.moveTo(710,210);g.lineTo(895,120);g.lineTo(845,285);g.closePath();g.fill();
  g.beginPath();g.moveTo(650,210);g.lineTo(530,115);g.lineTo(575,275);g.closePath();g.fill();
  g.fillStyle='#3a2a40';g.fillRect(635,175,130,245);
  g.fillStyle='#6e8a66';g.beginPath();g.arc(700,138,40,0,Math.PI*2);g.fill();
  g.fillStyle='#ff2a00';g.beginPath();g.arc(684,132,7,0,Math.PI*2);g.arc(712,132,7,0,Math.PI*2);g.fill();
  g.strokeStyle='#4a2e1b';g.lineWidth=16;
  g.beginPath();g.moveTo(635,235);g.lineTo(520,165);g.stroke();
  g.fillStyle='#475569';g.beginPath();g.arc(512,160,28,0,Math.PI*2);g.fill();
  g.fillStyle='#fef08a';g.beginPath();g.arc(510,158,20,0,Math.PI*2);g.fill();
  return new THREE.CanvasTexture(c);
})();
const battleMural=new THREE.Mesh(new THREE.PlaneGeometry(7.2,3.4),new THREE.MeshBasicMaterial({map:battleMuralTex}));
battleMural.position.set(BM_X,BASEMENT_Y+2.7,BM_Z-BM_D/2+0.33);
secretGrp.add(battleMural);
msNorth.position.set(BM_X-5.1,BASEMENT_Y+3.0,BM_Z-BM_D/2+0.31);
msNorth.scale.setScalar(0.65);

for(const sx of[-21,-14,-7,7,14,21]){
  for(const sz of[MZ1+13,MZ1+20,MZ1+27]){
    cylBlock(0.55,10.2,0xe8dec8,sx,sz,5.1);
    box(1.5,0.45,1.5,0xd4cbb8,sx,0.22,sz);
    box(1.5,0.45,1.5,0xd4cbb8,sx,10.2,sz);
  }
}
for(const sz of[MZ1+14.5,MZ1+17.5,MZ1+21.5,MZ1+24.5,MZ1+28.5,MZ1+31.5]){
  for(const sx of[-17.5,-15.5,-11.5,-9.5,-4.5,-2.5,2.5,4.5,9.5,11.5,15.5,17.5]){
    box(1.15,0.65,0.95,0x7a1f1f,sx,0.32,sz);
    box(1.15,0.95,0.18,0x5c1515,sx,0.95,sz+0.38);
  }
}
const candelabraFlames=[];
function buildCandelabra(gx,gz){
  const grp=new THREE.Group();
  const brass=new THREE.MeshStandardMaterial({color:0xd4af37,metalness:0.8,roughness:0.3});
  const wax=new THREE.MeshLambertMaterial({color:0xfefce8});
  const flameMat=new THREE.MeshBasicMaterial({color:0xffb703});
  cyl(0.52,0.66,0.24,brass,0,0.12,0,14,grp);
  cyl(0.28,0.42,0.28,brass,0,0.36,0,12,grp);
  cyl(0.08,0.12,2.1,brass,0,1.45,0,10,grp);
  box(1.4,0.08,0.08,brass,0,2.25,0,grp);
  for(const ox of[-0.65,0,0.65]){
    const topY=ox===0?2.58:2.32;
    if(ox===0)cyl(0.07,0.08,0.3,brass,0,2.42,0,8,grp);
    cyl(0.16,0.12,0.08,brass,ox,topY,0,10,grp);
    cyl(0.065,0.07,0.52,wax,ox,topY+0.3,0,10,grp);
    const fl=new THREE.Mesh(new THREE.ConeGeometry(0.07,0.22,8),flameMat);
    fl.position.set(ox,topY+0.68,0);grp.add(fl);
    candelabraFlames.push(fl);
  }
  const cl=new THREE.PointLight(0xffb703,1.25,11);
  cl.position.set(0,3.1,0);grp.add(cl);
  grp.position.set(gx,0,gz);
  scene.add(grp);
}
for(const [gx,gz] of [
  [-18.5,STAGE_Z+2.5],[18.5,STAGE_Z+2.5],[-18.5,MZ2-4],[18.5,MZ2-4],
  [-10.5,MZ2-4],[10.5,MZ2-4],[-10.5,MZ1+16.5],[10.5,MZ1+16.5],
  [-10.5,MZ1+23.5],[10.5,MZ1+23.5],[-23.5,MZ1+18],[23.5,MZ1+18],
  [-23.5,MZ1+26],[23.5,MZ1+26],[-6.5,STAGE_Z+1.2],[6.5,STAGE_Z+1.2]
]){
  buildCandelabra(gx,gz);
}
/* گل‌های مخوف داخل دانشکده پزشکی */
const eerieFlowers=[];
function buildEerieFlower(fx,fz){
  const grp=new THREE.Group();
  const potMat=new THREE.MeshLambertMaterial({color:0x1f1924});
  const stemMat=new THREE.MeshLambertMaterial({color:0x1a331d});
  const petalMat=new THREE.MeshStandardMaterial({color:0x581c87,emissive:0x3b0764,roughness:0.4});
  const coreMat=new THREE.MeshBasicMaterial({color:0x22c55e});
  cyl(0.45,0.32,0.58,potMat,0,0.29,0,10,grp);
  cyl(0.06,0.09,1.15,stemMat,0,0.92,0,8,grp);
  const head=new THREE.Group();
  head.position.set(0,1.52,0);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    const petal=new THREE.Mesh(new THREE.ConeGeometry(0.18,0.56,5),petalMat);
    petal.position.set(Math.cos(a)*0.22,0.08,Math.sin(a)*0.22);
    petal.rotation.z=-Math.cos(a)*1.15;
    petal.rotation.x=Math.sin(a)*1.15;
    head.add(petal);
  }
  const eyeCore=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,8),coreMat);
  head.add(eyeCore);
  grp.add(head);
  grp.position.set(fx,0,fz);
  scene.add(grp);
  eerieFlowers.push(head);
}
for(const [fx,fz] of [
  [-5.2,MZ2-2.2],[5.2,MZ2-2.2],[-8.5,MZ2-2.2],[8.5,MZ2-2.2],
  [-13.5,STAGE_Z+3.2],[13.5,STAGE_Z+3.2],[-22,MZ1+14],[22,MZ1+14],
  [-13.5,MZ1+20],[13.5,MZ1+20],[-13.5,MZ1+27],[13.5,MZ1+27],
  [-6.2,MZ1+13],[6.2,MZ1+13]
]){
  buildEerieFlower(fx,fz);
}
for(const tx of[-10.5,10.5]){
  cyl(0.18,0.24,4.2,0x334155,tx,2.1,STAGE_Z+3.8,8);
  const flame=new THREE.Mesh(new THREE.SphereGeometry(0.35,8,8),new THREE.MeshBasicMaterial({color:0xff9800}));
  flame.position.set(tx,4.45,STAGE_Z+3.8);scene.add(flame);
}

buildAnatomyBuilding('ساختمان آناتومی ۱', -46, -6, 16, 16);
buildAnatomyBuilding('ساختمان آناتومی ۲', -46, 28, 16, 16);

/* کتابخانه و کلاس */
const LIB_X=48, LIB_Z=-2, LIB_W=20, LIB_D=28;
const LIB_SAND=0xd8c9a8;
building('',LIB_X,LIB_Z,LIB_W,LIB_D,'w',LIB_SAND,0x8a6a45);
wall(38,3,58,3,LIB_SAND,true);
for(const x of[43,48,53])for(const z of[-12,-7]){
  block(3.5,2.6,.8,0x5a3b22,x,z);[0xb8403a,0x2e6da4,0x4a8c4a].forEach((c,k)=>box(3.3,.5,.85,c,x,.55+k*.8,z))}
for(const x of[41,44,52,55])for(const z of[7,9.5])block(1.6,.9,.8,0x6b4a2b,x,z);
sign('کلاس آناتومی',6,48,2.5,11.75,Math.PI);
lamp(0xffd9a0,48,-5,.7);lamp(0xffffff,48,8,.5);

const fx=LIB_X-LIB_W/2;
box(1.1,6.8,13.6,LIB_SAND,fx+.2,6.8,LIB_Z);
box(1.1,3.4,5.0,LIB_SAND,fx+.2,1.7,LIB_Z-4.3);
box(1.1,3.4,5.0,LIB_SAND,fx+.2,1.7,LIB_Z+4.3);
box(1.3,.45,14.0,0xc7b694,fx+.2,10.35,LIB_Z);
const libHeaderTex=(()=>{
  const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');
  g.fillStyle='#d8c9a8';g.fillRect(0,0,512,256);
  g.fillStyle='#6e5e46';g.fillRect(28,58,48,48);g.fillRect(436,58,48,48);
  g.strokeStyle='#3d3121';g.lineWidth=4;g.strokeRect(32,62,40,40);g.strokeRect(440,62,40,40);
  g.strokeStyle='#2b241b';g.lineWidth=5;g.beginPath();g.arc(256,42,20,0,Math.PI*2);g.stroke();
  g.beginPath();g.arc(256,42,10,0,Math.PI*2);g.stroke();
  g.fillStyle='#241e16';g.textAlign='center';g.direction='rtl';
  g.font='bold 34px Vazirmatn,Tahoma';g.fillText('دانشکده پزشکی',256,112);
  g.font='bold 64px Vazirmatn,Tahoma';g.fillText('تالار ابن‌سینا',256,184);
  return new THREE.CanvasTexture(c);
})();
const hdrPlane=new THREE.Mesh(new THREE.PlaneGeometry(11.6,3.6),new THREE.MeshBasicMaterial({map:libHeaderTex}));
hdrPlane.position.set(fx-.38,8.55,LIB_Z);hdrPlane.rotation.y=-Math.PI/2;scene.add(hdrPlane);

function libGlassTex(){
  const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');
  const grd=g.createLinearGradient(0,0,0,256);
  grd.addColorStop(0,'#18352f');grd.addColorStop(0.55,'#254f44');grd.addColorStop(1,'#4d6b52');
  g.fillStyle=grd;g.fillRect(0,0,256,256);
  g.strokeStyle='#151d1a';g.lineWidth=5;
  for(let i=0;i<=8;i++){const p=i*32;g.beginPath();g.moveTo(p,0);g.lineTo(p,256);g.stroke();g.beginPath();g.moveTo(0,p);g.lineTo(256,p);g.stroke()}
  return new THREE.CanvasTexture(c);
}
const glassMat=new THREE.MeshBasicMaterial({map:libGlassTex()});
const glTop=new THREE.Mesh(new THREE.PlaneGeometry(8.6,4.0),glassMat);
glTop.position.set(fx-.37,4.9,LIB_Z);glTop.rotation.y=-Math.PI/2;scene.add(glTop);
for(const oz of[-3.2,3.2]){
  const glSide=new THREE.Mesh(new THREE.PlaneGeometry(2.2,2.9),glassMat);
  glSide.position.set(fx-.37,1.45,LIB_Z+oz);glSide.rotation.y=-Math.PI/2;scene.add(glSide);
}
box(.35,2.7,4.6,0x1f2226,fx-.52,4.55,LIB_Z);
box(.2,2.45,4.35,0x2e3136,fx-.62,4.55,LIB_Z);
for(const s of[-1,1]){
  const wz=LIB_Z+s*9.2;
  box(2.0,8.2,5.6,LIB_SAND,fx+.8,4.1,wz);
  const sideWin=new THREE.Mesh(new THREE.PlaneGeometry(1.1,6.0),new THREE.MeshBasicMaterial({map:anatWinTex(10,3,false)}));
  sideWin.position.set(fx-.22,4.1,wz);sideWin.rotation.y=-Math.PI/2;scene.add(sideWin);
}
for(let i=0;i<3;i++){
  const h=.12*(i+1);
  box(1.4-i*.35,h,10.6-i*1.2,0xaba69d,fx-1.15+i*.18,h/2,LIB_Z);
}
block(.75,1.25,.75,0x5a5d61,fx-1.0,LIB_Z+3.8);
cyl(.26,.22,.5,0x7d6546,fx-1.0,1.5,LIB_Z+3.8);
cyl(.55,.35,.95,0xf2efe9,fx-1.3,LIB_Z+4.8,.48);
const bush=new THREE.Mesh(new THREE.SphereGeometry(.62,8,6),M(0x2d6b34));
bush.position.set(fx-1.3,1.35,LIB_Z+4.8);scene.add(bush);
box(.65,.45,2.2,0xd9cf2b,fx-3.2,.45,LIB_Z-6.2);
box(.12,.6,2.2,0xd9cf2b,fx-3.5,.82,LIB_Z-6.2);
cyl(.06,.06,4.2,0xcccccc,fx+.2,12.4,LIB_Z-1.4);
[0x239f40,0xffffff,0xda0000].forEach((c,i)=>box(.04,.32,1.6,c,fx+.2,14.15-i*.32,LIB_Z-.6));
lamp(0xfff1cc,fx-3.5,LIB_Z,1.2,6.5);

/* دکه‌ی بقالی وحید (ضلع جنوبی) */
const SHOP_X=20, SHOP_Z=82, SHOP_W=6.4, SHOP_D=4.8;
let SX=SHOP_X,SZ=SHOP_Z;const shop0=[scene.children.length,solids.length,rooms.length,roofs.length];
rooms.push([SHOP_X, SHOP_Z, SHOP_W, SHOP_D]);
box(SHOP_W, 0.2, SHOP_D, 0x334155, SHOP_X, 0.1, SHOP_Z);
block(SHOP_W, 3.4, 0.3, 0x15803d, SHOP_X, SHOP_Z+SHOP_D/2, 1.7);
block(0.3, 3.4, SHOP_D, 0x16a34a, SHOP_X-SHOP_W/2, SHOP_Z, 1.7);
block(0.3, 3.4, SHOP_D, 0x16a34a, SHOP_X+SHOP_W/2, SHOP_Z, 1.7);
block(SHOP_W, 1.25, 0.7, 0x78350f, SHOP_X, SHOP_Z-SHOP_D/2+0.35, 0.62);
box(SHOP_W+1.2, 0.35, SHOP_D+1.4, 0xfacc15, SHOP_X, 3.55, SHOP_Z-0.3);roofs.push([SHOP_X,SHOP_Z-0.3,SHOP_W+1.2,SHOP_D+1.4,3.725]);
box(SHOP_W+1.3, 0.25, 0.35, 0xdc2626, SHOP_X, 3.35, SHOP_Z-SHOP_D/2-0.85);
sign('دکه‌ی بقالی وحید', 5.8, SHOP_X, 4.35, SHOP_Z-SHOP_D/2-0.6, Math.PI, '#166534', '#fef08a');
function makeHamburger(x,y,z){
  const g=new THREE.Group();
  cyl(0.24,0.22,0.08,0xd99b52,0,0.04,0,10,g);
  cyl(0.25,0.25,0.07,0x5c2c16,0,0.11,0,10,g);
  box(0.42,0.03,0.42,0xfacc15,0,0.155,0,g);
  cyl(0.24,0.24,0.03,0x22c55e,0,0.185,0,10,g);
  cyl(0.2,0.2,0.03,0xef4444,0,0.21,0,10,g);
  const top=new THREE.Mesh(new THREE.SphereGeometry(0.23,10,6,0,Math.PI*2,0,Math.PI/2),M(0xd99b52));
  top.position.set(0,0.22,0);g.add(top);
  g.position.set(x,y,z);scene.add(g);
}
function makeSandwich(x,y,z){
  const g=new THREE.Group();
  box(0.7,0.09,0.24,0xe5c185,0,0.045,0,g);
  box(0.68,0.06,0.22,0xb45309,0,0.11,0,g);
  box(0.68,0.03,0.22,0x22c55e,0,0.155,0,g);
  box(0.7,0.09,0.24,0xe5c185,0,0.21,0,g);
  g.position.set(x,y,z);scene.add(g);
}
function makeKebab(x,y,z){
  const g=new THREE.Group();
  box(0.85,0.04,0.28,0xf8fafc,0,0.02,0,g);
  for(const ox of [-0.08,0.08]){
    box(0.68,0.07,0.09,0x6b3216,0,0.08,ox,g);
  }
  cyl(0.06,0.06,0.16,0xef4444,-0.25,0.1,0.12,8,g);
  g.position.set(x,y,z);scene.add(g);
}
makeHamburger(SHOP_X-1.9, 1.25, SHOP_Z-SHOP_D/2+0.35);
makeHamburger(SHOP_X-1.2, 1.25, SHOP_Z-SHOP_D/2+0.35);
makeSandwich(SHOP_X-0.1, 1.25, SHOP_Z-SHOP_D/2+0.35);
makeSandwich(SHOP_X+0.8, 1.25, SHOP_Z-SHOP_D/2+0.35);
makeKebab(SHOP_X+1.9, 1.25, SHOP_Z-SHOP_D/2+0.35);
for(const sy of [1.45,2.2,2.85]){
  box(SHOP_W-0.8,0.1,0.65,0x5c3a21,SHOP_X,sy,SHOP_Z+SHOP_D/2-0.42);
}
makeHamburger(SHOP_X-1.8,1.5,SHOP_Z+SHOP_D/2-0.42);
makeSandwich(SHOP_X-0.5,1.5,SHOP_Z+SHOP_D/2-0.42);
makeKebab(SHOP_X+1.4,1.5,SHOP_Z+SHOP_D/2-0.42);
makeSandwich(SHOP_X-1.5,2.25,SHOP_Z+SHOP_D/2-0.42);
makeHamburger(SHOP_X+0.4,2.25,SHOP_Z+SHOP_D/2-0.42);
makeKebab(SHOP_X+1.7,2.25,SHOP_Z+SHOP_D/2-0.42);
for(const [fx,fc] of [[-1.8,0xfbbf24],[-0.6,0xef4444],[0.6,0x22c55e],[1.8,0x3b82f6]]){
  cyl(0.12,0.12,0.42,fc,SHOP_X+fx,3.1,SHOP_Z+SHOP_D/2-0.42,8);
}
lamp(0xfef08a, SHOP_X, SHOP_Z-1.2, 1.8, 3.0);
const vahidNpc=human(0x16a34a, 0x1e293b, 0xd9a47c);
tag(vahidNpc, 'وحید (فروشنده)', '#fef08a', 2.65);
vahidNpc.position.set(SHOP_X, 0, SHOP_Z+0.3);
vahidNpc.rotation.y=Math.PI;
/* تزیینات دکه و میز و صندلی */
const SEATS=[];
for(let i=0;i<8;i++)box(.95,.08,1.1,i%2?0xf8fafc:0xdc2626,SHOP_X-3.33+i*.95,3.02,SHOP_Z-SHOP_D/2-.75).rotation.x=-.35;
for(let i=0;i<13;i++)box(.16,.16,.16,[0xfde047,0x22c55e,0x3b82f6,0xef4444][i%4],SHOP_X-3.6+i*.6,2.66-(i%2)*.1,SHOP_Z-SHOP_D/2-1.25);
sign('🥤 نوشیدنی · ساندویچ · کباب', 3.6, SHOP_X, 2.35, SHOP_Z-SHOP_D/2-.02, Math.PI, '#7c2d12', '#fef3c7');
for(const [dx,c] of[[-2.7,0xf97316],[-1.8,0xef4444],[1.8,0x84cc16],[2.7,0xfacc15]]){
  box(.75,.45,.6,0x8b5a2b,SHOP_X+dx,.22,SHOP_Z-SHOP_D/2-.35);
  for(const ox of[-.2,0,.2])box(.18,.18,.4,c,SHOP_X+dx+ox,.53,SHOP_Z-SHOP_D/2-.35)}
for(const s of[-1,1]){
  const tx=SHOP_X+s*4.3,tz=SHOP_Z-7;
  block(1.4,.11,1.4,0xb45309,tx,tz,1.08);box(.17,1.05,.17,0x374151,tx,.53,tz);
  box(.2,.3,.2,0xef4444,tx-.27,1.28,tz);box(.55,.07,.55,0xf8fafc,tx+.24,1.17,tz);
  for(const k of[-1,1]){const cx=tx+k*1.4;
    box(.82,.13,.82,0x1d4ed8,cx,.65,tz);box(.13,.95,.82,0x1d4ed8,cx+k*.4,1.15,tz);
    for(const ox of[-.32,.32])for(const oz of[-.32,.32])box(.1,.6,.1,0x374151,cx+ox,.3,tz+oz);
    SEATS.push([s*4.3+k*1.4,-7,k])}
}
const shopParts=scene.children.slice(shop0[0]),shopSolids=solids.slice(shop0[1]),shopRooms=rooms.slice(shop0[2]),shopRoofs=roofs.slice(shop0[3]);
const shopAt=castle=>{const x=castle?54:SHOP_X,z=castle?-67:SHOP_Z,dx=x-SX,dz=z-SZ;SX=x;SZ=z;
  shopParts.forEach(o=>{o.position.x+=dx;o.position.z+=dz;o.updateMatrix()});shopSolids.forEach(a=>{a[0]+=dx;a[1]+=dx;a[2]+=dz;a[3]+=dz});
  [...shopRooms,...shopRoofs].forEach(a=>{a[0]+=dx;a[1]+=dz})};

/* خوابگاه چندطبقه جمال‌زاده */
const DORM_X=62, DORM_Z=60, DORM_W=24, DORM_D=18, DORM_FLOOR_H=5.2;
function buildDormitory(){
  const brick=0xb56b45, cream=0xe8dfc8, winMat=new THREE.MeshBasicMaterial({color:0x1b2228});
  const x1=DORM_X-DORM_W/2, x2=DORM_X+DORM_W/2, z1=DORM_Z-DORM_D/2, z2=DORM_Z+DORM_D/2;
  rooms.push([DORM_X,DORM_Z,DORM_W,DORM_D]);roofs.push([DORM_X,DORM_Z,DORM_W,DORM_D,DORM_FLOOR_H*3]);
  box(DORM_W,.2,DORM_D,0x8a7d6a,DORM_X,.05,DORM_Z);
  for(let fl=0;fl<3;fl++){
    const y=fl*DORM_FLOOR_H;
    box(DORM_W,.2,DORM_D,0xc9c0ad,DORM_X,y+DORM_FLOOR_H,DORM_Z);
    box(DORM_W,DORM_FLOOR_H,.4,fl%2?brick:cream,DORM_X,y+DORM_FLOOR_H/2,z1);
    box(DORM_W,DORM_FLOOR_H,.4,brick,DORM_X,y+DORM_FLOOR_H/2,z2);
    box(.4,DORM_FLOOR_H,DORM_D,cream,x2,y+DORM_FLOOR_H/2,DORM_Z);
    box(.45,DORM_FLOOR_H,6.5,brick,x1,y+DORM_FLOOR_H/2,DORM_Z-5.7);
    box(.45,DORM_FLOOR_H,6.5,brick,x1,y+DORM_FLOOR_H/2,DORM_Z+5.7);
    if(fl>0){
      box(.45,DORM_FLOOR_H,5.0,cream,x1,y+DORM_FLOOR_H/2,DORM_Z);
    }else{
      box(.6,1.1,5.6,cream,x1-.1,y+3.35,DORM_Z);
      box(.6,3.2,.7,cream,x1-.1,y+1.6,DORM_Z-2.5);
      box(.6,3.2,.7,cream,x1-.1,y+1.6,DORM_Z+2.5);
    }
    for(const oz of[-7.2,-4.4,4.4,7.2]){
      const wm=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.4),winMat);
      wm.position.set(x1-.25,y+2.1,DORM_Z+oz);wm.rotation.y=-Math.PI/2;scene.add(wm);
    }
    box(3.4,DORM_FLOOR_H,.28,0x475569,DORM_X-8.5,y+DORM_FLOOR_H/2,DORM_Z-8.2);
    box(.28,DORM_FLOOR_H,3.4,0x475569,DORM_X-6.8,y+DORM_FLOOR_H/2,DORM_Z-6.5);
    box(2.4,2.8,.18,0x1e293b,DORM_X-8.5,y+1.4,DORM_Z-4.8);
    for(const oz of[-5.8,-1.8,2.2,6.0]){
      for(const bx of[0.5,4.2]){
        box(2.1,.45,1.1,0x334155,DORM_X+bx,y+.35,DORM_Z+oz);
        box(1.9,.22,1.0,0xf1f5f9,DORM_X+bx,y+.65,DORM_Z+oz);
        box(.45,.18,.8,0x38bdf8,DORM_X+bx+.7,y+.82,DORM_Z+oz);
      }
      box(.8,.75,1.4,0x5a3b22,DORM_X+8.8,y+.45,DORM_Z+oz);
      box(.12,.85,1.45,0x111827,DORM_X+8.8,y+1.25,DORM_Z+oz);
      const scr=new THREE.Mesh(new THREE.PlaneGeometry(1.25,.7),new THREE.MeshBasicMaterial({color:0x1d4ed8}));
      scr.position.set(DORM_X+8.72,y+1.25,DORM_Z+oz);scr.rotation.y=-Math.PI/2;scene.add(scr);
    }
  }
  for(let i=0;i<5;i++){
    const h=.12*(i+1);
    box(1.8-i*.28,h,8.8-i*.5,0xd8d0be,x1-2.2+i*.35,h/2,DORM_Z);
  }
  sign('خوابگاه دانشجویی جمال‌زاده',5.6,x1-.45,4.1,DORM_Z,-Math.PI/2,'#e8dfc8','#2b241b');
  sign('آسانسور خوابگاه',2.4,DORM_X-8.5,2.5,DORM_Z-6.5,Math.PI/2,'#1e293b','#e8c04a');
  lamp(0xffefc2,DORM_X,DORM_Z,1.1,2.8);
  lamp(0xffefc2,DORM_X,DORM_Z,1.0,2.8+DORM_FLOOR_H);
  lamp(0xffefc2,DORM_X,DORM_Z,1.0,2.8+DORM_FLOOR_H*2);
}
buildDormitory();

/* دانشکده داروسازی */
const PHAR_X=-52, PHAR_Z=54, PHAR_W=22, PHAR_D=18;
function buildPharmacy(){
  const sage=0x8ba399;
  const x1=PHAR_X-PHAR_W/2, x2=PHAR_X+PHAR_W/2, z1=PHAR_Z-PHAR_D/2, z2=PHAR_Z+PHAR_D/2;
  rooms.push([PHAR_X,PHAR_Z,PHAR_W,PHAR_D]);
  box(PHAR_W,.15,PHAR_D,0xc9d2d0,PHAR_X,.05,PHAR_Z);
  box(PHAR_W+.4,.4,PHAR_D+.4,sage,PHAR_X,8.4,PHAR_Z);roofs.push([PHAR_X,PHAR_Z,PHAR_W+0.4,PHAR_D+0.4,8.6]);
  wall(x1,z1,x2,z1,sage,false,8.4);
  wall(x1,z2,x2,z2,sage,false,8.4);
  wall(x1,z1,x1,z2,sage,false,8.4);
  wall(x2,z1,x2,z2,sage,true,8.4);
  const tileTex=(()=>{
    const c=document.createElement('canvas');c.width=512;c.height=320;const g=c.getContext('2d');
    g.fillStyle='#e6d9b8';g.fillRect(0,0,512,320);
    g.strokeStyle='#1f3b8c';g.lineWidth=18;g.strokeRect(12,12,488,296);
    g.fillStyle='#1e3a8a';
    g.beginPath();g.moveTo(60,260);g.lineTo(130,60);g.lineTo(382,60);g.lineTo(452,260);g.closePath();g.fill();
    g.strokeStyle='#e8c04a';g.lineWidth=6;g.stroke();
    g.fillStyle='#ffffff';g.textAlign='center';g.direction='rtl';
    g.font='bold 42px Vazirmatn,Tahoma';g.fillText('دانشکده داروسازی',256,145);
    g.font='bold 30px Vazirmatn,Tahoma';g.fillText('مرکز تحقیقات علوم دارویی',256,210);
    return new THREE.CanvasTexture(c);
  })();
  const ex=x2+.25;
  const tp=new THREE.Mesh(new THREE.PlaneGeometry(10.5,4.2),new THREE.MeshBasicMaterial({map:tileTex}));
  tp.position.set(ex,5.9,PHAR_Z);tp.rotation.y=Math.PI/2;scene.add(tp);
  for(const oz of[-5.8,5.8]){
    cyl(2.2,2.2,.9,0xa3a8a5,ex+1.2,.45,PHAR_Z+oz);
    const bush=new THREE.Mesh(new THREE.SphereGeometry(2.1,8,6),M(0x2d5e32));
    bush.position.set(ex+1.2,1.6,PHAR_Z+oz);scene.add(bush);
  }
  for(const lz of[-4.2,4.2]){
    block(7.5,.95,1.8,0xdbe4e8,PHAR_X+1.5,PHAR_Z+lz);
    box(7.7,.12,1.95,0x2b363c,PHAR_X+1.5,1.0,PHAR_Z+lz);
    cyl(.18,.28,.55,0x38bdf8,PHAR_X-0.8,1.32,PHAR_Z+lz-.3);
    cyl(.16,.24,.48,0x22c55e,PHAR_X+0.2,1.29,PHAR_Z+lz+.25);
    cyl(.14,.22,.42,0xf97316,PHAR_X+1.2,1.26,PHAR_Z+lz-.2);
    cyl(.2,.26,.6,0xa855f7,PHAR_X+2.4,1.35,PHAR_Z+lz+.3);
    box(.45,.55,.45,0x1e293b,PHAR_X+3.9,1.32,PHAR_Z+lz);
    box(.18,.45,.18,0x94a3b8,PHAR_X+3.9,1.72,PHAR_Z+lz+.12);
  }
  block(4.2,.95,1.8,0xe2e8f0,PHAR_X-5.2,PHAR_Z);
  box(4.4,.12,1.95,0x334155,PHAR_X-5.2,1.0,PHAR_Z);
  box(.9,.6,.6,0xf1f5f9,PHAR_X-5.2,1.35,PHAR_Z-.3);
  for(const oz of[-5.2,-1.6,2.0,5.6]){
    block(1.1,2.8,2.8,0xf8fafc,x1+1.0,PHAR_Z+oz);
    for(const sy of[0.7,1.4,2.1]){
      box(.9,.22,2.4,0x0ea5e9,x1+1.05,sy,PHAR_Z+oz);
      box(.35,.32,.45,0xef4444,x1+1.15,sy+.25,PHAR_Z+oz-.6);
      box(.35,.32,.45,0x22c55e,x1+1.15,sy+.25,PHAR_Z+oz);
      box(.35,.32,.45,0xfacc15,x1+1.15,sy+.25,PHAR_Z+oz+.6);
    }
  }
  lamp(0xe0f7ff,PHAR_X,PHAR_Z,1.4,3.8);
  lamp(0xfff1c4,ex+2.5,PHAR_Z,1.0,4.5);
}
buildPharmacy();

/* درخت‌ها */
const treeCoords=[
  [-8,30],[8,30],[-15,-18],[15,-18],
  [-22,30],[22,30],[36,26],[-30,-30],[30,-30],
  [-12,35],[12,35],[-16,24],[16,24],
  [-42,36],[-36,38],[-26,38],[26,38],[38,36],[42,24],[42,-20],
  [-42,-26],[-22,-36],[22,-36],[38,-28],[-18,-28],[18,-28],
  [-20,16],[20,33],[40,14],[40,-34],[-42,16]
].filter(([x,z])=>!rooms.some(([cx,cz,w,d])=>x>cx-w/2-1.6&&x<cx+w/2+1.6&&z>cz-d/2-1.6&&z<cz+d/2+1.6));
const leafGeo=new THREE.SphereGeometry(1.7,8,6);
treeCoords.forEach(([x,z],i)=>{if(z<-75)return;
  const th=2.4+(i%3)*.5;
  block(.55,th,.55,0x4a3322,x,z,th/2);
  const s=.9+(i%4)*.15;
  const col=i%2?0x2f5d33:0x3b7040;
  const l=new THREE.Mesh(leafGeo,M(col));
  l.position.set(x,th+1.0,z);l.scale.setScalar(s);scene.add(l);
  const l2=new THREE.Mesh(leafGeo,M(0x28522c));
  l2.position.set(x+.4,th+1.9,z-.2);l2.scale.setScalar(s*.65);scene.add(l2);
});

const bushGeo=new THREE.SphereGeometry(1.1,7,5);
for(let p=-92;p<=92;p+=14){
  const borders=[[p,-95],[p,95],[-95,p],[95,p]];
  borders.forEach(([bx,bz],bi)=>{if(bz<-75)return;
    if(rooms.some(([cx,cz,w,d])=>bx>cx-w/2-2.2&&bx<cx+w/2+2.2&&bz>cz-d/2-2.2&&bz<cz+d/2+2.2))return;
    const th=2.6+(Math.abs(p+bi)%3)*.55;
    block(.5,th,.5,0x4a3322,bx,bz,th/2);
    const l=new THREE.Mesh(leafGeo,M((bi+p)%2?0x2a5630:0x386a3c));
    l.position.set(bx,th+1.1,bz);l.scale.setScalar(1.05+(bi%2)*.15);scene.add(l);
    const b1=new THREE.Mesh(bushGeo,M(0x2f6033));
    const ox=Math.abs(bx)===95?0:3.6, oz=Math.abs(bz)===95?0:3.6;
    b1.position.set(bx+ox,0.65,bz+oz);b1.scale.set(1.15,0.8,1.15);scene.add(b1);
    const b2=new THREE.Mesh(bushGeo,M(0x3b743f));
    b2.position.set(bx-ox,0.55,bz-oz);b2.scale.set(0.95,0.7,0.95);scene.add(b2);
  });
}

const innerIrregTrees=[
  [-86,-82],[-70,-88],[-54,-84],[-36,-89],[-18,-83],[4,-88],[22,-84],[44,-89],[66,-83],[84,-86],
  [-88,80],[-72,86],[-56,82],[-38,87],[-16,84],[8,88],[26,83],[48,87],[68,82],[86,85],
  [-85,-42],[-89,-2],[86,-58],[88,-32],[84,-8],[87,22],[85,46],[88,72]
];
innerIrregTrees.forEach(([tx,tz],i)=>{if(tz<-75)return;
  if(rooms.some(([cx,cz,w,d])=>tx>cx-w/2-2.2&&tx<cx+w/2+2.2&&tz>cz-d/2-2.2&&tz<cz+d/2+2.2))return;
  const th=2.2+(i%4)*.45;
  block(.5,th,.5,0x4a3322,tx,tz,th/2);
  const l=new THREE.Mesh(leafGeo,M(i%2?0x2d5e32:0x3f7543));
  l.position.set(tx,th+1.0,tz);l.scale.setScalar(.95+(i%3)*.18);scene.add(l);
  const l2=new THREE.Mesh(leafGeo,M(0x254f2a));
  l2.position.set(tx+(i%2?.45:-.45),th+1.85,tz+.25);l2.scale.setScalar(.62+(i%2)*.1);scene.add(l2);
});

/* راهروهای ستون‌دار */
function buildColonnade(x1,z1,x2,z2){
  const len=Math.hypot(x2-x1,z2-z1),ang=Math.atan2(x2-x1,z2-z1);
  const steps=Math.max(2,Math.floor(len/6));
  const grp=new THREE.Group();
  grp.position.set((x1+x2)/2,0,(z1+z2)/2);
  grp.rotation.y=ang;
  box(4.2,.3,len,0xe8e2d0,0,3.9,0,grp);
  box(4.0,.08,len,0xb8b0a0,0,.04,0,grp);
  for(let i=0;i<=steps;i++){
    const z=-len/2+(i/steps)*len;
    cyl(.26,.26,3.9,0xede7d6,-1.7,1.95,z,8,grp);
    cyl(.26,.26,3.9,0xede7d6,1.7,1.95,z,8,grp);
  }
  scene.add(grp);
}
buildColonnade(-46, 2, -46, 20);
buildColonnade(-74, 2, -74, 20);
buildColonnade(-54, -6, -74, -6);
buildColonnade(-54, 28, -74, 28);
buildColonnade(36, -2, 36, -24);
buildColonnade(36, -24, 10, -24);

/* دیالوگ‌ها */
const norouziLines=['استاد جون هر چی بگید درسته! من همیشه پشت سر شما ازتون تعریف می‌کنم، حتی وقتی خوابید!','بله قربان! هر چی شما بفرمایید عین حقیقته، حتی اگه بگید زامبیا مهربونن!','من حاضرم نمره‌ی کل ترم رو فدای یه لبخند شما کنم، قربان!'];
const ehsanLines=[
  'من با یه انگشت چنگیز رو می‌ذارم تو جیبم! قورباغه‌ی کوانتومی شمشیرمو قرض گرفته!',
  'دیدی چطور باد رو با پلک زدن کنترل کردم؟ زامبیا از سایه‌ی جوراب من می‌ترسن!',
  'فلسفه‌ی تشریحِ خیارچنبر رو فقط من بلدم... اگه شمشیرمو دربیارم کهکشون می‌ترکه!',
  'من رئیسم، من قوی‌ترینم! الان فقط دارم انرژی‌مو با نفس کشیدن داخل سوراخ بینی چپ شارژ می‌کنم!',
  'یه بار دو تا جسد اومدن سمتم، باهاشون درباره‌ی نرخ تورم موز بحث کردم، خودشون رفتن سردخونه!'
];

/* گربه‌ها و گنجشک‌ها */
const cats=[], sparrows=[];
function createCat(x,z,col){
  const g=new THREE.Group();
  box(.32,.28,.58,col,0,.22,0,g);
  box(.28,.24,.26,col,0,.38,.32,g);
  box(.08,.12,.06,col,-.09,.54,.36,g);
  box(.08,.12,.06,col,.09,.54,.36,g);
  const tail=box(.06,.06,.38,col,0,.34,-.42,g);tail.rotation.x=0.55;
  g.position.set(x,0,z);scene.add(g);
  return {g,x,z,tx:x,tz:z,t:Math.random()*4};
}
// cats removed

function createSparrow(x,y,z){
  const g=new THREE.Group();
  box(.18,.16,.28,0x78350f,0,0,0,g);
  box(.12,.12,.12,0x92400e,0,.08,.16,g);
  const wl=box(.28,.04,.14,0x451a03,-.2,.04,0,g);
  const wr=box(.28,.04,.14,0x451a03,.2,.04,0,g);
  g.position.set(x,y,z);scene.add(g);
  return {g,wl,wr,x,y,z,ang:Math.random()*6.28,rad:10+Math.random()*25,spd:0.4+Math.random()*0.4,cx:x,cz:z};
}
for(let i=0;i<10;i++)sparrows.push(createSparrow((Math.random()-0.5)*70,6+Math.random()*7,(Math.random()-0.5)*70));

/* خفاش‌های راهرو (وقتی وارد راهرو می‌شوی پرواز می‌کنند) */
const corridorBats=[];
let corridorBatsTriggered=false;
const corridorZones=[
  {x:-46,z:11,w:9,d:24},
  {x:-74,z:11,w:9,d:24},
  {x:-64,z:-6,w:26,d:9},
  {x:-64,z:28,w:26,d:9},
  {x:36,z:-13,w:9,d:28},
  {x:23,z:-24,w:32,d:9},
  {x:0,z:-28,w:18,d:16}
];
function createBat(x,y,z){
  const g=new THREE.Group();
  const bodyMat=new THREE.MeshLambertMaterial({color:0x1e1624});
  const wingMat=new THREE.MeshLambertMaterial({color:0x2d1b38,side:THREE.DoubleSide});
  box(.16,.14,.3,bodyMat,0,0,0,g);
  box(.12,.11,.12,bodyMat,0,.04,.18,g);
  for(const ex of[-.04,.04])box(.03,.03,.02,eyeRed,ex,.06,.24,g);
  const wl=new THREE.Group();wl.position.set(-.08,.02,0);
  const lWing=box(.42,.03,.24,wingMat,-.21,0,0,wl);
  wl.add(lWing);
  const wr=new THREE.Group();wr.position.set(.08,.02,0);
  const rWing=box(.42,.03,.24,wingMat,.21,0,0,wr);
  wr.add(rWing);
  g.add(wl,wr);
  g.position.set(x,y,z);
  scene.add(g);
  return {g,wl,wr,cx:x,baseY:y,cz:z,ang:Math.random()*Math.PI*2,rad:1.6+Math.random()*2.4,spd:2.2+Math.random()*1.4,active:false,energy:0};
}
corridorZones.forEach((zn,zi)=>{
  for(let i=0;i<2;i++){
    const a=(i/2)*Math.PI*2+zi;
    const bx=zn.x+Math.cos(a)*2.2;
    const bz=zn.z+Math.sin(a)*2.2;
    corridorBats.push(createBat(bx,2.8+(i%2)*.55,bz));
  }
});

/* کلاغ‌های داخل دانشکده پزشکی */
const medCrows=[];
const crowSpots=[]; // crows removed
crowSpots.forEach(([cx,cz,cy],i)=>{
  const g=new THREE.Group();
  const cMat=new THREE.MeshLambertMaterial({color:0x111318});
  const beakMat=new THREE.MeshLambertMaterial({color:0xeab308});
  box(.22,.2,.38,cMat,0,0,0,g);
  box(.15,.15,.16,cMat,0,.1,.22,g);
  box(.05,.05,.14,beakMat,0,.09,.34,g);
  const wl=new THREE.Group();wl.position.set(-.11,.04,0);
  box(.48,.04,.26,cMat,-.24,0,0,wl);
  const wr=new THREE.Group();wr.position.set(.11,.04,0);
  box(.48,.04,.26,cMat,.24,0,0,wr);
  g.add(wl,wr);
  g.position.set(cx,cy,cz);
  scene.add(g);
  medCrows.push({g,wl,wr,cx,cy,cz,ang:i*1.1,rad:2.2+(i%3)*1.1,spd:0.9+i*0.08,flapPhase:i*1.4});
});

/* آدم‌ها */
const npcs=[
  ['نگهبان رحیم',4,33,0x24406b,'جلالی! جسدهای سردخونه زنده شدن! شمشیر افسانه‌ای داخل دانشکده‌ی پزشکی پنهان شده، باید دنبالش بگردی! فقط فرد برگزیده می‌تونه برش داره.'],
  ['دکتر رضایی',-6,-3,0xf4f4f0,'من استاد آناتومی‌ام! اونا از ساختمونای آناتومی بیرون میان. ضربه بزن و با کلیک راست دفاع کن!'],
  ['پرستار مریم',31,6,0x2fa58e,'برای هر ۵ سکه، ۵۰ تا جون بهت می‌دم! نزدیکم شو و E بزن.',true],
  ['نگار (دانشجو)',10,17,0xc0568a,'همه‌ی دانشجوها پشتتن جلالی! بعد ۷ ضربه با شمشیر می‌تونی با Q موج انرژی شلیک کنی.'],
  ['مهسا (دانشجو)',13,-11,0xd18a2e,'دکتر کاشانی و دکتر دوستی از دو طرف جداگانه حمله می‌کنن تا کمکت کنن.'],
  ['گنده گوز',-11,8,0xe67e22,ehsanLines,false],
  ['نوروزی',-4,16,0x2e7d32,norouziLines,false],
  ['اکبر سلطانی',41,-48,0x8b1e24,['گوساله بی‌شعور! تکلیف تفکر نقادانه رو هنوز نفرستادی عوضی؟! همین الان بفرست وگرنه میندازمت بیرون!','مرتیکه حروم‌زاده و تنبل! هنوز تکلیف تفکر نقادانه نیومده تو ایمیلم، آشغال!','اگه تا فردا تحلیل تفکر نقادانه رو نفرستی، با خود چنگیز میام سراغت دلقک!'],false],
  ['رئیس کرمی',-2.2,STAGE_Z,0x1e293b,['جلالی! من رئیس دانشگاهم. راز شمشیر افسانه‌ای وسط سن مخفی شده... فقط فرد برگزیده می‌تونه برش داره!','دانشگاه به تو نیاز داره پسرم، عجله کن!'],false],
  ['پورغریب',2.2,STAGE_Z,0x334155,['من معاون رئیس کرمی هستم. برو بالای سن و دکمه‌ی مخفی وسط سن رو بزن تا راه پله زیرزمین باز بشه!','فقط فرد برگزیده می‌تونه شمشیر افسانه‌ای رو از روی میز باستانی زیرزمین برداره.'],false]
].map(([name,x,z,color,line,heal])=>{
  const g=human(color,0x222233,0xd9a47c);if(/دانشجو/.test(name))box(.4,.5,.22,0x333b4f,0,1.3,-.28,g);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:label(name,'transparent',name==='گنده گوز'?'#ffb347':name==='نوروزی'?'#a5f3fc':(name==='رئیس کرمی'||name==='پورغریب')?'#fde047':'#ffe08a')}));
  s.scale.set(1.6,.4,1);s.position.y=2.55;g.add(s);
  return{g,name,x,z,line,heal,t:0,w:0,tx:x,tz:z}});

/* شمشیر و تیرکمون */
function sword(){const g=new THREE.Group();
  box(.09,1.1,.03,new THREE.MeshLambertMaterial({color:0xdfefff,emissive:0x3366aa}),0,.7,0,g);
  box(.38,.07,.09,0xe8c04a,0,.13,0,g);box(.07,.24,.07,0x4a2a12,0,-.02,0,g);box(.11,.09,.11,0xe8c04a,0,-.17,0,g);return g}
const relic=sword();relic.position.set(BM_ALTAR_X,BASEMENT_Y+2.05,BM_ALTAR_Z);relic.rotation.z=Math.PI/2;secretGrp.add(relic);
function makeBow(){
  const g=new THREE.Group();
  const wood=0x6b4423,str=0xe2e8f0;
  box(.08,.9,.08,wood,0,0,0,g);
  box(.08,.45,.08,wood,0,.55,-.14,g);
  box(.08,.45,.08,wood,0,-.55,-.14,g);
  box(.02,1.25,.02,str,0,0,-.28,g);
  return g;
}
const bowRelic=makeBow();bowRelic.position.set(TOWER_X,TOWER_TOP+1.2,TOWER_Z);scene.add(bowRelic);
let me=human(0x2c5d8f,0x222233,0xd9a47c),mySword=holdSword(me);
let medCoatMesh=box(.68,.95,.4,0xf8fafc,0,1.15,0,me);medCoatMesh.visible=false;
let myBow=makeBow();myBow.scale.setScalar(.85);myBow.position.set(0,-.65,.12);myBow.visible=false;me.arms[0].add(myBow);
tag(me,'جلالی','#8fd0ff');

let imamMorteza=null;
const allies=[
  ['دکتر کاشانی',0xf4f4f0,'#9fffb0',-1],
  ['دکتر دوستی',0x2b7fb8,'#9fe8ff',1]
].map(([n,c,f,side])=>{
  const g=human(c,0x222233,0xd9a47c);tag(g,n,f);holdSword(g);g.visible=false;
  return Object.assign(g,{name:n,cd:0,sw:0,w:0,side,target:null,hp:100,maxHp:100,dead:false})});

/* مسیریابی و برخورد */
const inMedSanctuary=(x,z)=>x>MX1-0.4&&x<MX2+0.4&&z>MZ1-0.4&&z<MZ2+0.4;
function keepOutOfPond(pos,r=0.8){
  if(pos.x>-11-r&&pos.x<11+r&&pos.z>10-r&&pos.z<26+r){
    const dl=Math.abs(pos.x-(-11-r)),dr=Math.abs((11+r)-pos.x),dt=Math.abs(pos.z-(10-r)),db=Math.abs((26+r)-pos.z);
    const m=Math.min(dl,dr,dt,db);
    if(m===dl)pos.x=-11-r;else if(m===dr)pos.x=11+r;else if(m===dt)pos.z=10-r;else pos.z=26+r;
  }
}
const free=(x,z,r,y=0)=>inBasement?(Math.abs(x-BM_X)<BM_W/2-0.5-r&&Math.abs(z-BM_Z)<BM_D/2-0.5-r):(Math.abs(x)<=99&&z<=99&&z>=ZMIN&&!solids.some(s=>x>s[0]-r&&x<s[1]+r&&z>s[2]-r&&z<s[3]+r&&y<(s[4]!==undefined?s[4]:99)&&(s[5]===undefined||y>s[5])));

function wallBlocks(x1,y1,z1,x2,y2,z2){
  const steps=Math.max(2,Math.ceil(Math.hypot(x2-x1,z2-z1)/0.6));
  for(let i=1;i<steps;i++){
    const t=i/steps;
    const x=x1+(x2-x1)*t, y=y1+(y2-y1)*t, z=z1+(z2-z1)*t;
    if(!free(x,z,0.12,y))return true;
  }
  return false;
}
let railed=null;
function move(p,dx,dz,r=.45,y=0){const ok=(x,z)=>free(x,z,r,p===P?y+stepUp(p.x,p.z):y)&&!(p===P&&railed&&railed(x,z,y,p.x,p.z));if(ok(p.x+dx,p.z))p.x+=dx;if(ok(p.x,p.z+dz))p.z+=dz}
const N=200,NZ=400,blocked=new Uint8Array(N*NZ),dist=new Int32Array(N*NZ),queue=new Int32Array(N*NZ);
function reflow(){for(let i=0;i<N*NZ;i++){const gx=i%N-99.5,gz=(i/N|0)-299.5;blocked[i]=(!free(gx,gz,.4)||inMedSanctuary(gx,gz))?1:0;}}
reflow();
const idx=(x,z)=>Math.max(0,Math.min(N*NZ-1,(Math.floor(z)+300)*N+Math.floor(x)+100));
function flow(){
  dist.fill(1e6);let h=0,t=0;const s=idx(P.x,P.z);dist[s]=0;queue[t++]=s;
  while(h<t){const c=queue[h++];for(const n of[c-1,c+1,c-N,c+N])if(n>=0&&n<N*NZ&&!blocked[n]&&dist[n]>dist[c]+1){dist[n]=dist[c]+1;queue[t++]=n}}}

/* وضعیت بازی */
const P={x:0,z:64},keys={},waves=[6,9,12,15,18,20,22,24,26,18];
let yaw=0,pitch=0,joy=null,look=null,mx=0,my=0,hp=100,wave=0,kills=0,armed=false,playing=false,swing=0,msgT=0,ft=0,bobT=0,face=Math.PI,py=0,vy=0,mv=0,target=null,zombies=[],beams=[],ac;
let hitCount=0,beamReady=false,blocking=false,aiming=false,runToggle=false;
let hasBow=false,weapon='sword',onTower=false,onMedRoof=false,onAnat1Roof=false,dormFloor=0,zipAnim=null,arrows=[],bowHits=0,fireArrowReady=false;
let fanGirls=[],winAnimT=0,winMsgIdx=0,winMsgTimer=0,winPhase=0;
let horse=null,mounted=false,horseBob=0,horseYaw=0,horseSpawned=false;
let dragon=null,mountedDragon=false,dragonSpawned=false,dragonYaw=0,dragonBob=0,dragonFireballs=[],dragonCd=0,dragonShots=0,kneelingChangiz=null;
let zombieDragons=[],zombieDragonSpawnedWaves=new Set(),zombieDragonFireballs=[],zombieDragonBob=0;
let stamina=100,stamExhausted=false,deathCount=0,retryWave=0,paused=false;
let skelBirds=[],skelBirdSpawnedWaves=new Set(),skelBirdBob=0;
let waveDelay=0, food=100, coins=0;
const FOOD_MENU=[
  ['املت',Math.max(1,Math.round(5*0.75*0.5)),25],
  ['الویه',Math.max(1,Math.round(7*0.75*0.5)),35],
  ['ساندویچ بندری',Math.max(1,Math.round(10*0.75*0.5)),50],
  ['جوجه',Math.max(1,Math.round(12*0.75*0.5)),65],
  ['همبرگر',Math.max(1,Math.round(12*0.75*0.5)),65],
  ['کباب',Math.max(1,Math.round(13*0.75*0.5)),80],
  ['پیتزا',Math.max(1,Math.round(15*0.75*0.5)),100]
];
let hasArmor=false, armorHp=0;
let hasHippocratesShield=false, akbarQuizDone=false, akbarQuizIdx=0;
let punchType=0, myShieldMesh=null;
function damageDragon(dmg){
  if(!dragon||dragon.dead)return;
  dragon.hp-=dmg;
  $('red').style.opacity=.35;beep(110,'sawtooth',.25);
  if(dragon.hp<=0){
    dragon.hp=0;dragon.dead=true;dragon.g.visible=false;
    if(mountedDragon){
      mountedDragon=false;py=getFloorY(P.x,P.z);vy=0;
    }
    beep(80,'sawtooth',.5);
    say('🐉💔 اژدهای کوچک کشته شد! با اتمام این مرحله دوباره ریسپاون می‌شود.',4.5);
  }
}
const guarded=d=>blocking?Math.ceil(d*(hasHippocratesShield?.2:ARM.s?.3:.5)):d;
function takeDmg(dmg){
  if(mountedDragon&&dragon&&!dragon.dead){damageDragon(dmg);return;}
  if(hasArmor&&armorHp>0){
    const used=Math.min(armorHp,dmg);
    armorHp-=used; dmg-=used;
    if(armorHp<=0){hasArmor=false;medCoatMesh.visible=false;say('⚠️ روپوش پزشکی پاره شد! باید دوباره بخری.',3.5);}
  }
  if(dmg>0)hp-=dmg;
  $('red').style.opacity=.45;beep(90,'sawtooth',.3);
}
function updateFoodCoinHUD(){
  $('foodFill').style.width=Math.max(0,food)+'%';
  $('foodFill').style.background=food<=0?'#ef4444':'linear-gradient(90deg,#f97316,#facc15)';
  $('foodTxt').textContent=food<=0?'گرسنه!':fa(Math.ceil(food))+'٪';
  $('coinTxt').textContent=fa(coins);
}
function openShop(){
  paused=true;if(document.exitPointerLock)document.exitPointerLock();
  $('shopCoins').textContent=fa(coins);
  const boxEl=$('shopItems');boxEl.innerHTML='';
  FOOD_MENU.forEach(([name,price,gain])=>{
    const b=document.createElement('button');
    b.style.cssText='font-size:14px;padding:8px 14px;background:#1e293b;color:#f8fafc;border:1px solid #e8c04a55;display:flex;justify-content:space-between;align-items:center';
    b.innerHTML=`<span>${name} (+${fa(gain)}٪ غذا)</span><span style="color:#facc15">${fa(price)} سکه</span>`;
    b.onclick=()=>{
      if(coins<price){say('سکه کافی نداری!',2);return;}
      coins-=price;food=Math.min(100,food+gain);updateFoodCoinHUD();
      $('shopCoins').textContent=fa(coins);
      beep(680,'triangle',.15);say(`${name} خریدی و خوردی!`,2);
    };
    boxEl.appendChild(b);
  });
  if(wave>=5){
    const ab=document.createElement('button');
    ab.style.cssText='font-size:14px;padding:8px 14px;background:#0f766e;color:#f8fafc;border:1px solid #5eead4;display:flex;justify-content:space-between;align-items:center';
    ab.innerHTML=`<span>🥼 روپوش پزشکی (زره +۵۰ جون)</span><span style="color:#facc15">۱۵ سکه</span>`;
    ab.onclick=()=>{
      if(hasArmor&&armorHp>=50){say('روپوش پزشکی سالمه!',2);return;}
      if(coins<15){say('سکه کافی نداری! (۱۵ سکه لازمه)',2);return;}
      coins-=15;hasArmor=true;armorHp=50;medCoatMesh.visible=true;
      updateFoodCoinHUD();$('shopCoins').textContent=fa(coins);
      beep(780,'triangle',.25);say('🥼 روپوش پزشکی پوشیدی! (+۵۰ جون زره)',3);
    };
    boxEl.appendChild(ab);
  }
  $('shopOv').style.display='flex';
}
$('closeShop').onclick=()=>{$('shopOv').style.display='none';paused=false;};

function beep(f,type,d){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();
  o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f/3,t+d);
  g.gain.setValueAtTime(.1,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(ac.destination);o.start();o.stop(t+d)}
function say(t,s=5){$('msg').textContent=t;$('msg').style.display='block';msgT=s}
function updateChargeHUD(){
  if(weapon==='bow'){
    $('hitTxt').textContent=fireArrowReady?'تیر آتشین آماده! (Q)':`تیرکمون ${fa(bowHits)}/۷`;
    $('chargeFill').style.width=(fireArrowReady?100:bowHits*(100/7))+'%';
    $('shot').style.display=(hasBow&&fireArrowReady)?'flex':'none';
    $('shot').innerHTML='🔥<br>آتشین';
    $('atk').textContent='🏹';
    $('blk').textContent='🛡️';
  }else if(weapon==='fists'){
    $('blk').textContent='🛡️';
    $('hitTxt').textContent='دست خالی (مشت)';
    $('chargeFill').style.width='0%';
    $('shot').style.display='none';
    $('atk').textContent='👊';
  }else{
    $('blk').textContent='🛡️';
    $('hitTxt').textContent=beamReady?'آماده! (Q)':`${fa(hitCount)}/۷`;
    $('chargeFill').style.width=(beamReady?100:hitCount*(100/7))+'%';
    $('shot').style.display=(armed&&beamReady)?'flex':'none';
    $('shot').innerHTML='⚡<br>شلیک';
    $('atk').textContent='⚔️';
  }
  $('sw').style.display=(armed||hasBow||mountedDragon)?'flex':'none';
}
function switchWeapon(){
  if(!playing)return;
  if(mountedDragon){
    if(weapon==='fists'){
      say('در حالت اژدها فقط می‌توانی از حالت عادی (دست خالی) استفاده کنی.',2);
    }else{
      weapon='fists';blocking=false;aiming=false;updateChargeHUD();
    }
    return;
  }
  const opts=['fists'];
  if(armed)opts.push('sword');
  if(hasBow)opts.push('bow');
  if(opts.length<=1)return;
  const idx=opts.indexOf(weapon);
  weapon=opts[(idx+1)%opts.length];
  blocking=false;aiming=false;
  beep(520,'triangle',.1);
  updateChargeHUD();
  say(weapon==='bow'?'🏹 تیرکمون انتخاب شد':weapon==='fists'?'👊 دست خالی (مشت) انتخاب شد':'⚔️ شمشیر انتخاب شد',1.5);
}
function shootArrow(isFire=false){if(downed)return;
  if(!playing||!hasBow)return;
  if(isFire){
    if(!fireArrowReady)return;
    fireArrowReady=false;bowHits=0;updateChargeHUD();
    beep(620,'sawtooth',.35);
    say('🔥 تیر آتشین شلیک شد!',2);
  }else{
    beep(480,'triangle',.12);
  }
  const g=new THREE.Group();
  box(.06,.06,1.1,isFire?0xff4500:0x8b5a2b,0,0,0,g);
  box(.14,.14,.25,isFire?0xfacc15:0xd1d5db,0,0,.6,g);
  const ndcX=(0.44*2)-1;
  const ndcY=1-(0.40*2);
  const ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(ndcX,ndcY),cam);
  const dir=ray.ray.direction.clone().normalize();
  const start=cam.position.clone().addScaledVector(dir,1.4);
  g.position.copy(start);
  g.lookAt(start.clone().add(dir));
  face=Math.atan2(dir.x,dir.z);
  scene.add(g);
  arrows.push({g,dx:dir.x,dy:dir.y,dz:dir.z,life:3.2,isFire,hit:new Set()});
}
function fireBeam(){if(downed)return;
  if(!playing||mountedDragon||!armed||!beamReady)return;
  beamReady=false;hitCount=0;updateChargeHUD();
  beep(760,'sawtooth',.35);
  const g=new THREE.Group();
  const core=new THREE.Mesh(new THREE.BoxGeometry(1.8,.35,.5),new THREE.MeshBasicMaterial({color:0x38bdf8}));
  const edge=new THREE.Mesh(new THREE.BoxGeometry(2.2,.2,.7),new THREE.MeshBasicMaterial({color:0xfacc15}));
  g.add(core);g.add(edge);
  const fx=Math.sin(face),fz=Math.cos(face);
  g.position.set(P.x+fx*1.2,py+1.25,P.z+fz*1.2);
  g.rotation.y=face;
  scene.add(g);
  beams.push({g,dx:fx,dz:fz,life:1.4,hit:new Set()});
  say('⚡ موج انرژی شمشیر شلیک شد!',2);
}

function spawn(boss,big){
  const skin=new THREE.MeshLambertMaterial({color:boss?0x6e8a66:big?0x7c9a76:0x8fae8a});
  const g=human(boss?0x3a2a40:big?0x5a3535:0xcfcabb,boss?0x2a2a33:0x8a857a,skin,eyeRed);
  const pts=[[-38,-6],[62,60],[-42,54],[-52,-34],[42,-58]];
  const sp=pts[Math.floor(Math.random()*pts.length)];
  const floorY=0;
  g.position.set(sp[0]+Math.random()*4-2,floorY,sp[1]+Math.random()*4-2);g.rotation.order='YXZ';
  g.arms.forEach(a=>a.rotation.x=-1.45);
  const sc=boss?2.7:big?1.35:1;g.scale.setScalar(sc);
  if(boss){
    const cwMat=new THREE.MeshLambertMaterial({color:0x1b1224,emissive:0x2b0a3d,side:THREE.DoubleSide});
    const cwL=box(1.5,0.75,0.08,cwMat,-0.95,1.55,-0.25,g);cwL.rotation.z=0.35;
    const cwR=box(1.5,0.75,0.08,cwMat,0.95,1.55,-0.25,g);cwR.rotation.z=-0.35;
    const mace=new THREE.Group();
    box(0.08,1.1,0.08,0x4a2e1b,0,0.45,0,mace);
    const head=new THREE.Mesh(new THREE.DodecahedronGeometry(0.28,0),M(0x334155));
    head.position.set(0,1.08,0);mace.add(head);
    mace.rotation.x=Math.PI/2;mace.position.set(0,-0.75,0.1);
    g.arms[1].add(mace);
  }
  if(boss)tag(g,'چنگیز','#ff6a5a',2.6);
  const hasBowEnemy=(!boss&&zombies.length%4===3);
  if(hasBowEnemy){const eb=makeBow();eb.scale.setScalar(.8);eb.position.set(0,-.55,.15);g.arms[0].add(eb);}
  const baseHp=boss?35:big?7:3;
  const hp50=Math.ceil(baseHp*1.5);
  const baseDmg=boss?20:big?10:6;
  const canRoofJump=(!boss&&(zombies.length%5===4));Object.assign(g,{skin,boss,canRoofJump,roofCd:2+Math.random()*2,hasBowEnemy,bowCd:1.6+Math.random()*1.4,sc,hp:hp50,dmg:baseDmg*0.75,spd:boss?2.4:(1.6+Math.random()*.8+wave*.15)*(big?.85:1),cd:0,dead:0,t:Math.random()*9});
  zombies.push(g)}
function spawnSkeleton(big){
  const bone=new THREE.MeshLambertMaterial({color:big?0xe8e2d0:0xf4f0e6});
  const skEye=new THREE.MeshBasicMaterial({color:0x38f2ff});
  const g=skeleton(bone,skEye);
  const pts=[[-38,28],[64,58],[-40,52],[-52,-34],[42,-58]];
  const sp=pts[Math.floor(Math.random()*pts.length)];
  const floorY=0;
  g.position.set(sp[0]+Math.random()*4-2,floorY,sp[1]+Math.random()*4-2);g.rotation.order='YXZ';
  g.arms.forEach(a=>a.rotation.x=-1.45);
  const sc=big?1.25:1;g.scale.setScalar(sc);
  const hasBowEnemy=(zombies.length%4===3);
  if(hasBowEnemy){const eb=makeBow();eb.scale.setScalar(.8);eb.position.set(0,-.55,.15);g.arms[0].add(eb);}
  const baseHp=big?6:3;
  const hp50=Math.ceil(baseHp*1.5);
  const baseDmg=big?11:7;
  const canRoofJump=(zombies.length%5===4);Object.assign(g,{skin:bone,boss:false,isSkeleton:true,canRoofJump,roofCd:2+Math.random()*2,hasBowEnemy,bowCd:1.6+Math.random()*1.4,sc,hp:hp50,dmg:baseDmg*0.75,spd:(1.9+Math.random()*.7+wave*.15)*(big?.9:1),cd:0,dead:0,t:Math.random()*9});
  zombies.push(g)}

const xBall=new THREE.SphereGeometry(1,14,10);
function ell(rx,ry,rz,c,x,y,z,parent){ const m=new THREE.Mesh(xBall,M(c)); m.scale.set(rx,ry,rz); m.position.set(x,y,z); parent.add(m); return m; }
function joint(x,y,z,rx,parent){ const j=new THREE.Group(); j.position.set(x,y,z); j.rotation.x=rx; parent.add(j); return j; }

function createHorse(x,z){
  const g=new THREE.Group(), coat=0x7a4522, dark=0x4a2a14, mane=0x1a100a, hoof=0x0d0d0d, white=0xf1ead8, gold=0xe8c04a, red=0x9f1d24;
  ell(.43,.42,.82,coat,0,1.25,0,g); ell(.46,.47,.44,coat,0,1.27,.58,g); ell(.47,.46,.46,coat,0,1.3,-.6,g);
  const neck=joint(0,1.45,.82,.55,g);
  cyl(.19,.31,.85,coat,0,.38,0,12,neck);
  for(let i=0;i<8;i++) box(.09,.2,.2,mane,0,.08+i*.11,-.25+i*.012,neck).rotation.x=-.35;
  const head=joint(0,.86,.08,.45,neck);
  ell(.2,.23,.25,coat,0,0,.05,head); ell(.14,.15,.3,coat,0,-.05,.33,head); ell(.13,.12,.13,dark,0,-.08,.58,head);
  box(.07,.04,.36,white,0,.11,.3,head).rotation.x=.18;
  for(const s of[-1,1]){
    ell(.04,.05,.04,hoof,s*.18,.05,.17,head); ell(.012,.012,.012,white,s*.215,.07,.19,head);
    ell(.025,.03,.02,hoof,s*.07,-.07,.7,head);
    cyl(0,.065,.24,coat,s*.11,.27,-.02,8,head).rotation.z=-s*.2;
    box(.03,.03,.5,red,s*.15,-.05,.28,head);
  }
  box(.3,.04,.05,red,0,.07,.47,head); box(.1,.12,.16,mane,0,.24,.1,head);
  const tail=joint(0,1.5,-.98,.5,g);
  ell(.11,.3,.11,mane,0,-.22,0,tail); ell(.17,.42,.14,mane,0,-.6,.02,tail); ell(.09,.24,.08,mane,0,-.98,.05,tail);
  // زین و یراق
  box(.9,.05,.8,red,0,1.66,-.05,g);
  for(const s of[-1,1]){
    box(.05,.5,.8,red,s*.46,1.43,-.05,g); box(.06,.05,.82,gold,s*.47,1.18,-.05,g);
    box(.03,.45,.05,mane,s*.5,1.1,.05,g); box(.1,.05,.16,gold,s*.51,.87,.05,g);
  }
  ell(.3,.09,.33,dark,0,1.7,-.05,g); box(.34,.16,.09,dark,0,1.74,-.39,g); box(.12,.14,.1,gold,0,1.74,.27,g);
  const legs=[];
  for(const [lx,lz] of [[-.28,.66],[.28,.66],[-.28,-.68],[.28,-.68]]){
    const lg=joint(lx,.95,lz,0,g);
    ell(.15,.3,.19,coat,0,0,0,lg); cyl(.11,.075,.45,coat,0,-.28,0,10,lg); ell(.09,.09,.09,dark,0,-.5,0,lg);
    cyl(.065,.06,.34,lz>0?white:dark,0,-.68,0,10,lg); cyl(.09,.13,.14,hoof,0,-.88,.02,10,lg);
    legs.push(lg);
  }
  const tagSpr=new THREE.Sprite(new THREE.SpriteMaterial({map:label('🐎 رخش','transparent','#facc15')}));
  tagSpr.scale.set(1.6,.4,1);tagSpr.position.y=2.65;g.add(tagSpr);
  g.position.set(x,0,z);
  scene.add(g);
  return {g,legs,x,z,vx:0,vz:0};
}
function spawnHorseIfWave4(){
  if(horseSpawned||wave<4)return;
  horseSpawned=true;
  const hx=free(P.x+4,P.z-2,.6)?P.x+4:12;
  const hz=free(P.x+4,P.z-2,.6)?P.z-2:26;
  horse=createHorse(...(CASTLE?stableSlot(0):[hx,hz]));
  horseYaw=CASTLE?0:face;
  beep(520,'triangle',.25);setTimeout(()=>beep(780,'triangle',.3),140);
  say('🐎 از مرحله‌ی ۴ رخش رسید! نزدیکش شو و E بزن تا سوار شی (سرعت ۲ برابر + حمله با شمشیر و تیرکمون).',6);
}
function toggleMount(){
  if(!playing||!horse)return;
  if(mounted){
    mounted=false;
    py=0;vy=0;
    const dx=-Math.sin(horseYaw)*1.6,dz=-Math.cos(horseYaw)*1.6;
    if(free(horse.x+dx,horse.z+dz,.45)){P.x=horse.x+dx;P.z=horse.z+dz;}
    beep(340,'sine',.18);
    say('از اسب پیاده شدی.',2);
  }else{
    const d=Math.hypot(P.x-horse.x,P.z-horse.z);
    if(d>3.4)return;
    mounted=true;onTower=false;onMedRoof=false;onAnat1Roof=false;
    P.x=horse.x;P.z=horse.z;py=0.82;vy=0;
    horseYaw=face;
    beep(580,'triangle',.22);
    say('🐎 سوار اسب شدی! سرعت ۲ برابر شد — با شمشیر و تیرکمون حمله کن. برای پیاده شدن E بزن.',4);
  }
}

function createDragon(x,z){
  const g=new THREE.Group(), red=0x9b1c24, dark=0x5c0f14, belly=0xe09a2b, horn=0xf3e3bd, eye=0xfde047, black=0x0a0a0a;
  ell(.52,.46,.95,red,0,1.2,0,g); ell(.5,.48,.45,red,0,1.26,.55,g);
  for(let i=0;i<7;i++) ell(.33-Math.abs(i-3)*.025,.09,.13,belly,0,.82+Math.abs(i-3)*.025,.72-i*.23,g);
  const spike=(y,z,h,p)=>{ cyl(0,h*.32,h,horn,0,y,z,6,p).rotation.x=-.4; };
  spike(1.74,.62,.3,g); spike(1.7,-.5,.3,g); spike(1.6,-.76,.26,g);
  const neck=joint(0,1.45,.82,.55,g);
  for(let i=0;i<5;i++){
    const r=.27-i*.022;
    ell(r,.19,r,red,0,i*.19,i*.015,neck); ell(r*.6,.14,.09,belly,0,i*.19,i*.015+r*.8,neck); spike(i*.19+.06,i*.015-r,.2,neck);
  }
  const head=joint(0,.95,.1,-.4,neck);
  ell(.27,.23,.3,red,0,.02,.05,head); ell(.19,.11,.34,red,0,0,.4,head);
  ell(.16,.06,.3,dark,0,-.2,.34,head).rotation.x=.22;
  for(const s of[-1,1]){
    ell(.06,.065,.06,eye,s*.2,.09,.22,head); ell(.014,.05,.02,black,s*.256,.09,.235,head);
    box(.14,.05,.22,dark,s*.19,.18,.22,head).rotation.z=s*.3;
    ell(.03,.025,.035,black,s*.09,.08,.68,head);
    const h=cyl(0,.075,.55,horn,s*.17,.33,-.2,8,head); h.rotation.x=-1; h.rotation.z=-s*.25;
    cyl(0,.05,.26,horn,s*.27,-.02,-.12,6,head).rotation.z=-s*1.9;
    for(let i=0;i<4;i++) cyl(.025,0,.09,0xffffff,s*(.14-i*.012),-.11,.3+i*.11,5,head);
  }
  const tail=joint(0,1.22,-.85,-.2,g);
  for(let i=0;i<9;i++){
    const r=.27-i*.026;
    ell(r,r,.2,red,0,-i*i*.006,-i*.22,tail); if(i<8) spike(r-i*i*.006+.05,-i*.22,.22-i*.018,tail);
  }
  cyl(0,.22,.42,horn,0,-.4,-2.0,4,tail).rotation.x=-Math.PI/2;
  const skin=new THREE.MeshLambertMaterial({color:0x7f1d1d,side:THREE.DoubleSide,transparent:true,opacity:.93});
  const wings=[];
  for(const side of[-1,1]){
    const wg=joint(side*.42,1.55,.2,0,g);
    const pts=[[0,.2],[.95,.55],[2.25,.3],[1.85,-.15],[1.95,-.75],[1.35,-.45],[1.15,-1],[.65,-.55],[0,-.65]];
    const sh=new THREE.Shape(); pts.forEach(([a,b],i)=>sh[i?'lineTo':'moveTo'](side*a,b));
    const geo=new THREE.ShapeGeometry(sh); geo.rotateX(Math.PI/2);
    wg.add(new THREE.Mesh(geo,skin));
    const bone=(a,b,c,d,r)=>{
      const dx=side*(c-a), dz=d-b;
      const m=cyl(r*.5,r,Math.hypot(dx,dz),dark,side*(a+c)/2,0,(b+d)/2,6,wg);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx,0,dz).normalize());
    };
    bone(0,.2,.95,.55,.11); bone(.95,.55,2.25,.3,.08); bone(.95,.55,1.95,-.75,.06); bone(.95,.55,1.15,-1,.05);
    cyl(0,.045,.22,horn,side*.95,.05,.66,6,wg).rotation.x=1.3;
    wings.push({wg,side});
  }
  const legs=[];
  for(const [lx,lz] of [[-.38,.6],[.38,.6],[-.4,-.6],[.4,-.6]]){
    const lg=joint(lx,.95,lz,0,g);
    ell(.18,.27,.23,red,0,-.05,0,lg); cyl(.11,.08,.45,red,0,-.4,.03,8,lg); ell(.14,.09,.19,dark,0,-.68,.1,lg);
    for(const t of[-.08,0,.08]) cyl(0,.035,.17,horn,t,-.72,.3,5,lg).rotation.x=1.7;
    legs.push(lg);
  }
  const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:label('🐉 اژدهای کوچک','transparent','#fb923c')}));
  spr.scale.set(1.7,.42,1);spr.position.y=2.75;g.add(spr);
  g.position.set(x,0,z);
  scene.add(g);
  return {g,wings,legs,x,z,y:0,hp:100,maxHp:100,dead:false};
}
function spawnDragonIfWave6(){
  if(dragonSpawned||wave<(CASTLE?6:7))return;
  dragonSpawned=true;
  const dx=free(P.x-5,P.z-2,.7)?P.x-5:-10;
  const dz=free(P.x-5,P.z-2,.7)?P.z-2:22;
  dragon=createDragon(dx,dz);
  dragonYaw=face;
  beep(260,'sawtooth',.35);setTimeout(()=>beep(420,'triangle',.4),180);
  say('🐉 از مرحله‌ی ۷ اژدهای کوچک رسید! نزدیکش شو و E بزن تا سوار شی و پرواز کنی (حمله فقط با گلوله‌ی آتشین اژدها).',6);
}
function toggleDragonMount(){
  if(!playing||!dragon||dragon.dead)return;
  if(mountedDragon){
    mountedDragon=false;
    dragon.y=0;py=0;vy=0;
    const ox=free(dragon.x+1.8,dragon.z,.45)?dragon.x+1.8:dragon.x;
    P.x=ox;P.z=dragon.z;
    beep(300,'sine',.2);
    say('از اژدها پیاده شدی.',2);
  }else{
    const d=Math.hypot(P.x-dragon.x,P.z-dragon.z);
    if(d>4.2)return;
    mounted=false;mountedDragon=true;onTower=false;onMedRoof=false;onAnat1Roof=false;
    weapon='fists';blocking=false;aiming=false;updateChargeHUD();
    P.x=dragon.x;P.z=dragon.z;
    dragon.y=Math.max(0.5,dragon.y);py=dragon.y+0.9;vy=0;
    dragonYaw=face;
    beep(620,'triangle',.25);
    say('🐉 سوار اژدها شدی! روی حالت عادی (دست خالی) هستی. Space برای اوج گرفتن و F/کلیک چپ برای پرتاب گلوله‌ی آتشین.',5);
  }
}
function shootDragonFireball(){
  if(!playing||!mountedDragon||!dragon||dragonCd>0)return;
  dragonCd=0.45;
  dragonShots++;
  const isBig=(dragonShots>=7);
  if(isBig){dragonShots=0;say('🔥💥 گلوله‌ی آتشین غول‌پیکر اژدها شلیک شد!',2.5);}
  swing=0.4;
  beep(isBig?120:190,'sawtooth',isBig?.45:.28);
  const sz=isBig?3:1;
  const g=new THREE.Group();
  const core=new THREE.Mesh(new THREE.SphereGeometry(0.42*sz,10,10),new THREE.MeshBasicMaterial({color:isBig?0xff1a00:0xff5500}));
  const glow=new THREE.Mesh(new THREE.SphereGeometry(0.62*sz,8,8),new THREE.MeshBasicMaterial({color:0xfacc15,transparent:true,opacity:0.55}));
  g.add(core);g.add(glow);
  const ndcX=(0.57*2)-1;
  const ndcY=1-(0.38*2);
  const ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(ndcX,ndcY),cam);
  const dir=ray.ray.direction.clone().normalize();
  const sy=dragon.y+1.55;
  const start=new THREE.Vector3(dragon.x+dir.x*1.8,sy,dragon.z+dir.z*1.8);
  g.position.copy(start);
  face=Math.atan2(dir.x,dir.z);
  scene.add(g);
  dragonFireballs.push({g,dx:dir.x,dy:dir.y,dz:dir.z,life:2.8,isBig,hit:new Set()});
}

function createZombieDragon(x,z){
  const g=new THREE.Group();
  const bodyC=0x2d4a2b, bellyC=0x4a7c44, wingC=0x162618;
  box(1.1,0.95,2.0,bodyC,0,1.25,0,g);
  box(0.75,0.48,1.55,bellyC,0,1.0,0.05,g);
  const neck=new THREE.Group();neck.position.set(0,1.65,0.92);neck.rotation.x=0.45;
  box(0.5,0.82,0.5,bodyC,0,0.38,0,neck);
  box(0.58,0.5,0.82,bodyC,0,0.82,0.24,neck);
  box(0.2,0.5,0.2,0x84cc16,0,1.15,0.05,neck);
  g.add(neck);
  const tail=new THREE.Group();tail.position.set(0,1.3,-1.0);tail.rotation.x=-0.25;
  box(0.26,0.26,1.65,bodyC,0,0,-0.8,tail);g.add(tail);
  const wings=[];
  for(const side of[-1,1]){
    const wg=new THREE.Group();wg.position.set(side*0.52,1.65,0.15);
    box(2.15,0.12,1.05,wingC,side*1.05,0,0,wg);
    g.add(wg);wings.push({wg,side});
  }
  const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:label('🧟🐉 اژدهای زامبی','transparent','#84cc16')}));
  spr.scale.set(1.9,.46,1);spr.position.y=3.0;g.add(spr);
  g.position.set(x,6.5,z);
  scene.add(g);
  return {g,wings,x,z,y:9.0,hp:24,cd:1.1,dead:false};
}

function createSkeletonBird(x,z){
  const g=new THREE.Group();
  const boneMat=new THREE.MeshLambertMaterial({color:0xf0ead6});
  const wingMat=new THREE.MeshLambertMaterial({color:0xcbd5e1});
  const eyeMat=new THREE.MeshBasicMaterial({color:0x38bdf8});
  box(0.55,0.4,1.35,boneMat,0,0,0,g);
  box(0.32,0.28,0.55,boneMat,0,0.2,0.82,g);
  box(0.12,0.12,0.35,0x94a3b8,0,0.15,1.2,g);
  const wings=[];
  for(const side of[-1,1]){
    const wg=new THREE.Group();wg.position.set(side*0.28,0.15,0.1);
    box(1.6,0.08,0.65,wingMat,side*0.8,0,0,wg);
    g.add(wg);wings.push({wg,side});
  }
  const rider=skeleton(boneMat,eyeMat);
  rider.scale.setScalar(0.82);
  rider.position.set(0,0.15,-0.1);
  rider.legs[0].rotation.x=-0.9;
  rider.legs[1].rotation.x=-0.9;
  const eb=makeBow();eb.scale.setScalar(.8);eb.position.set(0,-.55,.15);rider.arms[0].add(eb);
  g.add(rider);
  const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:label('💀🦅 اسکلت سوار','transparent','#38bdf8')}));
  spr.scale.set(1.7,.42,1);spr.position.y=2.3;g.add(spr);
  g.position.set(x,7.5,z);
  scene.add(g);
  return {g,wings,x,z,y:7.5,hp:6,cd:(2.0+Math.random()*1.2)/1.5,dead:false};
}
function spawnSkelBirdsIfWave(){
  const countMap={7:1,8:1,9:2,10:3};
  const want=CASTLE?(wave<7?0:Math.min(6,2+Math.floor((wave-7)/5))):countMap[wave]||0;
  if(!want||skelBirdSpawnedWaves.has(wave))return;
  skelBirdSpawnedWaves.add(wave);
  const spots=[[-20,-18],[22,-16],[-22,20],[22,22]];
  for(let i=0;i<want;i++){
    const [sx,sz]=spots[i%spots.length];
    skelBirds.push(createSkeletonBird(sx,sz));
  }
  say(`💀🦅 ${fa(want)} اسکلت سوار پرنده‌ی اسکلتی در مرحله‌ی ${fa(wave)} از آسمون تیراندازی می‌کنن!`,5);
}

function spawnZombieDragonIfWave6(){
  const countMap={7:1,8:2,9:3,10:4};
  const want=CASTLE?(wave<6?0:Math.min(5,1+Math.floor((wave-6)/5))):countMap[wave]||0;
  if(!want||zombieDragonSpawnedWaves.has(wave))return;
  zombieDragonSpawnedWaves.add(wave);
  const spots=[[-26,-24],[28,-22],[-28,28]];
  for(let i=0;i<want;i++){
    const [sx,sz]=spots[i%spots.length];
    zombieDragons.push(createZombieDragon(sx,sz));
  }
  beep(150,'sawtooth',.45);
  say(`🧟🐉 هشدار! ${fa(want)} اژدهای زامبی در مرحله‌ی ${fa(wave)} وارد آسمون شدن!`,5);
}

function next(){
  if(isOnlineRoom()&&!isRoomOwner())return;
  const boss=wave===9;
  if(CASTLE)castleWave();else for(let i=0;i<waves[wave];i++){
    if(boss&&i===0)spawn(true,false);
    else if(i%2===1)spawnSkeleton(wave>0&&i%3===2);
    else spawn(false,wave>0&&i%3===2);
  }
  addSpecials(wave+1);
  say(boss?'☠️ چنگیز، رئیس جسدها، و اسکلت‌های آناتومی ۲ بیدار شدن!':wave?'موج بعدی از ساختمان‌های آناتومی رسید!':'جسدها و اسکلت‌ها زنده شدن! شمشیر افسانه‌ای داخل دانشکده‌ی پزشکی پنهان شده — باید دنبالش بگردی! (فقط فرد برگزیده می‌تونه برش داره.)');
  if(armed||CASTLE){
    let revived=false;
    allies.forEach(a=>{
      if(a.name.includes('کاشانی')&&!kashaniUnlocked)return;
      if(a.dead){
        a.dead=false;a.hp=a.maxHp;a.visible=true;
        if(CASTLE&&(a.side===1||a.side===-1)){a.position.set(-65,0,BZ+a.side*1.5);a.slot=null;a.walk=true;a.last=a.position.clone()}else a.position.set(P.x+a.side*3.2,0,P.z+1);
        revived=true;
      }
    });
    if(revived)say('💚 دکتر کاشانی و دکتر دوستی دوباره زنده شدن و به کمکت برگشتن!',4);
  }
  wave++;
  if(isOnlineRoom()&&isRoomOwner())broadcastMP({type:'wave_start',code:currentRoomCode,wave});
  spawnHorseIfWave4();
  spawnDragonIfWave6();
  spawnZombieDragonIfWave6();
  spawnSkelBirdsIfWave();
  if(wave===10&&!imamMorteza){
    const mg=human(0x065f46,0x1e293b,0xf3c6a5);
    const cloakMat=new THREE.MeshStandardMaterial({color:0xf5c542,metalness:0.75,roughness:0.25,emissive:0x523900});
    const cloak=box(0.82,1.38,0.08,cloakMat,0,1.08,-0.22,mg);
    cloak.rotation.x=0.14;
    mg.scale.setScalar(2.7);
    cyl(0.28,0.28,0.22,0xfacc15,0,2.18,0,12,mg);
    tag(mg,'امام مرتضی (یار بزرگ)','#fde047',2.75);
    holdSword(mg);
    mg.position.set(P.x+4.5,0,P.z-2);
    imamMorteza=Object.assign(mg,{name:'امام مرتضی',cd:0,sw:0,w:0,side:0,target:null,hp:80,maxHp:80,dead:false,visible:true});
    allies.push(imamMorteza);
    say('✨ امام مرتضی به کمکتان آمد! از او در برابر چنگیز و دشمنان محافظت کنید!',5);
  }}
function reset(startWave=0){
  zombies.forEach(z=>scene.remove(z));zombies=[];
  beams.forEach(b=>scene.remove(b.g));beams=[];
  P.x=0;P.z=64;yaw=pitch=mx=my=0;joy=look=null;hp=100;wave=startWave;ft=swing=0;waveDelay=0;
  if(startWave===0){kills=0;deathCount=0;retryWave=0;}
  stamina=100;stamExhausted=false;food=100;coins=0;hasArmor=false;armorHp=0;medCoatMesh.visible=false;updateFoodCoinHUD();
  hitCount=0;beamReady=false;blocking=false;
  secretOpen=false;inBasement=false;secretGrp.visible=false;hallPad.visible=false;hatchCover.visible=true;stageBtnMesh.material.color.set(0xef4444);stageBtnLight.color.set(0xff4444);
  if(startWave===0){
    hasBow=false;bowRelic.visible=true;weapon='sword';armed=false;relic.visible=true;
  } else {
    armed=true;relic.visible=false;
  }
  onTower=false;onMedRoof=false;onAnat1Roof=false;dormFloor=0;zipAnim=null;bowHits=0;fireArrowReady=false;
  arrows.forEach(a=>scene.remove(a.g));arrows=[];
  updateChargeHUD();
  face=Math.PI;py=vy=0;
  kashaniUnlocked=(startWave>=2);allies.forEach(a=>{a.dead=false;a.hp=a.maxHp;a.visible=(startWave>0)&&(!a.name.includes('کاشانی')||kashaniUnlocked);a.target=null;if(a.visible)a.position.set(a.side*3.5,0,38);});
  fanGirls.forEach(fg=>scene.remove(fg.g));fanGirls=[];winAnimT=0;winMsgIdx=0;winMsgTimer=0;winPhase=0;
  if(horse){scene.remove(horse.g);horse=null;}mounted=false;horseBob=0;horseYaw=0;horseSpawned=false;
  if(dragon){scene.remove(dragon.g);dragon=null;}mountedDragon=false;dragonSpawned=false;dragonYaw=0;dragonBob=0;dragonCd=0;
  dragonFireballs.forEach(fb=>scene.remove(fb.g));dragonFireballs=[];
  zombieDragons.forEach(zd=>scene.remove(zd.g));zombieDragons=[];zombieDragonSpawnedWaves.clear();zombieDragonBob=0;
  skelBirds.forEach(sb=>scene.remove(sb.g));skelBirds=[];skelBirdSpawnedWaves.clear();skelBirdBob=0;
  zombieDragonFireballs.forEach(fb=>scene.remove(fb.g));zombieDragonFireballs=[];
  if(kneelingChangiz){scene.remove(kneelingChangiz);kneelingChangiz=null;}
  corridorBatsTriggered=false;corridorBats.forEach(b=>{b.energy=0;});
  npcs.forEach(n=>n.g.position.set(n.x,(n.name==='رئیس کرمی'||n.name==='پورغریب')?1.2:0,n.z));if(startWave>0)next();else say('شمشیر افسانه‌ای داخل دانشکده‌ی پزشکی پنهان شده. ۳۰ ثانیه بعد از برداشتنش حمله شروع می‌شه!',7)}

const fanGirlLines=[
  'جلالی!! باورم نمیشه نجاتمون دادی! میشه امضا بدی؟ 😍',
  'واییی چقدر خفن بودی! یه سلفی با هم بگیریم؟ 📸✨',
  'من از همون لحظه‌ی اول که شمشیر رو برداشتی عاشقت شدم! 💖',
  'قهرمان دانشکده‌ی پزشکی فقط جلالی! امضاتو می‌خوام قاب کنم! ✍️❤️',
  'چنگیز جلوت کم آورد! قلبم تند تند می‌زنه جلالی! 🥰'
];
function spawnVictoryFans(){
  fanGirls.forEach(fg=>scene.remove(fg.g));
  fanGirls=[];
  const configs=[
    ['سحر',0xe91e63,-1.25,-0.95],
    ['دریا',0x9c27b0,1.25,-0.95],
    ['آوا',0xff5722,-1.55,0.45],
    ['نازنین',0xec4899,1.55,0.45],
    ['باران',0xf43f5e,0,-1.55]
  ];
  configs.forEach(([n,col,ox,oz],i)=>{
    const g=human(col,0x1e293b,0xf1c27d);
    tag(g,n+' 💕','#ff9ecd',2.55);
    g.position.set(P.x+ox*4.2,py,P.z+oz*4.2);
    const heart=new THREE.Sprite(new THREE.SpriteMaterial({map:label('❤️ امضا و عکس 📸','transparent','#ff80ab')}));
    heart.scale.set(1.5,.38,1);heart.position.y=3.0;g.add(heart);
    fanGirls.push({g,ox,oz,phase:i*1.25,line:fanGirlLines[i]});
  });
  winAnimT=0.001;winMsgIdx=0;winMsgTimer=0.1;
  if(kneelingChangiz){scene.remove(kneelingChangiz);kneelingChangiz=null;}
  beep(660,'triangle',.25);setTimeout(()=>beep(880,'triangle',.35),180);setTimeout(()=>beep(1174,'triangle',.5),360);
}
function updateVictoryFans(dt){
  if(!winPhase)return;
  winAnimT+=dt;
  if(winPhase===2){
    winMsgTimer-=dt;
    if(winMsgTimer<=0&&fanGirls.length){
      const fg=fanGirls[winMsgIdx%fanGirls.length];
      say(fg.name+': '+fg.line,3.2);
      winMsgIdx++;
      winMsgTimer=2.5;
    }
    fanGirls.forEach((fg,i)=>{
      const k=Math.min(1,winAnimT*1.2);
      const tx=P.x+fg.ox*(1.05+0.12*Math.sin(winAnimT*5+i));
      const tz=P.z+fg.oz*(1.05+0.12*Math.cos(winAnimT*5+i));
      fg.g.position.x+=(tx-fg.g.position.x)*Math.min(1,dt*4.5);
      fg.g.position.z+=(tz-fg.g.position.z)*Math.min(1,dt*4.5);
      const hop=Math.abs(Math.sin(winAnimT*7.5+fg.phase))*(k>.4?0.65:0.25);
      fg.g.position.y=py+hop;
      fg.g.rotation.y=Math.atan2(P.x-fg.g.position.x,P.z-fg.g.position.z);
      fg.g.arms[0].rotation.x=-1.35+Math.sin(winAnimT*9+i)*.25;
      fg.g.arms[1].rotation.x=-1.35-Math.sin(winAnimT*9+i)*.25;
      fg.g.legs[0].rotation.x=Math.sin(winAnimT*10+i)*.5;
      fg.g.legs[1].rotation.x=-Math.sin(winAnimT*10+i)*.5;
    });
    if(winAnimT>=10){
      winPhase=3;
      winAnimT=0;
      if(imamMorteza){
        imamMorteza.visible=true;
        imamMorteza.position.set(P.x,py,P.z+3.2);
        imamMorteza.rotation.y=Math.PI;
      }
      beep(520,'triangle',.4);setTimeout(()=>beep(780,'triangle',.5),200);
      say('امام مرتضی: درود بر تو قهرمان. الحق که جانشین بر حق منی',10);
    }
  } else if(winPhase===3){
    if(imamMorteza){
      imamMorteza.rotation.y=Math.atan2(P.x-imamMorteza.position.x,P.z-imamMorteza.position.z);
    }
    if(winAnimT>=9){
      winPhase=4;
      $('ttl').textContent='دانشگاه نجات پیدا کرد! 🎉';
      $('story').textContent=`${fa(kills)} جسد رو شکست دادی! امام مرتضی در کنارت ایستاد و گفت: «درود بر تو قهرمان. الحق که جانشین بر حق منی»`;
      $('go').textContent='دوباره بازی کن';
      $('ov').style.display='flex';
    }
  }
}

function end(win){
  if(!win&&isOnlineRoom())broadcastMP({type:'died',code:currentRoomCode,name:myUsername});
  blocking=false;if(document.exitPointerLock)document.exitPointerLock();
  if(win){
    playing=false;paused=false;$('pauseBtn').style.display='none';
    winPhase=2;
    spawnVictoryFans();
    return;
  }
  playing=false;paused=false;$('pauseBtn').style.display='none';
  deathCount++;
  if(deathCount===1){
    retryWave=Math.max(0,wave-1);
    $('ttl').textContent='جلالی شکست خورد! (فرصت دوم)';
    $('story').textContent=`${fa(kills)} جسد رو شکست دادی. چون اولین باره که می‌میری، می‌تونی از همین مرحله (${fa(retryWave+1)}) دوباره شروع کنی! مرگ بعدی از اول شروع میشه.`;
    $('go').textContent=`شروع از مرحله‌ی ${fa(retryWave+1)}`;
  } else {
    retryWave=0;
    $('ttl').textContent='جلالی شکست خورد (مرگ دوم)';
    $('story').textContent=`${fa(kills)} جسد رو شکست دادی. این دومین مرگت بود، پس بازی از اول شروع میشه!`;
    $('go').textContent='شروع از اول';
  }
  $('ov').style.display='flex'}
function attack(){if(downed)return;
  if(!playing||swing>0||blocking)return;
  if(food<=0)return say('غذات تموم شده! برو بقالی وحید (ضلع جنوبی) غذا بخر.',2);
  if(mountedDragon){return shootDragonFireball();}
  if(weapon==='bow'&&hasBow){
    if(fireArrowReady){swing=.83;return shootArrow(true);}
    swing=.83;return shootArrow(false);
  }
  if(weapon==='fists'){
    punchType=Math.floor(Math.random()*3);
    swing=1;beep(punchType===2?180:punchType===1?240:210,'triangle',.12);
    let nz=null,nb=4.2;for(const z of zombies){const q=Math.hypot(z.position.x-P.x,z.position.z-P.z);if(!z.dead&&q<nb){nb=q;nz=z}}
    if(nz)face=Math.atan2(nz.position.x-P.x,nz.position.z-P.z);
    const fx=Math.sin(face),fz=Math.cos(face);
    for(const z of zombies){
      const p=z.position,dx=p.x-P.x,dz=p.z-P.z,d=Math.hypot(dx,dz)||.01;
      const reachR=(mounted?2.3:1.7)+z.sc;
      if(!z.dead&&d<reachR&&Math.abs(p.y-py)<2.2&&(d<1||(dx*fx+dz*fz)/d>.45)&&!wallBlocks(P.x,py+1.1,P.z,p.x,p.y+1.1,p.z)){
        z.hp-=(1/3);netHit(z,(1/3));z.skin.emissive.set(0xaa0000);const k=.6/(z.sc*z.sc);move(p,dx/d*k,dz/d*k,.3,p.y);beep(110,'square',.1);
        if(z.hp<=0){z.dead=.001;kills++;coins+=bounty(z);updateFoodCoinHUD()}
      }
    }
    return;
  }
  if(!armed)return say('بدون شمشیر نمی‌تونی! داخل دانشکده‌ی پزشکی دنبال شمشیر افسانه‌ای بگرد. (یا با دست خالی مشت بزن)',2);
  if(beamReady)return fireBeam();
  swing=1;beep(400,'sawtooth',.15);
  let nz=null,nb=5.5;for(const z of zombies){const q=Math.hypot(z.position.x-P.x,z.position.z-P.z);if(!z.dead&&q<nb){nb=q;nz=z}}
  if(nz)face=Math.atan2(nz.position.x-P.x,nz.position.z-P.z);
  const fx=Math.sin(face),fz=Math.cos(face);
  for(const z of nearestFoes(fx,fz)){
    const p=z.position,dx=p.x-P.x,dz=p.z-P.z,d=Math.hypot(dx,dz)||.01;
    const reachR=(mounted?2.95:2.1)+z.sc+wpn().r;
    if(!z.dead&&d<reachR&&Math.abs(p.y-py)<2.4&&(d<1||(dx*fx+dz*fz)/d>.45)&&!wallBlocks(P.x,py+1.1,P.z,p.x,p.y+1.1,p.z)){
      const wd=wpn().d;z.hp-=wd;netHit(z,wd);z.skin.emissive.set(0xaa0000);const k=.9/(z.sc*z.sc);move(p,dx/d*k,dz/d*k,.3,p.y);beep(130,'square',.12);
      if(!beamReady){
        hitCount++;
        if(hitCount>=7){hitCount=7;beamReady=true;beep(920,'triangle',.3);say('⚡ شلیک شمشیر آماده شد! دکمه Q یا دکمه شلیک رو بزن.',3)}
        updateChargeHUD();
      }
      if(z.hp<=0){z.dead=.001;kills++;coins+=bounty(z);updateFoodCoinHUD()}}}}
function use(){if(downed)return;
  if(!playing||!target||zipAnim)return;
  if(target==='shop'){openShop();return;}
  if(target==='barracks'){openBarracks();return;}
  if(target==='armory'){openArmory();return;}
  else if(target==='stage_btn'){
    secretOpen=true;hatchCover.visible=false;hallPad.visible=true;secretGrp.visible=true;
    stageBtnMesh.material.color.set(0x22c55e);stageBtnLight.color.set(0x22c55e);
    beep(520,'triangle',.4);setTimeout(()=>beep(240,'sawtooth',.5),150);
    say('✨ کف‌پوش ۲×۳ متری وسط دانشکده ظاهر شد! برو روش و دکمه‌ی رفتن به اتاق مخفی رو بزن.',6);
  }
  else if(target==='merlin'){
    say('مرلین: تو فرد انتخاب‌شده هستی جلالی! شمشیر مقدس منتظر توست. نزدیک میز باستانی شو و E بزن، بعد برای مبارزه با جسدها و چنگیز به دانشکده پزشکی برگرد. یادت نره از تیرکمون بالای برج ساعت هم استفاده کنی!',7);
  }
  else if(target==='sword'){armed=true;relic.visible=false;updateChargeHUD();beep(880,'triangle',.6);setTimeout(callAllies,2200);say('✨ تو «فرد برگزیده» هستی، جلالی! شمشیر افسانه‌ای به تو پاسخ داد. حالا از طریق کف‌پوش به دانشکده پزشکی برگرد!',6)}
  else if(target==='bow'){hasBow=true;bowRelic.visible=false;weapon='bow';updateChargeHUD();beep(740,'triangle',.4);say('🏹 تیرکمون رو برداشتی! با R بین شمشیر و تیرکمون جابه‌جا شو.')}
  else if(target==='base_elev_down'){inBasement=true;secretGrp.visible=true;P.x=BM_PAD_X;P.z=BM_PAD_Z-2.5;py=BASEMENT_Y;vy=0;yaw=0;face=Math.PI;beep(300,'sine',.4);say('وارد مپ زیرزمین (اتاق مخفی) شدی!');}
  else if(target==='base_elev_up'){inBasement=false;P.x=HOLE_X;P.z=HOLE_Z+2.5;py=0;vy=0;yaw=0;face=0;beep(350,'sine',.4);say('به دانشکده پزشکی برگشتی!');}
  else if(target==='elevator_up'){onTower=true;onMedRoof=false;onAnat1Roof=false;py=TOWER_TOP;vy=0;P.x=TOWER_X;P.z=TOWER_Z;beep(350,'sine',.4);say('با آسانسور اومدی بالای برج ساعت! از پنجره‌های بزرگ دشمنان رو بزن.')}
  else if(target==='elevator_down'){onTower=false;onMedRoof=false;onAnat1Roof=false;py=0;vy=0;P.x=TOWER_X-TOWER_HALF-1.2;P.z=TOWER_Z;beep(300,'sine',.4);say('با آسانسور اومدی پایین.')}
  else if(target==='zip_to_med'){
    zipAnim={t:0,from:{x:TOWER_X-1.5,y:TOWER_TOP,z:TOWER_Z-1.5},to:{x:MED_ROOF.x,y:MED_ROOF.y,z:MED_ROOF.z},dest:'med'};
    beep(580,'sawtooth',.45);say('در حال حرکت با زیپ‌لاین به سقف دانشکده پزشکی...');
  }
  else if(target==='zip_min_l'||target==='zip_min_r'){const k=target==='zip_min_l'?-1:1;
zipAnim={t:0,from:{x:P.x,y:py,z:P.z},to:{x:k*17,y:22,z:CZ+3},dest:'min'};onMedRoof=false;beep(500,'sawtooth',.4)}
else if(target==='zip_min_back'){zipAnim={t:0,from:{x:P.x,y:py,z:P.z},to:{x:MED_ROOF.x,y:MED_ROOF.y,z:MED_ROOF.z},dest:'med'};beep(500,'sawtooth',.4)}
else if(target==='zip_to_anat1'){
    zipAnim={t:0,from:{x:MED_ROOF.x-5.5,y:MED_ROOF.y,z:MED_ROOF.z+1.5},to:{x:ANAT1_ROOF.x,y:ANAT1_ROOF.y,z:ANAT1_ROOF.z},dest:'anat1'};
    beep(580,'sawtooth',.45);say('در حال حرکت با زیپ‌لاین به تالار آناتومی ۱...');
  }
  else if(target==='zip_from_anat1'){
    zipAnim={t:0,from:{x:ANAT1_ROOF.x,y:ANAT1_ROOF.y,z:ANAT1_ROOF.z},to:{x:MED_ROOF.x-4.2,y:MED_ROOF.y,z:MED_ROOF.z+0.8},dest:'med'};
    beep(580,'sawtooth',.45);say('در حال بازگشت با زیپ‌لاین به دانشکده پزشکی...');
  }
  else if(target==='zip_up_anat1'){
    zipAnim={t:0,from:{x:P.x,y:py,z:P.z},to:{x:ANAT1_ROOF.x,y:ANAT1_ROOF.y,z:ANAT1_ROOF.z},dest:'anat1'};
    beep(580,'sawtooth',.45);say('در حال رفتن با زیپ‌لاین به سقف آناتومی ۱...');
  }
  else if(target==='dorm_up'){dormFloor=(dormFloor+1)%3;py=dormFloor*DORM_FLOOR_H;vy=0;say(`رفتی طبقه‌ی ${fa(dormFloor+1)} خوابگاه جمال‌زاده!`)}
  else if(target==='zip_to_tower'){
    zipAnim={t:0,from:{x:MED_ROOF.x,y:MED_ROOF.y,z:MED_ROOF.z},to:{x:TOWER_X-1.5,y:TOWER_TOP,z:TOWER_Z-1.5},dest:'tower'};
    beep(580,'sawtooth',.45);say('در حال بازگشت با زیپ‌لاین به برج ساعت...');
  }
  else if(target==='horse_mount'||target==='horse_dismount'){
    toggleMount();
  }
  else if(target==='dragon_mount'||target==='dragon_dismount'){
    toggleDragonMount();
  }
  else{
    if(target.name==='اکبر سلطانی'&&wave>=2&&!akbarQuizDone){
      openAkbarQuiz();
      return;
    }
    if(target.heal){
      if(coins<5){say('پرستار مریم: برای افزایش جون حداقل ۵ سکه لازمه!',3);return;}
      coins-=5;hp=Math.min(150,hp+50);updateFoodCoinHUD();
      beep(740,'triangle',.25);
      say('پرستار مریم: ۵ سکه گرفتم و ۵۰ تا جون بهت اضافه شد!',3);
      return;
    }
    const text=Array.isArray(target.line)?target.line[Math.floor(Math.random()*target.line.length)]:target.line;
    say(target.name+': '+text,6)
  }}

function getFloorY(x,z){
  if(onTower)return TOWER_TOP;
  if(onMedRoof)return MED_ROOF.y;
  if(onAnat1Roof)return ANAT1_ROOF.y;
  for(const [rx,rz,rw,rd,ry] of roofs){
    if(Math.abs(x-rx)<=rw/2&&Math.abs(z-rz)<=rd/2&&py>=ry-1.4)return ry;
  }
  if(Math.abs(x-DORM_X)<DORM_W/2&&Math.abs(z-DORM_Z)<DORM_D/2)return dormFloor*DORM_FLOOR_H;
  if(inBasement)return BASEMENT_Y;
  if(z>=MZ2-1.6&&z<=MZ2+5.55&&Math.abs(x)<=11){
    for(let i=5;i>=0;i--){
      const sz=MZ2+4.8-i*1.15;
      const sw=(22-i*1.6)/2;
      if(Math.abs(x)<=sw&&Math.abs(z-sz)<=0.78)return 0.14*(i+1);
    }
  }
  if(Math.abs(z-STAGE_Z)<4.25){
    if(Math.abs(x)<=12)return 1.2;
    const ax=Math.abs(x);
    if(ax>12&&ax<=15.8&&Math.abs(z-STAGE_Z)<2.2){
      return Math.max(0,1.2-(ax-12)/3.8*1.2);
    }
  }
  return 0;
}

let horseH=0,horseV=0,xZoom=1;
function jump(){if(downed)return;
  if(playing&&mounted&&horse){ if(horseH<=0){horseV=9.5;beep(300,'sine',.14);} return; }
  const floorY=getFloorY(P.x,P.z);
  if(playing&&mountedDragon&&dragon){dragon.y=Math.min(28,dragon.y+3.2);vy=4.5;beep(440,'triangle',.15);return;}
  if(playing&&py<=floorY+.05){vy=8.6;beep(300,'sine',.14)}
}
let kashaniUnlocked=false,castleAI=null,canShoot=null,soldierKills=0,dangerList=[];
function callAllies(){
  if(!armed||!playing)return;
  const dousti=allies.find(a=>a.name.includes('دوستی'));
  if(dousti&&!(CASTLE&&dousti.dead)){dousti.dead=false;dousti.hp=dousti.maxHp;dousti.position.set(3.5,0,-23.5);dousti.visible=true;}
  beep(660,'triangle',.5);
  say('دکتر دوستی به کمکت رسید! دکتر کاشانی هم بعد از اتمام مرحله‌ی دوم میاد.',6);
}
function unlockKashani(){
  if(kashaniUnlocked)return;
  kashaniUnlocked=true;
  const kashani=allies.find(a=>a.name.includes('کاشانی'));
  if(kashani){kashani.dead=false;kashani.hp=kashani.maxHp;kashani.position.set(-3.5,0,-23.5);kashani.visible=true;}
  beep(780,'triangle',.5);
  say('💚 دکتر کاشانی بعد از اتمام مرحله‌ی دوم به کمکت رسید!',6);
}
const cv=$('c');
function turn(dx,dy){yaw-=dx*.0028;pitch=clamp(pitch-dy*.0028)}
cv.oncontextmenu=e=>e.preventDefault();
addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  keys[e.code]=true;
  if(e.code==='Space')jump();
  if(e.code==='KeyF')attack();
  if(e.code==='KeyE')use();
  if(e.code==='KeyQ'){weapon==='bow'?shootArrow(true):fireBeam()}
  if(e.code==='KeyR')switchWeapon();
  if(e.code==='KeyB'){blocking=true;}
 if(e.code==='KeyV'&&!e.repeat&&weapon==='bow'&&hasBow){aiming=!aiming;blocking=false;beep(aiming?620:420,'triangle',.08);}
  if(e.code==='KeyP'||e.code==='Escape')togglePause();
});
addEventListener('keyup',e=>{
  keys[e.code]=false;
  if(e.code==='KeyB'){blocking=false;}
});
addEventListener('blur',()=>{
  for(const k in keys)keys[k]=false;
  blocking=false;aiming=false;mx=my=0;joy=look=null;
});
cv.onpointerdown=e=>{
  try{cv.setPointerCapture(e.pointerId)}catch(_){}
  if(e.button===2){if(weapon==='bow'&&hasBow){blocking=false;aiming=!aiming;beep(aiming?620:420,'triangle',.08);}else blocking=true;return}
  const p={id:e.pointerId,x:e.clientX,y:e.clientY};
  if(e.pointerType==='touch'&&e.clientX<innerWidth/2)joy=p;
  else{look=p;if(e.pointerType==='mouse'&&e.button===0){attack();try{const r=cv.requestPointerLock();if(r)r.catch(()=>{})}catch(_){}}}};
cv.onpointermove=e=>{
  if(joy&&e.pointerId===joy.id){mx=clamp((e.clientX-joy.x)/50);my=clamp((joy.y-e.clientY)/50)}
  if(document.pointerLockElement===cv)turn(e.movementX,e.movementY);
  else if(look&&e.pointerId===look.id){turn((e.clientX-look.x)*1.8,(e.clientY-look.y)*1.8);look.x=e.clientX;look.y=e.clientY}};
cv.onpointerup=cv.onpointercancel=e=>{
  if(e.button===2){if(!(weapon==='bow'&&hasBow)){blocking=false;aiming=false;}else blocking=false;}
  if(joy&&e.pointerId===joy.id){joy=null;mx=my=0}
  if(look&&e.pointerId===look.id)look=null};
$('atk').onpointerdown=e=>{e.preventDefault();attack()};
$('jmp').onpointerdown=e=>{e.preventDefault();jump()};
$('use').onpointerdown=e=>{e.preventDefault();use()};
$('shot').onpointerdown=e=>{e.preventDefault();weapon==='bow'?shootArrow(true):fireBeam()};
$('sw').onpointerdown=e=>{e.preventDefault();switchWeapon()};
$('blk').onpointerdown=e=>{e.preventDefault();blocking=true};
$('blk').onpointerup=$('blk').onpointercancel=()=>{blocking=false};
$('runBtn').onpointerdown=e=>{e.preventDefault();runToggle=!runToggle;$('runBtn').classList.toggle('active',runToggle);beep(runToggle?600:400,'triangle',.08);};
function togglePause(){
  if(!playing&&!paused)return;
  paused=!paused;
  $('pauseOv').style.display=paused?'flex':'none';
  $('pauseBtn').textContent=paused?'▶ ادامه':'⏸ توقف';
  if(paused&&document.exitPointerLock)document.exitPointerLock();
}
$('pauseBtn').onclick=e=>{e.preventDefault();togglePause();};
$('finishBtn').onclick=()=>{
  $('finishBtn').style.display='none';
  winCircleMesh.visible=false;
  end(true);
};
$('resumeBtn').onclick=e=>{e.preventDefault();togglePause();};
$('go').onclick=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(_){}const sw=(deathCount===1)?retryWave:0;reset(sw);$('ov').style.display='none';$('go').blur();playing=true;paused=false;$('pauseBtn').style.display='block';$('pauseOv').style.display='none';};

function update(dt){
  const f=clamp(my+(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0));
  const s=clamp(mx+(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0));
  if(blocking&&(aiming||(weapon==='bow'&&swing>0))||blocking&&!(hasHippocratesShield||ARM.s||(armed&&weapon==='sword'&&!mountedDragon)))blocking=false;
  const wantRun=(keys.ShiftLeft||keys.ShiftRight||runToggle)&&!blocking&&!aiming;
  const canRun=wantRun&&!stamExhausted&&stamina>0;
  const speedMul=(mountedDragon?2.0:(mounted?2.0:1.0))*(aiming?0.5:(blocking?0.45:(canRun?1.856:1)))*(food<=0?0.5:1);
  const sp=5.5*speedMul*dt,sn=Math.sin(yaw),cs=Math.cos(yaw);
  let wx=(cs*s-sn*f)*sp,wz=(-sn*s-cs*f)*sp;
  const len=Math.hypot(wx,wz);
  if(len>sp){wx=(wx/len)*sp;wz=(wz/len)*sp}
  mv=len>0.0001&&!downed;
  if(mv){
    move(P,wx,wz,.4,mountedDragon?dragon.y+0.5:py);
    bobT+=dt*11;
    const a=Math.atan2(wx,wz);
    face+=Math.atan2(Math.sin(a-face),Math.cos(a-face))*Math.min(1,dt*14);
  }
  if(mv&&canRun){
    stamina=Math.max(0,stamina-(100/8)*dt);
    if(stamina<=0){stamExhausted=true;}
  } else {
    stamina=Math.min(100,stamina+(100/12)*dt);
    if(stamExhausted&&stamina>=100){stamExhausted=false;}
  }
  $('stamFill').style.width=stamina+'%';
  $('stamFill').style.background=stamExhausted?'#ef4444':'linear-gradient(90deg,#22c55e,#86efac)';
  $('stamTxt').textContent=stamExhausted?'در حال پر شدن...':fa(Math.round(stamina))+'٪';
  if(food>0&&waveDelay<=0){food=Math.max(0,food-(100/300)*dt);updateFoodCoinHUD();}
  $('crosshair').style.display=(playing&&hasBow&&weapon==='bow')?'block':'none';
  $('dragonCrosshair').style.display=(playing&&mountedDragon)?'block':'none';
  if(zipAnim){
    zipAnim.t+=dt*0.75;
    const k=Math.min(1,zipAnim.t);
    P.x=zipAnim.from.x+(zipAnim.to.x-zipAnim.from.x)*k;
    py=zipAnim.from.y+(zipAnim.to.y-zipAnim.from.y)*k;
    P.z=zipAnim.from.z+(zipAnim.to.z-zipAnim.from.z)*k;
    if(k>=1){
      vy=0;
      if(zipAnim.dest==='med'){onMedRoof=true;onTower=false;onAnat1Roof=false;py=MED_ROOF.y;say('رسیدی به سقف دانشکده پزشکی!');}
      else if(zipAnim.dest==='anat1'){onAnat1Roof=true;onMedRoof=false;onTower=false;py=ANAT1_ROOF.y;say('رسیدی به سقف تالار آناتومی ۱!');}
      else if(zipAnim.dest==='min'){onMedRoof=onTower=onAnat1Roof=false;py=22;vy=0;say('رسیدی بالای برج دیده‌بانی!')}
else{onTower=true;onMedRoof=false;onAnat1Roof=false;py=TOWER_TOP;say('برگشتی به برج ساعت!');}
      zipAnim=null;
    }
    return;
  }
  if(onTower&&(Math.abs(P.x-TOWER_X)>TOWER_HALF+.4||Math.abs(P.z-TOWER_Z)>TOWER_HALF+.4))onTower=false;
  if(!mounted&&!mountedDragon){
    const onRoof=R=>py>R.y-1&&py<R.y+2.5&&roofs.some(([x,z,w,d,y])=>Math.abs(y-R.y)<.6&&Math.abs(R.x-x)<=w/2&&Math.abs(R.z-z)<=d/2&&Math.abs(P.x-x)<=w/2&&Math.abs(P.z-z)<=d/2);
    onMedRoof=onRoof(MED_ROOF);onAnat1Roof=onRoof(ANAT1_ROOF);
  }
  if(mountedDragon&&dragon){
    dragonCd=Math.max(0,dragonCd-dt);
    if(keys.KeyC||keys.ControlLeft)dragon.y=Math.max(0,dragon.y-7*dt);
    dragon.y=Math.max(0,dragon.y-1.6*dt);
    dragon.x=P.x;dragon.z=P.z;
    py=dragon.y+0.9;vy=0;
  }else{
    vy-=24*dt;
    const floorY=getFloorY(P.x,P.z);
    py=(vy<=0&&py>=floorY&&py-floorY<.6)?floorY:Math.max(floorY,py+vy*dt);
    if(py===floorY&&vy<0)vy=0;
  }
  dragonFireballs=dragonFireballs.filter(fb=>{
    fb.life-=dt;
    fb.g.position.x+=fb.dx*28*dt;
    fb.g.position.y+=fb.dy*28*dt;
    fb.g.position.z+=fb.dz*28*dt;
    if(fb.g.position.y<0.2||!free(fb.g.position.x,fb.g.position.z,0.25,fb.g.position.y)){scene.remove(fb.g);return false}
    for(const z of zombies){
      if(!z.dead&&!fb.hit.has(z)){
        const d=Math.hypot(z.position.x-fb.g.position.x,z.position.z-fb.g.position.z);
        if(d<(fb.isBig?6.5:2.4)+z.sc){
          fb.hit.add(z);z.hp-=(fb.isBig?10.5:3.5);netHit(z,(fb.isBig?10.5:3.5));z.skin.emissive.set(0xff5500);
          beep(160,'square',.14);
          if(z.hp<=0){z.dead=.001;kills++;coins+=bounty(z);updateFoodCoinHUD()}
        }
      }
    }
    for(const sb of skelBirds){
      if(!sb.dead&&!fb.hit.has(sb)){
        const d=Math.hypot(sb.x-fb.g.position.x,sb.z-fb.g.position.z);
        if(d<(fb.isBig?6.5:2.6)&&Math.abs(sb.y-fb.g.position.y)<(fb.isBig?6.0:2.5)){
          fb.hit.add(sb);sb.hp-=(fb.isBig?9:3);netHit(sb,(fb.isBig?9:3));beep(160,'square',.14);
          if(sb.hp<=0){sb.dead=true;scene.remove(sb.g);kills+=2;coins+=6;updateFoodCoinHUD();say('💀🦅 یک اسکلت سوار شکست خورد!',3);}
        }
      }
    }
    for(const zd of zombieDragons){
      if(!zd.dead&&!fb.hit.has(zd)){
        const d=Math.hypot(zd.x-fb.g.position.x,zd.z-fb.g.position.z);
        if(d<(fb.isBig?7.0:3.0)&&Math.abs(zd.y+1.2-fb.g.position.y)<(fb.isBig?6.5:2.8)){
          fb.hit.add(zd);zd.hp-=(fb.isBig?9:3);netHit(zd,(fb.isBig?9:3));beep(140,'square',.16);
          if(zd.hp<=0){zd.dead=true;scene.remove(zd.g);kills+=3;coins+=15;updateFoodCoinHUD();say('🧟🐉 یک اژدهای زامبی شکست خورد!',4);}
        }
      }
    }
    if(fb.life<=0){scene.remove(fb.g);return false}
    return true;
  });
  zombieDragonBob+=dt*9;
  zombieDragons.forEach((zd,idxZ)=>{
    if(zd.dead||CASTLE)return;
    const angleOff=(idxZ-1)*0.65;
    const tx=P.x+Math.cos(angleOff)*6,tz=P.z+Math.sin(angleOff)*6;
    const dx=tx-zd.x,dz=tz-zd.z,distP=Math.hypot(P.x-zd.x,P.z-zd.z)||1,distT=Math.hypot(dx,dz)||1;
    if(distP>10){
      zd.x+=(dx/distT)*11.0*dt;
      zd.z+=(dz/distT)*11.0*dt;
    }
    const targetY=Math.max(8.2,py+(idxZ-0.5)*0.6);
    zd.y+=(targetY-zd.y)*Math.min(1,dt*1.8);
    zd.g.position.set(zd.x,zd.y+Math.sin(zombieDragonBob+idxZ)*0.35,zd.z);
    zd.g.rotation.y=Math.atan2(P.x-zd.x,P.z-zd.z);
    const zflap=Math.sin(zombieDragonBob+idxZ)*0.55;
    zd.wings.forEach(w=>{w.wg.rotation.z=-w.side*zflap;});
    zd.cd-=dt;
    if(zd.cd<=0&&distP<40){
      zd.cd=(2.4+idxZ*0.35)*0.5;
      const fg=new THREE.Mesh(new THREE.SphereGeometry(0.45,8,8),new THREE.MeshBasicMaterial({color:0x84cc16}));
      fg.position.set(zd.x,zd.y+1.1,zd.z);
      scene.add(fg);
      const aliveAllies=allies.filter(a=>a.visible&&!a.dead);
      const tgt=(wave>=10&&imamMorteza&&!imamMorteza.dead)?imamMorteza.position:(aliveAllies.length&&Math.random()<0.25?aliveAllies[Math.floor(Math.random()*aliveAllies.length)].position:{x:P.x,z:P.z});
      const tyTgt=(tgt.x===P.x&&tgt.z===P.z)?py+1.0:1.1;
      const v=new THREE.Vector3(tgt.x-zd.x,tyTgt-(zd.y+1.1),tgt.z-zd.z).normalize();
      zombieDragonFireballs.push({g:fg,dx:v.x,dy:v.y,dz:v.z,life:3.0});
    }
  });

  skelBirdBob+=dt*10;
  skelBirds.forEach((sb,idxB)=>{
    if(sb.dead||CASTLE)return;
    const ang=skelBirdBob*0.09+idxB*1.57;
    const tx=P.x+Math.cos(ang)*14,tz=P.z+Math.sin(ang)*14;
    sb.x+=(tx-sb.x)*Math.min(1,dt*0.75);
    sb.z+=(tz-sb.z)*Math.min(1,dt*0.75);
    const ty=Math.max(4.5,py+4.5);
    sb.y+=(ty-sb.y)*Math.min(1,dt*1.8);
    sb.g.position.set(sb.x,sb.y+Math.sin(skelBirdBob+idxB)*0.3,sb.z);
    sb.g.rotation.y=Math.atan2(P.x-sb.x,P.z-sb.z);
    const fl=Math.sin(skelBirdBob+idxB)*0.6;
    sb.wings.forEach(w=>{w.wg.rotation.z=-w.side*fl;});
    sb.cd-=dt;
    const distP=Math.hypot(P.x-sb.x,P.z-sb.z);
    if(sb.cd<=0&&distP<42){
      sb.cd=(2.3+Math.random()*0.9)/1.5;
      const eg=new THREE.Group();
      box(.05,.05,.9,0x3f2e21,0,0,0,eg);
      box(.12,.12,.2,0x38bdf8,0,0,.5,eg);
      const aliveAllies=allies.filter(a=>a.visible&&!a.dead);
      const tgt=(wave>=10&&imamMorteza&&!imamMorteza.dead)?imamMorteza.position:(aliveAllies.length&&Math.random()<0.25?aliveAllies[Math.floor(Math.random()*aliveAllies.length)].position:{x:P.x,z:P.z});
      const tyTgt=(tgt.x===P.x&&tgt.z===P.z)?py+1.1:1.1;
      const v=new THREE.Vector3(tgt.x-sb.x,tyTgt-(sb.y+0.8),tgt.z-sb.z).normalize();
      eg.position.set(sb.x,sb.y+0.8,sb.z);eg.lookAt(sb.x+v.x,sb.y+0.8+v.y,sb.z+v.z);
      scene.add(eg);
      zombieDragonFireballs.push({g:eg,dx:v.x*1.2,dy:v.y*1.2,dz:v.z*1.2,life:2.6,isArrow:true});
    }
  });

  zombieDragonFireballs=zombieDragonFireballs.filter(fb=>{
    fb.life-=dt;
    const o=fb.g.position.clone();
fb.g.position.x+=fb.dx*17*dt;
    fb.g.position.y+=fb.dy*17*dt;
    fb.g.position.z+=fb.dz*17*dt;
    if(!free(fb.g.position.x,fb.g.position.z,0.15,fb.g.position.y)||wallBlocks(o.x,o.y,o.z,fb.g.position.x,fb.g.position.y,fb.g.position.z)){scene.remove(fb.g);return false}
    for(const al of allies){
      if(!al.visible||al.dead)continue;
      if(Math.hypot(al.position.x-fb.g.position.x,al.position.z-fb.g.position.z)<1.3&&Math.abs((CASTLE?al.position.y:0)+1.1-fb.g.position.y)<1.8){
        al.hp-=fb.ad||9;
        if(al.hp<=0){al.hp=0;al.dead=true;al.visible=false;say(`⚠️ ${al.name} از پا درآمد! مرحله‌ی بعد دوباره زنده میشه.`,3.5);}
        scene.remove(fb.g);return false;
      }
    }
    const d=Math.hypot(P.x-fb.g.position.x,P.z-fb.g.position.z);
    if(d<1.4&&Math.abs(py+1.0-fb.g.position.y)<1.8){
      if(blocking){takeDmg(guarded(fb.pd||11));beep(620,'triangle',.09);}
      else{takeDmg(fb.pd||11);}
      scene.remove(fb.g);return false;
    }
    if(fb.life<=0||fb.g.position.y<0.2){scene.remove(fb.g);return false}
    return true;
  });
  cats.forEach(c=>{
    c.t-=dt;if(c.t<0){c.t=2+Math.random()*4;c.tx=c.x+(Math.random()-0.5)*10;c.tz=c.z+(Math.random()-0.5)*10;}
    const kdx=c.g.position.x-P.x,kdz=c.g.position.z-P.z,kd=Math.hypot(kdx,kdz);
    if(kd<2.2&&kd>0.01&&(keys.KeyF||swing>0.5||(keys.KeyE&&!target))){
      move(c.g.position,(kdx/kd)*6.5*dt,(kdz/kd)*6.5*dt,.25);
      c.g.rotation.z=0.6;c.tx=c.g.position.x+(kdx/kd)*8;c.tz=c.g.position.z+(kdz/kd)*8;
      beep(320,'square',.08);
    }else{
      c.g.rotation.z*=0.85;
    }
    const dx=c.tx-c.g.position.x,dz=c.tz-c.g.position.z,l=Math.hypot(dx,dz);
    if(l>0.3){move(c.g.position,dx/l*1.1*dt,dz/l*1.1*dt,.25);c.g.rotation.y=Math.atan2(dx,dz);}
  });
  sparrows.forEach(sp=>{
    sp.ang+=sp.spd*dt;
    const nx=sp.cx+Math.cos(sp.ang)*sp.rad,nz=sp.cz+Math.sin(sp.ang)*sp.rad;
    sp.g.rotation.y=Math.atan2(nx-sp.g.position.x,nz-sp.g.position.z);
    sp.g.position.set(nx,sp.y+Math.sin(sp.ang*4)*0.4,nz);
    const fl=Math.sin(sp.ang*18)*0.6;sp.wl.rotation.z=fl;sp.wr.rotation.z=-fl;
  });
  if(!inBasement){
    const inCorridor=corridorZones.some(zn=>Math.abs(P.x-zn.x)<=zn.w/2+1.2&&Math.abs(P.z-zn.z)<=zn.d/2+1.2);
    if(inCorridor&&!corridorBatsTriggered){
      corridorBatsTriggered=true;
      beep(380,'triangle',.16);
      say('🦇 خفاش‌های راهرو از خواب پریدند!',2.5);
    }
    corridorBats.forEach((b,bi)=>{
      const nearBat=Math.hypot(P.x-b.cx,P.z-b.cz)<10.5;
      if(inCorridor||nearBat)b.energy=Math.min(1,b.energy+dt*2.4);
      else b.energy=Math.max(0,b.energy-dt*0.6);
      if(b.energy>0.02){
        b.ang+=b.spd*dt*(0.5+b.energy*1.4);
        const nx=b.cx+Math.cos(b.ang)*b.rad;
        const nz=b.cz+Math.sin(b.ang)*b.rad;
        const ny=b.baseY+Math.sin(b.ang*3.2+bi)*0.65;
        b.g.rotation.y=Math.atan2(nx-b.g.position.x,nz-b.g.position.z);
        b.g.position.set(nx,ny,nz);
        const fl=Math.sin(b.ang*16)*0.85*b.energy;
        b.wl.rotation.z=fl;b.wr.rotation.z=-fl;
      }else{
        b.g.position.y+=(b.baseY-0.95-b.g.position.y)*Math.min(1,dt*3);
        b.wl.rotation.z*=.85;b.wr.rotation.z*=.85;
      }
    });
  }
  const insideMed=!inBasement&&inMedSanctuary(P.x,P.z);
  medCrows.forEach((cr,ci)=>{
    cr.ang+=cr.spd*dt*(insideMed?1.45:0.45);
    cr.flapPhase+=dt*(insideMed?14:4.5);
    const nx=cr.cx+Math.cos(cr.ang)*cr.rad;
    const nz=cr.cz+Math.sin(cr.ang)*cr.rad;
    const ny=cr.cy+Math.sin(cr.ang*2.4+ci)*0.55;
    cr.g.rotation.y=Math.atan2(nx-cr.g.position.x,nz-cr.g.position.z);
    cr.g.position.set(nx,ny,nz);
    const fl=Math.sin(cr.flapPhase)*(insideMed?0.75:0.25);
    cr.wl.rotation.z=fl;cr.wr.rotation.z=-fl;
  });
  ft-=dt;if(ft<0){ft=.3;flow()}
  $('blkStat').textContent=aiming?'🎯 در حال نشانه‌گیری':'';
  

  beams=beams.filter(b=>{
    b.life-=dt;
    b.g.position.x+=b.dx*24*dt;
    b.g.position.z+=b.dz*24*dt;
    if(!free(b.g.position.x,b.g.position.z,0.2,b.g.position.y)){scene.remove(b.g);return false}
    for(const z of zombies){
      if(!z.dead&&!b.hit.has(z)){
        const d=Math.hypot(z.position.x-b.g.position.x,z.position.z-b.g.position.z);
        if(d<1.6+z.sc*.6){
          b.hit.add(z);z.hp-=2;netHit(z,2);z.skin.emissive.set(0x00aaff);
          move(z.position,b.dx*1.4,b.dz*1.4,.3);beep(210,'square',.14);
          if(z.hp<=0){z.dead=.001;kills++;coins+=bounty(z);updateFoodCoinHUD()}
        }
      }
    }
    if(b.life<=0){scene.remove(b.g);return false}
    return true;
  });
  arrows=arrows.filter(a=>{
    a.life-=dt;
    a.g.position.x+=a.dx*34*dt;
    a.g.position.y+=a.dy*34*dt;
    a.g.position.z+=a.dz*34*dt;
    if(a.g.position.y<0.2||!free(a.g.position.x,a.g.position.z,0.12,a.g.position.y)){scene.remove(a.g);return false}
    if(ARM.b)for(const zd of zombieDragons){
      if(zd.dead||a.hit.has(zd))continue;
      if(Math.hypot(zd.x-a.g.position.x,zd.z-a.g.position.z)<3.5&&Math.abs(zd.y+1.2-a.g.position.y)<3){
        const ad=a.isFire?3.6:1.8;a.hit.add(zd);zd.hp-=ad;netHit(zd,ad);beep(140,'square',.16);
        if(zd.hp<=0){zd.dead=true;scene.remove(zd.g);kills+=3;coins+=15;updateFoodCoinHUD();say('🧟🐉 یک اژدهای زامبی شکست خورد!',4);}
        if(!a.isFire){scene.remove(a.g);return false}
      }
    }
    for(const sb of skelBirds){
      if(!sb.dead&&!a.hit.has(sb)){
        const d=Math.hypot(sb.x-a.g.position.x,sb.z-a.g.position.z);
        if(d<3.0&&Math.abs(sb.y+0.5-a.g.position.y)<3.0){
          a.hit.add(sb);sb.hp-=(a.isFire?1.8:0.9)*(ARM.b?2:1);netHit(sb,(a.isFire?1.8:0.9)*(ARM.b?2:1));beep(240,'square',.1);
          if(sb.hp<=0){sb.dead=true;scene.remove(sb.g);kills+=2;coins+=6;updateFoodCoinHUD();say('💀🦅 یک اسکلت سوار شکست خورد!',3);}
          if(!a.isFire){scene.remove(a.g);return false;}
        }
      }
    }
    for(const z of zombies){
      if(!z.dead&&!a.hit.has(z)){
        const d=Math.hypot(z.position.x-a.g.position.x,z.position.z-a.g.position.z);
        if(d<2.2+z.sc*.6&&Math.abs(a.g.position.y-(z.position.y+z.sc*1.1))<3.2){
          a.hit.add(z);
          const dmg=a.isFire?1.8:0.9;
          const bd=dmg*(ARM.b?2:1);z.hp-=bd;netHit(z,bd);z.skin.emissive.set(a.isFire?0xff5500:0xaa0000);
          beep(a.isFire?180:260,'square',.1);
          if(!a.isFire&&!fireArrowReady){
            bowHits++;
            if(bowHits>=7){bowHits=7;fireArrowReady=true;beep(900,'triangle',.3);say('🔥 تیر آتشین آماده شد! با Q یا دکمه آتشین شلیک کن.',3)}
            updateChargeHUD();
          }
          if(z.hp<=0){z.dead=.001;kills++;coins+=bounty(z);updateFoodCoinHUD()}
          if(!a.isFire){scene.remove(a.g);return false}
        }
      }
    }
    if(a.life<=0){scene.remove(a.g);return false}
    return true;
  });

  let alive=0;
  zombies=zombies.filter(z=>{
    const p=z.position;z.skin.emissive.r*=.9;z.skin.emissive.b*=.9;
    if(z.dead){z.dead+=dt;z.rotation.x=-Math.min(1.55,z.dead*4);
      if(z.dead<1.4)return true;scene.remove(z);z.skin.dispose();return false}
    alive++;z.t+=dt*z.spd*3;
    if(z.typ==='ram'){ramStep(z,dt);return true}
    if(CASTLE&&(breachStep(z,dt)||ladderStep(z,dt)||siege(z,dt)))return true;
    const c=idx(p.x,p.z),near=dist[c]<=2,d=Math.hypot(P.x-p.x,P.z-p.z),reach=1.4*z.sc;
    const playerOnRoof=onTower||onMedRoof||onAnat1Roof||py>3.5;
    const playerInMed=!inBasement&&inMedSanctuary(P.x,P.z);
    let tgtX=P.x,tgtZ=P.z,tgtAlly=null,minTargetDist=d;
    if(playerInMed){
      z.roamT=(z.roamT||0)-dt;
      if(z.roamT<=0||z.roamX===undefined||inMedSanctuary(z.roamX,z.roamZ)){
        z.roamT=4+Math.random()*5;
        let rx,rz,tries=0;
        do{rx=(Math.random()-0.5)*140;rz=(Math.random()-0.5)*140;tries++;}
        while(tries<15&&(inMedSanctuary(rx,rz)||!free(rx,rz,0.5)));
        z.roamX=rx;z.roamZ=rz;
      }
      tgtX=z.roamX;tgtZ=z.roamZ;tgtAlly=true;
      minTargetDist=Math.hypot(tgtX-p.x,tgtZ-p.z);
    } else if(playerOnRoof){
      let bestAllyDist=1e9;
      for(const al of allies){
        if(!al.visible||al.dead)continue;
        const da=Math.hypot(al.position.x-p.x,al.position.z-p.z);
        if(da<bestAllyDist){bestAllyDist=da;tgtX=al.position.x;tgtZ=al.position.z;tgtAlly=al;}
      }
      if(tgtAlly)minTargetDist=bestAllyDist;
    } else if(wave>=10&&imamMorteza&&!imamMorteza.dead){
      tgtX=imamMorteza.position.x;tgtZ=imamMorteza.position.z;tgtAlly=imamMorteza;
      minTargetDist=Math.hypot(tgtX-p.x,tgtZ-p.z);
    } else {
      for(const al of allies){
        if(!al.visible||al.dead||al===imamMorteza)continue;
        const da=Math.hypot(al.position.x-p.x,al.position.z-p.z);
        if(da<6&&da<minTargetDist){minTargetDist=da;tgtX=al.position.x;tgtZ=al.position.z;tgtAlly=al;}
      }
    }
    let tx=tgtX,tz=tgtZ;
    if(!tgtAlly&&!near){let b=c;for(const n of[c-1,c+1,c-N,c+N])if(dist[n]<dist[b])b=n;tx=b%N-99.5;tz=(b/N|0)-299.5;if(dist[b]>=1e6){tx=tgtX;tz=tgtZ}}
    const ax=tx-p.x,az=tz-p.z,l=Math.hypot(ax,az)||1;
    z.rotation.y=Math.atan2(ax,az);
    if(z.canRoofJump){
      z.roofCd-=dt;
      if(playerOnRoof){
        const rFloor=getFloorY(P.x,P.z);
        if(p.y<rFloor-0.5&&z.roofCd<=0&&d<28){
          p.y=Math.max(rFloor,py);
          z.roofCd=4.5;
        }
        if(p.y>=rFloor-0.8&&d<26){
          tgtX=P.x;tgtZ=P.z;tgtAlly=null;minTargetDist=d;
        }
      }else{
        const nearRoom=rooms.find(([rcx,rcz,rw,rd])=>Math.abs(p.x-rcx)<rw/2+4&&Math.abs(p.z-rcz)<rd/2+4);
        if(nearRoom&&z.roofCd<=0&&p.y<6.5){p.y=8.2;z.roofCd=7;}
        else if(p.y>0.1&&(!nearRoom||d<12)){p.y=Math.max(0,p.y-12*dt);}
      }
    }
    if(p.y>0.1&&!z.canRoofJump){p.y=Math.max(0,p.y-12*dt);}
    if(!((tgtAlly?minTargetDist<reach-.2:(near&&d<reach-.2)))){
      const nx=p.x+ax/l*z.spd*dt,nz=p.z+az/l*z.spd*dt;
      if(!inMedSanctuary(nx,nz))move(p,ax/l*z.spd*dt,az/l*z.spd*dt,.3,p.y);
    }
    for(const o of zombies)if(o!==z&&!o.dead){const x=p.x-o.position.x,y=p.z-o.position.z,q=Math.hypot(x,y);if(q<.8&&q>0){const rx=p.x+x/q*dt,rz=p.z+y/q*dt;if(!inMedSanctuary(rx,rz))move(p,x/q*dt,y/q*dt,.3)}}
    z.legs[0].rotation.x=Math.sin(z.t)*.5;z.legs[1].rotation.x=-Math.sin(z.t)*.5;
    if(z.hasBowEnemy){
      z.bowCd-=dt;
      const bowTgtX=playerOnRoof?P.x:tgtX,bowTgtZ=playerOnRoof?P.z:tgtZ;
      const bowDist=playerOnRoof?d:minTargetDist;
      if(z.bowCd<=0&&bowDist<38&&bowDist>4){
        z.bowCd=2.5+Math.random()*1.2;
        const eg=new THREE.Group();
        box(.05,.05,.9,0x3f2e21,0,0,0,eg);
        box(.12,.12,.2,0xef4444,0,0,.5,eg);
        const v=new THREE.Vector3(bowTgtX-p.x,(py+1.1)-1.25,bowTgtZ-p.z).normalize();
        eg.position.set(p.x,1.25,p.z);eg.lookAt(p.x+v.x,1.25+v.y,p.z+v.z);
        scene.add(eg);
        zombieDragonFireballs.push({g:eg,dx:v.x*1.25,dy:v.y*1.25,dz:v.z*1.25,life:2.4,isArrow:true});
      }
    }
    z.cd-=dt;
    let hitAlly=false;
    for(const al of allies){
      if(!al.visible||al.dead)continue;
      const da=Math.hypot(al.position.x-p.x,al.position.z-p.z);
      if(da<reach&&Math.abs(al.position.y-p.y)<2.2&&!wallBlocks(p.x,p.y+1.1,p.z,al.position.x,al.position.y+1.1,al.position.z)&&z.cd<=0){
        z.cd=1.2;z.atkAt=performance.now();al.hp-=z.dmg*(1-(al.ar||0));hitAlly=true;
        if(al.hp<=0){al.hp=0;al.dead=true;al.visible=false;say(`⚠️ ${al.name} از پا درآمد! مرحله‌ی بعد دوباره زنده میشه.`,3.5);}
        break;
      }
    }
    if(!hitAlly&&near&&d<reach&&Math.abs(py-p.y)<2.2&&!wallBlocks(p.x,p.y+1.1,p.z,P.x,py+1.1,P.z)&&z.cd<=0){
      if(py-p.y>.7)z.cd=.3;
      else{
        z.cd=1.2;z.atkAt=performance.now();
        takeDmg(guarded(z.dmg));if(blocking)beep(620,'triangle',.09);
      }
    }
    return true});

  const alliesHpEl=$('alliesHp');
  const shownAllies=allies.filter(a=>a.visible||a.dead);
  if((armed||isOnlineRoom())&&shownAllies.length){
    alliesHpEl.style.display='block';
    alliesHpEl.textContent=shownAllies.map(a=>`${a.name.replace('دکتر ','')}: ${a.dead?'💀':fa(Math.max(0,Math.ceil(a.hp)))}`).join(' | ');
  } else {alliesHpEl.style.display='none';}
  for(const a of allies){
    if(!a.visible||a.dead)continue;
    const p=a.position;
    const other=allies.find(o=>o!==a&&o.visible);
    const playerElevated=(onTower||onMedRoof||onAnat1Roof||mountedDragon||py>3.5);
    let best=null,bestScore=1e9;
    for(const z of zombies)if(!z.dead){
      const q=Math.hypot(z.position.x-p.x,z.position.z-p.z);
      const taken=(other&&other.target===z)?10:0;
      const sc=q+taken;
      if((playerElevated||q<(a.range||18))&&sc<bestScore){bestScore=sc;best=z}
    }
    if(CASTLE)best=castleAI(a,dt);
    a.target=best;
    const fx=P.x+Math.cos(yaw)*a.side*4.2,fz=P.z-Math.sin(yaw)*a.side*4.2;
    const ox=best?best.position.x:fx,oz=best?best.position.z:fz;
    const rc=best?(a.range||(a.reach||1.1)+best.sc*.8):1.2,q=Math.hypot(ox-p.x,oz-p.z);
    if(!CASTLE&&!a.post&&!playerElevated&&Math.hypot(P.x-p.x,P.z-p.z)>30){
      const rx=P.x+a.side*3.2,rz=P.z+1;
      if(free(rx,rz,.35))p.set(rx,0,rz);
    } else if(!CASTLE&&q>rc&&!a.post){
      move(p,(ox-p.x)/q*4.8*dt,(oz-p.z)/q*4.8*dt,.35);a.w+=dt*14;
    }
    if(!CASTLE&&other&&!a.post){
      const sx=p.x-other.position.x,sz=p.z-other.position.z,sd=Math.hypot(sx,sz);
      if(sd>0&&sd<4.5)move(p,(sx/sd)*3.5*dt,(sz/sd)*3.5*dt,.35);
    }
    if((!CASTLE||best)&&q>.4)a.rotation.y=Math.atan2(ox-p.x,oz-p.z);
    keepOutOfPond(p,0.9);const w=q>rc?Math.sin(a.w)*.6:0;if(!CASTLE){a.legs[0].rotation.x=w;a.legs[1].rotation.x=-w}
    a.cd-=dt;a.sw=Math.max(0,a.sw-dt*3);a.arms[1].rotation.x=a.sw?-2.6+(1-a.sw)*2.1:(CASTLE&&a.idle!==undefined?a.idle:-.5);
    if(a.post&&best&&q<=rc+.4)a.aimAt=performance.now();
    if(best&&q<=rc+.4&&(a.post?canShoot(a,best):!wallBlocks(p.x,p.y+1.1,p.z,best.position.x,best.position.y+1.1,best.position.z))&&a.cd<=0){a.cd=a.rate||.85;a.sw=1;a.atkAt=performance.now();a.atkK=Math.random()*4|0;const dm=troopHit(a,best);best.hp-=dm;if(best.hp<=0&&best.hp+dm>0){soldierKills++;payCommander(a,best)}if(a.post)shotFx(p,best.position);best.skin.emissive.set(0xaa0000);beep(150,'square',.08);if(best.hp<=0){best.dead=.001;kills++}}
  }

  target=null;
  for(const n of npcs){
    const p=n.g.position;
    let fx=0,fz=0,threat=false;
    for(const z of zombies){
      if(z.dead)continue;
      const dx=p.x-z.position.x,dz=p.z-z.position.z,qd=Math.hypot(dx,dz);
      if(qd<14&&qd>.01){fx+=(dx/qd)/(qd+1);fz+=(dz/qd)/(qd+1);threat=true;}
    }
    n.t-=dt;if(n.t<0){n.t=3.5+Math.random()*4.5;
      if(n.name==='اکبر سلطانی'){n.tx=41+(Math.random()-0.5)*3;n.tz=-48+(Math.random()-0.5)*3;}
      else if(n.name==='رئیس کرمی'||n.name==='پورغریب'){n.tx=n.x+(Math.random()-0.5)*1.5;n.tz=STAGE_Z+(Math.random()-0.5)*1.5;p.y=1.2;}
      else if(Math.random()<0.45){const rm=rooms[Math.floor(Math.random()*rooms.length)];n.tx=rm[0]+(Math.random()-0.5)*(rm[2]-3);n.tz=rm[1]+(Math.random()-0.5)*(rm[3]-3);}
      else{n.tx=(Math.random()-0.5)*150;n.tz=(Math.random()-0.5)*150;}}
    const ax=threat?fx:n.tx-p.x,az=threat?fz:n.tz-p.z,v=threat?4.2:.8,l=Math.hypot(ax,az),walk=l>.2;
    if(walk){move(p,ax/l*v*dt,az/l*v*dt,.35);n.g.rotation.y=Math.atan2(ax,az);n.w+=dt*v*4}
    const a=walk?Math.sin(n.w)*.45:0;n.g.legs[0].rotation.x=a;n.g.legs[1].rotation.x=-a;
    keepOutOfPond(p,0.9);if(Math.hypot(p.x-P.x,p.z-P.z)<3.2){target=n;n.g.rotation.y=Math.atan2(P.x-p.x,P.z-p.z)}}
  if(!inBasement&&!secretOpen&&Math.hypot(P.x,P.z-BTN_Z)<2.4&&Math.abs(py-1.2)<1.5)target='stage_btn';
  if(!inBasement&&secretOpen&&Math.abs(P.x-HOLE_X)<=1.3&&Math.abs(P.z-HOLE_Z)<=1.8)target='base_elev_down';
  if(inBasement&&Math.abs(P.x-BM_PAD_X)<=1.4&&Math.abs(P.z-BM_PAD_Z)<=1.9)target='base_elev_up';
  if(inBasement&&Math.hypot(P.x-MERLIN_X,P.z-MERLIN_Z)<3.8){
    merlin.rotation.y=Math.atan2(P.x-MERLIN_X,P.z-MERLIN_Z);
    if(!merlinSpoken){
      merlinSpoken=true;
      beep(620,'triangle',.3);
      say('مرلین: سلام جلالی! تو «فرد انتخاب‌شده» هستی! نزدیک شمشیر افسانه‌ای شو و E بزن تا برش داری. بعد با کف‌پوش به دانشکده برگرد و دکتر کاشانی و دکتر دوستی رو برای شکست دادن چنگیز همراه کن!',8);
    }
    if(!target)target='merlin';
  }
  if(inBasement&&!armed&&Math.hypot(P.x-BM_ALTAR_X,P.z-BM_ALTAR_Z)<4.2)target='sword';
  if(!onTower&&!onMedRoof&&Math.hypot(P.x-(TOWER_X-TOWER_HALF),P.z-TOWER_Z)<2.4)target='elevator_up';
  if(onTower){
    if(!hasBow&&Math.hypot(P.x-TOWER_X,P.z-TOWER_Z)<2.2)target='bow';
    else if(Math.hypot(P.x-(TOWER_X-TOWER_HALF+.8),P.z-(TOWER_Z-TOWER_HALF+.8))<2.4)target='zip_to_med';
    else if(Math.hypot(P.x-TOWER_X,P.z-TOWER_Z)<2.6)target='elevator_down';
  }
  if(onMedRoof){
    if(Math.hypot(P.x-(MED_ROOF.x-5.5),P.z-(MED_ROOF.z+1.5))<4.5)target='zip_to_anat1';
    else if(Math.hypot(P.x-MED_ROOF.x,P.z-MED_ROOF.z)<3.5)target='zip_to_tower';
  }
  if(onAnat1Roof&&Math.hypot(P.x-ANAT1_ROOF.x,P.z-ANAT1_ROOF.z)<4.5)target='zip_from_anat1';
  if(!onAnat1Roof&&!onMedRoof&&!onTower&&!inBasement&&Math.hypot(P.x-(ANAT1_ROOF.x+10),P.z-ANAT1_ROOF.z)<4.2)target='zip_up_anat1';
if(CASTLE&&!zipAnim)for(const k of[-1,1])if(stAlive('min',k*17,1)){
  if(onMedRoof&&Math.hypot(P.x-zipSpot(k).x,P.z-zipSpot(k).z)<2)target=k<0?'zip_min_l':'zip_min_r';
  if(py>20&&Math.hypot(P.x-k*17,P.z-CZ)<5.2)target='zip_min_back'}
  if(Math.hypot(P.x-(DORM_X-8.5),P.z-(DORM_Z-6.5))<3.2)target='dorm_up';
  if(Math.hypot(P.x-SX,P.z-(SZ-SHOP_D/2+1))<4.5)target='shop';
  if(mountedDragon)target='dragon_dismount';
  else if(mounted)target='horse_dismount';
  else if(dragon&&!target&&Math.hypot(P.x-dragon.x,P.z-dragon.z)<4.2)target='dragon_mount';
  else if(horse&&!target&&Math.hypot(P.x-horse.x,P.z-horse.z)<3.4)target='horse_mount';
  if(CASTLE&&!mounted&&Math.hypot(P.x+65,P.z+74)<8)target='barracks';
  if(CASTLE&&!mounted&&Math.hypot(P.x+58.8,P.z+89)<3)target='armory';
  $('use').style.display=target?'flex':'none';
  $('use').textContent=target==='base_elev_down'?'🚪 رفتن به اتاق مخفی':target==='base_elev_up'?'🚪 برگشت به دانشکده پزشکی':target==='stage_btn'?'🔴 دکمه مخفی':target==='merlin'?'🧙 صحبت با مرلین':target==='sword'?'⚔️ بردار':target==='bow'?'🏹 تیرکمون':target==='elevator_up'?'⬆️ آسانسور':target==='elevator_down'?'⬇️ پایین':target==='zip_to_med'?'🪂 زیپ‌لاین':target==='zip_to_anat1'?'🪂 آناتومی ۱':target==='zip_from_anat1'?'🪂 برگشت از سقف آناتومی':target==='zip_up_anat1'?'🪂 زیپ‌لاین به سقف آناتومی':target==='zip_to_tower'?'🪂 برگشت':target==='zip_min_l'?'🪂 برج دیده‌بانی چپ':target==='zip_min_r'?'🪂 برج دیده‌بانی راست':target==='zip_min_back'?'🪂 سقف پزشکی':target==='shop'?'🛒 بقالی وحید':target==='dorm_up'?'🛗 طبقه بعد':target==='horse_mount'?'🐎 سوار شو':target==='horse_dismount'?'🐎 پیاده شو':target==='dragon_mount'?'🐉 سوار اژدها':target==='dragon_dismount'?'🐉 پیاده شو':'💬 صحبت';
  if(target==='barracks')$('use').textContent='⚔️ سربازخانه';
  if(target==='armory')$('use').textContent='🗡️ اسلحه‌خانه';
  $('hp').style.width=Math.min(100,Math.max(0,hp))+'%';$('armorFill').style.width=Math.min(100,Math.max(0,(hasArmor?armorHp:0)/50*100))+'%';
  const bz=zombies.find(z=>z.boss&&!z.dead);
  const dHpTxt=(dragonSpawned&&dragon)?(dragon.dead?' | اژدها: 💀':` | اژدها: ${fa(Math.ceil(dragon.hp))}`):'';if(waveDelay>0){$('goal').textContent=`مرحله ${fa(wave)} تمام شد | موج بعدی: ${fa(Math.ceil(waveDelay))} ثانیه${dHpTxt}`;}else{$('goal').textContent=armed?`مرحله ${fa(wave)} از ۱۰ | جسدها: ${fa(alive)}${bz?(bz.typ==='hed'?' | دکتر هدایتپور: ':' | چنگیز: ')+fa(bz.hp):''}${dHpTxt}`:'هدف: پیدا کردن شمشیر در دانشکده‌ی پزشکی';}
  msgT-=dt;if(msgT<0)$('msg').style.display='none';
  swing=Math.max(0,swing-dt*3);
  $('red').style.opacity*=.92;
  drawMap();
  if((hp<=0||downed)&&!downTick(dt))end(false);
  else if((armed||xCalled)&&!zombies.length){
    if(wave<(CASTLE?CASTLE_WAVES:10)){
      if(waveDelay<=0&&wave===0){waveDelay=30;say('⚔️ شمشیر برداشته شد! اولین موج تا ۳۰ ثانیه دیگر می‌رسد...',5);}
      else if(waveDelay<=0){
        hp=Math.min(hasArmor?150:100,hp+50);
        if(wave===2)unlockKashani();if(dragonSpawned&&dragon&&dragon.dead){dragon.dead=false;dragon.hp=dragon.maxHp;dragon.y=0;dragon.x=P.x-3;dragon.z=P.z;dragon.g.visible=true;say('🐉✨ اژدهای کوچک با اتمام مرحله دوباره ریسپاون شد!',4);}
        waveDelay=20;
        say(`مرحله ${fa(wave)} تمام شد! +۵۰ جون گرفتی. موج بعدی تا ۲۰ ثانیه دیگر می‌رسد...`,4);
      }
      else{waveDelay-=dt;if(waveDelay<=0){waveDelay=0;next();}}
    }
    else{
      if(winPhase===0){
        winPhase=1;
        winCircleMesh.visible=true;
        say('همه‌ی دشمنان شکست خوردن! برو داخل دایره‌ی طلایی جلوی در ورودی دانشکده‌ی پزشکی.',7);
      }
      if(winPhase===1){
        const nearEntrance=!inBasement&&Math.hypot(P.x-WIN_SPOT_X,P.z-WIN_SPOT_Z)<3.6;
        $('finishBtn').style.display=nearEntrance?'block':'none';
      }
    }
  }}

function drawMap(){
  const g=$('map').getContext('2d'),S=v=>(v+100)*(120/200);
  g.clearRect(0,0,120,120);g.fillStyle='#8a775599';
  for(const [x,z,w,d] of rooms)g.fillRect(S(x-w/2),S(z-d/2),w*(120/200),d*(120/200));
  g.fillStyle='#a8997799';g.fillRect(S(-25),S(-3),6*(120/200),8*(120/200));
  const dot=(x,z,c,r)=>{g.fillStyle=c;g.beginPath();g.arc(S(x),S(z),r,0,7);g.fill()};
  dot(TOWER_X,TOWER_Z,'#e8c04a',3);
  if(!armed)dot(0,secretOpen?-63.7:STAGE_Z,secretOpen?'#ffd700':'#ef4444',4);
  npcs.forEach(n=>dot(n.g.position.x,n.g.position.z,n.name==='گنده گوز'?'#fa0':n.name==='نوروزی'?'#38bdf8':(n.name==='رئیس کرمی'||n.name==='پورغریب')?'#fde047':'#4af',1.6));
  allies.forEach(a=>a.visible&&dot(a.position.x,a.position.z,'#5f5',1.9));
  zombies.forEach(z=>z.dead||dot(z.position.x,z.position.z,'#f44',z.boss?2.6:1.6));
  fanGirls.forEach(fg=>dot(fg.g.position.x,fg.g.position.z,'#ff69b4',1.9));
  if(horse)dot(horse.x,horse.z,'#facc15',3.5);
  if(dragon)dot(dragon.x,dragon.z,'#fb923c',4);
  zombieDragons.forEach(zd=>{if(!zd.dead)dot(zd.x,zd.z,'#84cc16',2.6);});
  skelBirds.forEach(sb=>{if(!sb.dead)dot(sb.x,sb.z,'#38bdf8',2.3);});
}

let last=0;
function loop(t){
  requestAnimationFrame(loop);
  const dt=Math.min(.05,(t-last)/1000);last=t;
  if(playing&&!paused)update(dt); else if(winPhase>=2){updateVictoryFans(dt);msgT-=dt;if(msgT<0)$('msg').style.display='none';}
  if(horse){
    if(mounted){
      horse.x=P.x;horse.z=P.z;
      horseYaw+=Math.atan2(Math.sin(face-horseYaw),Math.cos(face-horseYaw))*Math.min(1,dt*12);
      horseV-=24*dt;horseH=Math.max(0,horseH+horseV*dt);
      py=0.82+horseH+(mv?Math.abs(Math.sin(horseBob))*0.12:0);
    }
    if(!mounted)horseH=0;
    horse.g.position.set(horse.x,horseH,horse.z);
    horse.g.rotation.y=horseYaw;
    if(mv&&mounted){horseBob+=dt*18;}
    const legSwing=mv&&mounted?Math.sin(horseBob)*0.65:0;
    horse.legs[0].rotation.x=legSwing;
    horse.legs[1].rotation.x=-legSwing;
    horse.legs[2].rotation.x=-legSwing;
    horse.legs[3].rotation.x=legSwing;
  }
  if(dragon){
    if(mountedDragon){
      dragon.x=P.x;dragon.z=P.z;
      dragonYaw+=Math.atan2(Math.sin(face-dragonYaw),Math.cos(face-dragonYaw))*Math.min(1,dt*12);
      dragonBob+=dt*(mv?14:6);
    }
    dragon.g.position.set(dragon.x,dragon.y+(mountedDragon?Math.sin(dragonBob)*0.18:0),dragon.z);
    dragon.g.rotation.y=dragonYaw;
    const flap=Math.sin(dragonBob)*0.55;
    dragon.wings.forEach(w=>{w.wg.rotation.z=-w.side*flap;});
  }
  me.position.set(P.x,py+(downed?.25:0),P.z);me.rotation.y=face;me.rotation.order='YXZ';me.rotation.x=downed?-Math.PI/2:0;if(target==='stand'){me.position.y=-.04;me.rotation.y=-window.seatK*Math.PI/2}
  const inStairsOrBasement=inBasement;
  me.visible=true;
  mySword.visible=(!mountedDragon&&armed&&weapon==='sword');
  myBow.visible=(!mountedDragon&&hasBow&&weapon==='bow');
  const air=!mounted&&!mountedDragon&&py-getFloorY(P.x,P.z)>.3,w=air?0:mv?Math.sin(bobT)*.6:0;
  me.legs[0].rotation.x=air?.6:w;me.legs[1].rotation.x=air?-.4:-w;
  if(myShieldMesh)myShieldMesh.visible=((hasHippocratesShield||ARM.s)&&blocking);
  if(blocking&&hasHippocratesShield){
    me.arms[0].rotation.x=-1.35;me.arms[0].rotation.z=-0.5;
    me.arms[1].rotation.x=-0.7;me.arms[1].rotation.z=0.3;
  }else if(blocking){
    me.arms[1].rotation.x=-1.3;me.arms[1].rotation.z=-0.55;me.arms[0].rotation.x=-0.4;me.arms[0].rotation.z=0;
  }else if(weapon==='fists'&&swing>0){
    const p=(1-swing);
    if(punchType===0){
      // حرکت ۱: مشت مستقیم راست (Jab)
      me.arms[1].rotation.x=-1.65*Math.sin(p*Math.PI);me.arms[1].rotation.z=0;
      me.arms[0].rotation.x=-0.45;me.arms[0].rotation.z=0;
    }else if(punchType===1){
      // حرکت ۲: هوک چپ (Left Hook)
      me.arms[0].rotation.x=-1.55*Math.sin(p*Math.PI);me.arms[0].rotation.z=-0.85*Math.sin(p*Math.PI);
      me.arms[1].rotation.x=-0.45;me.arms[1].rotation.z=0;
    }else{
      // حرکت ۳: آپرکات راست (Uppercut)
      me.arms[1].rotation.x=-2.25*Math.sin(p*Math.PI);me.arms[1].rotation.z=0.35*Math.sin(p*Math.PI);
      me.arms[0].rotation.x=-0.65;me.arms[0].rotation.z=0;
    }
  }else{
    me.arms[0].rotation.z=0;me.arms[1].rotation.z=0;
    me.arms[0].rotation.x=(armed&&weapon==='sword')?-.2:-w*.6;
    me.arms[1].rotation.x=(armed&&weapon==='sword')?(swing?-2.6+(1-swing)*2.1:-.5):w*.6;
  }
  const targetFov=(aiming&&hasBow&&weapon==='bow')?45:(innerWidth>innerHeight?70:65);
  if(Math.abs(cam.fov-targetFov)>0.2){cam.fov+=(targetFov-cam.fov)*Math.min(1,dt*12);cam.updateProjectionMatrix();}
  const e=.38-pitch*.5,tx=P.x,ty=py+1.55,tz=P.z;
  if(inStairsOrBasement){
    let D=(aiming&&hasBow&&weapon==='bow')?1.8:2.7*xZoom;
    for(;D>1.1;D-=.25)if(free(tx+Math.sin(yaw)*Math.cos(e)*D,tz+Math.cos(yaw)*Math.cos(e)*D,.3))break;
    cam.position.set(tx+Math.sin(yaw)*Math.cos(e)*D,Math.max(BASEMENT_Y+.8,ty+Math.sin(e)*D),tz+Math.cos(yaw)*Math.cos(e)*D);
    cam.lookAt(tx,ty+.1,tz);
  }else{
    let D=(aiming&&hasBow&&weapon==='bow')?3.4:(innerWidth>innerHeight?8:6.5)*xZoom;
    for(;D>1.3;D-=.35)if(free(tx+Math.sin(yaw)*Math.cos(e)*D,tz+Math.cos(yaw)*Math.cos(e)*D,.3,CASTLE&&py>6?ty+Math.sin(e)*D:0))break;
    cam.position.set(tx+Math.sin(yaw)*Math.cos(e)*D,Math.max(.5,ty+Math.sin(e)*D),tz+Math.cos(yaw)*Math.cos(e)*D);
    cam.lookAt(tx,ty+.1,tz);
  }
  relic.rotation.y+=dt;relic.position.y=BASEMENT_Y+2.05+Math.sin(t/400)*.14;
  if(typeof altarRing!=='undefined')altarRing.rotation.z+=dt*1.5;
  if(typeof swordAura!=='undefined')swordAura.scale.setScalar(1+Math.sin(t/300)*0.08);
  if(typeof stageSacredGlow!=='undefined')stageSacredGlow.material.opacity=0.18+Math.sin(t/350)*0.06;
  candelabraFlames.forEach((fl,i)=>{fl.scale.y=0.9+Math.sin(t/90+i*1.7)*0.22;});
  if(typeof bmCandleFlames!=='undefined')bmCandleFlames.forEach((fl,i)=>{fl.scale.y=0.88+Math.sin(t/85+i*1.9)*0.24;});
  eerieFlowers.forEach((fl,i)=>{fl.rotation.y+=dt*0.6;fl.rotation.z=Math.sin(t/500+i)*0.12;});
  bowRelic.rotation.y-=dt;bowRelic.position.y=TOWER_TOP+1.2+Math.sin(t/400)*.08;
  P.swing=swing;if(swing>(P.last||0))P.k=Math.random()*4|0;P.last=swing;if(typeof fxArms==='function')fxArms();
  R.render(scene,cam)}
requestAnimationFrame(loop);

/* =========================================================
   سیستم آنلاین، روم‌ها، مدیریت اونر، سیو مرحله و ۶ اسکین
   ========================================================= */
const SKINS = [
  {id:'boy',       name:'پسر خرخون', shirt:0x2c5d8f, pants:0x1e293b, skin:0xd9a47c, hair:0x2b1b10,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/><rect x="18" y="42" width="28" height="22" rx="6" fill="#2c5d8f"/><rect x="20" y="14" width="24" height="28" rx="10" fill="#d9a47c"/><path d="M18 22 Q32 6 46 22 L46 16 Q32 4 18 16 Z" fill="#2b1b10"/><rect x="21" y="25" width="9" height="6" rx="2" fill="none" stroke="#111" stroke-width="2"/><rect x="34" y="25" width="9" height="6" rx="2" fill="none" stroke="#111" stroke-width="2"/><line x1="30" y1="28" x2="34" y2="28" stroke="#111" stroke-width="2"/><circle cx="25.5" cy="28" r="1.5" fill="#111"/><circle cx="38.5" cy="28" r="1.5" fill="#111"/><path d="M27 36 Q32 39 37 36" fill="none" stroke="#5a3322" stroke-width="2"/></svg>`},
  {id:'girl',      name:'فاتی کاماندو', shirt:0x111827, pants:0x111827, skin:0xf1c27d, hair:0x111827,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/><path d="M10 64 Q10 12 32 10 Q54 12 54 64 Z" fill="#0f172a"/><ellipse cx="32" cy="30" rx="12" ry="14" fill="#f1c27d"/><circle cx="27" cy="28" r="1.8" fill="#111"/><circle cx="37" cy="28" r="1.8" fill="#111"/><path d="M28 35 Q32 38 36 35" fill="none" stroke="#7c2d12" stroke-width="1.8"/><path d="M16 42 Q32 50 48 42" fill="none" stroke="#334155" stroke-width="2"/></svg>`},
  {id:'wizard',    name:'جادوگر',     shirt:0x1e3a8a, pants:0x172554, skin:0xe5b89b, hair:0xf1f5f9,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0f172a"/><polygon points="32,2 14,24 50,24" fill="#1e3a8a"/><rect x="10" y="21" width="44" height="5" rx="2" fill="#e8c04a"/><rect x="20" y="24" width="24" height="22" rx="8" fill="#e5b89b"/><path d="M19 36 Q32 62 45 36 L42 32 L22 32 Z" fill="#f1f5f9"/><circle cx="27" cy="30" r="1.8" fill="#111"/><circle cx="37" cy="30" r="1.8" fill="#111"/></svg>`},
  {id:'warrior',   name:'جنگجوی هخامنشی', shirt:0x7f1d1d, pants:0x292524, skin:0xd6a075, hair:0x1c1917,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e1b18"/><rect x="14" y="44" width="36" height="20" rx="5" fill="#7f1d1d"/><rect x="18" y="14" width="28" height="30" rx="10" fill="#d6a075"/><path d="M16 18 Q32 4 48 18 L48 12 Q32 0 16 12 Z" fill="#d4af37"/><rect x="17" y="16" width="30" height="5" fill="#b45309"/><path d="M20 34 Q32 48 44 34 L42 31 L22 31 Z" fill="#1c1917"/><circle cx="27" cy="26" r="1.8" fill="#111"/><circle cx="37" cy="26" r="1.8" fill="#111"/></svg>`},
  {id:'morteza',   name:'مرتضی',      shirt:0x065f46, pants:0x1e293b, skin:0xf3c6a5, hair:0x5c3a21, secret:true,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e1b14"/><circle cx="32" cy="28" r="24" fill="rgba(250,204,21,0.35)"/><circle cx="32" cy="28" r="19" fill="none" stroke="#fde047" stroke-width="2"/><path d="M14 48 Q16 10 32 10 Q48 10 50 48 Z" fill="#5c3a21"/><ellipse cx="32" cy="29" rx="11" ry="13" fill="#f3c6a5"/><path d="M22 33 Q32 44 42 33 L40 31 L24 31 Z" fill="#5c3a21"/><circle cx="27" cy="26" r="1.6" fill="#111"/><circle cx="37" cy="26" r="1.6" fill="#111"/><path d="M16 64 Q32 44 48 64 Z" fill="#065f46"/></svg>`},
  {id:'patrick',   name:'پاتریک',     shirt:0xf472b6, pants:0x84cc16, skin:0xf472b6, hair:0xf472b6,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0c4a6e"/><polygon points="32,4 16,52 48,52" fill="#f472b6"/><rect x="16" y="46" width="32" height="18" fill="#84cc16"/><ellipse cx="27" cy="28" rx="4" ry="5" fill="#fff"/><ellipse cx="37" cy="28" rx="4" ry="5" fill="#fff"/><circle cx="27" cy="29" r="1.8" fill="#111"/><circle cx="37" cy="29" r="1.8" fill="#111"/><path d="M24 38 Q32 44 40 38" fill="none" stroke="#9d174d" stroke-width="2.5"/></svg>`},
  {id:'minaei',    name:'مینایی',     shirt:0x334155, pants:0x0f172a, skin:0xd9a47c, hair:0x94a3b8,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/><rect x="12" y="44" width="40" height="20" rx="5" fill="#334155"/><polygon points="28,44 32,64 36,44" fill="#f8fafc"/><polygon points="31,44 32,58 33,44" fill="#b91c1c"/><ellipse cx="32" cy="28" rx="13" ry="15" fill="#d9a47c"/><path d="M18 22 Q19 30 22 32" stroke="#64748b" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M46 22 Q45 30 42 32" stroke="#64748b" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="27" cy="27" r="1.6" fill="#111"/><circle cx="37" cy="27" r="1.6" fill="#111"/><path d="M28 36 Q32 38 36 36" fill="none" stroke="#7c5238" stroke-width="1.6"/></svg>`},
  {id:'homelander',name:'هوم لندر',   shirt:0x1e3a8a, pants:0x1e3a8a, skin:0xf1c27d, hair:0xfacc15,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/><path d="M8 64 L16 42 L48 42 L56 64 Z" fill="#1e3a8a"/><polygon points="16,44 32,52 48,44" fill="#dc2626"/><rect x="20" y="14" width="24" height="28" rx="9" fill="#f1c27d"/><path d="M19 20 Q32 4 45 20 L44 12 Q32 2 20 12 Z" fill="#facc15"/><circle cx="27" cy="26" r="1.8" fill="#ef4444"/><circle cx="37" cy="26" r="1.8" fill="#ef4444"/><path d="M26 35 L38 35" stroke="#7c2d12" stroke-width="2"/></svg>`},
  {id:'roshan',    name:'مسعود روشن‌پژوه', shirt:0x1f3530, pants:0x0f172a, skin:0xc9906a, hair:0xc9906a,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#e2e8f0"/><path d="M4 64Q8 43 32 42Q56 43 60 64Z" fill="#1f3530"/><path d="M14 50V64M24 46V64M40 46V64M50 50V64M6 56H58" stroke="#cbd5e1" fill="none"/><ellipse cx="32" cy="27" rx="15" ry="18" fill="#c9906a"/><path d="M23 21q4-3 7 0M34 21q3-3 7 0" stroke="#3b2a20" stroke-width="1.6" fill="none"/><circle cx="26.5" cy="25" r="1.7" fill="#2b1b10"/><circle cx="37.5" cy="25" r="1.7" fill="#2b1b10"/><path d="M22 36q4-6 10-3q6-3 10 3q-5-2-10-1q-5-1-10 1z" fill="#241a14"/><path d="M27 39q5 3 10 0" stroke="#7c2d12" fill="none"/></svg>`},
  {id:'assassin',  name:'حشاشین',     shirt:0xe2e8f0, pants:0x1e293b, skin:0xd6a075, hair:0x1c1917,
   svg:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#111827"/><path d="M12 64 L18 36 L46 36 L52 64 Z" fill="#f1f5f9"/><polygon points="24,36 32,56 40,36" fill="#991b1b"/><path d="M14 42 Q32 6 50 42 L44 26 Q32 14 20 26 Z" fill="#f8fafc"/><polygon points="32,8 22,26 42,26" fill="#0f172a" opacity="0.65"/><polygon points="32,12 24,25 32,21 40,25" fill="#f8fafc"/><rect x="24" y="25" width="16" height="12" rx="4" fill="#1e293b" opacity="0.8"/><circle cx="28" cy="29" r="1.4" fill="#f8fafc"/><circle cx="36" cy="29" r="1.4" fill="#f8fafc"/><line x1="46" y1="54" x2="58" y2="38" stroke="#cbd5e1" stroke-width="2.5"/></svg>`}
];

function hexCss(n){return '#'+n.toString(16).padStart(6,'0');}

function createSkinnedHuman(skinId){
  const sk = SKINS.find(s=>s.id===skinId) || SKINS[0];
  const g = human(sk.shirt, sk.pants, sk.skin);
  if(sk.id==='wizard'){
    // Tall pointed hat with gold trim & star buckle
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.47,0.47,0.05,14),M(0x1e3a8a));
    brim.position.set(0,2.14,0);g.add(brim);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.27,0.8,12),M(0x1e3a8a));
    cone.position.set(0,2.54,0);g.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.28,0.07,12),M(0xe8c04a));
    band.position.set(0,2.19,0);g.add(band);
    box(0.08,0.08,0.04,0xfde047,0,2.21,0.27,g);
    // Long white beard
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.18,0.68,8),M(0xf1f5f9));
    beard.position.set(0,1.52,0.2);beard.rotation.x=Math.PI;g.add(beard);
    // Flowing wizard cloak (شنل جادوگر)
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.84,1.38,0.08),new THREE.MeshLambertMaterial({color:0x0f1f56}));
    cloak.position.set(0,1.06,-0.23);cloak.rotation.x=0.14;g.add(cloak);
    // Gold collar & mantle
    box(0.76,0.12,0.46,0xe8c04a,0,1.62,-0.02,g);
    box(0.7,0.08,0.42,0x172554,0,1.54,-0.02,g);
    // Ornate robe front panel, runes & belt
    box(0.22,0.72,0.04,0xe8c04a,0,1.25,0.18,g);
    box(0.14,0.72,0.05,0x172554,0,1.25,0.185,g);
    for(const ry of [1.45,1.28,1.11]){
      box(0.06,0.06,0.02,0x38bdf8,0,ry,0.215,g);
    }
    box(0.66,0.08,0.38,0x78350f,0,0.96,0,g);
    box(0.14,0.11,0.06,0xfacc15,0,0.96,0.19,g);
    // Gold sleeve cuffs
    g.arms.forEach(a=>box(0.24,0.07,0.26,0xe8c04a,0,-0.62,0,a));
    // عصای جادوگر حذف شد
  } else if(sk.id==='warrior'){
    // Slightly taller Achaemenid warrior (جنگجوی هخامنشی)
    g.scale.setScalar(1.1);
    // Breastplate & royal trim
    box(0.68,0.48,0.4,0x475569,0,1.38,0,g);
    box(0.7,0.08,0.42,0xd4af37,0,1.6,0,g);
    box(0.66,0.08,0.38,0xb45309,0,1.12,0,g);
    // Full bronze/gold Achaemenid helmet (کلاهخود)
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.24,0.26,0.26,12),M(0xd4af37));
    helm.position.set(0,2.14,0);g.add(helm);
    const helmTop = new THREE.Mesh(new THREE.SphereGeometry(0.24,10,8,0,Math.PI*2,0,Math.PI/2),M(0xb45309));
    helmTop.position.set(0,2.24,0);g.add(helmTop);
    box(0.08,0.22,0.08,0xd4af37,0,2.04,0.22,g); // nose guard
    box(0.08,0.18,0.36,0x7f1d1d,0,2.46,-0.02,g); // helmet crest
    for(const sx of [-0.23,0.23]) box(0.06,0.24,0.18,0xd4af37,sx,1.94,0.06,g); // cheek guards
    // Beard
    box(0.36,0.22,0.12,0x1c1917,0,1.7,0.19,g);
  } else if(sk.id==='girl'){
    // Slightly shorter girl (دختر محجبه) - fixed face z-position so hijab never covers eyes/face
    g.scale.setScalar(0.92);
    // Chador / modest cloak body
    box(0.68,1.32,0.42,0x0f172a,0,1.06,-0.02,g);
    box(0.72,0.12,0.44,0x1e293b,0,1.62,-0.02,g);
    // Hijab framing head cleanly WITHOUT covering the face (front is at z=+0.20)
    box(0.50,0.12,0.46,0x0f172a,0,2.13,-0.02,g); // top
    box(0.52,0.52,0.24,0x0f172a,0,1.88,-0.14,g); // back of hijab
    for(const sx of [-0.23,0.23]) box(0.08,0.46,0.34,0x0f172a,sx,1.88,-0.01,g); // left/right sides
    box(0.46,0.10,0.14,0x0f172a,0,1.64,0.10,g); // under-chin scarf wrap
    box(0.42,0.06,0.04,0x334155,0,2.04,0.19,g); // neat front hairline edge
    // Cute blush & subtle lips
    for(const sx of [-0.14,0.14]) box(0.06,0.03,0.01,0xf4a896,sx,1.82,0.205,g);
    box(0.10,0.02,0.01,0xbe123c,0,1.76,0.205,g);
  } else if(sk.id==='boy'){
    // Slightly shorter boy (پسر درسخون) - detailed nerd glasses & backpack
    g.scale.setScalar(0.92);
    // Detailed backpack with straps, pocket & zipper
    box(0.44,0.54,0.22,0x334155,0,1.32,-0.28,g);
    box(0.36,0.22,0.06,0x475569,0,1.20,-0.40,g);
    box(0.36,0.03,0.02,0xe8c04a,0,1.30,-0.43,g);
    for(const sx of [-0.20,0.20]) box(0.07,0.46,0.04,0x1e293b,sx,1.38,0.18,g); // straps
    // Detailed collared shirt & tie
    box(0.24,0.20,0.04,0xf8fafc,0,1.54,0.175,g);
    box(0.07,0.26,0.05,0x991b1b,0,1.38,0.185,g);
    // Proper hollow-frame glasses with bridge, temples & subtle translucent lenses
    const frameC=0x111827;
    const lensMat=new THREE.MeshBasicMaterial({color:0xbae6fd,transparent:true,opacity:0.32});
    for(const ex of [-0.10,0.10]){
      box(0.13,0.02,0.03,frameC,ex,1.95,0.225,g);
      box(0.13,0.02,0.03,frameC,ex,1.85,0.225,g);
      box(0.02,0.12,0.03,frameC,ex-0.06,1.90,0.225,g);
      box(0.02,0.12,0.03,frameC,ex+0.06,1.90,0.225,g);
      box(0.10,0.08,0.01,lensMat,ex,1.90,0.218,g);
    }
    box(0.08,0.02,0.03,frameC,0,1.91,0.225,g);
    for(const sx of [-0.19,0.19]) box(0.02,0.02,0.26,frameC,sx,1.91,0.10,g);
    box(0.46,0.06,0.12,0x1f140c,0.06,2.14,0.17,g);
  } else if(sk.id==='morteza'){
    // Highly detailed Morteza character
    g.scale.setScalar(1.06);
    box(0.48,0.14,0.46,0x5c3a21,0,2.11,0,g);
    box(0.44,0.08,0.14,0x4a2e1a,0,2.16,0.14,g);
    for(const sx of [-0.22,0.22]) box(0.10,0.56,0.28,0x5c3a21,sx,1.82,0.03,g);
    box(0.50,0.74,0.18,0x5c3a21,0,1.70,-0.17,g);
    box(0.32,0.15,0.10,0x4a2e1a,0,1.72,0.19,g);
    box(0.24,0.05,0.04,0x4a2e1a,0,1.79,0.215,g);
    const gGold=new THREE.MeshStandardMaterial({color:0xd4af37,metalness:0.7,roughness:0.3});
    box(0.78,1.32,0.08,gGold,0,1.08,-0.23,g);
    box(0.72,1.26,0.04,0x064e3b,0,1.08,-0.19,g);
    box(0.74,0.12,0.42,gGold,0,1.62,0,g);
    box(0.68,0.09,0.38,0x064e3b,0,1.53,0,g);
    box(0.16,0.55,0.04,gGold,0,1.28,0.175,g);
    box(0.66,0.10,0.38,gGold,0,0.96,0,g);
    box(0.14,0.12,0.06,0x065f46,0,0.96,0.195,g);
    g.arms.forEach(a=>box(0.24,0.10,0.26,gGold,0,-0.62,0,a));
    const halo=new THREE.Mesh(new THREE.TorusGeometry(0.36,0.045,10,24),new THREE.MeshBasicMaterial({color:0xfde047}));
    halo.position.set(0,2.14,-0.15);g.add(halo);
    const haloInner=new THREE.Mesh(new THREE.TorusGeometry(0.28,0.015,8,20),new THREE.MeshBasicMaterial({color:0xfef08a}));
    haloInner.position.set(0,2.14,-0.15);g.add(haloInner);
  } else if(sk.id==='patrick'){
    // Pointed pink head
    const head=new THREE.Mesh(new THREE.ConeGeometry(0.28,0.75,10),M(0xf472b6));
    head.position.set(0,2.15,0);g.add(head);
    box(0.64,0.34,0.36,0x84cc16,0,0.92,0,g);
  } else if(sk.id==='minaei'){
    // Bald top matching avatar: cover default hair with skin tone
    box(0.47,0.13,0.45,0xd9a47c,0,2.11,0,g);
    // Hair ONLY on the sides of the head (grey/silver)
    for(const sx of [-0.225,0.225]){
      box(0.06,0.2,0.26,0x64748b,sx,1.9,-0.02,g);
      box(0.05,0.14,0.18,0x94a3b8,sx,1.86,-0.08,g);
    }
    // No beard! Clean face
    // Detailed suit & tie
    box(0.24,0.44,0.04,0xf8fafc,0,1.42,0.175,g); // crisp white shirt V-front
    box(0.09,0.42,0.05,0xb91c1c,0,1.38,0.19,g);  // red tie
    box(0.11,0.04,0.06,0xcbd5e1,0,1.34,0.195,g); // tie clip
    for(const sx of [-0.14,0.14]){
      box(0.12,0.42,0.05,0x1e293b,sx,1.42,0.18,g); // suit lapels
    }
    box(0.09,0.06,0.04,0xf8fafc,0.17,1.44,0.185,g); // pocket square
    for(const by of [1.22,1.1]) box(0.05,0.05,0.03,0x0f172a,0.04,by,0.185,g); // buttons
    box(0.64,0.07,0.36,0x0f172a,0,0.92,0,g); // belt
    box(0.1,0.08,0.05,0xcbd5e1,0,0.92,0.185,g); // silver belt buckle
  } else if(sk.id==='homelander'){
    // Clean blonde swept hair (completely covers default dark hair without z-fighting)
    box(0.49,0.15,0.47,0xfacc15,0,2.125,0,g);
    box(0.47,0.08,0.14,0xeab308,0,2.18,0.16,g);
    for(const sx of [-0.225,0.225]) box(0.05,0.16,0.24,0xfacc15,sx,2.0,-0.02,g);
    // Fixed Homelander face: clean glowing red eyes & sharp brow + subtle smirk
    for(const ex of [-0.10,0.10]){
      box(0.075,0.065,0.025,new THREE.MeshBasicMaterial({color:0xff2a2a}),ex,1.9,0.215,g);
      box(0.095,0.022,0.025,0xd97706,ex,1.945,0.215,g);
    }
    box(0.12,0.02,0.02,0x7c2d12,0,1.76,0.21,g);
    // Detailed Homelander suit: red/white/gold chest trim, shoulder eagles, belt, boots, gloves
    box(0.66,0.1,0.38,0xdc2626,0,1.56,0,g); // red upper collar trim
    for(const sx of [-0.36,0.36]){
      box(0.2,0.14,0.38,0xfacc15,sx,1.62,0,g); // golden shoulder pauldrons
    }
    // Chest stripes & V-emblem
    box(0.48,0.08,0.04,0xfacc15,0,1.42,0.18,g);
    box(0.42,0.07,0.04,0xdc2626,0,1.34,0.18,g);
    box(0.36,0.06,0.04,0xf8fafc,0,1.27,0.18,g);
    // Belt with gold buckle
    box(0.66,0.09,0.38,0xdc2626,0,0.96,0,g);
    box(0.18,0.12,0.06,0xfacc15,0,0.96,0.19,g);
    // Red gloves & boots
    g.arms.forEach(a=>box(0.22,0.2,0.22,0xdc2626,0,-0.78,0,a));
    g.legs.forEach(l=>box(0.25,0.24,0.28,0xdc2626,0,-0.8,0.02,l));
    // Flowing red cape with gold inner lining
    box(0.8,1.34,0.08,0xdc2626,0,1.06,-0.23,g);
    box(0.76,1.28,0.03,0xb91c1c,0,1.06,-0.19,g);
  } else if(sk.id==='roshan'){
    // مسعود روشن‌پژوه - کچل (بدون مو) با سیبیل نازک و کم‌پشت و میکروفون
    box(0.48,0.14,0.46,0xd9a47c,0,2.115,0,g); // سر کچل (پوشش کامل موی پیش‌فرض)
    box(.30,.075,.04,0x241a14,0,1.80,.215,g);
    for(const x of[-.15,.15]){box(.09,.05,.035,0x241a14,x*1.05,1.775,.212,g).rotation.z=x<0?.35:-.35;
      box(.11,.028,.02,0x3b2a20,x*.72,1.965,.212,g);ell(.045,.08,.05,0xc08a66,x*1.5,1.88,0,g)}
    box(.30,.08,.02,0x8d7b70,0,1.69,.203,g);box(.07,.11,.06,0xc08a66,0,1.86,.215,g);
    // هیکل چاق: تنه و شکم پهن، غبغب، دست و پای کلفت
    const cv=document.createElement('canvas');cv.width=cv.height=64;const c=cv.getContext('2d');
    c.fillStyle='#1f3530';c.fillRect(0,0,64,64);
    for(let i=0;i<64;i+=16){c.fillStyle='#111c2e99';c.fillRect(i+5,0,6,64);c.fillRect(0,i+5,64,6);c.fillStyle='#cbd5e1aa';c.fillRect(i,0,1.5,64);c.fillRect(0,i,64,1.5)}
    const plaid=new THREE.MeshLambertMaterial({map:new THREE.CanvasTexture(cv)});
    box(.90,.80,.60,plaid,0,1.27,0,g);
    g.arms.forEach(m=>m.children[0].material=plaid);
    box(.52,.20,.44,0xc9906a,0,1.72,0,g);
    box(.14,.14,.02,0xc9906a,0,1.60,.306,g);
    for(const x of[-.14,.14])box(.2,.08,.05,0xe2e8f0,x,1.65,.315,g).rotation.z=x<0?-.5:.5;
    box(.92,.09,.62,0x0f172a,0,.88,0,g);
    box(.12,.09,.03,0xe8c04a,0,.88,.32,g);
    g.arms.forEach((m,i)=>{m.position.x=i?.58:-.58;m.scale.set(1.35,1,1.35)});
    g.legs.forEach((m,i)=>{m.position.x=i?.22:-.22;m.scale.set(1.5,1,1.5)});
    const mic=new THREE.Group();
    cyl(0.035,0.03,0.28,0x111827,0,0.12,0,8,mic);
    const micTop=new THREE.Mesh(new THREE.SphereGeometry(0.065,10,8),M(0x94a3b8));
    micTop.position.set(0,0.30,0);mic.add(micTop);
    box(0.09,0.09,0.09,0xdc2626,0,0.18,0,mic);
    mic.position.set(0,-0.68,0.16);mic.rotation.x=-0.5;
    g.arms[0].add(mic);
  } else if(sk.id==='assassin'){
    // حشاشین - شبیه شخصیت‌های Assassin's Creed با هود نوک‌تیز سفید، شال قرمز و هیدن‌بلید
    const whiteCloth=new THREE.MeshLambertMaterial({color:0xf1f5f9});
    const crimson=new THREE.MeshLambertMaterial({color:0x991b1b});
    const leather=new THREE.MeshLambertMaterial({color:0x3f2e21});
    const steel=new THREE.MeshStandardMaterial({color:0xcbd5e1,metalness:0.85,roughness:0.2});
    box(0.48,0.46,0.46,whiteCloth,0,1.96,-0.04,g);
    const beak=new THREE.Mesh(new THREE.ConeGeometry(0.14,0.24,4),whiteCloth);
    beak.rotation.x=Math.PI/2+0.22;beak.rotation.y=Math.PI/4;
    beak.position.set(0,2.14,0.22);g.add(beak);
    // سایه داخل هود و چشم‌های تیز و روشن زیر نقاب
    box(0.42,0.10,0.05,0x0f172a,0,2.01,0.19,g);
    for(const ex of [-0.10,0.10]){
      box(0.07,0.038,0.025,new THREE.MeshBasicMaterial({color:0xf8fafc}),ex,1.90,0.215,g);
      box(0.03,0.03,0.026,0x111827,ex,1.90,0.218,g);
    }
    // نقاب پایین صورت برای شباهت بیشتر به حشاشین
    box(0.42,0.12,0.04,0x1e293b,0,1.72,0.195,g);
    box(0.68,0.32,0.36,whiteCloth,0,0.78,-0.02,g);
    box(0.24,0.52,0.06,crimson,0,0.72,0.18,g);
    box(0.68,0.16,0.40,crimson,0,0.98,0,g);
    const strap=box(0.12,0.88,0.40,leather,0,1.32,0,g);strap.rotation.z=0.55;
    box(0.22,0.16,0.22,leather,-0.44,1.62,0,g);
    g.arms.forEach(a=>box(0.24,0.24,0.26,leather,0,-0.58,0,a));
    box(0.72,1.28,0.08,whiteCloth,0,1.08,-0.22,g);
    box(0.05,0.48,0.03,steel,0,-0.88,0.14,g.arms[0]);
  }
  return g;
}

const MP_KEY_USERS = 'shab_tashrih_users_v1';
const MP_KEY_ROOMS = 'shab_tashrih_rooms_v1';
const MP_BC = NET;

let myUsername = '';
let mySkinId = SKINS[0].id;
let gameMode = 'single'; // 'single' | 'online'
let currentRoomCode = null;
let remotePlayers = {}; // username -> {mesh, skinId, name, x, y, z, face, lastSeen}

function readJSON(k, def){return NET.read(k===MP_KEY_USERS?'users':'rooms');}
function writeJSON(k, v){NET.write(k===MP_KEY_USERS?'users':'rooms', v);}

function getUsers(){return readJSON(MP_KEY_USERS, {});}
function saveUsers(u){writeJSON(MP_KEY_USERS, u);}
function getRooms(){return readJSON(MP_KEY_ROOMS, {});}
function saveRooms(r){writeJSON(MP_KEY_ROOMS, r);}

function broadcastMP(msg){
  if(MP_BC) try{MP_BC.postMessage(msg);}catch(_){}
}

function genRoomCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rooms=getRooms();
  let code='';
  do{
    code='';
    for(let i=0;i<6;i++) code+=chars[Math.floor(Math.random()*chars.length)];
  }while(rooms[code]);
  return code;
}

function showScreen(id){
  ['userScr','modeScr','onlineScr','createRoomScr','roomScr'].forEach(s=>{
    const el=$(s); if(el) el.style.display=(s===id)?'flex':'none';
  });
}

function isMortezaUnlocked(){
  const raw = ($('usernameInput') ? $('usernameInput').value : myUsername) || '';
  return raw.startsWith('MMM');
}
function renderSkinGrid(containerId){
  const boxEl=$(containerId); if(!boxEl) return;
  const mUnlocked = isMortezaUnlocked();
  if(mySkinId==='morteza' && !mUnlocked) mySkinId='boy';
  boxEl.innerHTML='';
  SKINS.forEach(sk=>{
    const locked = (sk.secret && !mUnlocked);
    const d=document.createElement('div');
    d.className='skin-item'+(sk.id===mySkinId?' active':'')+(locked?' locked':'');
    d.innerHTML=(locked?'<span class="skin-lock">🔒</span>':'')+`<div class="skin-portrait">${sk.svg}</div><div style="font-weight:700;margin-top:2px">${sk.name}</div>`;
    d.onclick=()=>{
      if(locked){return;}
      mySkinId=sk.id;
      renderSkinGrid(containerId);
      applyMySkin();
    };
    boxEl.appendChild(d);
  });
}
if($('usernameInput')){
  $('usernameInput').addEventListener('input',()=>renderSkinGrid('skinGridUser'));
}

function applyMySkin(){
  const sk = SKINS.find(s=>s.id===mySkinId) || SKINS[0];
  if(me && me.children){
    // Recreate local player mesh cleanly with chosen skin
    const oldPos = me.position.clone();
    const oldRot = me.rotation.y;
    const oldVis = me.visible;
    scene.remove(me);
    const ng = createSkinnedHuman(mySkinId);
    ng.position.copy(oldPos);
    ng.rotation.y = oldRot;
    ng.visible = oldVis;
    // Re-attach weapon & armor visuals
    me = ng;
    mySword = holdSword(me);
    medCoatMesh = box(.68,.95,.4,0xf8fafc,0,1.15,0,me);
    medCoatMesh.visible = hasArmor;
    myBow = makeBow(); myBow.scale.setScalar(.85); myBow.position.set(0,-.65,.12); myBow.visible=(weapon==='bow'&&hasBow);
    me.arms[0].add(myBow);
    myShieldMesh=new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.48,0.08,16),new THREE.MeshStandardMaterial({color:0xd4af37,metalness:0.85,roughness:0.2}));
    myShieldMesh.rotation.x=Math.PI/2;myShieldMesh.position.set(0,-0.45,0.28);myShieldMesh.visible=false;me.arms[0].add(myShieldMesh);
    playerTag(me, myUsername || 'جلالی', '#8fd0ff');
  }
  const hudTitle = $('hud').querySelector('div');
  if(hudTitle) hudTitle.innerHTML = `${myUsername||'جلالی'} <span id="blkStat" style="color:#38bdf8;font-size:11px"></span>`;
}

// --- Step 1: Username & Skin ---
renderSkinGrid('skinGridUser');
$('confirmUserBtn').onclick=()=>{
  const raw = ($('usernameInput').value||'').trim();
  const err = $('usernameErr');
  if(raw.length<3){err.textContent='نام کاربری باید حداقل ۳ کاراکتر باشد.';return;}
  if(/\s{2,}/.test(raw)){err.textContent='نام کاربری معتبر نیست.';return;}
  const users = getUsers();
  const key = raw.toLowerCase();
  if(users[key] && key !== myUsername.toLowerCase()){
    err.textContent='این نام کاربری قبلاً انتخاب شده است! لطفاً نام دیگری انتخاب کنید.';
    return;
  }
  // Register user (and release previous if changed)
  if(myUsername && myUsername.toLowerCase()!==key){
    delete users[myUsername.toLowerCase()];
  }
  users[key] = {name:raw, skinId:mySkinId, ts:Date.now()};
  saveUsers(users);
  myUsername = raw;
  err.textContent='';
  applyMySkin();
  $('modeUserLbl').textContent = myUsername;
  $('onlineUserLbl').textContent = myUsername;
  const sk = SKINS.find(s=>s.id===mySkinId)||SKINS[0];
  $('onlineSkinLbl').textContent = sk.name;
  showScreen('modeScr');
};

// --- Step 2: Single / Online ---
$('changeUserBtn').onclick=()=>{renderSkinGrid('skinGridUser');showScreen('userScr');};
$('singleBtn').onclick=()=>{
  gameMode='single';
  currentRoomCode=null;
  $('onlineBadge').style.display='none';
  $('saveStageBtn').style.display='none';
  showScreen(null);
  $('ov').style.display='flex';
};
$('ovBackBtn').onclick=()=>{
  $('ov').style.display='none';
  showScreen('modeScr');
};
$('onlineBtn').onclick=()=>{
  gameMode='online';
  $('onlineMsg').textContent='';
  $('searchRoomResult').style.display='none';
  showScreen('onlineScr');
};

// --- Step 3: Online Hub ---
$('onlineBackBtn').onclick=()=>showScreen('modeScr');
$('openCreateRoomBtn').onclick=()=>{$('createRoomErr').textContent='';$('roomNameInput').value='';showScreen('createRoomScr');};
$('createRoomCancelBtn').onclick=()=>showScreen('onlineScr');

$('createRoomConfirmBtn').onclick=()=>{
  const name = ($('roomNameInput').value||'').trim();
  if(name.length<2){$('createRoomErr').textContent='لطفاً یک اسم برای روم وارد کنید.';return;}
  const code = genRoomCode();
  const rooms = getRooms();
  rooms[code] = {
    code, name,
    owner: myUsername,
    members: [{name:myUsername, skinId:mySkinId}],
    requests: [],
    started: false,
    paused: false,
    savedWave: 0,
    createdAt: Date.now()
  };
  saveRooms(rooms);
  currentRoomCode = code;
  broadcastMP({type:'room_update', code});
  openRoomLobby();
};

$('searchRoomBtn').onclick=()=>{
  const code = ($('searchRoomInput').value||'').trim().toUpperCase();
  const res = $('searchRoomResult');
  $('onlineMsg').textContent='';
  if(!code){res.style.display='none';$('onlineMsg').textContent='کد روم را وارد کنید.';return;}
  const rooms = getRooms();
  const r = rooms[code];
  if(!r){res.style.display='none';$('onlineMsg').textContent='رومی با این کد پیدا نشد.';return;}
  const alreadyMember = r.members.some(m=>m.name===myUsername);
  const alreadyReq = r.requests.some(q=>q.name===myUsername);
  res.style.display='block';
  res.innerHTML=`
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div>
        <div style="font-weight:900;color:#facc15;font-size:15px">${r.name}</div>
        <div style="font-size:12px;color:#94a3b8">کد: ${r.code} | تعداد اعضا: ${fa(r.members.length)} | اونر: ${r.owner}</div>
      </div>
      <button id="reqJoinBtn" class="mp-btn ${alreadyMember?'green':'blue'} sm">${alreadyMember?'ورود به روم':alreadyReq?'درخواست ارسال شد':'درخواست عضویت'}</button>
    </div>`;
  const btn = $('reqJoinBtn');
  if(alreadyMember){
    btn.onclick=()=>{currentRoomCode=r.code;openRoomLobby();};
  } else if(!alreadyReq){
    btn.onclick=()=>{
      const rs = getRooms();
      const rm = rs[code];
      if(!rm) return;
      if(!rm.requests.some(q=>q.name===myUsername)){
        rm.requests.push({name:myUsername, skinId:mySkinId});
        saveRooms(rs);
        broadcastMP({type:'room_update', code});
      }
      btn.textContent='درخواست ارسال شد';
      btn.disabled=true;
      $('onlineMsg').textContent='';
      say('درخواست عضویت ارسال شد! منتظر تایید اونر روم بمان.',4);
    };
  } else {
    btn.disabled=true;
  }
};

// --- Step 5: Room Lobby ---
function openRoomLobby(){
  showScreen('roomScr');
  $('roomReqsBox').style.display='none';
  renderRoomLobby();
}

function renderRoomLobby(){
  if(!currentRoomCode) return;
  const rooms = getRooms();
  const r = rooms[currentRoomCode];
  if(!r){currentRoomCode=null;showScreen('onlineScr');return;}
  const isOwner = (r.owner === myUsername);
  $('roomTitleLbl').textContent = r.name;
  $('roomCodeLbl').textContent = r.code;
  $('roomCountLbl').textContent = fa(r.members.length);
  if(r.savedWave>0){
    $('roomSaveLbl').style.display='block';
    $('roomSaveLbl').textContent=`💾 مرحله ذخیره‌شده: مرحله ${fa(r.savedWave+1)}`;
  } else {
    $('roomSaveLbl').style.display='none';
  }
  const listEl = $('roomMembersList');
  listEl.innerHTML='';
  r.members.forEach(m=>{
    const sk = SKINS.find(s=>s.id===m.skinId)||SKINS[0];
    const row = document.createElement('div');
    row.className='member-row';
    const crown = (m.name===r.owner)?'<span class="badge-owner">اونر</span>':'';
    const kickBtn = (isOwner && m.name!==myUsername)
      ? `<button class="mp-btn red sm" data-kick="${m.name}">حذف</button>` : '';
    row.innerHTML=`<div>${crown}<b>${m.name}</b> <span style="font-size:11px;color:#94a3b8">(${sk.name})</span></div>${kickBtn}`;
    if(kickBtn){
      row.querySelector('button').onclick=()=>{
        const rs = getRooms(); const rm = rs[currentRoomCode]; if(!rm) return;
        rm.members = rm.members.filter(x=>x.name!==m.name);
        saveRooms(rs);
        broadcastMP({type:'kicked', code:currentRoomCode, target:m.name});
        broadcastMP({type:'room_update', code:currentRoomCode});
        renderRoomLobby();
      };
    }
    if(typeof xDot==='function'){ const h=row.firstElementChild; const t=document.createDocumentFragment(); xDot(m.name,t); h.insertBefore(t,h.querySelector('b')); }
    listEl.appendChild(row);
  });
  // Requests badge & list
  const rc = r.requests.length;
  const badge = $('reqCountBadge');
  badge.style.display = rc>0 ? 'inline-block' : 'none';
  badge.textContent = fa(rc);
  $('toggleReqsBtn').style.display = isOwner ? 'inline-block' : 'none';
  const reqList = $('roomReqsList');
  reqList.innerHTML='';
  if(rc===0){
    reqList.innerHTML='<div style="font-size:12px;color:#94a3b8">درخواستی وجود ندارد.</div>';
  } else {
    r.requests.forEach(q=>{
      const sk = SKINS.find(s=>s.id===q.skinId)||SKINS[0];
      const item = document.createElement('div');
      item.className='member-row';
      item.innerHTML=`<div><b>${q.name}</b> <span style="font-size:11px;color:#94a3b8">(${sk.name})</span></div>
        <div style="display:flex;gap:4px">
          <button class="mp-btn green sm" data-acc="${q.name}">تایید</button>
          <button class="mp-btn red sm" data-rej="${q.name}">رد</button>
        </div>`;
      item.querySelector('[data-acc]').onclick=()=>{
        const rs = getRooms(); const rm = rs[currentRoomCode]; if(!rm) return;
        if(roomFull(rm,q.name)) return;
        rm.requests = rm.requests.filter(x=>x.name!==q.name);
        if(!rm.members.some(x=>x.name===q.name)) rm.members.push(q);
        saveRooms(rs);
        broadcastMP({type:'join_accepted', code:currentRoomCode, target:q.name});
        broadcastMP({type:'room_update', code:currentRoomCode});
        renderRoomLobby();
      };
      item.querySelector('[data-rej]').onclick=()=>{
        const rs = getRooms(); const rm = rs[currentRoomCode]; if(!rm) return;
        rm.requests = rm.requests.filter(x=>x.name!==q.name);
        saveRooms(rs);
        broadcastMP({type:'room_update', code:currentRoomCode});
        renderRoomLobby();
      };
      reqList.appendChild(item);
    });
  }
  $('roomStartBtn').style.display = isOwner ? 'inline-block' : 'none';
  $('roomStatusMsg').textContent = isOwner ? 'تو اونر روم هستی. فقط تو می‌توانی اعضا را حذف و بازی را شروع/متوقف کنی.' : 'منتظر شروع بازی توسط اونر روم...';
}

$('copyRoomCodeBtn').onclick=()=>{
  if(!currentRoomCode) return;
  try{navigator.clipboard.writeText(currentRoomCode);say('کد روم کپی شد!',2);}catch(_){say('کد روم: '+currentRoomCode,3);}
};
$('toggleReqsBtn').onclick=()=>{
  const b = $('roomReqsBox');
  b.style.display = (b.style.display==='none')?'block':'none';
};

function leaveCurrentRoom(){
  if(!currentRoomCode) return;
  const rooms = getRooms();
  const r = rooms[currentRoomCode];
  if(r){
    r.members = r.members.filter(m=>m.name!==myUsername);
    if(r.members.length===0){
      delete rooms[currentRoomCode];
    } else if(r.owner===myUsername){
      // Transfer ownership randomly to one of the remaining members
      const nextOwner = r.members[Math.floor(Math.random()*r.members.length)];
      r.owner = nextOwner.name;
    }
    saveRooms(rooms);
    broadcastMP({type:'room_update', code:currentRoomCode});
  }
  // Clean up remote player meshes
  Object.values(remotePlayers).forEach(p=>scene.remove(p.mesh));
  remotePlayers={};
  currentRoomCode=null;
}

$('roomLeaveBtn').onclick=()=>{
  leaveCurrentRoom();
  showScreen('onlineScr');
};

function startOnlineMatch(code){
  const rooms = getRooms();
  const r = rooms[code];
  if(!r) return;
  gameMode='online';
  currentRoomCode=code;
  showScreen(null);
  $('ov').style.display='none';
  try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(_){}
  const startW = r.savedWave || 0;
  reset(startW);
  applyMySkin();
  playing=true;
  paused=false;
  $('pauseBtn').style.display='block';
  $('pauseOv').style.display='none';
  $('saveStageBtn').style.display='inline-block';
  updateOnlineBadge();
}

function updateOnlineBadge(){
  if(gameMode!=='online'||!currentRoomCode){$('onlineBadge').style.display='none';return;}
  const r = getRooms()[currentRoomCode];
  if(!r){$('onlineBadge').style.display='none';return;}
  $('onlineBadge').style.display='block';
  $('onlineBadge').textContent=`روم: ${r.code} | اعضا: ${fa(r.members.length)} | اونر: ${r.owner}`;
}

$('roomStartBtn').onclick=()=>{
  if(!currentRoomCode) return;
  const rooms = getRooms();
  const r = rooms[currentRoomCode];
  if(!r || r.owner!==myUsername) return;
  r.started = true;
  r.paused = false;
  saveRooms(rooms);
  broadcastMP({type:'game_start', code:currentRoomCode});
  startOnlineMatch(currentRoomCode);
};

// Save stage in pause menu (for room)
$('saveStageBtn').onclick=()=>{
  if(gameMode!=='online'||!currentRoomCode) return;
  const rooms = getRooms();
  const r = rooms[currentRoomCode];
  if(!r) return;
  r.savedWave = Math.max(0, wave-1);
  saveRooms(rooms);
  broadcastMP({type:'room_update', code:currentRoomCode});
  say(`💾 مرحله ${fa(r.savedWave+1)} برای روم ذخیره شد!`,3);
  $('pauseInfo').textContent=`مرحله ${fa(r.savedWave+1)} ذخیره شد.`;
};

$('leaveToMenuBtn').onclick=()=>{
  playing=false;paused=false;
  $('pauseOv').style.display='none';
  $('pauseBtn').style.display='none';
  $('onlineBadge').style.display='none';
  if(gameMode==='online'&&currentRoomCode){
    leaveCurrentRoom();
    showScreen('onlineScr');
  } else {
    showScreen('modeScr');
  }
};

// Override pause so only owner can pause/resume in online room
const _origTogglePause = togglePause;
togglePause = function(){
  if(gameMode==='online'&&currentRoomCode){
    const r = getRooms()[currentRoomCode];
    if(r && r.owner!==myUsername){
      say('فقط اونر روم قابلیت توقف یا ادامه بازی را دارد.',2.5);
      return;
    }
    if(r){
      const nextP = !paused;
      r.paused = nextP;
      const rs = getRooms(); if(rs[currentRoomCode]){rs[currentRoomCode].paused=nextP;saveRooms(rs);}
      broadcastMP({type:'game_pause', code:currentRoomCode, paused:nextP});
    }
  }
  _origTogglePause();
  $('saveStageBtn').style.display=(gameMode==='online'&&currentRoomCode)?'inline-block':'none';
};

// Cross-tab BroadcastChannel sync
if(MP_BC){
  MP_BC.onmessage=(ev)=>{
    const d = ev.data; if(!d) return;
    if(d.type==='room_update'){
      if(currentRoomCode===d.code){
        const r = getRooms()[currentRoomCode];
        if(r && !r.members.some(m=>m.name===myUsername)){
          currentRoomCode=null;showScreen('onlineScr');say('از روم حذف شدی.',3);return;
        }
        renderRoomLobby();
        updateOnlineBadge();
      }
    } else if(d.type==='kicked' && d.target===myUsername && d.code===currentRoomCode){
      currentRoomCode=null;playing=false;paused=false;
      $('pauseOv').style.display='none';$('pauseBtn').style.display='none';
      showScreen('onlineScr');say('اونر روم تو را حذف کرد.',4);
    } else if(d.type==='join_accepted' && d.target===myUsername){
      currentRoomCode=d.code;
      openRoomLobby();
      say('درخواست عضویت تو تایید شد!',3);
    } else if(d.type==='game_start' && d.code===currentRoomCode){
      startOnlineMatch(d.code);
    } else if(d.type==='game_pause' && d.code===currentRoomCode){
      if(playing){
        paused = d.paused;
        $('pauseOv').style.display=paused?'flex':'none';
        $('pauseBtn').textContent=paused?'▶ ادامه':'⏸ توقف';
        if(paused&&document.exitPointerLock)document.exitPointerLock();
      }
    } else if(d.type==='pos' && d.code===currentRoomCode && d.name!==myUsername){
      let rp = remotePlayers[d.name];
      if(!rp){
        const mesh = createSkinnedHuman(d.skinId);
        playerTag(mesh, d.name, '#fde047');
        rp = remotePlayers[d.name] = {mesh, skinId:d.skinId, name:d.name, x:d.x, y:d.y, z:d.z, face:d.face, lastSeen:Date.now()};
      }
      rp.x=d.x; rp.y=d.y; rp.z=d.z; rp.face=d.face; rp.lastSeen=Date.now();
      rp.mesh.position.set(d.x, d.y, d.z);
      rp.mesh.rotation.y=d.face;
    }
  };
}

function isOnlineRoom(){return gameMode==='online'&&!!currentRoomCode;}
function isRoomOwner(){
  if(!isOnlineRoom()) return true;
  const r = getRooms()[currentRoomCode];
  return !r || r.owner===myUsername;
}

// Non-owner applies authoritative world state from owner
function applyWorldState(ws){
  if(!ws||isRoomOwner()) return;
  wave = ws.wave;
  waveDelay = ws.waveDelay;
  kills = ws.kills;
  if(ws.secretOpen && !secretOpen){
    secretOpen=true;hatchCover.visible=false;hallPad.visible=true;secretGrp.visible=true;
    stageBtnMesh.material.color.set(0x22c55e);stageBtnLight.color.set(0x22c55e);
  }
  // Sync NPCs exact coordinates & rotations
  if(Array.isArray(ws.npcs)){
    ws.npcs.forEach((sn,i)=>{
      const n = npcs[i];
      if(!n) return;
      n.g.position.set(sn[0], sn[1], sn[2]);
      n.g.rotation.y = sn[3];
    });
  }
  // Sync Enemies exact count, types, coordinates, rotations, hp & dead state
  if(Array.isArray(ws.zombies)){
    const targetLen = ws.zombies.length;
    while(zombies.length > targetLen){
      const z = zombies.pop();
      scene.remove(z);
    }
    for(let i=0;i<targetLen;i++){
      const sz = ws.zombies[i]; // [x,y,z,ry,hp,sc,boss,isSkel,dead]
      let z = zombies[i];
      if(z&&(z.typ||0)!==(sz[9]||0)){scene.remove(z);z=null}
      if(!z&&sz[9]){mkSpecial(sz[9]);z=zombies.pop();zombies[i]=z}
      if(!z){
        if(sz[7]) spawnSkeleton(sz[5]>1.1);
        else spawn(!!sz[6], sz[5]>1.1 && !sz[6]);
        z = zombies[zombies.length-1];
      }
      z.position.set(sz[0], sz[1], sz[2]);
      z.rotation.y = sz[3];
      z.hp = sz[4];
      if(sz[10]){z.shield=sz[10][0]?.4:0;z.cn=sz[10][1];z.cs=sz[10][2]}
      z.dead = sz[8];
      if(z.dead){
        z.rotation.x = -Math.min(1.55, z.dead*4);
      } else {
        z.rotation.x = 0;
      }
    }
  }
}

// Wrap broadcast handler to receive world_state & z_hit
if(MP_BC){
  const _prevOnMsg = MP_BC.onmessage;
  MP_BC.onmessage = (ev)=>{
    if(_prevOnMsg) _prevOnMsg(ev);
    const d = ev.data; if(!d||d.code!==currentRoomCode) return;
    if(d.type==='world_state' && !isRoomOwner()){
      applyWorldState(d.ws);
    } else if(d.type==='wave_start' && !isRoomOwner()){
      say(`🌊 موج ${fa(d.wave)} برای همه‌ی اعضای روم همزمان آغاز شد!`,4);
    }
  };
}

let mpPosTick=0;
setInterval(()=>{
  if(playing && isOnlineRoom() && isRoomOwner()){
    const ws = {
      wave, waveDelay, kills, secretOpen, ...netExtra(),
      npcs: npcs.map(n=>[n.g.position.x, n.g.position.y, n.g.position.z, n.g.rotation.y]),
      zombies: zombies.map(z=>[z.position.x, z.position.y, z.position.z, z.rotation.y, z.hp, z.sc, z.boss?1:0, z.isSkeleton?1:0, z.dead||0, z.typ||0, z.boss?[z.shield>0?1:0,z.cn||0,z.cs||0]:0])
    };
    broadcastMP({type:'world_state', code:currentRoomCode, ws});
  }
}, 120);

let mpPosTick2=0;
setInterval(()=>{
  if(playing && gameMode==='online' && currentRoomCode && myUsername){
    broadcastMP({type:'pos', code:currentRoomCode, name:myUsername, skinId:mySkinId, x:P.x, y:py, z:P.z, face, dn:downed});
  }
}, 80);

addEventListener('beforeunload',()=>{
  if(currentRoomCode) leaveCurrentRoom();
});


/* =========================================================
   آزمون اکبر سلطانی برای دریافت سپر بقراط (کاهش ۸۰٪ دمیج)
   ========================================================= */
const AKBAR_QS = [
  {q:'بنیان‌گذار علم طب نوین و نویسنده‌ی کتاب قانون کیست؟', opts:['ابن‌سینا','خیام'], ans:0},
  {q:'واحد اصلی سازنده‌ی بدن انسان چیست؟', opts:['سلول','استخوان'], ans:0},
  {q:'قلب انسان سالم معمولاً چند حفره دارد؟', opts:['۴ حفره','۲ حفره'], ans:0}
];
function openAkbarQuiz(){
  paused=true;if(document.exitPointerLock)document.exitPointerLock();
  akbarQuizIdx=0;
  $('quizErr').textContent='';
  renderAkbarQuizQ();
  $('quizOv').style.display='flex';
}
function renderAkbarQuizQ(){
  const cur=AKBAR_QS[akbarQuizIdx];
  $('quizStep').textContent=`سوال ${fa(akbarQuizIdx+1)} از ۳`;
  $('quizQ').textContent=cur.q;
  const oBox=$('quizOpts');oBox.innerHTML='';
  cur.opts.forEach((txt,i)=>{
    const b=document.createElement('button');
    b.className='quiz-opt';
    b.textContent=txt;
    b.onclick=()=>{
      if(i===cur.ans){
        akbarQuizIdx++;
        $('quizErr').textContent='';
        beep(640,'triangle',.12);
        if(akbarQuizIdx>=AKBAR_QS.length){
          akbarQuizDone=true;
          hasHippocratesShield=true;
          $('quizOv').style.display='none';
          paused=false;
          beep(880,'triangle',.4);
          say('🛡️ آفرین! سپر بقراط را از اکبر سلطانی گرفتی. با دکمه‌ی دفاع، دمیج دشمنان ۸۰٪ کاهش می‌یابد!',6);
        } else {
          renderAkbarQuizQ();
        }
      } else {
        beep(140,'sawtooth',.2);
        $('quizErr').textContent='جواب اشتباه بود! دوباره تلاش کن.';
      }
    };
    oBox.appendChild(b);
  });
}
$('quizCloseBtn').onclick=()=>{$('quizOv').style.display='none';paused=false;};


;

/* ===== همگام‌سازی ضربه‌ها و دشمن‌ها ===== */
let netId = Date.now()*100, netSeq = Date.now(), netPending = [];
const netAck = {}, netCredited = new Set();
const netNid = e => e.nid || (e.nid = ++netId);
const netFind = id => zombies.find(e=>e.nid===id) || skelBirds.find(e=>e.nid===id) || zombieDragons.find(e=>e.nid===id);

// هر ضربه‌ی عضو روم برای اونر فرستاده می‌شود
function netHit(e, dmg){
  if(!isOnlineRoom() || isRoomOwner() || !e.nid) return;
  if(e.hp<=0) netCredited.add(e.nid);
  const h = {seq:++netSeq, id:e.nid, dmg};
  netPending.push(h);
  broadcastMP({type:'hit', code:currentRoomCode, from:myUsername, ...h});
}

// داده‌ی اضافه‌ای که اونر همراه وضعیت بازی می‌فرستد
function netExtra(){
  const fly = a => a.map(e=>[netNid(e), e.x, e.y, e.z, e.hp, e.dead?1:0]);
  return {ids:zombies.map(netNid), ack:netAck, birds:fly(skelBirds), dragons:fly(zombieDragons)};
}

function netOwnerHit(d){
  netAck[encodeURIComponent(d.from)] = d.seq;
  const e = netFind(d.id);
  if(!e || e.dead || e.hp<=0) return;
  e.hp -= d.dmg;
  if(e.hp>0) return;
  if(zombies.includes(e)){ e.dead=.001; kills++; }
  else { e.dead=true; scene.remove(e.g); kills += skelBirds.includes(e)?2:3; }
  broadcastMP({type:'kill_credit', code:currentRoomCode, target:d.from, id:d.id});
}

applyWorldState = function(ws){
  if(!ws || !ws.ids || isRoomOwner()) return;
  wave = ws.wave; waveDelay = ws.waveDelay; kills = ws.kills;
  if(ws.secretOpen && !secretOpen){
    secretOpen=true;hatchCover.visible=false;hallPad.visible=true;secretGrp.visible=true;
    stageBtnMesh.material.color.set(0x22c55e);stageBtnLight.color.set(0x22c55e);
  }
  ws.npcs.forEach((sn,i)=>{
    const n = npcs[i]; if(!n) return;
    n.g.position.set(sn[0],sn[1],sn[2]); n.g.rotation.y=sn[3];
  });
  const ack = (ws.ack||{})[encodeURIComponent(myUsername)] || 0;
  netPending = netPending.filter(h=>h.seq>ack);
  const left = (id,hp) => netPending.reduce((v,h)=>h.id===id?v-h.dmg:v, hp);

  const old = new Map(zombies.map(z=>[z.nid,z]));
  const list = ws.zombies.map((sz,i)=>{
    const id = ws.ids[i];
    let z = old.get(id);
    if(z) old.delete(id);
    else {
      if(sz[7]) spawnSkeleton(sz[5]>1.1);
      else spawn(!!sz[6], sz[5]>1.1 && !sz[6]);
      z = zombies.pop(); z.nid = id;
    }
    z.position.set(sz[0],sz[1],sz[2]);
    z.rotation.y = sz[3];
    z.hp = left(id, sz[4]);
    z.dead = sz[8] || (z.hp<=0 ? (z.dead||.001) : 0);
    z.rotation.x = z.dead ? -Math.min(1.55, z.dead*4) : 0;
    return z;
  });
  old.forEach(z=>scene.remove(z));
  zombies = list;

  const fly = (arr, data, make) => {
    const prev = new Map(arr.map(e=>[e.nid,e]));
    const out = (data||[]).map(([id,x,y,z,hp,dead])=>{
      let e = prev.get(id);
      if(e) prev.delete(id); else { e = make(x,z); e.nid = id; }
      e.x=x; e.y=y; e.z=z; e.g.position.set(x,y,z);
      e.hp = left(id,hp);
      e.dead = !!dead || e.hp<=0;
      if(e.dead) scene.remove(e.g);
      return e;
    });
    prev.forEach(e=>scene.remove(e.g));
    return out;
  };
  skelBirds = fly(skelBirds, ws.birds, createSkeletonBird);
  zombieDragons = fly(zombieDragons, ws.dragons, createZombieDragon);
};

const netPrevMsg = NET.onmessage;
NET.onmessage = ev => {
  if(netPrevMsg) netPrevMsg(ev);
  const d = ev.data;
  if(!d || d.code!==currentRoomCode) return;
  if(d.type==='hit' && playing && isRoomOwner()) netOwnerHit(d);
  if(d.type==='kill_credit' && d.target===myUsername && !netCredited.has(d.id)){
    netCredited.add(d.id); coins+=bounty(netFind(d.id)); updateFoodCoinHUD();
  }
};

;

/* ===== نشانگر وضعیت اتصال ===== */
const netBox = document.createElement('div');
netBox.style.cssText='position:fixed;right:8px;top:calc(8px + env(safe-area-inset-top,0px));max-width:44vw;z-index:99999;padding:3px 8px;border-radius:8px;background:#000c;font:10px Tahoma,sans-serif;text-align:center;direction:rtl;pointer-events:none';
document.body.appendChild(netBox);
const netText = () => NET.error ? '🔴 '+NET.error : (NET.ready && NET.online) ? '🟢 به سرور وصل است' : '🟡 در حال اتصال به سرور... (اگر ماند، VPN و اینترنت را بررسی کن)';
setInterval(()=>{
  netBox.style.display = playing ? 'none' : 'block';
  netBox.textContent = netText();
  netBox.style.color = NET.error ? '#fca5a5' : (NET.ready && NET.online) ? '#86efac' : '#fde047';
}, 500);
// تا وقتی اتصال برقرار نشده، روم ساخته یا جستجو نمی‌شود
document.addEventListener('click', ev=>{
  const b = ev.target.closest('#createRoomConfirmBtn, #searchRoomBtn, #confirmUserBtn');
  if(!b || (NET.ready && NET.online) || b.id==='confirmUserBtn') return;
  ev.stopPropagation();
  $(b.id==='searchRoomBtn' ? 'onlineMsg' : 'createRoomErr').textContent = netText();
}, true);

;

const xSend = o => { if(isOnlineRoom()) broadcastMP({...o, code:currentRoomCode, name:myUsername}); };
const xEl = (tag, text, parent, click) => { const e=document.createElement(tag); e.textContent=text; if(click) e.onclick=click; parent.appendChild(e); return e; };

/* صفحه‌ی افقی */
document.addEventListener('click', ()=>{
  if(!matchMedia('(pointer:coarse)').matches || document.fullscreenElement) return;
  setTimeout(()=>{ if(playing) document.documentElement.requestFullscreen?.().then(()=>screen.orientation.lock?.('landscape')).catch(()=>{}); }, 50);
});

/* چت */
function xAddChat(n,t){ const d=xEl('div',n+': '+t,$('xLog')); $('xLog').scrollTop=1e9; }
function xSay(){ const t=$('xIn').value.trim(); if(!t) return; $('xIn').value=''; xAddChat(myUsername,t); xSend({type:'chat',text:t}); }
$('xChatBtn').onclick=()=>{ $('xChat').style.display=$('xChat').style.display==='block'?'none':'block'; $('xChatBtn').textContent='💬'; };
$('xSend').onclick=xSay;
['keydown','keyup'].forEach(k=>$('xIn').addEventListener(k,e=>{ e.stopPropagation(); if(k==='keydown'&&e.key==='Enter') xSay(); }));

/* لیست اعضا، مدیریت و انتقال سکه */
function xChange(fn){ const rs=getRooms(), r=rs[currentRoomCode]; if(!r) return; fn(r); saveRooms(rs); broadcastMP({type:'room_update',code:currentRoomCode}); updateOnlineBadge(); xPanel(); }
function xPanel(){
  const p=$('xPanel'), r=getRooms()[currentRoomCode]; p.innerHTML=''; if(!r) return;
  const own=r.owner===myUsername;
  xEl('button','✖ بستن',p,()=>p.style.display='none');
  r.members.forEach(m=>{
    const row=xEl('div','',p); xEl('b',m.name+(m.name===r.owner?' 👑':''),row);
    if(m.name===myUsername) return;
    xEl('button','🪙 ۵ سکه بده',row,()=>{
      if(coins<5) return say('سکه‌ی کافی نداری.',2);
      coins-=5; updateFoodCoinHUD(); xSend({type:'coin',to:m.name,n:5}); say('۵ سکه به '+m.name+' دادی.',2);
    });
    if(own) xEl('button','حذف',row,()=>{ broadcastMP({type:'kicked',code:currentRoomCode,target:m.name}); xChange(x=>x.members=x.members.filter(a=>a.name!==m.name)); });
  });
  if(own) r.requests.forEach(q=>{
    const row=xEl('div','درخواست: '+q.name+' ',p);
    const drop=x=>x.requests=x.requests.filter(a=>a.name!==q.name);
    xEl('button','قبول',row,()=>{ if(roomFull(getRooms()[currentRoomCode],q.name)) return; xChange(x=>{ drop(x); if(!x.members.some(a=>a.name===q.name)) x.members.push(q); }); broadcastMP({type:'join_accepted',code:currentRoomCode,target:q.name}); });
    xEl('button','رد',row,()=>xChange(drop));
  });
}
$('onlineBadge').onclick=()=>{ const p=$('xPanel'); p.style.display=p.style.display==='block'?'none':'block'; xPanel(); };

/* انداختن و برداشتن سلاح */
const xDrops={};
function xAddDrop(d){
  const g=new THREE.Group();
  if(d.w==='bow') g.add(makeBow()); else { box(.12,.06,1,0xe2e8f0,0,0,.2,g); box(.4,.08,.12,0xfacc15,0,0,-.3,g); }
  g.position.set(d.x,d.y+.3,d.z); scene.add(g); xDrops[d.id]={...d,g};
}
function xTake(id){ if(xDrops[id]){ scene.remove(xDrops[id].g); delete xDrops[id]; } }
const xNear = () => Object.values(xDrops).find(d=>Math.hypot(d.x-P.x,d.z-P.z)<2.5 && Math.abs(d.y-py)<2 && !(d.w==='bow'?hasBow:armed));
$('xDrop').onclick=()=>{
  const near=xNear();
  if(near){
    if(near.w==='bow') hasBow=true; else armed=true;
    weapon=near.w; xTake(near.id); xSend({type:'take',id:near.id});
  } else {
    const w=weapon==='bow'&&hasBow?'bow':(weapon==='sword'&&armed?'sword':null);
    if(!w) return say('سلاحی در دستت نیست.',2);
    if(w==='bow') hasBow=false; else armed=false;
    weapon='fists'; mySword.visible=false; myBow.visible=false;
    const d={id:Date.now()+'_'+Math.random(), w, x:P.x+Math.sin(face), y:py, z:P.z+Math.cos(face)};
    xAddDrop(d); xSend({type:'drop',d});
  }
  updateChargeHUD();
};

/* دیدن سلاح و تیرهای دیگران */
const xGhosts=[];
function xGear(d){
  const rp=remotePlayers[d.name]; if(!rp) return;
  if(!rp.sword){ rp.sword=holdSword(rp.mesh); rp.bow=makeBow(); rp.bow.scale.setScalar(.85); rp.bow.position.set(0,-.65,.12); rp.mesh.arms[0].add(rp.bow); }
  rp.sword.visible=d.a&&d.w==='sword'; rp.bow.visible=d.b&&d.w==='bow';
  rp.mesh.arms[1].rotation.x=d.s?-1.8:0; rp.hp=d.hp; rp.mx=d.mx;
}
function xShot(d){
  const g=new THREE.Group();
  if(d.parts) xBuild(g,d.parts);
  else if(d.k==='arrow') box(.07,.07,1.1,d.big?0xff4500:0x8b5a2b,0,0,0,g);
  else if(d.k==='beam') box(1.8,.35,.5,0x38bdf8,0,0,0,g);
  else box(d.big?1.8:.7,d.big?1.8:.7,d.big?1.8:.7,0xff5500,0,0,0,g);
  g.position.set(...d.p); g.lookAt(d.p[0]+d.d[0],d.p[1]+d.d[1],d.p[2]+d.d[2]); scene.add(g);
  xGhosts.push({g,d:d.d,v:d.k==='beam'?20:30,life:d.k==='beam'?1.4:2.8});
}
setInterval(()=>{
  for(let i=xGhosts.length-1;i>=0;i--){
    const o=xGhosts[i]; o.life-=.03;
    o.g.position.x+=o.d[0]*o.v*.03; o.g.position.y+=o.d[1]*o.v*.03; o.g.position.z+=o.d[2]*o.v*.03;
    if(o.life<=0){ scene.remove(o.g); xGhosts.splice(i,1); }
  }
  [['arrow',arrows],['beam',beams],['fire',dragonFireballs]].forEach(([k,list])=>list.forEach(a=>{
    if(a.xs) return; a.xs=1;
    xSend({type:'shot',k,p:a.g.position.toArray(),d:[a.dx,a.dy||0,a.dz],big:a.isFire||a.isBig,parts:xParts(a.g)});
  }));
},30);
let xLastGear='', xTick=0;
setInterval(()=>{
  if(playing){
    const o={type:'gear',w:weapon,a:armed,b:hasBow,s:swing>0,hp:Math.ceil(hp),mx:hasArmor?150:100}, j=JSON.stringify(o);
    if(j!==xLastGear || ++xTick>10){ xLastGear=j; xTick=0; xSend(o); }
  }
  $('xDrop').style.display=playing?'block':'none';
  $('xDrop').textContent=xNear()?'برداشتن سلاح':'انداختن سلاح';
  $('xChatBtn').style.display=isOnlineRoom()?'block':'none';
  if(!isOnlineRoom()){ $('xChat').style.display='none'; $('xPanel').style.display='none'; }
  $('xRot').style.display=(playing && innerHeight>innerWidth)?'block':'none';
},200);

/* زیرزمین، دکتر دوستی و دکتر کاشانی مشترک */
let xCalled=false, xSentSecret=false;
const xCall=callAllies;
callAllies=function(){
  if(!isOnlineRoom()) return xCall();
  if(!isRoomOwner()) return xSend({type:'sword'});
  if(xCalled || !playing) return;
  xCalled=true;
  const was=armed; armed=true; xCall(); armed=was;
};
const xReset=reset;
reset=function(...a){ xCalled=false; xSentSecret=false; Object.keys(xDrops).forEach(xTake); return xReset(...a); };
setInterval(()=>{
  if(playing && isOnlineRoom() && !isRoomOwner() && secretOpen && !xSentSecret){ xSentSecret=true; xSend({type:'secret'}); }
},200);
const xExtra=netExtra;
netExtra=()=>({...xExtra(), allies:allies.slice(0,2).map(a=>[a.position.x,a.position.y,a.position.z,a.rotation.y,a.visible?1:0,a.dead?1:0,a.hp])});
const xApply=applyWorldState;
applyWorldState=function(ws){
  xApply(ws);
  if(isRoomOwner() || !ws.allies) return;
  ws.allies.forEach(([x,y,z,r,v,dead,hp],i)=>{
    const a=allies[i]; if(!a) return;
    a.position.set(x,y,z); a.rotation.y=r; a.visible=!!v; a.dead=!!dead; a.hp=hp;
  });
};

const xPrev=NET.onmessage;
NET.onmessage=ev=>{
  if(xPrev) xPrev(ev);
  const d=ev.data; if(!d || d.code!==currentRoomCode) return;
  if(d.type==='room_update' && $('xPanel').style.display==='block') xPanel();
  if(d.type==='chat'){ xAddChat(d.name,d.text); if($('xChat').style.display!=='block') $('xChatBtn').textContent='💬🔴'; }
  if(!playing) return;
  if(d.type==='coin' && d.to===myUsername){ coins+=d.n; updateFoodCoinHUD(); say(d.name+' به تو '+fa(d.n)+' سکه داد.',3); }
  if(d.type==='gear') xGear(d);
  if(d.type==='shot') xShot(d);
  if(d.type==='drop') xAddDrop(d.d);
  if(d.type==='take') xTake(d.id);
  if(isRoomOwner()){
    if(d.type==='sword') callAllies();
    if(d.type==='secret' && !secretOpen){
      secretOpen=true;hatchCover.visible=false;hallPad.visible=true;secretGrp.visible=true;
      stageBtnMesh.material.color.set(0x22c55e);stageBtnLight.color.set(0x22c55e);
    }
  }
};

;

/* اسب و اژدها برای همه، سواری دو نفره */
const xMounts={}, xGearBy={};
let xRide=null, xWave=0;
function xShowMount(name,key,pos,make){
  const m=xMounts[name]||(xMounts[name]={});
  if(!pos){ if(m[key]){ scene.remove(m[key]); m[key]=null; } return; }
  if(!m[key]) m[key]=make(pos[0],pos[2]).g;
  m[key].position.set(pos[0],pos[1],pos[2]); m[key].rotation.y=pos[3];
}
function xFindRide(){
  return Object.values(remotePlayers).find(p=>{
    const g=xGearBy[p.name];
    return g&&g.m && Math.hypot(p.x-P.x,p.z-P.z)<4 && Math.abs(p.y-py)<4 && !Object.values(xGearBy).some(o=>o.ride===p.name);
  });
}
$('xRideBtn').onclick=()=>{
  if(xRide){ xRide=null; py=getFloorY(P.x,P.z); vy=0; return; }
  const p=xFindRide(); if(p && !mounted && !mountedDragon) xRide=p.name;
};
setInterval(()=>{
  if(playing) xSend({type:'mount', m:mounted?'h':(mountedDragon?'d':''), ride:xRide,
    h:horse?[horse.x,horse.g.position.y,horse.z,horseYaw]:null,
    d:dragon&&!dragon.dead?[dragon.x,dragon.g.position.y,dragon.z,dragonYaw]:null});
  Object.keys(xMounts).forEach(n=>{ if(!remotePlayers[n]){ xShowMount(n,'h'); xShowMount(n,'d'); delete xGearBy[n]; } });
  const can=playing&&isOnlineRoom()&&(xRide||(!mounted&&!mountedDragon&&xFindRide()));
  $('xRideBtn').style.display=can?'block':'none';
  $('xRideBtn').textContent=xRide?'پیاده شدن از ترک':'سوار شدن ترک یار';
  $('xMic').style.display=isOnlineRoom()?'block':'none';
  if(!isOnlineRoom()){ xRide=null; if(xStream) xVoiceOff(); }
},120);
const xApply2=applyWorldState;
applyWorldState=function(ws){
  xApply2(ws);
  if(isRoomOwner()||!playing) return;
  spawnHorseIfWave4(); spawnDragonIfWave6();
  if(wave!==xWave){ xWave=wave; if(dragon&&dragon.dead){ dragon.dead=false; dragon.hp=dragon.maxHp; dragon.g.visible=true; } }
};

/* تیر و آتش دشمن‌ها یکسان با اونر */
const xOnlyOwnerShots=()=>{
  if(!isOnlineRoom()||isRoomOwner()) return;
  zombieDragonFireballs=zombieDragonFireballs.filter(f=>{ if(!f.net) scene.remove(f.g); return f.net; });
};
const xUpdate=update;
update=function(...a){
  xUpdate(...a);
  xOnlyOwnerShots();
  const p=xRide&&remotePlayers[xRide];
  if(xRide && (!p || !xGearBy[xRide] || !xGearBy[xRide].m)){ xRide=null; py=getFloorY(P.x,P.z); return; }
  if(p){ P.x=p.x-Math.sin(p.face)*.7; P.z=p.z-Math.cos(p.face)*.7; py=p.y; vy=0; me.position.set(P.x,py,P.z); }
};
setInterval(()=>{
  if(!isOnlineRoom()||!isRoomOwner()) return;
  zombieDragonFireballs.forEach(f=>{
    if(f.xs) return; f.xs=1;
    xSend({type:'eshot',p:f.g.position.toArray(),d:[f.dx,f.dy,f.dz],life:f.life,arrow:!!f.isArrow,pd:f.pd,parts:xParts(f.g)});
  });
},30);
function xParts(g){return g.children.map(m=>{const q=m.geometry.parameters;return [q.width,q.height,q.depth,m.material.color.getHex(),m.position.z]})}
function xBuild(g,a){a.forEach(([w,h,d,c,z])=>box(w,h,d,c,0,0,z,g));return g}
function xEnemyShot(d){
  const g=new THREE.Group();
  if(d.parts)xBuild(g,d.parts);else if(d.arrow) box(.09,.09,1.1,0x84cc16,0,0,0,g); else box(.6,.6,.6,0x65a30d,0,0,0,g);
  g.position.set(...d.p); g.lookAt(d.p[0]+d.d[0],d.p[1]+d.d[1],d.p[2]+d.d[2]); scene.add(g);
  zombieDragonFireballs.push({g,dx:d.d[0],dy:d.d[1],dz:d.d[2],life:d.life,isArrow:d.arrow,pd:d.pd,net:1,xs:1});
}

/* وویس چت (WebRTC) */
let xStream=null; const xPeers={};
function xDropPeer(n){ const p=xPeers[n]; if(p){ p.pc.close(); p.audio.remove(); delete xPeers[n]; } }
function xPeer(n){
  xDropPeer(n);
  const pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}]});
  const audio=document.createElement('audio'); audio.autoplay=true; document.body.appendChild(audio);
  xStream.getTracks().forEach(t=>pc.addTrack(t,xStream));
  pc.ontrack=e=>{ audio.srcObject=e.streams[0]; audio.play().catch(()=>{}); };
  pc.onicecandidate=e=>{ if(e.candidate) xSend({type:'rtc',to:n,ice:e.candidate}); };
  return xPeers[n]={pc,audio,wait:[]};
}
async function xSignal(d){
  if(!xStream) return;
  if(d.hello){ const {pc}=xPeer(d.name); await pc.setLocalDescription(await pc.createOffer()); xSend({type:'rtc',to:d.name,sdp:pc.localDescription}); return; }
  if(d.bye) return xDropPeer(d.name);
  if(d.to!==myUsername) return;
  let p=xPeers[d.name];
  if(d.sdp){
    if(d.sdp.type==='offer') p=xPeer(d.name);
    if(!p) return;
    await p.pc.setRemoteDescription(d.sdp);
    for(const c of p.wait.splice(0)) await p.pc.addIceCandidate(c);
    if(d.sdp.type==='offer'){ await p.pc.setLocalDescription(await p.pc.createAnswer()); xSend({type:'rtc',to:d.name,sdp:p.pc.localDescription}); }
  } else if(d.ice && p){
    if(p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice); else p.wait.push(d.ice);
  }
}
function xVoiceOff(){
  xSend({type:'rtc',bye:1}); Object.keys(xPeers).forEach(xDropPeer);
  xStream.getTracks().forEach(t=>t.stop()); xStream=null; $('xMic').textContent='🎤 خاموش';
}
$('xMic').onclick=async()=>{
  if(xStream) return xVoiceOff();
  try{ xStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}}); }
  catch(err){
    const why = !/^https?:$/.test(location.protocol)||!window.isSecureContext||!navigator.mediaDevices ? 'بازی را از لینک https باز کن، نه از فایل دانلودشده.'
      : err.name==='NotAllowedError' ? 'اجازه‌ی میکروفون برای همین سایت بسته است: قفل کنار آدرس ← مجوزها ← میکروفون ← اجازه.'
      : err.name==='NotFoundError' ? 'میکروفونی پیدا نشد.'
      : err.name==='NotReadableError' ? 'میکروفون دست برنامه‌ی دیگری است؛ آن را ببند.' : 'خطای میکروفون';
    alert(why+'\n('+err.name+')'); return; }
  $('xMic').textContent='🎤 روشن'; xSend({type:'rtc',hello:1});
};

const xPrev2=NET.onmessage;
NET.onmessage=ev=>{
  if(xPrev2) xPrev2(ev);
  const d=ev.data; if(!d||d.code!==currentRoomCode) return;
  if(d.type==='rtc') xSignal(d).catch(console.warn);
  if(!playing) return;
  if(d.type==='mount'){ xGearBy[d.name]=d; if(remotePlayers[d.name]){ xShowMount(d.name,'h',d.h,createHorse); xShowMount(d.name,'d',d.d,createDragon); } }
  if(d.type==='eshot'&&!isRoomOwner()) xEnemyShot(d);
};

;

/* زوم دوربین */
$('xIn1').onclick=()=>{ xZoom=Math.max(.45,xZoom-.15); };
$('xOut1').onclick=()=>{ xZoom=Math.min(1.3,xZoom+.15); };
setInterval(()=>{ $('xIn1').style.display=$('xOut1').style.display=playing?'block':'none'; if(!playing) xMapSize(false); },300);

/* نقشه: رنگ هر بازیکن، جهت و بزرگ‌نمایی */
const xColors=['#f97316','#d946ef','#22d3ee','#8b5cf6','#a3e635','#14b8a6','#2563eb','#be123c'];
const xMap=$('map'), xMapW=xMap.offsetWidth||120, xMapCss=xMap.style.cssText;
let xBig=false;
xMap.width=xMap.height=600;
function xMapSize(big){
  xBig=big;
  xMap.style.cssText=xMapCss+(big?';width:min(92vw,85vh);height:min(92vw,85vh);left:50%;top:50%;transform:translate(-50%,-50%);z-index:9500;background:#0f172aee':';width:'+xMapW+'px;height:'+xMapW+'px');
  xMap.style.pointerEvents='auto';
}
xMapSize(false);
['pointerdown','touchstart','mousedown'].forEach(k=>xMap.addEventListener(k,e=>e.stopPropagation()));
xMap.addEventListener('click',e=>{ e.stopPropagation(); xMapSize(!xBig); });
function xColor(name){
  const r=currentRoomCode&&getRooms()[currentRoomCode];
  const i=r?r.members.findIndex(m=>m.name===name):0;
  const n=Math.max(0,i);
  return n<xColors.length?xColors[n]:'hsl('+Math.round(n*137.5%360)+',85%,60%)';
}
const xDraw=drawMap;
drawMap=function(){
  const g=xMap.getContext('2d'), S=v=>(v+100)*(120/200);
  g.setTransform(5,0,0,5,0,0);
  xDraw();
  const arrow=(x,z,dir,color,name)=>{
    const k=xBig?.8:1;
    g.save(); g.translate(S(x),S(z)); g.rotate(Math.atan2(Math.cos(dir),Math.sin(dir)));
    g.beginPath(); g.arc(0,0,3.8*k,.7,Math.PI*2-.7); g.lineTo(6.5*k,0); g.closePath();
    g.fillStyle=color; g.fill(); g.strokeStyle='#fff'; g.lineWidth=.7; g.stroke(); g.restore();
    if(xBig&&name){ g.fillStyle=color; g.font='4px Tahoma'; g.textAlign='center'; g.fillText(name,S(x),S(z)-6); }
  };
  if(isOnlineRoom()) Object.values(remotePlayers).forEach(p=>arrow(p.x,p.z,p.face,xColor(p.name),p.name));
  arrow(P.x,P.z,face,xColor(myUsername),myUsername||'من');
  g.fillStyle='#fff'; g.font='bold 7px sans-serif'; g.textAlign='center'; g.fillText('N',60,8);
};

;

/* دکمه‌ها به سبک دکمه‌ی توقف */
const xLook=(id,left,top)=>{
  const b=$(id); b.className='';
  const shown=b.style.display;
  b.style.cssText='position:fixed;z-index:20;padding:6px 8px;font-size:13px;margin:0;background:#334155;color:#f8fafc;border:1px solid #ffffff33;left:'+left+';top:calc('+top+'px + env(safe-area-inset-top,0px))';
  b.style.display=shown;
};
const xBar=(parseInt($('map').style.width)||120)+16;
['xIn1','xOut1','xChatBtn','xMic'].forEach((id,i)=>xLook(id,(xBar+i*42)+'px',8));
xLook('xDrop','8px',174); xLook('xRideBtn','8px',214);
$('xChat').style.top='52px'; $('xChat').style.left=xBar+'px';
/* آیکون کوتاه برای میکروفون */
setInterval(()=>{ const t=xStream?'🎙️':'🔇'; if($('xMic').textContent!==t) $('xMic').textContent=t; },200);

/* لیست اعضا به شکل صفحه‌ی روم */
let xReqOpen=false;
function xDot(name,parent){ const d=document.createElement('span'); d.style.cssText='display:inline-block;width:11px;height:11px;border-radius:50%;margin:0 4px;background:'+xColor(name); parent.appendChild(d); }
xPanel=function(){
  const p=$('xPanel'), r=getRooms()[currentRoomCode]; p.innerHTML=''; if(!r) return;
  const own=r.owner===myUsername;
  const el=(tag,cls,text,parent)=>{ const e=xEl(tag,text,parent); e.className=cls; return e; };
  const btn=(text,color,parent,fn)=>{ const b=el('button','mp-btn sm '+color,text,parent); b.onclick=fn; return b; };
  const card=el('div','mp-card','',p);
  el('h2','',r.name,card);
  const top=el('div','','کد روم: ',card); el('span','code-pill',r.code,top);
  el('h3','','اعضا ('+fa(r.members.length)+')',card);
  r.members.forEach(m=>{
    const row=el('div','member-row','',card), info=el('div','','',row), side=el('div','','',row);
    if(m.name===r.owner) el('span','badge-owner','اونر',info);
    xDot(m.name,info);
    el('b','',m.name,info);
    el('span','',' ('+(SKINS.find(k=>k.id===m.skinId)||SKINS[0]).name+')',info);
    if(m.name===myUsername) return;
    btn('🪙 ۵ سکه','blue',side,()=>{
      if(coins<5) return say('سکه‌ی کافی نداری.',2);
      coins-=5; updateFoodCoinHUD(); xSend({type:'coin',to:m.name,n:5}); say('۵ سکه به '+m.name+' دادی.',2);
    });
    if(own) btn('حذف','red',side,()=>{ broadcastMP({type:'kicked',code:currentRoomCode,target:m.name}); xChange(x=>x.members=x.members.filter(a=>a.name!==m.name)); });
  });
  if(own){
    card.style.position='relative'; card.style.paddingTop='56px';
    const tg=btn('📩 درخواست‌ها','blue',card,()=>{ xReqOpen=!xReqOpen; xPanel(); });
    tg.style.cssText='position:absolute;top:10px;left:10px';
    if(r.requests.length) el('span','req-badge',fa(r.requests.length),tg);
  }
  if(own&&xReqOpen){
    el('h3','','درخواست‌های عضویت',card);
    if(!r.requests.length) el('div','','درخواستی وجود ندارد.',card);
    r.requests.forEach(q=>{
      const row=el('div','member-row','',card); el('b','',q.name,row); const side=el('div','','',row);
      const drop=x=>x.requests=x.requests.filter(a=>a.name!==q.name);
      btn('تایید','green',side,()=>{ if(roomFull(getRooms()[currentRoomCode],q.name)) return; xChange(x=>{ drop(x); if(!x.members.some(a=>a.name===q.name)) x.members.push(q); }); broadcastMP({type:'join_accepted',code:currentRoomCode,target:q.name}); });
      btn('رد','red',side,()=>xChange(drop));
    });
  }
  btn('بستن','sec',card,()=>p.style.display='none');
};

;

const xSkinBtn=(id,cls,left)=>{
  const b=$(id), shown=b.style.display, top=b.style.top;
  b.style.cssText=''; b.className='xg '+cls; b.style.left=left; b.style.top=top; b.style.display=shown;
};
['xIn1','xOut1','xChatBtn','xMic'].forEach((id,i)=>xSkinBtn(id,'round',(xBar+i*48)+'px'));
xSkinBtn('xDrop','pill','8px'); xSkinBtn('xRideBtn','pill','8px');
$('xRideBtn').style.top='calc(218px + env(safe-area-inset-top,0px))';
const xRow=document.createElement('div'); xRow.id='xRow'; $('xChat').appendChild(xRow);
xRow.append($('xIn'),$('xSend')); $('xIn').className='mp-input'; $('xSend').className='mp-btn';
setInterval(()=>{
  $('xMic').classList.toggle('on',!!xStream);
  const h=$('hud').getBoundingClientRect();
  if(h.height) $('onlineBadge').style.top=(h.bottom+8)+'px';
},300);

;

/* انتقال سکه به بازیکن دیگر */
let xGiveTo=null;
const xGiveBox=$('xGive'), xGiveCard=xGiveBox.firstElementChild;
['pointerdown','touchstart','mousedown','keydown','keyup'].forEach(k=>xGiveBox.addEventListener(k,e=>e.stopPropagation()));
function xGiveDraw(){
  const r=getRooms()[currentRoomCode]; if(!r) return;
  const old=xGiveCard.querySelector('input'), typed=old?old.value:1;
  xGiveCard.innerHTML='';
  const el=(tag,cls,text,parent=xGiveCard)=>{ const e=xEl(tag,text,parent); e.className=cls; return e; };
  el('h3','','انتقال سکه (سکه‌ی تو: '+fa(coins)+')');
  const others=r.members.filter(m=>m.name!==myUsername);
  if(!others.length) el('div','','عضو دیگری در روم نیست.');
  others.forEach(m=>{
    const here=!!remotePlayers[m.name];
    const b=el('button','mp-btn sm '+(xGiveTo===m.name?'green':'blue'),m.name+(here?'':' (در بازی نیست)'));
    xDot(m.name,b); b.disabled=!here; b.style.opacity=here?1:.5;
    b.onclick=()=>{ xGiveTo=m.name; xGiveDraw(); };
  });
  const row=el('div','','مقدار: '), inp=el('input','mp-input','',row);
  inp.type='number'; inp.min=1; inp.max=coins; inp.step=1; inp.value=Math.min(typed,coins);
  inp.oninput=()=>{ if(+inp.value>coins) inp.value=coins; };
  el('button','mp-btn green','تایید').onclick=()=>{
    const n=Number(inp.value);
    if(!xGiveTo||!remotePlayers[xGiveTo]) return say('یک بازیکن را انتخاب کن.',2);
    if(!Number.isInteger(n)||n<1) return say('مقدار سکه را درست وارد کن.',2);
    if(n>coins) return say('سکه‌ی کافی نداری.',2);
    coins-=n; updateFoodCoinHUD(); xSend({type:'coin',to:xGiveTo,n});
    say(fa(n)+' سکه به '+xGiveTo+' دادی.',3); xGiveBox.style.display='none';
  };
  el('button','mp-btn sec','بستن').onclick=()=>xGiveBox.style.display='none';
}
$('xGiveBtn').onclick=()=>{ xGiveTo=null; xGiveCard.innerHTML=''; xGiveDraw(); xGiveBox.style.display='flex'; };
setInterval(()=>{
  const b=$('xGiveBtn'), h=$('hud').getBoundingClientRect(), on=playing&&isOnlineRoom()&&h.height>0;
  b.style.display=on?'block':'none';
  if(on){ b.style.left=(h.left-46)+'px'; b.style.top=(h.bottom-40)+'px'; }
  else xGiveBox.style.display='none';
},300);

/* ===== مود ۲: دفاع از قلعه ===== */
const WZ=-104.5, G=new THREE.Group(), CS=[], segs=[], spares=[]; scene.add(G); G.visible=false;
const gate={hp:10000,open:false,lock:false};
const ST=[],stMark=()=>[G.children.length,CS.length,rails.length];
const stTake=(m,kind,x,z,r,max)=>ST.push({kind,x,z,r,max,hp:max,meshes:G.children.slice(m[0]),cs:CS.slice(m[1]),rl:rails.slice(m[2]).map(a=>[a,a[4]])});
const stAlive=(kind,x,d)=>ST.some(t=>t.kind===kind&&t.hp>0&&Math.abs(x-t.x)<d);
const B=(w,h,d,c,x,y,z,p=G)=>box(w,h,d,c,x,y,z,p);
const S=(x1,x2,z1,z2,top,bot)=>{const a=[x1,x2,z1,z2,top,bot];a.t=top;CS.push(a);return a};
const merlons=(x1,x2,z,y,p=G,q)=>{let parts=[[x1,x2]];
  for(const [a,b] of[[-71.8,-68.2],[-10,10],[-53,-35],[-29.8,-27.2],[27.2,29.8],[35,53],[68.2,71.8]])parts=parts.flatMap(([c,d])=>d<=a||c>=b?[[c,d]]:[[c,a],[b,d]].filter(([e,f])=>f-e>1.3));
  for(const [c,d] of parts)merlonRun(c,d,z,y,p,q)};
const merlonRun=(x1,x2,z,y,p,q)=>{B(x2-x1,1.1,.5,0x8d877b,(x1+x2)/2,y+.55,z,p);R2(x1,x2,z-.1,z+.1,y+2.4,y-.5,q);
  for(let x=x1+.7;x<=x2-.6;x+=2.4){B(1.3,1,.6,0x9a9488,x,y+1.6,z,p);S(x-.65,x+.65,z-.3,z+.3,y+1.2,y-.2)}};
B(200,.1,200,0x34482f,0,-.07,-200);
for(const x of[-100,100]){B(.6,3,200,0x8a5a44,x,1.5,-200);S(x-.3,x+.3,-300,-100,3)}
B(200,3,.6,0x8a5a44,0,1.5,-300);
const H=10,rails=[];
const R2=(x1,x2,z1,z2,top=H+1.1,bot=H-.5,q)=>rails.push([x1,x2,z1,z2,top,bot,q]);
const CZ=WZ+7.5,SO=26.5,mz=(k,z)=>Math.abs(k)>43?2*WZ-z:z,tT=(x,z,k)=>(Math.atan2(z-CZ,x-k)/(Math.PI*2)+1.25)%1;
const inR=(s,x,z,y)=>x>s[0]-.3&&x<s[1]+.3&&z>s[2]-.3&&z<s[3]+.3&&y<s[4]&&y>s[5]&&(!s[6]||s[6].hp>0);
railed=(x,z,y,px,pz)=>CASTLE&&(rails.some(s=>inR(s,x,z,y)&&!inR(s,px,pz,y))||[-70,-17,17,70].some(k=>{
  const zz=mz(k,z),pzz=mz(k,pz),r=Math.hypot(px-k,pzz-CZ),n=Math.hypot(x-k,zz-CZ);if(r>=5||y<=H+1.7||vy!==0)return false;
  return (n>4.2&&n>r)||(y>21.2&&tT(px,pzz,k)<.25&&tT(x,zz,k)>=.25&&tT(x,zz,k)<.4)}));
const fence=(a,b,k,q,p=G)=>{let run=null;for(let x=a;x<=b+.01;x+=.5){const ax=Math.abs(x),hole=x>=b||(k>0&&Math.abs(ax-17)<1.7||(k<0&&Math.abs(ax-70)<1.7))||Math.abs(ax-44)<(k<0?9:6.2)||(k<0&&ax>27.2&&ax<29.8)||(k<0&&ax<10)||(k>0&&ax>10&&ax<12.5)||(k>0&&ax>34+SO&&ax<37+SO);
  if(!hole&&run===null)run=x;else if(hole&&run!==null){const z=WZ+k*2.35;R2(run,x,z-.05,z+.05,H+1.1,H-.5,q);
    if(k>0){B(x-run,.14,.14,0x4a3728,(run+x)/2,H+1.1,z,p);for(let i=run;i<=x;i+=1.4)B(.14,1.1,.14,0x4a3728,i,H+.55,z,p)}run=null}}};
const at=(geo,c,x,y,z,ry=0)=>{const m=new THREE.Mesh(geo,M(c));m.position.set(x,y,z);m.rotation.y=ry;G.add(m);return m};
const bx=(w,h,d,c,x,y,z,ry)=>at(new THREE.BoxGeometry(w,h,d),c,x,y,z,ry);
for(const [a,b] of[[-100,-81],[-81,-62],[-62,-43],[-43,-24],[-24,-5],[5,24],[24,43],[43,62],[62,81],[81,100]]){
  const g=new THREE.Group();G.add(g);const m=(a+b)/2,w=b-a,i0=CS.length,q={a,b,x:m,g,hp:1600};
  const cut=[[-50.8,-37.2],[37.2,50.8]].reduce((p,[x1,x2])=>p.flatMap(([c,d])=>d<=x1||c>=x2?[[c,d]]:[[c,x1],[x2,d]].filter(([e,f])=>f-e>.05)),[[a,b]]);
  /* درز بین بخش‌ها */
  for(const e of[a+.2,b-.2])if(Math.abs(e)>6&&cut.some(([c,d])=>e>c&&e<d))B(.4,H+.12,5.3,0x45413a,e,H/2,WZ,g);
  for(const [c,d] of cut){B(d-c,H,5,0x8d877b,(c+d)/2,H/2,WZ,g);for(let y=2;y<H;y+=2)B(d-c,.08,5.1,0x6f6a61,(c+d)/2,y,WZ,g)}
  for(const [c,d] of cut)S(c,d,WZ-2.5,WZ+2.5,H-.1);for(const [c,d] of cut)merlons(c,d,WZ-2.2,H,g,q);fence(a,b,1,q,g);fence(a,b,-1,q,g);
  q.parts=CS.slice(i0);segs.push(q);
}
B(10,H-7.5,5,0x8d877b,0,(H+7.5)/2,WZ);merlons(-5,5,WZ-2.2,H);fence(-5,5,1);fence(-5,5,-1);
/* استبل اسب‌ها: شمال شرق دکه‌ی وحید، پشت دیوار قلعه */
{const W=0x5c3a21,W2=0x6b4226,HAY=0xd9b94a;
B(22,.06,17,0xa8874f,78,.04,-88.5);
for(const x of[67.2,74.4,81.6,88.8])for(const z of[-96.8,-80.2]){B(.45,6.8,.45,W,x,3.4,z);B(.7,.5,.7,0x8d877b,x,.25,z)}
for(const x of[67.2,88.8]){B(.45,6.8,.45,W,x,3.4,-88.5);B(.25,.35,17,W,x,6.6,-88.5)}
for(const z of[-96.8,-88.5,-80.2])B(22,.35,.25,W,78,6.6,z);
for(const k of[-1,1])B(23,.22,9.6,0x7c2d12,78,7.9,-88.5+k*4.5).rotation.x=k*.27;
B(23.2,.3,.6,W,78,9.15,-88.5);
for(const y of[.6,1.2,1.8]){B(21.6,.16,.16,W2,78,y,-96.8);B(.16,.16,16.6,W2,88.8,y,-88.5)}
for(let i=0;i<4;i++)for(const z of[-93,-85])for(const y of[.6,1.15])B(.14,.14,4,W2,71.6+i*4.2,y,z);
for(let i=0;i<5;i++)for(const z of[-90.5,-82.5]){const x=69.5+i*4.2;B(1.8,.4,.6,W,x,.45,z);B(1.6,.08,.45,0x38bdf8,x,.66,z)}
for(const [x,y] of[[68.3,.4],[69.6,.4],[68.9,1.1],[87.6,.4],[87.6,1.1]])B(1.2,.7,.9,HAY,x,y,-95.9);
for(const x of[72,73]){cyl(.4,.4,1,W2,x,.5,-96,10,G);cyl(.42,.42,.08,0x374151,x,.8,-96,10,G)}
B(3,.14,.14,W,79,1.5,-96.4);for(const x of[78,79,80])B(.6,.25,.7,0x9f1d24,x,1.7,-96.4);
for(const x of[74.4,81.6]){B(.05,.8,.05,0x111827,x,6,-80.2);B(.35,.45,.35,0xfde047,x,5.4,-80.2)}
const t=new THREE.Sprite(new THREE.SpriteMaterial({map:label('🐴 استبل','transparent','#facc15')}));t.scale.set(7,1.75,1);t.position.set(78,10.2,-88.5);G.add(t)}
function stableSlot(i){const r=Math.floor(i/5);return[69.5+(i%5)*4.2,r<2?-93+r*8:-76+(r-2)*4]}
/* دروازه‌ی میله‌ای و طاق سنگی */
const GZ=WZ-16.5,AZ=WZ-15.2;const door=new THREE.Group();door.position.z=GZ;G.add(door);const doorS=S(-5,5,GZ-.4,GZ+.4,H-.1);
for(let x=-4.8;x<=4.81;x+=.8){B(.18,7.1,.18,0x3a3f47,x,3.75,0,door);cyl(.14,0,.4,0x9ca3af,x,.2,0,6,door)}
for(const y of[.8,2.3,3.8,5.3,6.8]){B(10,.18,.26,0x22262c,0,y,0,door);for(let x=-4;x<=4;x+=1.6)B(.2,.2,.36,0xd4af37,x,y,0,door)}
for(const k of[-1,1]){B(.8,7.9,5.6,0xb8ad97,k*5.3,3.95,AZ);for(const y of[.3,7.8])B(1.2,.5,5.9,0x6f6a61,k*5.3,y,AZ)}
for(let i=0;i<9;i++)B(1.15,.8+(i===4?.4:0),5.5,i%2?0xb8ad97:0x9a9488,-4.8+i*1.2,7.85,AZ);
/* برج دروازه‌ی قطور */
const gm=stMark();
for(const k of[-1,1]){B(5,H,15,0x8d877b,k*7.5,H/2,WZ-10);for(let y=2;y<H;y+=2)B(5.1,.08,15.05,0x6f6a61,k*7.5,y,WZ-10);S(Math.min(k*4.9,k*10),Math.max(k*4.9,k*10),WZ-17.5,WZ-2.5,H-.1)}
B(10,H-8.1,15,0x8d877b,0,(H+8.1)/2,WZ-10);
merlonRun(-10,10,WZ-17.2,H,G);
for(const k of[-1,1]){B(.5,1.1,14.7,0x8d877b,k*9.75,H+.55,WZ-9.85);for(let z=WZ-16;z<WZ-3;z+=2.4)B(.6,1,1.3,0x9a9488,k*9.75,H+1.6,z);R2(k*9.75-.25,k*9.75+.25,WZ-17.5,WZ-2.5,H+2.4)}
/* نوار جان روی خود دروازه */
const hpC=document.createElement('canvas');hpC.width=256;hpC.height=80;const hpT=new THREE.CanvasTexture(hpC);let hpOld=-1;
for(const k of[-1,1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(6,1.9),new THREE.MeshBasicMaterial({map:hpT,transparent:true,fog:false}));m.position.set(0,9.4,k<0?WZ-18.3:WZ+2.9);m.rotation.y=k<0?Math.PI:0;G.add(m)}
const drawHP=()=>{const v=Math.max(0,Math.ceil(gate.hp));if(v===hpOld)return;hpOld=v;const g=hpC.getContext('2d');g.clearRect(0,0,256,80);
  g.fillStyle='#fff';g.font='bold 32px Tahoma';g.textAlign='center';g.fillText(fa(v),128,32);g.fillStyle='#111827';g.fillRect(8,44,240,28);
  g.fillStyle=v>5000?'#22c55e':v>2000?'#f59e0b':'#ef4444';g.fillRect(12,48,232*v/10000,20);hpT.needsUpdate=true};
stTake(gm,'gh',0,WZ-10,10,10000);
/* برج‌های پهن */
const TZ=WZ-4;
for(const x of[-44,44]){const tm=stMark();
  cyl(9.5,10.2,1.2,0x6f6a61,x,.6,TZ,32,G);cyl(8.8,9.3,H,0x8d877b,x,H/2,TZ,32,G);cyl(9.6,8.9,.7,0xb8ad97,x,H-.32,TZ,32,G);
  for(const y of[3.6,7])cyl(9.25,9.25,.3,0xb8ad97,x,y,TZ,32,G);
  for(let i=0;i<12;i++){const a=i*Math.PI/6+.3;for(const y of[2.4,5.3])bx(.3,1.6,.35,0x111827,x+Math.cos(a)*9.1,y,TZ+Math.sin(a)*9.1,-a)}
  for(let i=0;i<50;i++){const a=i*Math.PI/25,px=x+Math.cos(a)*9,pz=TZ+Math.sin(a)*9;if(Math.abs(pz-WZ)<3.2)continue;
    R2(px-.6,px+.6,pz-.6,pz+.6,H+2.4);bx(.6,1.1,1.2,0x8d877b,px,H+.55,pz,-a);if(i%2)bx(.65,1,.9,0x9a9488,px,H+1.6,pz,-a)}
  cyl(.1,.1,4,0x4a3728,x,H+2,TZ,8,G);B(1.6,1,.08,0xb91c1c,x+.85,H+3.4,TZ);
  for(let d=-9;d<9;d+=1){const w=Math.sqrt(Math.max(0,81-(d+.5)**2));S(x-w,x+w,TZ+d,TZ+d+1,H-.1)}
  stTake(tm,'tw',x,TZ,9.5,3000);
}
/* برج دیده‌بانی‌ها پشت دیوار، با پل و حفاظ پیوسته */
const strip=(pts,h,c)=>{const v=[],ix=[];pts.forEach(([x,y,z],i)=>{v.push(x,y,z,x,y+h,z);if(i){const n=i*2;ix.push(n-2,n-1,n,n-1,n+1,n)}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
  G.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:c,side:THREE.DoubleSide})))};
for(const k of[-1,1]){const x=k*11.25;B(2.4,.3,1.7,0x8a8378,x,H-.15,WZ+3.15);
  for(let i=0;i<20;i++){const h=H*(i+.5)/20,z=WZ+14-(i+.5)*.5;B(2.3,h,.52,0x77716a,x,h/2,z);if(h>1)S(x-1.15,x+1.15,z-.26,z+.26,h-.9);
    for(const e of[-1.15,1.15]){R2(x+e-.05,x+e+.05,z-.25,z+.25,h+2.4,h-.6);B(.14,1.1,.14,0x4a3728,x+e,h+.55,z);B(.12,.12,.52,0x4a3728,x+e,h+1.1,z)}}}
for(const x of[-70,-17,17,70]){const mm=stMark();
  B(9,H,9,0x8d877b,x,H/2,CZ);S(x-4.5,x+4.5,CZ-4.5,CZ+4.5,H-.1);B(9.4,1,9.4,0x6f6a61,x,.5,CZ);B(9.3,.3,9.3,0xb8ad97,x,6,CZ);
  for(const dx of[-2,2])for(const y of[3,8])B(.8,1.6,9.1,0x111827,x+dx,y,CZ);
  cyl(5,4.6,.4,0xb8ad97,x,H-.17,CZ,24,G);cyl(1.5,1.8,11.8,0x8d877b,x,H+5.9,CZ,16,G);S(x-1.4,x+1.4,CZ-1.4,CZ+1.4,21.4,H-.5);cyl(1.7,1.7,.35,0xb8ad97,x,21.81,CZ,24,G);
  B(3.6,.4,1.6,0xb8ad97,x,H-.19,WZ+3.1);for(const d of[-1.8,1.8]){B(.15,1.1,1.2,0x4a3728,x+d,H+.55,WZ+3);R2(x+d-.05,x+d+.05,WZ+2.6,WZ+3.4)}
  for(const y of[16,22])cyl(1.9,1.9,.4,0x1f8a8a,x,y-.6,CZ,16,G);
  const at4=(a,y)=>[x+Math.cos(a)*4.5,y,CZ+Math.sin(a)*4.5],hel=[];
  for(let i=0;i<30;i++){const a=-Math.PI/2+i*Math.PI/10,h=H+(i+.5)*.4;bx(3.1,.28,1.3,i%2?0x8a6a45:0x7a5c3a,x+Math.cos(a)*3.1,h-.14,CZ+Math.sin(a)*3.1,-a)}
  for(let i=6;i<=30;i++)hel.push(at4(-Math.PI/2+i*Math.PI/10,H+i*.4));strip(hel,1.3,0x7f5539);
  strip(Array.from({length:41},(_,i)=>at4(i*Math.PI/20,22)),1.04,0x7f5539);
  at(new THREE.CylinderGeometry(4.6,4.6,.35,24,1,false,Math.PI/2,Math.PI*1.5),0xb8ad97,x,21.82,CZ);
  for(let i=0;i<32;i++){const a=i*Math.PI/16,px=x+Math.cos(a)*4.8,pz=CZ+Math.sin(a)*4.8;
    if(!(Math.abs(px-x)<2.3&&pz<CZ)){R2(px-.5,px+.5,pz-.5,pz+.5);bx(.16,1.1,.16,0x4a3728,px,H+.55,pz);bx(.14,.14,1,0x4a3728,px,H+1.1,pz,-a)}
    if(i%4===2)bx(.75,6.2,.75,0x8d877b,x+Math.cos(a)*4.6,25.1,CZ+Math.sin(a)*4.6,-a)}
  cyl(5.4,5,.5,0xf5c542,x,28.45,CZ,24,G);cyl(0,5.3,4.5,0x1f8a8a,x,30.9,CZ,24,G);cyl(0,.3,2.5,0xf5c542,x,34.3,CZ,8,G);
  if(Math.abs(x)>43){ /* دو برج دیده‌بانی بیرونی: آینه نسبت به دیوار تا جلوی قلعه بروند */
    for(const m of G.children.slice(mm[0])){m.position.z=2*WZ-m.position.z;m.rotation.y=-m.rotation.y;m.scale.z=-m.scale.z}
    for(const a of[...CS.slice(mm[1]),...rails.slice(mm[2])])[a[2],a[3]]=[2*WZ-a[3],2*WZ-a[2]]}
  stTake(mm,'min',x,mz(x,CZ),4.5,1800);
}
for(const k of[-1,1]){
  const X=(a,b)=>[Math.min(k*(a+SO),k*(b+SO)),Math.max(k*(a+SO),k*(b+SO))],rail=(x1,x2,z1,z2,h)=>R2(x1,x2,z1,z2,h+2.4,h-.6);
  const post=(x,z,h)=>{B(.14,1.1,.14,0x4a3728,x,h+.55,z);B(.3,.12,.3,0x4a3728,x,h+1.1,z)};
  for(let i=0;i<11;i++){const h=H/2+(i+1)*H/22;B(.52,h,3,0x77716a,k*(SO+28.75+i*.5),h/2,WZ+4);S(...X(28.5+i*.5,29+i*.5),WZ+2.5,WZ+5.5,h-1.4);
    rail(...X(28.5+i*.5,29+i*.5),WZ+5.4,WZ+5.5,h);post(k*(SO+28.75+i*.5),WZ+5.45,h)}
  B(3,H,3,0x77716a,k*(SO+35.5),H/2,WZ+4);S(...X(34,37),WZ+2.5,WZ+5.5,H-.9);rail(...X(34,37),WZ+5.4,WZ+5.5,H);for(const a of[34.5,35.5,36.5])post(k*(SO+a),WZ+5.45,H);
  rail(...X(36.95,37.05),WZ+2.5,WZ+5.5,H);post(k*(SO+37),WZ+4,H);
  B(3,H/2,3,0x8a8378,k*(SO+27),H/4,WZ+4);S(...X(25.5,28.5),WZ+2.5,WZ+5.5,H/2-.9);
  for(let i=0;i<11;i++){const h=(i+1)*H/22,z=WZ+11-(i+.5)*.5;B(3,h,.52,0x77716a,k*(SO+27),h/2,z);if(h>1.5)S(...X(25.5,28.5),z-.26,z+.26,h-1.4);
    for(const a of[25.55,28.45]){rail(...X(a-.05,a+.05),z-.25,z+.25,h);post(k*(SO+a),z,h)}}
  rail(...X(25.5,25.6),WZ+2.5,WZ+5.5,H/2);post(k*(SO+25.55),WZ+3,H/2);post(k*(SO+25.55),WZ+5,H/2)}
const stairPoint=(p,k,goUp)=>{const ax=p.x*k-SO,dz=p.z-WZ,upper=ax>25.3&&ax<37.2&&dz>2.2&&dz<5.8&&p.y>.3,lower=ax>25.3&&ax<28.7&&dz>=5.8&&dz<12.4;
  const at=(a,d)=>[k*(a+SO),WZ+d];
  if(goUp)return upper?at(35.5,4):lower||Math.hypot(ax-27,dz-12)<.8?at(27,4):at(27,12);
  return lower?at(27,13):upper?(ax>28?at(27,4):at(27,13)):at(35.5,4)};
/* سربازخانه */
const BX=-70,BZ=-74;
const B0=B,S0=S,cyl0=cyl;
{const OX=-40,OZ=5,BZ=-79;
const B=(w,h,d,c,x,y,z)=>B0(w,h,d,c,x+OX,y,z+OZ),S=(a,b,c,d,h)=>S0(a+OX,b+OX,c+OZ,d+OZ,h),cyl=(a,b,h,c,x,y,z,n,p)=>cyl0(a,b,h,c,x+OX,y,z+OZ,n,p);
const wallB=(x1,x2,z1,z2)=>{const w=x2-x1,d=z2-z1,x=(x1+x2)/2,z=(z1+z2)/2,n=Math.floor(Math.max(w,d)/1.6);B(w,3,d,0x8d877b,x,1.5,z);B(w+.2,.25,d+.2,0x6f6a61,x,3.1,z);
  for(let i=0;i<=n;i+=1)B(.7,.6,.7,0x9a9488,w>d?x1+.4+i*(w-.8)/n:x,3.5,w>d?z:z1+.4+i*(d-.8)/n);S(x1,x2,z1,z2,3.2)};
B(30,.06,26,0x8b7355,-35,.02,-75);
wallB(-50,-20,-88,-87.2);wallB(-50,-20,-62.8,-62);wallB(-50,-49.2,-87.2,-62.8);wallB(-20.8,-20,-87.2,-82);wallB(-20.8,-20,-76,-62.8);
for(const [x,z] of[[-50,-88],[-50,-62],[-20,-88],[-20,-62],[-20,-82.6],[-20,-75.4]]){const g=Math.abs(z-BZ)<5;cyl(1.2,1.4,g?6:4.6,0x7a746a,x,g?3:2.3,z,12,G);cyl(1.5,1.3,.4,0xb8ad97,x,g?6.1:4.7,z,12,G);cyl(0,1.7,2,0x7f1d1d,x,g?7.3:5.9,z,12,G);
  cyl(.05,.05,1.6,0x4a3728,x,g?9:7.6,z,6,G);B(.06,.6,1,0xd4af37,x,g?9.4:8,z+.5);S(x-1.1,x+1.1,z-1.1,z+1.1,6)}
B(.7,1,6.4,0x6f6a61,-20.4,4.8,BZ);for(let z=-81.5;z<=-76.4;z+=1)B(.15,.7,.15,0x22262c,-20.4,4,z);
B(6,4.6,14,0x9c8566,-45.8,2.3,BZ);S(-48.8,-42.8,-86,-72,4.6);
for(const k of[-1,1]){const r=B(4,.3,14.8,0x7f1d1d,-45.8+k*1.7,5.6,BZ);r.rotation.z=-k*.55}
B(.14,3,2.4,0x3b2414,-42.75,1.5,BZ);B(.2,.3,2.9,0xd4af37,-42.72,3.15,BZ);
for(const z of[-84.5,-82,-76,-73.5]){B(.1,1.4,1.1,0xfde68a,-42.77,2.6,z);B(.14,1.5,.1,0x3b2414,-42.74,2.6,z);B(.14,.1,1.2,0x3b2414,-42.74,2.6,z)}

/* اسلحه‌خانه، میدان تمرین، هدف‌های تیر و آتش */
B(12,3.2,3.4,0x8a6a45,-34,1.6,-64.8);S(-40,-28,-66.5,-63.1,3.2);B(12.8,.35,4.2,0x7f1d1d,-34,3.4,-65);
for(let x=-39;x<=-29;x+=2){B(1,1.5,.1,0x3b2414,x,.9,-66.55);B(.1,1.8,.1,0xd1d5db,x+.8,1.2,-66.6);cyl(.35,.35,.1,0x1e3a8a,x,2.3,-66.6,10,G).rotation.x=Math.PI/2}
for(const x of[-40,-36,-32,-28]){cyl(.08,.1,1.6,0x6b4a2b,x,.8,-84.8,6,G);[[.75,0xf8fafc],[.5,0xb91c1c],[.22,0xfacc15]].forEach(([r,c],n)=>cyl(r,r,.06,c,x,1.7,-84.7+n*.05,16,G).rotation.x=Math.PI/2)}
for(let n=0;n<14;n++){const a=n*Math.PI/7;cyl(.09,.09,.7,0x6b4a2b,-34+Math.cos(a)*7,.35,-75+Math.sin(a)*6,6,G)}
for(const z of[-70,-80]){B(.4,.45,3,0x6b4a2b,-41,.25,z);cyl(.4,.4,.9,0x5a3a22,-41,.45,z+2.4,10,G)}
cyl(.8,.9,.25,0x6f6a61,-23.5,.12,-66,10,G);cyl(0,.45,1,new THREE.MeshBasicMaterial({color:0xff8c1a}),-23.5,.7,-66,7,G);
for(const [x,z] of[[-42,-86],[-42,-64],[-22,-86],[-22,-64]]){cyl(.06,.06,4,0x4a3728,x,2,z,6,G);B(1.3,.8,.06,0xb91c1c,x+.68,3.5,z)}
for(const z of[-85.3,-72.7]){cyl(0,1.6,2.4,0x5b6b3a,-27,1.2,z,4,G);B(2.6,.15,.15,0x4a3728,-23.5,1.3,z);for(let i=0;i<6;i++){B(.08,2.3,.08,0x8b5a2b,-24.6+i*.45,1.15,z);cyl(0,.12,.4,0xd1d5db,-24.6+i*.45,2.45,z,6,G)}}
for(const z of[-82.5,-75.5]){B(.2,1.6,.2,0x6b4a2b,-29,.8,z);B(.4,.8,.7,0xc2a36b,-29,1.35,z);B(.4,.4,.4,0xc2a36b,-29,1.95,z);B(.12,.12,1.4,0x6b4a2b,-29,1.5,z)}
for(const z of[-83,-75]){cyl(.45,.3,.9,0x22262c,-19,.45,z,8,G);cyl(0,.35,.9,new THREE.MeshBasicMaterial({color:0xff8c1a}),-19,1.3,z,7,G)}
{const t=new THREE.Mesh(new THREE.PlaneGeometry(5.6,1.4),new THREE.MeshBasicMaterial({map:label('⚔️ سربازخانه','#3f1d1d','#fff')}));t.position.set(-19.9+OX,4.8,BZ+OZ);t.rotation.y=Math.PI/2;G.add(t)}
}
/* اسلحه‌خانه‌ی خرید سلاح */
{const W=(w,h,d,c,x,y,z)=>B0(w,h,d,c,x,y,z),C=(rt,rb,h,c,x,y,z,n=10)=>cyl0(rt,rb,h,c,x,y,z,n,G),x=-64.5,z=-89,E=x+4.5,
  stone=0x8d877b,dk=0x5f5a52,wood=0x4a2c17,iron=0x2f3136,steel=0xd1d5db;
W(9,3.4,5,stone,x,1.7,z);S0(x-4.5,E,z-2.5,z+2.5,3.4);W(9.3,.5,5.3,dk,x,.25,z);W(9.3,.3,5.3,wood,x,3.4,z);
for(let k=-4.2;k<=4.3;k+=1.4)for(const q of[-2.45,2.45])W(.7,.6,.4,stone,x+k,3.85,z+q);
for(let q=-1.2;q<=1.3;q+=1.2)for(const e of[-4.3,4.3])W(.4,.6,.7,stone,x+e,3.85,z+q);
for(const e of[-4.5,4.5])for(const q of[-2.5,2.5]){C(.45,.55,4.2,dk,x+e,2.1,z+q);C(0,.62,.8,0x7f1d1d,x+e,4.6,z+q)}
for(let k=0;k<24;k++)W(.75,.3,.04,k%2?0x9a948a:0x77716a,x-3.6+(k%8)*1.02,.9+(k%3)*.85,z+(k%2?2.52:-2.52));
W(.14,2.2,1.6,wood,E+.05,1.1,z);const arch=C(.8,.8,.14,wood,E+.05,2.2,z,16);arch.rotation.z=Math.PI/2;
for(const q of[-.95,.95])W(.3,2.3,.3,dk,E+.08,1.15,z+q);W(.3,.3,2.2,dk,E+.08,3.05,z);
for(const y of[.6,1.6])W(.04,.1,1.5,iron,E+.14,y,z);W(.08,.2,.08,0xd4af37,E+.16,1.15,z+.45);
for(const q of[-1.5,1.5]){W(.12,.5,.12,wood,E+.15,2.2,z+q);C(0,.14,.34,0xf97316,E+.15,2.63,z+q,8)}
for(const q of[-1.95,1.95]){const d=C(.38,.38,.1,0x991b1b,E+.08,1.5,z+q,14);d.rotation.z=Math.PI/2;W(.06,.16,.16,0xd4af37,E+.16,1.5,z+q)}
W(5,.12,.3,wood,x,1.7,z+2.7);for(let k=-2;k<=2;k+=.8){W(.08,2,.08,wood,x+k,1.2,z+2.75);W(k>0?.34:.14,.34,.08,steel,x+k,2.3,z+2.75)}
for(const k of[-3.6,3.3]){C(.38,.34,.9,0x7c4a21,x+k,.45,z+3);for(const y of[.2,.7])C(.4,.4,.07,iron,x+k,y,z+3)}
W(.35,.55,.35,wood,E+.7,.28,z+2.1);W(.8,.22,.35,iron,E+.7,.66,z+2.1);
const t=new THREE.Mesh(new THREE.PlaneGeometry(4,1),new THREE.MeshBasicMaterial({map:label('🗡️ اسلحه‌خانه','#3b2414','#fde047')}));t.position.set(E+.3,3.75,z);t.rotation.y=Math.PI/2;G.add(t)}
function castleFloor(x,z,y){
  let h=0;const add=v=>{if(v<=y+1.2&&v>h)h=v},ax=Math.abs(x),dz=z-WZ;
  if(dz>=-3&&dz<=2.5&&(ax<5||segs.some(q=>q.hp>0&&x>=q.a&&x<=q.b))&&!(Math.abs(ax-44)<6.8&&!stAlive('tw',x,10)))add(H);
  if(Math.hypot(ax-44,z-TZ)<9.9&&stAlive('tw',x,10))add(H);
  if(ax<=10&&dz>=-18&&dz<=2.5&&stAlive('gh',0,1))add(H);
  if(ax>=10&&ax<=12.5){if(dz>=2.3&&dz<=4)add(H);else if(dz>4&&dz<=14)add(H*(14-dz)/10)}
  if(dz>=2.3&&dz<=5.5&&ax>=SO+28.5&&ax<=SO+37)add(Math.min(H,H/2+(ax-SO-28.25)/11*H));
  if(dz>=2.3&&dz<=5.5&&ax>=SO+25.5&&ax<SO+28.5)add(H/2);
  if(dz>5.5&&dz<=11&&ax>=SO+25.5&&ax<=SO+28.5)add(Math.min(H/2,(11.25-dz)/11*H));
  const k=(x<0?-1:1)*(Math.abs(x)>43?70:17),zz=mz(k,z),dzm=zz-WZ,r=Math.hypot(x-k,zz-CZ);
  const mn=stAlive('min',x,6);
  if(mn&&Math.abs(x-k)<1.8&&dzm>=2.3&&dzm<=3.8)add(H);
  if(mn&&Math.abs(x-k)<4.95&&Math.abs(zz-CZ)<4.95)add(H);
  if(mn&&r<5){add(H);const t=tT(x,zz,k);if(r>1.5)for(let i=0;i<2;i++){const v=H+(t+i)*8;if(v<=22.01)add(v)};if((t<.25||t>=.5||r<1.6)&&r<4.35)add(22)}
  return h;
}
const oFloor=getFloorY;
getFloorY=(x,z)=>CASTLE&&!inBasement&&z<-90&&z>-124?castleFloor(x,z,py):oFloor(x,z);
function refresh(){
  door.visible=gate.hp>0;doorS[4]=CASTLE&&gate.hp>0&&!gate.open?H-.1:-9;
  for(const q of segs){q.g.visible=q.hp>0;for(const p of q.parts)p[4]=CASTLE&&q.hp>0?p.t:-9}
  for(const t of ST){const on=t.hp>0;t.meshes.forEach(m=>m.visible=on);t.cs.forEach(p=>p[4]=CASTLE&&on?p.t:-9);t.rl.forEach(([a,v])=>a[4]=on?v:-9);
    if(!on&&t.kind==='gh'){gate.hp=0;door.visible=false;doorS[4]=-9}}
  reflow();
}
function setMode(c){
  if(c!==CASTLE){
    CASTLE=c;G.visible=c;ZMIN=c?-299:-99;
    northWall[0].visible=!c;
    if(c){solids.splice(solids.indexOf(northWall[1]),1);solids.push(...CS)}
    else{for(const a of CS){const i=solids.indexOf(a);if(i>=0)solids.splice(i,1)}solids.push(northWall[1])}
    for(const m of farNorth)m.position.z+=c?-200:200;
    scene.fog.near=c?70:32;scene.fog.far=c?320:200;$('map').height=c?900:600;xMapSize(false);
  }
  gate.hp=10000;gate.open=gate.lock=false;segs.forEach(q=>q.hp=1600);ST.forEach(t=>t.hp=t.max);refresh();
}
const players=()=>1+(isOnlineRoom()?Object.keys(remotePlayers).length:0);
function createBoar(){
  const g=new THREE.Group(),coat=0x4a3426,dark=0x2a1c14,snout=0x8a5a52,tusk=0xf1ead8;
  ell(.46,.44,.82,coat,0,.72,0,g);ell(.48,.5,.45,coat,0,.8,.45,g);ell(.3,.28,.34,coat,0,.7,.98,g);
  ell(.17,.15,.22,dark,0,.6,1.26,g);ell(.13,.11,.05,snout,0,.6,1.47,g);
  for(const s of[-1,1]){
    ell(.04,.04,.04,0xff2a2a,s*.2,.82,1.18,g);
    cyl(0,.09,.24,dark,s*.21,1.02,.9,8,g).rotation.z=-s*.4;
    cyl(0,.05,.3,tusk,s*.17,.62,1.37,8,g).rotation.z=-s*.7;
    for(const lz of[.5,-.52]){cyl(.13,.08,.5,coat,s*.27,.3,lz,8,g);cyl(.09,.1,.1,0x0d0d0d,s*.27,.05,lz,8,g)}
  }
  for(let i=0;i<7;i++)box(.07,.2,.12,dark,0,1.29-Math.abs(i-2)*.05,.75-i*.2,g);
  cyl(.02,.05,.35,dark,0,.85,-.95,6,g).rotation.x=-.8;
  return g}
function mountUp(z){const b=createBoar();b.scale.setScalar(1.15/z.sc);z.add(b);z.rider=true}
/* ترکیب هر مرحله‌ی قلعه: [زامبی کوچک، اسکلت کوچک، زامبی بزرگ، اسکلت بزرگ، کماندار، سواره، رئیس] */
const CASTLE_WAVES=30;
function roomFull(r,name){const full=!!r&&r.members.length>=12&&!r.members.some(m=>m.name===name);if(full)alert('روم پر است (حداکثر ۱۲ پلیر).');return full}
function waveMix(w,n){
  const k=Math.min(6,n)-1,a=[9,15,20,25,30,35][k],b=[80,130,165,200,225,250][k],t=(w-1)/(CASTLE_WAVES-1);
  const T=Math.round(a+(b-a)*t),boss=w%10===0?1:0,big=Math.round(T*(.2+.1*t));
  const bow=w>=3?Math.round(T*.15):0,cav=w>=5?Math.round(T*(.1+.05*t)):0,small=T-boss-big-bow-cav;
  return[Math.ceil(small/2),Math.floor(small/2),Math.ceil(big/2),Math.floor(big/2),bow,cav,boss];
}
function castleWave(){
  const w=wave+1,n=players();if(!isOnlineRoom()||isRoomOwner())revive();addGuards();
  const [sz,ss,bz,bs,bow,cav,boss]=waveMix(w,n);
  const add=(k,fn)=>{for(let i=0;i<k&&zombies.length<250;i++){fn(i);const z=zombies[zombies.length-1];
    z.position.set(Math.random()*180-90,0,-298+Math.random()*47);z.canRoofJump=false;z.hasBowEnemy=false;z.climb=Math.random()<.4;}};
  const last=()=>zombies[zombies.length-1],big=()=>{const z=last();z.sc=2;z.scale.setScalar(2);z.hp=16};
  add(boss,()=>spawn(true,false));
  add(sz,()=>spawn(false,false));add(ss,()=>spawnSkeleton(false));
  add(bz,()=>{spawn(false,true);big()});add(bs,()=>{spawnSkeleton(true);big()});
  add(bow,i=>{i%2?spawnSkeleton(false):spawn(false,false);setTimeout(((z)=>()=>{z.hasBowEnemy=true;const b=makeBow();b.position.set(0,-.55,.15);z.arms[0].add(b)})(last()),0)});
  add(cav,i=>{i%2?spawnSkeleton(false):spawn(false,false);const z=last();z.hp+=4;z.spd*=1.8;mountUp(z);z.climb=false});
  if(w>=5&&!spares.length)for(let i=0;i<=n;i++){const h=createHorse(...stableSlot(i+1));spares.push(h)}
  formArmy();
}
function formArmy(){
  if(zombies.length<=80)return;
  const head=zombies.filter(z=>z.boss||z.rider),rest=zombies.filter(z=>!z.boss&&!z.rider).sort(()=>Math.random()-.5),all=[...head,...rest];
  const front=Math.max(-255,-297+(Math.ceil(all.length/20)-1)*9);
  all.forEach((z,i)=>{const row=Math.floor(i/20),len=Math.min(20,all.length-row*20);
    z.position.set((i%20-(len-1)/2)*6+Math.random()*2-1,0,front-row*9+Math.random()*1.6-.8);
    if(!z.boss&&!z.rider)z.spd=2});
}
/* ===== سیستم محاصره: انتخاب نقطه‌ی نفوذ، تخریب و عبور از شکاف (فقط مود ۲) ===== */
const SG={t:0,load:{},def:{},melee:0};
/* بخشی از دیوار که پشت برج پنهان نیست */
const sgSpan=q=>{let p=[[q.a,q.b]];
  for(const [x,r,on] of[[-44,9.5,stAlive('tw',-44,1)],[44,9.5,stAlive('tw',44,1)],[0,10.2,stAlive('gh',0,1)],[-70,4.8,stAlive('min',-70,1)],[70,4.8,stAlive('min',70,1)]])if(on)p=p.flatMap(([c,d])=>d<=x-r||c>=x+r?[[c,d]]:[[c,x-r],[x+r,d]].filter(([e,f])=>f>e));
  return p.sort((a,b)=>b[1]-b[0]-a[1]+a[0])[0]||[q.a,q.a]};
/* جای برج ویران‌شده خودش شکاف است */
const sgFallen=()=>ST.filter(t=>t.kind==='tw'&&t.hp<=0);
const sgGap=x=>segs.some(q=>q.hp<=0&&x>q.a+.3&&x<q.b-.3)||sgFallen().some(t=>Math.abs(x-t.x)<6.5);
const sgQ=i=>i>=200?{a:(i-200?44:-44)-6.8,b:(i-200?44:-44)+6.8,x:i-200?44:-44,hp:0,max:1,face:WZ-3.2}:i>=100?{a:ST[i-100].x-ST[i-100].r,b:ST[i-100].x+ST[i-100].r,x:ST[i-100].x,hp:ST[i-100].hp,max:ST[i-100].max,face:ST[i-100].z-ST[i-100].r-.6}:i<0?{a:-5,b:5,x:0,hp:gate.hp,max:10000,face:WZ-18.2}:(([a,b])=>({a,b,x:(a+b)/2,hp:segs[i].hp,max:1600,face:WZ-3.2}))(sgSpan(segs[i]));
const sgOpen=i=>i>=200?true:i>=100?false:i<0?gate.hp<=0||gate.open:segs[i].hp<=0;
/* بخش‌هایی که پشتشان برج یا برج دیده‌بانی است کنار گذاشته می‌شوند */
const sgList=()=>[...(gate.hp>0?[-1]:[]),...ST.map((t,k)=>k+100).filter(i=>ST[i-100].hp>0&&ST[i-100].kind!=='min'),
  ...sgFallen().map(t=>t.x<0?200:201),...segs.map((q,i)=>i).filter(i=>{const [a,b]=sgSpan(segs[i]);return b-a>3})];
const sgHit=(z,t,d)=>{z.cd=1.2;z.atkAt=performance.now();t.hp-=d;if(t.hp<=0){t.hp=0;refresh();SG.t=0;zombies.forEach(o=>o.sgNext=0);say(t.kind==='min'?'💥 برج دیده‌بانی فرو ریخت!':'💥 برج فرو ریخت!',4)}};
const sgGiant=z=>z.sc>1.5;
function sgCensus(now,list){
  SG.t=now;SG.load={};SG.def={};SG.melee=0;
  for(const z of zombies){if(z.dead)continue;if(!z.hasBowEnemy)SG.melee++;
    if(z.sg!==undefined&&z.position.z<WZ-2.4)SG.load[z.sg]=(SG.load[z.sg]||0)+(sgGiant(z)?3:1)}
  const men=[{x:P.x,z:P.z},...(isOnlineRoom()?Object.values(remotePlayers):[]),...allies.filter(a=>a.visible&&!a.dead).map(a=>a.position)];
  for(const i of list){const x=sgQ(i).x;SG.def[i]=men.filter(m=>Math.hypot(m.x-x,m.z-WZ)<18).length}
}
function sgPlan(z,now){
  if(z.sg!==undefined&&now<z.sgNext&&(!SG.anyOpen||sgOpen(z.sg)))return;
  z.sgNext=now+1.2+Math.random()*.8;
  const all=sgList(),open=all.filter(sgOpen),p=z.position;
  const kind=i=>i<0?'gate':i>=100?(ST[i-100].kind==='gh'?'gate':'tw'):'wall';
  if(!z.grp||!all.some(i=>kind(i)===z.grp)){
    const count=g=>zombies.filter(o=>o!==z&&!o.dead&&o.grp===g&&!!o.hasBowEnemy===!!z.hasBowEnemy).length;
    z.grp=['wall','tw','gate'].filter(g=>all.some(i=>kind(i)===g)).sort((a,b)=>count(a)-count(b))[0]}
  const mine=all.filter(i=>kind(i)===z.grp&&!(z.ban===i&&now<z.banT));
  const list=open.length?open:mine.length?mine:all.length?all:[-1];
  let best,bs=1e9;
  for(const i of list){const q=sgQ(i);
    const s=Math.hypot(q.x-p.x,q.face-p.z)*.2+(sgOpen(i)?0:q.hp/q.max*(i<0?45:20)-(q.hp<q.max?22:0))
      +(SG.def[i]||0)*4+(SG.load[i]||0)*5-(z.sg===i?12:0)+(z.ban===i&&now<z.banT?1000:0);
    if(s<bs){bs=s;best=i}}
  if(best!==z.sg){z.sg=best;z.sx=(Math.random()-.5)*Math.min(8,sgQ(best).b-sgQ(best).a-2);z.fails=0}
}
function sgOutside(z,dt){
  const p=z.position,now=performance.now()/1000;
  if(isOnlineRoom()&&!isRoomOwner())return; /* فقط میزبان: جلوگیری از آسیب تکراری */
  if(now-SG.t>.5){sgCensus(now,sgList());SG.anyOpen=sgList().some(sgOpen)}
  sgPlan(z,now);
  const i=z.sg,q=sgQ(i),open=sgOpen(i),support=!open&&z.hasBowEnemy;
  let tx=q.x+(open?0:z.sx),tz=open?WZ+4:q.face;
  if(open&&Math.abs(p.x-q.x)>(q.b-q.a)/2-.8)tz=q.face-3;
  if(support)tz=q.face-12;
  /* برج دیده‌بانی پشت شکاف راه را بسته است */
  /* دور زدن برج‌های دروازه */
  if(p.z<WZ-19){if(i<0?Math.abs(p.x)>4:Math.abs(p.x-q.x)>4){tz=WZ-21;if(i<0)tx=0}}
  else if(i>=0&&Math.abs(p.x)<10.6&&p.z<WZ-2.4){tx=p.x;tz=WZ-21}
  for(const t of ST)if(t.kind==='min'&&t.hp>0&&t.z<WZ&&p.z<WZ-2.4&&p.z>t.z-7&&Math.min(p.x,tx)<t.x+4.9&&Math.max(p.x,tx)>t.x-4.9){
    if(p.z>t.z-5.4)tx=t.x+(p.x<t.x?-5.8:5.8);tz=t.z-6.5}
  z.cd-=dt;
  if(!open&&!support&&p.z>q.face-1.6&&p.x>q.a&&p.x<q.b){
    z.rotation.y=0;
    if(z.cd<=0){z.cd=1.2;z.atkAt=performance.now();const d=z.dmg*z.sc*(sgGiant(z)?2:.6)*(i<0?2:1);
      if(i>=100){sgHit(z,ST[i-100],d);return}
      if(i<0)gate.hp-=d;else segs[i].hp-=d;
      if(sgQ(i).hp<=0){refresh();SG.t=0;zombies.forEach(o=>o.sgNext=0);say(i<0?'💥 دروازه شکست!':'💥 بخشی از دیوار فرو ریخت!',4)}}
    return;
  }
  const dx=tx-p.x,dz=tz-p.z,l=Math.hypot(dx,dz);if(l<.5)return;
  if(z.dodge>0)z.dodge-=dt;
  const a=Math.atan2(dx,dz)+(z.dodge>0?z.side*1.4:0),v=z.spd*dt,ox=p.x,oz=p.z;
  z.rotation.y=a;move(p,Math.sin(a)*v,Math.cos(a)*v,.3,p.y);
  z.legs[0].rotation.x=Math.sin(z.t)*.5;z.legs[1].rotation.x=-z.legs[0].rotation.x;
  z.stk=Math.hypot(p.x-ox,p.z-oz)<v*.25?(z.stk||0)+dt:0;
  if(z.stk>.6){z.stk=0;z.side=z.side>0?-1:1;z.dodge=.9;if(++z.fails>=4){z.ban=i;z.banT=now+8;z.sgNext=0;z.fails=0}}
}
function siege(z,dt){
  const p=z.position,up=py>6&&!mountedDragon,gh=Math.abs(p.x)<11.5,face=gh?WZ-18.2:WZ-3.2;
  const go=(x,zz)=>{const dx=x-p.x,dz=zz-p.z,l=Math.hypot(dx,dz)||1;z.rotation.y=Math.atan2(dx,dz);move(p,dx/l*z.spd*dt,dz/l*z.spd*dt,.3,p.y);
    z.legs[0].rotation.x=Math.sin(z.t)*.5;z.legs[1].rotation.x=-z.legs[0].rotation.x};
  const hit=()=>{z.cd-=dt;if(z.cd<=0&&Math.hypot(P.x-p.x,P.z-p.z)<1.5*z.sc&&Math.abs(py-p.y)<2){z.cd=1.2;z.atkAt=performance.now();takeDmg(guarded(z.dmg))}};
  if(p.z<WZ-2.4||z.climbing){
    if(Math.abs(p.x)<4.5&&gate.open&&p.y<1){p.z+=z.spd*dt;return true}
    if(!z.climbing&&Math.abs(p.x)<4.7&&p.z>GZ+.5&&p.y<1){p.z+=z.spd*dt;return true}
    if(z.climbing){p.y+=2.2*dt;if(p.y>=H+1.4){p.z+=z.spd*dt;if(p.z>WZ){z.climbing=false;p.y=H}}return true}
    sgOutside(z,dt);return true;
  }
  /* عبور کامل از شکاف دیوار */
  const mt=p.y<1&&p.z>WZ-2.6&&p.z<WZ+3&&ST.find(t=>t.kind==='min'&&t.hp>0&&t.z>WZ&&Math.abs(p.x-t.x)<4.9);
  if(mt&&p.z>WZ+1){z.rotation.y=0;z.cd-=dt;if(!z.hasBowEnemy&&z.cd<=0&&(!isOnlineRoom()||isRoomOwner()))sgHit(z,mt,z.dmg*z.sc*(z.sc>1.5?2:.6));return true}
  if(p.y<1&&p.z<WZ+3&&sgGap(p.x)){z.rotation.y=0;move(p,0,z.spd*dt,.3,p.y);return true}
  if(p.y>6&&p.z<-96){if(up)go(P.x,P.z);else{p.z+=z.spd*dt;return true}p.y=castleFloor(p.x,p.z,p.y)||p.y;hit();return true}
  if(up&&p.z<-70){const k=P.x<0?-1:1,[tx,tz]=stairPoint(p,k,true);go(tx,tz);p.y=castleFloor(p.x,p.z,p.y);if(p.y>H-.2)p.z=WZ+2;
    hit();return true}
  return false;
}
/* رابط، سربازها و همگام‌سازی */
const GSWORD={n:'نگهبان سرباز',hp:120,dmg:2,rate:.9,ar:.3,post:false};
/* لباس و زره هر دسته + چهره‌ی متفاوت برای هر سرباز */
let LOOK_SEED=Math.random()*1000;
function dress(g,t){const b=(w,h,d,c,x,y,z)=>box(w,h,d,c,x,y,z,g),C=(a,h,c,y)=>cyl(0,a,h,c,0,y,0,8,g);
  /* در بازی آنلاین بذر ثابت است تا همه یک چهره ببینند */
  let n=troops().length*7+t*13+LOOK_SEED;
  const rnd=()=>{const v=Math.sin(++n*12.9898)*43758.5453;return v-Math.floor(v)},pick=a=>a[rnd()*a.length|0];
  const iron=0x9ca3af,dark=0x4b5563,gold=0xd4af37,leather=0x6b4226;
  let age=pick(['young','young','mid','mid','old']),hc=age==='old'?pick([0xd1d5db,0x9ca3af,0xf3f4f6]):pick([0x1c120a,0x2b1b10,0x5a3418,0x8a5a2b]);
  let skin=pick([0xd9a47c,0xc68b62,0xe8bd99,0xa9714b]),helmet=rnd()<.6,long=rnd()<.3,bald=!long&&rnd()<(age==='old'?.5:.12);
  let face=age==='young'?pick(['none','none','mustache','goatee']):pick(['none','mustache','beard','beard','goatee']);
  const rank=t===0||t===1||t===3||t>=10;
  if(rank){const L=[['young','none','short'],['mid','short','short'],['old','long','long'],['young','none','long'],['mid','long','short'],['old','short','bald'],['young','short','short'],['mid','long','long'],['old','long','short'],['young','mustache','long']];
    const [a,f,h]=L[(troops().filter(q=>q.kind===(t>=10?t-5:t)).length+t*3+Math.floor(LOOK_SEED))%L.length];
    if(t===3){const p=troops().filter(q=>q.kind===3).length%7;face=['long','short','long','none','short','long','long'][p]}else face=f;age=a;long=h==='long';bald=t!==3&&h==='bald';
    hc=a==='old'?pick([0xd1d5db,0x9ca3af,0xf3f4f6]):pick([0x1c120a,0x2b1b10,0x5a3418,0x8a5a2b]);
    if(t===3){const p=troops().filter(q=>q.kind===3).length%7;age=['mid','young','old','young','mid','mid','old'][p];hc=p===6?0xffffff:p===2?0x9ca3af:0x1c120a;long=p!==1;bald=false}}
  for(const m of g.children){if(Math.abs(m.position.y-1.86)<.01)m.material=M(skin);
    if(Math.abs(m.position.y-2.11)<.01){m.material=M(hc);m.visible=!helmet&&!bald}}
  for(const a of g.arms)a.children[1].material=M(skin);
  if(long&&!(helmet&&t===2)){b(.46,.5,.08,hc,0,1.82,-.23);for(const x of[-.23,.23])b(.06,.4,.22,hc,x,1.86,-.08)}
  if(face==='mustache'||face==='goatee'){b(.22,.05,.04,hc,0,1.78,.22);for(const x of[-.11,.11])b(.04,.08,.04,hc,x,1.75,.22)}
  if(face==='short'||face==='long'){b(.38,.11,.06,hc,0,1.69,.21);b(.22,.05,.04,hc,0,1.79,.23)}
  if(face==='long'){const z=t===3?.28:.25;b(.34,.2,.08,hc,0,1.56,z);b(.24,.18,.07,hc,0,1.38,z);b(.12,.12,.06,hc,0,1.24,z)}
  if(rank&&long)for(const x of[-.255,.255])b(.08,.46,.16,hc,x,1.74,.02);
  if(rank&&!long&&!bald)for(const x of[-.215,.215])b(.02,.14,.14,hc,x,1.98,.06);
  if(face==='goatee')b(.11,.13,.05,hc,0,1.66,.22);
  if(face==='beard'){b(.4,.14,.07,hc,0,1.68,.2);b(.26,age==='old'?.24:.12,.07,hc,0,1.57,.2);b(.22,.05,.04,hc,0,1.79,.22)}
  if(age==='old'){for(const y of[1.99,2.03])b(.24,.012,.01,0x8a5a44,0,y,.206);if(!rank)g.scale.setScalar(.96)}
  b(.66,.1,.38,leather,0,.93,0);
  const pads=c=>{for(const x of[-.43,.43])b(.3,.16,.36,c,x,1.64,0)};
  const cap=c=>{b(.48,.18,.46,c,0,2.13,0)};
  if(t===0){b(.66,.46,.38,iron,0,1.38,0);pads(dark);if(helmet){cap(iron);b(.05,.18,.03,iron,0,1.96,.23)}}
  if(t===1){b(.68,.6,.4,dark,0,1.33,0);pads(gold);if(helmet){cap(iron);for(const x of[-.23,.23])b(.05,.34,.4,iron,x,1.9,0);b(.08,.12,.4,0x1e3a8a,0,2.27,0)}}
  if(t===2){b(.66,.5,.38,leather,0,1.34,0);if(helmet)C(.36,.45,0x14532d,2.28)}
  if(t===3){b(.88,.36,.46,gold,0,1.46,0);for(const x of[-.21,.21])b(.38,.24,.04,0xe6c34a,x,1.48,.24);b(.6,.28,.4,gold,0,1.15,0);b(.3,.14,.3,skin,0,1.68,0);
    g.arms.forEach((a,i)=>{a.position.x=i?.58:-.58;const A=(w,h,d,c,y)=>box(w,h,d,c,0,y,0,a);A(.42,.22,.4,gold,-.02);A(.36,.3,.36,skin,-.25);A(.27,.14,.28,skin,-.45);A(.31,.2,.31,leather,-.6);A(.25,.2,.25,skin,-.78)});
    for(const l of g.legs){box(.3,.46,.32,0x222233,0,-.23,0,l);box(.27,.24,.3,leather,0,-.76,.01,l)}
    }
  if(t===4){b(.66,.42,.38,leather,0,1.38,0);if(helmet)cap(leather)}
  if(t===5){b(.66,.6,.38,dark,0,1.3,0);pads(iron);if(helmet){C(.32,.36,iron,2.3);b(.08,.2,.08,0xdc2626,0,2.55,0)}}
  if(t===2||t===4){b(.2,.6,.16,leather,.18,1.4,-.28);for(const x of[.12,.18,.24])b(.03,.25,.03,0xfacc15,x,1.8,-.28)}}
const troops=()=>allies.filter(a=>a.troop);
/* نام پلیرها: درشت و با دورخط */
function playerTag(g,t,fg){const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');
  x.font='900 88px Vazirmatn,Tahoma';x.textAlign='center';x.textBaseline='middle';x.direction='rtl';x.lineJoin='round';x.lineWidth=16;x.strokeStyle='#000';x.strokeText(t,256,66,490);x.fillStyle=fg;x.fillText(t,256,66,490);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true}));s.scale.set(3.4,.85,1);s.position.y=2.9;g.add(s)}
/* جزئیات زره و لباس هر دسته */
function adorn(g,k){const n=troops().filter(a=>a.kind===k).length,arm=g.arms[1];
  const iron=0x9ca3af,steel=0xd1d5db,dark=0x374151,gold=0xd4af37,wood=0x6b4226,boot=0x3b2314,red=0x991b1b,blue=0x1d4ed8;
  const o=k===7?.55:0,b=(w,h,d,c,x,y,z,p=g)=>box(w,h,d,c,x,y+(p===g?o:0),z,p),cone=(r,h,c,y,z=0)=>cyl(0,r,h,c,0,y+o,z,8,g);
  const wide=k===3?.31:.25;
  for(const l of g.legs){b(wide,.24,.31,k===9?iron:boot,0,-.8,.02,l);b(wide,.06,.29,k===9?gold:wood,0,-.66,0,l)}
  if(k!==3)for(const a of g.arms)b(.25,.22,.27,k===9?steel:wood,0,-.56,0,a);
  b(.13,.11,.04,gold,0,.93,k===3?.25:.21);
  const quiver=()=>{b(.18,.62,.18,wood,.2,1.42,-.34);b(.2,.06,.2,gold,.2,1.7,-.34);for(const x of[.14,.2,.26]){b(.025,.28,.025,0xfde68a,x,1.85,-.34);b(.07,.09,.02,red,x,1.99,-.34)}};
  if(k===0){b(.36,.62,.04,red,0,1.14,.23);b(.12,.12,.02,gold,0,1.38,.26);b(.5,.1,.46,iron,0,1.66,0);b(.08,.6,.12,boot,-.36,.72,-.08);b(.16,.05,.14,gold,-.36,1.03,-.08)}
  if(k===1){for(const y of[1.18,1.34,1.5])b(.7,.035,.42,iron,0,y,0);b(.76,.07,.12,gold,-.25,1.6,.36);b(.76,.07,.12,gold,-.25,.7,.36);for(const x of[-.57,.07])b(.07,.95,.12,gold,x,1.15,.36);cone(.09,.16,gold,1.15,.5)}
  if(k===2||k===4){quiver();b(.52,.08,.48,0x14532d,0,2.1,-.02);b(.5,.34,.1,0x14532d,0,1.92,-.26);b(.1,.7,.04,boot,0,1.34,.22);b(.62,.3,.38,0x166534,0,.77,0)}
  if(k===5){b(.62,.28,.38,0x3f6212,0,.77,0);b(.1,.22,.1,red,0,-.78,1.66,g.ws);b(.34,.34,.06,wood,-.3,1.25,-.28);b(.1,.1,.03,gold,-.3,1.25,-.32)}
  if(k===6){b(.08,.7,.04,boot,0,1.34,.22);for(const x of[-.22,0,.22]){b(.12,.17,.1,0x78350f,x,.86,.24);b(.05,.07,.05,0xfde047,x,.98,.24)}b(.4,.2,.06,dark,0,1.7,.22)}
  if(k===8){quiver();b(.7,.8,.08,wood,-.1,1.25,-.42);b(.1,.8,.02,red,-.1,1.25,-.47);b(.52,.06,.5,iron,0,2.06,0)}
  if(k===3){const h=n%7;for(const a of g.arms){b(.33,.05,.33,gold,0,-.14,0,a);b(.33,.1,.33,gold,0,-.66,0,a)}
    for(const x of[-.2,0,.2])b(.16,.34,.05,x?gold:red,x,.76,.23);
    if(h===0){/* رستم: ببر بیان، کلاه‌خود سر پلنگ و گرز گاوسر */
      b(.92,1.2,.07,0xd97706,0,1.08,-.28);for(const y of[.7,.95,1.2,1.45])for(const x of[-.24,.24])b(.34,.07,.02,0x1c1917,x,y,-.325);
      b(.52,.24,.5,0xd97706,0,2.18,-.02);b(.3,.1,.12,0xfef3c7,0,2.16,.27);for(const x of[-.17,.17]){b(.12,.14,.1,0xd97706,x,2.36,0);b(.05,.05,.02,0x1c1917,x,2.22,.245);b(.04,.1,.04,steel,x*.6,2.08,.32);cyl(0,.07,.34,0xf5f5dc,x*1.7,2.42,-.05,6,g)}
      for(const x of[-.1,.1])b(.13,.36,.07,0x3f2e21,x,1.36,.28);
      arm.remove(g.ws);const q=new THREE.Group();b(.09,.09,1.1,wood,0,-.78,.4,q);b(.36,.36,.34,iron,0,-.78,1.05,q);for(const x of[-.24,.24]){b(.14,.08,.08,steel,x,-.68,1.05,q);b(.06,.2,.06,steel,x*1.2,-.56,1.05,q)}b(.18,.14,.2,dark,0,-.78,1.3,q);arm.add(q);g.ws=q}
    if(h===1){/* آرش: کمانگیر با سربند، کمان و ترکش */
      quiver();b(.48,.09,.46,blue,0,2.05,0);for(const x of[-.08,.08])b(.07,.42,.03,blue,x,1.85,-.27);b(.88,1.05,.05,0x0e7490,0,1.08,-.27);
      b(.07,1.15,.07,wood,-.3,1.35,-.4);for(const y of[.74,1.96])b(.07,.2,.07,gold,-.24,y,-.4);b(.015,1.25,.015,steel,-.19,1.35,-.4);b(.12,.8,.04,boot,0,1.42,.26)}
    if(h===2){/* گشتاسب: تاج کیانی و ردای شاهی */
      b(.5,.14,.48,gold,0,2.15,0);for(const x of[-.18,0,.18])b(.1,x?.14:.22,.06,gold,x,x?2.28:2.32,.21);cyl(.13,.2,.16,0x6b21a8,0,2.29,0,10,g);b(.09,.09,.09,0xdc2626,0,2.44,0);
      b(.96,1.3,.06,0x6b21a8,0,1.03,-.28);b(.96,.09,.07,gold,0,.4,-.28);b(.6,.1,.5,gold,0,1.68,0);b(.14,.14,.03,0x0ea5e9,0,1.5,.28)}
    if(h===3){/* سهراب: جوان، سپید و سرخ، مهره‌ی یادگار بر بازو */
      b(.48,.09,.46,gold,0,2.07,0);b(.09,.3,.05,red,0,2.24,-.24);b(.86,.4,.05,0xf8fafc,0,1.42,.262);b(.12,.8,.03,red,0,1.3,.29);b(.9,1.05,.05,0xb91c1c,0,1.08,-.27);b(.12,.12,.12,0x0ea5e9,.19,-.14,0,arm)}
    if(h===4){/* اسفندیار: رویین‌تن با زره برنجین و سپر */
      const br=0xb45309;b(.92,.46,.5,br,0,1.44,0);for(const x of[-.22,.22])b(.3,.26,.04,gold,x,1.48,.27);b(.52,.2,.5,br,0,2.15,0);b(.1,.28,.4,red,0,2.38,-.04);cyl(.42,.42,.08,br,-.1,1.35,-.4,14,g).rotation.x=Math.PI/2;b(.14,.14,.06,gold,-.1,1.35,-.47)}
    if(h===5){/* کاوه‌ی آهنگر: پیشبند چرمی، پتک و درفش کاویانی */
      b(.62,.95,.05,0x78350f,0,1,.27);b(.5,.09,.48,red,0,2.06,0);b(.07,2.3,.07,wood,.3,2,-.38);b(.75,.6,.04,0x7e22ce,.3,2.85,-.42);for(const [x,y,c] of[[.12,3,gold],[.48,3,red],[.12,2.7,red],[.48,2.7,gold]])b(.3,.24,.05,c,x,y,-.42);b(.14,.14,.14,gold,.3,3.22,-.38);
      arm.remove(g.ws);const q=new THREE.Group();b(.1,.1,.9,wood,0,-.78,.3,q);b(.5,.3,.3,dark,0,-.78,.8,q);arm.add(q);g.ws=q}
    if(h===6){/* زال: سپیدمو با پر سیمرغ */
      b(.48,.09,.46,gold,0,2.07,0);for(const [x,c] of[[-.07,0xf97316],[0,0xfacc15],[.07,0x0ea5e9]])b(.05,.5,.03,c,x,2.38,-.2);b(.94,1.2,.05,0xf1f5f9,0,1.08,-.28);b(.94,.08,.06,0xf97316,0,.52,-.28)}}
  if(k!==3&&k!==7){const v=n%3,col=[0x7f1d1d,0x1e3a8a,0x14532d,0,0x9a3412,0x3f6212,0xc2410c,0,0x334155,0x1d4ed8][k];
    if(v===1)b(.64,.95,.04,col,0,1.13,-.235);
    if(v===2){b(.46,.1,.44,[0xfacc15,0xf8fafc,0xdc2626][n%9/3|0],0,1.67,0);b(.34,.12,.4,dark,.43,1.73,0)}
    if(v===0)b(.07,.22,.12,col||red,0,2.36,-.05)}
  if(k===7){const sas=n%2===1,saddle=sas?0x7f1d1d:blue;if((n>>1)%2===0){arm.remove(g.ws);const q=new THREE.Group();b(.07,.07,3,wood,0,-.78,.8,q);b(.13,.13,.34,steel,0,-.78,2.42,q);b(.03,.3,.4,sas?0x7e22ce:red,0,-.62,2.05,q);arm.add(q);g.ws=q}else{b(.1,.7,.08,dark,-.34,.85,-.15)}
    for(const x of[-.37,.37]){b(.04,.55,1.5,saddle,x,.38,0);b(.05,.07,1.52,gold,x,.12,0)}
    b(.4,.45,.1,saddle,0,.9,1.04);b(.4,.14,.5,sas?iron:steel,0,1.5,1.12);
    if(sas){/* اسواران ساسانی: زره پولکی، زره‌بافت صورت، گوی ابریشمی */
      for(const y of[.14,.3,.46])for(const x of[-.4,.4])b(.02,.05,1.5,gold,x,y,0);for(const y of[1.2,1.36,1.52])b(.68,.04,.4,iron,0,y,0);
      b(.5,.16,.48,gold,0,2.13,0);cone(.24,.3,iron,2.35);b(.17,.17,.17,0x7e22ce,0,2.6,0);b(.5,.22,.08,iron,0,1.9,-.26);for(const x of[-.25,.25])b(.06,.22,.3,iron,x,1.88,-.05);
      for(const x of[-.12,.12])b(.06,.4,.04,0x7e22ce,x,1.95,-.34);b(.14,.5,.22,wood,.46,.68,-.35)}
    else{/* اروپایی: کلاه سالت، پر، نشان روی زین‌پوش */
      b(.52,.2,.5,steel,0,2.14,0);b(.4,.08,.2,steel,0,2.06,-.3);b(.08,.3,.36,red,0,2.38,-.04);b(.7,.45,.42,steel,0,1.38,0);
      for(const x of[-.4,.4]){b(.02,.34,.09,gold,x,.42,0);b(.02,.09,.34,gold,x,.46,0)}}}
  if(k===9){/* شوالیه‌ی قرن ۱۵ و ۱۶: زره صفحه‌ای کامل و نقاب بالازده */
    b(.5,.14,.48,steel,0,1.66,0);b(.5,.2,.5,steel,0,2.16,0);b(.46,.09,.14,dark,0,2.16,.27);for(const x of[-.11,.11])b(.14,.022,.02,0x0b0b0b,x,2.16,.345);
    for(const x of[-.245,.245])b(.05,.3,.3,steel,x,1.88,-.02);b(.06,.1,.46,steel,0,2.3,0);b(.1,.26,.2,red,0,2.5,-.18);
    for(const x of[-.47,.47])for(const y of[1.55,1.72])b(.3,.05,.42,steel,x,y,0);for(const y of[.9,.79])b(.7,.09,.44,steel,0,y,0);
    for(const l of g.legs){b(.3,.14,.34,steel,0,-.45,.02,l);b(.24,.09,.14,iron,0,-.86,.2,l)}
    for(const a of g.arms){b(.27,.12,.29,steel,0,-.36,0,a);b(.26,.16,.26,iron,0,-.78,0,a)}
    b(.1,.45,.03,gold,0,1.34,.26);b(.32,.1,.03,gold,0,1.42,.262)}}
/* ابزار و لباس نیروهای جدید */
function equip(g,k){const iron=0x9ca3af,wood=0x6b4226,gold=0xd4af37;
  const b=(w,h,d,c,x,y,z,p=g)=>box(w,h,d,c,x,y,z,p),arm=g.arms[1];
  const tool=()=>{const q=new THREE.Group();arm.remove(g.ws);arm.add(q);g.ws=q;return q};
  const cap=c=>b(.48,.18,.46,c,0,2.13,0);
  if(k===5){const q=tool();b(.06,.06,2.4,wood,0,-.78,.55,q);b(.12,.12,.3,iron,0,-.78,1.9,q);b(.68,.5,.39,0x3f6212,0,1.36,0);cap(0x3f6212)}
  if(k===6){const q=tool();b(.08,.08,.7,wood,0,-.78,.25,q);b(.2,.2,.2,0xf97316,0,-.78,.68,q);b(.12,.12,.14,0xfacc15,0,-.78,.82,q);b(.68,.55,.39,0xc2410c,0,1.34,0);b(.46,.1,.44,0xdc2626,0,2.09,0)}
  if(k===8){arm.remove(g.wb);const q=new THREE.Group();b(.1,.12,.75,wood,0,-.8,.2,q);b(.85,.07,.07,iron,0,-.8,.52,q);b(.03,.03,.7,0xfacc15,0,-.72,.25,q);arm.add(q);g.wb=q;b(.68,.55,.39,0x334155,0,1.34,0);cap(0x334155)}
  if(k===9){b(.72,.66,.44,iron,0,1.31,0);b(.12,.5,.03,0x1d4ed8,0,1.34,.23);for(const x of[-.45,.45])b(.34,.2,.4,iron,x,1.64,0);cap(iron);b(.5,.06,.1,gold,0,2.05,.22);b(.1,.3,.34,0x1d4ed8,0,2.36,0);b(.6,.8,.1,0x1d4ed8,-.45,1.15,.35);b(.12,.6,.12,gold,-.45,1.15,.37);for(const l of g.legs)b(.27,.5,.29,iron,0,-.6,0,l)}
  if(k===7){b(.68,.5,.39,0x92400e,0,1.36,0);cap(0x92400e);
    g.children.forEach(m=>m.position.y+=.55);g.legs.forEach((l,i)=>l.position.x=i?.45:-.45);
    b(.7,.6,1.7,0x7c4a21,0,1.05,0);b(.34,.8,.34,0x7c4a21,0,1.5,.85);b(.36,.36,.65,0x7c4a21,0,1.9,1.1);b(.12,.7,.4,0x1c120a,0,1.65,.68);b(.14,.6,.14,0x1c120a,0,.95,-.93);b(.74,.12,.6,0x991b1b,0,1.38,0);
    g.hoof=[[-.25,.65],[.25,.65],[-.25,-.65],[.25,-.65]].map(([x,z])=>{const q=new THREE.Group();q.position.set(x,.8,z);b(.16,.8,.18,0x5c3317,0,-.4,0,q);g.add(q);return q})}}
/* توانایی ویژه‌ی هر نیرو هنگام ضربه */
function troopHit(a,z){let d=a.dmg||1;const p=a.position,q=z.position;
  if(a.kind===5&&z.rider)d*=2;
  if(a.kind===8&&z.boss)d*=2;
  if(a.kind===7){if(!a.hitAt||Math.hypot(p.x-a.hitAt.x,p.z-a.hitAt.z)>4){d*=2;if(z.sc<1.5){const dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz)||1;move(q,dx/l*1.5,dz/l*1.5,.3,q.y)}}a.hitAt={x:p.x,z:p.z}}
  if(a.kind===6){for(const o of zombies)if(o!==z&&!o.dead&&Math.hypot(o.position.x-q.x,o.position.z-q.z)<3&&Math.abs(o.position.y-q.y)<2){o.hp-=d;o.skin.emissive.set(0xaa3300);if(o.hp<=0){o.dead=.001;kills++;soldierKills++;payCommander(a,o)}}
    const f=new THREE.Mesh(new THREE.SphereGeometry(1.4,10,8),new THREE.MeshBasicMaterial({color:0xf97316,transparent:true,opacity:.55}));f.position.set(q.x,q.y+.8,q.z);scene.add(f);setTimeout(()=>scene.remove(f),250)}
  return d}
setInterval(()=>{for(const a of troops())if(a.hoof){const w=a.legs[0].rotation.x;a.hoof.forEach((h,i)=>h.rotation.x=i%3?-w:w)}},60);
const KINDS=[{n:'سرباز',spd:5.5,i:'⚔️',c:10,hp:90,dmg:2,rate:.9,ar:.2,col:0x7f1d1d,d:'سرباز معمولی'},
  {n:'سپردار',spd:3.8,dmg:1.5,i:'🛡️',c:20,hp:160,ar:.4,col:0x1e3a8a,d:'جان زیاد',sc:1.2},
  {n:'کماندار',spd:6.2,i:'🏹',c:25,hp:55,ar:.1,col:0x166534,d:'از روی دیوار تیر می‌زند',range:45,rate:1.3,post:true},
  {n:'پهلوان',spd:4.5,i:'💪',c:40,hp:220,ar:.3,col:0x581c87,d:'ضربه‌ی سنگین',dmg:4,rate:1.2,sc:2},
  {n:'نگهبان دیوار',i:'🏹',c:0,hp:70,ar:.1,col:0x9a3412,d:'',range:45,rate:1.4,post:true},
  {n:'نیزه‌دار',spd:5,i:'🔱',c:20,hp:100,ar:.2,dmg:2.5,rate:1,reach:2.4},
  {n:'مشعل‌دار',spd:5,i:'🔥',c:30,hp:70,ar:.1,dmg:1.875,rate:2.5,range:12},
  {n:'سوارکار',spd:9,i:'🐎',c:50,hp:160,ar:.25,dmg:3.125,rate:1},
  {n:'کمان‌پولادی‌دار',spd:4.5,i:'🎯',c:45,hp:60,ar:.15,dmg:5,rate:2,range:50,post:true},
  {n:'شوالیه',spd:4,i:'⚜️',c:60,hp:260,ar:.5,dmg:3.75,rate:1}];
const STOCK_MAX=10,REFILL=30000;
let stock=[0,1,2,3,4,5,6,7,8,9].map(()=>({n:STOCK_MAX,at:0}));
function stockOf(k){const q=stock[k],add=Math.floor((Date.now()-q.at)/REFILL);if(q.n<STOCK_MAX&&add>0){q.n=Math.min(STOCK_MAX,q.n+add);q.at+=add*REFILL}return q}
const takeStock=k=>{const q=stockOf(k);if(!q.n)return false;if(q.n===STOCK_MAX)q.at=Date.now();q.n--;return true};
function refund(k){coins+=KINDS[k].c;updateFoodCoinHUD();say('موجودی تمام شده بود؛ سکه‌ات برگشت.',3)}
const stockTxt=k=>{const q=stockOf(k);return ' | موجودی '+fa(q.n)+' از ۱۰'+(q.n<STOCK_MAX?' (بعدی: '+fa(Math.ceil((REFILL-(Date.now()-q.at))/1000))+' ثانیه)':'')};
const hired=()=>troops().filter(a=>a.kind!==4),guards=()=>troops().filter(a=>a.kind===4);
/* تعداد سرباز خودکار: فقط میزبان تصمیم می‌گیرد */
const humans=()=>{if(!isOnlineRoom())return 1;const r=getRooms()[currentRoomCode];return 1+(r?r.members:[]).filter(m=>m.name!==myUsername&&remotePlayers[m.name]).length};
const guardTarget=()=>[0,3,6,8,10][Math.min(4,humans())];
/* ریسپاون: down کشته‌های همین مرحله، lost کشته‌های دائمی */
let down=[],lost=0;
const bury=()=>{for(let i=allies.length-1;i>1;i--){const a=allies[i];if(!a.dead)continue;if(a.troop&&a.kind!==11){down.push(a.kind);(ownQ[a.kind]||(ownQ[a.kind]=[])).push(a.own)}scene.remove(a);allies.splice(i,1)}};
function toBarracks(a){a.position.set(-65+Math.random()*2-1,0,BZ+Math.random()*4-2);a.slot=null;a.walk=true;a.last=a.position.clone()}
const rise=k=>{const n=allies.length;addTroop(k);if(allies[n]){allies[n].own=(ownQ[k]||[]).shift();toBarracks(allies[n])}};
const ownQ={};
function revive(){bury();
  const g=down.filter(k=>k===4).length,h=down.filter(k=>k!==4);down=[];
  const back=Math.round(g/2);lost+=g-back;
  const room=guardTarget()-lost-guards().length;
  for(let i=0;i<Math.min(back,room);i++)rise(4);
  h.slice(0,Math.round(h.length/2)).forEach(rise)}
function addGuards(){if(!CASTLE||(isOnlineRoom()&&!isRoomOwner()))return;bury();
  const live=guards().filter(a=>!a.dead),want=Math.max(0,guardTarget()-lost-down.filter(k=>k===4).length);
  for(let n=live.length;n<want;n++)addTroop(4);
  for(const g of live.slice(want)){scene.remove(g);allies.splice(allies.indexOf(g),1)}}
let guardN=0;
setInterval(()=>{if(!CASTLE||!playing){guardN=0;return}
  if(isOnlineRoom()&&!isRoomOwner()){guardN=0;return}
  const n=guardTarget();if(n!==guardN){guardN=n;addGuards()}},500);
/* هوش دفاعی: هر سرباز یک پست ثابت دارد */
const SLOTS=[];
const post=(g,type,x,dz,y=H)=>SLOTS.push({g,type,x,y,z:WZ+dz});
for(const k of[-1,1]){
  for(const [x,z] of[[41,-9],[47,-9],[40,-5],[48,-5]])post('tw'+k,'tower',k*x,z);
  for(const a of[17,70]){const c=a>43?-7.5:7.5,g='min'+k*a;
    post(g,'min',k*a,a>43?-4.5:4.5,22);post(g,'min',k*a+4,c+(a>43?-4:4))}
  for(const [a,b] of[[11,33],[54,66],[76,96]])for(const x of[a,(a+b)/2,b])post('w'+k+a,'wall',k*x,-.8);
  for(const x of[4,8])post('gh','wall',k*x,-15);
  for(const x of[3,6])post('gate','ground',k*x,8,0);
  for(const x of[28,38])post('back'+k,'ground',k*x,9,0);
}
canShoot=(a,t)=>{const p=a.position,q=t.position,d=Math.hypot(q.x-p.x,q.z-p.z)||1;
  let x=p.x+(q.x-p.x)/d*Math.min(2.2,d/2),z=p.z+(q.z-p.z)/d*Math.min(2.2,d/2);
  if(p.y>.3&&Math.abs(p.z-WZ)<2.5&&q.z<WZ-2.5){x=p.x;z=WZ-3}
  return !wallBlocks(x,p.y+2.2,z,q.x,q.y+1.3,q.z)};
const postOk=s=>s.y===0||Math.abs(castleFloor(s.x,s.z,s.y)-s.y)<.6;
function pickPost(a){
  const used=allies.filter(o=>o!==a&&!o.dead&&o.visible&&o.slot).map(o=>o.slot);
  let best=null,score=1e9;
  for(const s of SLOTS){
    if((a.reserve&&s.y===0)||(a.onlyGround&&s.y>0)||!postOk(s)||(a.walk&&s.type==='min')||(!a.post&&s.type==='min'))continue;
    const n=used.filter(u=>u.g===s.g).length/SLOTS.filter(u=>u.g===s.g).length;
    const v=10*used.filter(u=>u===s).length+n+(s.type==='ground'?(a.post?2:.4):0)+(a.post&&s.y<H?1:0)+Math.hypot(s.x-a.position.x,s.z-a.position.z)*.001;
    if(v<score){score=v;best=s}
  }
  return best;
}
/* تمرین: تیراندازی، مبارزه‌ی دونفره، مبارزه با حریف چوبی، نرمش */
function drill(a,dt){
  const p=a.position,L=allies.filter(o=>o.train>0&&!o.dead),i=Math.max(0,L.indexOf(a)),now=performance.now()/1000,t=now+i*.4;
  const pair=i>>1,side=i%2?1:-1;let m=(pair+Math.floor(now/8))%4;
  if(m===1&&!L[i^1])m=2;
  let x,z,face;
  if(m===0){x=-79+(i%5)*2.6;z=-74;face=Math.PI}
  else if(m===1){x=-76+(pair%3)*5+side*.8;z=-68;face=-side*Math.PI/2}
  else if(m===2){x=-67.6+(i>>2)*1.2;z=i%2?-70.5:-77.5;face=-Math.PI/2}
  else{x=-79+(i%6)*2.4;z=-63.8;face=Math.PI}
  const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz),walk=d>.3;
  if(walk){const k=Math.min(1,4*dt/d);p.x+=dx*k;p.z+=dz*k;face=Math.atan2(dx,dz)}
  p.y=0;a.rotation.y=face;
  const hit=Math.max(0,Math.sin(t*6));
  let arm=Math.sin(t*5)*.3;
  if(!walk){
    if(m===0)arm=-1.5;
    else if(m===3)arm=-1.5-Math.sin(t*3)*1.4;
    else{arm=-.4-hit*1.6;if(m===1)p.x=x-side*hit*.25}
  }
  a.idle=arm;a.arms[0].rotation.x=arm;
  a.legs[0].rotation.x=walk?Math.sin(t*9)*.6:m===3?Math.sin(t*3)*.3:0;a.legs[1].rotation.x=-a.legs[0].rotation.x;
  if(!a.ar)a.ar=box(.05,.05,.7,0xfacc15,0,1.3,0,a);
  a.ar.visible=m===0&&!walk;a.ar.position.z=.5+(t*1.3%1)*5;
  a.slot=null;a.walk=true;(a.last||(a.last=p.clone())).copy(p);
}
function tactics(a,dt){
  const p=a.position,live=zombies.filter(z=>!z.dead);
  const breach=live.some(z=>z.position.z>WZ+2.5&&z.position.y<3&&Math.abs(z.position.x)<100);
  const broken=gate.hp<=0||gate.open||segs.some(q=>q.hp<=0);
  const s=a.slot;if(!s||s.type==='min'||breach||a.cmd)return;
  const free=o=>o!==s&&postOk(o)&&o.type!=='min'&&!allies.some(u=>u!==a&&!u.dead&&u.slot===o);
  /* اگر دشمن را نمی‌تواند بزند، به نزدیک‌ترین جای دیددار می‌رود */
  a.chk=(a.chk||0)-dt;
  if(a.post&&!a.nudge&&a.chk<=0){a.chk=1.5+Math.random();
    let t=null,d=a.range+25;for(const z of live){const l=Math.hypot(z.position.x-p.x,z.position.z-p.z);if(l<d){d=l;t=z}}
    const ok=o=>Math.hypot(t.position.x-o.x,t.position.z-o.z)<a.range&&canShoot({position:o},t);
    if(t&&!ok(p)){let n=null,m=60;for(const o of SLOTS){const l=Math.hypot(o.x-p.x,o.z-p.z);if(o.y>0&&l<m&&free(o)&&ok(o)){m=l;n=o}}
      if(n){a.slot=n;a.off=0;a.swapT=30}}}
  /* تعویض پست با هم‌رده‌ها */
  a.swapT=(a.swapT??20+Math.random()*25)-dt;
  if(a.swapT<=0){a.swapT=25+Math.random()*25;
    const c=allies.filter(o=>o!==a&&o.troop&&!o.dead&&!(o.train>0)&&o.post===a.post&&o.slot&&o.slot.y===s.y&&o.slot.type!=='min'&&Math.sign(o.slot.x)===Math.sign(s.x)&&Math.abs(o.slot.x-s.x)<60);
    const o=c[Math.floor(Math.random()*c.length)];
    if(o){a.slot=o.slot;o.slot=s;o.swapT=a.swapT}}
}
/* حرکت دست‌ها: ضربه‌ی شمشیر، هدف‌گیری و مشت دشمن */
function fxArms(){
  const now=performance.now();
  const swing=(m,u,k)=>{const r=m.arms[1],e=Math.min(1,u*1.3);
    if(k===0){r.rotation.x=-2.9+e*2.6}
    else if(k===1){r.rotation.x=-1.5;r.rotation.z=1.3-e*2.3}
    else if(k===2){r.rotation.x=-2.5+e*2;r.rotation.z=1-e*1.6}
    else{r.rotation.x=-1.55;r.position.z=Math.sin(u*Math.PI)*.45}};
  const rest=m=>{const r=m.arms[1];r.rotation.z=0;r.position.z=0};
  for(const a of allies){if(a.dead||!a.arms||!a.ws)continue;rest(a);
    if(a.train>0)continue;
    if(a.post){if(a.aimAt&&now-a.aimAt<900){a.arms[1].rotation.x=-1.57;a.arms[0].rotation.x=-1.45;a.arms[0].rotation.z=.45}else a.arms[0].rotation.z=0}
    else{a.arms[0].rotation.z=0;const u=(now-(a.atkAt||-1e9))/420;if(u<1)swing(a,u,a.atkK||0)}}
  rest(me);
  if(P.swing>0&&armed&&weapon==='sword')swing(me,1-P.swing,P.k);
  for(const z of zombies){if(z.dead||!z.arms)continue;
    const u=(now-(z.atkAt||-1e9))/450,hit=u<1,r=z.arms[1];
    if(z.hasBowEnemy&&Math.hypot(P.x-z.position.x,P.z-z.position.z)<30)z.arms[0].rotation.x=-1.55;
    if(hit){
      if(!z.fist){z.fist=box(.34,.32,.34,0xe7e0c9,0,-.82,0,r);z.base=r.rotation.x}
      z.fist.visible=true;r.rotation.x=z.base-(z.base+1.6)*Math.sin(u*Math.PI);r.position.z=Math.sin(u*Math.PI)*.4}
    else if(z.fist&&z.fist.visible){z.fist.visible=false;r.rotation.x=z.base;r.position.z=0}}
}
/* فرماندهی سربازها */
const CMD={},meName=()=>isOnlineRoom()?myUsername:'me',PCOL=['#22c55e','#3b82f6','#f59e0b','#ec4899','#a855f7','#06b6d4'];
function cmdPlayers(){const l=[{n:meName(),x:P.x,y:py,z:P.z}];
  if(isOnlineRoom())for(const [u,r] of Object.entries(remotePlayers))if(u!==myUsername&&Date.now()-r.lastSeen<8000)l.push({n:u,x:r.x,y:r.y,z:r.z});
  return l.sort((a,b)=>a.n<b.n?-1:1)}
/* خریده‌شده‌ها مال خریدار؛ نگهبان‌های رایگان و سربازهای بازیکنِ خارج‌شده نوبتی تقسیم می‌شوند */
function markReserve(){const all=guards(),set=new Set(all.filter(a=>!a.onlyGround).slice(0,Math.round(all.length*.2)));
  for(const a of troops()){const r=set.has(a);if(r!==!!a.reserve){a.reserve=r;a.slot=null;a.path=null;if(r)a.train=0}}}
function ownerOf(a){if(a.reserve)return null;const names=cmdPlayers().map(q=>q.n);return names[troops().filter(t=>!t.reserve).indexOf(a)%names.length]}
function orderTarget(a,c,foe){
  const n=troops().indexOf(a);
  let x=(n%2?1:-1)*(2+(n%6)),y=0,z=WZ+5+(n%4)*1.4,stop=.6;
  const own=ownerOf(a),q=c.m==='follow'?cmdPlayers().find(v=>v.n===own):c.m==='go'?{x:c.x,z:c.z,y:castleFloor(c.x,c.z,H)}:null;
  if(q){const i=troops().filter(t=>!t.reserve&&ownerOf(t)===own).indexOf(a),an=i*2.4;x=q.x;y=q.y;z=q.z;
    for(let r=1.6+.9*Math.sqrt(i);r>.3;r-=.5){const nx=q.x+Math.cos(an)*r,nz=q.z+Math.sin(an)*r,ny=castleFloor(nx,nz,q.y);
      if(Math.abs(ny-q.y)<1.3&&free(nx,nz,.3,ny+.9)){x=nx;z=nz;y=ny;break}}}
  const f=foe&&foe.position;
  if(!a.post&&f&&y===0&&f.y<2&&f.z>WZ+2.5&&Math.hypot(f.x-x,f.z-z)<10){x=f.x;z=f.z;stop=1.4}
  return [x,y,z,stop]}
const fine=matchMedia('(pointer:fine)').matches,FONT='font:13px Vazirmatn,sans-serif;color:#fff;direction:rtl;';
const mkEl=(tag,css,parent,text='')=>{const e=document.createElement(tag);e.style.cssText=css;e.textContent=text;parent.appendChild(e);
  ['pointerdown','touchstart','mousedown'].forEach(n=>e.addEventListener(n,v=>v.stopPropagation()));return e};
const GRP=[['همه‌ی سربازها',['s','a']],['سربازها ⚔️',['s']],['کماندارها 🏹',['a']]];let grp=0;
const round='position:absolute;width:92px;height:92px;border-radius:50%;border:2px solid #fde68a;background:#111c33f2;cursor:pointer;'+FONT;
const fab=mkEl('button','position:fixed;right:8px;z-index:21;display:none;width:58px;height:58px;border-radius:50%;border:2px solid #fde68a;background:#111c33ee;'+FONT,document.body,'📯'+(fine?' T':''));
const wheel=mkEl('div','position:fixed;inset:0;z-index:9400;display:none;background:#0007',document.body);
const ring=mkEl('div','position:absolute;left:50%;top:50%;width:290px;height:290px;margin:-145px',wheel);
const ORD=[['follow','📣 بیایید پیش من',99,0],['post','🛡️ برگردید سر پست',198,99],['gate','🚪 دفاع از دروازه',99,198],['go','🗺️ برو آنجا',0,99]];
const openWheel=on=>{wheel.style.display=on?'block':'none';if(on&&document.exitPointerLock)document.exitPointerLock()};
function give(m,x,z){send('cmd:'+JSON.stringify({u:meName(),g:GRP[grp][1],m,x,z}));openWheel(false);mapW.style.display='none';say('🫡 '+GRP[grp][0]+': چشم فرمانده!',2.5);beep(520,'triangle',.12)}
const pick=i=>ORD[i][0]==='go'?openMap():give(ORD[i][0]);
ORD.forEach(([m,t,x,y],i)=>mkEl('button',round+`left:${x}px;top:${y}px`,ring,t+(fine?' ('+(i+1)+')':'')).onclick=()=>pick(i));
const mid=mkEl('button',round+'left:99px;top:99px;border-color:#38bdf8',ring);
const paintMid=()=>mid.textContent=GRP[grp][0]+(fine?' (0)':' 🔄');paintMid();
mid.onclick=()=>{grp=(grp+1)%3;paintMid()};
wheel.onclick=e=>{if(e.target===wheel)openWheel(false)};
fab.onclick=()=>openWheel(true);
/* نقشه‌ی انتخاب مقصد */
const mapW=mkEl('div','position:fixed;inset:0;z-index:9401;display:none;background:#000c;align-items:center;justify-content:center;flex-direction:column;'+FONT,document.body);
mkEl('div','margin:4px',mapW,'مقصد را روی نقشه لمس کن (بالا: شمال)');
const mc=mkEl('canvas','width:min(94vw,52vh);border:2px solid #fde68a;border-radius:8px',mapW);mc.width=400;mc.height=420;
mkEl('button','margin:6px;padding:8px 24px;border-radius:99px;background:#1e293b;border:0;'+FONT,mapW,'✖ بستن').onclick=()=>mapW.style.display='none';
const mX=x=>(x+100)*2,mZ=z=>(z-WZ+5)*2;
function drawPick(){mc.width=xMap.width;mc.height=xMap.height;mc.getContext('2d').drawImage(xMap,0,0)}
function openMap(){openWheel(false);if(document.exitPointerLock)document.exitPointerLock();mapW.style.display='flex';drawPick()}
mc.onclick=e=>{const r=mc.getBoundingClientRect();give('go',(e.clientX-r.left)/r.width*200-100,(e.clientY-r.top)/r.height*(900/2.2)-300)};
addEventListener('keydown',e=>{if(e.repeat||/INPUT|TEXTAREA/.test(e.target.tagName)||fab.style.display==='none')return;
  if(e.code==='KeyT'){mapW.style.display='none';openWheel(wheel.style.display==='none');return}
  if(wheel.style.display==='none')return;
  const m=e.code.match(/^(?:Digit|Numpad)([0-4])$/);if(!m)return;
  if(m[1]==='0')mid.onclick();else pick(+m[1]-1)});
/* نشان رنگی و نوار جان */
setInterval(()=>{const on=playing&&CASTLE;fab.style.display=on?'block':'none';
  if(!on){wheel.style.display=mapW.style.display='none';if(!playing)for(const u in CMD)delete CMD[u];return}
  fab.style.top=($('hud').getBoundingClientRect().bottom+8)+'px';
  if(mapW.style.display!=='none')drawPick();
  const names=cmdPlayers().map(q=>q.n);
  markReserve();for(const a of troops()){const o=ownerOf(a),col=o?PCOL[names.indexOf(o)%PCOL.length]:'#e5e7eb';a.ownName=o;
    if(!a.mk){a.mk=box(.22,.22,.22,0xffffff,0,a.kind===7?3.45:2.8,0,a);a.mk.material=new THREE.MeshBasicMaterial({color:col});a.mk.rotation.set(.6,0,.8)}
    a.mk.material.color.set(col)}},300);
castleAI=function(a,dt){
  const p=a.position,host=!isOnlineRoom()||isRoomOwner();
  if(a.troop&&a.reserve)a.train=0;
  if(a.train>0){if(!host)return null;a.train-=dt;
    drill(a,dt);return null}
  if(a.ar)a.ar.visible=false;
  if(host){
    if(!a.slot||!postOk(a.slot)){a.slot=pickPost(a)||a.slot;a.off=allies.some(o=>o!==a&&!o.dead&&o.slot===a.slot)?Math.random()*1.6-.8:0}
    const s=a.slot;
    /* تازه‌وارد، جابه‌جاشده از بیرون یا خارج از قلعه: برگشت به پست */
    if(s&&(!a.last||p.distanceTo(a.last)>3||(!a.walk&&p.z<WZ-2.6&&p.y<1)))p.set(s.x+a.off,s.y,s.z);
  }
  if(host&&a.troop){adjust(a,dt);tactics(a,dt)}
  const own=a.troop&&!a.reserve?ownerOf(a):null,c0=own&&CMD[own]&&CMD[own][a.basePost?'a':'s'],cmd=c0&&c0.m!=='post'?c0:null;a.cmd=cmd;
  if(cmd&&host)a.walk=true;
  const s=a.slot;if(!s)return null;
  const busy=z=>allies.filter(o=>o!==a&&!o.dead&&o.target===z).length;
  const wallSword=a.troop&&!a.post&&!a.basePost&&!a.reserve&&!cmd&&s.y>1;
  a.minY=wallSword&&p.y>H-1.5?H-1.5:-1e9;
  const inside=wallSword?z=>z.position.y>H-1.5&&z.position.y<H+3&&z.position.z<WZ+8:z=>z.position.z>WZ+2.5&&z.position.y<3&&Math.abs(z.position.x)<100;
  let foe=null,score=1e9,intruder=null,near=1e9;
  for(const z of zombies){if(z.dead)continue;const q=z.position,d=Math.hypot(q.x-p.x,q.z-p.z),inn=inside(z);
    const w_=d+8*busy(z)-(z===a.target?6:0);if(inn&&w_<near&&(a.down||s.y===0||Math.abs(q.x-s.x)<35)){near=w_;intruder=z}
    const v=d-(inn?30:0)+8*busy(z)-(z===a.target?6:0);
    if(d<(a.range||6)&&v<score){score=v;foe=z}}
  const chase=!a.post&&intruder;if(chase)foe=intruder;
  if(!host)return foe;
  let tx=s.x+(a.off||0),tz=s.z,ty=s.y,stop=.3;
  if(chase&&wallSword){const y=castleFloor(foe.position.x,foe.position.z,H+1);if(y>H-1.5){tx=foe.position.x;tz=foe.position.z;ty=y;stop=1.4}}
  else if(chase){tx=Math.max(-95,Math.min(95,foe.position.x));tz=Math.max(WZ+3.2,Math.min(WZ+50,foe.position.z));ty=0;stop=a.range?a.range*.7:1.4}
  else if(!a.post&&foe&&Math.hypot(foe.position.x-s.x,foe.position.z-s.z)<4&&Math.abs(foe.position.y-s.y)<2){tx=foe.position.x;tz=foe.position.z;stop=1.4}
  if(cmd)[tx,ty,tz,stop]=orderTarget(a,cmd,foe);
  const up=p.y>.3;
  if(!a.troop){
  const wantUp=ty>.3,k=(up?p.x:tx)<0?-1:1,ax=p.x*k-SO;
  const onStair=ax>25.3&&ax<37.2&&p.z>WZ+2.2&&p.z<WZ+12.4&&up&&p.y<H-.3;
  if(up!==wantUp||onStair){[tx,tz]=stairPoint(p,k,wantUp);stop=.3}
  /* روی دیوار از خط وسط راهرو حرکت می‌کند تا از لبه نیفتد */
  if(up&&!onStair&&p.y<H+1&&Math.abs(tx-p.x)>6){if(Math.abs(p.z-WZ)>1.2)tx=p.x;tz=WZ;stop=.3}
  if(!up){const inB=(x,z)=>x>-90.5&&x<-59.5&&z>-83.5&&z<-56.5;
    if(inB(p.x,p.z)&&!inB(tx,tz)){tx=Math.abs(p.z-BZ)>1.5?-63:-58;tz=BZ;stop=.3}}
  }
  let pace=(cmd?6.5:5)*((a.troop&&KINDS[a.kind].spd||5)/5),stroll=false;
  /* اگر دشمن به او رسیده، می‌ایستد و می‌جنگد */
  let hit=null,hd=1e9;for(const z of zombies){if(z.dead||Math.abs(z.position.y-p.y)>2)continue;const d=Math.hypot(z.position.x-p.x,z.position.z-p.z);if(d<1.1+z.sc*.8&&d<hd){hd=d;hit=z}}
  if(hit){foe=hit;tx=p.x;tz=p.z;stop=.5}
  if(!cmd&&!chase&&!foe&&Math.abs(p.y-s.y)<.6&&Math.hypot(p.x-s.x,p.z-s.z)<(a.reserve?6:3.5)){
    a.wt=(a.wt||0)-dt;
    if(a.wt<0){a.wt=3+Math.random()*5;const g=s.y===0;a.wx=(Math.random()-.5)*(g?4:s.type==='min'?.8:a.reserve?8:2.4);a.wz=(Math.random()-.5)*(g?3:.8);
      /* اگر مسیر نقطه‌ی جدید بسته است، همان‌جا می‌ایستد */
      if(!clearWalk(p,{x:s.x+(a.off||0)+a.wx,z:s.z+a.wz})){a.wx=p.x-s.x-(a.off||0);a.wz=p.z-s.z}}
    tx=s.x+(a.off||0)+(a.wx||0);tz=s.z+(a.wz||0);stop=.15;pace=1.4;stroll=true;a.path=null}
  if(a.troop&&a.nudge&&!hit&&Math.hypot(tx-p.x,tz-p.z)<4.5){tx=a.nudge.x;tz=a.nudge.z;stop=.15;pace=2.5;stroll=true;a.path=null}
  const dx=tx-p.x,dz=tz-p.z,l=Math.hypot(dx,dz);let walking=false;
  if(a.troop&&!stroll){if(l>stop)walking=walk3d(a,tx,ty,tz,pace*dt)}
  else if(l>stop&&p.y<H+1){const v=Math.min(l,pace*dt),nx=p.x+dx/l*v,nz=p.z+dz/l*v;
    if(up){const f=castleFloor(nx,nz,p.y);if(p.y-f<1.3){p.set(nx,f,nz);walking=true}}
    else{const ox=p.x,oz=p.z,turn=a.dodge>0?1.4:0,an=Math.atan2(dx,dz)+turn;a.dodge=(a.dodge||0)-dt;move(p,Math.sin(an)*v,Math.cos(an)*v,.35,p.y);if(Math.hypot(p.x-ox,p.z-oz)<v*.25&&a.dodge<=0)a.dodge=.7;p.y=castleFloor(p.x,p.z,p.y);walking=true}
    a.rotation.y=Math.atan2(dx,dz)}
  if(walking)a.w+=dt*pace*2.8;
  const w=walking?Math.sin(a.w)*.6:0;a.legs[0].rotation.x=w;a.legs[1].rotation.x=-w;
  a.idle=-.5;
  if(!walking){a.ph=a.ph??Math.random()*20;const t=performance.now()/1000+a.ph,c=t%11;
    a.arms[0].rotation.x=Math.sin(t*1.7)*.07;a.idle=-.5+Math.sin(t*1.7)*.07;
    if(!foe){a.rotation.y=Math.PI+Math.sin(t*.45)*.9;
      if(c<1.6){const u=Math.sin(c/1.6*Math.PI);a.idle-=u*(a.post?.9:1.6);if(!a.post)a.rotation.y+=Math.sin(c*6)*.2}
      else if(c>6&&c<7.5)a.arms[0].rotation.x-=Math.sin((c-6)/1.5*Math.PI)*2.2;
      else if(c>9)a.legs[0].rotation.x=Math.sin((c-9)*Math.PI/2)*.25}
    else if(a.post)a.arms[0].rotation.x=a.idle=-1.5}
  else a.arms[0].rotation.x=-a.legs[0].rotation.x*.6;
  (a.last||(a.last=p.clone())).copy(p);
  return foe;
};
const rDef=reset;reset=function(...x){allies.forEach(a=>{a.slot=a.last=null;a.walk=false});down=[];lost=0;stock.forEach(q=>q.n=STOCK_MAX);return rDef(...x)};
function shotFx(a,b){const m=box(.08,.08,1,0xfacc15,a.x,a.y+1.4,a.z),f=a.clone().setY(a.y+1.4),t=b.clone().setY(b.y+1);let k=0;m.lookAt(t);
  const id=setInterval(()=>{k+=.12;m.position.lerpVectors(f,t,Math.min(1,k));if(k>=1){clearInterval(id);scene.remove(m)}},30)}
function addTroop(k=0){const sm=k===4&&troops().filter(a=>a.kind===4).length%2===1,K=sm?GSWORD:KINDS[k],g=human(K.post?0x166534:0x7f1d1d,0x222233,0xd9a47c);
  dress(g,sm?5:k>4?k+5:k);
  g.ws=holdSword(g);if(K.post){const b=makeBow();b.position.set(0,-.55,.15);g.arms[1].add(b);g.wb=b;g.ws.visible=false}
  if(k>4)equip(g,k);
  adorn(g,sm?4:k);
  if(k===1){box(.7,.95,.1,0xcbd5e1,-.25,1.15,.35,g);box(.2,.2,.12,0xd4af37,-.25,1.15,.36,g)}
  
  if(K.sc)g.scale.multiplyScalar(K.sc);
  const i=troops().filter(a=>a.kind===k).length;
  if(sm)g.position.set((troops().length%2?1:-1)*4,0,WZ+8);else if(k===4)g.position.set((i%2?1:-1)*(7+(i>>1)*3),H,WZ+.8);else if(K.post)g.position.set((i%2?1:-1)*(8+(i>>1)*4.5),H,WZ-.8);else g.position.set(-68+Math.random()*4,0,BZ-2+Math.random()*4);
  allies.push(Object.assign(g,{name:K.n,troop:true,kind:k,range:K.range,reach:K.reach,rate:K.rate,dmg:K.dmg,post:K.post,basePost:K.post,ar:K.ar,onlyGround:sm,cd:0,sw:0,w:0,side:Math.random()*4-2,target:null,hp:K.hp,maxHp:K.hp,dead:false}));if(k!==4)toBarracks(allies[allies.length-1])}
const bk=document.createElement('div');bk.style.cssText='position:fixed;inset:0;z-index:9450;display:none;align-items:center;justify-content:center;background:#0009;direction:rtl';document.body.appendChild(bk);
['pointerdown','touchstart','mousedown'].forEach(e=>bk.addEventListener(e,v=>v.stopPropagation()));
function openBarracks(){if(document.exitPointerLock)document.exitPointerLock();bk.style.display='flex';
  bk.innerHTML='<div style="width:min(92vw,360px);max-height:88vh;overflow:auto;background:#0f172a;border:2px solid #e8c04a;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:8px;color:#fff;text-align:center"></div>';
  const card=bk.firstChild,add=(tag,text,css='')=>{const e=document.createElement(tag);e.textContent=text;e.style.cssText=css;card.appendChild(e);return e};
  add('b',`⚔️ سربازخانه | سکه: ${fa(coins)} | سرباز: ${fa(hired().length)}`,'color:#e8c04a');
  [0,1,2,3,5,6,7,8,9].forEach(k=>{const K=KINDS[k];add('button',`${K.i} ${K.n} | ❤️ ${fa(K.hp)} | ⚔️ ${fa(+((K.dmg||1)*.8).toFixed(1))} | 🛡️ ${fa(Math.round(K.ar*100))}٪ | ⏳ ${fa(TRAIN[k])} ثانیه | 💰 ${fa(K.c)} سکه`,'padding:11px;border-radius:12px;border:0;background:#1e293b;color:#fff;font:14px Vazirmatn,sans-serif').onclick=()=>{
    const q=stockOf(k);if(!q.n)return say('موجودی تمام شده؛ صبر کن تا شارژ شود.',2);
      if(coins<K.c)return say('سکه‌ی کافی نداری.',2);
      if(isOnlineRoom()&&!isRoomOwner())takeStock(k);
    coins-=K.c;updateFoodCoinHUD();send('troop:'+k+':'+meName());say(K.n+' استخدام شد.',2);openBarracks()}});
  window.extraHire&&extraHire(add);
  add('button','بستن','padding:9px;border-radius:99px;border:0;background:#475569;color:#fff').onclick=()=>bk.style.display='none';
}
/* دکمه‌ی دروازه */
const bOpen=document.createElement('button');bOpen.style.cssText='position:fixed;left:8px;z-index:21;display:none;font:13px Vazirmatn,sans-serif;padding:10px 14px;border-radius:99px;border:2px solid #fde68a;background:#111c33ee;color:#fff';document.body.appendChild(bOpen);
function act(a){
  if(a==='open')gate.open=!gate.open;
  if(a.startsWith('troop:')){const [,K,...u]=a.split(':'),k=+K,n=allies.length;
  if((k>=10&&!allowHire(k,u.join(':')))||!takeStock(k)){const who=u.join(':');if(who===meName())refund(k);else xSend({type:'nostock',code:currentRoomCode,name:who,k});return}
  addTroop(k);if(allies[n]){allies[n].train=TRAIN[k];allies[n].own=u.join(':')}}
  if(a.startsWith('cmd:')){const o=JSON.parse(a.slice(4)),c=CMD[o.u]||(CMD[o.u]={});for(const g of o.g)c[g]={m:o.m,x:o.x,z:o.z};for(const t of troops())if(!t.reserve&&ownerOf(t)===o.u&&o.g.includes(t.basePost?'a':'s')){t.train=0;t.slot=t.path=null}}
  if(a.startsWith('rep:'))repair(a.slice(4));
  refresh();
}
const send=a=>isOnlineRoom()&&!isRoomOwner()?(a!=='open'&&xSend({type:'castle',a})):act(a);
const atGate=()=>Math.abs(P.x)<9&&P.z<WZ+9&&P.z>WZ-24;
bOpen.onclick=()=>send('open');
addEventListener('keydown',e=>{if(e.code==='KeyG'&&!e.repeat&&bOpen.style.display!=='none'&&!/INPUT|TEXTAREA/.test(e.target.tagName))bOpen.click()});
setInterval(()=>{
  if(!CASTLE||!playing){bk.style.display='none';bOpen.style.display='none'}
  if(!CASTLE)return;
  const low=Math.max(128,...['pauseBtn','xIn1','xOut1','xChatBtn','xMic','xDrop','xRideBtn'].map(i=>$(i)?$(i).getBoundingClientRect().bottom:0));
  bOpen.style.top=(low+10)+'px';bOpen.style.display=playing&&gate.hp>0&&atGate()&&!xBig&&isRoomOwner()?'block':'none';
  bOpen.textContent=(gate.open?'🚪 بستن دروازه':'🚪 باز کردن دروازه')+(matchMedia('(pointer:fine)').matches?' (G)':'');
  bury();
},200);
for(const id of['modeSel1','modeSel2']){const sel=$(id),row=document.createElement('div');row.style.cssText='display:flex;direction:rtl;gap:10px;justify-content:center;margin:8px auto;width:min(100%,420px)';
  sel.before(row);sel.style.display='none';
  const bs=[['1','🎓','مود ۱: شب تشریح'],['2','🏰','مود ۲: دفاع از قلعه']].map(([v,i,t])=>{const b=document.createElement('button');b.type='button';b.innerHTML=`<div style="font-size:28px">${i}</div>${t}`;
    b.onclick=()=>{if(sel.disabled)return;sel.value=v;sel.dispatchEvent(new Event('change'))};row.appendChild(b);return [v,b]});
  setInterval(()=>{if(id==='modeSel1')row.style.display=gameMode==='online'?'none':'flex';
    for(const [v,b] of bs){const on=sel.value===v;b.style.cssText=`flex:1;padding:12px 8px;border-radius:16px;font:700 13px Vazirmatn,sans-serif;color:#fff;border:3px solid ${on?'#e8c04a':'#334155'};background:${on?'#3b2f0f':'#111c33'};opacity:${sel.disabled&&!on?.5:1}`}},200);}
const cU=update;update=function(dt){cU(dt);if(!CASTLE)return;
  drawHP();door.position.y+=((gate.open?5.6:0)-door.position.y)*Math.min(1,dt*3);door.scale.y=1-door.position.y*.077;
  zombieDragonFireballs=zombieDragonFireballs.filter(f=>{const q=f.g.position;if(f.isArrow&&!free(q.x,q.z,.05,q.y)){scene.remove(f.g);return false}return true})};
const cT=toggleMount;toggleMount=function(){
  if(CASTLE&&!mounted){const d=h=>Math.hypot(P.x-h.x,P.z-h.z);const i=spares.findIndex(h=>d(h)<3);
    if(i>=0&&(!horse||d(horse)>3)){const h=spares[i];if(horse)spares[i]=horse;else spares.splice(i,1);horse=h}}
  cT()};
const mode=()=>{if(gameMode!=='online')return $('modeSel1').value==='2';const r=getRooms()[currentRoomCode];return !!r&&r.mode==='2'};
const cR=reset;reset=function(...a){
  troops().forEach(t=>{scene.remove(t);allies.splice(allies.indexOf(t),1)});spares.splice(0).forEach(h=>scene.remove(h.g));
  inBasement=false;setMode(mode());cR(...a);
  if(CASTLE){P.z=-86;allies.forEach(t=>t.troop||t.position.set(t.side*3.5,0,-88));addGuards();if(horse){[horse.x,horse.z]=stableSlot(0);horse.g.position.set(horse.x,0,horse.z)}
    say('🏰 شمشیر را از دانشکده‌ی پزشکی بردار؛ ۳۰ ثانیه بعد دشمن از شمال می‌آید.',6)}};
const oSize=xMapSize;xMapSize=function(big){oSize(big);if(CASTLE){const s=xMap.style;
  s.width=big?'min(90vw,54vh)':(xMapW*2/3)+'px';s.height=big?'min(135vw,81vh)':xMapW+'px'}};
const cM=drawMap;drawMap=function(){
  if(!CASTLE)return cM();
  const g=xMap.getContext('2d'),X=v=>(v+100)*3,Z=v=>(v+300)*2.2,R=(x,z,w,d,c)=>{g.fillStyle=c;g.fillRect(X(x),Z(z),w*3,d*2.2)};
  const dot=(x,z,c,r)=>{g.fillStyle=c;g.beginPath();g.arc(X(x),Z(z),r,0,7);g.fill()};
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,600,900);
  R(-100,-300,200,WZ+300,'#3b1d1dcc');R(-100,-300,200,50,'#14532d');R(-100,WZ,200,110-WZ,'#26382acc');
  for(const [x,z,w,d] of rooms)R(x-w/2,z-d/2,w,d,'#8a7755');
  for(const q of segs)if(q.hp>0)R(q.a,WZ-3,q.b-q.a,6,'#d6d3d1');
  R(-10,WZ-17.5,20,20,'#d6d3d1');R(-5,GZ-2,10,4,gate.hp<=0?'#ef4444':gate.open?'#22c55e':'#a16207');
  for(const k of[-1,1]){dot(k*44,TZ,'#a8a29e',22);dot(k*17,CZ,'#2dd4bf',15);dot(k*70,2*WZ-CZ,'#2dd4bf',15)}
  R(-80,-83,20,18,'#f59e0b');R(SX-3,SZ-2.5,6,5,'#22c55e');
  const tx=(t,x,z)=>{g.fillStyle='#fff';g.font='bold 19px Tahoma';g.textAlign='center';g.fillText(t,X(x),Z(z))};
  R(TOWER_X-3,TOWER_Z-3,6,6,'#e8c04a');R(DORM_X-DORM_W/2,DORM_Z-DORM_D/2,DORM_W,DORM_D,'#8a7755');R(PHAR_X-PHAR_W/2,PHAR_Z-PHAR_D/2,PHAR_W,PHAR_D,'#8a7755');
  [['پزشکی',0,MED_CZ],['فارابی',-52,-38],['پژوهش‌ها',56,-48],['آناتومی ۱',-46,-6],['آناتومی ۲',-46,28],['آناتومی ۳',-82,-6],['آناتومی ۴',-82,28],['برج ساعت',TOWER_X,TOWER_Z-5],['خوابگاه',DORM_X,DORM_Z],['داروخانه',PHAR_X,PHAR_Z],['سربازخانه',BX,BZ],['بقالی وحید',SX,SZ]].forEach(a=>tx(...a));
  npcs.forEach(n=>dot(n.g.position.x,n.g.position.z,'#38bdf8',6));
  allies.forEach(a=>a.visible&&dot(a.position.x,a.position.z,'#5f5',7));if(Date.now()%600<300)for(const d of dangerList)dot(d.x,d.z,'#f00',14);
  zombies.forEach(z=>z.dead||dot(z.position.x,z.position.z,'#ff3b3b',z.boss?14:z.sc>1?10:7));
  if(horse)dot(horse.x,horse.z,'#facc15',9);
  if(isOnlineRoom())Object.values(remotePlayers).forEach(p=>dot(p.x,p.z,xColor(p.name),10));
  g.save();g.translate(X(P.x),Z(P.z));g.rotate(Math.atan2(Math.cos(face),Math.sin(face)));g.fillStyle=xColor(myUsername);g.strokeStyle='#fff';g.lineWidth=3;
  g.beginPath();g.moveTo(22,0);g.lineTo(-12,-13);g.lineTo(-12,13);g.closePath();g.fill();g.stroke();g.restore();
  g.fillStyle='#fff';g.font='bold 34px sans-serif';g.textAlign='center';g.fillText('N',300,36);
};
$('modeSel2').onchange=e=>{const rs=getRooms(),r=rs[currentRoomCode];if(r&&r.owner===myUsername){r.mode=e.target.value;saveRooms(rs)}};
setInterval(()=>{const r=currentRoomCode&&getRooms()[currentRoomCode];if(!r)return;const e=$('modeSel2');e.disabled=r.owner!==myUsername;e.value=r.mode||'1'},500);
const cE=netExtra;netExtra=()=>({...cE(),c:CASTLE?{g:[gate.hp,gate.open,gate.lock],s:segs.map(q=>q.hp),t:troops().map(t=>[t.position.x,t.position.y,t.position.z,t.rotation.y,t.kind,t.hp,t.dead?1:0,t.visible?1:0]),r:zombies.map(z=>z.rider?1:0)}:null});
const oE=netExtra;netExtra=()=>({...oE(),ow:troops().map(t=>t.own||0)});
const cA=applyWorldState;applyWorldState=function(ws){cA(ws);const c=ws.c;if(!c||!CASTLE)return;
  const key=()=>[gate.open,gate.hp>0,...segs.map(q=>q.hp>0)].join(),old=key();
  [gate.hp,gate.open,gate.lock]=c.g;c.s.forEach((h,i)=>segs[i].hp=h);if(key()!==old)refresh();
  if(troops().some((t,i)=>c.t[i]&&t.kind!==c.t[i][4]))troops().forEach(t=>{scene.remove(t);allies.splice(allies.indexOf(t),1)});
  for(let i=troops().length;i<c.t.length;i++)addTroop(c.t[i][4]);troops().slice(c.t.length).forEach(t=>{scene.remove(t);allies.splice(allies.indexOf(t),1)});
  troops().forEach((t,i)=>{const [x,y,z,ry,,hp,dead,v]=c.t[i];t.position.set(x,y,z);t.rotation.y=ry;t.hp=hp;t.dead=!!dead;t.visible=!!v});
  c.r.forEach((v,i)=>{const z=zombies[i];if(v&&z&&!z.rider)mountUp(z)})};
const oA=applyWorldState;applyWorldState=function(ws){oA(ws);if(ws.ow)troops().forEach((t,i)=>t.own=ws.ow[i]||undefined)};
const sE=netExtra;netExtra=()=>({...sE(),stk:stock.map((q,k)=>{stockOf(k);return[q.n,Date.now()-q.at]})});
const sA=applyWorldState;applyWorldState=function(ws){sA(ws);if(!isRoomOwner()&&ws.stk)stock=ws.stk.map(([n,age])=>({n,at:Date.now()-age}))};
const sM=NET.onmessage;NET.onmessage=ev=>{const d=ev.data;if(d&&d.type==='nostock'){if(d.code===currentRoomCode&&d.name===meName())refund(d.k);return}if(sM)sM(ev)};
const cN=NET.onmessage;NET.onmessage=ev=>{const d=ev.data;if(d&&d.type==='castle'&&d.code===currentRoomCode){if(isRoomOwner()&&d.a!=='open')act(d.a);return}if(cN)cN(ev)};
/* سبزه‌های سه‌بعدی */
setTimeout(()=>{
  const flat=[],bb=new THREE.Box3();scene.updateMatrixWorld(true);
  scene.traverse(m=>{if(!m.isMesh||!m.geometry)return;bb.setFromObject(m);if(bb.max.y>-.5&&bb.max.y<.4&&bb.max.x-bb.min.x<150&&bb.max.x-bb.min.x>.5)flat.push(bb.clone())});
  const busy=(x,z)=>{if(Math.abs(x)<10.3&&z<WZ+3&&z>WZ-18)return true;if(flat.some(b=>x>b.min.x-.3&&x<b.max.x+.3&&z>b.min.z-.3&&z<b.max.z+.3))return true;
    if(rooms.some(([a,b,w,d])=>Math.abs(x-a)<w/2+.6&&Math.abs(z-b)<d/2+.6))return true;
    if(solids.some(s=>x>s[0]-.2&&x<s[1]+.2&&z>s[2]-.2&&z<s[3]+.2&&s[4]>0))return true;
    if(Math.abs(Math.abs(x)-44)<11&&Math.abs(z-TZ)<11)return true;const v=new THREE.Vector3(x,0,z);keepOutOfPond(v,.3);return v.x!==x||v.z!==z};
  const pos=[],nor=[];for(let i=0;i<6;i++){const a=i*1.05,cx=Math.cos(a)*.12,cz=Math.sin(a)*.12,wx=-Math.sin(a)*.035,wz=Math.cos(a)*.035,h=.22+(i%3)*.09;
    pos.push(cx-wx,0,cz-wz,cx+wx,0,cz+wz,cx*2.1,h,cz*2.1);nor.push(0,1,0,0,1,0,0,1,0)}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  const mat=new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide}),o=new THREE.Object3D(),col=new THREE.Color();
  const sow=(n,z1,z2,parent)=>{const m=new THREE.InstancedMesh(geo,mat,n);let k=0;
    for(let t=0;t<n*3&&k<n;t++){const x=Math.random()*196-98,z=z1+Math.random()*(z2-z1);if(busy(x,z))continue;
      o.position.set(x,0,z);o.rotation.y=Math.random()*6.3;o.scale.setScalar(.7+Math.random()*.8);o.updateMatrix();m.setMatrixAt(k,o.matrix);
      m.setColorAt(k,col.setHSL(.26+Math.random()*.05,.42,.25+Math.random()*.12));k++}
    m.count=k;m.frustumCulled=false;parent.add(m)};
  sow(4500,-98,98,scene);sow(900,WZ+3,-98,G);sow(1500,-298,WZ-4,G);
},0);
/* شبانه‌روز: هر ۲۴ ساعت بازی = ۲۰ دقیقه */
let tod=7,flick=0;
{const hemi=scene.children.find(o=>o.isHemisphereLight),C=c=>new THREE.Color(c);
const KF=[[0,0x0b0a24,.34,.12,'#2e1065'],[4.8,0x141238,.34,.12,'#2e1065'],[6.2,0xe0875a,.6,.45,'#fb923c'],[7.8,0x8ec5ee,.92,.65,'#fde047'],[16.4,0x8ec5ee,.92,.65,'#fde047'],[18,0xd9663a,.65,.45,'#f97316'],[19.6,0x17133a,.36,.14,'#2e1065'],[24,0x0b0a24,.34,.12,'#2e1065']].map(f=>[f[0],C(f[1]),f[2],f[3],f[4]]);
/* مشعل‌ها */
const flames=[],tl=[],fm=new THREE.MeshBasicMaterial({color:0xff8c1a,fog:false}),fm2=new THREE.MeshBasicMaterial({color:0xfde047,fog:false});
const torch=(x,y,z,p)=>{const t=p===G&&ST.find(t=>t.kind==='gh'?Math.abs(x)<10.3&&z>WZ-18.3&&z<WZ+3:Math.hypot(x-t.x,z-t.z)<(t.kind==='tw'?10:5)),n=G.children.length;p=p||(segs.find(q=>x>=q.a&&x<=q.b)||{}).g||G;B(.14,.8,.14,0x4a2a12,x,y,z,p);B(.3,.14,.3,0x22262c,x,y+.42,z,p);
  if(t)t.meshes.push(...G.children.slice(n));
  flames.push({x,y:y+.8,z,p,t})};
for(let x=-96;x<=96;x+=8){const ax=Math.abs(x);if(ax<12||(ax>33&&ax<55))continue;torch(x,6.5,WZ+2.65);torch(x,6.5,WZ-2.65);if(ax<22||ax>38)torch(x,H+1.6,WZ+2.35)}
for(const k of[-1,1]){for(const z of[-15,-11,-7,-3,1])torch(k*4.75,3,WZ+z,G);torch(k*7.5,3.4,WZ-17.7,G);torch(k*7.5,3.4,WZ+2.7,G);torch(k*9.3,H+1.9,WZ-16.8,G)}
for(const x of[-70,-17,17,70]){for(let n=0;n<4;n++){const a=Math.PI/8+n*Math.PI/2;torch(x+Math.cos(a)*4.2,23.3,mz(x,CZ+Math.sin(a)*4.2),G)}
  for(const [a,y] of[[0,12.5],[Math.PI,16],[Math.PI/2,19]])torch(x+Math.cos(a)*1.8,y,mz(x,CZ+Math.sin(a)*1.8),G)}
for(const x of[-44,44])for(const a of[Math.PI/4,Math.PI*.75,Math.PI*1.25,Math.PI*1.5,Math.PI*1.75]){torch(x+Math.cos(a)*8.3,H+1.6,TZ+Math.sin(a)*8.3,G);torch(x+Math.cos(a)*9.5,4.8,TZ+Math.sin(a)*9.5,G)}
for(const [x,y,z,in_] of[[-70,25,CZ],[-17,25,CZ],[17,25,CZ],[70,25,CZ],[-44,13,TZ],[44,13,TZ],[0,4.8,WZ-12,1],[0,4.8,WZ-3,1],[-28,7,WZ+4],[28,7,WZ+4],[-70,7,WZ+4],[70,7,WZ+4]]){const l=new THREE.PointLight(0xff9a3c,1,in_?14:22);l.position.set(x,y,Math.abs(x)===70?2*WZ-z:z);G.add(l);tl.push([l,in_])}
const sets=[],dm=new THREE.Object3D(),fg=new THREE.CylinderGeometry(0,.24,.66,5);
new Set(flames.map(f=>f.p)).forEach(p=>{const list=flames.filter(f=>f.p===p),m=new THREE.InstancedMesh(fg,fm,list.length);m.frustumCulled=false;p.add(m);sets.push([m,list])});
const burn=()=>sets.forEach(([m,list])=>{list.forEach((f,i)=>{dm.position.set(f.x,f.y,f.z);dm.scale.set(1,1+Math.sin(flick*11+i*2.3)*.25,1);if(f.t&&f.t.hp<=0)dm.scale.set(0,0,0);dm.updateMatrix();m.setMatrixAt(i,dm.matrix)});m.instanceMatrix.needsUpdate=true});burn();
const tU=update;update=function(dt){tU(dt);if((SX===54)!==!!CASTLE)shopAt(!!CASTLE);
  tod=(tod+dt*24/1200)%24;flick+=dt;
  let i=1;while(i<KF.length-1&&tod>KF[i][0])i++;const a=KF[i-1],b=KF[i],t=(tod-a[0])/(b[0]-a[0]),m=(u,v)=>u+(v-u)*t;
  scene.background.copy(a[1]).lerp(b[1],t);scene.fog.color.copy(scene.background);
  if(inBasement){hemi.intensity=.85;sun.intensity=.5}else{hemi.intensity=m(a[2],b[2]);sun.intensity=m(a[3],b[3])}
  const ang=(tod-6)/12*Math.PI;sun.position.set(Math.cos(ang)*35,Math.max(8,Math.sin(ang)*40),14);
  const night=Math.max(0,Math.min(1,(.92-m(a[2],b[2]))/.55));
  burn();
  tl.forEach(([l,in_],i)=>l.intensity=2*(in_?1.1:.15+night*1.2)*(1+Math.sin(flick*9+i)*.1));
  const h=Math.floor(tod),mi=Math.floor((tod-h)*6)*10,p2=n=>(n<10?'۰':'')+fa(n);
  const [ic,name]=h<5||h>=20?['🌙','شب']:h<8?['🌅','طلوع']:h<17?['☀️','روز']:['🌇','غروب'];
  $('todTxt').textContent=ic+' '+name+' '+p2(h)+':'+p2(mi);$('todTxt').style.color=night>.6?'#c4b5fd':b[4];
  $('todMark').style.left=(tod/24*100)+'%';$('todMark').style.background=t<.5?a[4]:b[4];$('todMark').style.border='1px solid #fff'};
const tR=reset;reset=function(...a){tod=7;shopAt(CASTLE);return tR(...a)};
const tE=netExtra;netExtra=()=>({...tE(),tod});
const tA=applyWorldState;applyWorldState=function(ws){tA(ws);if(typeof ws.tod==='number')tod=ws.tod}}
/* جنگل شمالی: ۲۰ متر از لبه‌ی شمالی */
{const o=new THREE.Object3D(),col=new THREE.Color(),white=new THREE.MeshLambertMaterial({color:0xffffff});
const many=(geo,n,h,sat,l)=>{const m=new THREE.InstancedMesh(geo,white,n);m.frustumCulled=false;G.add(m);let k=0;return (x,y,z,sx,sy)=>{o.position.set(x,y,z);o.rotation.y=Math.random()*6.3;o.scale.set(sx,sy,sx);o.updateMatrix();m.setMatrixAt(k,o.matrix);m.setColorAt(k,col.setHSL(h+Math.random()*.04,sat,l+Math.random()*.08));k++}};
const trunk=many(new THREE.CylinderGeometry(.22,.34,1,6),430,.07,.45,.16),pine=many(new THREE.ConeGeometry(1.6,3,7),640,.33,.45,.15),
  crown=many(new THREE.IcosahedronGeometry(1.5,0),220,.27,.45,.2),bush=many(new THREE.IcosahedronGeometry(.8,0),760,.29,.5,.18);
for(let i=0;i<430;i++){const x=-97+(i%43)*4.5+Math.random()*3,z=-298+Math.floor(i/43)*4.85+Math.random()*3,s=i%3?1.2+Math.random()*.8:.6+Math.random()*.4;
  trunk(x,1.2*s,z,s,2.4*s);
  if(i%2){pine(x,3*s,z,s,s);if(i<420)pine(x,4.5*s,z,s*.7,s*.8)}else if(i<420)crown(x,3.2*s,z,s,s);else pine(x,3*s,z,s,s)}
for(let i=0;i<760;i++){const q=.5+Math.random();bush(Math.random()*196-98,.4*q,-298+Math.random()*49,q,q*.75)}}
/* سنگ، بوته و درخت پراکنده بین قلعه و جنگل */
{const o=new THREE.Object3D(),z1=-246,z2=WZ-20;
const put=(geo,c,n,fn)=>{const m=new THREE.InstancedMesh(geo,M(c),n);m.frustumCulled=false;for(let i=0;i<n;i++){o.rotation.set(0,Math.random()*6.3,0);fn(Math.random()*190-95,z1+Math.random()*(z2-z1));o.updateMatrix();m.setMatrixAt(i,o.matrix)}G.add(m)};
const at=(y,sx,sy)=>(x,z)=>{const k=.7+Math.random()*.6;o.position.set(x,y*k,z);o.scale.set(sx*k,sy*k,sx*k)};
const rock=new THREE.DodecahedronGeometry(1,0),leaf=new THREE.IcosahedronGeometry(1,0);
put(rock,0x8a8a86,35,at(.15,.4,.3));put(rock,0x6f706c,12,at(.7,1.5,1.1));
put(leaf,0x3b743f,30,at(.25,.5,.4));put(leaf,0x2a5630,14,at(.7,1.2,.95));
const spots=Array.from({length:16},()=>[Math.random()*190-95,z1+Math.random()*(z2-z1)]);let i=0,j=0;
put(new THREE.CylinderGeometry(.22,.34,2.6,6),0x4a3322,16,()=>{const [x,z]=spots[i++];o.position.set(x,1.3,z);o.scale.set(1,1,1)});
put(leaf,0x2d5e32,16,()=>{const [x,z]=spots[j++];o.position.set(x,3.4,z);o.scale.set(1.6,1.5,1.6)})}
/* بهبود سرعت */
setTimeout(()=>{
  const shared=new Set(Object.values(mats));
  const own=ST.map(t=>{const g=new THREE.Group();G.add(g);for(const m of t.meshes){m.visible=true;g.add(m)}g.visible=t.hp>0;t.meshes=[g];return g});
  for(const p of[G,...segs.map(q=>q.g),...own]){const by=new Map();
    for(const m of p.children)if(m.isMesh&&!m.isInstancedMesh&&!m.children.length&&m.visible&&shared.has(m.material)){if(!by.has(m.material))by.set(m.material,[]);by.get(m.material).push(m)}
    by.forEach((list,mat)=>{const pos=[],nor=[];for(const m of list){m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);
        if(m.matrix.determinant()<0)for(const t of[g.attributes.position,g.attributes.normal])for(let i=0;i<t.count;i+=3)for(let j=0;j<3;j++){const a=(i+1)*3+j,b=(i+2)*3+j,v=t.array[a];t.array[a]=t.array[b];t.array[b]=v}
        const a=g.attributes.position.array,b=g.attributes.normal.array;for(let i=0;i<a.length;i++){pos.push(a[i]);nor.push(b[i])}p.remove(m)}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));p.add(new THREE.Mesh(g,mat))})}
  /* فقط ۸ چراغ نزدیک روشن می‌ماند */
  const lights=[],v=new THREE.Vector3();scene.traverse(l=>{if(l.isPointLight)lights.push(l)});
  const shown=l=>{for(let p=l.parent;p;p=p.parent)if(!p.visible)return false;return true};
  setInterval(()=>{const here=new THREE.Vector3(P.x,py,P.z);
    lights.filter(shown).map(l=>[l,l.getWorldPosition(v).distanceToSquared(here)]).sort((a,b)=>a[1]-b[1]).forEach(([l],i)=>l.visible=i<8)},300);
},60);
/* ===== هوش مصنوعی دشمنان: فقط Castle Siege ===== */
{let now=0,nid=0;
const D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),owner=()=>!isOnlineRoom()||isRoomOwner();
function targets(){const t=[{id:'me',x:P.x,y:py,z:P.z,pl:1}];
  if(isOnlineRoom())for(const r of Object.values(remotePlayers))t.push({id:'r'+r.name,x:r.x,y:r.y||0,z:r.z,pl:1});
  for(const a of allies)if(a.visible&&!a.dead)t.push({id:a,a,x:a.position.x,y:a.position.y,z:a.position.z});return t}
const sees=(p,h,t)=>!wallBlocks(p.x,p.y+h,p.z,t.x,t.y+1.3,t.z);
const brain=e=>e.ai||(e.ai={next:now+(nid++%10)*.05,seen:null,mem:null,hurt:-9,hp:e.hp,side:nid%2?1:-1,stuck:0,search:0});
/* بینایی و حافظه */
function think(e,p,h,range,troopBias,list){
  const m=brain(e);if(e.hp<m.hp){m.hurt=now;m.next=0}m.hp=e.hp;
  if(now<m.next){if(m.seen)m.seen=list.find(t=>t.id===m.seen.id)||null;return m}
  m.next=now+.45;if(now-m.hurt<4)range*=1.8;
  const c=list.map(t=>[D(p,t)-(troopBias&&t.a?12:0)-(m.seen&&m.seen.id===t.id?5:0),t]).filter(([,t])=>D(p,t)<range).sort((a,b)=>a[0]-b[0]).slice(0,4);
  const f=c.find(([,t])=>sees(p,h,t));m.seen=f?f[1]:null;
  if(f){m.mem={x:f[1].x,y:f[1].y,z:f[1].z,t:now,direct:1};m.search=0;
    for(const o of zombies){const q=o.ai;if(o!==e&&!o.dead&&q&&!q.seen&&D(o.position,p)<14&&(!q.mem||q.mem.t<now-3))q.mem={...m.mem,direct:0}}}
  if(m.mem&&now-m.mem.t>10)m.mem=null;return m}
function walk(z,x,zz,dt,m){const p=z.position,dx=x-p.x,dz=zz-p.z,l=Math.hypot(dx,dz);if(l<.3)return;
  const a=Math.atan2(dx,dz)+(now<m.stuck?m.side*1.4:0),ox=p.x,oz=p.z,v=z.spd*dt;
  move(p,Math.sin(a)*v,Math.cos(a)*v,.3,p.y);z.rotation.y=a;
  if(Math.hypot(p.x-ox,p.z-oz)<v*.25&&now>=m.stuck){m.stuck=now+.8;m.side*=-1}
  z.legs[0].rotation.x=Math.sin(z.t)*.5;z.legs[1].rotation.x=-z.legs[0].rotation.x}
function shoot(from,h,t,color,heavy){const g=new THREE.Group();box(heavy?.25:.05,heavy?.25:.05,.9,0x3f2e21,0,0,0,g);box(heavy?.45:.12,heavy?.45:.12,.2,color,0,0,.5,g);
  const v=new THREE.Vector3(t.x-from.x,t.y+1-from.y-h,t.z-from.z).normalize();g.position.set(from.x,from.y+h,from.z);g.lookAt(t.x,t.y+1,t.z);scene.add(g);
  zombieDragonFireballs.push({g,dx:v.x*1.4,dy:v.y*1.4,dz:v.z*1.4,life:2.6,isArrow:true,pd:heavy?22:11,ad:heavy?16:9})}
function melee(z,t,dt){const p=z.position;z.cd-=dt;if(z.cd>0||D(p,t)>1.5*z.sc||Math.abs(t.y-p.y)>2.2)return;z.cd=z.sc>1.5?1.8:1.2;z.atkAt=performance.now();
  const dmg=z.dmg*(z.sc>1.5?1.5:1);if(t.a){if(!owner())return;t.a.hp-=dmg*(1-(t.a.ar||0));if(t.a.hp<=0){t.a.hp=0;t.a.dead=true;t.a.visible=false}}else if(t.id==='me')takeDmg(guarded(dmg))}
/* تیر و آتش روی هر دستگاه جدا: بازیکن خودِ دستگاه، و سربازها فقط روی میزبان */
function aim(p,h,range,t){if(t.id==='me'||(t.a&&owner()))return t;const me={x:P.x,y:py,z:P.z,id:'me'};return D(p,me)<range&&sees(p,h,me)?me:null}
/* آتش زمینی اژدها: ۱ ثانیه هشدار، ۴ ثانیه سوختن */
let fires=[];
function ignite(t){const m=new THREE.Mesh(new THREE.CircleGeometry(4.5,24),new THREE.MeshBasicMaterial({color:0xfde047,transparent:true,opacity:.35,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(t.x,t.y+.15,t.z);scene.add(m);fires.push({m,x:t.x,y:t.y,z:t.z,age:0,tick:0})}
function burnFires(dt){fires=fires.filter(f=>{f.age+=dt;if(f.age>5){scene.remove(f.m);return false}
  if(f.age<1)return true;f.m.material.color.set(0xff5500);f.m.material.opacity=.45+Math.sin(f.age*14)*.15;f.tick-=dt;if(f.tick>0)return true;f.tick=.5;
  if(D(P,f)<4.5&&Math.abs(py-f.y)<2.5)takeDmg(4);
  if(owner()){for(const a of allies)if(a.visible&&!a.dead&&D(a.position,f)<4.5&&Math.abs(a.position.y-f.y)<2.5){a.hp-=6;if(a.hp<=0){a.hp=0;a.dead=true;a.visible=false}}
    for(const q of segs)if(q.hp>0&&Math.abs(f.z-WZ)<6&&f.x>q.a-3&&f.x<q.b+3){q.hp-=25;if(q.hp<=0)refresh()}}
  return true})}
const rAI=reset;reset=function(...a){fires.forEach(f=>scene.remove(f.m));fires=[];return rAI(...a)};
/* دشمنان زمینی */
const oSiege=siege;
siege=function(z,dt){
  if(z.boss||z.rider||z.climbing)return oSiege(z,dt);
  const p=z.position,bow=z.hasBowEnemy,out=p.z<WZ-2.4;
  const m=think(z,p,1.4*z.sc,bow?40:z.isSkeleton?26:20,bow,targets()),t=m.seen;
  if(bow){z.bowCd-=dt;
    if(t){const d=D(p,t),heavy=z.sc>1.5;z.rotation.y=Math.atan2(t.x-p.x,t.z-p.z);
      const near=z.isSkeleton?14:heavy?10:6,far=z.isSkeleton?30:24;
      if(d<near&&Math.abs(t.y-p.y)<3)walk(z,2*p.x-t.x,2*p.z-t.z,dt,m);
      else if(d>far)walk(z,t.x,t.z,dt,m);
      else if(z.isSkeleton){const g=zombies.find(o=>o!==z&&!o.dead&&o.sc>1.5&&!o.hasBowEnemy&&D(o.position,p)<16);
        if(g)walk(z,g.position.x,g.position.z-4,dt,m)}
      z.rotation.y=Math.atan2(t.x-p.x,t.z-p.z);
      const a=z.bowCd<=0&&owner()&&t;if(a){z.bowCd=heavy?3.8:z.isSkeleton?2.6:2;shoot(p,1.25*z.sc,a,heavy?0x84cc16:z.isSkeleton?0x38f2ff:0xef4444,heavy)}
      return true}}
  else if(t&&Math.abs(t.y-p.y)<2.2&&D(p,t)<(out?16:30)&&!wallBlocks(p.x,p.y+1,p.z,t.x,t.y+1,t.z)){
    if(D(p,t)>1.3*z.sc)walk(z,t.x,t.z,dt,m);melee(z,t,dt);return true}
  if(out)return oSiege(z,dt);
  if(t)return oSiege(z,dt);
  const k=m.mem;
  if(k){if(D(p,k)>2){walk(z,k.x,k.z,dt,m);m.search=0}
    else{m.search+=dt;walk(z,k.x+Math.cos(now+m.side)*4,k.z+Math.sin(now+m.side)*4,dt,m);if(m.search>4)m.mem=null}
    if(p.y>0&&p.y<6)p.y=castleFloor(p.x,p.z,p.y);return true}
  return oSiege(z,dt)};
/* پرنده: خلبان + سوار، و اژدها: مغز مستقل */
function fly(e,x,z,y,spd,dt){const dx=x-e.x,dz=z-e.z,l=Math.hypot(dx,dz);if(l>.5){const v=Math.min(l,spd*dt);e.x+=dx/l*v;e.z+=dz/l*v}
  if(Math.abs(e.z-CZ)<14)y=Math.max(y,27);e.y+=(y-e.y)*Math.min(1,dt*2.5)}
const inAir=t=>t.pl&&(t.id==='me'?mountedDragon&&py>1.5:(xGearBy[t.id.slice(1)]||{}).m==='d'&&t.y>1.5);
let bombs=[];
const nearest=(e,a)=>a.sort((p,q)=>D(e,p)-D(e,q))[0];
function structure(e){const a=[];
  for(const q of segs)if(q.hp>0)a.push({o:q,x:(q.a+q.b)/2,y:1,z:WZ-3,d:40});
  for(const t of ST)if(t.hp>0)a.push({o:t,x:t.x,y:6,z:t.z,d:40});
  if(gate.hp>0&&!gate.open)a.push({o:gate,x:0,y:1,z:GZ,d:100});
  return nearest(e,a)}
function flyer(e,i,dt,dragon,list){
  if(e.dead)return;
  if(!e.born){e.born=1;if(owner()){e.x=(i-1)*30;e.z=-220;e.y=28}e.cd=2}
  const m=think(e,{x:e.x,y:e.y,z:e.z},1,dragon?70:55,!dragon,list);
  const air=nearest(e,list.filter(t=>inAir(t)&&D(e,t)<110)),t=air||m.seen,s=dragon&&!air?structure(e):null;
  const k=t||m.mem||s||{x:(i-1)*12,y:H,z:WZ};
  if(owner()){const hurt=now-m.hurt<2,a=now*(hurt?.9:.35)+i*2.1,r=dragon?(hurt?24:15):(hurt?20:13);
    fly(e,k.x+Math.cos(a)*r,k.z+Math.sin(a)*r,Math.max(k.y,0)+(dragon?10:7)+(hurt?4:0),dragon?(air?15:11):(air?17:13),dt)}
  e.g.position.set(e.x,e.y+Math.sin(now*6+i)*.3,e.z);e.g.rotation.y=Math.atan2(k.x-e.x,k.z-e.z);
  e.wings.forEach(w=>w.wg.rotation.z=-w.side*Math.sin(now*(dragon?6:10)+i)*.55);
  e.cd-=dt;
  if(dragon){e.fire=(e.fire??4)-dt;if(e.fire<=0&&owner()&&t&&!air){e.fire=9;ignite(t)}}
  if(e.cd>0||!owner())return;
  const live=t&&D(e,t)<=48;
  if(dragon){
    e.shots=(e.shots||0)+1;
    if(s&&D(e,s)<=55&&(!live||e.shots%3===0)){e.cd=1.8;shoot(e,1.1,s,0xff6600,true);bombs.push({s,t:D(e,s)/23})}
    else if(live){e.cd=1.8;shoot(e,1.1,t,0x84cc16,true)}
  }else if(live){e.cd=1.7;const rider=e.g.children.find(c=>c.legs);if(rider)rider.rotation.y=Math.atan2(t.x-e.x,t.z-e.z)-e.g.rotation.y;shoot(e,.8,t,0x38bdf8)}}
const uBomb=update;update=function(dt){uBomb(dt);if(!CASTLE||!playing){bombs=[];return}
  bombs=bombs.filter(b=>{if((b.t-=dt)>0)return true;const o=b.s.o;if(o.hp>0){o.hp=Math.max(0,o.hp-b.s.d);if(!o.hp)refresh()}return false})};
const hud=document.createElement('div');hud.style.cssText='position:fixed;left:50%;bottom:130px;transform:translateX(-50%);z-index:20;display:none;direction:rtl;padding:4px 12px;border-radius:99px;background:#111c33dd;color:#fde68a;font:12px Vazirmatn,sans-serif;pointer-events:none';document.body.appendChild(hud);
const uAI=update;update=function(dt){uAI(dt);
  const on=CASTLE&&playing&&ST.find(t=>t.hp>0&&(t.kind==='gh'?Math.abs(P.x)<10.3&&P.z>WZ-18.3&&P.z<WZ+2.6&&py>6:t.kind==='tw'?Math.hypot(P.x-t.x,P.z-t.z)<9.9&&py>6:Math.abs(P.x-t.x)<5&&Math.abs(P.z-t.z)<5&&py>6));
  const q=CASTLE&&playing&&!on&&Math.abs(P.z-WZ)<16&&segs.find(q=>P.x>=q.a&&P.x<q.b);
  hud.style.display=on||q?'block':'none';
  if(on){const n=v=>Math.max(0,Math.ceil(v));hud.textContent=on.kind==='gh'?'🚪 جان دروازه: '+n(gate.hp)+' / 10000 | 🏰 برج دروازه: '+n(on.hp)+' / '+on.max:(on.kind==='tw'?'🏰 برج ':'🕌 برج دیده‌بانی ')+fa(towerNo(on))+': '+n(on.hp)+' / '+on.max}
  else if(q)hud.textContent='🧱 دیوار '+fa(segs.indexOf(q)+1)+': '+fa(Math.max(0,Math.ceil(q.hp)))+' / '+fa(1600);
  if(!CASTLE||!playing)return;now+=dt;burnFires(dt);
  /* حمله‌ی ۳۰٪ سریع‌تر و بدون بالا رفتن از دیوار */
  for(const z of zombies){z.cd-=dt*.3;z.bowCd-=dt*.3;z.climb=z.climbing=z.canRoofJump=false}
  for(const e of[...skelBirds,...zombieDragons])e.cd-=dt*.3;const list=targets();
  skelBirds.forEach((e,i)=>flyer(e,i,dt,false,list));zombieDragons.forEach((e,i)=>flyer(e,i,dt,true,list))};
/* اژدهای زامبی: بدون هدف زنده، دیوار ضعیف‌تر را آتش می‌زند */
const uDr=update;update=function(dt){uDr(dt);if(!CASTLE||!playing||!owner())return;
  for(const e of zombieDragons){if(e.dead||(e.ai&&e.ai.seen)||!(e.fire<=0))continue;
    const q=segs.filter(q=>q.hp>0&&Math.abs((q.a+q.b)/2-e.x)<30&&Math.abs(e.z-WZ)<45).sort((a,b)=>a.hp-b.hp)[0];
    if(q){e.fire=12;ignite({x:(q.a+q.b)/2,y:0,z:WZ-3})}}};
const ig=ignite;ignite=function(t){ig(t);if(isOnlineRoom()&&isRoomOwner())xSend({type:'fire',x:t.x,y:t.y,z:t.z})};
const fm=NET.onmessage;NET.onmessage=ev=>{if(fm)fm(ev);const d=ev.data;if(d&&d.type==='fire'&&d.code===currentRoomCode&&playing&&!isRoomOwner())ig(d)};
/* تیر سربازها، حرکت دست و پا، برق ضربه و جان سازه‌ها یکسان برای همه */
const sf=shotFx;shotFx=function(a,b){sf(a,b);if(isOnlineRoom()&&isRoomOwner())xSend({type:'tfx',a:a.toArray(),b:b.toArray()})};
const tm=NET.onmessage;NET.onmessage=ev=>{if(tm)tm(ev);const d=ev.data;if(d&&d.type==='tfx'&&d.code===currentRoomCode&&playing&&!isRoomOwner())sf(new THREE.Vector3(...d.a),new THREE.Vector3(...d.b))};
const pose=m=>[m.arms[0].rotation.x,m.arms[1].rotation.x,m.legs[0].rotation.x,m.legs[1].rotation.x],setPose=(m,v)=>{if(m&&v){m.arms[0].rotation.x=v[0];m.arms[1].rotation.x=v[1];m.legs[0].rotation.x=v[2];m.legs[1].rotation.x=v[3]}};
const pE=netExtra;netExtra=()=>({...pE(),st:ST.map(t=>t.hp),ap:allies.map(pose),zp:zombies.map(z=>[...pose(z),z.skin.emissive.getHex()])});
const pA=applyWorldState;applyWorldState=function(ws){pA(ws);if(isRoomOwner()||!ws.ap)return;
  ws.ap.forEach((v,i)=>setPose(allies[i],v));ws.zp.forEach((v,i)=>{const z=zombies[i];if(z){setPose(z,v);z.skin.emissive.setHex(v[4])}});
  if(CASTLE&&ST.some((t,i)=>t.hp!==ws.st[i])){const k=()=>ST.map(t=>t.hp>0).join(),o=k();ST.forEach((t,i)=>t.hp=ws.st[i]);if(k()!==o)refresh()}};
/* نوار جان */
const bars=new Map();
function bar(key,parent,x,y,z,ratio,w,color){let b=bars.get(key);
  if(!b){const c=document.createElement('canvas');c.width=64;c.height=10;const t=new THREE.CanvasTexture(c),sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true}));b={c,t,sp,v:-1};bars.set(key,b)}
  if(b.sp.parent!==parent)parent.add(b.sp);b.sp.position.set(x,y,z);b.sp.scale.set(w,w*.16,1);b.sp.visible=true;b.seen=1;
  const v=Math.round(Math.max(0,Math.min(1,ratio))*60);if(v!==b.v){b.v=v;const g=b.c.getContext('2d');g.fillStyle='#111827';g.fillRect(0,0,64,10);g.fillStyle=color||(v>36?'#22c55e':v>18?'#f59e0b':'#ef4444');g.fillRect(2,2,v,6);b.t.needsUpdate=true}}
setInterval(()=>{bars.forEach(b=>b.seen=0);
  if(playing){
    for(const a of allies)if(a.visible&&!a.dead)bar(a,a,0,2.95,0,a.hp/a.maxHp,1.1);
    if(imamMorteza&&imamMorteza.visible&&!imamMorteza.dead)bar(imamMorteza,imamMorteza,0,2.95,0,imamMorteza.hp/imamMorteza.maxHp,1.1);
    if(isOnlineRoom())for(const p of Object.values(remotePlayers))if(p.mesh)bar(p.mesh,p.mesh,0,2.95,0,(p.hp??100)/(p.mx||100),1.1);
    if(CASTLE){ST.forEach(t=>t.hp>0&&bar(t,G,t.x,t.kind==='min'?36:H+6,t.z,t.hp/t.max,2.9,'#facc15'));segs.forEach(q=>{const [a,b]=sgSpan(q);q.hp>0&&bar(q,G,(a+b)/2,H+3.6,WZ,q.hp/1600,2.1,'#facc15')})}
  }
  bars.forEach(b=>{if(!b.seen)b.sp.visible=false})},120);
for(const k of[-1,1]){const t=ST.find(t=>t.kind==='min'&&t.x===k*17),a=new THREE.Vector3(zipSpot(k).x,MED_ROOF.y+2.2,zipSpot(k).z),b=new THREE.Vector3(k*17,24.2,CZ+3);
  const m=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,a.distanceTo(b),6),M(0xfacc15));m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());G.add(m);t.meshes.push(m)}
/* نقش‌ها: غول اسکلت فقط نزدیک‌زن، هر سومین غول زامبی تیرانداز سنگین */
function setBow(z,on){if(!!z.hasBowEnemy===on&&(!on||z.arms[0].children.length>1))return;
  if(on){const b=makeBow();b.position.set(0,-.55,.15);z.arms[0].add(b)}else z.arms[0].children.slice(1).forEach(c=>z.arms[0].remove(c));z.hasBowEnemy=on}
const wAI=castleWave;castleWave=function(){wAI();let n=0;for(const z of zombies)if(z.sc>1.5&&!z.boss)setBow(z,!z.isSkeleton&&n++%3===0)};
const nR=netExtra;netExtra=()=>({...nR(),rs:[down,lost]});
const aR=applyWorldState;applyWorldState=function(ws){aR(ws);if(!isRoomOwner()&&ws.rs){down=[...ws.rs[0]];lost=ws.rs[1]}};
var TRAIN=[10,15,20,30,0,12,18,25,25,35];KINDS.slice(0,4).forEach((K,i)=>K.d+=' | آموزش '+fa(TRAIN[i])+' ثانیه');
KINDS.slice(0,4).forEach(K=>K.d+=' | ❤️ '+K.hp+' | ⚔️ '+((K.dmg||1)*.8).toFixed(1)+' | ⏱ '+(K.rate||.85)+'ث | 🛡️ '+K.ar*100+'٪'+(K.range?' | 🎯 '+K.range+'م':'')+' | 👟 '+K.spd);
/* تعمیر و هشدار */
function structures(){
  const side=x=>(x>0?'شرقی':'غربی');
  return [{id:'g',n:'دروازه',hp:gate.hp,max:10000,c:40,x:0,z:GZ,o:gate},
    ...segs.map((q,i)=>({id:'s'+i,n:'دیوار '+fa(i+1),hp:q.hp,max:1600,c:15,x:q.x,z:WZ,o:q})),
    ...ST.map((t,i)=>({id:'t'+i,n:(t.kind==='gh'?'برج دروازه':(t.kind==='tw'?'برج ':'برج دیده‌بانی ')+towerNo(t)),hp:t.hp,max:t.max,c:t.kind==='tw'?25:t.kind==='gh'?30:20,x:t.x,z:t.z,o:t}))]}
const repCost=q=>Math.ceil(q.c*(1-Math.max(0,q.hp)/q.max)*(q.hp<=0?2:1));
function repair(id){const q=structures().find(q=>q.id===id);if(!q||(id==='g'&&!ST.some(t=>t.kind==='gh'&&t.hp>0)))return;
  const dead=q.hp<=0;q.o.hp=q.max;refresh();if(!dead)return;
  /* کسی داخل دیوار بازسازی‌شده گیر نکند */
  for(const z of zombies){const p=z.position;if(p.y<H-1&&!free(p.x,p.z,.3,p.y))p.z=WZ-(id[0]==='s'?3.4:15)}
  if(py<H-1&&!free(P.x,P.z,.4,py))P.z=WZ+(id[0]==='s'?3.4:11)}
const panel=()=>{const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:9460;display:none;align-items:center;justify-content:center;background:#0009;direction:rtl;font:13px Vazirmatn,sans-serif;color:#fff';document.body.appendChild(d);['pointerdown','touchstart','mousedown'].forEach(e=>d.addEventListener(e,v=>v.stopPropagation()));return d};
const card=(d,title)=>{d.style.display='flex';d.innerHTML='';const c=document.createElement('div');c.style.cssText='background:#111c33;border:2px solid #e8c04a;border-radius:16px;padding:14px;width:min(92vw,360px);max-height:80vh;overflow:auto;text-align:center';const h=document.createElement('b');h.textContent=title;c.appendChild(h);d.appendChild(c);return c};
const btn=(c,t,f)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.style.cssText='display:block;width:100%;margin-top:8px;padding:10px;border-radius:10px;border:1px solid #fde68a;background:#1e293b;color:#fff;font:inherit';b.onclick=f;c.appendChild(b)};
const fix=panel(),report=panel();
function openRepair(){if(document.exitPointerLock)document.exitPointerLock();const c=card(fix,'🔧 تعمیر | سکه: '+fa(coins)),gh=ST.some(t=>t.kind==='gh'&&t.hp>0);
  const list=structures().filter(q=>q.hp<q.max&&(q.id!=='g'||gh)).sort((a,b)=>a.hp/a.max-b.hp/b.max);
  for(const q of list)btn(c,`${q.n}: ${fa(Math.round(Math.max(0,q.hp)/q.max*100))}٪ | ${q.hp<=0?'بازسازی':'تعمیر'} ${fa(repCost(q))} سکه${q.hp<=0&&rbWait(q.id)>0?' | ⏳ '+rbTxt(q.id):''}`,()=>{if(q.hp<=0&&rbWait(q.id)>0)return say('بازسازی هنوز ممکن نیست: '+rbTxt(q.id),2);const k=repCost(q);if(coins<k)return say('سکه‌ی کافی نداری.',2);coins-=k;updateFoodCoinHUD();send('rep:'+q.id);say(q.n+' تعمیر شد.',2);fix.style.display='none'});
  btn(c,'بستن',()=>fix.style.display='none')}
const bFix=document.createElement('button');bFix.textContent='🔧 تعمیر';bFix.style.cssText=bOpen.style.cssText;document.body.appendChild(bFix);bFix.onclick=openRepair;
const warn=document.createElement('div');warn.style.cssText='position:fixed;left:50%;bottom:170px;transform:translateX(-50%);z-index:20;display:none;direction:rtl;padding:6px 14px;border-radius:12px;background:#b91c1cee;color:#fff;font:700 13px Vazirmatn,sans-serif;text-align:center;pointer-events:none';document.body.appendChild(warn);
/* گزارش آخر موج */
let rk={},base=0,wv=-1,dl=0,warned=new Set();
const nh=netOwnerHit;netOwnerHit=d=>{const b=kills;nh(d);if(kills>b)rk[d.from]=(rk[d.from]||0)+kills-b};
function showReport(r){const c=card(report,'📜 گزارش مرحله‌ی '+fa(r.wave)),me=isOnlineRoom()?myUsername:'جلالی';
  const line=t=>{const p=document.createElement('div');p.textContent=t;p.style.marginTop='6px';c.appendChild(p)};
  r.players.forEach(([n,k])=>line(`${n}: ${fa(k)} کشته`));
  line(`⚔️ کشته به دست سربازها: ${fa(r.sk)}`);line(`💀 سرباز از دست رفته: ${fa(r.lost)} (برمی‌گردند: ${fa(r.back)})`);
  if(r.best){line(`🏅 بهترین مدافع: ${r.best} (+۱۰ سکه)`);if(r.best===me){coins+=10;updateFoodCoinHUD()}}
  btn(c,'ادامه',()=>report.style.display='none');setTimeout(()=>report.style.display='none',12000)}
function makeReport(){bury();const me=isOnlineRoom()?myUsername:'جلالی',others=Object.values(rk).reduce((a,b)=>a+b,0);
  const players=Object.entries({...rk,[me]:Math.max(0,kills-base-others)}).sort((a,b)=>b[1]-a[1]);
  const g=down.filter(k=>k===4).length;
  return {wave,players,sk:soldierKills,lost:down.length,back:Math.round(g/2)+Math.round((down.length-g)/2),best:players[0][1]>0?players[0][0]:null}}
const rm=NET.onmessage;NET.onmessage=ev=>{if(rm)rm(ev);const d=ev.data;if(d&&d.type==='report'&&d.code===currentRoomCode&&playing&&!isRoomOwner())showReport(d.r)};
setInterval(()=>{
  if(!CASTLE||!playing){bFix.style.display=warn.style.display=fix.style.display=report.style.display='none';wv=-1;dl=0;dangerList=[];warned.clear();return}
  const host=!isOnlineRoom()||isRoomOwner();
  if(host){if(wv<0||wave!==wv){wv=wave;base=kills;rk={};soldierKills=0}
    if(dl<=0&&waveDelay>0&&wave>0){const r=makeReport();showReport(r);if(isOnlineRoom())xSend({type:'report',r})}
    dl=waveDelay}
  const all=structures();dangerList=all.filter(q=>q.hp>0&&q.hp<q.max*.3);
  for(const q of all){if(q.hp>=q.max*.3)warned.delete(q.id);else if(q.hp>0&&!warned.has(q.id)){warned.add(q.id);beep(220,'sawtooth',.5)}}
  warn.style.display=dangerList.length?'block':'none';
  warn.textContent='⚠️ در خطر: '+dangerList.slice(0,3).map(q=>q.n).join('، ');
  warn.style.opacity=Date.now()%800<400?1:.6;
  bFix.style.top=((parseInt(bOpen.style.top)||128)+52)+'px';
  bFix.style.display=all.some(q=>q.hp<q.max)?'block':'none';
},250);
const tAI=addTroop;addTroop=function(k=0){const n=allies.length;tAI(k);if(allies.length>n){const a=allies[n];a.dmg=(a.dmg||1)*.8}};
const eAI=netExtra;netExtra=()=>({...eAI(),bw:CASTLE?zombies.map(z=>z.hasBowEnemy?1:0):null});
const aAI=applyWorldState;applyWorldState=function(ws){aAI(ws);if(CASTLE&&ws.bw)ws.bw.forEach((v,i)=>zombies[i]&&setBow(zombies[i],!!v))};
}

/* ===== افزوده‌ها: پله، مسیریابی سربازها، شماره‌ی سازه‌ها، آمار، خبر مرگ ===== */
function stepUp(x,z){if(!CASTLE||inBasement)return 0;const ax=Math.abs(x),d=z-WZ;
  return (ax>9.5&&ax<13&&d>2&&d<15)||(ax>SO+25&&ax<SO+37.5&&d>2&&d<12)?1.5:0}
let pathBudget=0;(function tick(){pathBudget=4;requestAnimationFrame(tick)})();
function findPath(p,tx,ty,tz,minY=-1e9){
  const door=doorS[4];doorS[4]=-9;
  const cost=(x,y,z)=>Math.hypot(tx-x,tz-z)+Math.abs(ty-y)*2;
  const start={x:p.x,y:p.y,z:p.z,g:0,h:cost(p.x,p.y,p.z)},heap=[],seen=new Map();let best=start,count=0;
  const push=n=>{n.f=n.g+n.h*1.3;let i=heap.push(n)-1;while(i){const j=(i-1)>>1;if(heap[j].f<=n.f)break;heap[i]=heap[j];i=j}heap[i]=n};
  const pop=()=>{const top=heap[0],n=heap.pop();if(heap.length){let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=n.f)break;heap[i]=heap[c];i=c}heap[i]=n}return top};
  push(start);
  while(heap.length&&count++<7000){const n=pop();if(n.h<best.h)best=n;if(n.h<1)break;
    for(const [dx,dz] of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const x=Math.round(n.x)+dx,z=Math.round(n.z)+dz,y=castleFloor(x,z,n.y);
      if(n.y-y>1.5||y<minY)continue;
      const k=x+','+z+','+Math.round(y),g=n.g+Math.hypot(x-n.x,z-n.z);
      if(seen.has(k)&&seen.get(k)<=g)continue;
      if(!free(x,z,.3,Math.max(y,n.y)+.9)||railed(x,z,y,n.x,n.z))continue;
      seen.set(k,g);push({x,y,z,g,h:cost(x,y,z),from:n})}}
  doorS[4]=door;
  const path=[];for(let n=best;n.from;n=n.from)path.unshift(n);
  if(best.h<1.5)path.push({x:tx,z:tz});
  path.h=best.h;
  return path}
function walk3d(a,tx,ty,tz,v){
  const p=a.position,now=performance.now(),g=a.goal;
  if((!a.path||!g||Math.hypot(g.x-tx,g.z-tz)>1.2||Math.abs(g.y-ty)>1||now-a.pathAt>3000)&&pathBudget>0){
    pathBudget--;const moved_=!g||Math.hypot(g.x-tx,g.z-tz)>1.2||Math.abs(g.y-ty)>1,next=findPath(p,tx,ty,tz,a.minY);
    while(next.length>1&&clearWalk(p,next[1]))next.shift();
    /* مسیر ناقصی که نزدیک‌تر نمی‌کند باعث رفت‌وبرگشت می‌شد: همان‌جا می‌ایستد */
    if(moved_||next.h<1.5||next.h<a.bestH-.5){a.bestH=next.h;a.path=next}else a.path=[];
    a.goal={x:tx,y:ty,z:tz};a.pathAt=now+Math.random()*500}
  const path=a.path;if(!path)return false;let moved=false;
  while(path.length&&v>.001){const n=path[0],dx=n.x-p.x,dz=n.z-p.z,l=Math.hypot(dx,dz);
    if(l<=v){p.x=n.x;p.z=n.z;v-=l;path.shift()}else{p.x+=dx/l*v;p.z+=dz/l*v;v=0}
    if(l>.01){a.rotation.y=Math.atan2(dx,dz);moved=true}
    p.y=castleFloor(p.x,p.z,p.y)}
  return moved}
function clearWalk(p,n){const door=doorS[4];doorS[4]=-9;let x=p.x,z=p.z,y=p.y,ok=true;
  const s=Math.ceil(Math.hypot(n.x-x,n.z-z)/.35),dx=(n.x-x)/s,dz=(n.z-z)/s;
  for(let i=0;i<s&&ok;i++){const ny=castleFloor(x+dx,z+dz,y);ok=y-ny<=1.5&&free(x+dx,z+dz,.3,Math.max(y,ny)+.9)&&!railed(x+dx,z+dz,ny,x,z);x+=dx;z+=dz;y=ny}
  doorS[4]=door;return ok&&(n.y===undefined||Math.abs(n.y-y)<1)}
/* تیرانداز بی‌دید: چند قدم راست/چپ/جلو/عقب تا بتواند بزند */
function adjust(a,dt){
  a.adjT=(a.adjT??Math.random())-dt;if(a.adjT>0)return;a.adjT=1+Math.random()*.5;
  const p=a.position,range=a.range||0;let t=null,d=range+6;
  if(a.post&&range&&!(a.train>0))for(const z of zombies){if(z.dead)continue;const l=Math.hypot(z.position.x-p.x,z.position.z-p.z);if(l<d){d=l;t=z}}
  if(!t){a.nudge=null;return}
  const ok=o=>Math.hypot(t.position.x-o.x,t.position.z-o.z)<range&&canShoot({position:o},t);
  if(ok(p)){if(a.nudge)a.nudge={x:p.x,y:p.y,z:p.z};return}
  if(a.nudge&&Math.hypot(a.nudge.x-p.x,a.nudge.z-p.z)>.3&&ok(a.nudge))return;
  a.nudge=null;
  const k=Math.sign(t.position.x-p.x)||1;
  for(const r of[1,2,3])for(const [dx,dz] of[[k,0],[-k,0],[0,-1],[k,-1],[-k,-1],[0,1]]){
    const x=p.x+dx*r,z=p.z+dz*r,y=castleFloor(x,z,p.y),o={x,y,z};
    if(Math.abs(y-p.y)<.6&&ok(o)&&clearWalk(p,o)){a.nudge=o;return}}
}
const towerNo=t=>ST.filter(o=>o.kind===t.kind).sort((a,b)=>a.x-b.x).indexOf(t)+1;
function numTag(text,x,y,z){const c=document.createElement('canvas');c.width=320;c.height=80;const g=c.getContext('2d');
  g.fillStyle='#111c33dd';g.fillRect(0,0,320,80);g.fillStyle='#fde68a';g.font='bold 40px Tahoma';g.textAlign='center';g.textBaseline='middle';g.direction='rtl';g.fillText(text,160,42);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c)}));s.position.set(x,y,z);s.scale.set(4.8,1.2,1);G.add(s)}
for(const t of ST){if(t.kind==='tw')numTag('برج '+fa(towerNo(t)),t.x,H+6,t.z);if(t.kind==='min')numTag('برج دیده‌بانی '+fa(towerNo(t)),t.x,36.5,t.z)}
/* چهره‌ی یکسان برای همه در آنلاین + آمار میزبان */
const nE=netExtra;netExtra=()=>{const w=nE();if(w.c){w.c.ls=LOOK_SEED;w.c.dc=down.length+lost}return w};
let hostDead=0;const nA=applyWorldState;applyWorldState=function(ws){const c=ws.c;
  if(c&&CASTLE){hostDead=c.dc||0;if(c.ls!==undefined&&c.ls!==LOOK_SEED){LOOK_SEED=c.ls;troops().forEach(t=>{scene.remove(t);allies.splice(allies.indexOf(t),1)})}}nA(ws)};
const nR=reset;reset=function(...x){LOOK_SEED=Math.random()*1000;deadPlayers.clear();return nR(...x)};
const deadPlayers=new Map(),toasts=document.createElement('div');
toasts.style.cssText='position:fixed;top:calc(8px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:9500;pointer-events:none;direction:rtl;font:13px Vazirmatn,sans-serif;text-align:center';document.body.appendChild(toasts);
const dm0=NET.onmessage;NET.onmessage=ev=>{if(dm0)dm0(ev);const d=ev.data;if(d&&d.type==='died'&&d.code===currentRoomCode&&d.name!==myUsername){
  deadPlayers.set(d.name,Date.now());const e=document.createElement('div');e.textContent='☠️ پلیر '+d.name+' مرد';e.style.cssText='background:#7f1d1ddd;color:#fff;padding:4px 12px;border-radius:99px;margin-bottom:4px';toasts.appendChild(e);setTimeout(()=>e.remove(),5000)}};
setInterval(()=>{if(!playing)return;
  const list=CASTLE?troops():allies,host=!isOnlineRoom()||isRoomOwner();
  for(const [n,at] of[...deadPlayers])if(remotePlayers[n]&&remotePlayers[n].lastSeen>at+1500)deadPlayers.delete(n);
  const others=cmdPlayers().filter(q=>q.n!==meName()&&!deadPlayers.has(q.n)).length;
  const live=list.filter(a=>!a.dead&&a.visible).length+others+(hp>0||downed?1:0);
  const dead=list.filter(a=>a.dead).length+(CASTLE?(host?down.length+lost:hostDead):0)+deadPlayers.size+(hp>0||downed?0:1);
  $('cntTxt').textContent='🟢 زنده: '+fa(live)+' | 💀 مرده: '+fa(dead)},500);

/* ===== فاصله‌ی بین پلیرها و سربازها + احیای هم‌تیمی ===== */
var downed=null;
const GAP=.75;
function separate(dt){
  const others=Object.values(isOnlineRoom()?remotePlayers:{}),bots=allies.filter(a=>a.visible&&!a.dead&&!(a.train>0));
  const away=(p,q)=>{if(Math.abs((q.y||0)-p.y)>1)return null;let dx=p.x-q.x,dz=p.z-q.z,d=Math.hypot(dx,dz);if(d>=GAP)return null;
    if(d<.01){dx=Math.random()-.5;dz=Math.random()-.5;d=Math.hypot(dx,dz)}const s=Math.min(GAP-d,3*dt)/d;return [dx*s,dz*s]};
  if(!downed&&!mounted&&!mountedDragon){const me_={x:P.x,y:py,z:P.z};
    for(const q of[...others.filter(o=>!o.down),...bots.map(a=>a.position)]){const v=away(me_,q);if(v)move(P,v[0]*.5,v[1]*.5,.4,py)}}
  if(isOnlineRoom()&&!isRoomOwner())return;
  const people=[{x:P.x,y:py,z:P.z},...others];
  for(const a of bots){const p=a.position;let x=0,z=0;
    for(const q of[...people,...bots.filter(b=>b!==a).map(b=>b.position)]){const v=away(p,q);if(v){x+=v[0]*.5;z+=v[1]*.5}}
    if(!x&&!z)continue;
    if(CASTLE){const nx=p.x+x,nz=p.z+z,y=castleFloor(nx,nz,p.y);if(Math.abs(y-p.y)<.6&&free(nx,nz,.3,p.y+.9)&&!railed(nx,nz,y,p.x,p.z))p.set(nx,y,nz)}
    else move(p,x,z,.35,p.y)}}
const up0=update;update=function(dt){up0(dt);if(playing)separate(dt)};
let helper=null,reviving=null;
const mates=()=>Object.values(remotePlayers).filter(r=>Date.now()-r.lastSeen<3000&&!deadPlayers.has(r.name));
function toast(t){const e=document.createElement('div');e.textContent=t;e.style.cssText='background:#7f1d1ddd;color:#fff;padding:4px 12px;border-radius:99px;margin-bottom:4px';toasts.appendChild(e);setTimeout(()=>e.remove(),4000)}
function downTick(dt){
  if(!downed){if(!isOnlineRoom()||!mates().some(r=>!r.down))return false;
    downed={t:30,p:0,by:null};helper=null;mounted=false;mountedDragon=false;say('💔 زخمی شدی! ۳۰ ثانیه فرصت داری تا هم‌تیمی احیات کند.',4)}
  hp=0;
  downed.by=helper&&Date.now()-helper.at<600?helper.n:null;
  if(downed.by){downed.p+=dt;if(downed.p>=7){downed=null;helper=null;hp=50;say('💚 هم‌تیمی احیات کرد!',3)}return true}
  downed.p=0;downed.t-=dt;
  if(downed.t<=0){downed=null;return false}
  return true}
const rvBtn=document.createElement('button');
rvBtn.style.cssText='position:fixed;left:50%;bottom:calc(180px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:9300;display:none;padding:10px 20px;border-radius:99px;border:2px solid #86efac;background:#14532dee;color:#fff;font:15px Vazirmatn,sans-serif;direction:rtl';
document.body.appendChild(rvBtn);
['pointerdown','touchstart','mousedown'].forEach(n=>rvBtn.addEventListener(n,e=>e.stopPropagation()));
const sendRv=(to,on)=>xSend({type:'revive',to,on});
const nearDown=()=>downed?null:Object.values(remotePlayers).find(r=>r.down&&Date.now()-r.lastSeen<1500&&Math.hypot(r.x-P.x,r.z-P.z)<2.2&&Math.abs(r.y-py)<1.5);
rvBtn.onclick=()=>{if(reviving){sendRv(reviving,false);reviving=null}else{const r=nearDown();if(r)reviving=r.name}};
addEventListener('keydown',e=>{if(e.code==='KeyH'&&!e.repeat&&rvBtn.style.display!=='none'&&!/INPUT|TEXTAREA/.test(e.target.tagName))rvBtn.onclick()});
const rings=new Map();
function drawRing(key,x,y,z,t){let s=rings.get(key);
  if(!s){const c=document.createElement('canvas');c.width=c.height=96;s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));s.scale.set(.75,.75,1);s.c=c;scene.add(s);rings.set(key,s)}
  s.position.set(x+.9,y+1.1,z);s.seen=true;s.visible=true;
  const g=s.c.getContext('2d');g.clearRect(0,0,96,96);g.fillStyle='#000a';g.beginPath();g.arc(48,48,44,0,7);g.fill();
  g.strokeStyle=t>10?'#22c55e':'#ef4444';g.lineWidth=9;g.beginPath();g.arc(48,48,38,-Math.PI/2,-Math.PI/2+Math.PI*2*t/30);g.stroke();
  g.fillStyle='#fff';g.font='bold 34px Tahoma';g.textAlign='center';g.textBaseline='middle';g.fillText(fa(Math.ceil(t)),48,50);s.material.map.needsUpdate=true}
setInterval(()=>{
  rings.forEach(s=>s.seen=false);
  if(playing){
    if(downed)drawRing('me',P.x,py,P.z,downed.t);
    for(const r of Object.values(remotePlayers))if(r.down&&Date.now()-r.lastSeen<1500)drawRing(r.name,r.x,r.y,r.z,r.down.t)}
  rings.forEach(s=>{if(!s.seen)s.visible=false});
  const near=playing&&nearDown();
  if(reviving&&(!near||near.name!==reviving)){sendRv(reviving,false);reviving=null}
  if(reviving)sendRv(reviving,true);
  rvBtn.style.display=near?'block':'none';
  if(near){const p=near.down.by===myUsername?near.down.p:0;
    rvBtn.textContent=reviving?'✖ لغو احیا ('+fa(Math.max(0,Math.ceil(7-p)))+' ثانیه)':'💚 احیای '+near.name+(matchMedia('(any-pointer:fine)').matches?' — دکمه‌ی H':'')}
},100);
const rv0=NET.onmessage;NET.onmessage=ev=>{if(rv0)rv0(ev);const d=ev.data;if(!d||d.code!==currentRoomCode||d.name===myUsername)return;
  if(d.type==='revive'&&d.to===myUsername){if(d.on){if(!helper||helper.n===d.name||Date.now()-helper.at>600)helper={n:d.name,at:Date.now()}}else if(helper&&helper.n===d.name)helper=null}
  if(d.type==='pos'){const r=remotePlayers[d.name];if(!r)return;if(d.dn&&!r.down)toast('💔 پلیر '+d.name+' زخمی شد');r.down=d.dn||null;
    r.mesh.rotation.order='YXZ';r.mesh.rotation.x=r.down?-Math.PI/2:0;if(r.down)r.mesh.position.y+=.25}};
const tg0=targets;targets=function(){return tg0().filter(t=>t.id==='me'?!downed:!(t.pl&&remotePlayers[t.id.slice(1)]?.down))};
const rs0=reset;reset=function(...x){downed=null;helper=reviving=null;return rs0(...x)};

/* Esc اول پنجره یا نقشه‌ی باز را می‌بندد، بار دوم توقف */
addEventListener('keydown',e=>{if(e.code!=='Escape')return;
  const open=el=>el&&el.style.display&&el.style.display!=='none';let done=true;
  const w=[mapW,wheel,bk,xGiveBox,fix,report,$('xPanel'),$('xChat')].find(open);
  if(e.repeat){}else if(w)w.style.display='none';else if(open($('shopOv')))$('closeShop').click();else if(xBig)xMapSize(false);else done=false;
  if(done){e.preventDefault();e.stopImmediatePropagation()}},true);

;

/* ===== صدا، ذخیره‌ی تک‌نفره، کیفیت پایین، جدول امتیازات ===== */
(()=>{
const store=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v));return true}catch(_){return null}};
const stop=el=>['pointerdown','touchstart','mousedown'].forEach(n=>el.addEventListener(n,e=>e.stopPropagation()));
/* --- صدا --- */
let bus,noise,last={};
function ready(){if(!ac)return false;if(!bus){bus=ac.createDynamicsCompressor();bus.connect(ac.destination);noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}return true}
function env(v,dur,t,att=.005){const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+dur);g.connect(bus);return g}
function tone(type,f,f2,v,dur,delay=0,att,lp){const t=ac.currentTime+delay,o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);let n=o;if(lp){const q=ac.createBiquadFilter();q.frequency.value=lp;o.connect(q);n=q}n.connect(env(v,dur,t,att));o.start(t);o.stop(t+dur+.05)}
function hiss(type,f,f2,v,dur){const t=ac.currentTime,s=ac.createBufferSource(),q=ac.createBiquadFilter();s.buffer=noise;q.type=type;q.frequency.setValueAtTime(f,t);q.frequency.exponentialRampToValueAtTime(f2,t+dur);s.connect(q);q.connect(env(v,dur,t));s.start(t);s.stop(t+dur)}
const near=p=>{if(!p)return 1;const d=Math.hypot(p.x-P.x,(p.y||0)-py,p.z-P.z);return d<4?1:Math.pow(Math.max(0,1-(d-4)/45),2)};
function sfx(k,p){if(!ready())return;const v=near(p),now=performance.now();if(v<.01||now-(last[k]||0)<70)return;last[k]=now;
  if(k==='clash'){hiss('highpass',3500,2500,.18*v,.12);tone('square',1900,1500,.04*v,.18);tone('triangle',2700,2300,.07*v,.25)}
  if(k==='hit'){tone('sine',170,50,.3*v,.14);hiss('lowpass',900,200,.22*v,.1)}
  if(k==='arrow'){hiss('bandpass',2800,700,.3*v,.25);tone('triangle',320,110,.14*v,.12)}
  if(k==='swing')hiss('bandpass',500,1800,.14*v,.16)}
const horn=()=>{if(!ready())return;[[196,0,.45],[262,.45,.45],[330,.9,1.2]].forEach(([f,d,l])=>{for(const m of[1,1.006])tone('sawtooth',f*m,f*m*.99,.07,l,d,.08,1100)})};
const seen=new WeakMap();
function watch(e,p){const o=seen.get(e),n={hp:e.hp,at:e.atkAt};seen.set(e,n);if(!o||!playing||paused)return;
  if(n.hp<o.hp)sfx('hit',p);if(n.at!==o.at&&!e.post&&!e.hasBowEnemy)sfx('clash',p)}
let lw=0,ls=0,lh=100,beat=0;
setInterval(()=>{zombies.forEach(z=>watch(z,z.position));allies.forEach(a=>{if(a.visible)watch(a,a.position)});[...skelBirds,...zombieDragons].forEach(e=>watch(e,e));
  if(playing&&!paused){if(swing>ls&&!(weapon==='bow'&&hasBow))sfx('swing');if(hp<lh)sfx('hit')}ls=swing;lh=hp},60);
setInterval(()=>{if(!playing){lw=0;return}if(paused)return;const foes=zombies.filter(z=>!z.dead);if(!foes.length)return;
  if(wave!==lw){lw=wave;horn()}
  if(!ready())return;const v=.35+.65*Math.max(...foes.map(z=>near(z.position))),i=beat++%8;
  if([0,3,4,6].includes(i)){tone('sine',i?95:80,42,(i?.16:.28)*v,.3);hiss('lowpass',300,80,.1*v,.12)}},280);
const sa=shootArrow;shootArrow=function(...x){if(!downed)sfx('arrow');return sa(...x)};
const sh=shoot;shoot=function(from,...x){sfx('arrow',from.position||from);return sh(from,...x)};
const sf2=shotFx;shotFx=function(a,b){sfx('arrow',a);return sf2(a,b)};
/* --- جدول امتیازات --- */
let S={k:0,a:0,d:0},others={};const mine=new Set(),killed=new WeakSet();
const me=()=>myUsername||'جلالی';
const myKill=e=>{if(e&&!killed.has(e)){killed.add(e);S.k++}};
const nh0=netHit;netHit=function(e,d){nh0(e,d);mine.add(e);if(e.hp<=0)myKill(e)};
setInterval(()=>{for(const e of mine)if(e.hp<=0||e.dead){mine.delete(e);setTimeout(()=>{if(!killed.has(e))S.a++},1500)}},200);
const send=()=>{if(isOnlineRoom())broadcastMP({type:'score',code:currentRoomCode,name:me(),s:S})};
setInterval(()=>{if(playing)send()},2000);
const om=NET.onmessage;NET.onmessage=ev=>{const d=ev.data;
  if(d&&d.type==='bounty'&&d.code===currentRoomCode&&d.to===myUsername){coins+=d.n;updateFoodCoinHUD()}
  if(d&&d.code===currentRoomCode){if(d.type==='kill_credit'&&d.target===myUsername&&!netCredited.has(d.id)){const e=netFind(d.id);if(e)myKill(e);else S.k++}
    if(d.type==='score'&&d.name!==myUsername)others[d.name]=d.s}
  if(om)om(ev)};
const en=end;end=function(win){if(!win){S.d++;send()}return en(win)};
const so=startOnlineMatch;startOnlineMatch=function(...x){S={k:0,a:0,d:0};others={};mine.clear();return so(...x)};
/* --- پنجره‌ها --- */
const panel=document.createElement('div');panel.style.cssText='position:fixed;inset:0;z-index:9700;display:none;align-items:center;justify-content:center;background:#000c;direction:rtl;font-family:Vazirmatn,Tahoma';document.body.appendChild(panel);stop(panel);
function card(title){panel.innerHTML='';const c=document.createElement('div');c.style.cssText='background:#111c33;color:#fff;border:2px solid #e8c04a;border-radius:16px;padding:16px;width:min(92vw,380px);max-height:80vh;overflow:auto;text-align:center';const h=document.createElement('h3');h.textContent=title;c.appendChild(h);panel.appendChild(c);panel.style.display='flex';return c}
function btn(parent,text,fn,bg='#334155'){const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText=`display:block;width:100%;margin:8px 0;padding:11px;border-radius:12px;border:0;color:#fff;background:${bg};font:700 14px Vazirmatn,Tahoma;cursor:pointer`;b.onclick=fn;parent.appendChild(b);return b}
const close=()=>panel.style.display='none';
function board(){const c=card('🏆 جدول امتیازات'),t=document.createElement('table');t.style.cssText='width:100%;text-align:center;line-height:2';c.appendChild(t);
  const row=a=>{const r=t.insertRow();a.forEach(v=>r.insertCell().textContent=v)};row(['بازیکن','کیل','اسیست','مرگ']);
  Object.entries({...(isOnlineRoom()?others:{}),[me()]:S}).sort((a,b)=>b[1].k-a[1].k).forEach(([n,s])=>row([n,fa(s.k),fa(s.a),fa(s.d)]));btn(c,'بستن',close)}
/* --- ذخیره و ادامه --- */
const key=()=>'jalali_saves_'+me(),saves=()=>store(key())||[];
function clearArmy(){for(let i=allies.length-1;i>=0;i--){const a=allies[i];if(a.troop&&a.kind!==4){scene.remove(a);allies.splice(i,1)}}}
function save(){const w=waveDelay>0||!zombies.length?wave:Math.max(0,wave-1);
  const d={at:Date.now(),mode:$('modeSel1').value,wave:w,kills,coins,hp,food,stamina,hasArmor,armorHp,armed,hasBow,weapon,hitCount,beamReady,deathCount,retryWave,arms:JSON.parse(JSON.stringify(ARM)),shield:hasHippocratesShield,quiz:akbarQuizDone,S,
    army:[...hired().filter(a=>!a.dead).map(a=>a.kind),...down.filter(k=>k!==4)],st:ST.map(t=>t.hp),gate:gate.hp,seg:segs.map(q=>q.hp)};
  const ok=store(key(),[d,...saves()].slice(0,10));say(ok?'💾 بازی ذخیره شد (مرحله '+fa(w+1)+')':'⚠️ مرورگر اجازه‌ی ذخیره نداد.',3);$('pauseInfo').textContent=ok?'ذخیره شد.':'ذخیره نشد.'}
function load(d){close();try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(_){}
  $('modeSel1').value=d.mode;$('modeSel1').dispatchEvent(new Event('change'));clearArmy();reset(0);
  ({wave,kills,coins,hp,food,stamina,hasArmor,armorHp,armed,hasBow,weapon,hitCount,beamReady,deathCount,retryWave}=d);
  ARM=JSON.parse(JSON.stringify(d.arms||NOARM));hasHippocratesShield=d.shield;akbarQuizDone=d.quiz;S={...d.S};mine.clear();medCoatMesh.visible=hasArmor;relic.visible=!armed;bowRelic.visible=!hasBow;myBow.visible=hasBow&&weapon==='bow';
  d.army.forEach(k=>addTroop(k));
  if(wave>0){waveDelay=30;kashaniUnlocked=wave>=2;allies.forEach(a=>{if(!a.troop&&(!a.name.includes('کاشانی')||kashaniUnlocked)){a.visible=true;a.position.set(a.side*3.5,0,38)}});spawnHorseIfWave4();spawnDragonIfWave6()}
  if(CASTLE){ST.forEach((t,i)=>t.hp=d.st[i]??t.max);gate.hp=d.gate;segs.forEach((q,i)=>q.hp=d.seg[i]??q.hp);refresh()}
  updateFoodCoinHUD();updateChargeHUD();$('ov').style.display='none';playing=true;paused=false;$('pauseBtn').style.display='block';$('pauseOv').style.display='none';
  say('📂 بازی ذخیره‌شده بارگذاری شد (مرحله '+fa(d.wave+1)+')',4)}
function list(){const c=card('📂 بازی‌های ذخیره‌شده'),a=saves();if(!a.length)c.append('هنوز بازی ذخیره‌شده‌ای نداری.');
  a.forEach((d,i)=>{btn(c,`مود ${fa(+d.mode)} | مرحله ${fa(d.wave+1)} | ${new Date(d.at).toLocaleString('fa-IR')}`,()=>load(d),'#1d4ed8');
    btn(c,'🗑 حذف این سیو',()=>{a.splice(i,1);store(key(),a);list()},'#7f1d1d').style.cssText+=';width:auto;margin:0 auto 10px;padding:4px 12px;font-size:12px'});btn(c,'بازگشت',chooser)}
function chooser(){const c=card('🎮 بازی تک نفره');
  btn(c,'🆕 بازی جدید',()=>{close();clearArmy();deathCount=0;retryWave=0;S={k:0,a:0,d:0};mine.clear();$('go').textContent='شروع بازی'},'#15803d');
  btn(c,'📂 ادامه‌ی بازی‌های قبل',list,'#1d4ed8');btn(c,'بازگشت',()=>{close();$('ovBackBtn').click()})}
const single=$('singleBtn').onclick;$('singleBtn').onclick=function(e){single.call(this,e);chooser()};
/* --- کیفیت پایین: وضوح کمی کمتر و نیمی از چراغ‌های فرعی خاموش --- */
let low=!!store('jalali_lowq');const off=[];
function quality(){R.setPixelRatio(Math.min(devicePixelRatio,low?.8:1.15));fit();
  if(low){let n=0;scene.traverse(o=>{if(o.isPointLight&&o.visible&&n++%2){o.visible=false;off.push(o)}})}else off.splice(0).forEach(o=>o.visible=true)}
const qText=()=>low?'📱 کیفیت: پایین':'✨ کیفیت: معمولی';
const qBtns=[$('resumeBtn').parentNode,$('go').parentNode].map(par=>{const b=document.createElement('button');b.type='button';b.className='mp-btn sec sm';b.textContent=qText();b.onclick=()=>{low=!low;store('jalali_lowq',low);quality();qBtns.forEach(q=>q.textContent=qText())};par.appendChild(b);stop(b);return b});
if(low)quality();
const sv=document.createElement('button');sv.type='button';sv.className='mp-btn green sm';sv.textContent='💾 ذخیره‌ی بازی';sv.onclick=save;$('pauseOv').appendChild(sv);stop(sv);
const sb=document.createElement('button');sb.type='button';sb.className='mp-btn blue sm';sb.textContent='🏆 جدول امتیازات';sb.onclick=board;$('pauseOv').appendChild(sb);stop(sb);
setInterval(()=>sv.style.display=gameMode==='single'?'':'none',200);
})();

;

/* ===== اسلحه‌خانه ===== */
var NOARM={o:['sword'],c:'sword',b:false,s:false},ARM=JSON.parse(JSON.stringify(NOARM));
const WPN={sword:{n:'⚔️ شمشیر افسانه‌ای',c:0,d:1,r:0,m:2},spear:{n:'🔱 نیزه',c:25,d:1,r:1.2,m:2},mace:{n:'🔨 گرز گاوسر',c:30,d:1.5,r:0,m:3},axe:{n:'🪓 تبرزین',c:45,d:2,r:0,m:3},damas:{n:'🗡️ شمشیر دمشقی',c:75,d:2.5,r:.2,m:4}};
function wpn(){return WPN[ARM.c]||WPN.sword}
function bounty(z){if(!z)return 1;if(skelBirds.includes(z))return 6;if(zombieDragons.includes(z))return 15;return z.boss?30:z.rider?4:z.sc>1.1?3:1}
function payCommander(a,z){if(isOnlineRoom()&&!isRoomOwner())return;const n=bounty(z),to=ownerOf(a)||(isOnlineRoom()?myUsername:null);
  if(!isOnlineRoom()||to===myUsername){coins+=n;updateFoodCoinHUD()}else broadcastMP({type:'bounty',to,n,code:currentRoomCode})}
function nearestFoes(fx,fz){const w=wpn(),dist=z=>Math.hypot(z.position.x-P.x,z.position.z-P.z);
  return zombies.filter(z=>{const p=z.position,d=dist(z)||.01;return !z.dead&&d<(mounted?2.95:2.1)+z.sc+w.r&&Math.abs(p.y-py)<2.4&&(d<1||((p.x-P.x)*fx+(p.z-P.z)*fz)/d>.45)&&!wallBlocks(P.x,py+1.1,P.z,p.x,p.y+1.1,p.z)}).sort((a,b)=>dist(a)-dist(b)).slice(0,w.m)}
(()=>{
const box1=document.createElement('div');box1.style.cssText='position:fixed;inset:0;z-index:9460;display:none;align-items:center;justify-content:center;background:#0009;direction:rtl';document.body.appendChild(box1);
['pointerdown','touchstart','mousedown'].forEach(e=>box1.addEventListener(e,v=>v.stopPropagation()));
window.openArmory=function(){if(document.exitPointerLock)document.exitPointerLock();box1.style.display='flex';box1.innerHTML='';
  const c=document.createElement('div');c.style.cssText='width:min(92vw,360px);max-height:88vh;overflow:auto;background:#0f172a;border:2px solid #e8c04a;border-radius:18px;padding:14px;color:#fff;text-align:center;font-family:Vazirmatn,Tahoma';box1.appendChild(c);
  const h=document.createElement('b');h.textContent='🗡️ اسلحه‌خانه | سکه: '+fa(coins);c.appendChild(h);
  const btn=(t,fn)=>{const b=document.createElement('button');b.textContent=t;b.style.cssText='display:block;width:100%;margin-top:8px;padding:11px;border-radius:12px;border:0;background:#1e293b;color:#fff;font:14px Vazirmatn,Tahoma';b.onclick=fn;c.appendChild(b)};
  const pay=p=>{if(coins<p){say('سکه‌ی کافی نداری.',2);return false}coins-=p;updateFoodCoinHUD();return true};
  for(const [k,w] of Object.entries(WPN)){const has=ARM.o.includes(k);
    btn(`${w.n} | آسیب ×${fa(w.d)} | ${fa(w.m)} نفر${w.r?' | برد بیشتر':''} | ${ARM.c===k?'✅ در دست':has?'انتخاب':fa(w.c)+' سکه'}`,()=>{if(!has){if(!pay(w.c))return;ARM.o.push(k)}ARM.c=k;openArmory()})}
  btn('🏹 کمان آرش | آسیب تیر ×۲ | '+(ARM.b?'✅ خریده شده':fa(60)+' سکه'),()=>{if(!ARM.b&&pay(60)){ARM.b=true;openArmory()}});
  btn('🛡️ سپر | آسیب دریافتی ۷۰٪ کمتر هنگام دفاع | '+(ARM.s?'✅ خریده شده':fa(50)+' سکه'),()=>{if(!ARM.s&&pay(50)){ARM.s=true;openArmory()}});
  btn('بستن',()=>box1.style.display='none')};
/* ظاهر سلاح انتخابی در دست */
function mesh(k){const g=new THREE.Group(),b=(w,h,d,c,y,x=0)=>box(w,h,d,c,x,y,0,g);
  if(k==='spear'){b(.06,2.2,.06,0x6b4226,.6);b(.12,.34,.05,0xd1d5db,1.85)}
  if(k==='mace'){b(.08,1,.08,0x6b4226,.45);b(.34,.34,.34,0x9ca3af,1.05);for(const x of[-.23,.23])b(.14,.07,.07,0xd1d5db,1.15,x)}
  if(k==='axe'){b(.08,1.2,.08,0x6b4226,.5);b(.32,.36,.05,0xd1d5db,.98,.2);b(.18,.22,.05,0x9ca3af,.98,-.13)}
  if(k==='damas'){b(.11,1.25,.035,0x94a3b8,.78);b(.03,1.2,.04,0xf8fafc,.78);b(.44,.08,.1,0xd4af37,.13);b(.08,.24,.08,0x1c1917,-.02)}
  return g}
setInterval(()=>{if(mySword.userData.w===ARM.c||(!mySword.userData.w&&ARM.c==='sword'))return;
  const old=mySword,n=ARM.c==='sword'?holdSword(me):mesh(ARM.c);
  if(ARM.c!=='sword'){n.rotation.x=Math.PI/2;n.scale.setScalar(.85);n.position.y=-.78;me.arms[1].add(n)}
  n.userData.w=ARM.c;n.visible=old.visible;me.arms[1].remove(old);mySword=n},200);
const r0=reset;reset=function(...x){ARM=JSON.parse(JSON.stringify(NOARM));box1.style.display='none';return r0(...x)};
})();

;

(()=>{const b=$('aim');['touchstart','mousedown'].forEach(n=>b.addEventListener(n,e=>e.stopPropagation()));
b.onpointerdown=e=>{e.preventDefault();e.stopPropagation();aiming=!aiming;blocking=false;beep(aiming?620:420,'triangle',.08)};
setInterval(()=>b.style.display=playing&&!paused&&!downed&&weapon==='bow'&&hasBow?'flex':'none',150)})();

;

/* ===== سلاح‌های هر بازیکن، با کد دستگاه ===== */
(()=>{
const get=k=>{try{return localStorage.getItem(k)}catch(_){return null}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch(_){}};
let code=get('jalali_device');
if(!code){code=Math.random().toString(36).slice(2,10);set('jalali_device',code)}
const key=()=>'jalali_gear_'+code+'_'+(myUsername||'جلالی');
const keep=()=>{if(playing)set(key(),JSON.stringify({arms:ARM,armed,hasBow,weapon}))};
setInterval(keep,1000);addEventListener('pagehide',keep);
const r0=reset;reset=function(...a){
  const out=r0(...a);
  let d=null;try{d=JSON.parse(get(key()))}catch(_){}
  if(d){ARM=d.arms;armed=d.armed;hasBow=d.hasBow;weapon=d.weapon;
    relic.visible=!armed;bowRelic.visible=!hasBow;myBow.visible=hasBow&&weapon==='bow';updateChargeHUD();
    if(armed)setTimeout(()=>{if(armed&&playing)callAllies()},2200)}
  return out};
})();

;

/* ===== نشستن روی صندلی‌های دکه ===== */
(()=>{
let seat=null;
const near=()=>SEATS.find(a=>Math.hypot(P.x-SX-a[0],P.z-SZ-a[1])<1.3);
const u0=use;use=function(...x){
  if(target==='stand'){seat=null;return}
  if(target==='sit'){seat=near();return}
  return u0(...x)};
const up=update;update=function(dt){up(dt);
  if(mv||mounted||downed||!playing)seat=null;
  if(seat){window.seatK=seat[2];face=-seat[2]*Math.PI/2;P.x=SX+seat[0];P.z=SZ+seat[1];me.position.set(P.x,-.33,P.z);me.rotation.y=-seat[2]*Math.PI/2;me.legs.forEach(l=>l.rotation.x=-Math.PI/2);target='stand'}
  else if(playing&&!mounted&&!target&&near())target='sit';
  if(target==='sit'||target==='stand'){$('use').style.display='flex';$('use').textContent=target==='sit'?'🪑 نشستن':'🧍 بلند شدن'}};
})();

;

/* ===== دژکوب، جادوگر، دکتر هدایتپور ===== */
function mkSpecial(t){
  if(t==='ram'){
    const g=new THREE.Group();g.rotation.order='YXZ';scene.add(g);
    const log=new THREE.Group();g.add(log);
    box(.75,.75,5.4,0x6b3f1d,0,1.35,0,log);box(1,1,.7,0x374151,0,1.35,3,log);
    for(const z of[-1.8,0,1.8])box(.84,.84,.18,0x1f2937,0,1.35,z,log);
    for(const x of[-1,1]){for(const z of[-2,2]){box(.2,2.5,.2,0x4a2e1b,x,1.55,z,g);box(.3,.9,.9,0x2b1b10,x*1.15,.45,z,g)}
      box(.2,.2,4.6,0x4a2e1b,x,2.8,0,g)}
    for(const x of[-.6,.6])box(1.4,.12,4.8,0x7f1d1d,x,3.15,0,g).rotation.z=x<0?.4:-.4;
    g.men=[];for(const x of[-1.65,1.65])for(const z of[-1.6,0,1.6]){const m=human(0x3f2a2a,0x1c1917,0x8fae8a,eyeRed);g.add(m);m.position.set(x,0,z);m.arms.forEach(a=>a.rotation.x=-1.45);g.men.push(m)}
    g.legs=[new THREE.Group(),new THREE.Group()];g.arms=[new THREE.Group(),new THREE.Group()];
    const hp=120+60*players();
    Object.assign(g,{typ:t,log,skin:new THREE.MeshLambertMaterial(),boss:false,sc:1.5,hp,mx:hp,dmg:0,spd:1.7,t:0,cd:0,ph:0,roofCd:9});
    tag(g,'دژکوب','#fca5a5',3.9);zombies.push(g);return g}
  spawn(false,false);const z=zombies[zombies.length-1];z.typ=t;z.canRoofJump=false;z.hasBowEnemy=false;
  z.children.filter(c=>c.type==='Group'&&!z.legs.includes(c)&&!z.arms.includes(c)).forEach(c=>z.remove(c));
  z.arms.forEach(a=>a.children.length>2&&a.remove(a.children[2]));
  if(t==='mage'){
    const c=new THREE.Mesh(new THREE.ConeGeometry(.62,1.5,10),M(0x2e1065));c.position.y=.75;z.add(c);
    box(.72,.8,.42,0x3b0764,0,1.28,0,z);box(.52,.3,.5,0x1e0536,0,2.1,-.03,z);
    const h=new THREE.Mesh(new THREE.ConeGeometry(.34,.75,8),M(0x1e0536));h.position.y=2.55;h.rotation.x=-.2;z.add(h);
    box(.09,1.9,.09,0x1c1917,0,-.45,.2,z.arms[1]).rotation.x=1.45;
    z.orb=new THREE.Mesh(new THREE.SphereGeometry(.19,10,8),new THREE.MeshBasicMaterial({color:0x4ade80}));z.orb.position.set(.43,2.35,1);z.add(z.orb);
    z.scale.setScalar(1.25);Object.assign(z,{sc:1.25,hp:40,mx:40,dmg:5,spd:1.8,heal:3,zap:5});tag(z,'جادوگر مخوف','#c4b5fd',3.1);
  }else{
    z.skin.color.set(0xd6a075);
    box(.68,.95,.38,0xf8fafc,0,1.17,0,z);box(.16,.6,.02,0x1e3a8a,0,1.32,.2,z);box(.5,.13,.46,0x52525b,0,2.11,0,z);
    for(const x of[-.11,.11]){box(.15,.11,.02,0x111827,x,1.9,.215,z);box(.1,.07,.02,0xbae6fd,x,1.9,.228,z)}
    box(.22,.04,.03,0x111827,.19,1.45,.22,z);box(.04,.3,.03,0x111827,.09,1.57,.22,z);
    const hp=50+15*players();z.scale.setScalar(2.4);Object.assign(z,{boss:true,sc:2.4,hp,mx:hp,dmg:13,spd:2.2});tag(z,'دکتر هدایتپور','#7dd3fc',2.7);
  }
  return z}
function addSpecials(w){
  const add=t=>{const z=mkSpecial(t);if(CASTLE)z.position.set(t==='ram'?Math.random()*16-8:Math.random()*60-30,0,t==='ram'?-205:-270);return z};
  if(w>=4)add('mage');
  if(CASTLE&&w>=6&&gate.hp>0){add('ram');say('🪵 دشمن با دژکوب به سمت دروازه میاد!',5)}
  if(CASTLE?w%5===0:w===10){add('hed');say('👨‍⚕️ دکتر هدایتپور، باس جدید، وارد میدان شد!',5)}
}
const ramStop=()=>GZ-4.2;
function ramStep(z,dt){
  const p=z.position,own=!isOnlineRoom()||isRoomOwner();z.rotation.y=0;
  if(gate.hp<=0){if(own){z.dead=.001}return}
  const dz=ramStop()-p.z;
  if(dz>.05){const v=Math.min(dz,z.spd*dt);p.z+=v;p.x-=Math.sign(p.x)*Math.min(Math.abs(p.x),v*(Math.abs(p.x)/Math.max(dz,1)+.02))}
}
/* انیمیشن و جادو برای همه‌ی بازیکنان */
const zfx=update;update=function(dt){zfx(dt);if(!playing||paused)return;
  const own=!isOnlineRoom()||isRoomOwner();
  for(const z of zombies){if(z.dead)continue;
    if(z.typ==='ram'){
      const at=z.position.z>=ramStop()-.4;z.t+=dt*5;
      const old=z.ph;z.ph=at&&!gate.open?(z.ph+dt/2.8)%1:0;const f=z.ph;
      z.log.position.z=!at?0:f<.75?-1.6*Math.sin(f/.75*Math.PI/2):f<.92?-1.6+2.1*(f-.75)/.17:.5*(1-(f-.92)/.08);
      z.men.forEach(m=>{const s=at?z.log.position.z*.35:Math.sin(z.t)*.6;m.legs[0].rotation.x=s;m.legs[1].rotation.x=-s;m.rotation.x=at?z.log.position.z*.12:.15});
      if(old<.92&&f>=.92&&gate.hp>0){beep(70,'square',.3);
        if(own){gate.hp-=400;if(gate.hp<=0){gate.hp=0;refresh();SG.t=0;zombies.forEach(o=>o.sgNext=0);say('💥 دژکوب دروازه رو شکست!',4)}}}
    }else if(z.typ==='mage'){
      z.orb.scale.setScalar(1+Math.sin(performance.now()/150)*.2);
      z.heal-=dt;z.zap-=dt;
      if(z.heal<=0){z.heal=4;if(own)for(const o of zombies){if(o===z||o.dead||o.typ==='ram'||o.typ==='lad'||o.position.distanceTo(z.position)>14)continue;o.mx=Math.max(o.mx||0,o.hp);if(o.hp<o.mx){o.hp=Math.min(o.mx,o.hp+3);o.skin.emissive.set(0x00aa44)}}}
      const d=Math.hypot(P.x-z.position.x,P.z-z.position.z);
      if(z.zap<=0&&d<22&&!downed){z.zap=5;
        const a=z.position.clone();a.y+=2.6;const b=new THREE.Vector3(P.x,py+1.2,P.z);
        const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,a.clone().lerp(b,.5).add(new THREE.Vector3(0,1,0)),b]),new THREE.LineBasicMaterial({color:0xc084fc}));
        scene.add(l);setTimeout(()=>{scene.remove(l);l.geometry.dispose();l.material.dispose()},250);
        beep(180,'sawtooth',.2);takeDmg(guarded(7))}
    }
    z.mx=Math.max(z.mx||0,z.hp)}
};
/* ===== منوی جمع‌شونده و راهنما ===== */
(()=>{
  const ids=['xIn1','xOut1','xChatBtn','xMic'];let open=false;
  const mk=(txt,left,fn)=>{const b=document.createElement('button');b.className='xg round';b.textContent=txt;b.style.cssText='position:fixed;z-index:20;left:'+left+'px;top:calc(8px + env(safe-area-inset-top,0px))';b.onclick=()=>{fn();b.blur()};document.body.appendChild(b);return b};
  const set=()=>{ids.forEach((id,i)=>{$(id).classList.toggle('xhide',!open);$(id).style.left=(xBar+(i+1)*48)+'px'});hb.classList.toggle('xhide',!open);menu.textContent=open?'✖':'☰'};
  const menu=mk('☰',xBar,()=>{open=!open;set()}),hb=mk('❓',xBar+5*48,()=>guide());
  function guide(){
    if($('gd'))return;
    const touch=matchMedia('(pointer:coarse)').matches;
    const rows=touch?[['دسته‌ی لمسی سمت چپ','حرکت'],['کشیدن روی صفحه','چرخاندن دید'],['⚔️','ضربه'],['🔄','تغییر سلاح'],['🛡️','دفاع'],['⬆️','پرش'],['🏃','سرعت'],['🎯','نشانه‌گیری با کمان'],['⚡','شلیک'],['دکمه‌ی متنی وسط','استفاده، نشستن، خرید'],['☰','زوم، گفتگو، میکروفون، راهنما']]
      :[['W A S D / فلش‌ها','حرکت'],['ماوس','چرخاندن دید'],['Space','پرش'],['Shift','سرعت'],['F','ضربه'],['Q','شلیک'],['R','تغییر سلاح'],['B (نگه‌داشتن)','دفاع'],['V','نشانه‌گیری با کمان'],['E','استفاده، نشستن، خرید'],['H','احیای یار'],['T','فرمان‌ها'],['G','پادگان'],['P / Esc','توقف'],['☰','زوم، گفتگو، میکروفون، راهنما']];
    const o=document.createElement('div');o.id='gd';
    o.innerHTML='<div><h3 style="margin:0 0 8px">راهنمای دکمه‌ها</h3>'+rows.map(r=>`<p><b>${r[0]}</b><span>${r[1]}</span></p>`).join('')+'<button class="mp-btn">فهمیدم، بزن بریم</button></div>';
    document.body.appendChild(o);document.exitPointerLock&&document.exitPointerLock();
    const stop=!isOnlineRoom()&&playing&&!paused;if(stop)paused=true;
    o.querySelector('button').onclick=()=>{o.remove();if(stop)paused=false}}
  set();
  setInterval(()=>{menu.style.display=playing?'':'none';if(!playing){open=false;set();return}
    const k='guide_'+(myUsername||'me');let seen;try{seen=localStorage.getItem(k)}catch(e){}
    if(!seen&&!window.gdDone){window.gdDone=1;try{localStorage.setItem(k,1)}catch(e){}guide()}},300);
})();
/* ===== نشستن واقعی: ران افقی و ساق آویزان ===== */
(()=>{
  let bent=null;
  const bend=on=>{
    if(on&&!bent){bent=me.legs.map(l=>{const kids=l.children.slice(),old=kids.map(c=>[c,c.position.y,c.scale.y]),shin=new THREE.Group();
      shin.position.y=-.45;shin.rotation.x=Math.PI/2;l.add(shin);
      box(.21,.75,.22,kids[0].material,0,-.36,0,shin);
      kids.forEach(c=>{c.position.y*=.5;c.scale.y*=.5});return{l,shin,old}})}
    else if(!on&&bent){bent.forEach(b=>{b.l.remove(b.shin);b.old.forEach(([c,y,sy])=>{c.position.y=y;c.scale.y=sy})});bent=null}};
  const u=update;update=function(dt){u(dt);
    const sit=target==='stand';bend(sit);
    if(sit){me.position.y=-.04;me.legs.forEach(l=>l.rotation.x=-Math.PI/2)}};
})();

;

/* ===== نردبان‌گذارها و نردبان ===== */
const LZ=WZ-3.4;
function ladderMesh(len){const g=new THREE.Group();
  for(const x of[-.7,.7])box(.16,len,.16,0x8b5a2b,x,len/2,0,g);
  for(let y=.5;y<len;y+=.65)box(1.4,.1,.1,0xc08a4a,0,y,0,g);return g}
const mk1=mkSpecial;mkSpecial=function(t){
  if(t==='lad'){
    const g=new THREE.Group();g.rotation.order='YXZ';scene.add(g);
    const l=ladderMesh(Math.hypot(H+1,2.1));l.position.z=-1;l.rotation.x=Math.atan2(2.1,H+1);g.add(l);
    g.legs=[new THREE.Group(),new THREE.Group()];g.arms=[new THREE.Group(),new THREE.Group()];
    const hp=50+15*players();
    Object.assign(g,{typ:t,skin:new THREE.MeshLambertMaterial(),boss:false,sc:1.2,hp,mx:hp,dmg:0,spd:0,t:0,cd:0,roofCd:9});
    tag(g,'نردبان','#fdba74',5);zombies.push(g);return g}
  if(t==='lcar'){
    spawn(false,false);const z=zombies[zombies.length-1];
    z.carry=ladderMesh(6);z.carry.rotation.x=Math.PI/2;z.carry.position.set(0,2.45,-3);z.add(z.carry);
    Object.assign(z,{typ:t,hp:14,mx:14,spd:7,canRoofJump:false,hasBowEnemy:false});return z}
  return mk1(t)};
function ladderStep(z,dt){
  const p=z.position;
  if(z.typ==='lad'){
    if(!z.home)z.home=p.clone();p.copy(z.home);
    if(!zombies.some(o=>!o.dead&&o.typ!=='lad'))z.dead=.001;
    return true}
  if(z.typ==='lcar'){
    if(z.tx===undefined){const o=segs.filter(q=>q.hp>0).map(sgSpan).filter(([a,b])=>b-a>3);
      if(!o.length){z.remove(z.carry);z.typ=0;return false}
      const [a,b]=o[Math.random()*o.length|0];z.tx=a+1.5+Math.random()*(b-a-3);p.set(z.tx+Math.random()*16-8,0,-215)}
    const dx=z.tx-p.x,dz=LZ-p.z,l=Math.hypot(dx,dz);
    if(l<.5){z.remove(z.carry);z.typ=0;z.spd=3;const g=mkSpecial('lad');g.position.set(z.tx,0,LZ);say('🪜 دشمن نردبان گذاشت! خرابش کنید!',4)}
    else{const v=Math.min(l,z.spd*dt);p.x+=dx/l*v;p.z+=dz/l*v;z.rotation.y=Math.atan2(dx,dz);z.legs[0].rotation.x=Math.sin(z.t*1.5)*.8;z.legs[1].rotation.x=-z.legs[0].rotation.x}
    return true}
  /* اگر نردبان زیر پایش خراب شد، می‌افتد */
  if(z.lad&&z.climbing&&z.lad.dead){z.climbing=false;z.lad=null;p.y=0;p.z=LZ-1.5;z.hp-=4;return false}
  if(z.climbing||z.boss||z.rider||z.typ||z.hasBowEnemy||p.y>1||p.z>WZ-2.4||p.z<WZ-32)return false;
  const L=zombies.find(o=>o.typ==='lad'&&!o.dead&&Math.abs(o.position.x-p.x)<16);if(!L)return false;
  const dx=L.position.x-p.x,dz=LZ-p.z,l=Math.hypot(dx,dz);
  if(l<1){if(!zombies.some(o=>o!==z&&o.lad===L&&o.climbing&&!o.dead&&o.position.y<2.5)){p.x=L.position.x;z.climbing=true;z.lad=L}}
  else{move(p,dx/l*z.spd*dt,dz/l*z.spd*dt,.3,p.y);z.rotation.y=Math.atan2(dx,dz);z.legs[0].rotation.x=Math.sin(z.t)*.5;z.legs[1].rotation.x=-z.legs[0].rotation.x}
  return true}
const as0=addSpecials;addSpecials=function(w){as0(w);
  if(CASTLE&&w>=3){const n=Math.min(5,1+Math.floor(w/8)+Math.floor(players()/3));
    for(let i=0;i<n;i++)mkSpecial('lcar').position.set(Math.random()*80-40,0,-215);
    say('🪜 نردبان‌گذارها دارن میان!',4)}};
/* ===== صدای محیط (صلح) و موسیقی حماسی (جنگ) ===== */
(()=>{
  let calm,war,noise,next=0,step=0,chirp=0;
  const gain=(v,to)=>{const g=ac.createGain();g.gain.value=v;g.connect(to);return g};
  const note=(out,type,f,f2,v,t,d,att=.02,lp)=>{const o=ac.createOscillator(),g=ac.createGain();o.type=type;
    o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    let n=o;if(lp){const q=ac.createBiquadFilter();q.type='lowpass';q.frequency.value=lp;o.connect(q);n=q}
    n.connect(g);g.connect(out);o.start(t);o.stop(t+d+.05)};
  const hiss=(out,type,freq,v)=>{const s=ac.createBufferSource(),q=ac.createBiquadFilter(),g=gain(v,out);s.buffer=noise;s.loop=true;q.type=type;q.frequency.value=freq;s.connect(q);q.connect(g);s.start();return g};
  const init=()=>{calm=gain(0,ac.destination);war=gain(0,ac.destination);
    noise=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const wind=hiss(calm,'lowpass',420,.09),l=ac.createOscillator(),lg=ac.createGain();l.frequency.value=.09;lg.gain.value=.05;l.connect(lg);lg.connect(wind.gain);l.start();
    hiss(calm,'bandpass',2500,.006)};
  const CH=[[146.8,174.6,220],[116.5,146.8,174.6],[130.8,164.8,196],[146.8,174.6,220]];
  setInterval(()=>{
    if(!ac)return;if(!calm)init();
    const t=ac.currentTime,on=playing&&!paused,fight=on&&zombies.some(z=>!z.dead);
    calm.gain.setTargetAtTime(on&&!fight?.8:0,t,.8);war.gain.setTargetAtTime(fight?.45:0,t,.8);
    if(on&&!fight&&t>chirp){chirp=t+.6+Math.random()*2.5;const f=2800+Math.random()*1800,v=.02+Math.random()*.03;
      for(let i=0,n=2+Math.random()*4|0;i<n;i++)note(calm,'sine',f,f*(Math.random()<.5?1.35:.75),v,t+i*.11,.08)}
    if(!fight){next=0;return}
    if(next<t)next=t+.05;
    while(next<t+.4){
      const c=CH[(step>>3)%4],b=step%8;
      if(b===0){c.forEach(f=>note(war,'sawtooth',f,f,.07,next,2.3,.25,900));note(war,'triangle',c[0]/2,c[0]/2,.2,next,2.3,.1)}
      if([0,3,4,6,7].includes(b))note(war,'sine',110,45,b%4?.18:.35,next,.25,.005);
      note(war,'square',c[[0,1,2,1][step%4]]*2,c[[0,1,2,1][step%4]]*2,.025,next,.2,.01,1400);
      step++;next+=.3}
  },120);
})();

;

/* منوی ☰ ستونی؛ گفتگو و وویس همیشه داخلش دیده می‌شوند */
setInterval(()=>{
  const open=!$('xIn1').classList.contains('xhide');document.body.classList.toggle('mopen',open&&playing);
  ['xIn1','xOut1','xChatBtn','xMic'].forEach((id,i)=>{const e=$(id);e.style.left=xBar+'px';e.style.setProperty('top','calc('+(56+i*48)+'px + env(safe-area-inset-top,0px))')});
  const h=[...document.querySelectorAll('button.xg')].find(b=>b.textContent==='❓');if(h){h.style.left=xBar+'px';h.style.top='calc(248px + env(safe-area-inset-top,0px))'}
  $('xChat').style.left=(xBar+52)+'px';
},100);
for(const id of['xChatBtn','xMic']){const f=$(id).onclick;$(id).onclick=e=>isOnlineRoom()?f(e):say('گفتگو و وویس چت فقط در بازی آنلاین کار می‌کنن.',3)}
/* ===== قدرت‌های باس‌ها ===== */
(()=>{
  const FX=[];
  const setup=z=>{let hp=z.hp;Object.defineProperty(z,'hp',{configurable:true,get:()=>hp,set:v=>{if(z.shield>0&&v<hp)return;hp=v}});
    z.mx=z.mx||hp;z.wait=6;z.turn=0;z.seen=z.cn||0;z.summons=0;
    z.bub=new THREE.Mesh(new THREE.SphereGeometry(1.5,16,12),new THREE.MeshBasicMaterial({color:0x7c3aed,transparent:true,opacity:.35,depthWrite:false}));
    z.bub.position.y=1.2;z.add(z.bub);face3(z);z.ready=1};
  const face3=z=>{const b=(w,h,d,c,x,y,zz,r=0)=>{const m=box(w,h,d,c,x,y,zz,z);m.rotation.z=r;return m};
    const glow=new THREE.MeshBasicMaterial({color:0xff1a1a});
    for(const x of[-1,1]){b(.18,.055,.07,0x120c0a,x*.11,1.99,.23,x*.45);b(.06,.035,.02,glow,x*.11,1.9,.245);
      b(.045,.1,.03,0xf1f5f9,x*.07,1.73,.235);b(.07,.14,.1,0x4a2e2a,x*.22,1.8,.17,x*.2)}
    b(.24,.07,.02,0x240606,0,1.76,.212);b(.09,.14,.09,0x8a5a48,0,1.85,.225);
    b(.025,.26,.015,0x7f1d1d,.16,1.86,.236,.5);b(.1,.018,.015,0x7f1d1d,.17,1.84,.24,-.4);
    if(z.typ!=='hed'){b(.3,.16,.08,0x1c1410,0,1.65,.19);
      for(const x of[-1,1]){const h=new THREE.Mesh(new THREE.ConeGeometry(.08,.42,8),M(0xd6c7a1));h.position.set(x*.24,2.26,0);h.rotation.z=-x*.6;z.add(h)}}};
  const hurt=(p,r,d,own)=>{if(!downed&&Math.hypot(P.x-p.x,P.z-p.z)<r&&Math.abs(py-p.y)<3)takeDmg(guarded(d));
    if(own)for(const a of allies){if(!a.dead&&a.visible&&a.position.distanceTo(p)<r){a.hp-=d;if(a.hp<=0){a.hp=0;a.dead=true;a.visible=false}}}};
  const cast=(z,own)=>{const at=z.position.clone();
    if(z.cs===1){say('🌋 ضربه‌ی لرزه! دور شوید!',2);
      const r=new THREE.Mesh(new THREE.RingGeometry(.9,1,48),new THREE.MeshBasicMaterial({color:0xf97316,side:THREE.DoubleSide,transparent:true}));
      r.rotation.x=-Math.PI/2;r.position.set(at.x,at.y+.15,at.z);scene.add(r);let t=0,done=false;
      FX.push(dt=>{t+=dt;r.scale.setScalar(t<1?20:Math.max(1,(t-1)*40));r.material.opacity=t<1?.4+.4*Math.sin(t*20):1;
        if(t>=1&&!done){done=true;beep(55,'sawtooth',.5);hurt(at,20,14,own)}
        if(t<1.5)return true;scene.remove(r);return false})}
    else if(z.cs===2){say('💀 باس نیروی کمکی احضار کرد!',3);
      if(own)for(let i=0;i<3&&zombies.length<250;i++){spawnSkeleton(false);const n=zombies[zombies.length-1];n.canRoofJump=false;n.position.set(at.x+Math.cos(i*2.1)*3,at.y,at.z+Math.sin(i*2.1)*3)}}
    else if(z.cs===3){say('🛡️ سپر تاریک! فعلاً آسیب نمی‌بینه',3)}
    else if(z.cs===4){
      const m=new THREE.Group();box(.15,1.1,.15,0x4a2e1b,0,0,0,m);const hd=new THREE.Mesh(new THREE.DodecahedronGeometry(.45,0),M(0x334155));hd.position.y=.7;m.add(hd);scene.add(m);
      const from=at.clone();from.y+=2.5;const to=new THREE.Vector3(P.x,py+1,P.z);let t=0,hit=false;beep(220,'square',.2);
      FX.push(dt=>{t+=dt/1.8;m.position.lerpVectors(from,to,Math.sin(Math.min(1,t)*Math.PI));m.rotation.x+=dt*14;
        if(!hit&&!downed&&m.position.distanceTo(new THREE.Vector3(P.x,py+1,P.z))<1.6){hit=true;takeDmg(guarded(12))}
        if(t<1)return true;scene.remove(m);return false})}};
  const u=update;update=function(dt){u(dt);if(!playing||paused)return;
    const own=!isOnlineRoom()||isRoomOwner();
    for(let i=FX.length;i--;)if(!FX[i](dt))FX.splice(i,1);
    for(const z of zombies){if(!z.boss||z.dead)continue;if(!z.ready)setup(z);
      if(z.shield>0)z.shield-=dt;z.bub.visible=z.shield>0;
      if(!z.rage&&z.hp<z.mx/2){z.rage=1;z.spd*=1.5;z.dmg*=1.4;say('😡 باس خشمگین شد!',3)}
      if(z.rage)z.skin.emissive.r=.6;
      const near=[P,...(isOnlineRoom()?Object.values(remotePlayers):[])].some(q=>Math.hypot(q.x-z.position.x,q.z-z.position.z)<40);
      z.clock=(z.clock||0)+dt;z.used=z.used||{};
      const go=k=>{z.cs=k;z.cn=(z.cn||0)+1};
      if(z.atkAt&&z.atkAt!==z.la){z.la=z.atkAt;z.hits=(z.hits||0)+1;if(own&&z.hits%25===0)go(4)}
      if(own&&near&&(z.wait-=dt)<=0){z.wait=z.rage?6:8;
        const ok=(k,n,sec)=>(z.used[k]||[]).filter(t=>z.clock-t<sec).length<n;
        const k=[[2,1,180],[3,2,300],[1,1,45]].find(a=>ok(...a)&&!(a[0]===3&&z.hp>z.mx*.8));
        if(k){(z.used[k[0]]=z.used[k[0]]||[]).push(z.clock);if(k[0]===3)z.shield=4;go(k[0])}}
      if(z.seen!==(z.cn||0)){z.seen=z.cn;cast(z,own)}
    }
  };
})();

;

/* ===== مهندس تعمیرکار و شوالیه حاجی میرآقا ===== */
KINDS.push({n:'مهندس',spd:4,i:'🔨',c:80,hp:80,ar:.1,dmg:1,rate:1,d:'کم‌کم تا ۷۵٪ تعمیر می‌کند'},
  {n:'شوالیه حاجی میرآقا',spd:4.5,i:'👑',c:500,hp:2000,ar:.6,dmg:12,rate:1,reach:2.8,d:'قهرمان'});
TRAIN.push(20,15);stock.push({n:STOCK_MAX,at:0},{n:STOCK_MAX,at:0});
const HIRE={eng:0,wave:-1,knights:new Set()};
const engCount=()=>troops().filter(a=>a.kind===10&&!a.dead).length+down.filter(k=>k===10).length;
function allowHire(k,who){
  if(k===10){if(HIRE.wave===wave||Math.max(HIRE.eng,engCount())>=5)return false;HIRE.eng++;HIRE.wave=wave;return true}
  if(HIRE.knights.has(who)||troops().some(a=>a.kind===11&&a.own===who))return false;HIRE.knights.add(who);return true}
let myKnight=false;
window.extraHire=add=>{for(const k of[10,11]){const K=KINDS[k];
  add('button',`${K.i} ${K.n} | ❤️ ${fa(K.hp)} | 💰 ${fa(K.c)} سکه | ${k===10?'هر مرحله ۱، حداکثر ۵':'هر بازیکن فقط یک بار'}`,'padding:11px;border-radius:12px;border:2px solid #e8c04a;background:#1e293b;color:#fff;font:14px Vazirmatn,sans-serif').onclick=()=>{
    const host=!isOnlineRoom()||isRoomOwner();
    if(k===11&&(myKnight||HIRE.knights.has(meName())))return say('شوالیه رو قبلاً استخدام کردی.',2);
    if(k===10&&host&&(HIRE.wave===wave||Math.max(HIRE.eng,engCount())>=5))return say('هر مرحله فقط یک مهندس، و در کل حداکثر ۵ تا.',3);
    if(coins<K.c)return say('سکه‌ی کافی نداری.',2);
    if(k===11)myKnight=true;coins-=K.c;updateFoodCoinHUD();send('troop:'+k+':'+meName());say('درخواست استخدام '+K.n+' ثبت شد.',2);openBarracks()}}};
const at0=addTroop;addTroop=function(k=0){
  if(k<10)return at0(k);
  const n=allies.length;at0(0);const a=allies[n],K=KINDS[k];if(!a)return;
  Object.assign(a,{name:K.n,kind:k,hp:K.hp,maxHp:K.hp,dmg:K.dmg,ar:K.ar,rate:K.rate,reach:K.reach});
  if(k===10){a.ws.visible=false;box(.5,.16,.48,0xfacc15,0,2.16,0,a);box(.66,.5,.38,0xea580c,0,1.3,0,a);
    box(.08,.6,.08,0x6b4226,0,-.75,.25,a.arms[1]).rotation.x=Math.PI/2;box(.3,.18,.18,0x9ca3af,0,-.75,.55,a.arms[1])}
  else{a.scale.setScalar(2.45);box(.72,.8,.44,0xcbd5e1,0,1.28,0,a);box(.2,.7,.02,0x15803d,0,1.28,.23,a);box(.5,.24,.48,0x94a3b8,0,2.16,0,a);
    box(.1,.22,.3,0xfacc15,0,2.38,0,a);box(.3,.16,.05,0xd1d5db,0,1.7,.22,a);for(const x of[-.43,.43])box(.3,.18,.42,0xd4af37,x,1.66,0,a);
    box(.84,1.25,.06,0x14532d,0,1.02,-.25,a);tag(a,K.n,'#fde047',2.8)}};
const ca0=castleAI;castleAI=function(a,dt){
  if(a.kind!==10||a.train>0)return ca0(a,dt);
  if(isOnlineRoom()&&!isRoomOwner())return null;
  const p=a.position,q=structures().filter(q=>q.hp>0&&q.hp<q.max*.75).sort((x,y)=>x.hp/x.max-y.hp/y.max)[0];
  const tx=q?(q.id==='g'?3:q.x):-58,tz=q?(q.id==='g'?GZ+3:q.id[0]==='s'?WZ+3.6:q.z+6):-66;
  const dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz);let leg=0,arm=-.3;p.y=0;
  if(d>1){const v=Math.min(d,4*dt);p.x+=dx/d*v;p.z+=dz/d*v;a.rotation.y=Math.atan2(dx,dz);a.w+=dt*11;leg=Math.sin(a.w)*.6}
  else if(q){a.rotation.y=Math.PI;arm=-1.2-Math.abs(Math.sin(performance.now()/220))*1.2;
    q.o.hp=Math.min(q.max*.75,q.o.hp+6*dt);a.fix=(a.fix||0)+dt;if(a.fix>1){a.fix=0;refresh()}}
  a.legs[0].rotation.x=leg;a.legs[1].rotation.x=-leg;a.arms[1].rotation.x=arm;
  a.slot=null;(a.last||(a.last=p.clone())).copy(p);return null};
const rsHire=reset;reset=function(...x){HIRE.eng=0;HIRE.wave=-1;HIRE.knights.clear();myKnight=false;return rsHire(...x)};

;

/* ===== بازسازی بعد از ۳ دقیقه و هجوم از شکاف ===== */
const RB_DELAY=180,DOWN_AT={};let rbClock=0;
const rbWait=id=>Math.max(0,RB_DELAY-(rbClock-(DOWN_AT[id]??rbClock)));
const rbTxt=id=>{const t=Math.ceil(rbWait(id));return fa(Math.floor(t/60))+' دقیقه و '+fa(t%60)+' ثانیه'};
const rbBtn=document.createElement('button');rbBtn.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(175px + env(safe-area-inset-bottom,0px));z-index:22;display:none;direction:rtl;font:14px Vazirmatn,sans-serif;padding:11px 16px;border-radius:99px;border:2px solid #fde68a;background:#111c33ee;color:#fff';
document.body.appendChild(rbBtn);['pointerdown','touchstart','mousedown'].forEach(e=>rbBtn.addEventListener(e,v=>v.stopPropagation()));
let rbId=null;
rbBtn.onclick=()=>{const q=structures().find(q=>q.id===rbId);rbBtn.blur();if(!q||q.hp>0)return;const k=repCost(q);
  if(coins<k)return say('سکه‌ی کافی نداری.',2);coins-=k;updateFoodCoinHUD();send('rep:'+q.id);say(q.n+' بازسازی شد.',2);rbBtn.style.display='none'};
addEventListener('keydown',e=>{if(e.code==='KeyJ'&&!e.repeat&&rbBtn.style.display!=='none'&&!/INPUT|TEXTAREA/.test(e.target.tagName))rbBtn.onclick()});
const up4=update;update=function(dt){up4(dt);
  if(!CASTLE||!playing){rbBtn.style.display='none';return}
  if(!paused)rbClock+=dt;
  let near=null,best=18;const gh=ST.some(t=>t.kind==='gh'&&t.hp>0);
  for(const q of structures()){if(q.hp>0){delete DOWN_AT[q.id];continue}
    DOWN_AT[q.id]??=rbClock;
    const d=Math.hypot(P.x-q.x,P.z-q.z);if(d<best&&!rbWait(q.id)&&(q.id!=='g'||gh)){best=d;near=q}}
  if(near&&!downed){rbId=near.id;rbBtn.style.display='block';rbBtn.textContent=`🧱 بازسازی ${near.n} | ${fa(repCost(near))} سکه (J)`}else rbBtn.style.display='none'};
const rp0=repair;repair=function(id){const q=structures().find(q=>q.id===id);if(q&&q.hp<=0&&rbWait(id)>3)return;rp0(id)};
const rs4=reset;reset=function(...x){for(const k in DOWN_AT)delete DOWN_AT[k];return rs4(...x)};
/* هیولاهای تا شعاع ۶۵ متری شکاف، دیوار زدن را رها می‌کنند و وارد قلعه می‌شوند */
function gaps(){const g=segs.filter(q=>q.hp<=0).map(q=>({x:(q.a+q.b)/2,hw:(q.b-q.a)/2}));
  for(const t of sgFallen())g.push({x:t.x,hw:6});
  if(gate.hp<=0||gate.open)g.push({x:0,hw:3.5,gate:true});return g}
function breachStep(z,dt){
  const p=z.position;
  if((isOnlineRoom()&&!isRoomOwner())||z.climbing||z.hasBowEnemy||p.y>1||p.z>WZ+4||z.typ==='lad'||z.typ==='lcar')return false;
  if(Math.hypot(P.x-p.x,P.z-p.z)<1.6*z.sc&&Math.abs(py-p.y)<2)return false;
  let g=null,best=65;for(const o of gaps()){const d=Math.hypot(o.x-p.x,WZ-3-p.z);if(d<best){best=d;g=o}}
  if(!g)return false;
  const off=Math.abs(p.x-g.x),lined=off<g.hw-.6;
  if(p.z>WZ-2.4&&off>g.hw+1)return false;
  const v=z.spd*dt;
  if(lined&&(!g.gate||p.z>GZ-7)){p.z+=v;z.rotation.y=0}
  else{let tx=g.x,tz=g.gate?GZ-5:WZ-6;
    if(!g.gate&&p.z>WZ-21&&Math.min(p.x,tx)<11.5&&Math.max(p.x,tx)>-11.5){tx=p.x;tz=WZ-22}
    for(const t of ST)if(t.kind==='min'&&t.hp>0&&t.z<WZ&&p.z>t.z-7&&Math.min(p.x,tx)<t.x+4.9&&Math.max(p.x,tx)>t.x-4.9){if(p.z>t.z-5.4)tx=t.x+(p.x<t.x?-5.8:5.8);tz=t.z-6.5}
    const dx=tx-p.x,dz=tz-p.z,l=Math.hypot(dx,dz)||1;move(p,dx/l*v,dz/l*v,.3,p.y);z.rotation.y=Math.atan2(dx,dz)}
  z.legs[0].rotation.x=Math.sin(z.t)*.5;z.legs[1].rotation.x=-z.legs[0].rotation.x;return true}
